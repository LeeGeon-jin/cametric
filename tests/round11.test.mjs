import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  resolveFxSourceOptions,
  formatNumber,
  paintGallonLitres,
  GAL_L_US,
  GAS_MARK_C,
} from '../js/engine.js'
import { currencyHitAllowed } from '../js/currency-guards.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Mirror js/app.js engineOptions FX gating (real app → engine path).
 */
function appEngineOptions({
  text = '',
  lang = 'en',
  manualSrc = 'AUTO',
  srcConfig = 'US',
  sourceCurrencyConfig = 'OFF',
  currencyConfig = 'OFF',
  languages = null,
  timeZone = '',
  fxCache = null,
} = {}) {
  const fxSrc = resolveFxSourceOptions({
    srcConfig,
    manualSrc,
    lang,
    languages: languages || [lang],
    timeZone,
    manualSourceCurrency: sourceCurrencyConfig,
    sourceCurrencyConfig,
  })
  const fxEnabled = currencyConfig !== 'OFF' && fxSrc.source !== 'OFF'
  return {
    targetCurrency: fxEnabled ? currencyConfig : 'OFF',
    sourceCurrency: fxSrc.source === 'OFF' ? 'USD' : fxSrc.source,
    manualSourceCurrency: sourceCurrencyConfig,
    sourceCurrencyConfig,
    lockSourceCurrency: Boolean(fxSrc.lock && fxSrc.source !== 'OFF'),
    autoCurrencyRegion: fxSrc.auto,
    srcConfig,
    includeCurrencyHits: fxEnabled,
    lang,
    numberLocale: lang,
    timeZone,
    fxCache,
    exchangeRate:
      fxEnabled && fxCache
        ? (fxCache.rates?.[currencyConfig] || 1) /
          (fxCache.rates?.[fxSrc.source] || 1)
        : null,
  }
}

test('r11-1: short symbols never money; L is litre; reverse corpus', () => {
  const corpus = [
    'Vitamin D 1000',
    'P 50',
    'D 100',
    'K 20',
    '50 L',
    'Q3 2024',
    'R 99',
    'Le 500',
    'MT 500',
    '500 MT',
    'Sr 10',
    'FG 100',
    'KM 50',
    'Br 200',
    'page 12',
    'Grade 3',
  ]
  for (const raw of corpus) {
    const hits = analyzeText(raw, {
      includeCurrencyHits: true,
      targetCurrency: 'OFF',
      autoCurrencyRegion: true,
      manualSrc: 'US',
      srcConfig: 'US',
    })
    assert.ok(
      !hits.some((h) => h.kind === 'currency' || h.kind?.startsWith('price_per')),
      `no money for ${raw}: ${JSON.stringify(hits.map((h) => h.label))}`,
    )
  }
  const litre = analyzeText('2 L milk', { srcConfig: 'US' })
  assert.ok(litre.some((h) => h.unit === 'litre' && h.value === 2 && h.label === '2 L'))
})

test('r11-1b: US/CA/UK auto $ / app OFF hides bubbles; manual source locks', () => {
  const fx = { rates: { USD: 1, BRL: 5, CNY: 7.2, EUR: 0.92 }, base: 'USD' }

  const us = appEngineOptions({
    manualSrc: 'US',
    srcConfig: 'US',
    currencyConfig: 'CNY',
    sourceCurrencyConfig: 'OFF',
    fxCache: fx,
  })
  assert.equal(us.autoCurrencyRegion, true)
  assert.equal(us.includeCurrencyHits, true)
  const usHit = analyzeText('$ 12', us)
  assert.ok(usHit.some((h) => h.kind === 'currency' && h.value === 12))

  const off = appEngineOptions({
    manualSrc: 'AUTO',
    srcConfig: 'US',
    lang: 'es',
    currencyConfig: 'CNY',
    sourceCurrencyConfig: 'OFF',
    timeZone: 'America/Mexico_City',
  })
  assert.equal(off.autoCurrencyRegion, false)
  assert.equal(off.includeCurrencyHits, false)
  assert.ok(!analyzeText('$ 12', off).some((h) => h.kind === 'currency'))

  const locked = appEngineOptions({
    manualSrc: 'AUTO',
    srcConfig: 'US',
    lang: 'pt',
    currencyConfig: 'CNY',
    sourceCurrencyConfig: 'BRL',
    fxCache: fx,
  })
  assert.equal(locked.lockSourceCurrency, true)
  assert.equal(locked.sourceCurrency, 'BRL')
  const br = analyzeText('R$ 19,90', locked)
  assert.ok(br.some((h) => h.kind === 'currency' && h.unit === 'BRL' && Math.abs(h.value - 19.9) < 0.01))

  assert.equal(
    currencyHitAllowed(
      { kind: 'currency', raw: 'P 50', unit: 'BWP', start: 0, end: 4 },
      locked,
      'P 50',
    ),
    false,
  )
})

