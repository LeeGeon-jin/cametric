import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  convertUnit,
  detectUnits,
  resolveOzUnit,
  getConversionResult,
  getCachedRate,
  getCrossRate,
  getCurrencySymbol,
  enrichHit,
  analyzeText,
  utcDateKey,
  sourceCurrency,
  pricePerKg,
  pricePerLitre,
  convertUsShoeMen,
  convertUsShoeWomen,
  convertUkShoe,
  convertUsDress,
  combineHeightHits,
  objectContainRect,
  mapContentBoxToElement,
  FX_API_URL,
  LB_KG,
  OZ_G,
  FL_OZ_ML,
  GAL_L,
  MI_KM,
} from '../js/engine.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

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
  // R12: US/UK road-sign miles → 1 decimal; CA keeps full precision
  const mi = convertUnit(1, 'mi', { srcConfig: 'US' })
  assert.equal(mi.unit, 'km')
  assert.equal(mi.value, 1.6)
  const miCa = convertUnit(1, 'mi', { srcConfig: 'CA' })
  assert.ok(Math.abs(miCa.value - MI_KM) < 1e-9)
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

test('getConversionResult price-per-kg formula', () => {
  const currentPrice = 8.99
  const exchangeRate = 7.2
  const text = getConversionResult(1, 'lb', currentPrice, {
    targetCurrency: 'CNY',
    exchangeRate,
  })
  const expected = pricePerKg(currentPrice, exchangeRate)
  assert.ok(text.includes('kg') || text.includes('g'))
  assert.ok(text.includes(`${getCurrencySymbol('CNY')}${expected.toFixed(2)}/kg`))
})

test('getConversionResult OFF still shows source currency /kg for lb price', () => {
  const text = getConversionResult(2, 'lb', 3.5, {
    targetCurrency: 'OFF',
    sourceCurrency: 'USD',
  })
  assert.ok(text.includes('kg'))
  const expected = pricePerKg(3.5, 1)
  assert.ok(text.includes(`$${expected.toFixed(2)}/kg`))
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
    sourceCurrency: 'USD',
  })
  assert.ok(results.length >= 2)
  assert.ok(results.some((r) => String(r.label).includes('/kg')))
  assert.ok(!results.some((r) => /斤|两|尺|寸|亩|升/.test(String(r.label))))
})

// ——— fix-11 item tests ———

test('1: $/gal → price per litre /L', () => {
  const price = 3.5
  const rate = 7.2
  const expected = pricePerLitre(price, rate)
  assert.ok(Math.abs(expected - (price / GAL_L) * rate) < 1e-9)
  const text = getConversionResult(1, 'gal', price, {
    targetCurrency: 'CNY',
    exchangeRate: rate,
  })
  assert.ok(text.includes('/L'))
  assert.ok(text.includes(expected.toFixed(2)))
  const hits = detectUnits('Fuel $3.5/gal')
  assert.equal(hits[0].kind, 'price_per_volume')
  const enriched = enrichHit(hits[0], {
    targetCurrency: 'CNY',
    exchangeRate: rate,
    sourceCurrency: 'USD',
  })
  assert.match(enriched.label, /\/L/)
  assert.ok(enriched.label.includes(expected.toFixed(2)))
})

test('3: UK/GBP sourceCurrency + £/lb + cross rate → /kg', () => {
  assert.equal(sourceCurrency('UK'), 'GBP')
  assert.equal(sourceCurrency('US'), 'USD')
  const hits = detectUnits('Mince £2.50/lb')
  assert.equal(hits[0].kind, 'price_per_weight')
  assert.equal(hits[0].sourceHint, 'GBP')
  assert.equal(hits[0].value, 2.5)
  const fx = { base: 'USD', rates: { GBP: 0.8, CNY: 7.2 } }
  const cross = getCrossRate('GBP', 'CNY', fx)
  assert.ok(Math.abs(cross - 7.2 / 0.8) < 1e-9)
  const enriched = enrichHit(hits[0], {
    targetCurrency: 'CNY',
    fxCache: fx,
    sourceCurrency: 'GBP',
  })
  const ppk = pricePerKg(2.5, cross)
  assert.equal(enriched.label, `${getCurrencySymbol('CNY')}${ppk.toFixed(2)}/kg`)
  const gbpAmt = detectUnits('Total £12.00')
  assert.ok(gbpAmt.some((h) => h.sourceHint === 'GBP' && h.value === 12))
})

test('4: offline vendor Workbox + Tesseract + model present; no Workbox CDN in sw', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8')
  assert.ok(!sw.includes('storage.googleapis.com/workbox-cdn'))
  assert.ok(sw.includes("importScripts('./vendor/workbox/workbox-sw.js')"))
  assert.ok(sw.includes('eng.traineddata.gz'))
  assert.ok(fs.existsSync(path.join(root, 'vendor/workbox/workbox-sw.js')))
  assert.ok(fs.existsSync(path.join(root, 'vendor/workbox/workbox-core.prod.js')))
  assert.ok(fs.existsSync(path.join(root, 'vendor/tesseract/tesseract.min.js')))
  assert.ok(fs.existsSync(path.join(root, 'vendor/tesseract/worker.min.js')))
  assert.ok(fs.existsSync(path.join(root, 'vendor/tesseract/tesseract-core-lstm.wasm')))
  assert.ok(fs.existsSync(path.join(root, 'assets/models/eng.traineddata.gz')))
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('./vendor/tesseract/tesseract.min.js'))
  assert.ok(!html.includes('cdn.jsdelivr.net/npm/tesseract'))
})

