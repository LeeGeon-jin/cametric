import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import {
  analyzeText,
  detectUnits,
  parseQuantity,
  usesDotThousands,
  REGION_PRESETS,
  GAS_MARK_C,
  fetchFxRates,
  FX_API_FALLBACKS,
  disambiguateCurrencySymbol,
  combineLbOzHits,
} from '../js/engine.js'
import { getOccasionCell, REGION_OCCASION_MATRIX } from '../js/region-unit-matrix.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const fxOff = { includeCurrencyHits: true, targetCurrency: 'OFF' }

test('r8-1: lowercase ft is feet; capital Ft is HUF', () => {
  for (const raw of ['6 ft', '8 ft', '1,200 ft', '35,000 ft', '6ft']) {
    const hits = analyzeText(raw, { ...fxOff, targetCurrency: 'CNY', srcConfig: 'US' })
    assert.ok(
      hits.some((h) => h.kind === 'unit' && (h.unit === 'ft' || h.unit === 'height_in') && /m\b/.test(h.label)),
      raw,
    )
    assert.ok(!hits.some((h) => h.unit === 'HUF'), raw)
  }
  const height = analyzeText('5 ft 11 in', { srcConfig: 'US' })
  assert.ok(height.some((h) => /m\b/.test(h.label)))
  const huf = analyzeText('1990 Ft', { ...fxOff, lang: 'hu', srcConfig: 'UK' })
  assert.ok(huf.some((h) => h.unit === 'HUF' && h.value === 1990))
  const hufPrefix = analyzeText('Ft 1990', { ...fxOff, lang: 'hu' })
  assert.ok(hufPrefix.some((h) => h.unit === 'HUF' && h.value === 1990))
})

test('r8-2: English locales treat dot as decimal; de keeps thousands', () => {
  assert.equal(usesDotThousands('en'), false)
  assert.equal(usesDotThousands('US'), false)
  assert.equal(usesDotThousands('de'), true)
  assert.equal(parseQuantity('2.500', { numberLocale: 'en' }).value, 2.5)
  assert.equal(parseQuantity('2.500', { numberLocale: 'de' }).value, 2500)
  // Empty locale keeps OCR price-tag thousands (₫50.000 style)
  assert.equal(parseQuantity('50.000').value, 50000)

  const miles = analyzeText('12.500 miles', { srcConfig: 'US', numberLocale: 'en' })
  assert.ok(miles.some((h) => Math.abs(h.value - 12.5) < 0.001 && /km/.test(h.label)))
  // R15: ambiguous 2.500 lb (EU thousands lookalike) is rejected — prefer silence
  assert.deepEqual(analyzeText('2.500 lb', { srcConfig: 'US', numberLocale: 'en' }), [])
  // Explicit 2.5 lb still converts
  const lb = analyzeText('2.5 lb', { srcConfig: 'US', numberLocale: 'en' })
  assert.ok(lb.some((h) => Math.abs(h.value - 2.5) < 0.001 && /1\.13\s*kg/.test(h.label)))
})

test('r8-3: CA oven Bake→°F; weather High→°C; ton=2000 lb', () => {
  assert.equal(REGION_PRESETS.CA.ton, 'short')
  const bake = analyzeText('Bake at 350°', { srcConfig: 'CA' })
  assert.ok(bake.some((h) => /176\.7\s*°C/.test(h.label)), JSON.stringify(bake))
  const weather = analyzeText('High 5°', { srcConfig: 'CA' })
  assert.ok(weather.some((h) => h.label === '5 °C' || /5\s*°C/.test(h.label)))
  const tons = analyzeText('10 tons', { srcConfig: 'CA' })
  assert.ok(tons.some((h) => /9\.07\s*t/.test(h.label)))
  const cell = getOccasionCell('CA', 'freight_tonnage')
  assert.ok(/2000/.test(cell.standard))
  assert.ok(cell.sources.some((s) => /laws-lois\.justice\.gc\.ca/.test(s)))
})

test('r8-4: UK 7.5T/t = tonne; ton/tons = long; Gas mark → °C', () => {
  for (const raw of ['7.5T', '7.5 t', '7.5T limit']) {
    const hits = analyzeText(raw, { srcConfig: 'UK' })
    assert.ok(
      hits.some((h) => (h.unit === 'tonne' || h.unitResolved === 'tonne') && h.label === '7.5 t'),
      raw,
    )
  }
  const word = analyzeText('7.5 tons', { srcConfig: 'UK' })
  assert.ok(word.some((h) => /7\.62\s*t/.test(h.label)))
  assert.equal(GAS_MARK_C[4], 180)
  const gas = analyzeText('Gas mark 4', { srcConfig: 'UK' })
  assert.ok(gas.some((h) => h.label === '180 °C'))
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(/T\/t = tonne|`T`\/`t` = tonne/i.test(readme))
  assert.ok(/Gas mark/i.test(readme))
})

