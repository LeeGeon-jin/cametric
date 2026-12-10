import test from 'node:test'
import assert from 'node:assert/strict'
import {
  convertUnit,
  detectUnits,
  resolveOzUnit,
  getConversionResult,
  getCachedRate,
  getCurrencySymbol,
  enrichHit,
  analyzeText,
  utcDateKey,
  LB_KG,
  OZ_G,
  FL_OZ_ML,
  GAL_L,
  MI_KM,
  LB_KG_PRICE,
} from '../js/engine.js'

test('lb → kg uses SI factor', () => {
  const r = convertUnit(2, 'lb')
  assert.equal(r.unit, 'kg')
  assert.ok(Math.abs(r.value - 2 * LB_KG) < 1e-9)
})

test('oz → g', () => {
  const r = convertUnit(12, 'oz')
  assert.equal(r.unit, 'g')
  assert.ok(Math.abs(r.value - 12 * OZ_G) < 1e-6)
})

test('fl oz → ml', () => {
  const r = convertUnit(12, 'fl_oz')
  assert.equal(r.unit, 'ml')
  assert.ok(Math.abs(r.value - 12 * FL_OZ_ML) < 1e-6)
})

test('gal → L', () => {
  const r = convertUnit(1, 'gal')
  assert.equal(r.unit, 'L')
  assert.ok(Math.abs(r.value - GAL_L) < 1e-9)
})

test('fahrenheit → °C', () => {
  const r = convertUnit(32, 'fahrenheit')
  assert.equal(r.unit, '°C')
  assert.equal(Number(r.toFixed(2)), 0)
  const r2 = convertUnit(212, 'F')
  assert.equal(Number(r2.toFixed(2)), 100)
})

test('mph / mi', () => {
  const mph = convertUnit(60, 'mph')
  assert.equal(mph.unit, 'km/h')
  assert.ok(Math.abs(mph.value - 60 * MI_KM) < 1e-9)
  const mi = convertUnit(1, 'mi')
  assert.equal(mi.unit, 'km')
  assert.ok(Math.abs(mi.value - MI_KM) < 1e-9)
})

test('detect fl oz before bare oz', () => {
  const hits = detectUnits('Bottle 12 fl oz and bag 12 oz')
  assert.equal(hits.length, 2)
  assert.equal(hits[0].unit, 'fl_oz')
  assert.equal(hits[1].unit, 'oz')
})

test('detect $X/lb price pattern', () => {
  const hits = detectUnits('Beef $8.99/lb special')
  assert.equal(hits[0].kind, 'price_per_weight')
  assert.equal(hits[0].unit, 'lb')
  assert.equal(hits[0].value, 8.99)
})

test('detect mph and °F', () => {
  const hits = detectUnits('Limit 60 mph · Oven 350 °F')
  const units = hits.map((h) => h.unit)
  assert.ok(units.includes('mph'))
  assert.ok(units.includes('fahrenheit'))
})

test('industry mode oz vs fl oz', () => {
  assert.equal(resolveOzUnit('oz', 'net vol liquid', 'auto'), 'fl_oz')
  assert.equal(resolveOzUnit('oz', 'net wt meat', 'auto'), 'oz')
  assert.equal(resolveOzUnit('oz', '', 'beverage'), 'fl_oz')
  assert.equal(resolveOzUnit('oz', '', 'baking'), 'oz')
})

test('getConversionResult Q7 price-per-jin formula', () => {
  const currentPrice = 8.99
  const exchangeRate = 7.2
  const text = getConversionResult(1, 'lb', currentPrice, {
    targetCurrency: 'CNY',
    exchangeRate,
  })
  const expected = (currentPrice / LB_KG_PRICE) * exchangeRate / 2
  assert.ok(text.includes('kg') || text.includes('g'))
  assert.ok(text.includes(`${getCurrencySymbol('CNY')}${expected.toFixed(1)}/斤`))
})

test('getConversionResult OFF skips currency', () => {
  const text = getConversionResult(2, 'lb', 3.5, { targetCurrency: 'OFF' })
  assert.equal(text.includes('/'), false)
  assert.ok(text.includes('kg'))
})

test('getCachedRate reads cache object', () => {
  const cache = { base: 'USD', rates: { CNY: 7.1, JPY: 150 } }
  assert.equal(getCachedRate('CNY', cache), 7.1)
  assert.equal(getCachedRate('USD', cache), 1)
  assert.equal(getCachedRate('EUR', cache), null)
})

test('utcDateKey format', () => {
  assert.match(utcDateKey(new Date('2026-12-10T01:02:03Z')), /^\d{4}-\d{2}-\d{2}$/)
})

test('analyzeText supermarket scenario', () => {
  const fxCache = { base: 'USD', rates: { CNY: 7.2 } }
  const results = analyzeText('Ground beef $3.99/lb  ·  2 lb pack', {
    targetCurrency: 'CNY',
    fxCache,
    exchangeRate: 7.2,
  })
  assert.ok(results.length >= 2)
  assert.ok(results.some((r) => String(r.label).includes('斤')))
})

test('enrichHit apparel shoe MVP', () => {
  const hits = detectUnits('US Men Size 8 sneakers')
  assert.ok(hits.some((h) => h.kind === 'apparel'))
  const enriched = enrichHit(hits[0], {})
  assert.match(enriched.label, /EU \d+/)
})
