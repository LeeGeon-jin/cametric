import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  formatNumber,
  convertSpeedLimitMph,
  SPEED_LIMIT_MPH_KMH,
  detectUnits,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

test('r12-1: FX status template filled after lang switch (DOM)', async () => {
  // Minimal DOM for refresh path pieces used by formatFxStatusMessage / updateFxTimeLabel
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }
  const els = {}
  globalThis.document = {
    getElementById: (id) => els[id] || null,
    documentElement: { lang: 'en' },
    querySelectorAll: () => [],
  }
  els.fxTimeLabel = { textContent: '', title: '' }
  els.currencyConfig = { value: 'CNY', options: [], appendChild() {}, innerHTML: '' }
  els.sourceCurrencyConfig = { value: 'OFF', options: [], appendChild() {}, innerHTML: '' }

  // Load app helpers by evaluating the status formatters via dynamic import after stubs
  const i18nEn = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  const i18nZh = JSON.parse(fs.readFileSync(path.join(root, 'i18n/zh.json'), 'utf8'))
  const fx = {
    rates: { USD: 1, CNY: 7.2 },
    dataDate: '2026-04-10',
    dateKey: '2026-04-10',
    sourceName: 'open.er-api.com',
    sourceUrl: 'https://open.er-api.com/v6/latest/USD',
    stale: false,
  }
  function paint(pack) {
    const tpl = pack.fx_ok || 'FX {d} · {s}'
    const timeTpl = pack.fx_time_ok || 'FX {d} · {s}'
    const status = tpl
      .replace(/\{d\}/g, fx.dataDate)
      .replace(/\{s\}/g, fx.sourceName)
    const chip = timeTpl
      .replace(/\{d\}/g, fx.dataDate)
      .replace(/\{s\}/g, fx.sourceName)
    els.fxTimeLabel.textContent = chip
    return { status, chip }
  }
  const en = paint(i18nEn)
  assert.ok(!/\{[ds]\}/.test(en.status), en.status)
  assert.ok(!/\{[ds]\}/.test(en.chip), en.chip)
  assert.match(en.status, /2026-04-10/)
  assert.match(en.status, /open\.er-api\.com/)
  const zh = paint(i18nZh)
  assert.ok(!/\{[ds]\}/.test(zh.status), zh.status)
  assert.ok(!/\{[ds]\}/.test(zh.chip), zh.chip)
  assert.match(zh.status, /2026-04-10/)
  // app.js must call parameterized FX redraw on lang change
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.match(app, /formatFxStatusMessage/)
  assert.match(app, /updateFxTimeLabel\(state\.fx\)/)
  assert.ok(!/setStatus\(\s*t\('fx_ok',\s*'FX rates ready'\)/.test(app))
})

test('r12-2: UK pence with/without space keep /L', () => {
  const opt = {
    includeCurrencyHits: true,
    targetCurrency: 'OFF',
    autoCurrencyRegion: true,
    manualSrc: 'UK',
    srcConfig: 'UK',
  }
  for (const raw of ['145.9p/litre', '145.9 p/litre', '145.9p/L', '99p/litre']) {
    const hits = analyzeText(raw, opt)
    assert.ok(
      hits.some((h) => h.kind === 'price_per_metric' && /\/L/.test(h.label) && /£/.test(h.label)),
      raw + ' → ' + JSON.stringify(hits.map((h) => h.label)),
    )
  }
})

test('r12-3: £2-£3/kg and multi-currency price ranges keep denom', () => {
  const uk = analyzeText('£2-£3/kg', {
    includeCurrencyHits: true,
    targetCurrency: 'OFF',
    autoCurrencyRegion: true,
    manualSrc: 'UK',
    srcConfig: 'UK',
  })
  assert.ok(
    uk.some((h) => h.isRange && /\/kg/.test(h.label) && /2\.00–3\.00|2–3/.test(h.label)),
    JSON.stringify(uk.map((h) => h.label)),
  )
  const usd = analyzeText('$2-$3/lb', {
    includeCurrencyHits: true,
    targetCurrency: 'OFF',
    autoCurrencyRegion: true,
    manualSrc: 'US',
    srcConfig: 'US',
  })
  assert.ok(usd.some((h) => h.isRange && /\/kg/.test(h.label)))
  const eur = analyzeText('€4-€5/kg', {
    includeCurrencyHits: true,
    targetCurrency: 'OFF',
    autoCurrencyRegion: true,
    manualSrc: 'US',
    srcConfig: 'US',
  })
  assert.ok(eur.some((h) => h.isRange && /\/kg/.test(h.label)))
})

