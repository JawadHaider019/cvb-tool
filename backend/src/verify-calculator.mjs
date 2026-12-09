import assert from 'node:assert/strict';
import {
  calculateInsurancePlans,
  formatEuroDE,
  roundUpToThousand,
} from './calculator.js';
import { defaultInsuranceConfig } from './db.js';

const CURRENT_YEAR = 2026;

// The site now shows CVB-Basic first. The checks below predate it and address
// the other three tariffs by position, so keep that order here and hand Basic
// over under its own name.
const LEGACY_ORDER = ['cvb_plus', 'cvb_premium', 'cvb_flex'];

function getPlan(vehicleType, kaufpreis, baujahr) {
  const res = calculateInsurancePlans(
    { vehicleType, kaufpreis, baujahr, currentYear: CURRENT_YEAR },
    defaultInsuranceConfig
  );
  return {
    ...res,
    plans: LEGACY_ORDER.map((id) => res.plans.find((p) => p.planId === id)),
    basic: res.plans.find((p) => p.planId === 'cvb_basic'),
  };
}

function getRecommendedId(res) {
  const rec = res.plans.filter((p) => p.isRecommended);
  assert.ok(rec.length <= 1, 'At most 1 plan can be recommended');
  return rec[0]?.planId ?? null;
}

console.log('=== 1. Rounding Rules ===');
assert.equal(roundUpToThousand(72300), 73000);
assert.equal(roundUpToThousand(50000), 50000);
assert.equal(roundUpToThousand(50001), 51000);
assert.equal(roundUpToThousand(15000), 15000);
console.log('Rounding OK');

console.log('=== 2. Section 8 Check Values: WOHNMOBIL <= 10 years ===');
// 45,000: Flex 2,207.65 / Plus 2,992.80 / Premium 3,250.00 -> Flex
{
  const r = getPlan('wohnmobil', 45000, 2024);
  assert.equal(r.plans[0].price, 2993.09);
  assert.equal(r.plans[1].price, 3250.00);
  assert.equal(r.plans[2].price, 2207.65);
  assert.equal(getRecommendedId(r), 'cvb_flex');
}
// 60,000: Flex 2,383.82 / Plus 3,291.54 / Premium 3,250.00 -> Flex
{
  const r = getPlan('wohnmobil', 60000, 2024);
  assert.equal(r.plans[0].price, 3291.54);
  assert.equal(r.plans[1].price, 3250.00);
  assert.equal(r.plans[2].price, 2383.82);
  assert.equal(getRecommendedId(r), 'cvb_flex');
}
// 72,000: Flex 2,595.24
{
  const r = getPlan('wohnmobil', 72000, 2024);
  assert.equal(r.plans[2].price, 2595.24);
}
// 72,300 (rounds to 73,000): Flex 2,612.85
{
  const r = getPlan('wohnmobil', 72300, 2024);
  assert.equal(r.roundedValue, 73000);
  assert.equal(r.plans[2].price, 2612.85);
}
// 85,000: Plus 3,591.42
{
  const r = getPlan('wohnmobil', 85000, 2024);
  assert.equal(r.plans[0].price, 3591.42);
}
// 100,000: Flex 3,088.53
{
  const r = getPlan('wohnmobil', 100000, 2024);
  assert.equal(r.plans[2].price, 3088.53);
}
// 102,000: Plus = Preis auf Anfrage
{
  const r = getPlan('wohnmobil', 102000, 2024);
  assert.equal(r.plans[0].price, null);
  assert.equal(r.plans[0].statusText, 'Preis auf Anfrage');
}
// 109,000: Flex 3,247.09 / Premium 3,250.00 -> Flex
{
  const r = getPlan('wohnmobil', 109000, 2024);
  assert.equal(r.plans[2].price, 3247.09);
  assert.equal(r.plans[1].price, 3250.00);
  assert.equal(getRecommendedId(r), 'cvb_flex');
}
// 110,000: Flex 3,264.71 / Premium 3,250.00 -> Premium
{
  const r = getPlan('wohnmobil', 110000, 2024);
  assert.equal(r.plans[2].price, 3264.71);
  assert.equal(r.plans[1].price, 3250.00);
  assert.equal(getRecommendedId(r), 'cvb_premium');
}
// 127,000: Premium = Preis auf Anfrage -> Flex
{
  const r = getPlan('wohnmobil', 127000, 2024);
  assert.equal(r.plans[1].price, null);
  assert.equal(r.plans[1].statusText, 'Preis auf Anfrage');
  assert.equal(getRecommendedId(r), 'cvb_flex');
}
// 150,000: Flex 3,969.41
{
  const r = getPlan('wohnmobil', 150000, 2024);
  assert.equal(r.plans[2].price, 3969.41);
  assert.equal(getRecommendedId(r), 'cvb_flex');
}
// 151,000: all = Preis auf Anfrage, no badge
{
  const r = getPlan('wohnmobil', 151000, 2024);
  assert.equal(r.allUnavailable, true);
  assert.equal(getRecommendedId(r), null);
  for (const p of r.plans) {
    assert.equal(p.statusText, 'Preis auf Anfrage');
  }
}
console.log('Wohnmobil <= 10 Check Values OK');

