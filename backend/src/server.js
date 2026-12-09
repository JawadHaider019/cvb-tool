import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import {
  getDb,
  getDbStats,
  getAppConfig,
  setAppConfig,
  mergeGeneralSettings,
  insertRequest,
  updateRequest,
  deleteRequest,
  replaceSections,
  replaceFaqs,
  getSessionEpoch,
  bumpSessionEpoch,
  recordAudit,
  verifyPassword,
  hashPassword,
  defaultInsuranceConfig,
} from './db.js';
import { calculateInsurancePlans } from './calculator.js';
import {
  validateInsuranceConfig,
  validateSections,
  validateFaqs,
  validateGeneralSettings,
} from './validate.js';
import {
  isIpRateLimited,
  checkLoginLockout,
  recordFailedLogin,
  clearFailedLogins,
  signSessionToken,
  verifySessionToken,
  ADMIN_COOKIE_NAME,
} from './auth.js';
import { sendInsuranceEmails, sendContactEmail, getEmailMode } from './email.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
// SVG is deliberately excluded: it is an executable document and would be a
// stored-XSS vector once served from our own origin.
const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
const LISTABLE_EXTS = new Set([...ALLOWED_EXTS, '.svg']);

/** Submissions per hour and IP, per form. */
const REQUEST_LIMIT_PER_HOUR = Number(process.env.RATE_LIMIT_PER_HOUR) || 5;

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const base =
        path
          .basename(file.originalname || 'bild', ext)
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40) || 'bild';
      cb(null, `${base}-${crypto.randomBytes(3).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return cb(new Error('Erlaubte Formate: JPG, PNG, WEBP oder AVIF.'));
    }
    cb(null, true);
  },
});

/**
 * Only our own front end may call this API with credentials. Extra origins go
 * into ALLOWED_ORIGINS (comma-separated) — e.g. a staging domain.
 */
const ALLOWED_ORIGINS = new Set(
  [
    'https://selbstfahrervermietversicherung.online',
    'https://www.selbstfahrervermietversicherung.online',
    ...(process.env.NODE_ENV === 'production'
      ? []
      : [
          'http://localhost:3000',
          'http://127.0.0.1:3000',
          'http://localhost:3177',
          'http://127.0.0.1:3177',
        ]),
    ...(process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  ].map((o) => o.toLowerCase())
);

app.use(
  cors({
    credentials: true,
    origin(origin, cb) {
      // No Origin header: same-origin navigation, server-side fetch or curl.
      if (!origin) return cb(null, true);
      if (ALLOWED_ORIGINS.has(origin.toLowerCase().replace(/\/+$/, ''))) {
        return cb(null, true);
      }
      return cb(null, false);
    },
  })
);
app.use(express.json({ limit: '10mb' }));

// Baseline response headers for the API itself.
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.removeHeader('X-Powered-By');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});
app.use(
  '/uploads',
  express.static(UPLOAD_DIR, {
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'");
      res.setHeader('Cache-Control', 'public, max-age=86400');
    },
  })
);

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7);
  return req.headers.cookie
    ?.split(';')
    .find((c) => c.trim().startsWith(`${ADMIN_COOKIE_NAME}=`))
    ?.split('=')[1];
}

const requireAdmin = asyncHandler(async (req, res, next) => {
  const epoch = await getSessionEpoch();
  if (!verifySessionToken(extractToken(req), epoch)) {
    return res.status(401).json({ error: 'Nicht autorisiert' });
  }
  next();
});

// 1. Health
app.get('/api/health', asyncHandler(async (_req, res) => {
  const dbStats = await getDbStats();
  res.json({
    status: 'ok',
    service: 'selbstfahrervermietversicherung-backend',
    database: dbStats.engine,
    // 'resend' | 'smtp' | 'simulation'. 'simulation' means this process has no
    // mail credentials and will NOT deliver any form submission.
    emailMode: getEmailMode(),
    timestamp: new Date().toISOString(),
  });
}));

// 2. Public Content
app.get('/api/content', asyncHandler(async (_req, res) => {
  const db = await getDb();
  // Internal fields (request recipient, sender name) stay out of the public
  // payload — only what the website actually renders is published.
  const {
    recipientEmail: _recipientEmail,
    senderName: _senderName,
    ...publicSettings
  } = db.generalSettings || {};
  res.json({
    service: 'selbstfahrervermietversicherung',
    sections: db.sections,
    insuranceConfig: db.insuranceConfig,
    faqs: db.faqs,
    generalSettings: publicSettings,
  });
}));

// 3. Submit Insurance Request
// Bots submit a form the instant it loads, so anything that arrives within
// three seconds of the form opening is refused. The browser measures that span
// on its own clock and sends it as formElapsedMs: the old check subtracted the
// visitor's clock from ours, so a computer running even a minute ahead produced
// a negative span and could never send the form at all.
function submittedTooFast(body) {
  const measured = Number(body?.formElapsedMs);
  if (Number.isFinite(measured) && measured >= 0) {
    return measured < 3000;
  }
  // Older cached pages only send the absolute timestamp. Trust it only when it
  // lies in our own past; a clock ahead of ours tells us nothing.
  const openedAt = Number(body?.formOpenedAt);
  if (!openedAt || !Number.isFinite(openedAt)) return false;
  const span = Date.now() - openedAt;
  if (span < 0) return false;
  return span < 3000;
}

app.post('/api/requests', asyncHandler(async (req, res) => {
  const clientIp =
    req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const {
    honeypot,
    name,
    firma,
    email,
    telefon,
    sonderzubehoer,
    nachricht,
    privacyConsent,
    veruntreuung,
    chosenPlanId,
    vehicleType,
    kaufpreis,
    baujahr,
    calculatedPrice,
  } = req.body || {};

  if (honeypot && typeof honeypot === 'string' && honeypot.trim() !== '') {
    return res.json({ success: true, message: 'Anfrage übermittelt' });
  }

  if (submittedTooFast(req.body)) {
    return res.status(400).json({
      success: false,
      error:
        'Sicherheitsprüfung: Das Formular wurde zu schnell abgesendet. Bitte versuche es erneut.',
    });
  }

  if (isIpRateLimited(`requests:${clientIp}`, REQUEST_LIMIT_PER_HOUR)) {
    return res.status(429).json({
      success: false,
      error:
        'Sie haben zu viele Anfragen gesendet. Bitte versuchen Sie es in einer Stunde noch einmal.',
    });
  }

  const trimmedName = (name || '').trim();
  if (!trimmedName || trimmedName.length < 2) {
    return res.status(400).json({ success: false, error: 'Bitte geben Sie Ihren Namen ein.' });
  }

  const trimmedEmail = (email || '').trim().toLowerCase();
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return res.status(400).json({
      success: false,
      error: 'Bitte geben Sie eine gültige E-Mail-Adresse ein.',
    });
  }

  if (!privacyConsent) {
    return res.status(400).json({
      success: false,
      error: 'Bitte stimmen Sie der Datenschutzerklärung zu.',
    });
  }

  // The price that goes into the inbox and both e-mails is always recalculated
  // here from the stored tariff configuration and the server clock. Whatever
  // the browser submitted is treated as display data only.
  const submittedVehicleType = vehicleType === 'wohnwagen' ? 'wohnwagen' : 'wohnmobil';
  const submittedPrice = Number(kaufpreis);
  if (!Number.isFinite(submittedPrice) || submittedPrice <= 0) {
    return res
      .status(400)
      .json({ success: false, error: 'Bitte geben Sie einen gültigen Neupreis ohne MwSt an.' });
  }

  const serverYear = new Date().getFullYear();
  const submittedBaujahr = Math.floor(Number(baujahr));
  if (
    !Number.isFinite(submittedBaujahr) ||
    submittedBaujahr < 1960 ||
    submittedBaujahr > serverYear + 1
  ) {
    return res
      .status(400)
      .json({ success: false, error: 'Bitte geben Sie ein gültiges Baujahr an.' });
  }

  const storedConfig = {
    ...defaultInsuranceConfig,
    ...((await getAppConfig('insuranceConfig')) || {}),
  };
  const calculation = calculateInsurancePlans(
    {
      vehicleType: submittedVehicleType,
      kaufpreis: submittedPrice,
      baujahr: submittedBaujahr,
      currentYear: serverYear,
    },
    storedConfig
  );

  const matchedPlan = calculation.plans.find((p) => p.planId === chosenPlanId) || null;
  // The optional extra is priced here as well, and only where the chosen
  // tariff actually offers it at this value.
  const wantsVeruntreuung = veruntreuung === true || veruntreuung === 'true';
  const veruntreuungPrice =
    wantsVeruntreuung && matchedPlan?.available && matchedPlan?.veruntreuungPrice
      ? matchedPlan.veruntreuungPrice
      : null;
  const basePrice = matchedPlan?.price ?? null;
  const authoritativePrice =
    basePrice === null
      ? null
      : Math.round((basePrice + (veruntreuungPrice || 0)) * 100) / 100;
  const authoritativeStatus = matchedPlan
    ? matchedPlan.statusText
    : 'Individuelles Angebot';
  const planLabel = matchedPlan?.name || 'Individuelle Anfrage';

  const clientPrice =
    calculatedPrice === null || calculatedPrice === undefined
      ? null
      : Number(calculatedPrice);
  const priceMismatch =
    clientPrice !== null &&
    authoritativePrice !== null &&
    Math.abs(clientPrice - authoritativePrice) > 0.009;
  if (priceMismatch) {
    console.warn(
      `[requests] Preisabweichung: Browser meldete ${clientPrice}, Server berechnete ${authoritativePrice} (${planLabel}, ${submittedVehicleType}, V=${calculation.roundedValue}).`
    );
  }

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);
  const newRequest = {
    id: `req-${crypto.randomBytes(4).toString('hex')}`,
    createdAt: nowStr,
    status: 'neu',
    notes: '',
    name: trimmedName,
    firma: (firma || '').trim(),
    email: trimmedEmail,
    telefon: (telefon || '').trim(),
    sonderzubehoer: (sonderzubehoer || '').trim(),
    nachricht: (nachricht || '').trim(),
    privacyConsent: true,
    privacyConsentAt: nowStr,
    chosenPlan: planLabel,
    chosenPlanId: matchedPlan ? matchedPlan.planId : 'allgemein',
    vehicleType: submittedVehicleType,
    kaufpreis: submittedPrice,
    roundedValue: calculation.roundedValue,
    baujahr: submittedBaujahr,
    vehicleAge: calculation.vehicleAge,
    calculatedPrice: authoritativePrice,
    basePrice,
    veruntreuung: veruntreuungPrice !== null,
    veruntreuungPrice,
    priceStatusText: authoritativePrice === null ? authoritativeStatus : null,
    emailSent: false,
    ...(priceMismatch ? { clientReportedPrice: clientPrice } : {}),
  };

  const settings = (await getAppConfig('generalSettings')) || {};
  const emailRes = await sendInsuranceEmails(newRequest, settings);
  newRequest.emailSent = emailRes.success;
  if (!emailRes.success) {
    newRequest.emailError = emailRes.error;
  }

  await insertRequest(newRequest);
  await recordAudit('REQUEST_CREATED', {
    id: newRequest.id,
    plan: newRequest.chosenPlan,
    email: newRequest.email,
  });

  res.json({
    success: true,
    requestId: newRequest.id,
    message:
      'Vielen Dank! Ihre Versicherungsanfrage wurde erfolgreich übermittelt. Sie erhalten in Kürze eine Bestätigung per E-Mail.',
  });
}));

// 4. Contact Form
app.post('/api/contact', asyncHandler(async (req, res) => {
  const clientIp =
    req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const { honeypot, name, email, telefon, nachricht, privacyConsent } =
    req.body || {};

  if (honeypot && typeof honeypot === 'string' && honeypot.trim() !== '') {
    return res.json({ success: true, message: 'Nachricht gesendet' });
  }

  if (submittedTooFast(req.body)) {
    return res
      .status(400)
      .json({ success: false, error: 'Sicherheitsprüfung: Bitte warten Sie einen Moment.' });
  }

  if (isIpRateLimited(`contact:${clientIp}`, REQUEST_LIMIT_PER_HOUR)) {
    return res
      .status(429)
      .json({ success: false, error: 'Zu viele Anfragen. Bitte versuchen Sie es später erneut.' });
  }

  if (!name || String(name).trim().length < 2) {
    return res.status(400).json({ success: false, error: 'Bitte geben Sie Ihren Namen ein.' });
  }

  const trimmedEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return res
      .status(400)
      .json({ success: false, error: 'Bitte geben Sie eine gültige E-Mail-Adresse ein.' });
  }

  if (!nachricht || String(nachricht).trim().length < 5) {
    return res.status(400).json({ success: false, error: 'Bitte geben Sie eine kurze Nachricht ein.' });
  }

  if (!privacyConsent) {
    return res
      .status(400)
      .json({ success: false, error: 'Bitte stimmen Sie der Datenschutzerklärung zu.' });
  }

  const settings = (await getAppConfig('generalSettings')) || {};
  const mailRes = await sendContactEmail(
    {
      name: String(name).trim(),
      email: trimmedEmail,
      telefon: String(telefon || '').trim(),
      nachricht: String(nachricht).trim(),
    },
    settings
  );

  if (!mailRes.success) {
    return res.status(500).json({ success: false, error: 'E-Mail-Versand fehlgeschlagen.' });
  }

  res.json({
    success: true,
    message: 'Vielen Dank für Ihre Nachricht! Wir melden uns zeitnah bei Ihnen.',
  });
}));

// 5. Admin Login & Logout
app.post('/api/admin/login', asyncHandler(async (req, res) => {
  const clientIp =
    req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const lock = checkLoginLockout(clientIp);
  if (lock.locked) {
    return res.status(429).json({
      success: false,
      error: `Zu viele Fehlversuche. Bitte versuchen Sie es in ${Math.ceil((lock.retryAfterSeconds || 60) / 60)} Minuten erneut.`,
    });
  }

  const { email, password } = req.body || {};
  const [storedEmail, storedHash] = await Promise.all([
    getAppConfig('adminEmail'),
    getAppConfig('adminPasswordHash'),
  ]);
  const expectedEmail = String(
    storedEmail || process.env.ADMIN_INITIAL_EMAIL || 'admin@cvb.com'
  )
    .trim()
    .toLowerCase();
  const submittedEmail = String(email || '').trim().toLowerCase();

  if (
    !submittedEmail ||
    submittedEmail !== expectedEmail ||
    !verifyPassword(String(password || ''), String(storedHash || ''))
  ) {
    recordFailedLogin(clientIp);
    return res.status(401).json({
      success: false,
      error: 'Ungültige E-Mail-Adresse oder falsches Passwort.',
    });
  }

  clearFailedLogins(clientIp);
  const token = signSessionToken(await getSessionEpoch());
  await recordAudit('ADMIN_LOGIN', { ip: clientIp });

  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 12 * 1000,
  });

  res.json({ success: true, token });
}));

app.post('/api/admin/logout', asyncHandler(async (_req, res) => {
  // Bumping the epoch makes the issued token unusable, so a copied cookie
  // cannot be replayed after logout.
  await bumpSessionEpoch();
  res.clearCookie(ADMIN_COOKIE_NAME);
  res.json({ success: true });
}));

app.get('/api/admin/session', asyncHandler(async (req, res) => {
  const epoch = await getSessionEpoch();
  res.json({ authenticated: verifySessionToken(extractToken(req), epoch) });
}));

app.get('/api/admin/data', requireAdmin, asyncHandler(async (_req, res) => {
  const [db, dbStats] = await Promise.all([getDb(), getDbStats()]);
  res.json({
    sections: db.sections,
    insuranceConfig: db.insuranceConfig,
    faqs: db.faqs,
    requests: db.requests,
    generalSettings: db.generalSettings,
    auditLog: db.auditLog.slice(0, 50),
    dbStats,
  });
}));

app.put('/api/admin/sections', requireAdmin, asyncHandler(async (req, res) => {
  const { sections } = req.body || {};
  const errors = validateSections(sections);
  if (errors.length > 0) {
    return res.status(400).json({ error: 'Ungültige Sektionsdaten', details: errors });
  }
  const saved = await replaceSections(sections);
  await recordAudit('SECTIONS_UPDATED', { count: saved.length });
  res.json({ success: true, sections: saved });
}));

app.put('/api/admin/insurance-config', requireAdmin, asyncHandler(async (req, res) => {
  const { insuranceConfig } = req.body || {};
  const errors = validateInsuranceConfig(insuranceConfig);
  if (errors.length > 0) {
    return res.status(400).json({
      error: `Ungültige Tarif-Konfiguration: ${errors.slice(0, 3).join(' ')}`,
      details: errors,
    });
  }
  const saved = await setAppConfig('insuranceConfig', insuranceConfig);
  await recordAudit('INSURANCE_CONFIG_UPDATED', { updatedAt: new Date().toISOString() });
  res.json({ success: true, insuranceConfig: saved });
}));

app.put('/api/admin/faqs', requireAdmin, asyncHandler(async (req, res) => {
  const { faqs } = req.body || {};
  const errors = validateFaqs(faqs);
  if (errors.length > 0) {
    return res.status(400).json({ error: 'Ungültige FAQ-Daten', details: errors });
  }
  const saved = await replaceFaqs(faqs);
  await recordAudit('FAQS_UPDATED', { count: saved.length });
  res.json({ success: true, faqs: saved });
}));

app.patch('/api/admin/requests/:id', requireAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const patch = {};

  if (req.body?.status !== undefined) {
    if (!['neu', 'in_bearbeitung', 'erledigt'].includes(req.body.status)) {
      return res.status(400).json({ error: 'Ungültiger Status' });
    }
    patch.status = req.body.status;
  }
  if (typeof req.body?.notes === 'string') {
    patch.notes = req.body.notes;
  }
  if (Object.keys(patch).length === 0) {
    return res.status(400).json({ error: 'Keine Änderungen übergeben' });
  }

  const updated = await updateRequest(id, patch);
  if (!updated) return res.status(404).json({ error: 'Anfrage nicht gefunden' });

  await recordAudit('REQUEST_UPDATED', { id, status: updated.status });
  res.json({ success: true, request: updated });
}));

app.delete('/api/admin/requests/:id', requireAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const removed = await deleteRequest(id);
  if (!removed) {
    return res.status(404).json({ error: 'Anfrage nicht gefunden' });
  }
  await recordAudit('REQUEST_DELETED', { id });
  res.json({ success: true });
}));

app.get('/api/admin/requests/export', requireAdmin, asyncHandler(async (_req, res) => {
  const db = await getDb();
  const headers = [
    'ID',
    'Datum',
    'Status',
    'Tarif',
    'Preis (EUR)',
    'Veruntreuung',
    'Veruntreuung (EUR)',
    'Tarifpreis ohne Zusatz (EUR)',
    'Name',
    'Firma',
    'E-Mail',
    'Telefon',
    'Fahrzeugart',
    'Neupreis ohne MwSt',
    'Gerundeter Wert',
    'Baujahr',
    'Fahrzeugalter',
    'Sonderzubehör',
    'Nachricht',
    'Interne Notizen',
    'E-Mail versendet',
    'E-Mail-Fehler',
  ];
  const rows = [...db.requests]
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
    .map((r) => [
      r.id,
      r.createdAt,
      r.status,
      r.chosenPlan,
      r.calculatedPrice !== null ? r.calculatedPrice : r.priceStatusText || '',
      r.veruntreuung ? 'ja' : 'nein',
      r.veruntreuungPrice ?? '',
      r.basePrice ?? '',
      r.name,
      r.firma || '',
      r.email,
      r.telefon || '',
      r.vehicleType,
      r.kaufpreis,
      r.roundedValue,
      r.baujahr,
      r.vehicleAge,
      r.sonderzubehoer || '',
      r.nachricht || '',
      r.notes || '',
      // Undefined means the request predates email tracking, which is not the
      // same as a confirmed failure, so it is reported separately.
      r.emailSent === true ? 'ja' : r.emailSent === false ? 'NEIN' : 'unbekannt',
      r.emailError || '',
    ]);
  const csvCell = (value) => {
    if (value === null || value === undefined) return '""';
    // German Excel expects a decimal comma; 2383.82 -> 2383,82.
    let text =
      typeof value === 'number' && Number.isFinite(value)
        ? String(value).replace('.', ',')
        : String(value);
    // A line break inside a quoted field splits the record for many readers,
    // which corrupted every row after a multi-line accessories entry.
    text = text.replace(/\r\n|\r|\n/g, ' ').trim();
    // A value a visitor typed must never be read as a formula by Excel/Calc,
    // but a phone number such as "+49 172 ..." is not a formula: prefixing it
    // leaves a visible apostrophe in the cell, because the escape only applies
    // to typed input, not to CSV import.
    if (/^=/.test(text) || (/^[+\-@\t]/.test(text) && /[(|!]/.test(text))) {
      text = `'${text}`;
    }
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="versicherungsanfragen.csv"');
  res.send(csv);
}));

