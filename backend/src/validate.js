/**
 * Server-side payload validation for the admin API.
 *
 * The calculator reads every price and rule from the stored configuration,
 * so a structurally incomplete config would break the public homepage.
 * Nothing is written unless it validates here.
 */

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string';

function checkNumber(errors, path, value, { min = 0, max = Number.MAX_SAFE_INTEGER, allowZero = true } = {}) {
  if (!isNum(value)) {
    errors.push(`${path}: Zahl erwartet.`);
    return false;
  }
  if (value < min || value > max) {
    errors.push(`${path}: Wert muss zwischen ${min} und ${max} liegen.`);
    return false;
  }
  if (!allowZero && value === 0) {
    errors.push(`${path}: Wert darf nicht 0 sein.`);
    return false;
  }
  return true;
}

function checkBenefits(errors, path, value) {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push(`${path}: mindestens eine Leistungszeile erforderlich.`);
    return;
  }
  if (!value.every(isStr)) {
    errors.push(`${path}: Leistungszeilen müssen Text sein.`);
  }
}

/** Optional non-negative floor that must not exceed a given ceiling. */
function checkOptionalFloor(errors, path, value, ceiling) {
  if (value === undefined || value === null || value === '') return;
  if (!checkNumber(errors, path, value, { min: 0 })) return;
  if (isNum(ceiling) && value > ceiling) {
    errors.push(`${path}: Mindestwert darf nicht über dem Höchstwert liegen.`);
  }
}

function checkSteps(errors, path, steps) {
  if (!Array.isArray(steps) || steps.length === 0) {
    errors.push(`${path}: mindestens eine Preisstufe erforderlich.`);
    return;
  }
  steps.forEach((step, i) => {
    if (!step || typeof step !== 'object') {
      errors.push(`${path}[${i}]: Preisstufe ungültig.`);
      return;
    }
    checkNumber(errors, `${path}[${i}].maxV`, step.maxV, { min: 1 });
    checkNumber(errors, `${path}[${i}].price`, step.price, { min: 0 });
  });
}

function checkFlexVehicle(errors, path, v) {
  if (!v || typeof v !== 'object') {
    errors.push(`${path}: Konfiguration fehlt.`);
    return;
  }
  checkNumber(errors, `${path}.deductibleVK`, v.deductibleVK, { min: 0 });
  checkNumber(errors, `${path}.deductibleTK`, v.deductibleTK, { min: 0 });
  checkNumber(errors, `${path}.minV`, v.minV, { min: 0 });
  checkNumber(errors, `${path}.maxV`, v.maxV, { min: 1 });
  checkNumber(errors, `${path}.baseFixed`, v.baseFixed, { min: 0 });
  checkNumber(errors, `${path}.perThousandRate`, v.perThousandRate, { min: 0 });
  checkNumber(errors, `${path}.factor1`, v.factor1, { min: 0, allowZero: false });
  checkNumber(errors, `${path}.factor2`, v.factor2, { min: 0, allowZero: false });
  checkNumber(errors, `${path}.liabilityOnlyPrice`, v.liabilityOnlyPrice, { min: 0 });
  checkOptionalFloor(errors, `${path}.minInsurableV`, v.minInsurableV, v.maxV);
  if (isNum(v.minV) && isNum(v.maxV) && v.maxV < v.minV) {
    errors.push(`${path}: Höchstwert darf nicht kleiner als der Mindestwert sein.`);
  }
  checkBenefits(errors, `${path}.benefits`, v.benefits);
}

/**
 * @param {unknown} cfg
 * @returns {string[]} list of German error messages (empty = valid)
 */
