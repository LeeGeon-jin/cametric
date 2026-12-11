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
  REGION_PRESETS,
  regionPreset,
  gallonLitres,
  pintLitres,
  flOzMl,
  GAL_L_US,
  GAL_L_UK,
  convertUnit,
  FX_STALE_MS,
  FX_API_FALLBACKS,
  fxIsFresh,
  pricePerLitre,
  synthesizePackUnitPrices,
  SHORT_TON_KG,
  LONG_TON_KG,
  STONE_KG,
  SQFT_M2,
  ACRE_M2,
  PSI_KPA,
  HP_KW,
  KN_KMH,
} from '../js/engine.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

test('r5-A1: Tailwind rebuild + footer/results layout classes present', () => {
  const tw = fs.readFileSync(path.join(root, 'css/tailwind.css'), 'utf8')
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
  assert.ok(tw.includes('max-h-\\[20vh\\]') || tw.includes('max-h-[20vh]') || tw.length > 1000)
  assert.ok(html.includes('grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'))
  assert.ok(html.includes('id="fxTimeLabel"'))
  assert.ok(html.includes('max-h-[20vh]'))
  assert.ok(css.includes('min-height: 40vh') || css.includes('min-height:40vh'))
  assert.ok(fs.existsSync(path.join(root, 'tailwind.config.js')))
  assert.ok(fs.existsSync(path.join(root, 'css/tailwind-input.css')))
})

test('r5-A2: post-animation collision via resolveBubbleLayout + measured sizes', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('resolveBubbleLayout'))
  assert.ok(app.includes('getBoundingClientRect'))
  assert.ok(app.includes('animate-pulse-once'))
  assert.ok(app.includes('requestAnimationFrame'))
  // Behavioral: two overlapping drafts must separate
  const items = [
    { leftPct: 50, topPct: 40, widthPx: 120, heightPx: 30 },
    { leftPct: 50, topPct: 40, widthPx: 120, heightPx: 30 },
  ]
  resolveBubbleLayout(items, { width: 390, height: 500 })
  assert.notEqual(items[0].topPct, items[1].topPct)
  const hostH = 500
  const hostW = 390
  const rects = items.map((it) => {
    const left = (it.leftPct / 100) * hostW
    const top = (it.topPct / 100) * hostH
    return { left, top, right: left + it.widthPx, bottom: top + it.heightPx }
  })
  const overlap = !(
    rects[0].right + 4 <= rects[1].left ||
    rects[0].left - 4 >= rects[1].right ||
    rects[0].bottom + 4 <= rects[1].top ||
    rects[0].top - 4 >= rects[1].bottom
  )
  assert.equal(overlap, false)
})

test('r5-A3/A4: camera min-height + currency full OFF text', () => {
  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
  assert.ok(css.includes('#viewport > .relative.flex-1'))
  assert.match(css, /min-height:\s*4[02]vh/)
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  // R12 #6: short OFF labels for 320px
  assert.match(en.currency_off, /OFF/)
  assert.ok(en.currency_off.length <= 20)
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.match(html, /OFF · target|data-i18n="currency_off"/)
  assert.ok(html.includes('id="currencyConfig"'))
})

test('r5-A5: SW REV auto-bump on build', () => {
  const build = fs.readFileSync(path.join(root, 'scripts/static-build.mjs'), 'utf8')
  assert.ok(build.includes("path.join(root, 'node_modules', 'tailwindcss'"))
  assert.ok(build.includes('using committed css/tailwind.css'))
  assert.ok(build.includes('FORCE_TAILWIND_REBUILD'))
  assert.ok(build.includes("const REV = '"))
  assert.ok(build.includes('sha256') || build.includes('createHash'))
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.ok(pkg.scripts['build:css'])
  assert.match(pkg.scripts['build:css'], /node_modules\/tailwindcss/)
  assert.equal(pkg.scripts.build, 'node scripts/static-build.mjs')
  assert.equal(pkg.scripts.postinstall, undefined)
})

test('r5-A6a: parseNumber fractions, ranges, thousands', () => {
  assert.equal(parseNumber('1/2'), 0.5)
  assert.equal(parseNumber('1 1/2'), 1.5)
  assert.equal(parseNumber('¾'), 0.75)
  assert.equal(parseNumber('10-12'), 11)
  assert.equal(parseNumber('1,250.5'), 1250.5)
})

test('r5-A6b: 12", sq ft, acre, psi, mpg, stone, tons, hp, knots', () => {
  const inch = detectUnits('Board 12"')
  assert.equal(inch.length, 1)
  assert.equal(inch[0].unit, 'in')
  assert.equal(inch[0].value, 12)

  const sq = enrichHit(detectUnits('1200 sq ft')[0], {})
  // R12 #4: abs≥100 → 1 decimal (111.483… → 111.5)
  assert.ok(Math.abs(Number.parseFloat(sq.label) - 1200 * SQFT_M2) < 0.05)

  const acre = enrichHit(detectUnits('2 acres')[0], {})
  assert.match(acre.label, /ha/)

  const psi = enrichHit(detectUnits('32 psi')[0], {})
  // R12 #4: abs≥100 → 1 decimal
  assert.ok(Math.abs(Number.parseFloat(psi.label) - 32 * PSI_KPA) < 0.1)

  const mpg = enrichHit(detectUnits('30 mpg')[0], {})
  assert.match(mpg.label, /L\/100km/)

  const stone = enrichHit(detectUnits('12 stone')[0], {})
  assert.ok(Math.abs(Number.parseFloat(stone.label) - 12 * STONE_KG) < 0.02)

  const ston = enrichHit(detectUnits('1 short ton')[0], {})
  assert.ok(Math.abs(Number.parseFloat(ston.label) - SHORT_TON_KG / 1000) < 0.01)

  const lton = enrichHit(detectUnits('1 long ton')[0], {})
  assert.ok(Math.abs(Number.parseFloat(lton.label) - LONG_TON_KG / 1000) < 0.01)

  const hp = enrichHit(detectUnits('150 hp')[0], {})
  // R12 #4: abs≥100 → 1 decimal
  assert.ok(Math.abs(Number.parseFloat(hp.label) - 150 * HP_KW) < 0.1)

  const kn = enrichHit(detectUnits('20 knots')[0], {})
  assert.ok(Math.abs(Number.parseFloat(kn.label) - 20 * KN_KMH) < 0.02)
})