app.put('/api/admin/settings', requireAdmin, asyncHandler(async (req, res) => {
  let generalSettings = (await getAppConfig('generalSettings')) || {};

  if (req.body?.generalSettings) {
    const errors = validateGeneralSettings(req.body.generalSettings);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], details: errors });
    }
    const patch = {};
    for (const [key, value] of Object.entries(req.body.generalSettings)) {
      patch[key] = typeof value === 'string' ? value.trim() : value;
    }
    generalSettings = await mergeGeneralSettings(patch);
    await recordAudit('SETTINGS_UPDATED', {
      recipientEmail: generalSettings.recipientEmail,
    });
  }

  if (req.body?.newPassword) {
    const storedHash = String((await getAppConfig('adminPasswordHash')) || '');
    if (!verifyPassword(String(req.body.currentPassword || ''), storedHash)) {
      return res.status(400).json({ error: 'Das aktuelle Passwort ist nicht korrekt.' });
    }
    if (String(req.body.newPassword).length < 8) {
      return res
        .status(400)
        .json({ error: 'Das neue Passwort muss mindestens 8 Zeichen lang sein.' });
    }
    await setAppConfig('adminPasswordHash', hashPassword(String(req.body.newPassword)));
    await recordAudit('ADMIN_PASSWORD_CHANGED', {});

    // Changing the password logs out every other session; the admin doing it
    // gets a fresh cookie on the new epoch and stays signed in here.
    const epoch = await bumpSessionEpoch();
    res.cookie(ADMIN_COOKIE_NAME, signSessionToken(epoch), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 12 * 1000,
    });
  }

  res.json({ success: true, generalSettings });
}));