export function validateInsuranceConfig(cfg) {
  const errors = [];
  if (!cfg || typeof cfg !== 'object') {
    return ['Tarif-Konfiguration fehlt.'];
  }

  if (typeof cfg.wohnwagenActive !== 'boolean') {
    errors.push('wohnwagenActive: Ja/Nein-Wert erwartet.');
  }
  for (const key of ['priceFootnote', 'priceHintText']) {
    if (cfg[key] !== undefined && !isStr(cfg[key])) {
      errors.push(`${key}: Text erwartet.`);
    }
  }

  // CVB-Plus
  const plus = cfg.cvbPlus;
  if (!plus || typeof plus !== 'object') {
    errors.push('cvbPlus: Konfiguration fehlt.');
  } else {
    if (!isStr(plus.name) || !plus.name.trim()) errors.push('cvbPlus.name: Text erwartet.');
    checkNumber(errors, 'cvbPlus.deductibleVK', plus.deductibleVK, { min: 0 });
    checkNumber(errors, 'cvbPlus.deductibleTK', plus.deductibleTK, { min: 0 });
    checkSteps(errors, 'cvbPlus.wohnmobil.steps', plus.wohnmobil?.steps);
    checkSteps(errors, 'cvbPlus.wohnwagen.steps', plus.wohnwagen?.steps);
    for (const vk of ['wohnmobil', 'wohnwagen']) {
      const steps = plus[vk]?.steps;
      const topStep = Array.isArray(steps)
        ? Math.max(...steps.map((st) => Number(st?.maxV) || 0))
        : undefined;
      checkOptionalFloor(errors, `cvbPlus.${vk}.minV`, plus[vk]?.minV, topStep);
    }
    checkBenefits(errors, 'cvbPlus.benefits', plus.benefits);
  }

  // CVB-Premium
  const prem = cfg.cvbPremium;
  if (!prem || typeof prem !== 'object') {
    errors.push('cvbPremium: Konfiguration fehlt.');
  } else {
    if (!isStr(prem.name) || !prem.name.trim()) errors.push('cvbPremium.name: Text erwartet.');
    checkNumber(errors, 'cvbPremium.deductibleVK', prem.deductibleVK, { min: 0 });
    checkNumber(errors, 'cvbPremium.deductibleTK', prem.deductibleTK, { min: 0 });
    for (const vk of ['wohnmobil', 'wohnwagen']) {
      const v = prem[vk];
      if (!v || typeof v !== 'object') {
        errors.push(`cvbPremium.${vk}: Konfiguration fehlt.`);
        continue;
      }
      checkNumber(errors, `cvbPremium.${vk}.maxV`, v.maxV, { min: 1 });
      checkNumber(errors, `cvbPremium.${vk}.price`, v.price, { min: 0 });
      checkOptionalFloor(errors, `cvbPremium.${vk}.minV`, v.minV, v.maxV);
    }
    checkBenefits(errors, 'cvbPremium.benefits', prem.benefits);
  }

  // CVB-Flex
  const flex = cfg.cvbFlex;
  if (!flex || typeof flex !== 'object') {
    errors.push('cvbFlex: Konfiguration fehlt.');
  } else {
    if (!isStr(flex.name) || !flex.name.trim()) errors.push('cvbFlex.name: Text erwartet.');
    checkNumber(errors, 'cvbFlex.maxKaskoAge', flex.maxKaskoAge, { min: 0, max: 100 });
    if (flex.liabilityOnlyLabel !== undefined && !isStr(flex.liabilityOnlyLabel)) {
      errors.push('cvbFlex.liabilityOnlyLabel: Text erwartet.');
    }
    checkFlexVehicle(errors, 'cvbFlex.wohnmobil', flex.wohnmobil);
    checkFlexVehicle(errors, 'cvbFlex.wohnwagen', flex.wohnwagen);
  }

  // CVB-Basic. The tariff may be missing from an older stored configuration;
  // the app fills it in from the defaults, so only check it when it is there.
  const basic = cfg.cvbBasic;
  if (basic !== undefined) {
    if (!basic || typeof basic !== 'object') {
      errors.push('cvbBasic: Konfiguration fehlt.');
    } else {
      if (!isStr(basic.name) || !basic.name.trim()) errors.push('cvbBasic.name: Text erwartet.');
      if (basic.roundToThousand !== undefined && typeof basic.roundToThousand !== 'boolean') {
        errors.push('cvbBasic.roundToThousand: Ja/Nein-Wert erwartet.');
      }
      if (basic.tableMonthlyFrom !== undefined) {
        checkNumber(errors, 'cvbBasic.tableMonthlyFrom', basic.tableMonthlyFrom, { min: 0 });
      }

      const wm = basic.wohnmobil;
      if (!wm || typeof wm !== 'object') {
        errors.push('cvbBasic.wohnmobil: Konfiguration fehlt.');
      } else {
        checkNumber(errors, 'cvbBasic.wohnmobil.baseFixed', wm.baseFixed, { min: 0 });
        checkNumber(errors, 'cvbBasic.wohnmobil.percentOfValue', wm.percentOfValue, { min: 0, max: 100 });
        checkNumber(errors, 'cvbBasic.wohnmobil.maxV', wm.maxV, { min: 1 });
        checkNumber(errors, 'cvbBasic.wohnmobil.deductibleVK', wm.deductibleVK, { min: 0 });
        checkNumber(errors, 'cvbBasic.wohnmobil.deductibleTK', wm.deductibleTK, { min: 0 });
        checkNumber(errors, 'cvbBasic.wohnmobil.higherDeductibleFromV', wm.higherDeductibleFromV, { min: 0 });
        checkNumber(errors, 'cvbBasic.wohnmobil.higherDeductibleVK', wm.higherDeductibleVK, { min: 0 });
        checkNumber(errors, 'cvbBasic.wohnmobil.higherDeductibleTK', wm.higherDeductibleTK, { min: 0 });
        checkSteps(errors, 'cvbBasic.wohnmobil.veruntreuungSteps', wm.veruntreuungSteps);
      }

      const ww = basic.wohnwagen;
      if (!ww || typeof ww !== 'object') {
        errors.push('cvbBasic.wohnwagen: Konfiguration fehlt.');
      } else {
        checkNumber(errors, 'cvbBasic.wohnwagen.haftpflichtPrice', ww.haftpflichtPrice, { min: 0 });
        checkNumber(errors, 'cvbBasic.wohnwagen.kaskoPrice', ww.kaskoPrice, { min: 0 });
        checkNumber(errors, 'cvbBasic.wohnwagen.maxV', ww.maxV, { min: 1 });
        checkNumber(errors, 'cvbBasic.wohnwagen.maxAgeYears', ww.maxAgeYears, { min: 0, max: 100 });
        checkNumber(errors, 'cvbBasic.wohnwagen.deductibleVK', ww.deductibleVK, { min: 0 });
        checkNumber(errors, 'cvbBasic.wohnwagen.deductibleTK', ww.deductibleTK, { min: 0 });
        checkSteps(errors, 'cvbBasic.wohnwagen.veruntreuungSteps', ww.veruntreuungSteps);
      }
      checkBenefits(errors, 'cvbBasic.benefits', basic.benefits);
    }
  }

  return errors;
}

