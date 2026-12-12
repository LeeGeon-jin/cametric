import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import http from 'node:http'
import {
  analyzeText,
  normalizeOcrText,
  SPEED_LIMIT_MPH_KMH,
  TARGET_FX_CURRENCIES,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { filterOcrWords, OCR_CHAR_WHITELIST } from '../js/ocr-normalize.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('round14', { concurrency: false }, () => {
test('r14-a1: OCR whitelist includes comma, euro, cents, fractions, dashes', () => {
  for (const ch of [',', ':', '€', '¢', '½', '¼', '¾', '⅓', '⅔', '⅛', '–', '—', '×', '′', '″', '…']) {
    assert.ok(OCR_CHAR_WHITELIST.includes(ch), `missing whitelist char ${ch}`)
  }
})

test('r14-a2: Ib/1b → lb; ml kept distinct from mi', () => {
  assert.equal(normalizeOcrText('$3.99/Ib'), '$3.99/lb')
  assert.equal(normalizeOcrText('5 Ib'), '5 lb')
  assert.equal(normalizeOcrText('10 1b'), '10 lb')
  assert.ok(analyzeText('5 Ib', { srcConfig: 'US' }).some((h) => h.unit === 'lb' && h.value === 5))
  assert.ok(analyzeText('5 mi', { srcConfig: 'US' }).some((h) => h.unit === 'mi'))
  // ml is recognized then filtered as already-metric (no same-value bubble)
  assert.deepEqual(analyzeText('5 ml', { srcConfig: 'US' }), [])
})

test('r14-a3: low-confidence OCR words rejected rather than wrong', () => {
  const bad = filterOcrWords(
    [
      { text: 'xx', confidence: 12, bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } },
      { text: 'yy', confidence: 8, bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } },
    ],
    { minWordConfidence: 40, minMeanConfidence: 48 },
  )
  assert.equal(bad.rejected, true)
  assert.equal(bad.text, '')
})

test('r14-a4: cents, fractions, fr-CA, no cross-line pack merge', () => {
  const usMoney = {
    srcConfig: 'US',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
  }
  assert.ok(analyzeText('99¢', usMoney).some((h) => h.label === '$0.99'))
  assert.ok(analyzeText('79¢/lb', usMoney).some((h) => /\/kg/.test(h.label) && h.value === 0.79))
  assert.ok(analyzeText('2½"', { srcConfig: 'US' }).some((h) => h.unit === 'in' && h.value === 2.5))
  assert.ok(analyzeText('¼ m', { srcConfig: 'US' }).some((h) => h.label === '25 cm'))
  assert.ok(analyzeText('¾ tsp', { srcConfig: 'US' }).some((h) => h.unit === 'tsp' && h.value === 0.75))
  assert.ok(analyzeText('1½ cups', { srcConfig: 'US' }).some((h) => h.unit === 'cup' && h.value === 1.5))

  const fr = analyzeText('2,99 $/lb', {
    srcConfig: 'CA',
    numberLocale: 'fr-CA',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
  })
  assert.ok(fr.some((h) => h.kind === 'price_per_weight' && h.value === 2.99 && /\/kg/.test(h.label)))

  const cross = analyzeText('$3.99/Ib\n2 LB', usMoney)
  assert.ok(cross.some((h) => h.kind === 'price_per_weight' && h.value === 3.99))
  assert.ok(cross.some((h) => h.unit === 'lb' && h.value === 2))
  assert.ok(!cross.some((h) => h.fromPack), 'must not invent pack unit price across newline')
})

