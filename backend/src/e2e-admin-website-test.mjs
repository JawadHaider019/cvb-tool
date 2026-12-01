import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const FRONTEND_URL = process.env.E2E_FRONTEND_URL || 'http://127.0.0.1:3000';
const BACKEND_URL = process.env.E2E_BACKEND_URL || 'http://127.0.0.1:5000';
const ADMIN_EMAIL = process.env.ADMIN_INITIAL_EMAIL || 'admin@cvb.com';
const ADMIN_PASSWORD = process.env.ADMIN_INITIAL_PASSWORD;
if (!ADMIN_PASSWORD) {
  console.error(
    'ADMIN_INITIAL_PASSWORD ist nicht gesetzt. Bitte in backend/.env hinterlegen — Passwörter gehören nicht in den Quellcode.'
  );
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function api(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

async function main() {
  console.log('================================================================');
  console.log('INDUSTRIAL E2E TEST: POSTGRESQL + BACKEND + FRONTEND + ADMIN');
  console.log('================================================================\n');

  // 1. Verify PostgreSQL tables exist directly
  const tablesRes = await pool.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name"
  );
  const tableNames = tablesRes.rows.map((r) => r.table_name);
  for (const t of ['app_config', 'audit_log', 'faqs', 'requests', 'sections']) {
    assert.ok(tableNames.includes(t), `Missing PostgreSQL table: ${t}`);
  }
  console.log('[1/8] PostgreSQL schema verified:', tableNames.join(', '));

  // 2. Verify Health & Public Content through Backend and Frontend Proxy
  const health = await api(`${BACKEND_URL}/api/health`);
  assert.equal(health.status, 200);
  assert.equal(health.json?.status, 'ok');
  assert.equal(health.json?.database, 'PostgreSQL (pg)');

  const proxyHealth = await api(`${FRONTEND_URL}/api/health`);
  assert.equal(proxyHealth.status, 200);
  assert.equal(proxyHealth.json?.status, 'ok');
  console.log('[2/8] Backend & Frontend proxy health OK');

  // 3. Verify Unauthenticated Admin Endpoints Reject with 401
  for (const ep of [
    ['GET', '/api/admin/data'],
    ['PUT', '/api/admin/sections'],
    ['PUT', '/api/admin/insurance-config'],
    ['PUT', '/api/admin/faqs'],
    ['PUT', '/api/admin/settings'],
    ['GET', '/api/admin/requests/export'],
    ['GET', '/api/admin/upload'],
  ]) {
    const r = await api(`${FRONTEND_URL}${ep[1]}`, { method: ep[0] });
    assert.equal(r.status, 401, `Expected 401 on unauthenticated ${ep[0]} ${ep[1]}, got ${r.status}`);
  }
  console.log('[3/8] Unauthenticated admin endpoints properly return 401');

  // 4. Admin Login (negative + positive)
  const badLogin = await api(`${FRONTEND_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'wrong@cvb.com', password: 'wrong' }),
  });
  assert.equal(badLogin.status, 401);

  const login = await api(`${FRONTEND_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  assert.equal(login.status, 200, `Admin login failed: ${login.text}`);
  assert.equal(login.json?.success, true);
  const setCookie = login.headers.get('set-cookie') || '';
  const cookieMatch = setCookie.match(/cvb_admin_session=[^;]+/);
  assert.ok(cookieMatch, 'Missing cvb_admin_session cookie');
  const adminCookie = cookieMatch[0];
  const authHeaders = {
    'Content-Type': 'application/json',
    Cookie: adminCookie,
  };
  console.log('[4/8] Admin login verified with session cookie');

  // Snapshot original state for clean revert
  const origDataRes = await api(`${FRONTEND_URL}/api/admin/data`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(origDataRes.status, 200);
  const origData = origDataRes.json;
  const origSections = structuredClone(origData.sections);
  const origConfig = structuredClone(origData.insuranceConfig);
  const origFaqs = structuredClone(origData.faqs);
  const origSettings = structuredClone(origData.generalSettings);

  try {
    // 5. Admin Content Changes -> Saved in PostgreSQL -> Reflected Live on Website HTML
    const testMarker = `E2E_LIVE_${Date.now()}`;
    const updatedSections = structuredClone(origSections).map((s) => {
      if (s.id === 'hero') {
        return { ...s, ctaText: `Tarif ${testMarker}` };
      }
      if (s.id === 'trust') {
        return { ...s, appCardTitle: `App ${testMarker}` };
      }
      if (s.id === 'contact') {
        return { ...s, visible: true, accentWord: `BERATUNG_${testMarker}` };
      }
      return s;
    });

    const putSec = await api(`${FRONTEND_URL}/api/admin/sections`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ sections: updatedSections }),
    });
    assert.equal(putSec.status, 200);

    // Check PostgreSQL directly
    const pgSec = await pool.query("SELECT id, data FROM sections WHERE id IN ('hero','trust','contact')");
    const pgMap = Object.fromEntries(pgSec.rows.map((r) => [r.id, r.data]));
    assert.equal(pgMap.hero.ctaText, `Tarif ${testMarker}`);
    assert.equal(pgMap.trust.appCardTitle, `App ${testMarker}`);
    assert.equal(pgMap.contact.accentWord, `BERATUNG_${testMarker}`);

    // Check live Website SSR HTML
    const homeHtml1 = await api(`${FRONTEND_URL}/`);
    assert.equal(homeHtml1.status, 200);
    assert.ok(homeHtml1.text.includes(`Tarif ${testMarker}`), 'Hero CTA edit missing on live /');
    assert.ok(homeHtml1.text.includes(`App ${testMarker}`), 'AppCardTitle edit missing on live /');
    assert.ok(homeHtml1.text.includes(`BERATUNG_${testMarker}`), 'Contact accentWord edit missing on live /');

    // Toggle contact hidden and verify live / hides id="kontakt"
    const hiddenContactSections = updatedSections.map((s) =>
      s.id === 'contact' ? { ...s, visible: false } : s
    );
    await api(`${FRONTEND_URL}/api/admin/sections`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ sections: hiddenContactSections }),
    });
    const homeHidden = await api(`${FRONTEND_URL}/`);
    assert.ok(!homeHidden.text.includes(`BERATUNG_${testMarker}`), 'Hidden contact section still rendered on live /');

    // Restore original sections
    await api(`${FRONTEND_URL}/api/admin/sections`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ sections: origSections }),
    });
    console.log('[5/8] Admin section edits + visibility persisted in PostgreSQL & verified on live /');

    // 6. Admin Pricing + FAQ + SEO Settings -> PostgreSQL -> Live Website
    const modConfig = structuredClone(origConfig);
    modConfig.cvbPremium.wohnmobil.price = 3333.33;
    modConfig.wohnwagenActive = false;
    const putCfg = await api(`${FRONTEND_URL}/api/admin/insurance-config`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ insuranceConfig: modConfig }),
    });
    assert.equal(putCfg.status, 200);

    const pgCfg = await pool.query("SELECT value FROM app_config WHERE key = 'insuranceConfig'");
    assert.equal(pgCfg.rows[0].value.cvbPremium.wohnmobil.price, 3333.33);
    assert.equal(pgCfg.rows[0].value.wohnwagenActive, false);

    const contentCheck = await api(`${FRONTEND_URL}/api/content`);
    assert.equal(contentCheck.json.insuranceConfig.cvbPremium.wohnmobil.price, 3333.33);

    // FAQ add & live check
    const modFaqs = [
      ...origFaqs,
      {
        id: `faq-${testMarker}`,
        question: `E2E Frage ${testMarker}?`,
        answer: 'E2E Antwort.',
        sortOrder: origFaqs.length + 1,
        visible: true,
      },
    ];
    const putFaq = await api(`${FRONTEND_URL}/api/admin/faqs`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ faqs: modFaqs }),
    });
    assert.equal(putFaq.status, 200);
    const pgFaqCnt = await pool.query('SELECT COUNT(*)::int AS cnt FROM faqs');
    assert.equal(pgFaqCnt.rows[0].cnt, origFaqs.length + 1);
    const homeFaq = await api(`${FRONTEND_URL}/`);
    assert.ok(homeFaq.text.includes(`E2E Frage ${testMarker}?`), 'New FAQ missing on live /');

    // SEO Title edit & live <title> check
    const modSettings = { ...origSettings, pageTitle: `SEO_${testMarker}` };
    const putSet = await api(`${FRONTEND_URL}/api/admin/settings`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ generalSettings: modSettings }),
    });
    assert.equal(putSet.status, 200);
    const homeSeo = await api(`${FRONTEND_URL}/`);
    assert.ok(homeSeo.text.includes(`<title>SEO_${testMarker}</title>`), 'Updated SEO <title> missing on live /');

    // Image Upload & Proxy Serving Check
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );
    const fd = new FormData();
    fd.append('file', new Blob([png1x1], { type: 'image/png' }), 'e2e-test.png');
    const upRes = await fetch(`${FRONTEND_URL}/api/admin/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: fd,
    });
    assert.equal(upRes.status, 200);
    const upJson = await upRes.json();
    assert.ok(upJson.url?.startsWith('/uploads/'), `Unexpected upload URL: ${upJson.url}`);
    const imgFetch = await fetch(`${FRONTEND_URL}${upJson.url}`);
    assert.equal(imgFetch.status, 200, 'Uploaded image not reachable via frontend proxy');
    // Clean up uploaded file
    const uploadedPath = path.join(process.cwd(), 'uploads', path.basename(upJson.url));
    if (fs.existsSync(uploadedPath)) fs.unlinkSync(uploadedPath);

    console.log('[6/8] Admin pricing, FAQ, SEO <title>, & image upload persisted & verified live');
  } finally {
    // Always revert config, faqs, settings, sections
    await api(`${FRONTEND_URL}/api/admin/sections`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ sections: origSections }),
    });
    await api(`${FRONTEND_URL}/api/admin/insurance-config`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ insuranceConfig: origConfig }),
    });
    await api(`${FRONTEND_URL}/api/admin/faqs`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ faqs: origFaqs }),
    });
    await api(`${FRONTEND_URL}/api/admin/settings`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ generalSettings: origSettings }),
    });
  }

  // 7. User / Visitor Requests -> PostgreSQL -> Admin CRM -> CSV Export -> Cleanup
  const createdIds = [];
  try {
    // Spam checks
    const tooFast = await api(`${FRONTEND_URL}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        formOpenedAt: Date.now(),
        name: 'Fast Bot',
        email: 'bot@example.de',
        privacyConsent: true,
      }),
    });
    assert.equal(tooFast.status, 400);

    const noConsent = await api(`${FRONTEND_URL}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        formOpenedAt: Date.now() - 5000,
        name: 'No Consent',
        email: 'noconsent@example.de',
        privacyConsent: false,
      }),
    });
    assert.equal(noConsent.status, 400);

    // Real User 1 (Wohnmobil)
    const u1 = await api(`${FRONTEND_URL}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        honeypot: '',
        formOpenedAt: Date.now() - 6000,
        name: 'E2E Testuser Wohnmobil',
        firma: 'Test Camper GmbH',
        email: 'e2e-womo@example.de',
        telefon: '+49 170 111222',
        sonderzubehoer: 'Solar 200W, Markise',
        nachricht: 'Bitte Angebot senden.',
        privacyConsent: true,
        chosenPlan: 'CVB-Flex',
        chosenPlanId: 'cvbFlex',
        vehicleType: 'wohnmobil',
        kaufpreis: 72300,
        roundedValue: 73000,
        baujahr: 2024,
        vehicleAge: 2,
        calculatedPrice: 2609.26,
      }),
    });
    assert.equal(u1.status, 200);
    assert.ok(u1.json?.requestId);
    createdIds.push(u1.json.requestId);

    // Real User 2 (Wohnwagen)
    const u2 = await api(`${FRONTEND_URL}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        honeypot: '',
        formOpenedAt: Date.now() - 6000,
        name: 'E2E Testuser Wohnwagen',
        email: 'e2e-wowa@example.de',
        sonderzubehoer: 'Vorzelt',
        privacyConsent: true,
        chosenPlan: 'CVB-Flex',
        chosenPlanId: 'cvbFlex',
        vehicleType: 'wohnwagen',
        kaufpreis: 24100,
        roundedValue: 25000,
        baujahr: 2024,
        vehicleAge: 2,
        calculatedPrice: 912.5,
      }),
    });
    assert.equal(u2.status, 200);
    assert.ok(u2.json?.requestId);
    createdIds.push(u2.json.requestId);

    // Verify in PostgreSQL directly
    const pgReqs = await pool.query('SELECT id, status, chosen_plan, data FROM requests WHERE id = ANY($1)', [
      createdIds,
    ]);
    assert.equal(pgReqs.rowCount, 2, 'Both user requests must exist in PostgreSQL');

    // Admin updates status & notes
    const patchRes = await api(`${FRONTEND_URL}/api/admin/requests/${createdIds[0]}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'erledigt', notes: 'E2E geprueft' }),
    });
    assert.equal(patchRes.status, 200);
    const pgPatched = await pool.query('SELECT status, data FROM requests WHERE id = $1', [createdIds[0]]);
    assert.equal(pgPatched.rows[0].status, 'erledigt');
    assert.equal(pgPatched.rows[0].data.notes, 'E2E geprueft');

    // CSV Export check
    const csvRes = await api(`${FRONTEND_URL}/api/admin/requests/export`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.text.includes('E2E Testuser Wohnmobil'), 'CSV missing User 1');
    assert.ok(csvRes.text.includes('Solar 200W, Markise'), 'CSV missing Sonderzubehör');

    // Contact form check
    const contactRes = await api(`${FRONTEND_URL}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        honeypot: '',
        formOpenedAt: Date.now() - 5000,
        name: 'E2E Kontakt',
        email: 'kontakt@example.de',
        telefon: '+49 170 333444',
        nachricht: 'Hallo, ich habe eine Frage zur Flotte.',
        privacyConsent: true,
      }),
    });
    assert.equal(contactRes.status, 200);

    console.log('[7/8] User requests, PostgreSQL persistence, Admin CRM, CSV export & Contact OK');
  } finally {
    // Delete test requests so DB stays clean
    for (const id of createdIds) {
      await api(`${FRONTEND_URL}/api/admin/requests/${id}`, {
        method: 'DELETE',
        headers: { Cookie: adminCookie },
      });
    }
    const left = await pool.query('SELECT COUNT(*)::int AS cnt FROM requests WHERE id = ANY($1)', [
      createdIds,
    ]);
    assert.equal(left.rows[0].cnt, 0, 'Test requests cleanup failed');
    console.log('[8/8] Test records cleaned up; PostgreSQL restored to clean state');
  }

  await pool.end();
  console.log('\n================================================================');
  console.log('ALL E2E POSTGRESQL + BACKEND + ADMIN + WEBSITE TESTS PASSED 100%');
  console.log('================================================================');
}

main().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  pool.end().finally(() => process.exit(1));
});
