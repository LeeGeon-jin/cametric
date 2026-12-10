import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  detectUnits,
  analyzeText,
  enrichHit,
  fxBaseFromHit,
  litreLabel,
} from '../js/engine.js'
import {
  migrateLangPrefs,
  writePrefs,
  readPrefs,
} from '../js/storage.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }
}

test('r3-1: DOM chips are the single label set; canvas labels off by default', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  const cam = fs.readFileSync(path.join(root, 'js/camera.js'), 'utf8')
  assert.ok(app.includes('placeDomBubbles'))
  assert.ok(app.includes('Collision avoidance') || app.includes('clash'))
  assert.ok(app.includes('drawLabels: false'))
  assert.ok(!app.includes('synthesizeBoxesFromHits'))
  assert.match(cam, /drawLabels\s*=\s*opts\.drawLabels\s*===\s*true/)
})

test('r3-2: Manual Analyze is list-only (no fake overlay boxes)', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  const manualBlock = app.slice(app.indexOf('manualAnalyze'))
  assert.ok(manualBlock.includes('renderResultsList(results)'))
  assert.ok(manualBlock.includes('clearOverlayDom()'))
  assert.ok(!manualBlock.includes('synthesizeBoxesFromHits'))
  assert.ok(!manualBlock.includes('drawBBoxes'))
  assert.ok(!manualBlock.includes('placeDomBubbles'))
})

test('r3-3/5: 320px header nowrap; Manual beside industry (no overlap)', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
  assert.ok(html.includes('flex-nowrap'))
  assert.ok(html.includes('id="langSelect"'))
  assert.ok(html.includes('id="manualPanel"'))
  // Manual lives in the industry row, not fixed over the industry control
  assert.ok(!html.includes('top-[6.75rem]'))
  const industryIdx = html.indexOf('id="industryMode"')
  const manualIdx = html.indexOf('id="manualPanel"')
  assert.ok(industryIdx > 0 && manualIdx > industryIdx)
  assert.ok(css.includes('flex-wrap: nowrap'))
})

test('r3-4: srcConfig keeps Imperial wording (not truncated US / USD)', () => {
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  assert.match(en.src_us, /Imperial/)
  assert.match(en.src_uk, /Imperial/)
  assert.ok(!/^🇺🇸 US \/ USD$/.test(en.src_us))
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.match(html, /US \(Imperial \/ USD\)/)
})

test('r3-6: litre uses local unit_sheng; 斤 untouched', () => {
  assert.equal(litreLabel({ unit_sheng: 'L' }), 'L')
  assert.equal(litreLabel({ unit_sheng: 'л' }), 'л')
  assert.equal(litreLabel({ unit_sheng: '升' }), '升')
  assert.equal(litreLabel({}), 'L')
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  const zh = JSON.parse(fs.readFileSync(path.join(root, 'i18n/zh.json'), 'utf8'))
  assert.equal(en.unit_sheng, 'L')
  assert.equal(zh.unit_sheng, '升')
  assert.equal(en.unit_jin, '斤')
  assert.equal(zh.unit_jin, '斤')
  const gal = enrichHit(detectUnits('$3.50/gal')[0], {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    strings: { unit_sheng: 'L', unit_jin: '斤' },
  })
  assert.match(gal.label, /\/L$/)
  assert.ok(!gal.label.endsWith('/升'))
  // per-jin path still uses 斤
  const lb = enrichHit(detectUnits('$8.99/lb')[0], {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    strings: { unit_jin: '斤', unit_sheng: 'L' },
  })
  assert.match(lb.label, /\/斤$/)
})