app.get('/api/admin/upload', requireAdmin, (_req, res) => {
  const uploaded = fs.existsSync(UPLOAD_DIR)
    ? fs
        .readdirSync(UPLOAD_DIR)
        .filter((f) => LISTABLE_EXTS.has(path.extname(f).toLowerCase()))
        .map((f) => `/uploads/${f}`)
        .sort()
    : [];
  const staticImagesDir = path.join(process.cwd(), '..', 'frontend', 'public', 'images');
  const existing = fs.existsSync(staticImagesDir)
    ? fs
        .readdirSync(staticImagesDir)
        .filter((f) => LISTABLE_EXTS.has(path.extname(f).toLowerCase()))
        .map((f) => `/images/${f}`)
        .sort()
    : [];
  res.json({ images: [...uploaded, ...existing] });
});

app.post(
  '/api/admin/upload',
  requireAdmin,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Bitte wählen Sie eine gültige Bilddatei aus.' });
    }
    const url = `/uploads/${req.file.filename}`;
    await recordAudit('IMAGE_UPLOADED', { url, sizeBytes: req.file.size });
    res.json({ success: true, url });
  })
);

app.use((err, _req, res, _next) => {
  // Rejected uploads (wrong format, too large) are client errors, not faults.
  const isUploadError =
    err?.code === 'LIMIT_FILE_SIZE' || /Erlaubte Formate/.test(err?.message || '');
  if (isUploadError) {
    return res.status(400).json({
      error:
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Die Datei ist zu groß (maximal 5 MB).'
          : err.message,
    });
  }
  console.error('[Backend Error]', err);
  res.status(500).json({ error: 'Interner Serverfehler' });
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);

  const emailMode = getEmailMode();
  if (emailMode === 'resend') {
    console.log(
      `[Email] Modus: Resend | Absender: ${process.env.RESEND_FROM || '(RESEND_FROM fehlt!)'}` +
        ` | Zusatzempfänger ALERT_EMAIL: ${process.env.ALERT_EMAIL || '(nicht gesetzt)'}`
    );
  } else if (emailMode === 'smtp') {
    console.log(
      `[Email] Modus: SMTP über ${process.env.SMTP_HOST} | Absender: ${process.env.SMTP_FROM || '(SMTP_FROM fehlt)'}`
    );
  } else {
    console.warn(
      '[Email] Modus: SIMULATION - RESEND_API_KEY und SMTP-Zugangsdaten fehlen. ' +
        'Formulare werden gespeichert, aber keine E-Mails versendet.'
    );
  }
});
