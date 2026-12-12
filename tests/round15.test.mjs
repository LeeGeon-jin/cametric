import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  normalizeOcrText,
  ocrSanityCheck,
  SPEED_LIMIT_MPH_KMH,
  TARGET_FX_CURRENCIES,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { filterOcrWords, looksLikeMeasurement } from '../js/ocr-normalize.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('round15', { concurrency: false }, () => {
test('r15-1: OCR sanity rejects eu-thousands lookalikes, absurd inches, × mi', () => {
  assert.equal(analyzeText('2.500 lb', { srcConfig: 'US' }).length, 0)
  assert.equal(analyzeText('215"', { srcConfig: 'US' }).length, 0)
  assert.equal(analyzeText('510"', { srcConfig: 'US' }).length, 0)
  assert.ok(ocrSanityCheck('2.500 lb', { raw: '2.500 lb', unit: 'lb', value: 2.5 }).reject)
  assert.ok(ocrSanityCheck('215"', { raw: '215"', unit: 'in', value: 215 }).reject)
  // Fractions / primes still parse when sane
  assert.ok(analyzeText('2½"', { srcConfig: 'US' }).some((h) => h.value === 2.5))
  assert.ok(analyzeText('1½ cups', { srcConfig: 'US' }).some((h) => h.value === 1.5))
})

test('r15-2: speed table only for signs; weather/walk/max speed precise', () => {
  assert.ok(analyzeText('Speed limit 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('Max 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('Limit 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('MAXIMUM 70', { srcConfig: 'UK' }).some((h) => h.label === '110 km/h'))
  assert.ok(analyzeText('30 mph zone', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('LIMIT 5', { srcConfig: 'UK' }).some((h) => h.label === '8 km/h'))
  assert.deepEqual(analyzeText('red circle 5', { srcConfig: 'UK' }), [])

  for (const raw of ['Gusts 40 mph', 'Winds 25 mph', 'Walk 3 mph', 'Hurricane 120 mph']) {
    const hits = analyzeText(raw, { srcConfig: 'US', manualSrc: 'US' })
    assert.ok(
      hits.some((h) => h.unit === 'mph'),
      raw + ' should stay precise mph: ' + JSON.stringify(hits.map((h) => h.label)),
    )
    assert.ok(!hits.some((h) => h.unit === 'speed_limit'), raw)
  }
  // R16: Car max precise; road MAX SPEED + bare N mph use table
  assert.ok(
    analyzeText('Car Max 70 mph', { srcConfig: 'US', manualSrc: 'US' }).some((h) => h.unit === 'mph'),
  )
  assert.ok(analyzeText('MAX SPEED 70', { srcConfig: 'US', manualSrc: 'US' }).some((h) => h.label === '110 km/h'))
  assert.ok(analyzeText('30 mph', { srcConfig: 'US', manualSrc: 'US' }).some((h) => h.label === '50 km/h'))
})

test('r15-3: restore bare Max/Limit; units after Max/Limit skipped', () => {
  assert.ok(analyzeText('Max 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('Limit 55', { srcConfig: 'US' }).some((h) => h.label === '90 km/h'))
  assert.ok(analyzeText('Max 7.5T', { srcConfig: 'UK' }).some((h) => h.unit === 'tonne'))
  // R18: g/kg metric bubbles suppressed (still not speed)
  assert.deepEqual(analyzeText('Limit 500 g', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('Max 2 kg', { srcConfig: 'UK' }), [])
})

test('r15-4: bare numbers never speed limits', () => {
  for (const raw of ['5', '10', '15', '30', '70', '100', '500', '007']) {
    assert.deepEqual(analyzeText(raw, { srcConfig: 'US' }), [], raw)
    assert.deepEqual(analyzeText(raw, { srcConfig: 'UK' }), [], raw)
  }
})

test('r15-5: source-currency reverse corpus 0 without price context', () => {
  const reverse = [
    'Q 50', 'K 50', 'L 50', 'D 50', 'MT 500', 'Le 10', 'KM 50', 'US$ 10',
    'lei 20', 'kr 50', '50 kr', 'P 50', 'Sr 10', 'Rs 500', 'Ft 100', '100 Ft',
    'km 5', 'page 12', 'Grade 3', '1080p', 'zip MT 10001',
  ]
  const off = appEngineOptions({
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    srcConfig: 'US',
  })
  for (const raw of reverse) {
    assert.ok(
      !analyzeText(raw, { ...off, includeCurrencyHits: true }).some(
        (h) => h.kind === 'currency' || h.kind === 'price_per_metric' || h.kind === 'price_per_weight',
      ),
      'reverse hit: ' + raw,
    )
  }
  const sgd = appEngineOptions({
    sourceCurrencyConfig: 'SGD',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, SGD: 1.3 }, base: 'USD' },
  })
  assert.ok(
    !analyzeText('US$ 10', { ...sgd, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
  )
})

test('r15-6: 2,99 $/lb, 12 Ibs, 6’2”, 12 OZ', () => {
  assert.equal(normalizeOcrText('12 Ibs'), '12 lb')
  assert.equal(normalizeOcrText('12 OZ'), '12 oz')
  assert.ok(analyzeText('12 Ibs', { srcConfig: 'US' }).some((h) => h.unit === 'lb' && h.value === 12))
  assert.ok(analyzeText('12 OZ', { srcConfig: 'US' }).some((h) => h.unit === 'oz' && h.value === 12))
  assert.ok(
    analyzeText('6\u2019 2\u201d', { srcConfig: 'US' }).some((h) => h.unit === 'height_in' && h.value === 74),
  )
  assert.ok(
    analyzeText("6'2\"", { srcConfig: 'US' }).some((h) => h.unit === 'height_in' && h.value === 74),
  )
  const fr = analyzeText('2,99 $/lb', {
    srcConfig: 'CA',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
  })
  assert.ok(fr.some((h) => h.kind === 'price_per_weight' && h.value === 2.99))
})

test('r15: FX 116 + low-speed table intact', () => {
  assert.equal(TARGET_FX_CURRENCIES.length, 116)
  assert.equal(SPEED_LIMIT_MPH_KMH[5], 8)
  assert.equal(SPEED_LIMIT_MPH_KMH[15], 25)
  assert.ok(looksLikeMeasurement('Speed limit 30'))
  assert.ok(filterOcrWords([{ text: 'zz', confidence: 5 }]).rejected)
})
}) // describe