test('r14-b1: Limit/Max with weight units not speed; Max 7.5T is tonne', () => {
  assert.ok(analyzeText('Max 7.5T', { srcConfig: 'UK' }).some((h) => h.unit === 'tonne' && h.value === 7.5))
  assert.ok(!analyzeText('Limit 500 g', { srcConfig: 'US' }).some((h) => h.unit === 'speed_limit'))
  assert.ok(!analyzeText('Max 2 kg', { srcConfig: 'UK' }).some((h) => h.unit === 'speed_limit'))
  // R18: metric same-value bubbles suppressed
  assert.deepEqual(analyzeText('Limit 500 g', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('Max 2 kg', { srcConfig: 'UK' }), [])
  assert.ok(
    analyzeText('Max 30 mph', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'),
  )
  // R16: MAX SPEED / MAXIMUM SPEED → posted-limit table
  assert.ok(
    analyzeText('MAX SPEED 70', { srcConfig: 'UK', manualSrc: 'UK' }).some((h) => h.label === '110 km/h'),
  )
  assert.ok(analyzeText('Max 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('Limit 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
})

test('r14-b2: bare digits are never speed limits (R15); signs still table', () => {
  assert.deepEqual(analyzeText('100', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('500', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('007', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('30', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('5', { srcConfig: 'UK' }), [])
  // R17: free-text red circle / square empty; real plates use LIMIT
  assert.deepEqual(analyzeText('red circle 5', { srcConfig: 'UK' }), [])
  assert.deepEqual(analyzeText('square 10', { srcConfig: 'US' }), [])
  assert.ok(analyzeText('LIMIT 5', { srcConfig: 'UK' }).some((h) => h.label === '8 km/h'))
  assert.ok(analyzeText('Limit 10', { srcConfig: 'US' }).some((h) => h.label === '15 km/h'))
  assert.equal(SPEED_LIMIT_MPH_KMH[5], 8)
  assert.equal(SPEED_LIMIT_MPH_KMH[10], 15)
  assert.equal(SPEED_LIMIT_MPH_KMH[15], 25)
})

test('r14-b3: wind + 0-60 mph stay precise non-negative ranges', () => {
  const wind = analyzeText('Wind 30 mph', { srcConfig: 'US' })
  assert.ok(wind.some((h) => h.unit === 'mph' && /48\.28|48,28/.test(h.label)))
  const accel = analyzeText('0-60 mph', { srcConfig: 'US' })
  assert.ok(accel.some((h) => h.unit === 'mph' && h.isRange && h.valueMin === 0 && h.valueMax === 60))
  assert.ok(!accel.some((h) => h.label.includes('-') && /km\/h/.test(h.label) && h.value < 0))
  assert.ok(accel.some((h) => /0–/.test(h.label) || /0-/.test(h.label)))
})

test('r14-b4: source-currency reverse corpus stays 0 without lock', () => {
  const reverse = [
    'Q 50', 'K 50', 'L 50', 'D 50', 'MT 500', 'Le 10', 'KM 50', 'US$ 10',
    'lei 20', 'page 12', 'Grade 3', '1080p',
  ]
  const off = appEngineOptions({
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    srcConfig: 'US',
  })
  for (const raw of reverse) {
    assert.ok(
      !analyzeText(raw, { ...off, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
      raw,
    )
  }
  // R21: Locked SGD → US$ yields no money at all (no USD exemption)
  const sgd = appEngineOptions({
    sourceCurrencyConfig: 'SGD',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, SGD: 1.3 }, base: 'USD' },
  })
  assert.ok(
    !analyzeText('US$ 10', { ...sgd, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
  )
})

test('r14-b6: $5-10 range; 99p/100g and 990 HUF/kg keep suffixes', () => {
  const us = {
    srcConfig: 'US',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
  }
  const range = analyzeText('$5-10', us)
  assert.ok(range.some((h) => h.isRange && h.valueMin === 5 && h.valueMax === 10))
  const uk = {
    srcConfig: 'UK',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    manualSrc: 'UK',
    targetCurrency: 'OFF',
  }
  assert.ok(analyzeText('99p/100g', uk).some((h) => /\/100g/.test(h.label)))
  assert.ok(analyzeText('990 HUF/kg', us).some((h) => /\/kg/.test(h.label) && h.value === 990))
})

test('r14: FX list still 116; R13 low-speed table intact', () => {
  assert.equal(TARGET_FX_CURRENCIES.length, 116)
  assert.equal(SPEED_LIMIT_MPH_KMH[5], 8)
  assert.equal(SPEED_LIMIT_MPH_KMH[70], 110)
})
}) // describe round14