test('r11-2: CA oven/weather thresholds; Oven 220C; UK bare oven °C', () => {
  const roast = analyzeText('Roast 25 min at 400°', { srcConfig: 'CA' })
  assert.ok(roast.some((h) => /204\.44/.test(h.label)))
  const bake = analyzeText('Bake 25 min at 400°', { srcConfig: 'CA' })
  assert.ok(bake.some((h) => /204\.44/.test(h.label)))
  assert.ok(/22\.22|22,22/.test(analyzeText('High 72°', { srcConfig: 'CA' })[0]?.label || ''))
  assert.equal(analyzeText('High 5°', { srcConfig: 'CA' })[0]?.label, '5 °C')
  assert.equal(analyzeText('Oven 220C', { srcConfig: 'CA' })[0]?.label, '220 °C')
  assert.equal(analyzeText('Oven 220C', { srcConfig: 'UK' })[0]?.label, '220 °C')
  // UK bare oven stays °C (no F convert)
  assert.equal(analyzeText('Bake at 180°', { srcConfig: 'UK' })[0]?.label, '180 °C')
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(/High 72|≥50|>=\s*50/.test(readme))
  assert.ok(/UK.*°C|UK→°C/i.test(readme))
})

test('r11-3: CA paint gal uses US 3.785 L', () => {
  assert.equal(paintGallonLitres('CA'), GAL_L_US)
  const paint = analyzeText('Paint 1 gal', { srcConfig: 'CA' })
  assert.ok(paint.some((h) => /3\.79|3,79/.test(h.label)))
  const beer = analyzeText('Beer 1 gal', { srcConfig: 'CA' })
  assert.ok(beer.some((h) => /4\.55|4,55/.test(h.label)))
})

test('r11-4: ranges are lower–upper spans (no leading minus)', () => {
  const cases = [
    ['1-2 cups', { srcConfig: 'US' }, /236.*–.*473|236.*-.*473/],
    ['65-70°F', {}, /18\.33.*–.*21\.11|18,33/],
    ['350-400°F', {}, /176\.67.*–.*204\.44/],
    ['1.5-2 miles', {}, /2\.41.*–.*3\.22/],
    ['Bake at 350-375°', { srcConfig: 'US' }, /176\.67.*–.*190\.56/],
    ['$2-$3/lb', { includeCurrencyHits: true, targetCurrency: 'OFF', autoCurrencyRegion: true, manualSrc: 'US', srcConfig: 'US' }, /4\.41.*–.*6\.61/],
  ]
  for (const [raw, opt, re] of cases) {
    const hits = analyzeText(raw, opt)
    assert.ok(
      hits.some((h) => re.test(h.label) && !/^-/.test(h.label)),
      `${raw} → ${JSON.stringify(hits.map((h) => h.label))}`,
    )
  }
})

test('r11-5: Ft/kg, fr format, gas mark 3=160', () => {
  const ft = analyzeText('990 Ft/kg', {
    includeCurrencyHits: true,
    targetCurrency: 'OFF',
    lockSourceCurrency: true,
    sourceCurrency: 'HUF',
    sourceCurrencyConfig: 'HUF',
  })
  assert.ok(ft.some((h) => h.kind === 'price_per_metric' && /\/kg/.test(h.label) && h.value === 990))
  const fr = analyzeText('2 500 lb', { numberLocale: 'fr' })
  assert.ok(fr.some((h) => h.label === '1 134 kg'), JSON.stringify(fr.map((h) => h.label)))
  assert.equal(formatNumber(1133.98, null, 'fr'), '1 134')
  assert.equal(GAS_MARK_C[3], 160)
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(/mark 3 = 160|3 = 160/i.test(readme))
  assert.ok(!/linkedin/i.test(readme))
  assert.ok(!/斤|升(?!\/)/.test(fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8')))
})