console.log('=== 3. Section 8 Check Values: WOHNMOBIL > 10 years ===');
// 50,000: Flex Nur Haftpflicht 1,326.77 / Plus 2,992.80 / Premium 3,250.00 -> Plus
{
  const r = getPlan('wohnmobil', 50000, 2015);
  assert.equal(r.plans[2].isLiabilityOnly, true);
  assert.equal(r.plans[2].specialNote, 'Nur Haftpflicht');
  assert.equal(r.plans[2].price, 1326.77);
  assert.equal(r.plans[0].price, 2993.09);
  assert.equal(r.plans[1].price, 3250.00);
  assert.equal(getRecommendedId(r), 'cvb_plus');
}
// 60,000: Flex Nur Haftpflicht 1,326.77 / Plus 3,291.54 / Premium 3,250.00 -> Premium
{
  const r = getPlan('wohnmobil', 60000, 2015);
  assert.equal(r.plans[2].isLiabilityOnly, true);
  assert.equal(r.plans[2].specialNote, 'Nur Haftpflicht');
  assert.equal(r.plans[2].price, 1326.77);
  assert.equal(r.plans[0].price, 3291.54);
  assert.equal(r.plans[1].price, 3250.00);
  assert.equal(getRecommendedId(r), 'cvb_premium');
}
console.log('Wohnmobil > 10 Check Values OK');

