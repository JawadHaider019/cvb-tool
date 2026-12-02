/**
 * Export every insurance request to CSV.
 *
 * Run this where the LIVE database is reachable (normally on the VPS, in this
 * backend's folder), because it reads DATABASE_URL from the environment or
 * from backend/.env:
 *
 *   node src/export-requests.mjs                     -> requests-export-<date>.csv
 *   node src/export-requests.mjs /tmp/anfragen.csv   -> that path
 *
 * The file is UTF-8 with BOM and semicolon-separated, so a German Excel opens
 * it with correct columns and umlauts by double-click.
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

function loadDotEnv() {
  const file = path.join(process.cwd(), '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    if (process.env[key] !== undefined) continue;
    process.env[key] = m[2].replace(/^["'](.*)["']$/, '$1');
  }
}

// Column header -> how to read it out of the stored request object.
const COLUMNS = [
  ['Anfrage-ID', (r) => r.id],
  ['Eingegangen am', (r) => r.createdAt],
  ['Status', (r) => r.status],
  ['Name', (r) => r.name],
  ['Firma', (r) => r.firma],
  ['E-Mail', (r) => r.email],
  ['Telefon', (r) => r.telefon],
  ['Fahrzeugart', (r) =>
    r.vehicleType === 'wohnmobil' ? 'Wohnmobil'
      : r.vehicleType === 'wohnwagen' ? 'Wohnwagen'
        : r.vehicleType],
  ['Kaufpreis (EUR)', (r) => r.kaufpreis],
  ['Gerundeter Fahrzeugwert V (EUR)', (r) => r.roundedValue],
  ['Baujahr', (r) => r.baujahr],
  ['Fahrzeugalter (Jahre)', (r) => r.vehicleAge],
  ['Sonderzubehör', (r) => r.sonderzubehoer],
  ['Tarif', (r) => r.chosenPlan],
  ['Tarif-ID', (r) => r.chosenPlanId],
  ['Jahresbeitrag (EUR)', (r) =>
    r.calculatedPrice === null || r.calculatedPrice === undefined
      ? (r.priceStatusText || 'Preis auf Anfrage')
      : r.calculatedPrice],
  ['Preis im Browser angezeigt (EUR)', (r) => r.clientReportedPrice],
  ['Nachricht', (r) => r.nachricht],
  ['Datenschutz bestätigt am', (r) => r.privacyConsentAt],
  ['E-Mail versendet', (r) => (r.emailSent ? 'ja' : 'NEIN')],
  ['E-Mail-Fehler', (r) => r.emailError],
  ['Interne Notizen', (r) => r.notes],
];

/** Format one value for a German Excel: decimal comma, no formula injection. */
function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s =
    typeof value === 'number' && Number.isFinite(value)
      ? String(value).replace('.', ',')
      : String(value);
  s = s.replace(/\r\n|\r|\n/g, ' ').trim();
  // Neutralise spreadsheet formulas, but leave phone numbers such as
  // "+49 170 1234567" alone: Excel imports those as plain text anyway.
  if (/^=/.test(s) || (/^[+\-@]/.test(s) && /[(|!]/.test(s))) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

async function main() {
  loadDotEnv();
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL ist nicht gesetzt (Umgebung oder backend/.env).');
    process.exit(1);
  }

  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });
  await client.connect();

  let rows;
  try {
    // Order by created_at, the submission time shown in the admin panel.
    // created_ts records when the row was written, which differs for requests
    // that were imported or re-entered later, so it is not the chronology
    // anyone reading this export expects.
    const res = await client.query(
      'SELECT data FROM requests ORDER BY created_at ASC, created_ts ASC NULLS LAST'
    );
    rows = res.rows.map((r) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data));
  } finally {
    await client.end();
  }

  const lines = [COLUMNS.map(([h]) => csvCell(h)).join(';')];
  for (const row of rows) {
    lines.push(COLUMNS.map(([, read]) => csvCell(read(row || {}))).join(';'));
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const target = process.argv[2] || `requests-export-${stamp}.csv`;
  fs.writeFileSync(target, '﻿' + lines.join('\r\n') + '\r\n', 'utf8');

  const notSent = rows.filter((r) => r && !r.emailSent).length;
  console.log(`${rows.length} Anfragen exportiert -> ${path.resolve(target)}`);
  if (rows.length > 0) {
    console.log(`Zeitraum: ${rows[0]?.createdAt} bis ${rows[rows.length - 1]?.createdAt}`);
  }
  console.log(`Davon ohne bestätigten E-Mail-Versand: ${notSent}`);
}

main().catch((err) => {
  console.error('Export fehlgeschlagen:', err.message);
  process.exit(1);
});
