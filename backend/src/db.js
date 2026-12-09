import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import pg from 'pg';

const { Pool } = pg;
const LEGACY_DB_FILE = path.join(process.cwd(), 'data', 'db.json');

/** Fallback admin password for a fresh install when no env value is given. */
const DEFAULT_ADMIN_PASSWORD = 'cvb-versicherung-2027';

let _pool = null;
let _schemaReady = null;

function getPool() {
  if (_pool) return _pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL ist nicht gesetzt. Bitte PostgreSQL-Verbindungs-URL in backend/.env konfigurieren.'
    );
  }
  _pool = new Pool({
    connectionString,
    ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false,
  });
  return _pool;
}

async function ensureSchemaAndSeed() {
  if (_schemaReady) return _schemaReady;
  _schemaReady = (async () => {
    const pool = getPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS sections (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL,
        visible BOOLEAN NOT NULL DEFAULT TRUE,
        data JSONB NOT NULL
      );

      CREATE TABLE IF NOT EXISTS faqs (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL,
        visible BOOLEAN NOT NULL DEFAULT TRUE,
        question TEXT NOT NULL,
        answer TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS requests (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        created_ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        status TEXT NOT NULL DEFAULT 'neu',
        email TEXT NOT NULL,
        chosen_plan TEXT NOT NULL,
        vehicle_type TEXT NOT NULL,
        data JSONB NOT NULL
      );
      ALTER TABLE requests ADD COLUMN IF NOT EXISTS created_ts TIMESTAMPTZ NOT NULL DEFAULT NOW();
      CREATE INDEX IF NOT EXISTS idx_requests_created_ts ON requests(created_ts DESC);
      CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);

      CREATE TABLE IF NOT EXISTS app_config (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_log (
        id SERIAL PRIMARY KEY,
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        action TEXT NOT NULL,
        details JSONB NOT NULL DEFAULT '{}'::jsonb
      );
    `);

    const { rows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM sections');
    if (rows[0].cnt === 0) {
      let seed = null;
      if (fs.existsSync(LEGACY_DB_FILE)) {
        try {
          seed = JSON.parse(fs.readFileSync(LEGACY_DB_FILE, 'utf-8'));
          console.log(`[db] Seed aus ${LEGACY_DB_FILE} übernommen (Inhalte, nicht Zugangsdaten).`);
        } catch {
          seed = null;
        }
      }
      if (!seed) {
        seed = createDefaultDatabase();
      } else {
        // Never adopt a credential hash from a file on disk: the admin password
        // of a new installation always comes from ADMIN_INITIAL_PASSWORD.
        seed.adminPasswordHash = hashPassword(
          process.env.ADMIN_INITIAL_PASSWORD || DEFAULT_ADMIN_PASSWORD
        );
        seed.adminEmail =
          process.env.ADMIN_INITIAL_EMAIL || seed.adminEmail || 'admin@cvb.com';
        seed.sessionEpoch = 1;
        if (!process.env.ADMIN_INITIAL_PASSWORD) {
          console.warn(
            '[db] ADMIN_INITIAL_PASSWORD ist nicht gesetzt — es gilt das Standardpasswort. Bitte sofort im Adminbereich ändern.'
          );
        }
      }
      await writeSnapshotToPostgres(seed);
    }
  })().catch((err) => {
    _schemaReady = null;
    throw err;
  });
  return _schemaReady;
}

async function writeSnapshotToPostgres(snapshot) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'TRUNCATE TABLE sections, faqs, requests, app_config, audit_log RESTART IDENTITY'
    );

    for (let idx = 0; idx < (snapshot.sections || []).length; idx++) {
      const sec = snapshot.sections[idx];
      const order = sec.order ?? idx + 1;
      const normalized = { ...sec, order };
      await client.query(
        'INSERT INTO sections (id, sort_order, visible, data) VALUES ($1, $2, $3, $4::jsonb)',
        [String(sec.id), order, sec.visible !== false, JSON.stringify(normalized)]
      );
    }

    for (let idx = 0; idx < (snapshot.faqs || []).length; idx++) {
      const faq = snapshot.faqs[idx];
      await client.query(
        'INSERT INTO faqs (id, sort_order, visible, question, answer) VALUES ($1, $2, $3, $4, $5)',
        [
          String(faq.id),
          faq.sortOrder ?? idx + 1,
          faq.visible !== false,
          String(faq.question || ''),
          String(faq.answer || ''),
        ]
      );
    }

    for (const req of snapshot.requests || []) {
      await client.query(
        'INSERT INTO requests (id, created_at, status, email, chosen_plan, vehicle_type, data) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)',
        [
          String(req.id),
          String(req.createdAt || ''),
          String(req.status || 'neu'),
          String(req.email || ''),
          String(req.chosenPlan || ''),
          String(req.vehicleType || 'wohnmobil'),
          JSON.stringify(req),
        ]
      );
    }

    const cfgEntries = [
      ['insuranceConfig', snapshot.insuranceConfig || defaultInsuranceConfig],
      ['generalSettings', snapshot.generalSettings || {}],
      ['adminEmail', snapshot.adminEmail || process.env.ADMIN_INITIAL_EMAIL || 'admin@cvb.com'],
      ['adminPasswordHash', snapshot.adminPasswordHash || ''],
      ['sessionEpoch', Number(snapshot.sessionEpoch) || 1],
      ['versionHistory', snapshot.versionHistory || {}],
    ];
    for (const [k, v] of cfgEntries) {
      await client.query(
        'INSERT INTO app_config (key, value) VALUES ($1, $2::jsonb)',
        [k, JSON.stringify(v)]
      );
    }

    const logs = Array.isArray(snapshot.auditLog)
      ? [...snapshot.auditLog].slice(0, 200).reverse()
      : [];
    for (const entry of logs) {
      await client.query(
        'INSERT INTO audit_log (timestamp, action, details) VALUES ($1, $2, $3::jsonb)',
        [
          entry.timestamp || new Date().toISOString(),
          String(entry.action || ''),
          JSON.stringify(entry.details || {}),
        ]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, key] = (storedHash || '').split(':');
  if (!salt || !key) return false;
  const keyBuf = Buffer.from(key, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export const defaultInsuranceConfig = {
  wohnwagenActive: true,
  priceHintText:
    'Listenneupreis laut Hersteller ohne MwSt, ohne Rabatte, inkl. fest eingebautem Sonderzubehör.',
  cvbPlus: {
    name: 'CVB-Plus',
    deductibleVK: 1500,
    deductibleTK: 1500,
    wohnmobil: {
      steps: [
        { maxV: 59000, price: 2993.09 },
        { maxV: 84000, price: 3291.54 },
        { maxV: 101000, price: 3591.42 },
      ],
    },
    wohnwagen: {
      steps: [{ maxV: 50000, price: 1196.66 }],
    },
    benefits: [
      'Kfz-Haftpflicht: 100 Mio. € pauschal für Personen-, Sach- und Vermögensschäden, bei Personenschäden max. 15 Mio. € je geschädigte Person',
      'Vollkasko inkl. Teilkasko, Selbstbeteiligung 1.500 € je Schadenfall',
      'GAP-Deckung: für geleaste und kreditfinanzierte Fahrzeuge als beitragsfreie Zusatzleistung eingeschlossen',
      'Unterschlagung mitversichert, wenn bei der Fahrzeugübergabe nachweisbar: 1. Identitätsprüfung (Kopie Vorder- und Rückseite von Personalausweis oder Reisepass und Führerschein), 2. bargeldlose Zahlung (Kreditkarte, EC-Karte oder Banküberweisung)',
      'Zubehör mitversichert: verbundene Vorzelte, Markisen, Fahrradträger, Gasanlagen, Klimaanlagen und Satellitenschüsseln, sofern die bei Antragstellung angegebenen Gesamtwerte nicht überschritten werden',
    ],
  },
  cvbPremium: {
    name: 'CVB-Premium',
    deductibleVK: 1500,
    deductibleTK: 1500,
    wohnmobil: {
      maxV: 126000,
      price: 3250.0,
    },
    wohnwagen: {
      maxV: 50000,
      price: 1330.0,
    },
    benefits: [
      'Kfz-Haftpflicht für Wohnmobile/Wohnwagen bis 126.000 € Neupreis ohne MwSt: 100 Mio. € pauschal für Personen-, Sach- und Vermögensschäden, bei Personenschäden max. 15 Mio. € je geschädigte Person',
      'Vollkasko inkl. Teilkasko, Selbstbeteiligung 1.500 € je Schadenfall. Für Unterschlagung: 20 % des vertraglichen Erstattungswertes, mindestens 5.000 €',
      'Unterschlagung mitversichert, wenn bei der Fahrzeugübergabe nachweisbar: 1. Identitätsprüfung (Kopie Vorder- und Rückseite von Personalausweis oder Reisepass und Führerschein, Anlage von Kopien), 2. bargeldlose Zahlung (Kreditkarte, EC-Karte oder Banküberweisung), bevorzugt Banküberweisung, Kontoinhaber und Mieter identisch',
      'Zubehör mitversichert: verbundene Vorzelte, Markisen, Fahrradträger, Gasanlagen, Klimaanlagen und Satellitenschüsseln, sofern die bei Antragstellung angegebenen Gesamtwerte nicht überschritten werden (Sonderausstattungen bis max. 10.000 €)',
    ],
  },
  cvbFlex: {
    name: 'CVB-Flex',
    maxKaskoAge: 10,
    liabilityOnlyLabel: 'Nur Haftpflicht',
    wohnmobil: {
      deductibleVK: 2500,
      deductibleTK: 1500,
      minV: 50000,
      maxV: 150000,
      baseFixed: 1206.15,
      perThousandRate: 13.927,
      factor1: 1.15,
      factor2: 1.1,
      liabilityOnlyPrice: 1326.77,
      benefits: [
        'Kfz-Haftpflicht: 100 Mio. € pauschal, max. 15 Mio. € je versicherte Person',
        'Vollkasko 2.500 € / Teilkasko 1.500 € Selbstbeteiligung',
        'Veruntreuung inklusive',
        'Kasko für Fahrzeuge bis 10 Jahre',
        'Hagelschäden: 3.000 € Selbstbeteiligung je Schaden',
        'Saisonkennzeichen möglich (monatsweise Berechnung, Mindestprämie für 6 Monate)',
        'Optional: Schutzbrief ab 89,90 €/Jahr, Rechtsschutz 108 €/Jahr, SB-Reduzierer für Mieter',
      ],
    },
    wohnwagen: {
      deductibleVK: 1500,
      deductibleTK: 500,
      minV: 18000,
      maxV: 100000,
      baseFixed: 50.0,
      perThousandRate: 34.5,
      factor1: 1,
      factor2: 1,
      liabilityOnlyPrice: 100.0,
      benefits: [
        'Kfz-Haftpflicht: 100 Mio. € pauschal, max. 15 Mio. € je geschädigte Person',
        'Vollkasko 1.500 € / Teilkasko 500 € Selbstbeteiligung',
        'Veruntreuung inklusive',
        'Kasko für Fahrzeuge bis 10 Jahre',
        'Glasschäden: 500 € Selbstbeteiligung, Erstattung max. 3.000 €',
        'Hagelschäden: 3.000 € Selbstbeteiligung je Schaden',
        'Saisonkennzeichen möglich (monatsweise Berechnung, Mindestprämie für 6 Monate)',
        'Optional: Rechtsschutz 53,35 €/Jahr',
      ],
    },
  },
  cvbBasic: {
    name: 'CVB-Basic',
    // Einstiegstarif für 1–4 Fahrzeuge. Vollkasko und Teilkasko sind immer
    // zusammen versichert, Schutzbrief und Rechtsschutz gibt es hier nicht.
    //
    // roundToThousand: true rechnet mit dem auf volle 1.000 € aufgerundeten
    // Wert, den der Rechner ohnehin anzeigt und den die anderen drei Tarife
    // verwenden — für die 3 % ebenso wie für jede Staffel. false rechnet mit
    // dem eingegebenen Betrag.
    roundToThousand: true,
    // Einstiegspreis, den die Vergleichstabelle in der Tarifspalte zeigt.
    // Der Rechner rechnet immer mit der Formel oben; dieser Wert ist nur die
    // Hausnummer in der Tabelle, damit die Spalte zu den anderen drei passt.
    tableMonthlyFrom: 155,
    wohnmobil: {
      // Preis = baseFixed + percentOfValue % des Neupreises ohne MwSt.
      baseFixed: 600,
      percentOfValue: 3,
      maxV: 125000,
      deductibleVK: 1000,
      deductibleTK: 1000,
      // Ab diesem Wert (einschließlich) gilt die höhere Selbstbeteiligung.
      higherDeductibleFromV: 100000,
      higherDeductibleVK: 2500,
      higherDeductibleTK: 2500,
      veruntreuungSteps: [
        { maxV: 45000, price: 285.6 },
        { maxV: 55000, price: 351.05 },
        { maxV: 65000, price: 426.02 },
        { maxV: 75000, price: 495.04 },
        { maxV: 100000, price: 709.24 },
      ],
    },
    wohnwagen: {
      // Fester Jahresbeitrag, unabhängig vom Wert: Haftpflicht + Voll-/Teilkasko.
      haftpflichtPrice: 89.25,
      kaskoPrice: 749.7,
      maxV: 125000,
      // Nur bis zu diesem Fahrzeugalter versicherbar (Jahre seit Erstzulassung).
      maxAgeYears: 3,
      deductibleVK: 1000,
      deductibleTK: 1000,
      veruntreuungSteps: [
        { maxV: 15000, price: 104.72 },
        { maxV: 30000, price: 209.44 },
      ],
    },
    veruntreuungLabel: 'Veruntreuungsversicherung (optional)',
    benefits: [
      'Für Vermieter mit 1 bis 4 Fahrzeugen.',
      'Vollkasko und Teilkasko immer zusammen versichert.',
      'Kein Schutzbrief und kein Rechtsschutz enthalten.',
      'Veruntreuungsversicherung optional zubuchbar.',
    ],
    footnote:
      'Prämien sind inkl. 19% Versicherungssteuer. Versicherungsgrundlage ist der Listenneupreis ohne MwSt.',
  },
  priceFootnote: 'Alle Preise sind Jahresbeiträge inkl. Versicherungssteuer.',
};

export function createDefaultDatabase() {
  const defaultPassword = process.env.ADMIN_INITIAL_PASSWORD || DEFAULT_ADMIN_PASSWORD;

  return {
    sections: [
      {
        id: 'hero',
        label: 'Hero-Bereich',
        visible: true,
        order: 1,
        badge: 'CARAVAN-VERMIETER-BUND // SELBSTFAHRERVERMIETVERSICHERUNG',
        title: 'Wohnmobil und Wohnwagen vermieten',
        accentWord: 'und versichern',
        subtitle:
          'Versicherungslösungen und Services für Vermieter und die, die es werden wollen.',
        body: 'Beim Caravan-Vermieter-Bund handelt es sich um ein B2B Netzwerk für ambitionierte Wohnmobilvermieter.\nWir bieten professionelle Lösungen bereits ab dem 1. Wohnmobil oder Wohnwagen.\nFür Vermieter ab 10 Fahrzeugen haben wir eine Flottenlösung, die besonders attraktiv ist.',
        ctaText: 'Tarif jetzt berechnen',
        secondaryCtaText: 'Fragen & Beratung',
        image: '/images/luxury_camper_hero.jpg',
        imageAlt: 'Wohnmobile vor alpiner Bergkulisse in der Abenddämmerung',
      },
      {
        id: 'intro',
        label: 'Überblick & Service (Intro)',
        visible: true,
        order: 2,
        badge: 'FÜR WOHNMOBIL- UND WOHNWAGEN-VERMIETER',
        title: 'Versicherungslösungen für Selbstfahrervermietung',
        subtitle:
          'Beim Caravan-Vermieter-Bund (CVB) erhalten Sie rechtssichere, praxiserprobte Versicherungskonzepte speziell für Mietfahrzeuge.',
        body: 'Ob Einzelvermieter mit einem Wohnmobil oder wachsende Flotte: Herkömmliche Privat-Policen schließen die gewerbliche Selbstfahrervermietung aus. Mit unseren Rahmenverträgen CVB-Plus, CVB-Premium und CVB-Flex sichern Sie Haftpflicht, Vollkasko, Teilkasko und Veruntreuung transparent und zuverlässig ab — bereits ab dem 1. Wohnmobil oder Wohnwagen. Für Vermieter ab 10 Fahrzeugen bieten wir zudem individuelle Flottenlösungen an.',
        image: '/images/hero_motorhome_handover.jpg',
        imageAlt: 'Übergabe eines gemieteten Wohnmobils',
      },
      {
        id: 'calculator',
        label: 'Versicherungs-Preisrechner',
        visible: true,
        order: 3,
        badge: 'LIVE-TARIFRECHNER 2027',
        title: 'Ihren passenden CVB-Tarif sofort berechnen',
        subtitle:
          'Wählen Sie Fahrzeugart, Neupreis ohne MwSt und Baujahr. Sie sehen sofort alle verfügbaren Tarife im direkten Vergleich.',
      },
      {
        id: 'plans',
        label: 'Die CVB-Lösungen im Detail',
        visible: true,
        order: 4,
        badge: 'TARIFÜBERSICHT',
        title: 'Die CVB-Lösungen im Detail',
        subtitle:
          'Drei abgestimmte Konzepte für unterschiedliche Anforderungen — vom bewährten Allrounder bis zum flexiblen Tarif für erfahrene Vermieter.',
      },
      {
        id: 'comparison',
        label: 'Paket-Vergleichstabelle',
        visible: true,
        order: 5,
        badge: 'PREISE AB DEM 1. FAHRZEUG',
        title: 'Für jeden das passende Paket',
        subtitle:
          'Maßgeschneiderte Lösungen für Deinen Bedarf: Transparente Konditionen ab dem 1. Fahrzeug mit verlässlichen Jahresbeiträgen.',
      },
      {
        id: 'trust',
        label: 'Vorteile & Vertrauen (CVB)',
        visible: true,
        order: 6,
        badge: 'WARUM ÜBER DEN CVB VERSICHERN?',
        title: 'Ein Ansprechpartner, klare Regeln, speziell für Vermieter',
        subtitle:
          'Als B2B-Netzwerk für professionelle Wohnmobil- und Caravan-Vermieter kennen wir die Praxis der Fahrzeugvermietung bis ins Detail.',
        image: '/images/luxury_motorhome_alps.jpg',
        imageAlt: 'Wohnmobil in den Alpen',
        items: [
          {
            title: 'Speziell für Selbstfahrervermietfahrzeuge',
            text: 'Keine Grauzonen wie bei privaten Kfz-Policen — alle Tarife sind ausdrücklich für die gewerbliche und private Vermietung an Selbstfahrer konzipiert.',
          },
          {
            title: 'Persönliche Beratung & ein Ansprechpartner',
            text: 'Von der Fahrzeugzulassung über die eVB-Nummer bis zum Schadenfall steht Ihnen ein spezialisiertes Team direkt zur Seite.',
          },
          {
            title: 'Ab dem 1. Fahrzeug bis zur Flotte',
            text: 'Einstieg bereits mit einem einzelnen Wohnmobil oder Wohnwagen möglich — mit klaren Jahresbeiträgen ohne versteckte Überraschungen.',
          },
          {
            title: 'Unterschlagung & Zubehör abgesichert',
            text: 'Je nach Tarif ist das Veruntreuungsrisiko bei ordnungsgemäßer Übergabe sowie typisches Campingzubehör bereits mitversichert.',
          },
        ],
      },
      {
        id: 'app',
        label: 'CVB Vermieter-App',
        visible: true,
        order: 7,
        badge: 'MOBILE VERMIETER-APP',
        title: 'Mehr erfahren in unserer',
        accentWord: 'CVB Vermieter-APP',
        subtitle:
          'Wer mehr über den Caravan-Vermieter-Bund erfahren möchte, kann sich die CVB Vermieter-App auf sein Smartphone laden und hat als Kunde alle Informationen jederzeit griffbereit.',
      },
      {
        id: 'faq',
        label: 'Häufige Fragen (FAQ)',
        visible: true,
        order: 8,
        badge: 'FAQ',
        title: 'Häufige Fragen zur Vermietversicherung',
        subtitle:
          'Antworten auf die wichtigsten Fragen rund um Wechsel, Zulassung, Wohnwagen und Flottenlösungen.',
      },
      {
        id: 'contact',
        label: 'Kontakt & Persönliche Anfrage',
        visible: true,
        order: 9,
        badge: 'KONTAKT',
        title: 'Fragen oder individuelles Fahrzeug außerhalb der Tabelle?',
        accentWord: 'BERATUNG',
        subtitle:
          'Senden Sie uns direkt Ihre Anfrage — wir melden uns zeitnah persönlich bei Ihnen.',
      },
    ],
    insuranceConfig: defaultInsuranceConfig,
    faqs: [
      {
        id: 'faq-1',
        question: 'Wie wird gewechselt, wenn der Wagen bereits angemeldet ist?',
        answer:
          'Ein Versicherungswechsel bei bereits zugelassenen Fahrzeugen ist unkompliziert möglich. Wir prüfen gemeinsam den Kündigungszeitpunkt Ihres bestehenden Vertrags und stellen Ihnen rechtzeitig die neue eVB-Nummer für die Umstellung als Selbstfahrervermietfahrzeug zur Verfügung.',
        sortOrder: 1,
        visible: true,
      },
      {
        id: 'faq-2',
        question:
          'Unser Fahrzeug ist privat angemeldet, kann ich zu einer Vermieter-Versicherung wechseln?',
        answer:
          'Ja. Sobald das Fahrzeug vermietet wird, ist eine klassische Privatversicherung in der Regel nicht mehr ausreichend. Wir unterstützen Sie beim sauberen Übergang in eine anerkannte Selbstfahrervermietversicherung über den CVB.',
        sortOrder: 2,
        visible: true,
      },
      {
        id: 'faq-3',
        question: 'Finde ich als Wohnwagenvermieter auch eine Lösung?',
        answer:
          'Ja, alle drei CVB-Tarife (CVB-Plus, CVB-Premium und CVB-Flex) bieten spezielle Konditionen für vermietete Wohnwagen. Wählen Sie im Rechner oben einfach „Wohnwagen“ aus.',
        sortOrder: 3,
        visible: true,
      },
      {
        id: 'faq-4',
        question: 'Wir haben mehr als 10 Fahrzeuge, gibt es dafür Flottenlösungen?',
        answer:
          'Ja! Für Vermieter ab 10 Fahrzeugen bieten wir über den Caravan-Vermieter-Bund attraktive Flottenlösungen an. Nutzen Sie einfach unser Anfrageformular für ein individuelles Angebot.',
        sortOrder: 4,
        visible: true,
      },
      {
        id: 'faq-5',
        question: 'Was ist beim Versicherungswechsel zu beachten?',
        answer:
          'Achten Sie auf die Kündigungsfristen Ihres bisherigen Versicherers sowie auf die korrekte Eintragung als Selbstfahrervermietfahrzeug bei der Zulassungsstelle. Bei Fragen begleiten wir Sie Schritt für Schritt. Die neue Gesellschaft fragt nach der RENTA, dem Schadensverlauf der letzten 24 Monate bei der Vorversicherung. Diese ist beim Versicherungswechsel zu erbringen.',
        sortOrder: 5,
        visible: true,
      },
      {
        id: 'faq-6',
        question: 'Zusatzversicherungen',
        answer:
          'Über den CVB erhalten unsere Kunden die Möglichkeit, eine „Selbstbehaltversicherung“ mit oder ohne Reiserücktrittsversicherung anbieten zu können. Damit kann der Mieter seinen Selbstbehalt bei einem Kaskoschaden auf 250,- € Eigenanteil/Schadensereignis versichern.',
        sortOrder: 6,
        visible: true,
      },
      {
        id: 'faq-7',
        question: 'Pannenschutzbrief',
        answer:
          'Wer vermietet, sollte einen Pannenschutzbrief für sein Fahrzeug haben. Dieser unterstützt bei einer Panne in Europa und koordiniert die Bergung oder das Abschleppen nach einer Panne. Ggf. werden die Gäste in einem Hotel untergebracht, wieder nach Hause gebracht usw. Dies kann der Mieter in einem fernen Land meist nicht organisieren.\nDer Schutzbrief ist keine Kostenübernahme-Flat.\nBeim Tarif CVB-Premium ist der Pannenschutzbrief enthalten. Bei allen anderen Lösungen sollte der Schutzbrief hinzugebucht werden. Der CVB bietet zwei Lösungen ab 89,90 € / Jahr an.',
        sortOrder: 7,
        visible: true,
      },
      {
        id: 'faq-8',
        question: 'CVB-Tipp: Richtig wechseln',
        answer:
          'Wer seinen Schadensverlauf nicht kennt, kann nicht sicher sein, dass die neue Gesellschaft den Vermieter nimmt. Daher empfehlen wir folgende Vorgehensweise:\n\n1. RENTA bei der Vorversicherung anfragen.\n2. Mit der RENTA bei der neuen Gesellschaft anfragen.\n3. Bei Zusage der neuen Gesellschaft kann die bestehende Versicherung fristgerecht gekündigt werden.\n\nBei belasteter RENTA erst kündigen, wenn die neue Gesellschaft zugesagt hat.',
        sortOrder: 8,
        visible: true,
      },
      {
        id: 'faq-9',
        question: 'Was ist die RENTA?',
        answer:
          'Die RENTA ist der Schadensverlauf der letzten 24 Monate beim Vorversicherer. Die neue Gesellschaft behält sich vor, schadensträchtige Kunden nicht anzunehmen. Die RENTA kann beim Vorversicherer bzw. der aktuellen Gesellschaft unkompliziert angefragt werden.',
        sortOrder: 9,
        visible: true,
      },
    ],
    requests: [],
    generalSettings: {
      recipientEmail: 'Versicherungsanfrage@caravan-vermieter-bund.de',
      senderName: 'SelbstfahrerVermietversicherung.online',
      contactEmail: 'info@caravan-vermieter-bund.de',
      contactPhone: '+49 (0) 172 21 111 89',
      companyName: 'Caravan-Vermieter-Bund (CVB) / DS-Caravaning GmbH',
      companyAddress: 'Wiesenstr. 48, 41372 Niederkrüchten',
      cvbWebsiteUrl: 'https://caravan-vermieter-bund.de',
      pageTitle:
        'SelbstfahrerVermietversicherung.online | CVB Versicherungsrechner für Wohnmobil & Wohnwagen',
      pageDescription:
        'Selbstfahrervermietversicherung für Wohnmobile und Wohnwagen vom Caravan-Vermieter-Bund (CVB). Jetzt CVB-Plus, CVB-Premium und CVB-Flex 2027 live berechnen und unverbindlich anfragen.',
      tickerText:
        'OFFIZIELLE SELBSTFAHRERVERMIETVERSICHERUNG DES CARAVAN-VERMIETER-BUND (CVB) · TARIFE 2027 LIVE BERECHNEN · WOHNMOBIL & WOHNWAGEN AB DEM 1. FAHRZEUG · PERSÖNLICHE BERATUNG',
    },
    adminEmail: process.env.ADMIN_INITIAL_EMAIL || 'admin@cvb.com',
    adminPasswordHash: hashPassword(defaultPassword),
    versionHistory: {},
    auditLog: [],
  };
}

export async function getDb() {
  await ensureSchemaAndSeed();
  const pool = getPool();

  const [secRes, faqRes, reqRes, cfgRes, auditRes] = await Promise.all([
    pool.query('SELECT data, sort_order, visible FROM sections ORDER BY sort_order ASC'),
    pool.query('SELECT id, sort_order, visible, question, answer FROM faqs ORDER BY sort_order ASC'),
    pool.query('SELECT data FROM requests ORDER BY created_ts DESC, created_at DESC'),
    pool.query('SELECT key, value FROM app_config'),
    pool.query('SELECT timestamp, action, details FROM audit_log ORDER BY id DESC LIMIT 200'),
  ]);

  const cfgMap = Object.fromEntries(cfgRes.rows.map((r) => [r.key, r.value]));

  return {
    sections: secRes.rows.map((r) => ({
      ...r.data,
      order: r.sort_order,
      visible: Boolean(r.visible),
    })),
    // Stored values win, but a tariff added in a later release still shows up
    // instead of being missing until someone saves the admin form once.
    insuranceConfig: { ...defaultInsuranceConfig, ...(cfgMap.insuranceConfig || {}) },
    faqs: faqRes.rows.map((r) => ({
      id: r.id,
      question: r.question,
      answer: r.answer,
      sortOrder: r.sort_order,
      visible: Boolean(r.visible),
    })),
    requests: reqRes.rows.map((r) => r.data),
    generalSettings: cfgMap.generalSettings || {},
    adminEmail:
      typeof cfgMap.adminEmail === 'string' && cfgMap.adminEmail
        ? cfgMap.adminEmail
        : process.env.ADMIN_INITIAL_EMAIL || 'admin@cvb.com',
    adminPasswordHash: typeof cfgMap.adminPasswordHash === 'string' ? cfgMap.adminPasswordHash : '',
    versionHistory: cfgMap.versionHistory || {},
    auditLog: auditRes.rows.map((r) => ({
      timestamp: r.timestamp instanceof Date ? r.timestamp.toISOString() : String(r.timestamp),
      action: r.action,
      details: r.details || {},
    })),
  };
}

/* ------------------------------------------------------------------ *
 * Targeted writes.
 *
 * Every mutation below touches only the rows it owns. Nothing reads the
 * whole database, mutates it in memory and writes it back — that pattern
 * made concurrent writes (two visitors submitting at the same moment, or
 * a visitor submitting while the admin saves a price) silently drop rows.
 * ------------------------------------------------------------------ */

export async function insertRequest(request) {
  await ensureSchemaAndSeed();
  await getPool().query(
    `INSERT INTO requests (id, created_at, status, email, chosen_plan, vehicle_type, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [
      String(request.id),
      String(request.createdAt || ''),
      String(request.status || 'neu'),
      String(request.email || ''),
      String(request.chosenPlan || ''),
      String(request.vehicleType || 'wohnmobil'),
      JSON.stringify(request),
    ]
  );
  return request;
}

/**
 * Patch a single request. Status and notes are updated inside the JSONB
 * payload and in the indexed column in one statement, so a concurrent
 * insert or another patch cannot be lost.
 * @returns {object|null} the updated request, or null if the id is unknown
 */
export async function updateRequest(id, patch) {
  await ensureSchemaAndSeed();
  const params = [String(id)];
  let dataExpr = 'data';
  let statusAssign = '';

  if (typeof patch.status === 'string') {
    params.push(patch.status);
    dataExpr = `jsonb_set(${dataExpr}, '{status}', to_jsonb($${params.length}::text), true)`;
    statusAssign = `, status = $${params.length}`;
  }
  if (typeof patch.notes === 'string') {
    params.push(patch.notes);
    dataExpr = `jsonb_set(${dataExpr}, '{notes}', to_jsonb($${params.length}::text), true)`;
  }

  const { rows } = await getPool().query(
    `UPDATE requests SET data = ${dataExpr}${statusAssign} WHERE id = $1 RETURNING data`,
    params
  );
  return rows[0]?.data ?? null;
}

export async function deleteRequest(id) {
  await ensureSchemaAndSeed();
  const { rowCount } = await getPool().query('DELETE FROM requests WHERE id = $1', [
    String(id),
  ]);
  return rowCount > 0;
}

/** Replace the section list (one logical document edited by the admin). */
export async function replaceSections(sections) {
  await ensureSchemaAndSeed();
  const normalized = sections.map((sec, idx) => ({ ...sec, order: idx + 1 }));
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM sections');
    for (const sec of normalized) {
      await client.query(
        'INSERT INTO sections (id, sort_order, visible, data) VALUES ($1, $2, $3, $4::jsonb)',
        [String(sec.id), sec.order, sec.visible !== false, JSON.stringify(sec)]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return normalized;
}

export async function replaceFaqs(faqs) {
  await ensureSchemaAndSeed();
  const normalized = faqs.map((faq, idx) => ({ ...faq, sortOrder: idx + 1 }));
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM faqs');
    for (const faq of normalized) {
      await client.query(
        'INSERT INTO faqs (id, sort_order, visible, question, answer) VALUES ($1, $2, $3, $4, $5)',
        [
          String(faq.id),
          faq.sortOrder,
          faq.visible !== false,
          String(faq.question || ''),
          String(faq.answer || ''),
        ]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return normalized;
}

export async function getAppConfig(key, fallback = null) {
  await ensureSchemaAndSeed();
  const { rows } = await getPool().query('SELECT value FROM app_config WHERE key = $1', [
    key,
  ]);
  return rows.length > 0 ? rows[0].value : fallback;
}

export async function setAppConfig(key, value) {
  await ensureSchemaAndSeed();
  await getPool().query(
    `INSERT INTO app_config (key, value) VALUES ($1, $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, JSON.stringify(value)]
  );
  return value;
}

/* ---- Admin session epoch (token revocation) ---- */

let _epochCache = { value: null, readAt: 0 };
const EPOCH_CACHE_MS = 10_000;

/** Current session epoch; every token must carry this value to be accepted. */
export async function getSessionEpoch() {
  const now = Date.now();
  if (_epochCache.value !== null && now - _epochCache.readAt < EPOCH_CACHE_MS) {
    return _epochCache.value;
  }
  const stored = await getAppConfig('sessionEpoch', 0);
  const value = Number(stored) || 0;
  _epochCache = { value, readAt: now };
  return value;
}

/** Invalidate all existing admin sessions and return the new epoch. */
export async function bumpSessionEpoch() {
  const next = (await getSessionEpoch()) + 1;
  await setAppConfig('sessionEpoch', next);
  _epochCache = { value: next, readAt: Date.now() };
  return next;
}

/** Merge a patch into the stored generalSettings without a full-DB rewrite. */
export async function mergeGeneralSettings(patch) {
  await ensureSchemaAndSeed();
  const { rows } = await getPool().query(
    `INSERT INTO app_config (key, value) VALUES ('generalSettings', $1::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = app_config.value || EXCLUDED.value
     RETURNING value`,
    [JSON.stringify(patch)]
  );
  return rows[0].value;
}

export async function getDbStats() {
  await ensureSchemaAndSeed();
  const pool = getPool();
  const [s, f, r, a] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS cnt FROM sections'),
    pool.query('SELECT COUNT(*)::int AS cnt FROM faqs'),
    pool.query('SELECT COUNT(*)::int AS cnt FROM requests'),
    pool.query('SELECT COUNT(*)::int AS cnt FROM audit_log'),
  ]);
  return {
    engine: 'PostgreSQL (pg)',
    file: 'PostgreSQL',
    counts: {
      sections: s.rows[0].cnt,
      faqs: f.rows[0].cnt,
      requests: r.rows[0].cnt,
      auditLog: a.rows[0].cnt,
    },
  };
}

/**
 * Append one audit entry and keep the log bounded. Fire-and-forget safe:
 * a failing audit write must never fail the request it describes.
 */
export async function recordAudit(action, details = {}) {
  try {
    await ensureSchemaAndSeed();
    await getPool().query(
      'INSERT INTO audit_log (action, details) VALUES ($1, $2::jsonb)',
      [String(action), JSON.stringify(details)]
    );
    await getPool().query(
      `DELETE FROM audit_log WHERE id < (
         SELECT MIN(id) FROM (SELECT id FROM audit_log ORDER BY id DESC LIMIT 200) keep
       )`
    );
  } catch (err) {
    console.error('[Audit]', err?.message || err);
  }
}