console.log('=== 4. Section 8 Check Values: WOHNWAGEN <= 10 years ===');
// 15,000: Flex 671.00 / Plus 1,196.66 / Premium 1,330.00 -> Flex
{
  const r = getPlan('wohnwagen', 15000, 2024);
  assert.equal(r.plans[2].price, 671.00);
  assert.equal(r.plans[0].price, 1196.66);
  assert.equal(r.plans[1].price, 1330.00);
  assert.equal(getRecommendedId(r), 'cvb_flex');
  assert.equal(r.plans[2].deductibleVK, 1500);
  assert.equal(r.plans[2].deductibleTK, 500);
  assert.ok(r.plans[2].benefits.some((b) => b.includes('Rechtsschutz 53,35')));
}
// 25,000: Flex 912.50 -> Flex
{
  const r = getPlan('wohnwagen', 25000, 2024);
  assert.equal(r.plans[2].price, 912.50);
  assert.equal(getRecommendedId(r), 'cvb_flex');
}
// 33,000: Flex 1,188.50 -> Flex
{
  const r = getPlan('wohnwagen', 33000, 2024);
  assert.equal(r.plans[2].price, 1188.50);
  assert.equal(getRecommendedId(r), 'cvb_flex');
}
// 34,000: Flex 1,223.00 / Plus 1,196.66 -> Plus
{
  const r = getPlan('wohnwagen', 34000, 2024);
  assert.equal(r.plans[2].price, 1223.00);
  assert.equal(r.plans[0].price, 1196.66);
  assert.equal(getRecommendedId(r), 'cvb_plus');
}
// 50,000: Flex 1,775.00 / Plus 1,196.66 / Premium 1,330.00 -> Plus
{
  const r = getPlan('wohnwagen', 50000, 2024);
  assert.equal(r.plans[2].price, 1775.00);
  assert.equal(r.plans[0].price, 1196.66);
  assert.equal(r.plans[1].price, 1330.00);
  assert.equal(getRecommendedId(r), 'cvb_plus');
}
// 51,000: Flex 1,809.50 / Plus and Premium = Preis auf Anfrage -> Flex
{
  const r = getPlan('wohnwagen', 51000, 2024);
  assert.equal(r.plans[2].price, 1809.50);
  assert.equal(r.plans[0].price, null);
  assert.equal(r.plans[0].statusText, 'Preis auf Anfrage');
  assert.equal(r.plans[1].price, null);
  assert.equal(r.plans[1].statusText, 'Preis auf Anfrage');
  assert.equal(getRecommendedId(r), 'cvb_flex');
}
// 100,000: Flex 3,500.00
{
  const r = getPlan('wohnwagen', 100000, 2024);
  assert.equal(r.plans[2].price, 3500.00);
  assert.equal(getRecommendedId(r), 'cvb_flex');
}
// 101,000: Plus, Premium and Flex = Preis auf Anfrage, no badge.
// CVB-Basic still has a price here: its Wohnwagen table runs to 125,000 € and
// the price does not depend on the value at all.
{
  const r = getPlan('wohnwagen', 101000, 2024);
  assert.equal(getRecommendedId(r), null);
  for (const p of r.plans) {
    assert.equal(p.statusText, 'Preis auf Anfrage');
  }
  assert.equal(r.basic.price, 838.95);
  assert.equal(r.allUnavailable, false);
}
console.log('Wohnwagen <= 10 Check Values OK');

console.log('=== 5. Section 8 Check Values: WOHNWAGEN > 10 years ===');
// 30,000: Flex Nur Haftpflicht 100.00 / Plus 1,196.66 / Premium 1,330.00 -> Plus
{
  const r = getPlan('wohnwagen', 30000, 2015);
  assert.equal(r.plans[2].isLiabilityOnly, true);
  assert.equal(r.plans[2].specialNote, 'Nur Haftpflicht');
  assert.equal(r.plans[2].price, 100.00);
  assert.equal(r.plans[0].price, 1196.66);
  assert.equal(r.plans[1].price, 1330.00);
  assert.equal(getRecommendedId(r), 'cvb_plus');
}
console.log('Wohnwagen > 10 Check Values OK');

console.log('=== 6. Full Excel Sweep (Wohnmobil 50k–150k [101 rows] + Wohnwagen 18k–100k [83 rows]) ===');
for (let v = 50000; v <= 150000; v += 1000) {
  const r = getPlan('wohnmobil', v, 2024);
  const expFlex = Math.round(((1206.15 + v * 13.927 / 1000 * 1.15) * 1.1 + Number.EPSILON) * 100) / 100;
  assert.equal(r.plans[2].price, expFlex, `WM Flex V=${v}`);
}
for (let v = 18000; v <= 100000; v += 1000) {
  const r = getPlan('wohnwagen', v, 2024);
  const expFlex = Math.round((50 + v * 34.5 / 1000 + Number.EPSILON) * 100) / 100;
  assert.equal(r.plans[2].price, expFlex, `WW Flex V=${v}`);
}
console.log('Full 184-row Excel Sweep OK');