export function validateSections(sections) {
  const errors = [];
  if (!Array.isArray(sections)) return ['Sektionsdaten müssen eine Liste sein.'];
  const seen = new Set();
  sections.forEach((sec, i) => {
    if (!sec || typeof sec !== 'object') {
      errors.push(`Sektion ${i + 1}: ungültig.`);
      return;
    }
    if (!isStr(sec.id) || !sec.id.trim()) {
      errors.push(`Sektion ${i + 1}: id fehlt.`);
      return;
    }
    if (seen.has(sec.id)) errors.push(`Sektion "${sec.id}": doppelte id.`);
    seen.add(sec.id);
    for (const key of ['badge', 'title', 'subtitle', 'body', 'image', 'imageAlt', 'ctaText', 'secondaryCtaText', 'accentWord', 'label']) {
      if (sec[key] !== undefined && sec[key] !== null && !isStr(sec[key])) {
        errors.push(`Sektion "${sec.id}": ${key} muss Text sein.`);
      }
    }
    if (sec.items !== undefined && !Array.isArray(sec.items)) {
      errors.push(`Sektion "${sec.id}": items muss eine Liste sein.`);
    }
  });
  return errors;
}

export function validateFaqs(faqs) {
  const errors = [];
  if (!Array.isArray(faqs)) return ['FAQ-Daten müssen eine Liste sein.'];
  const seen = new Set();
  faqs.forEach((faq, i) => {
    if (!faq || typeof faq !== 'object') {
      errors.push(`FAQ ${i + 1}: ungültig.`);
      return;
    }
    if (!isStr(faq.id) || !faq.id.trim()) errors.push(`FAQ ${i + 1}: id fehlt.`);
    else if (seen.has(faq.id)) errors.push(`FAQ "${faq.id}": doppelte id.`);
    else seen.add(faq.id);
    if (!isStr(faq.question) || !faq.question.trim()) errors.push(`FAQ ${i + 1}: Frage fehlt.`);
    if (!isStr(faq.answer) || !faq.answer.trim()) errors.push(`FAQ ${i + 1}: Antwort fehlt.`);
  });
  return errors;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateGeneralSettings(patch) {
  const errors = [];
  if (!patch || typeof patch !== 'object') return ['Einstellungen ungültig.'];
  for (const key of ['recipientEmail', 'contactEmail']) {
    if (patch[key] !== undefined) {
      if (!isStr(patch[key]) || !EMAIL_RE.test(patch[key].trim())) {
        errors.push(`${key}: Bitte eine gültige E-Mail-Adresse angeben.`);
      }
    }
  }
  if (patch.cvbWebsiteUrl !== undefined && patch.cvbWebsiteUrl !== '') {
    if (!isStr(patch.cvbWebsiteUrl) || !/^https?:\/\/.+/i.test(patch.cvbWebsiteUrl.trim())) {
      errors.push('cvbWebsiteUrl: Bitte eine vollständige URL mit https:// angeben.');
    }
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined && value !== null && !isStr(value)) {
      errors.push(`${key}: Text erwartet.`);
    }
  }
  return errors;
}