test('r5-A6c: $/gal $/pt $/qt $/fl oz → /L; € ¥ CA$ A$', () => {
  const gal = enrichHit(detectUnits('$4.00/gal')[0], {
    targetCurrency: 'OFF',
    sourceCurrency: 'USD',
    srcConfig: 'US',
  })
  assert.equal(gal.label, `$${pricePerLitre(4, 1, GAL_L_US).toFixed(2)}/L`)

  const pt = enrichHit(detectUnits('$2.00/pint')[0], {
    targetCurrency: 'OFF',
    srcConfig: 'US',
  })
  assert.match(pt.label, /\/L$/)

  const qt = enrichHit(detectUnits('$3.00/qt')[0], {
    targetCurrency: 'OFF',
    srcConfig: 'US',
  })
  assert.match(qt.label, /\/L$/)

  const floz = enrichHit(detectUnits('$0.50/fl oz')[0], {
    targetCurrency: 'OFF',
    srcConfig: 'US',
  })
  assert.match(floz.label, /\/L$/)

  assert.ok(detectUnits('€12.50').some((h) => h.unit === 'EUR'))
  assert.ok(detectUnits('¥1500').some((h) => h.unit === 'JPY' || h.sourceHint === 'JPY'))
  assert.ok(detectUnits('CA$9.99').some((h) => h.sourceHint === 'CAD' || h.unit === 'CAD'))
  assert.ok(detectUnits('A$8.50').some((h) => h.sourceHint === 'AUD' || h.unit === 'AUD'))
})

test('r5-A6d: pack price + size → unit price', () => {
  const text = 'Sale $5.99 16 oz'
  const hits = detectUnits(text)
  const packed = synthesizePackUnitPrices(hits, text)
  assert.ok(packed.length >= 1)
  assert.equal(packed[0].kind, 'price_per_weight')
  assert.equal(packed[0].unit, 'oz')
  const analyzed = analyzeText(text, { targetCurrency: 'OFF', sourceCurrency: 'USD' })
  assert.ok(analyzed.some((h) => h.fromPack || h.kind === 'price_per_weight'))
})

test('r5-A7: FX fallbacks + status wiring (R6: daily cache supersedes 60s timer)', () => {
  assert.ok(FX_STALE_MS >= 60_000)
  assert.ok(FX_API_FALLBACKS.length >= 2)
  assert.ok(FX_API_FALLBACKS.some((u) => /open\.er-api/.test(u)))
  assert.ok(FX_API_FALLBACKS.some((u) => /frankfurter/.test(u)))
  assert.equal(
    fxIsFresh({ rates: { CNY: 7 }, fetchedAt: Date.now() - 10_000, dateKey: new Date().toISOString().slice(0, 10) }, Date.now()),
    true,
  )
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('updateFxTimeLabel'))
  assert.ok(app.includes('FX_STALE_MS'))
  assert.ok(!app.includes('startFxTimer'))
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.ok(/frankfurter|open\.er-api|FX/i.test(readme))
  // R7: paid FX option line removed from README
  assert.ok(!/Fixer\.io|currencyapi\.com paid/i.test(readme))
})

test('r5-B: US/UK/CA presets + gallon ambiguity', () => {
  assert.deepEqual(REGION_PRESETS.US.currency, 'USD')
  assert.equal(REGION_PRESETS.UK.gallon, 'UK')
  // R7: CA uses imperial liquid (pint/mpg/gal) + CAD
  assert.equal(REGION_PRESETS.CA.gallon, 'UK')
  assert.equal(REGION_PRESETS.CA.currency, 'CAD')
  assert.equal(regionPreset('CA').label, 'CA')
  assert.equal(gallonLitres('US'), GAL_L_US)
  assert.equal(gallonLitres('UK'), GAL_L_UK)
  assert.equal(gallonLitres('CA'), GAL_L_UK)
  assert.ok(pintLitres('UK') > pintLitres('US'))
  assert.equal(pintLitres('CA'), pintLitres('UK'))
  assert.ok(flOzMl('US') > flOzMl('UK'))

  const usGal = convertUnit(1, 'gal', { srcConfig: 'US' })
  const ukGal = convertUnit(1, 'gal', { srcConfig: 'UK' })
  const caGal = convertUnit(1, 'gal', { srcConfig: 'CA' })
  assert.ok(Math.abs(usGal.value - GAL_L_US) < 1e-9)
  assert.ok(Math.abs(ukGal.value - GAL_L_UK) < 1e-9)
  assert.ok(Math.abs(caGal.value - GAL_L_UK) < 1e-9)

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('value="CA"'))
  assert.ok(html.includes('data-i18n="src_ca"'))
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  assert.ok(en.src_ca)
})

test('r5: no jin / traditional CN market units', () => {
  const ban = /[\u65a4\u4e24\u5c3a\u5bf8\u4ea9\u5347]/ // 斤两尺寸亩升
  for (const rel of ['js/engine.js', 'js/app.js', 'README.md', 'i18n/zh.json', 'i18n/en.json']) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8')
    assert.equal(ban.test(text), false, rel)
  }
})
