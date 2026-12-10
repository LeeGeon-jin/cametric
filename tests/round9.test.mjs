import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  detectUnits,
  parseQuantity,
  formatNumber,
  usesDotThousands,
  GAS_MARK_C,
  CUP_L_FDA,
  CUP_L,
  cupLitres,
  paintGallonLitres,
  gallonLitres,
  GAL_L_US,
  GAL_L_UK,
  fxIsFresh,
  disambiguateCurrencySymbol,
  localeCurrencyHint,
} from '../js/engine.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const off = { includeCurrencyHits: true, targetCurrency: 'OFF' }

test('r9-1: explicit °C oven stays Celsius (no °F reconvert)', () => {
  for (const raw of [
    'Oven 200°C',
    'Bake at 200°C',
    'Preheat oven 200°C',
    'Bake 180°C',
    'Fan oven 180°C',
  ]) {
    const hits = analyzeText(raw, { srcConfig: 'US' })
    assert.ok(
      hits.some((h) => h.unit === 'celsius' && /180|200/.test(String(h.value)) && h.label.includes('°C') && !/93|82/.test(h.label)),
      raw + ' → ' + JSON.stringify(hits.map((h) => h.label)),
    )
  }
})

test('r9-2: bare oven ° by region; thermostat/fever; no bake-minutes false hit', () => {
  assert.equal(analyzeText('Bake at 180°', { srcConfig: 'UK' })[0]?.label, '180 °C')
  assert.ok(/176\.7/.test(analyzeText('Bake at 350°', { srcConfig: 'CA' })[0]?.label || ''))
  assert.ok(/135/.test(analyzeText('Bake at 275°', { srcConfig: 'CA' })[0]?.label || ''))
  assert.ok(/180/.test(analyzeText('Bake at 180°', { srcConfig: 'CA' })[0]?.label || ''))
  assert.ok(/22\.22|22,22/.test(analyzeText('Thermostat 72°', { srcConfig: 'CA' })[0]?.label || ''))
  assert.ok(/38\.33|38,33/.test(analyzeText('Fever 101°', { srcConfig: 'CA' })[0]?.label || ''))
  assert.equal(analyzeText('High 5°', { srcConfig: 'CA' })[0]?.label.replace(/\s/g, ''), '5°C')
  assert.ok(/176\.7/.test(analyzeText('Preheat oven to 350°', { srcConfig: 'US' })[0]?.label || ''))
  assert.ok(/218/.test(analyzeText('Roast at 425°', { srcConfig: 'US' })[0]?.label || ''))
  assert.ok(/190/.test(analyzeText('Oven 375', { srcConfig: 'US' })[0]?.label || ''))
  const bakeMin = analyzeText('Bake 25 min at 400°', { srcConfig: 'US' })
  assert.ok(!bakeMin.some((h) => h.value === 25 && /bake/i.test(h.raw)))
  assert.ok(bakeMin.some((h) => h.value === 400))
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(/≤260|<=260|≥275|>=275/i.test(readme))
})

test('r9-3: R$ unit price is BRL not USD', () => {
  const hits = analyzeText('R$ 19,90/kg', {
    ...off,
    targetCurrency: 'EUR',
    fxCache: { rates: { BRL: 5, EUR: 0.92 }, base: 'USD' },
  })
  assert.ok(hits.some((h) => h.kind === 'price_per_metric' && /\/kg/.test(h.label)))
  const base = detectUnits('R$ 19,90/kg')
  assert.ok(base.some((h) => h.kind === 'price_per_metric' && Math.abs(h.value - 19.9) < 0.01))
  // FX uses BRL→EUR (19.9 * 0.92/5 ≈ 3.66), not USD→EUR
  assert.ok(hits.some((h) => /€3\.66\/kg/.test(h.label)), JSON.stringify(hits))
})

test('r9-4: unit prices ¥/€/zł/₹/CHF/$/p/¢ keep denominator', () => {
  const samples = [
    ['¥500/kg', /\/kg/],
    ['5,99 €/kg', /\/kg/],
    ['1,59 €/L', /\/L/],
    ['19,90 zł/kg', /\/kg/],
    ['₹120/kg', /\/kg/],
    ['CHF 2.50/kg', /CHF.*\/kg|\/kg/],
    ['3.99 $/kg', /\/kg/],
  ]
  for (const [raw, re] of samples) {
    const hits = analyzeText(raw, off)
    assert.ok(hits.some((h) => h.kind === 'price_per_metric' && re.test(h.label)), raw)
  }
  const p = analyzeText('145.9p/litre', off)
  assert.ok(p.some((h) => h.kind === 'price_per_metric' && Math.abs(h.value - 1.459) < 0.001 && /£.*\/L/.test(h.label)))
  const c = analyzeText('165.9 ¢/L', off)
  assert.ok(c.some((h) => Math.abs(h.value - 1.659) < 0.001 && /\/L/.test(h.label)))
})

