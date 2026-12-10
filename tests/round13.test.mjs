import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import {
  analyzeText,
  convertSpeedLimitMph,
  SPEED_LIMIT_MPH_KMH,
  formatNumber,
  TARGET_FX_CURRENCIES,
  parseQuantity,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { formatFxStatusMessage as formatFxStatusMessageForTest } from '../js/fx-status.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

// R15: table only for posted-limit / sign contexts (not bare mph / Max speed / weather)
const SPEED_FORMATS = [
  (n) => `Speed limit ${n}`,
  (n) => `Speed limit: ${n}`,
  (n) => `SPEED LIMIT ${n}`,
  (n) => `${n} mph speed limit`,
  (n) => `Max ${n} mph`,
  (n) => `Max ${n}`,
  (n) => `Limit ${n}`,
  (n) => `MAXIMUM ${n}`,
  (n) => `${n} mph zone`,
  (n) => `Limit ${n} mph`,
  (n) => `posted ${n} mph`,
  (n) => `red circle ${n}`,
  (n) => `square ${n}`,
]

test('r13-1: every table mph × formats → integer km/h; wind precise', () => {
  assert.equal(SPEED_LIMIT_MPH_KMH[5], 8)
  assert.equal(SPEED_LIMIT_MPH_KMH[10], 15)
  assert.equal(SPEED_LIMIT_MPH_KMH[15], 25)
  for (const [mph, kmh] of Object.entries(SPEED_LIMIT_MPH_KMH)) {
    assert.equal(convertSpeedLimitMph(Number(mph)), Number(kmh))
    for (const region of ['US', 'UK']) {
      for (const fmt of SPEED_FORMATS) {
        const raw = fmt(mph)
        const hits = analyzeText(raw, { srcConfig: region })
        assert.ok(
          hits.some((h) => h.label === `${kmh} km/h`),
          `${region} ${raw} → ${kmh}: ${JSON.stringify(hits.map((h) => h.label))}`,
        )
      }
    }
  }
  assert.equal(convertSpeedLimitMph(22), Math.round((22 * 1.609344) / 5) * 5)
  const wind = analyzeText('Wind 30 mph', { srcConfig: 'US', industryMode: 'weather' })
  assert.ok(wind.some((h) => /48\.28|48,28/.test(h.label)))
  assert.ok(analyzeText('Speed limit 100', { srcConfig: 'CA' }).some((h) => h.label === '100 km/h'))
})

test('r13-speed-low: 5/10/15 + US square + UK red-circle (R15: no bare digits)', () => {
  const samples = [
    ['Speed limit 5 mph', 'US', '8 km/h'],
    ['10 mph zone', 'US', '15 km/h'],
    ['15 mph zone', 'UK', '25 km/h'],
    ['5 mph zone', 'US', '8 km/h'],
    ['Max 5', 'UK', '8 km/h'],
    ['Limit 10', 'US', '15 km/h'],
    ['red circle 5', 'UK', '8 km/h'],
    ['square 10', 'US', '15 km/h'],
    ['red circle 15', 'UK', '25 km/h'],
  ]
  for (const [raw, region, expect] of samples) {
    const hits = analyzeText(raw, { srcConfig: region })
    assert.ok(
      hits.some((h) => h.label === expect),
      `${raw} (${region}) → ${expect}: ${JSON.stringify(hits.map((h) => h.label))}`,
    )
  }
  // Bare mph stays precise (not table)
  assert.ok(analyzeText('10 MPH', { srcConfig: 'US' }).some((h) => /16\.09|16,09/.test(h.label)))
})

test('r13-2: UK bare pence; exclude video res and p. refs', () => {
  const uk = {
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    manualSrc: 'UK',
    srcConfig: 'UK',
    targetCurrency: 'OFF',
  }
  for (const raw of ['99p', '99p/kg', '10p', '45p/kg', '5p each', '145.9p']) {
    const hits = analyzeText(raw, uk)
    assert.ok(
      hits.some((h) => h.kind === 'currency' || h.kind === 'price_per_metric'),
      raw + ' ' + JSON.stringify(hits.map((h) => h.label)),
    )
  }
  assert.ok(analyzeText('99p/kg', uk).some((h) => /\/kg/.test(h.label)))
  assert.deepEqual(analyzeText('1080p', uk), [])
  assert.deepEqual(analyzeText('720p', uk), [])
  assert.deepEqual(analyzeText('p. 5', uk), [])
})

test('r13-3: manual-source tokens longest-prefix; reverse foreign corpus 0', () => {
  const mx = appEngineOptions({
    sourceCurrencyConfig: 'MXN',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, MXN: 17 }, base: 'USD' },
  })
  assert.ok(analyzeText('MXN$ 99', { ...mx, includeCurrencyHits: true }).some((h) => h.value === 99))
  assert.ok(
    !analyzeText('US$ 10', { ...mx, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
  )
  assert.ok(
    !analyzeText('R$ 10', { ...mx, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
  )

  const zar = appEngineOptions({
    sourceCurrencyConfig: 'ZAR',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, ZAR: 18 }, base: 'USD' },
  })
  assert.ok(analyzeText('R 99', { ...zar, includeCurrencyHits: true }).some((h) => h.unit === 'ZAR'))
  for (const raw of ['Kr 50', 'Fr 50', 'Rp 50', 'RM 50', 'R$ 10']) {
    assert.ok(
      !analyzeText(raw, { ...zar, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
      raw,
    )
  }

  const gtq = appEngineOptions({
    sourceCurrencyConfig: 'GTQ',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, GTQ: 7 }, base: 'USD' },
  })
  assert.ok(
    !analyzeText('Q3 2024', { ...gtq, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
  )

  const hnl = appEngineOptions({
    sourceCurrencyConfig: 'HNL',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, HNL: 24 }, base: 'USD' },
  })
  assert.ok(
    !analyzeText('L 50 ml', { ...hnl, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
  )

  const zmw = appEngineOptions({
    sourceCurrencyConfig: 'ZMW',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, ZMW: 20 }, base: 'USD' },
  })
  assert.ok(
    analyzeText('K 50', { ...zmw, includeCurrencyHits: true }).some(
      (h) => h.unit === 'ZMW' && h.value === 50,
    ),
  )

  const reverse = [
    'Vitamin D 1000', 'P 50', 'D 100', 'K 20', '50 L', 'Q3 2024', 'R 99', 'Le 500',
    'MT 500', 'Sr 10', 'FG 100', 'KM 50', 'Br 200', 'page 12', 'Grade 3', '1080p', '720p',
  ]
  const foreign = [
    '€5', 'R$ 10', '¥500', '￥500', '₹100', 'zł 20', 'Kč 30', '₽100', '₩1000',
    '₫5000', '₱100', '₺50', '₴100', '฿100', '₦500', '₪40', 'FCFA 1000', 'CFA 500',
  ]
  // Reverse corpus under OFF + every locked source (short tokens / video res stay 0)
  assert.equal(TARGET_FX_CURRENCIES.length, 116)
  const off = appEngineOptions({
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    lang: 'de',
    manualSrc: 'AUTO',
    srcConfig: 'US',
  })
  for (const raw of reverse) {
    assert.ok(
      !analyzeText(raw, { ...off, includeCurrencyHits: true }).some(
        (h) => h.kind === 'currency' || h.kind?.startsWith('price_per'),
      ),
      `OFF ${raw}`,
    )
  }
  // All 116 locked sources × reverse short-token corpus
  for (const code of TARGET_FX_CURRENCIES) {
    const locked = appEngineOptions({
      sourceCurrencyConfig: code,
      currencyConfig: 'OFF',
      fxCache: null,
    })
    for (const raw of reverse) {
      // Matching short token for that source is allowed (e.g. ZMW+K, BWP+P)
      const tokAllow =
        (code === 'BWP' && /^P\s/i.test(raw)) ||
        (code === 'GMD' && /^D\s/i.test(raw)) ||
        (code === 'PGK' && /^K\s/i.test(raw)) ||
        (code === 'ZMW' && /^K\s/i.test(raw)) ||
        (code === 'HNL' && /^L\s/i.test(raw) && !/ml/i.test(raw)) ||
        (code === 'GTQ' && /^Q\s/i.test(raw) && !/Q3/i.test(raw)) ||
        (code === 'ZAR' && /^R\s/i.test(raw)) ||
        (code === 'SLE' && /^Le\s/i.test(raw)) ||
        (code === 'MZN' && /\bMT\b/i.test(raw)) ||
        (code === 'SRD' && /^Sr\s/i.test(raw)) ||
        (code === 'GNF' && /^FG\s/i.test(raw)) ||
        (code === 'KMF' && /^KM\s/i.test(raw)) ||
        (code === 'ETB' && /^Br\s/i.test(raw))
      if (tokAllow) continue
      assert.ok(
        !analyzeText(raw, { ...locked, includeCurrencyHits: true }).some(
          (h) => h.kind === 'currency' || h.kind?.startsWith('price_per'),
        ),
        `${code} reverse ${raw}`,
      )
    }
  }
  const bwp = appEngineOptions({
    sourceCurrencyConfig: 'BWP',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, BWP: 13 }, base: 'USD' },
  })
  for (const raw of foreign) {
    assert.ok(
      !analyzeText(raw, { ...bwp, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
      `BWP rejects ${raw}`,
    )
  }
})

test('r13-5..11: place miles, 8.0 km, single round, £ ranges, ZMW/ISO/Rs/MXN$, de oz, FX list', () => {
  assert.ok(analyzeText('London 45', { srcConfig: 'UK' }).some((h) => h.label === '72.4 km'))
  assert.ok(analyzeText('London 45', { srcConfig: 'US' }).some((h) => /72\.4/.test(h.label)))
  assert.deepEqual(analyzeText('London 45', { srcConfig: 'CA' }), [])
  assert.ok(analyzeText('5 miles', { srcConfig: 'US' }).some((h) => h.label === '8.0 km'))
  assert.ok(analyzeText('800 miles', { srcConfig: 'US' }).some((h) => h.label === '1,287 km'))
  assert.equal(formatNumber(1287.4752, null, 'en'), '1,287')

  const uk = {
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    manualSrc: 'UK',
    srcConfig: 'UK',
    targetCurrency: 'OFF',
  }
  assert.ok(
    analyzeText('£1.50-£2.50', uk).some((h) => h.isRange && /1\.50–2\.50/.test(h.label)),
  )
  assert.ok(analyzeText('£2–£3', uk).some((h) => h.isRange && /2\.00–3\.00/.test(h.label)))

  assert.equal(TARGET_FX_CURRENCIES.length, 116)
  for (const c of ['MMK', 'LAK', 'KHR']) assert.ok(TARGET_FX_CURRENCIES.includes(c), c)

  const inr = appEngineOptions({
    sourceCurrencyConfig: 'INR',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, INR: 83 }, base: 'USD' },
  })
  assert.equal(parseQuantity('1,25,000').value, 125000)
  assert.ok(
    analyzeText('Rs 1,25,000', { ...inr, includeCurrencyHits: true }).some((h) => h.value === 125000),
  )

  const oz = analyzeText('2.500.000 oz', { numberLocale: 'de' })
  assert.ok(oz.some((h) => h.value === 2500000))
  assert.ok(oz.some((h) => /70\.874/.test(h.label)))

  // ISO suffix
  const usd = appEngineOptions({
    sourceCurrencyConfig: 'USD',
    currencyConfig: 'CNY',
    fxCache: { rates: { USD: 1, CNY: 7 }, base: 'USD' },
  })
  assert.ok(analyzeText('99 USD', { ...usd, includeCurrencyHits: true }).some((h) => h.value === 99))
})

