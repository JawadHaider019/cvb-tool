import { defaultInsuranceConfig } from './default-config.js';

export function getBackendUrl() {
  return (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    'http://127.0.0.1:5000'
  ).replace(/\/+$/, '');
}

const FALLBACK_CONTENT = {
  sections: [],
  insuranceConfig: defaultInsuranceConfig,
  faqs: [],
  generalSettings: {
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
};

/**
 * A usable insurance config must carry all three tariffs with the fields the
 * calculator reads. Anything else (an empty config, a half-saved config, or a
 * reply from a different service listening on the configured port) is ignored
 * in favour of the built-in defaults, so the homepage degrades instead of
 * crashing.
 */
function isUsableInsuranceConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  const { cvbPlus, cvbPremium, cvbFlex } = cfg;
  const hasSteps = (v) => Array.isArray(v?.steps) && v.steps.length > 0;
  const hasFlexVehicle = (v) =>
    v && typeof v === 'object' && Number.isFinite(v.maxV) && Number.isFinite(v.baseFixed);

  return Boolean(
    cvbPlus &&
      hasSteps(cvbPlus.wohnmobil) &&
      hasSteps(cvbPlus.wohnwagen) &&
      cvbPremium &&
      Number.isFinite(cvbPremium.wohnmobil?.price) &&
      Number.isFinite(cvbPremium.wohnwagen?.price) &&
      cvbFlex &&
      Number.isFinite(cvbFlex.maxKaskoAge) &&
      hasFlexVehicle(cvbFlex.wohnmobil) &&
      hasFlexVehicle(cvbFlex.wohnwagen)
  );
}

function normalizeContent(raw) {
  if (!raw || typeof raw !== 'object') return FALLBACK_CONTENT;

  // Stored values win, but a tariff added in a later release is filled in from
  // the defaults rather than arriving half-missing.
  const insuranceConfig = isUsableInsuranceConfig(raw.insuranceConfig)
    ? { ...defaultInsuranceConfig, ...raw.insuranceConfig }
    : defaultInsuranceConfig;

  if (insuranceConfig === defaultInsuranceConfig && raw.insuranceConfig) {
    console.error(
      '[content] Unbrauchbare Tarif-Konfiguration vom Backend erhalten — Standardtarife werden verwendet.'
    );
  }

  return {
    sections: Array.isArray(raw.sections) ? raw.sections : [],
    insuranceConfig,
    faqs: Array.isArray(raw.faqs) ? raw.faqs : [],
    generalSettings: {
      ...FALLBACK_CONTENT.generalSettings,
      ...(raw.generalSettings && typeof raw.generalSettings === 'object'
        ? raw.generalSettings
        : {}),
    },
  };
}

export async function fetchPublicContent() {
  try {
    const res = await fetch(`${getBackendUrl()}/api/content`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      console.warn(`[content] Backend antwortete mit HTTP ${res.status}.`);
      return FALLBACK_CONTENT;
    }
    return normalizeContent(await res.json());
  } catch (err) {
    console.warn('[content] Backend nicht erreichbar:', err?.message || err);
    return FALLBACK_CONTENT;
  }
}

export async function fetchAdminSession(cookieHeader) {
  try {
    const res = await fetch(`${getBackendUrl()}/api/admin/session`, {
      cache: 'no-store',
      headers: cookieHeader ? { cookie: cookieHeader } : {},
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.authenticated);
  } catch {
    return false;
  }
}