test('r8-5: wind / clearance / lb+oz / US gal / cup notes', () => {
  assert.equal(REGION_OCCASION_MATRIX.US.wind_speed.defaultUnit, 'mph')
  assert.equal(REGION_OCCASION_MATRIX.UK.wind_speed.defaultUnit, 'mph')
  assert.ok(/km\/h/.test(REGION_OCCASION_MATRIX.CA.wind_speed.defaultUnit))

  const clear = analyzeText("14'6\"", { srcConfig: 'UK' })
  assert.ok(clear.some((h) => /4\.42\s*m/.test(h.label)))

  const merged = combineLbOzHits([
    { start: 0, end: 4, raw: '7 lb', value: 7, unit: 'lb', kind: 'unit' },
    { start: 5, end: 9, raw: '8 oz', value: 8, unit: 'oz', kind: 'unit' },
  ])
  assert.equal(merged.length, 1)
  assert.equal(merged[0].value, 7.5)
  const lbOz = analyzeText('7 lb 8 oz', { srcConfig: 'US' })
  assert.ok(lbOz.some((h) => /3\.4\s*kg/.test(h.label)))

  const gal = analyzeText('1 gal', { srcConfig: 'US' })
  assert.ok(gal.some((h) => /3\.79\s*L/.test(h.label)))
  const cup = REGION_OCCASION_MATRIX.US.recipe_cup_spoon
  assert.ok(/236\.58/.test(cup.standard))
  assert.ok(/240/.test(cup.standard + (cup.notes || '')))
  assert.ok(cup.sources.some((s) => /fda\.gov/i.test(s)))
})

test('r8-6: primary legal sources in matrix + README', () => {
  const ca = getOccasionCell('CA', 'freight_tonnage')
  assert.ok(ca.sources.every((s) => !/wikipedia\.org|usma\.org/i.test(s)))
  assert.ok(ca.sources.some((s) => /laws-lois\.justice\.gc\.ca/.test(s)))
  const uk = getOccasionCell('UK', 'clearance')
  assert.ok(uk.sources.some((s) => /legislation\.gov\.uk/.test(s)))
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(/laws-lois\.justice\.gc\.ca/.test(readme))
  assert.ok(/legislation\.gov\.uk/.test(readme))
  assert.ok(/Measurement Canada/i.test(readme))
})

test('r8-7: regional $ and Rs → local FX codes', () => {
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'CA', text: '$99' }), 'CAD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'CA', text: '$ 99' }), 'CAD')
  // Currency-manual: bare $ outside US/CA/UK no longer maps via locale/srcConfig
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'MX' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'CL' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'CO' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'AR' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'HK' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'AU' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'SG' }), 'USD')
  // Tagged dollars still recognized
  assert.equal(disambiguateCurrencySymbol('MX$', {}), 'MXN')
  assert.equal(disambiguateCurrencySymbol('AU$', {}), 'AUD')
  assert.equal(disambiguateCurrencySymbol('S$', {}), 'SGD')
  assert.equal(disambiguateCurrencySymbol('HK$', {}), 'HKD')

  const ca = analyzeText('$99', { ...fxOff, srcConfig: 'CA' })
  assert.ok(ca.some((h) => h.kind === 'currency' && h.value === 99))
  const caSp = analyzeText('$ 99', { ...fxOff, srcConfig: 'CA' })
  assert.ok(caSp.some((h) => h.kind === 'currency' && h.value === 99))
  const pk = analyzeText('Rs 500', { ...fxOff, text: 'Karachi Rs 500', srcConfig: 'US' })
  assert.ok(pk.some((h) => h.unit === 'PKR' || h.sourceHint === 'PKR' || h.unit === 'INR'))
  // Prefer LKR/NPR when context says so
  const lk = analyzeText('Rs 100', { ...fxOff, lang: 'en' })
  assert.ok(lk.some((h) => ['PKR', 'INR', 'LKR', 'NPR'].includes(h.unit)))
})

test('r8-8: local symbols FCFA/ISO/TSh/USh/J$/₡ (R11 drops bare MT/R)', () => {
  const samples = [
    ['FCFA 1000', 'XAF'],
    ['CFA 500', 'XOF'],
    ['MZN 250', 'MZN'],
    ['TSh 2000', 'TZS'],
    ['USh 3000', 'UGX'],
    ['ZAR 99', 'ZAR'],
    ['J$50', 'JMD'],
    ['TT$20', 'TTD'],
    ['₡500', 'CRC'],
  ]
  for (const [raw, code] of samples) {
    const hits = detectUnits(raw)
    assert.ok(
      hits.some((h) => h.kind === 'currency' && (h.unit === code || h.sourceHint === code)),
      `${raw} → ${code}: ${JSON.stringify(hits)}`,
    )
  }
  // R11/R12 reverse: short tokens gated — no money bubbles without matching locked source
  for (const raw of ['MT 250', 'R99', '50 L', 'P 50']) {
    assert.ok(
      !analyzeText(raw, { includeCurrencyHits: true, targetCurrency: 'OFF', sourceCurrencyConfig: 'OFF' }).some(
        (h) => h.kind === 'currency',
      ),
      `no currency for ${raw}`,
    )
  }
})

