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
    wohnmobil: { maxV: 126000, price: 3250.0 },
    wohnwagen: { maxV: 50000, price: 1330.0 },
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