test('r9-5: $ / Rs — US/CA/UK auto only; place-name Rs kept', () => {
  // Currency-manual: locale/tz no longer invent MXN/CLP/… outside US/CA/UK
  assert.equal(localeCurrencyHint({ lang: 'es-MX' }), null)
  assert.equal(localeCurrencyHint({ timeZone: 'America/Mexico_City' }), null)
  assert.equal(localeCurrencyHint({ srcConfig: 'US' }), 'USD')
  assert.equal(localeCurrencyHint({ srcConfig: 'CA' }), 'CAD')
  assert.equal(localeCurrencyHint({ srcConfig: 'UK' }), 'GBP')
  assert.equal(disambiguateCurrencySymbol('$', { lang: 'es-MX', text: '$ 99' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'CL' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'CO' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'AR' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'HK' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'AU' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'SG' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'NZ' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('Rs', { text: 'Karachi Rs 500' }), 'PKR')
  assert.equal(disambiguateCurrencySymbol('₨', { text: 'Mauritius' }), 'MUR')
  const mx = analyzeText('$ 99', { ...off, lang: 'es-MX' })
  assert.ok(mx.some((h) => h.kind === 'currency' && h.value === 99))
  const pk = analyzeText('Rs 500', { ...off, text: 'Karachi Rs 500' })
  assert.ok(pk.some((h) => h.unit === 'PKR' && h.value === 500))
})

test('r9-6: longest $ prefixes US$/FJ$/EC$/B$/T$/SI$/G$/Z$', () => {
  assert.ok(analyzeText('US$ 99', off).some((h) => h.unit === 'USD' && h.value === 99))
  assert.ok(analyzeText('FJ$100', off).some((h) => h.unit === 'FJD' && h.value === 100))
  assert.ok(analyzeText('EC$50', off).some((h) => h.unit === 'XCD'))
  assert.ok(analyzeText('B$ 20', off).some((h) => h.unit === 'BND'))
  assert.ok(analyzeText('B$ 20 Bahamas', off).some((h) => h.unit === 'BSD' || disambiguateCurrencySymbol('B$', { text: 'Bahamas' }) === 'BSD'))
  assert.equal(disambiguateCurrencySymbol('B$', { text: 'Brunei' }), 'BND')
  assert.equal(disambiguateCurrencySymbol('T$', {}), 'TOP')
  assert.equal(disambiguateCurrencySymbol('SI$', {}), 'SBD')
  assert.equal(disambiguateCurrencySymbol('G$', {}), 'GYD')
  assert.equal(disambiguateCurrencySymbol('Z$', {}), 'ZWG')
  assert.equal(disambiguateCurrencySymbol('C$', { text: 'Nicaragua Managua' }), 'NIO')
  assert.equal(disambiguateCurrencySymbol('C$', {}), 'CAD')
})

test('r9-7: local symbols FCFA/ISO; L is litre not LSL (R11)', () => {
  assert.ok(analyzeText('5000 FCFA', off).some((h) => h.unit === 'XAF' && h.value === 5000))
  assert.ok(analyzeText('CFA 500', off).some((h) => h.unit === 'XOF'))
  assert.ok(analyzeText('MZN 500', off).some((h) => h.unit === 'MZN' && h.value === 500))
  // R11/R12: bare MT never money; L/l is litre (detected) but no same-value bubble
  assert.ok(!analyzeText('500 MT', off).some((h) => h.kind === 'currency'))
  assert.ok(detectUnits('50 L').some((h) => h.unit === 'litre' && h.value === 50))
  assert.deepEqual(analyzeText('50 L', off), [])
  assert.ok(!analyzeText('50 L', off).some((h) => h.unit === 'LSL'))
  assert.equal(disambiguateCurrencySymbol('₾', {}), 'GEL')
  assert.equal(disambiguateCurrencySymbol('֏', {}), 'AMD')
  assert.equal(disambiguateCurrencySymbol('₼', {}), 'AZN')
  assert.equal(disambiguateCurrencySymbol('₮', {}), 'MNT')
})

test('r9-8: nutrition cup 240 ml; CA paint gallon is US gal', () => {
  assert.equal(CUP_L_FDA, 0.24)
  assert.ok(Math.abs(cupLitres('US', { text: 'Nutrition Facts Serving Size 1 cup' }) - CUP_L_FDA) < 1e-9)
  assert.ok(Math.abs(cupLitres('US', { text: '1 cup flour' }) - CUP_L) < 1e-9)
  assert.equal(paintGallonLitres('CA'), GAL_L_US)
  assert.equal(gallonLitres('CA'), GAL_L_UK)
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(/paint/i.test(readme) && /US gal|3\.785/i.test(readme))
  assert.ok(/Measurement Canada/i.test(readme))
})

test('r9-9: Gas mark fractions / Gas N / speed limits', () => {
  assert.equal(GAS_MARK_C[3], 160)
  assert.equal(GAS_MARK_C[0.5], 120)
  assert.ok(analyzeText('Gas mark ½', { srcConfig: 'UK' }).some((h) => h.label === '120 °C'))
  assert.ok(analyzeText('Gas mark 1/2', { srcConfig: 'UK' }).some((h) => h.label === '120 °C'))
  assert.ok(analyzeText('Gas 4', { srcConfig: 'UK' }).some((h) => h.label === '180 °C'))
  assert.ok(analyzeText('GAS 6', { srcConfig: 'UK' }).some((h) => h.label === '200 °C'))
  // R12: US/UK speed-limit table (30→50, 55→90); CA unchanged
  const us = analyzeText('Speed limit 30', { srcConfig: 'US' })
  assert.ok(us.some((h) => h.label === '50 km/h'))
  const uk = analyzeText('Speed limit 55', { srcConfig: 'UK' })
  assert.ok(uk.some((h) => h.label === '90 km/h'))
  const ca = analyzeText('Speed limit 100', { srcConfig: 'CA' })
  assert.ok(ca.some((h) => h.label === '100 km/h'))
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(/3\s*=\s*160|mark 3 = 160/i.test(readme))
})

test('r9-10: FX fresh if fetched today or within stale window (weekend)', () => {
  const now = Date.parse('2026-01-04T12:00:00Z') // Sunday
  const friday = '2026-01-02'
  assert.equal(
    fxIsFresh({ rates: { USD: 1 }, dataDate: friday, fetchedAt: Date.parse('2026-01-04T08:00:00Z') }, now),
    true,
  )
  assert.equal(
    fxIsFresh({ rates: { USD: 1 }, dataDate: friday, fetchedAt: Date.parse('2026-01-02T08:00:00Z') }, now, 72 * 3600 * 1000),
    true,
  )
  assert.equal(
    fxIsFresh({ rates: { USD: 1 }, dataDate: '2025-12-01', fetchedAt: Date.parse('2025-12-01T08:00:00Z') }, now, 3600 * 1000),
    false,
  )
})

test('r9-11: hu space thousands Ft; de 2.500,50 lb; UI format', () => {
  assert.equal(parseQuantity('1 990').value, 1990)
  assert.equal(parseQuantity('2.500,50').value, 2500.5)
  const huf = analyzeText('1 990 Ft', { ...off, lang: 'hu' })
  assert.ok(huf.some((h) => h.unit === 'HUF' && h.value === 1990))
  const lb = analyzeText('2.500,50 lb', { numberLocale: 'de' })
  assert.ok(lb.some((h) => Math.abs(h.value - 2500.5) < 0.01))
  assert.equal(usesDotThousands('de'), true)
  // R12 #4: abs≥1000 → no decimals (2500.5 → 2501 → de "2.501")
  assert.equal(formatNumber(2500.5, null, 'de'), '2.501')
  assert.equal(formatNumber(1990, null, 'hu'), '1.990')
})

test('r9 required samples + no LinkedIn / no traditional CN units', () => {
  const required = [
    ['Oven 200°C', (h) => h.some((x) => x.label === '200 °C')],
    ['Bake 180°C', (h) => h.some((x) => x.label === '180 °C')],
    ['R$ 19,90/kg', (h) => h.some((x) => x.kind === 'price_per_metric')],
    ['US$ 99', (h) => h.some((x) => x.unit === 'USD')],
    ['FJ$100', (h) => h.some((x) => x.unit === 'FJD')],
    ['B$ 20', (h) => h.some((x) => x.unit === 'BND')],
    ['5000 FCFA', (h) => h.some((x) => x.unit === 'XAF')],
    ['1 990 Ft', (h) => h.some((x) => x.unit === 'HUF' && x.value === 1990)],
  ]
  for (const [raw, pred] of required) {
    assert.ok(pred(analyzeText(raw, off)), raw)
  }
  assert.ok(analyzeText('$ 99', { ...off, lang: 'es-MX' }).some((h) => h.value === 99))
  assert.ok(analyzeText('Rs 500', { ...off, text: 'Karachi Rs 500' }).some((h) => h.unit === 'PKR'))

  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(!/linkedin/i.test(readme))
  assert.ok(!/\bjin\b|市斤/.test(readme))
  const r8 = fs.readFileSync(path.join(root, 'tests/round8.test.mjs'), 'utf8')
  assert.ok(!/=== false \|\| true/.test(r8))
})
