import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  detectUnits,
  enrichHit,
  analyzeText,
  getConversionResult,
  convertUnit,
  gallonLitres,
  pricePerLitre,
  hitAllowedByIndustry,
  convertUsShoe,
  synthesizeBoxesFromHits,
  GAL_L_US,
  GAL_L_UK,
  getCurrencySymbol,
} from '../js/engine.js'
import {
  migrateLangPrefs,
  writePrefs,
  readPrefs,
  defaultPrefs,
} from '../js/storage.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

// Minimal localStorage for prefs migration tests
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }
}

test('r2-2: never append FX to mph/speed', () => {
  const text = getConversionResult(60, 'mph', 3.5, {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
  })
  assert.equal(text, '96.56 km/h')
  assert.ok(!text.includes('￥'))
  // R13+: "Limit … mph" uses the posted-limit table (60→100), still never FX
  const results = analyzeText('Limit 60 mph near $3.50', {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    sourceCurrency: 'USD',
    includeCurrencyHits: true,
    srcConfig: 'US',
  })
  const speed = results.find(
    (r) =>
      r.unit === 'mph' ||
      r.unit === 'speed_limit' ||
      r.unitResolved === 'mph' ||
      r.unitResolved === 'speed_limit',
  )
  assert.ok(speed)
  assert.match(String(speed.label), /km\/h/)
  assert.ok(!String(speed.label).includes('￥'))
  assert.equal(speed.label, '100 km/h')
})

test('r2-5: i18n /L and EU/CN apparel strings (no 斤)', () => {
  const strings = {
    unit_sheng: 'SHENG',
    apparel_eu_cn: 'EU·CN',
    apparel_cn: '国标',
  }
  const lb = enrichHit(detectUnits('$8.99/lb')[0], {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    strings,
  })
  assert.match(lb.label, /\/kg$/)
  assert.ok(!/斤/.test(lb.label))
  const gal = enrichHit(detectUnits('$3.50/gal')[0], {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    strings,
    srcConfig: 'US',
  })
  assert.match(gal.label, /\/SHENG$/)
  const shoe = enrichHit(detectUnits('US 8')[0], { strings })
  assert.match(shoe.label, /^EU·CN 39/)
  const dress = enrichHit(detectUnits('Size 4')[0], { strings })
  assert.match(dress.label, /国标 165 \/ M/)
})

test('r2-6: local Tailwind CSS precached; no CDN script', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('./css/tailwind.css'))
  assert.ok(!html.includes('cdn.tailwindcss.com'))
  assert.ok(fs.existsSync(path.join(root, 'css/tailwind.css')))
  const css = fs.readFileSync(path.join(root, 'css/tailwind.css'), 'utf8')
  assert.ok(css.includes('.flex') || css.includes('display:flex'))
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8')
  assert.ok(sw.includes('./css/tailwind.css'))
  assert.ok(!sw.includes('cdn.tailwindcss.com'))
})

test('r2-7: bare US 8 → shoe EU/CN 39 not clothing', () => {
  const hits = detectUnits('US 8')
  assert.equal(hits[0].unit, 'us_shoe')
  assert.equal(convertUsShoe(8).eu, 39)
  const enriched = enrichHit(hits[0], {})
  assert.match(enriched.label, /EU\/CN 39/)
  assert.ok(!enriched.label.includes('/ M'))
  // Size 4 remains dress → M
  const size = enrichHit(detectUnits('Size 4')[0], {})
  assert.match(size.label, /\/ M/)
})

test('r2-8: migrate old auto-lang prefs so rematch as auto', () => {
  localStorage.clear()
  // Equal to navigator auto → clear for rematch
  writePrefs({ lang: 'fr', langManual: false, langMigratedV2: false })
  const next = migrateLangPrefs(null, ['fr-FR'])
  assert.equal(next.lang, null)
  assert.equal(next.langManual, false)
  assert.equal(next.langMigratedV2, true)
  // Manual choice preserved
  writePrefs({ lang: 'ja', langManual: true, langMigratedV2: false })
  const kept = migrateLangPrefs(null, ['en-US'])
  assert.equal(kept.lang, 'ja')
  assert.equal(kept.langManual, true)
})

test('r2-9: double-tap only on camera view helpers', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('isCameraSnapTarget'))
  assert.ok(app.includes('#resumeBtn'))
  assert.ok(app.includes('#resultsList'))
})

