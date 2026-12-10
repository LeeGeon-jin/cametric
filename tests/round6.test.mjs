import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  detectUnits,
  analyzeText,
  enrichHit,
  parseNumber,
  resolveBubbleLayout,
  inferRegionPreset,
  INDUSTRY_POOLS,
  FX_STALE_MS,
  FX_API_FALLBACKS,
  FX_API_URL,
  FX_REQUIRED_TARGETS,
  fxIsFresh,
  fxRateAvailable,
  fxSourceName,
  utcDateKey,
} from '../js/engine.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

test('r6-A: daily FX cache; frankfurter.dev; er-api primary; no 60s timer', () => {
  assert.equal(FX_STALE_MS, 24 * 60 * 60 * 1000)
  assert.equal(FX_API_URL, 'https://open.er-api.com/v6/latest/USD')
  assert.equal(FX_API_FALLBACKS[0], FX_API_URL)
  assert.ok(FX_API_FALLBACKS.some((u) => /api\.frankfurter\.dev/.test(u)))
  assert.ok(!FX_API_FALLBACKS.some((u) => /frankfurter\.app/.test(u)))
  assert.ok(FX_REQUIRED_TARGETS.includes('TWD'))

  const today = utcDateKey()
  assert.equal(fxIsFresh({ rates: { CNY: 7 }, dateKey: today, fetchedAt: Date.now() - 1 }, Date.now()), true)
  assert.equal(
    fxIsFresh(
      { rates: { CNY: 7 }, dateKey: '2000-01-01', fetchedAt: Date.now() - FX_STALE_MS - 1000 },
      Date.now(),
    ),
    false,
  )
  assert.equal(fxSourceName(FX_API_URL), 'open.er-api.com')
  assert.equal(fxSourceName('https://api.frankfurter.dev/v1/latest?base=USD'), 'frankfurter.dev')

  const withTwd = { rates: { TWD: 32, CNY: 7, JPY: 150, EUR: 0.9 } }
  const noTwd = { rates: { CNY: 7, JPY: 150, EUR: 0.9 } }
  assert.equal(fxRateAvailable('TWD', withTwd), true)
  assert.equal(fxRateAvailable('TWD', noTwd), false)

  const miss = enrichHit(detectUnits('$8.99/lb')[0], {
    targetCurrency: 'TWD',
    sourceCurrency: 'USD',
    fxCache: noTwd,
    strings: { fx_unavailable: '{code} unavailable' },
  })
  assert.match(miss.label, /TWD unavailable/)

  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(!app.includes('startFxTimer'))
  assert.ok(!/refreshFx\(\{\s*force:\s*true\s*\}\)/.test(app.slice(app.indexOf('async function onShutter'))))
  assert.ok(app.includes('updateFxTimeLabel'))

  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.match(readme, /open\.er-api\.com/)
  assert.match(readme, /frankfurter\.dev/)
  assert.match(readme, /24h|daily/i)
  assert.ok(!/api\.frankfurter\.app/.test(readme))
})

test('r6-B: bubble wrap when capped; post-layout no overlap', () => {
  const host = { width: 390, height: 500 }
  const items = Array.from({ length: 8 }, (_, i) => ({
    leftPct: 70,
    topPct: 78,
    widthPx: 120,
    heightPx: 32,
    i,
  }))
  resolveBubbleLayout(items, host)
  const rects = items.map((it) => {
    const left = (it.leftPct / 100) * host.width
    const top = (it.topPct / 100) * host.height
    return { left, top, right: left + it.widthPx, bottom: top + it.heightPx }
  })
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i]
      const b = rects[j]
      const overlap = !(
        a.right + 4 <= b.left ||
        a.left - 4 >= b.right ||
        a.bottom + 4 <= b.top ||
        a.top - 4 >= b.bottom
      )
      assert.equal(overlap, false, `overlap ${i}/${j}`)
    }
  }
  // Cap wrap / offset should move some bubbles off the initial stacked column
  assert.ok(items.some((it) => it.leftPct < 70 - 5 || it.topPct < 78))

  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('animationend'))
  assert.ok(app.includes('resolveBubbleLayout'))
  assert.ok(app.includes('getBoundingClientRect'))
})