test('r8-9: keep /L /kg /100g after FX', () => {
  const opt = {
    srcConfig: 'CA',
    sourceCurrency: 'CAD',
    targetCurrency: 'EUR',
    includeCurrencyHits: true,
    fxCache: { rates: { CAD: 1.35, EUR: 0.92 }, base: 'USD' },
  }
  const perL = analyzeText('Regular $1.65/L', opt)
  assert.ok(perL.some((h) => h.kind === 'price_per_metric' && /\/L/.test(h.label)), JSON.stringify(perL))
  const perKg = analyzeText('$4.99/kg', {
    ...opt,
    srcConfig: 'US',
    sourceCurrency: 'USD',
    fxCache: { rates: { USD: 1, EUR: 0.92 }, base: 'USD' },
  })
  assert.ok(perKg.some((h) => /\/kg/.test(h.label)))
  const per100 = analyzeText('€3/100g', {
    ...opt,
    sourceCurrency: 'EUR',
    fxCache: { rates: { EUR: 0.92 }, base: 'USD' },
  })
  assert.ok(per100.some((h) => /\/100g/.test(h.label)))
})

test('r8-10: npm build stamps SW REV from content hash; CSS rebuild path', () => {
  const build = fs.readFileSync(path.join(root, 'scripts/static-build.mjs'), 'utf8')
  assert.ok(build.includes("node_modules', 'tailwindcss'") || build.includes('node_modules/tailwindcss'))
  assert.ok(!/spawnSync\(\s*'npx'/.test(build))
  assert.ok(build.includes("css/tailwind.css"))
  assert.ok(/const REV = '/.test(fs.readFileSync(path.join(root, 'sw.js'), 'utf8')))
  assert.ok(build.includes("const REV = '"))
  assert.ok(build.includes('js/currencies.js'))
  assert.ok(build.includes('js/region-unit-matrix.js'))

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const hashFiles = [
    'index.html',
    'js/app.js',
    'js/app-engine-options.js',
    'js/fx-status.js',
    'js/engine.js',
    'js/currencies.js',
    'js/currency-guards.js',
    'js/region-unit-matrix.js',
    'js/region-locate.js',
    'js/region-polygons.js',
    'js/region-polygons-data.js',
    'js/region-territories.js',
    'js/sign-layout.js',
    'js/ca-imperial.js',
    'js/ca-imperial-labels.js',
    'js/camera.js',
    'js/storage.js',
    'js/native-platform.js',
    'js/recognize-client.js',
    'js/recognize-items.js',
    'js/ocr-normalize.js',
    'css/styles.css',
    'css/tailwind.css',
    'manifest.json',
  ]
  const h = createHash('sha256')
  for (const rel of hashFiles) h.update(fs.readFileSync(path.join(root, rel)))
  const expected = `v${pkg.version}-${h.digest('hex').slice(0, 8)}`
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8')
  const m = sw.match(/const REV = '([^']+)'/)
  assert.ok(m, 'SW REV present')
  assert.match(m[1], /^v\d+\.\d+\.\d+-[a-f0-9]{8}$/)
  assert.equal(m[1], expected, 'SW REV must match content hash from npm run build')
})

test('r8-11: er-api success accepted without frankfurter chase for missing KPW', async () => {
  assert.ok(/open\.er-api\.com/.test(FX_API_FALLBACKS[0]))
  const engine = fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8')
  assert.ok(/R8 #11|if primary er-api succeeds/i.test(engine))
  assert.ok(/Only fall back to frankfurter when the request itself fails/i.test(engine))

  const calls = []
  const fakeRates = { USD: 1, EUR: 0.9, CAD: 1.3, GBP: 0.8, CNY: 7.1, JPY: 150 }
  // Omit KPW on purpose
  globalThis.fetch = async (url) => {
    calls.push(String(url))
    if (/open\.er-api/.test(url)) {
      return {
        ok: true,
        json: async () => ({
          result: 'success',
          base_code: 'USD',
          time_last_update_utc: 'Thu, 01 Jan 2026 00:00:00 +0000',
          rates: fakeRates,
        }),
      }
    }
    throw new Error('frankfurter should not be called')
  }
  const prevLS = globalThis.localStorage
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  }
  try {
    const out = await fetchFxRates({ force: true })
    assert.equal(out.source, 'network')
    assert.ok(/open\.er-api/.test(out.sourceUrl || FX_API_FALLBACKS[0]))
    assert.ok(calls.every((u) => /open\.er-api/.test(u)))
    assert.ok(!calls.some((u) => /frankfurter/.test(u)))
    assert.ok(out.missingTargets?.includes('KPW') || !out.rates.KPW)
  } finally {
    globalThis.localStorage = prevLS
    delete globalThis.fetch
  }
})

test('r8: no LinkedIn / no traditional CN units in tree', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(!/linkedin/i.test(readme))
  assert.ok(!/\bjin\b|市斤|兩|钱/.test(readme))
  const engine = fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8')
  assert.ok(!/市斤|\bjin\b/.test(engine))
})
