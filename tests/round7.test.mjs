import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  TARGET_FX_CURRENCIES,
  LANG_REGION_CURRENCIES,
  analyzeText,
  detectUnits,
  inferRegionPreset,
  parseQuantity,
  parseNumber,
  formatNumber,
  fxIsFresh,
  REGION_PRESETS,
  resolveBubbleLayout,
  currencyOptionLabel,
} from '../js/engine.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const fxOpt = { includeCurrencyHits: true, targetCurrency: 'OFF' }

test('r7-1: ~109 selectable currencies incl NOK/KPW; bg prefers EUR', () => {
  assert.ok(TARGET_FX_CURRENCIES.length >= 100)
  assert.ok(TARGET_FX_CURRENCIES.includes('NOK'))
  assert.ok(TARGET_FX_CURRENCIES.includes('KPW'))
  assert.ok(TARGET_FX_CURRENCIES.includes('XOF'))
  assert.ok(TARGET_FX_CURRENCIES.includes('AOA'))
  assert.ok(TARGET_FX_CURRENCIES.includes('MDL'))
  assert.ok(TARGET_FX_CURRENCIES.includes('KGS'))
  assert.equal(LANG_REGION_CURRENCIES.bg.currencies[0], 'EUR')
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('TARGET_FX_CURRENCIES'))
  assert.ok(app.includes('currencyOptionLabel'))
})

test('r7-2: price suffixes, EU commas, thousands dots, regional $', () => {
  assert.equal(parseQuantity('19,99').value, 19.99)
  assert.equal(parseQuantity('50.000').value, 50000)
  assert.equal(parseQuantity('5.990').value, 5990)

  const samples = {
    '19,99 zł': { unit: 'PLN', value: 19.99 },
    'R$ 19,90': { unit: 'BRL', value: 19.9 },
    '₫50.000': { unit: 'VND', value: 50000 },
    '249 Kč': { unit: 'CZK', value: 249 },
    '990 ₽': { unit: 'RUB', value: 990 },
    '9,99 лв': { unit: 'BGN', value: 9.99 },
    '5£': { unit: 'GBP', value: 5 },
    '1000円': { unit: 'JPY', value: 1000 },
    '1990 Ft': { unit: 'HUF', value: 1990 },
  }
  for (const [raw, expect] of Object.entries(samples)) {
    const hits = analyzeText(raw, fxOpt)
    assert.ok(
      hits.some((h) => h.unit === expect.unit && Math.abs(h.value - expect.value) < 0.011),
      raw,
    )
  }
  const mx = analyzeText('$120 MXN', fxOpt)
  assert.ok(mx.some((h) => h.unit === 'MXN' && h.value === 120))
})

test('r7-3: README rewritten with full lang table; no paid FX line; no HK$ corruption', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(readme.includes('Language → countries → currencies'))
  assert.ok(readme.includes('| `en` |'))
  assert.ok(readme.includes('PKR'))
  assert.ok(readme.includes('XOF'))
  assert.ok(readme.includes('KPW'))
  assert.ok(!/# CAMetric[\s\S]*# CAMetric/.test(readme))
  assert.ok(!/paid|Open Exchange Rates|currencyapi|Fixer\.io/i.test(readme))
})