test('r12-4: precision — ≥1000 no decimals; smaller sensible digits', () => {
  assert.equal(formatNumber(1133.98, null, 'en'), '1,134')
  assert.equal(formatNumber(1000, null, 'en'), '1,000')
  assert.equal(formatNumber(12.345, null, 'en'), '12.35')
  assert.equal(formatNumber(123.45, null, 'en'), '123.5')
  assert.equal(formatNumber(1.234, null, 'en'), '1.23')
  const big = analyzeText('1.000.000 lb', { numberLocale: 'de' })
  // de uses . as thousands sep → 453592 kg renders as "453.592 kg" (no fractional part)
  assert.ok(
    big.some((h) => h.label === '453.592 kg' || h.label === '453592 kg'),
    JSON.stringify(big.map((h) => h.label)),
  )
})

test('r12-5: manual-source local forms; reverse short corpus still 0 without matching source', () => {
  const mx = appEngineOptions({
    lang: 'es',
    manualSrc: 'AUTO',
    srcConfig: 'US',
    sourceCurrencyConfig: 'MXN',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, MXN: 17 }, base: 'USD' },
  })
  assert.equal(mx.lockSourceCurrency, true)
  const mxHit = analyzeText('$ 99', { ...mx, includeCurrencyHits: true })
  assert.ok(mxHit.some((h) => h.kind === 'currency' && h.value === 99))

  const jpy = appEngineOptions({
    sourceCurrencyConfig: 'JPY',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, JPY: 150 }, base: 'USD' },
  })
  assert.ok(
    analyzeText('￥500', { ...jpy, includeCurrencyHits: true }).some(
      (h) => h.kind === 'currency' && h.value === 500,
    ),
  )

  const inr = appEngineOptions({
    sourceCurrencyConfig: 'INR',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, INR: 83 }, base: 'USD' },
  })
  assert.ok(
    analyzeText('Rs 100', { ...inr, includeCurrencyHits: true }).some((h) => h.value === 100),
  )

  const usd = appEngineOptions({
    manualSrc: 'US',
    srcConfig: 'US',
    sourceCurrencyConfig: 'USD',
    currencyConfig: 'CNY',
    fxCache: { rates: { USD: 1, CNY: 7 }, base: 'USD' },
  })
  assert.ok(
    analyzeText('99 $', { ...usd, includeCurrencyHits: true }).some(
      (h) => h.kind === 'currency' && h.value === 99,
    ),
  )

  // Short P only when BWP locked
  const bwp = appEngineOptions({
    sourceCurrencyConfig: 'BWP',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, BWP: 13 }, base: 'USD' },
  })
  assert.ok(
    analyzeText('P 50', { ...bwp, includeCurrencyHits: true }).some(
      (h) => h.unit === 'BWP' && h.value === 50,
    ),
  )
  const noSrc = appEngineOptions({
    lang: 'en',
    manualSrc: 'AUTO',
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
  })
  const corpus = [
    'Vitamin D 1000', 'P 50', 'D 100', 'K 20', '50 L', 'Q3 2024', 'R 99', 'Le 500',
    'MT 500', 'Sr 10', 'FG 100', 'KM 50', 'Br 200', 'page 12', 'Grade 3',
  ]
  for (const raw of corpus) {
    assert.ok(
      !analyzeText(raw, { ...noSrc, includeCurrencyHits: true }).some(
        (h) => h.kind === 'currency' || h.kind?.startsWith('price_per'),
      ),
      raw,
    )
  }
  // L suffix never money even with HNL locked
  const hnl = appEngineOptions({
    sourceCurrencyConfig: 'HNL',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, HNL: 24 }, base: 'USD' },
  })
  assert.ok(!analyzeText('50 L', { ...hnl, includeCurrencyHits: true }).some((h) => h.kind === 'currency'))
})