console.log('=== 6b. CVB-Basic (1-4 Fahrzeuge) ===');
// The four check values the client gave, all with Baujahr irrelevant.
for (const [v, expected] of [[20000, 1200], [40000, 1800], [100000, 3600], [125000, 4350]]) {
  assert.equal(getPlan('wohnmobil', v, 2015).basic.price, expected, `Basic WM V=${v}`);
}
// Deductible step and the ceiling.
assert.equal(getPlan('wohnmobil', 99000, 2024).basic.deductibleVK, 1000);
assert.equal(getPlan('wohnmobil', 100000, 2024).basic.deductibleVK, 2500);
assert.equal(getPlan('wohnmobil', 125001, 2024).basic.price, null);
assert.equal(getPlan('wohnmobil', 125001, 2024).basic.statusText, 'Preis auf Anfrage');
// Baujahr never matters for a Wohnmobil here.
assert.equal(getPlan('wohnmobil', 40000, 1990).basic.price, 1800);
// Veruntreuung bands.
assert.equal(getPlan('wohnmobil', 45000, 2024).basic.veruntreuungPrice, 285.60);
assert.equal(getPlan('wohnmobil', 45001, 2024).basic.veruntreuungPrice, 351.05);
assert.equal(getPlan('wohnmobil', 100000, 2024).basic.veruntreuungPrice, 709.24);
assert.equal(getPlan('wohnmobil', 100001, 2024).basic.veruntreuungPrice, null);
// Wohnwagen: one fixed price, but only within 3 years of first registration.
assert.equal(getPlan('wohnwagen', 20000, 2024).basic.price, 838.95);
assert.equal(getPlan('wohnwagen', 120000, CURRENT_YEAR).basic.price, 838.95);
assert.equal(getPlan('wohnwagen', 20000, CURRENT_YEAR - 3).basic.price, 838.95);
assert.equal(getPlan('wohnwagen', 20000, CURRENT_YEAR - 4).basic.price, null);
assert.equal(getPlan('wohnwagen', 126000, CURRENT_YEAR).basic.price, null);
assert.equal(getPlan('wohnwagen', 15000, CURRENT_YEAR).basic.veruntreuungPrice, 104.72);
assert.equal(getPlan('wohnwagen', 30000, CURRENT_YEAR).basic.veruntreuungPrice, 209.44);
assert.equal(getPlan('wohnwagen', 30001, CURRENT_YEAR).basic.veruntreuungPrice, null);
// Basic never takes the "Empfehlung" badge.
assert.notEqual(getRecommendedId(getPlan('wohnmobil', 20000, 2024)), 'cvb_basic');
// Everything runs off the value rounded up to the next 1.000 €: the 3 %, the
// deductible step, the Veruntreuung bands and the ceiling. The client's own
// example: 42.500 → 43.000 → 600 + 1.290 = 1.890 €.
assert.equal(getPlan('wohnmobil', 42500, 2024).basic.price, 1890);
assert.equal(getPlan('wohnmobil', 42001, 2024).basic.price, 1890);
assert.equal(getPlan('wohnmobil', 99500, 2024).basic.deductibleVK, 2500, 'gerundet 100.000 → höhere SB');
assert.equal(getPlan('wohnmobil', 44500, 2024).basic.veruntreuungPrice, 285.60, 'gerundet 45.000 → erste Staffel');
assert.equal(getPlan('wohnmobil', 45500, 2024).basic.veruntreuungPrice, 351.05, 'gerundet 46.000 → zweite Staffel');
assert.equal(getPlan('wohnmobil', 124500, 2024).basic.price, 4350, 'gerundet 125.000 → noch versicherbar');
console.log('CVB-Basic Check Values OK');

console.log('=== 7. Formatting ===');
assert.equal(formatEuroDE(671.00).replace(/\u00a0/g, ' '), '671,00 €');
assert.equal(formatEuroDE(2207.65).replace(/\u00a0/g, ' '), '2.207,65 €');
console.log('All Final 2027 Tariff Verification Checks PASSED!');
