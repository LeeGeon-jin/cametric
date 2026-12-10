import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  detectUnits,
  analyzeText,
  enrichHit,
  pricePerKg,
  LB_KG,
} from '../js/engine.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

test('r4-1: collision uses getBoundingClientRect actual sizes', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('getBoundingClientRect'))
  assert.ok(app.includes('resolveBubbleLayout') || app.includes('rectsOverlap'))
  assert.ok(app.includes('placeDomBubbles'))
})

test('r4-2/3: 320 zh/ja lang visible; src wraps; zh full 所在地 text', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
  assert.ok(html.includes('id="langSelect"'))
  assert.ok(html.includes('id="srcConfig"'))
  assert.ok(css.includes('#srcConfig'))
  assert.ok(css.includes('flex: 1 1 100%') || css.includes('basis-full'))
  const zh = JSON.parse(fs.readFileSync(path.join(root, 'i18n/zh.json'), 'utf8'))
  assert.equal(zh.src_us, '🇺🇸 所在地：美国（英制/USD）')
  assert.match(zh.src_uk, /所在地：英国/)
})

test('r4-4: results panel is a strip (does not overlay camera bubbles)', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('id="resultsPanel"'))
  assert.ok(html.includes('id="resultsList"'))
  // results live outside the absolute camera stage
  const stageEnd = html.indexOf('id="overlayContainer"')
  const panelIdx = html.indexOf('id="resultsPanel"')
  assert.ok(panelIdx > stageEnd)
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes("resultsPanel") || app.includes('has-results'))
})

test('r4-5: currency options keep OFF wording (R12 short labels)', () => {
  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  assert.match(en.currency_off, /OFF/)
  assert.ok(en.currency_off.length <= 20)
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.match(html, /OFF · target|data-i18n="currency_off"/)
})

test('r4-6: language switch refreshes dynamic UI', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('refreshDynamicUiAfterLang'))
  assert.ok(app.includes('loadI18n(next)'))
})

test('r4-7: frozen_alt translated in all packs (not leftover EN)', () => {
  const en = 'Frozen capture'
  const dir = path.join(root, 'i18n')
  let leftover = 0
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const pack = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))
    assert.ok(pack.frozen_alt, name)
    if (name !== 'en.json' && pack.frozen_alt === en) leftover += 1
  }
  assert.equal(leftover, 0)
})

test('r4-8: allow 5\' 11" with space after feet mark; reject 5 \' 3', () => {
  const spacedOk = detectUnits(`Height 5' 11"`)
  assert.equal(spacedOk.length, 1)
  assert.equal(spacedOk[0].value, 71)
  const curly = detectUnits('Height 5\u2019 11\u2033')
  assert.equal(curly[0].value, 71)
  assert.equal(detectUnits("it's 5 ' 3").filter((h) => h.unit === 'height_in').length, 0)
  assert.equal(detectUnits("5 ' 3").length, 0)
})

test('r4-kg: $/lb and £/lb → /kg with LB_KG; OFF uses source currency', () => {
  assert.equal(LB_KG, 0.45359237)
  const usd = enrichHit(detectUnits('$8.99/lb')[0], {
    targetCurrency: 'CNY',
    exchangeRate: 7.2,
    sourceCurrency: 'USD',
  })
  assert.equal(usd.label, `￥${pricePerKg(8.99, 7.2).toFixed(2)}/kg`)
  const off = enrichHit(detectUnits('$8.99/lb')[0], {
    targetCurrency: 'OFF',
    sourceCurrency: 'USD',
  })
  assert.equal(off.label, `$${pricePerKg(8.99, 1).toFixed(2)}/kg`)
  const gbp = enrichHit(detectUnits('£2.50/lb')[0], {
    targetCurrency: 'OFF',
    sourceCurrency: 'GBP',
  })
  assert.equal(gbp.label, `£${pricePerKg(2.5, 1).toFixed(2)}/kg`)
})

test('r4-no-traditional-chinese-units: product source free of 斤/两/尺/寸/亩/升', () => {
  const ban = /[\u65a4\u4e24\u5c3a\u5bf8\u4ea9\u5347]/ // 斤两尺寸亩升
  const targets = [
    'js',
    'i18n',
    'css',
    'index.html',
    'README.md',
    'PROMPT_SPEC.md',
    'package.json',
  ]
  const hits = []
  for (const rel of targets) {
    const p = path.join(root, rel)
    const st = fs.statSync(p)
    const files = st.isDirectory()
      ? fs.readdirSync(p).map((n) => path.join(p, n))
      : [p]
    for (const file of files) {
      if (!fs.statSync(file).isFile()) continue
      if (!/\.(js|mjs|json|md|html|css)$/.test(file)) continue
      const text = fs.readFileSync(file, 'utf8')
      if (ban.test(text)) hits.push(path.relative(root, file))
    }
  }
  assert.deepEqual(hits, [])
})

test('r4-i18n: no unit_jin key; litre never 升', () => {
  const dir = path.join(root, 'i18n')
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const pack = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))
    assert.ok(!('unit_jin' in pack), name)
    assert.notEqual(pack.unit_sheng, '升')
  }
})