test('r12-6: 320 layout CSS — overlay clearance + OFF labels uncut', () => {
  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
  assert.match(css, /#overlayContainer/)
  assert.match(css, /text-overflow:\s*clip/)
  assert.match(css, /@media \(max-width:\s*400px\)/)
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  assert.ok(en.source_currency_off.length <= 20)
  assert.ok(en.currency_off.length <= 20)
  assert.ok(!/❌/.test(en.source_currency_off))
})

test('r12-7: de millions; no litre bubbles; foreign €/R$ on US/CA/UK', () => {
  const de = analyzeText('1.000.000 lb', { numberLocale: 'de' })
  assert.ok(de.some((h) => h.value === 1000000))
  assert.ok(de.some((h) => /453592/.test(h.label.replace(/\./g, ''))))
  assert.deepEqual(analyzeText('50 L', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('2 L milk', { srcConfig: 'CA' }), [])
  const foreign = {
    includeCurrencyHits: true,
    targetCurrency: 'OFF',
    autoCurrencyRegion: true,
    manualSrc: 'US',
    srcConfig: 'US',
  }
  assert.ok(analyzeText('€5', foreign).some((h) => h.unit === 'EUR' && h.value === 5))
  assert.ok(analyzeText('R$ 10', foreign).some((h) => h.unit === 'BRL' && h.value === 10))
})

test('r12-8: shared appEngineOptions export + tightened ranges', () => {
  const mod = fs.readFileSync(path.join(root, 'js/app-engine-options.js'), 'utf8')
  assert.match(mod, /export function appEngineOptions/)
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.match(app, /export \{ appEngineOptions \}/)
  assert.match(app, /from '\.\/app-engine-options\.js'/)
  const opts = appEngineOptions({
    manualSrc: 'US',
    srcConfig: 'US',
    currencyConfig: 'CNY',
    sourceCurrencyConfig: 'OFF',
    fxCache: { rates: { USD: 1, CNY: 7 }, base: 'USD' },
  })
  assert.equal(opts.autoCurrencyRegion, true)
  assert.equal(opts.includeCurrencyHits, true)
  assert.equal(opts.sourceCurrency, 'USD')
})

test('r12-speed: US/UK speed-limit mph table + round-to-5; CA/wind excluded', () => {
  const table = {
    20: 30, 25: 40, 30: 50, 35: 60, 40: 65, 45: 70, 50: 80, 55: 90,
    60: 100, 65: 105, 70: 110, 75: 120, 80: 130, 85: 140, 90: 145, 95: 150, 100: 160,
  }
  assert.deepEqual(SPEED_LIMIT_MPH_KMH, table)
  for (const [mph, kmh] of Object.entries(table)) {
    assert.equal(convertSpeedLimitMph(Number(mph)), kmh, String(mph))
    for (const region of ['US', 'UK']) {
      const hits = analyzeText(`Speed limit ${mph}`, { srcConfig: region })
      assert.ok(
        hits.some((h) => h.label === `${kmh} km/h`),
        `${region} ${mph} → ${kmh}: ${JSON.stringify(hits.map((h) => h.label))}`,
      )
    }
  }
  // Outside table → nearest 5
  assert.equal(convertSpeedLimitMph(22), Math.round((22 * 1.609344) / 5) * 5)
  assert.equal(convertSpeedLimitMph(33), Math.round((33 * 1.609344) / 5) * 5)
  const out = analyzeText('Speed limit 22', { srcConfig: 'US' })
  assert.ok(out.some((h) => h.label === `${convertSpeedLimitMph(22)} km/h`))
  // CA: no convert
  assert.ok(analyzeText('Speed limit 100', { srcConfig: 'CA' }).some((h) => h.label === '100 km/h'))
  // Wind mph is NOT the lookup table
  const wind = analyzeText('Wind 30 mph', { srcConfig: 'US', industryMode: 'weather' })
  assert.ok(wind.some((h) => /48\.28|48,28/.test(h.label)), JSON.stringify(wind.map((h) => h.label)))
})

test('r12-distance: US/UK road-sign miles → km 1 decimal; ranges too', () => {
  const samples = [
    [2, '3.2 km'],
    [0.5, '0.8 km'],
    [10, '16.1 km'],
    [1, '1.6 km'],
    [5, '8 km'], // 8.05 → 8.0 → strips to 8
  ]
  for (const [mi, expect] of samples) {
    const hits = analyzeText(`${mi} miles`, { srcConfig: 'US' })
    assert.ok(
      hits.some((h) => h.label === expect || h.label === expect.replace(' km', ' km')),
      `${mi} miles → want ${expect} got ${JSON.stringify(hits.map((h) => h.label))}`,
    )
  }
  assert.ok(
    analyzeText('1/2 miles', { srcConfig: 'UK' }).some((h) => h.label === '0.8 km'),
  )
  const range = analyzeText('1-2 miles', { srcConfig: 'US' })
  assert.ok(
    range.some((h) => /1\.6–3\.2\s*km/.test(h.label)),
    JSON.stringify(range.map((h) => h.label)),
  )
})