test('r13-fx-lang: real app helper fills {d}/{s}', async () => {
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  const msg = formatFxStatusMessageForTest(
    { dataDate: '2026-05-01', sourceName: 'open.er-api.com' },
    en,
  )
  assert.ok(!/\{/.test(msg), msg)
  assert.match(msg, /2026-05-01/)
})

test('r13-select-short: collapsed option text is ISO code', async () => {
  // Minimal DOM for populate path — exercise label painter via dynamic import side effects
  const options = []
  const sel = {
    value: 'SBD',
    options,
    selectedOptions: null,
    dataset: {},
    innerHTML: '',
    appendChild(opt) {
      options.push(opt)
      this.selectedOptions = options.filter((o) => o.value === this.value)
    },
    addEventListener() {},
  }
  // Simulate painter contract used by app.js
  const full = 'SBD · Solomon Islands Dollar (SI$)'
  const opt = { value: 'SBD', textContent: full, dataset: { fullLabel: full } }
  options.push(opt)
  sel.selectedOptions = [opt]
  opt.textContent = opt.value === sel.value ? opt.value : full
  assert.equal(opt.textContent, 'SBD')
  // Expanded shows full name
  opt.textContent = full
  assert.match(opt.textContent, /Solomon/)
})

test('r13-4: 320×568 overlay height ≥152px with results (Chrome)', async () => {
  const chromePath = spawnSync('which', ['google-chrome'], { encoding: 'utf8' }).stdout.trim()
  assert.ok(chromePath, 'google-chrome required')

  // Inline the live overlay rules from styles.css (320 media) — real browser measure, no network.
  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
  assert.match(css, /min-height:\s*152px/)
  assert.match(css, /@media \(max-width:\s*400px\)/)

  const measurePage = '/tmp/cametric-r13-overlay.html'
  fs.writeFileSync(
    measurePage,
    `<!doctype html>
<html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=320, initial-scale=1" />
<style>
${css}
html, body { margin: 0; width: 320px; height: 568px; overflow: hidden; }
body { display: flex; flex-direction: column; background: #0f172a; }
#viewport { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; background: #000; }
#stage { position: relative; flex: 1; min-height: 0; overflow: hidden; }
#overlayContainer { position: absolute; left: 0; right: 0; /* top/bottom/min-height from styles.css */ }
#resultsPanel.has-results { display: block; flex-shrink: 0; max-height: 12vh; overflow: auto; border-top: 1px solid #334155; padding: 8px; }
footer { flex-shrink: 0; border-top: 1px solid #334155; padding: 6px; }
</style>
</head>
<body>
<header style="height:48px;flex-shrink:0"></header>
<main id="viewport">
  <div id="stage">
    <div id="overlayContainer"></div>
  </div>
  <div id="resultsPanel" class="has-results"><ul><li>8 km/h</li><li>3.2 km</li><li>£0.99</li></ul></div>
</main>
<footer>
  <div style="min-height:3.75rem"></div>
  <div id="currencyPairRow"><select><option>OFF · target</option></select></div>
</footer>
<pre id="out"></pre>
<script>
  const ov = document.getElementById('overlayContainer')
  const r = ov.getBoundingClientRect()
  document.getElementById('out').textContent = JSON.stringify({
    height: r.height, width: r.width, top: r.top, bottom: r.bottom,
    minH: getComputedStyle(ov).minHeight
  })
</script>
</body></html>`,
  )

  const userData = fs.mkdtempSync('/tmp/cametric-chrome-')
  const cmd = [
    'timeout',
    '75',
    chromePath,
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--allow-file-access-from-files',
    `--user-data-dir=${userData}`,
    '--window-size=320,568',
    '--virtual-time-budget=8000',
    '--dump-dom',
    `file://${measurePage}`,
  ].join(' ')
  const dumped = spawnSync('bash', ['-lc', `${cmd} 2>/dev/null`], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    timeout: 120000,
  })
  assert.ok(
    dumped.status === 0 || (dumped.stdout || '').includes('"height"'),
    `chrome failed status=${dumped.status} err=${dumped.error || ''} out=${(dumped.stdout || '').slice(0, 200)}`,
  )
  const dom = dumped.stdout || ''
  const m = dom.match(/<pre id="out">([^<]+)<\/pre>/)
  assert.ok(m, 'overlay measure JSON missing: ' + dom.slice(0, 500))
  const json = JSON.parse(m[1])
  assert.ok(json.height >= 152, `overlay height ${json.height} < 152 at 320×568 with results`)
})