test('r6-C: region+scene presets; auto region priority; weather/gas pools', () => {
  assert.equal(inferRegionPreset({ manualSrc: 'UK', text: 'CA$9' }), 'UK')
  assert.equal(inferRegionPreset({ manualSrc: 'AUTO', text: '£2.50/lb' }), 'UK')
  assert.equal(inferRegionPreset({ manualSrc: 'AUTO', text: 'C$4.99' }), 'CA')
  assert.equal(inferRegionPreset({ manualSrc: 'AUTO', text: 'CA$4.99' }), 'CA')
  assert.equal(
    inferRegionPreset({ manualSrc: 'AUTO', text: '', timeZone: 'Europe/London' }),
    'UK',
  )
  assert.equal(
    inferRegionPreset({ manualSrc: 'AUTO', text: '', timeZone: 'America/Toronto' }),
    'CA',
  )
  assert.equal(inferRegionPreset({ manualSrc: 'AUTO', text: '', lang: 'en-GB' }), 'UK')
  assert.equal(inferRegionPreset({ manualSrc: 'AUTO', text: '', lang: 'en-CA' }), 'CA')

  assert.ok(INDUSTRY_POOLS.weather)
  assert.ok(INDUSTRY_POOLS.gas)
  assert.ok(INDUSTRY_POOLS.weather.has('fahrenheit'))
  assert.ok(INDUSTRY_POOLS.gas.has('price_per_volume'))

  const weatherHits = analyzeText('High 72 · Wind 10 mph', { industryMode: 'weather' })
  assert.ok(weatherHits.some((h) => h.unit === 'fahrenheit' || /°C/.test(h.label)))
  assert.ok(weatherHits.some((h) => h.unit === 'mph' || /km\/h/.test(h.label)))

  const bareDeg = detectUnits('Outside 68° today')
  // R7: bare ° is temp_bare; region resolves F (US) vs C (UK/CA) at enrich time
  assert.ok(bareDeg.some((h) => (h.unit === 'temp_bare' || h.unit === 'fahrenheit') && h.value === 68))
  const usBare = enrichHit(bareDeg.find((h) => h.value === 68), { srcConfig: 'US' })
  assert.match(usBare.label, /°C/)

  const gasHits = analyzeText('Pump 3.459 /gal', {
    industryMode: 'gas',
    targetCurrency: 'OFF',
    sourceCurrency: 'USD',
    srcConfig: 'US',
  })
  assert.ok(gasHits.some((h) => h.kind === 'price_per_volume' || /\/L/.test(h.label)))

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('value="AUTO"'))
  assert.ok(html.includes('value="weather"'))
  assert.ok(html.includes('value="gas"'))
})

test('r6-D: ranges, thousands, fractions, C$/AU$, EU decimals', () => {
  assert.equal(parseNumber('2-3'), 2.5)
  assert.equal(parseNumber('1,200'), 1200)
  assert.equal(parseNumber('1/2'), 0.5)
  assert.equal(parseNumber('1.299,00'), 1299)

  const rangeLb = detectUnits('Pack 2-3 lbs')
  assert.equal(rangeLb.length, 1)
  assert.equal(rangeLb[0].value, 2.5)

  const ft = detectUnits('Tower 1,200 ft')
  assert.equal(ft[0].value, 1200)

  const halfGal = detectUnits('Fill 1/2 gal')
  assert.equal(halfGal[0].value, 0.5)

  assert.ok(detectUnits('C$12.50').some((h) => h.sourceHint === 'CAD' || h.unit === 'CAD'))
  assert.ok(detectUnits('AU$8.00').some((h) => h.sourceHint === 'AUD' || h.unit === 'AUD'))

  const eu = detectUnits('$1.299,00')
  assert.equal(eu.length, 1)
  assert.equal(eu[0].value, 1299)
})

test('r6: no jin / traditional CN units', () => {
  const ban = /[\u65a4\u4e24\u5c3a\u5bf8\u4ea9\u5347]/
  for (const rel of ['js/engine.js', 'js/app.js', 'README.md', 'i18n/zh.json']) {
    assert.equal(ban.test(fs.readFileSync(path.join(root, rel), 'utf8')), false, rel)
  }
})