test('8: apparel lookup tables — Size 4, UK 6, US 8 women; no US+33', () => {
  const dress = convertUsDress(4)
  assert.equal(dress.band, 'M')
  assert.match(dress.label, /CN \d+ \/ M/)
  const uk = convertUkShoe(6)
  assert.equal(uk.eu, 39)
  assert.match(uk.label, /EU\/CN 39/)
  const women = convertUsShoeWomen(8)
  assert.equal(women.eu, 39)
  const men = convertUsShoeMen(8)
  assert.equal(men.eu, 41)
  // Lookup table (not us+33): US 10 → 44, whereas 10+33 would be 43
  assert.equal(convertUsShoeMen(10).eu, 44)
  assert.notEqual(convertUsShoeMen(10).eu, 10 + 33)
  const engineSrc = fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8')
  assert.ok(!/usSize\s*\+\s*33/.test(engineSrc))
  const hits = detectUnits('Dress Size 4 · UK 6 · US Women 8')
  const kinds = hits.map((h) => h.unit)
  assert.ok(kinds.includes('us_dress'))
  assert.ok(kinds.includes('uk_shoe'))
  assert.ok(kinds.includes('us_shoe_w'))
  const sizeHit = hits.find((h) => h.unit === 'us_dress' && h.value === 4)
  const enriched = enrichHit(sizeHit, {})
  assert.match(enriched.label, /M/)
})

test('9: currencyConfig Q7 wording keys exist in en pack', () => {
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  // R12 #6: short OFF labels (no truncation on 320)
  assert.match(en.currency_off, /OFF/i)
  assert.ok(en.currency_off.length <= 20)
  assert.match(en.currency_cny, /Yuan|￥/)
  assert.match(en.currency_jpy, /Yen|¥/)
  assert.match(en.currency_eur, /Euro|€/)
  assert.match(en.currency_twd, /NT\$|\$/)
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('data-i18n="currency_off"'))
  // R6 #16: remaining FX options are populated from LANG_REGION_CURRENCIES in app.js
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('populateCurrencySelect'))
})

test('2: industryMode visible (not sr-only)', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('id="industryMode"'))
  const block = html.slice(
    html.indexOf('id="industryMode"') - 200,
    html.indexOf('id="industryMode"') + 200,
  )
  assert.ok(!block.includes('sr-only'), 'industryMode nearby markup must not be sr-only')
  assert.ok(html.includes('data-i18n="industry_label"'))
})

test('10: install prompt at bottom with iOS guide + dismiss', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  const installIdx = html.indexOf('id="installHint"')
  const footerIdx = html.indexOf('<footer')
  assert.ok(installIdx > 0 && footerIdx > installIdx, 'installHint above footer')
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  assert.match(en.install_ios, /Share|Home Screen/i)
  assert.ok(html.includes('id="installDismiss"'))
})

test('11: $X/lb display + deduped FX URL + 5ft 11in + letterbox map', () => {
  assert.equal(FX_API_URL, 'https://open.er-api.com/v6/latest/USD')
  const src = fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8')
  const urlMatches = src.match(/open\.er-api\.com\/v6\/latest\/USD/g) || []
  assert.equal(urlMatches.length, 1)

  const lbHit = detectUnits('$8.99/lb')[0]
  const enriched = enrichHit(lbHit, {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    sourceCurrency: 'USD',
  })
  const expected = pricePerKg(8.99, 7.2)
  assert.equal(enriched.label, `￥${expected.toFixed(2)}/kg`)
  assert.ok(!/斤|升/.test(enriched.label))

  const heightHits = detectUnits('Height 5ft 11in')
  assert.equal(heightHits.length, 1)
  assert.equal(heightHits[0].unit, 'height_in')
  assert.equal(heightHits[0].value, 5 * 12 + 11)
  const hLabel = enrichHit(heightHits[0], { targetCurrency: 'OFF' })
  assert.match(hLabel.label, /cm|m/)

  // adjacent ft+in combine
  const adjacent = combineHeightHits([
    { start: 0, end: 3, raw: '5ft', value: 5, unit: 'ft', kind: 'unit' },
    { start: 4, end: 7, raw: '11in', value: 11, unit: 'in', kind: 'unit' },
  ])
  assert.equal(adjacent.length, 1)
  assert.equal(adjacent[0].unit, 'height_in')

  const lb = objectContainRect(200, 400, 100, 100)
  assert.ok(Math.abs(lb.dispW - 200) < 1e-9)
  assert.ok(Math.abs(lb.offsetY - 100) < 1e-9)
  const mapped = mapContentBoxToElement(
    { x0: 0, y0: 0, x1: 1, y1: 1 },
    100,
    100,
    200,
    400,
  )
  assert.ok(Math.abs(mapped.y0 - 0.25) < 1e-9)
  assert.ok(Math.abs(mapped.y1 - 0.75) < 1e-9)
})

test('7: double-tap snap wired in app.js', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('bindDoubleSnap'))
  assert.ok(app.includes('dblclick'))
  assert.ok(app.includes('touchend'))
})

test('6: auto language must not persist as manual', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('resolveStartupLang'))
  assert.ok(app.includes('migrateLangPrefs'))
  assert.ok(app.includes('langManual'))
  assert.ok(!/writePrefs\(\{\s*lang\s*\}\)/.test(app))
  // only langSelect change persists lang (with langManual)
  assert.match(app, /langSelect[\s\S]*writePrefs\(\{\s*lang:\s*next,\s*langManual:\s*true/)
})