test('r3-7: lang migration keeps saved≠auto; rematch only when equal', () => {
  localStorage.clear()
  // saved equals navigator auto → clear to rematch
  writePrefs({ lang: 'fr', langManual: false, langMigratedV2: false })
  const cleared = migrateLangPrefs(null, ['fr-FR', 'en'])
  assert.equal(cleared.lang, null)
  assert.equal(cleared.langManual, false)
  assert.equal(cleared.langMigratedV2, true)

  localStorage.clear()
  // saved ≠ auto → keep as intentional manual
  writePrefs({ lang: 'ja', langManual: false, langMigratedV2: false })
  const kept = migrateLangPrefs(null, ['en-US', 'en'])
  assert.equal(kept.lang, 'ja')
  assert.equal(kept.langManual, true)
  assert.equal(kept.langMigratedV2, true)

  localStorage.clear()
  writePrefs({ lang: 'ru', langManual: true, langMigratedV2: false })
  const explicit = migrateLangPrefs(null, ['ru'])
  assert.equal(explicit.lang, 'ru')
  assert.equal(explicit.langManual, true)
})

test('r3-8: Filipino Network/Frozen translations', () => {
  const fil = JSON.parse(fs.readFileSync(path.join(root, 'i18n/fil.json'), 'utf8'))
  assert.equal(fil.net_label, 'Koneksyon')
  assert.equal(fil.frozen_alt, 'Naka-freeze na kuha')
  assert.notEqual(fil.net_label, 'Network')
  assert.notEqual(fil.frozen_alt, 'Frozen capture')
})

test('r3-9: curly 5’11″ height; reject spaced 5 \' 3', () => {
  const curly = detectUnits('Height 5\u201911\u2033')
  assert.equal(curly.length, 1)
  assert.equal(curly[0].unit, 'height_in')
  assert.equal(curly[0].value, 71)
  const prime = detectUnits('5\u203211\u2033')
  assert.equal(prime[0].value, 71)
  const spaced = detectUnits("it's 5 ' 3")
  assert.ok(!spaced.some((h) => h.unit === 'height_in'))
  assert.equal(detectUnits("5 ' 3").length, 0)
  // still accept straight quotes
  assert.equal(detectUnits(`5'11"`)[0].value, 71)
})

test('r3-10: $ / £ override srcConfig FX base', () => {
  assert.equal(fxBaseFromHit({ raw: '$3.99/lb' }, 'GBP'), 'USD')
  assert.equal(fxBaseFromHit({ raw: '£2.50/lb' }, 'USD'), 'GBP')
  // UK region but explicit dollar → USD base for FX
  const dollarOnUk = analyzeText('$10.00', {
    targetCurrency: 'CNY',
    sourceCurrency: 'GBP',
    srcConfig: 'UK',
    exchangeRate: 9.0, // GBP→CNY style rate — must NOT apply to $
    fxCache: {
      rates: { USD: 1, GBP: 0.79, CNY: 7.2 },
      base: 'USD',
    },
    includeCurrencyHits: true,
  })
  const hit = dollarOnUk.find((r) => r.kind === 'currency')
  assert.ok(hit)
  // 10 USD * 7.2 = 72 CNY (not 10*9)
  assert.match(hit.label, /72/)
  const poundOnUs = analyzeText('£10.00', {
    targetCurrency: 'CNY',
    sourceCurrency: 'USD',
    srcConfig: 'US',
    exchangeRate: 7.2,
    fxCache: {
      rates: { USD: 1, GBP: 0.79, CNY: 7.2 },
      base: 'USD',
    },
    includeCurrencyHits: true,
  })
  const gbpHit = poundOnUs.find((r) => r.kind === 'currency')
  assert.ok(gbpHit)
  // 10 GBP → USD ≈ 10/0.79 → *7.2 ≈ 91.1
  assert.ok(!gbpHit.label.includes('72.0'))
})

test('r3 leftover: all non-zh packs use non-升 litre word', () => {
  const dir = path.join(root, 'i18n')
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const pack = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))
    const stem = name.replace(/\.json$/, '')
    if (stem === 'zh' || stem === 'zh-TW') {
      assert.equal(pack.unit_sheng, '升', name)
    } else {
      assert.notEqual(pack.unit_sheng, '升', name)
      assert.ok(pack.unit_sheng, name)
    }
  }
})
