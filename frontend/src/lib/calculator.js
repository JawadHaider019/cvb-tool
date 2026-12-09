/**
 * Round to exact 2 decimal places using integer-cent arithmetic to prevent float drift.
 * @param {number} value
 * @returns {number}
 */
export function roundCents(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Round UP purchase price to the next full 1,000 € step (e.g. 72,300 -> 73,000).
 * @param {number} price
 * @returns {number}
 */
export function roundUpToThousand(price) {
  if (!Number.isFinite(price) || price <= 0) return 0;
  return Math.ceil(price / 1000) * 1000;
}

/**
 * Format a numeric Euro amount in German style: 2.207,65 €
 * @param {number} value
 * @returns {string}
 */
export function formatEuroDE(value) {
  return (
    value.toLocaleString('de-DE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + ' €'
  );
}

/**
 * Format an integer Euro amount in German style without decimals: 50.000 €
 * @param {number} value
 * @returns {string}
 */
export function formatEuroIntDE(value) {
  return value.toLocaleString('de-DE', { maximumFractionDigits: 0 }) + ' €';
}

/** Benefit lists are rendered with .map(), so never hand back a non-array. */
function asList(value) {
  return Array.isArray(value) ? value : [];
}

/**
 * Helper to look up a price from sorted tier steps [{ maxV, price }].
 * Returns null below `minV` or above the last step's maxV.
 */
function lookupStepPrice(roundedValue, steps, minV = 0) {
  if (!Array.isArray(steps) || steps.length === 0 || roundedValue <= 0) {
    return null;
  }
  if (roundedValue < (Number(minV) || 0)) {
    return null;
  }
  const sorted = [...steps].sort((a, b) => a.maxV - b.maxV);
  for (const step of sorted) {
    if (roundedValue <= step.maxV) {
      return step.price;
    }
  }
  return null;
}

/**
 * Pure deterministic insurance calculator engine (2027 Tariffs).
 * Every price, rate, threshold, deductible, and rule is read from `config` (nothing hard-coded).
 * @param {object} input
 * @param {object} config
 * @returns {object}
 */
export function calculateInsurancePlans(input, config) {
  const currentYear = input.currentYear ?? new Date().getFullYear();
  const roundedValue = roundUpToThousand(input.kaufpreis);
  const vehicleAge = Math.max(0, currentYear - input.baujahr);
  const isWohnmobil = input.vehicleType === 'wohnmobil';

  const plusCfg = config.cvbPlus;
  const premCfg = config.cvbPremium;
  const flexCfg = config.cvbFlex;

  // If Wohnwagen is selected and Wohnwagen prices are not active yet -> all plans "Preis auf Anfrage"
  if (!isWohnmobil && !config.wohnwagenActive) {
    const unavailablePlans = [
      {
        planId: 'cvb_basic',
        name: config.cvbBasic?.name || 'CVB-Basic',
        available: false,
        statusText: 'Preis auf Anfrage',
        price: null,
        deductibleVK: config.cvbBasic?.wohnwagen?.deductibleVK ?? null,
        deductibleTK: config.cvbBasic?.wohnwagen?.deductibleTK ?? null,
        isRecommended: false,
        isLiabilityOnly: false,
        specialNote: null,
        benefits: asList(config.cvbBasic?.benefits),
        veruntreuungPrice: null,
        veruntreuungLabel:
          config.cvbBasic?.veruntreuungLabel || 'Veruntreuungsversicherung (optional)',
        footnote: config.cvbBasic?.footnote || null,
      },
      {
        planId: 'cvb_plus',
        name: plusCfg.name,
        available: false,
        statusText: 'Preis auf Anfrage',
        price: null,
        deductibleVK: plusCfg.deductibleVK,
        deductibleTK: plusCfg.deductibleTK,
        isRecommended: false,
        isLiabilityOnly: false,
        specialNote: null,
        benefits: asList(plusCfg.benefits),
      },
      {
        planId: 'cvb_premium',
        name: premCfg.name,
        available: false,
        statusText: 'Preis auf Anfrage',
        price: null,
        deductibleVK: premCfg.deductibleVK,
        deductibleTK: premCfg.deductibleTK,
        isRecommended: false,
        isLiabilityOnly: false,
        specialNote: null,
        benefits: asList(premCfg.benefits),
      },
      {
        planId: 'cvb_flex',
        name: flexCfg.name,
        available: false,
        statusText: 'Preis auf Anfrage',
        price: null,
        deductibleVK: flexCfg.wohnwagen?.deductibleVK ?? 1500,
        deductibleTK: flexCfg.wohnwagen?.deductibleTK ?? 500,
        isRecommended: false,
        isLiabilityOnly: false,
        specialNote: null,
        benefits: asList(flexCfg.wohnwagen?.benefits),
      },
    ];

    return {
      roundedValue,
      vehicleAge,
      plans: unavailablePlans,
      allUnavailable: true,
    };
  }

  const vehicleKey = isWohnmobil ? 'wohnmobil' : 'wohnwagen';

  // 1. CVB-Plus
  const plusVehicle = plusCfg[vehicleKey];
  const plusRawPrice = lookupStepPrice(
    roundedValue,
    plusVehicle?.steps,
    plusVehicle?.minV
  );
  const plusPrice = plusRawPrice !== null ? roundCents(plusRawPrice) : null;

  const plusResult = {
    planId: 'cvb_plus',
    name: plusCfg.name,
    available: plusPrice !== null,
    statusText: plusPrice !== null ? null : 'Preis auf Anfrage',
    price: plusPrice,
    deductibleVK: plusCfg.deductibleVK,
    deductibleTK: plusCfg.deductibleTK,
    isRecommended: false,
    isLiabilityOnly: false,
    specialNote: null,
    benefits: asList(plusCfg.benefits),
  };

  // 2. CVB-Premium
  const premVehicle = premCfg[vehicleKey];
  let premPrice = null;
  if (
    roundedValue > 0 &&
    premVehicle &&
    roundedValue >= (Number(premVehicle.minV) || 0) &&
    roundedValue <= premVehicle.maxV &&
    premVehicle.price > 0
  ) {
    premPrice = roundCents(premVehicle.price);
  }

  const premResult = {
    planId: 'cvb_premium',
    name: premCfg.name,
    available: premPrice !== null,
    statusText: premPrice !== null ? null : 'Preis auf Anfrage',
    price: premPrice,
    deductibleVK: premCfg.deductibleVK,
    deductibleTK: premCfg.deductibleTK,
    isRecommended: false,
    isLiabilityOnly: false,
    specialNote: null,
    benefits: asList(premCfg.benefits),
  };

  // 3. CVB-Flex
  const flexVehicle = flexCfg[vehicleKey];
  let flexPrice = null;
  let flexStatus = 'Preis auf Anfrage';
  let isLiabilityOnly = false;
  let specialNote = null;

  // minInsurableV is the eligibility floor; minV below is only the value the
  // Kasko share is calculated from.
  if (
    roundedValue > 0 &&
    flexVehicle &&
    roundedValue >= (Number(flexVehicle.minInsurableV) || 0) &&
    roundedValue <= flexVehicle.maxV
  ) {
    if (vehicleAge > flexCfg.maxKaskoAge) {
      // Older than maxKaskoAge: only liability ("Nur Haftpflicht") for the
      // configured liabilityOnlyPrice. Still bound by the insurable maximum
      // value above — a vehicle outside the table has no tariff at all.
      isLiabilityOnly = true;
      specialNote = flexCfg.liabilityOnlyLabel || 'Nur Haftpflicht';
      flexPrice = roundCents(flexVehicle.liabilityOnlyPrice);
      flexStatus = null;
    } else {
      // Formula: (baseFixed + max(V, minV) * perThousandRate / 1000 * factor1) * factor2
      const effectiveV = Math.max(roundedValue, flexVehicle.minV);
      const rawFlex =
        (flexVehicle.baseFixed +
          ((effectiveV * flexVehicle.perThousandRate) / 1000) *
            flexVehicle.factor1) *
        flexVehicle.factor2;
      flexPrice = roundCents(rawFlex);
      flexStatus = null;
    }
  }

  const flexResult = {
    planId: 'cvb_flex',
    name: flexCfg.name,
    available: flexPrice !== null,
    statusText: flexStatus,
    price: flexPrice,
    deductibleVK: flexVehicle?.deductibleVK ?? flexCfg.deductibleVK,
    deductibleTK: flexVehicle?.deductibleTK ?? flexCfg.deductibleTK,
    isRecommended: false,
    isLiabilityOnly,
    specialNote,
    benefits: asList(flexVehicle?.benefits ?? flexCfg.benefits),
  };

  // 4. CVB-Basic
  const basicCfg = config.cvbBasic;
  const basicVehicle = basicCfg?.[vehicleKey];
  // The other tariffs always work from the rounded-up value the calculator
  // shows the visitor. Basic follows that by default; roundToThousand: false
  // makes it use the entered amount instead.
  const basicValue =
    basicCfg?.roundToThousand === false
      ? Math.max(0, Number(input.kaufpreis) || 0)
      : roundedValue;

  let basicPrice = null;
  let basicDeductibleVK = basicVehicle?.deductibleVK ?? null;
  let basicDeductibleTK = basicVehicle?.deductibleTK ?? null;
  let basicNote = null;

  if (basicVehicle && basicValue > 0 && basicValue <= basicVehicle.maxV) {
    if (isWohnmobil) {
      // Baujahr plays no role for a Wohnmobil here.
      basicPrice = roundCents(
        basicVehicle.baseFixed + (basicValue * basicVehicle.percentOfValue) / 100
      );
      if (
        basicVehicle.higherDeductibleFromV != null &&
        basicValue >= basicVehicle.higherDeductibleFromV
      ) {
        basicDeductibleVK = basicVehicle.higherDeductibleVK;
        basicDeductibleTK = basicVehicle.higherDeductibleTK;
      }
    } else if (vehicleAge <= (Number(basicVehicle.maxAgeYears) ?? 0)) {
      // A Wohnwagen costs the same whatever it is worth, but it can only be
      // insured within maxAgeYears of first registration.
      basicPrice = roundCents(
        basicVehicle.haftpflichtPrice + basicVehicle.kaskoPrice
      );
    } else {
      basicNote = `Nur bis ${basicVehicle.maxAgeYears} Jahre nach Erstzulassung`;
    }
  }

  // The optional extra, offered only while the value stays inside the bands.
  const basicVeruntreuungPrice =
    basicPrice === null
      ? null
      : lookupStepPrice(basicValue, basicVehicle?.veruntreuungSteps);

  const basicResult = {
    planId: 'cvb_basic',
    name: basicCfg?.name || 'CVB-Basic',
    available: basicPrice !== null,
    statusText: basicPrice !== null ? null : 'Preis auf Anfrage',
    price: basicPrice,
    deductibleVK: basicDeductibleVK,
    deductibleTK: basicDeductibleTK,
    isRecommended: false,
    isLiabilityOnly: false,
    specialNote: basicNote,
    benefits: asList(basicCfg?.benefits),
    // Extra the visitor can tick; null means it is not offered at this value.
    veruntreuungPrice:
      basicVeruntreuungPrice === null ? null : roundCents(basicVeruntreuungPrice),
    veruntreuungLabel: basicCfg?.veruntreuungLabel || 'Veruntreuungsversicherung (optional)',
    footnote: basicCfg?.footnote || null,
  };

  const plans = [basicResult, plusResult, premResult, flexResult];

  // Dynamically mark the cheapest available priced plan as "Empfehlung".
  // Exception: Flex "Nur Haftpflicht" (vehicle older than maxKaskoAge) does NOT get the badge.
  // CVB-Basic is an entry tariff for 1–4 vehicles with a smaller cover, so it
  // is left out of the badge: it would otherwise win it almost every time.
  const recommendablePlans = plans.filter(
    (p) =>
      p.available &&
      p.price !== null &&
      !p.isLiabilityOnly &&
      p.planId !== 'cvb_basic'
  );
  if (recommendablePlans.length > 0) {
    const cheapest = recommendablePlans.reduce((min, curr) =>
      curr.price < min.price ? curr : min
    );
    cheapest.isRecommended = true;
  }

  const anyAvailable = plans.some((p) => p.available && p.price !== null);

  return {
    roundedValue,
    vehicleAge,
    plans,
    allUnavailable: !anyAvailable,
  };
}
