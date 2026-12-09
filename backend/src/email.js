import nodemailer from 'nodemailer';
import { formatEuroDE, formatEuroIntDE } from './calculator.js';

function createTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);

  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export function getEmailMode() {
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return 'smtp';
  }
  return 'simulation';
}

// Read lazily: dotenv.config() in server.js runs after this module is imported.
function isProduction() {
  return process.env.NODE_ENV === 'production';
}

async function sendViaResend({ from, to, replyTo, subject, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;

  if (!process.env.RESEND_FROM) {
    console.warn(
      `[Email] RESEND_FROM ist nicht gesetzt - es wird ${from} verwendet. ` +
        'Resend lehnt Absender auf nicht verifizierten Domains ab (HTTP 403).'
    );
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM || from,
      to: Array.isArray(to) ? to : [to],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      text,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Resend HTTP ${res.status}: ${errText || res.statusText}`);
  }
  return res.json();
}

function getAdminRecipients(settings) {
  const primary = (settings?.recipientEmail || '').trim();
  const alert = (process.env.ALERT_EMAIL || '').trim();
  const list = [];
  if (primary) list.push(primary);
  if (alert && alert.toLowerCase() !== primary.toLowerCase()) {
    list.push(alert);
  }
  return list.length > 0 ? list : ['Versicherungsanfrage@caravan-vermieter-bund.de'];
}

export async function sendInsuranceEmails(request, settings) {
  const useResend = Boolean(process.env.RESEND_API_KEY);
  const transporter = useResend ? null : createTransporter();
  const senderAddress =
    process.env.SMTP_FROM || 'no-reply@selbstfahrervermietversicherung.online';
  const fromHeader = `"${settings.senderName || 'SelbstfahrerVermietversicherung.online'}" <${senderAddress}>`;
  const recipients = getAdminRecipients(settings);

  const vehicleLabel =
    request.vehicleType === 'wohnmobil' ? 'Wohnmobil' : 'Wohnwagen';
  const priceDisplay =
    request.calculatedPrice !== null
      ? `${formatEuroDE(request.calculatedPrice)} (Jahresbeitrag inkl. Versicherungssteuer)`
      : request.priceStatusText || 'Preis auf Anfrage';

  const adminSubject = `Neue Versicherungsanfrage: ${request.chosenPlan} – ${request.name} (${vehicleLabel})`;

  const adminText = [
    `Neue Versicherungsanfrage über ${settings.senderName}`,
    ``,
    `--- Gewählter Tarif & Berechnung ---`,
    `Tarif: ${request.chosenPlan}`,
    `Berechneter Preis: ${priceDisplay}`,
    `Fahrzeugart: ${vehicleLabel}`,
    `Neupreis ohne MwSt: ${formatEuroIntDE(request.kaufpreis)}`,
    `Gerundeter Fahrzeugwert (V): ${formatEuroIntDE(request.roundedValue)}`,
    `Zusatzbaustein Veruntreuung: ${
      request.veruntreuung
        ? `ja (+${formatEuroDE(request.veruntreuungPrice)}, Tarif ${formatEuroDE(request.basePrice)})`
        : 'nein'
    }`,
    `Baujahr: ${request.baujahr} (Fahrzeugalter: ${request.vehicleAge} Jahre)`,
    `Fest eingebautes Sonderzubehör: ${request.sonderzubehoer || '-'}`,
    ``,
    `--- Kontaktdaten des Interessenten ---`,
    `Name: ${request.name}`,
    `Firma: ${request.firma || '-'}`,
    `E-Mail: ${request.email}`,
    `Telefon: ${request.telefon || '-'}`,
    `Nachricht: ${request.nachricht || '-'}`,
    ``,
    `Datenschutz bestätigt: Ja (${request.privacyConsentAt})`,
    `Eingegangen am: ${request.createdAt}`,
    `Anfrage-ID: ${request.id}`,
  ].join('\n');

  const visitorSubject = `Ihre Versicherungsanfrage bei ${settings.senderName}`;
  const visitorText = [
    `Guten Tag ${request.name},`,
    ``,
    `vielen Dank für Ihre Versicherungsanfrage über SelbstfahrerVermietversicherung.online.`,
    `Wir haben Ihre Anfrage zu folgendem Tarif erhalten und melden uns kurzfristig persönlich bei Ihnen:`,
    ``,
    `Tarif: ${request.chosenPlan}`,
    `Fahrzeugart: ${vehicleLabel}`,
    `Neupreis ohne MwSt: ${formatEuroIntDE(request.kaufpreis)}`,
    `Baujahr: ${request.baujahr}`,
    ...(request.veruntreuung
      ? [`Zusatzbaustein: Veruntreuung (+${formatEuroDE(request.veruntreuungPrice)})`]
      : []),
    `Fest eingebautes Sonderzubehör: ${request.sonderzubehoer || '-'}`,
    `Kalkulierter Jahresbeitrag: ${priceDisplay}`,
    ``,
    `Bei Rückfragen erreichen Sie uns jederzeit unter ${settings.contactEmail} oder ${settings.contactPhone}.`,
    ``,
    `Mit freundlichen Grüßen`,
    `Ihr Team von SelbstfahrerVermietversicherung.online`,
    `Caravan-Vermieter-Bund (CVB)`,
  ].join('\n');

  if (!useResend && !transporter) {
    if (isProduction()) {
      console.error(
        '[Email Error] Kein E-Mail-Versand konfiguriert: weder RESEND_API_KEY noch ' +
          'SMTP_HOST/SMTP_USER/SMTP_PASS sind in dieser Umgebung gesetzt. ' +
          `Anfrage ${request.id} wurde gespeichert, aber NICHT per E-Mail versendet.`
      );
      return {
        success: false,
        error: 'E-Mail-Versand nicht konfiguriert (RESEND_API_KEY bzw. SMTP fehlt).',
      };
    }
    console.log(
      `[SMTP Simulation] E-Mail an ${recipients.join(', ')} | Betreff: ${adminSubject}`
    );
    console.log(adminText);
    console.log(
      `[SMTP Simulation] Bestätigung an ${request.email} | Betreff: ${visitorSubject}`
    );
    return { success: true };
  }

  try {
    if (useResend) {
      await sendViaResend({
        from: fromHeader,
        to: recipients,
        replyTo: request.email,
        subject: adminSubject,
        text: adminText,
      });

      await sendViaResend({
        from: fromHeader,
        to: request.email,
        subject: visitorSubject,
        text: visitorText,
      });

      console.log(
        `[Email] Resend akzeptiert: Anfrage ${request.id} an ${recipients.join(', ')} ` +
          `und Bestätigung an ${request.email}.`
      );
    } else {
      await transporter.sendMail({
        from: fromHeader,
        to: recipients.join(', '),
        replyTo: request.email,
        subject: adminSubject,
        text: adminText,
      });

      await transporter.sendMail({
        from: fromHeader,
        to: request.email,
        subject: visitorSubject,
        text: visitorText,
      });
    }

    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unbekannter E-Mail-Fehler';
    console.error('[Email Error]', message);
    return { success: false, error: message };
  }
}

export async function sendContactEmail(payload, settings) {
  const useResend = Boolean(process.env.RESEND_API_KEY);
  const transporter = useResend ? null : createTransporter();
  const senderAddress =
    process.env.SMTP_FROM || 'no-reply@selbstfahrervermietversicherung.online';
  const fromHeader = `"${settings.senderName || 'SelbstfahrerVermietversicherung.online'}" <${senderAddress}>`;
  const recipients = getAdminRecipients(settings);

  const subject = `Neue Kontaktanfrage von ${payload.name}`;
  const text = [
    `Neue allgemeine Kontaktanfrage über ${settings.senderName}`,
    ``,
    `Name: ${payload.name}`,
    `E-Mail: ${payload.email}`,
    `Telefon: ${payload.telefon || '-'}`,
    ``,
    `Nachricht:`,
    payload.nachricht,
  ].join('\n');

  const visitorSubject = `Ihre Nachricht an ${settings.senderName || 'SelbstfahrerVermietversicherung.online'}`;
  const visitorText = [
    `Guten Tag ${payload.name},`,
    ``,
    `vielen Dank für Ihre Nachricht an SelbstfahrerVermietversicherung.online.`,
    `Wir haben Ihre Anfrage erhalten und melden uns kurzfristig persönlich bei Ihnen.`,
    ``,
    `Ihre Nachricht:`,
    payload.nachricht,
    ``,
    `Bei Rückfragen erreichen Sie uns jederzeit unter ${settings.contactEmail} oder ${settings.contactPhone}.`,
    ``,
    `Mit freundlichen Grüßen`,
    `Ihr Team von SelbstfahrerVermietversicherung.online`,
    `Caravan-Vermieter-Bund (CVB)`,
  ].join('\n');

  if (!useResend && !transporter) {
    if (isProduction()) {
      console.error(
        '[Email Error] Kein E-Mail-Versand konfiguriert: weder RESEND_API_KEY noch ' +
          'SMTP_HOST/SMTP_USER/SMTP_PASS sind in dieser Umgebung gesetzt. ' +
          'Kontaktanfrage wurde NICHT versendet.'
      );
      return {
        success: false,
        error: 'E-Mail-Versand nicht konfiguriert (RESEND_API_KEY bzw. SMTP fehlt).',
      };
    }
    console.log(`[SMTP Simulation] Kontakt-E-Mail an ${recipients.join(', ')}`);
    console.log(text);
    console.log(
      `[SMTP Simulation] Bestätigung an ${payload.email} | Betreff: ${visitorSubject}`
    );
    return { success: true };
  }

  try {
    if (useResend) {
      await sendViaResend({
        from: fromHeader,
        to: recipients,
        replyTo: payload.email,
        subject,
        text,
      });
    } else {
      await transporter.sendMail({
        from: fromHeader,
        to: recipients.join(', '),
        replyTo: payload.email,
        subject,
        text,
      });
    }

    // The visitor confirmation is secondary: the enquiry has already reached
    // the team, so a failure here is logged but must not report the contact
    // form as failed to the visitor.
    try {
      if (useResend) {
        await sendViaResend({
          from: fromHeader,
          to: payload.email,
          subject: visitorSubject,
          text: visitorText,
        });
      } else {
        await transporter.sendMail({
          from: fromHeader,
          to: payload.email,
          subject: visitorSubject,
          text: visitorText,
        });
      }
      console.log(
        `[Email] Kontaktanfrage an ${recipients.join(', ')} und Bestätigung an ${payload.email} versendet.`
      );
    } catch (confirmErr) {
      const confirmMessage =
        confirmErr instanceof Error ? confirmErr.message : 'Unbekannter E-Mail-Fehler';
      console.error(
        `[Email Error] Kontaktanfrage an ${recipients.join(', ')} wurde versendet, ` +
          `aber die Bestätigung an ${payload.email} schlug fehl: ${confirmMessage}`
      );
    }

    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unbekannter E-Mail-Fehler';
    console.error('[Email Error]', message);
    return { success: false, error: message };
  }
}