test('r7-4: AUTO scene presets — mpg/tons/pint/stone/oz/temp/cup/en-GB', () => {
  assert.equal(REGION_PRESETS.CA.gallon, 'UK')
  assert.equal(REGION_PRESETS.CA.pint, 'UK')
  assert.equal(REGION_PRESETS.CA.mpg, 'UK')

  const ukMpg = analyzeText('30 mpg', { srcConfig: 'UK' })
  assert.ok(ukMpg.some((h) => /9\.4/.test(h.label)))

  const usMpg = analyzeText('30 mpg', { srcConfig: 'US' })
  assert.ok(usMpg.some((h) => /7\.8/.test(h.label)))

  const ukTon = analyzeText('7.5 tons', { srcConfig: 'UK' })
  assert.ok(ukTon.some((h) => /7\.62/.test(h.label)))

  const caPint = analyzeText('1 pint', { srcConfig: 'CA' })
  assert.ok(caPint.some((h) => /568/.test(h.label)))

  const stone = analyzeText('12 st 4 lb', { srcConfig: 'UK' })
  assert.equal(stone.length, 1)
  assert.match(stone[0].raw, /12 st 4 lb/i)
  assert.ok(/7[78]\./.test(stone[0].label))

  const beer = analyzeText('Beer 16 oz', { industryMode: 'auto' })
  assert.ok(beer.some((h) => h.unitResolved === 'fl_oz' && /473/.test(h.label)))

  const lager = analyzeText('Pint of lager', { srcConfig: 'UK' })
  assert.ok(lager.some((h) => /568/.test(h.label)))

  const ukTemp = analyzeText('Today 20°', { srcConfig: 'UK' })
  assert.ok(ukTemp.some((h) => h.label.replace(/\s/g, '') === '20°C' || /^20(\.0+)? °C$/.test(h.label)))

  const usTemp = analyzeText('Today 20°', { srcConfig: 'US' })
  assert.ok(usTemp.some((h) => /-6\.67/.test(h.label)))

  const cupUs = analyzeText('1 cup', { srcConfig: 'US' })
  assert.ok(cupUs.some((h) => /236/.test(h.label)))
  const cupUk = analyzeText('1 cup', { srcConfig: 'UK' })
  assert.ok(cupUk.some((h) => /250/.test(h.label)))

  assert.equal(
    inferRegionPreset({
      manualSrc: 'AUTO',
      lang: 'en-GB',
      languages: ['en-GB', 'en'],
      timeZone: 'America/New_York',
    }),
    'UK',
  )
})

test('r7-5: ranges as spans; thousands on miles', () => {
  const range = analyzeText('2-3 lbs', { srcConfig: 'US' })
  assert.ok(range.some((h) => h.isRange && /0\.91–1\.36 kg/.test(h.label)))
  const oz = detectUnits('10-12 oz')
  assert.ok(oz.some((h) => h.isRange && h.valueMin === 10 && h.valueMax === 12))
  const miles = analyzeText('12,500 miles', { srcConfig: 'US' })
  assert.ok(
    miles.some((h) => /20,11[67]/.test(h.label) || /2011[67]/.test(h.label.replace(/[,.]/g, ''))),
    JSON.stringify(miles.map((h) => h.label)),
  )
  assert.equal(formatNumber(50000), '50,000')
  assert.equal(parseNumber('2-3'), 2.5)
})

test('r7-6: bubble layout reserves status band; install/fx layout markers', () => {
  const items = Array.from({ length: 6 }, (_, i) => ({
    leftPct: 40,
    topPct: 70 + i,
    widthPx: 90,
    heightPx: 28,
  }))
  resolveBubbleLayout(items, { width: 320, height: 400 })
  assert.ok(items.every((it) => it.topPct <= 88), JSON.stringify(items.map((i) => i.topPct)))

  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
  assert.ok(css.includes('#installHint'))
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('whitespace-normal'))
  assert.ok(html.includes('Imperial liquid'))
})

test('r7-8: i18n leftover keys translated; DisplayNames labels', () => {
  const eng = {
    src_auto: '🌐 Auto region',
    industry_weather: 'Weather',
    industry_gas: 'Gas / fuel',
    fx_unavailable: '{code} unavailable',
  }
  for (const file of fs.readdirSync(path.join(root, 'i18n'))) {
    if (!file.endsWith('.json') || file === 'en.json') continue
    const data = JSON.parse(fs.readFileSync(path.join(root, 'i18n', file), 'utf8'))
    for (const [k, v] of Object.entries(eng)) {
      assert.notEqual(data[k], v, `${file} ${k}`)
    }
  }
  const label = currencyOptionLabel('JPY', 'ja')
  assert.match(label, /^JPY ·/)
  assert.ok(label.includes('¥'))
})

test('r7-9: FX freshness by data date', () => {
  const today = new Date().toISOString().slice(0, 10)
  assert.equal(fxIsFresh({ rates: { USD: 1 }, dataDate: today, fetchedAt: 0 }), true)
  // R9: fetched today counts as fresh even if dataDate is old; stale only when both are old
  assert.equal(
    fxIsFresh({
      rates: { USD: 1 },
      dataDate: '2020-01-01',
      fetchedAt: Date.parse('2020-01-01T00:00:00Z'),
    }),
    false,
  )
})

test('r7: no jin / traditional CN units', () => {
  const ban = /[\u65a4\u4e24\u5c3a\u5bf8\u4ea9\u5347]/
  for (const rel of ['js/engine.js', 'js/app.js', 'README.md', 'i18n/zh.json']) {
    assert.equal(ban.test(fs.readFileSync(path.join(root, rel), 'utf8')), false, rel)
  }
})