test('r2-10: i18n Network title + Frozen capture alt', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('data-i18n-title="net_label"'))
  assert.ok(html.includes('data-i18n-alt="frozen_alt"'))
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  assert.equal(en.net_label, 'Network')
  assert.equal(en.frozen_alt, 'Frozen capture')
})

test('r2-11: support 5\'11" height merge', () => {
  const hits = detectUnits(`Height 5'11"`)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].unit, 'height_in')
  assert.equal(hits[0].value, 71)
  const bare = detectUnits(`5'11`)
  assert.equal(bare[0].value, 71)
})

test('r2-12: "$3.99 5 lb" → weight alone; only price/unit is unit price', () => {
  const results = analyzeText('$3.99 5 lb', {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    sourceCurrency: 'USD',
    includeCurrencyHits: true,
  })
  const weight = results.find((r) => r.unit === 'lb' || r.unitResolved === 'lb')
  assert.ok(weight)
  assert.ok(weight.label.includes('kg'))
  assert.ok(!/斤/.test(String(weight.label)))
  const per = analyzeText('$3.99/lb', {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    sourceCurrency: 'USD',
  })
  assert.ok(per.some((r) => String(r.label).includes('/kg')))
})

test('r2-13: UK source → imperial gallon 4.546 L', () => {
  assert.equal(gallonLitres('UK'), GAL_L_UK)
  assert.equal(gallonLitres('US'), GAL_L_US)
  const uk = convertUnit(1, 'gal', { gallonLitres: GAL_L_UK })
  assert.ok(Math.abs(uk.value - GAL_L_UK) < 1e-9)
  const us = convertUnit(1, 'gal', { gallonLitres: GAL_L_US })
  assert.ok(Math.abs(us.value - GAL_L_US) < 1e-9)
  const pplUk = pricePerLitre(4.54609, 1, GAL_L_UK)
  assert.ok(Math.abs(pplUk - 1) < 1e-6)
  const enriched = enrichHit(detectUnits('$1/gal')[0], {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    srcConfig: 'UK',
  })
  const expected = pricePerLitre(1, 7.2, GAL_L_UK)
  assert.ok(enriched.label.includes(expected.toFixed(2)))
})

test('r2-14: industry mode locks full unit pool', () => {
  assert.equal(hitAllowedByIndustry({ kind: 'unit', unit: 'mph' }, 'apparel'), false)
  assert.equal(hitAllowedByIndustry({ kind: 'apparel', unit: 'us_shoe' }, 'apparel'), true)
  assert.equal(hitAllowedByIndustry({ kind: 'unit', unit: 'mph' }, 'auto_repair'), true)
  assert.equal(hitAllowedByIndustry({ kind: 'unit', unit: 'cup' }, 'baking'), true)
  const apparelOnly = analyzeText('US 8 and 60 mph and 2 lb', {
    industryMode: 'apparel',
    targetCurrency: 'OFF',
  })
  assert.ok(apparelOnly.every((h) => h.kind === 'apparel'))
  assert.ok(!apparelOnly.some((h) => h.unit === 'mph'))
})

test('r2-3/4: top bar responsive + manual panel not over status', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('flex-wrap') || html.includes('flex-nowrap'))
  assert.ok(html.includes('id="manualPanel"'))
  assert.ok(!html.includes('fixed bottom-36'))
  assert.ok(!html.includes('top-[6.75rem]'))
})

test('r2-1: overlay labels beside bbox (app + camera)', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('word.x1') || app.includes('x1 ??'))
  assert.ok(app.includes('placeDomBubbles'))
  const cam = fs.readFileSync(path.join(root, 'js/camera.js'), 'utf8')
  assert.ok(cam.includes('x + bw'))
})

test('manual/demo harness synthesizes bboxes beside hits (not left stack)', () => {
  // Helper still available for demos; Manual Analyze UI no longer uses it (see r3-2)
  const results = analyzeText('$8.99/lb · 60 mph · US 8', {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    sourceCurrency: 'USD',
  })
  assert.ok(results.length >= 2)
  const boxes = synthesizeBoxesFromHits(results)
  assert.equal(boxes.length, results.length)
  assert.ok(boxes.every((b) => b.synthetic && b.x1 > b.x0))
  assert.ok(boxes[0].x1 >= 0.45)
  assert.ok(boxes[1].y0 > boxes[0].y0)
})
