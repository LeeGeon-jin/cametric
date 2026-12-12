/**
 * Round 23: Blaine US + Sault grid CA; territory coastlines; red-circle rule empties;
 * uncertain both ways; SGD/HKD `$`; keep R22 wins.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  TARGET_FX_CURRENCIES,
  promotePostedDigitText,
  bareSpeedLimitEligible,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { textLooksOcrUncertain, ocrLooksUncertain } from '../js/ocr-normalize.js'
import { symbolsForCurrency } from '../js/currency-guards.js'
import {
  REGION_CITY_FIXTURES,
  REGION_BORDER_GRID,
  REGRESSION_FIX21,
  REVERSE_FX_SAMPLES_R21,
  realAppOpts,
} from './regression-fix21.mjs'
import { REGRESSION_FIX20, REVERSE_FX_SAMPLES_R20 } from './regression-fix20.mjs'
import { TERRITORY_GPS_FIXTURES } from '../js/region-territories.js'
import { installTestLocation, DEFAULT_TEST_LOCATION } from './playwright-location.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

function assertSample(sample) {
  const hits = analyzeText(sample.raw, sample.opts || {})
  const exp = sample.expect
  if (exp.empty) {
    assert.deepEqual(hits, [], sample.id)
    return
  }
  if (exp.labels) {
    for (const lab of exp.labels) {
      assert.ok(
        hits.some((h) => h.label === lab),
        `${sample.id} missing ${lab}: ${JSON.stringify(hits.map((h) => h.label))}`,
      )
    }
  }
  if (exp.someLabel) {
    const re = exp.someLabel instanceof RegExp ? exp.someLabel : new RegExp(exp.someLabel)
    assert.ok(hits.some((h) => re.test(h.label)), `${sample.id} ${JSON.stringify(hits.map((h) => h.label))}`)
  }
}

function serveRoot() {
  return http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
    const rel = urlPath === '/' ? '/index.html' : urlPath
    const file = path.join(root, rel.replace(/^\//, ''))
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404)
      res.end('missing')
      return
    }
    const ext = path.extname(file)
    const types = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.mjs': 'text/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.wasm': 'application/wasm',
      '.gz': 'application/gzip',
    }
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
}

function lockedFx(code, target = 'USD') {
  const rates = {
    USD: 1,
    SGD: 1.3,
    HKD: 7.8,
    TWD: 30,
    KYD: 0.82,
    BMD: 1,
    FKP: 0.78,
    GIP: 0.78,
    CNY: 7,
    JPY: 150,
    MXN: 17,
    GBP: 0.78,
    AUD: 1.5,
    EUR: 0.9,
    CHF: 0.9,
    GTQ: 7.8,
    ZMW: 25,
    CZK: 22,
  }
  if (!(code in rates)) rates[code] = 1.25
  return appEngineOptions({
    sourceCurrencyConfig: code,
    currencyConfig: target,
    fxCache: { rates, base: 'USD' },
  })
}

describe('round23', { concurrency: false }, () => {
  test('r23-1: Blaine→US; Sault grid→CA; territory coastlines; no rect heuristics', async () => {
    const polySrc = fs.readFileSync(path.join(root, 'js/region-polygons.js'), 'utf8')
    assert.doesNotMatch(polySrc, /inVancouverIslandArea/)
    // R24: IBC 49°N knife replaced Blaine-only OSM patch
    assert.match(polySrc, /IBC 49/)
    const terrSrc = fs.readFileSync(path.join(root, 'js/region-territories.js'), 'utf8')
    assert.match(terrSrc, /NE 10m coastlines|R24 NE/)
    // Inhabited rings denser than 5-point rects
    assert.ok((terrSrc.match(/GU: \[/s) || [''])[0])
    const { countryFromLatLng } = await import('../js/region-locate.js')
    assert.equal(countryFromLatLng(48.9937, -122.7471), 'US', 'blaine')
    assert.equal(countryFromLatLng(46.49, -84.45), 'CA', 'sault-grid')
    for (const f of REGION_CITY_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    for (const f of REGION_BORDER_GRID) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    for (const f of TERRITORY_GPS_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    // R23 uninhabited supplement
    for (const [lat, lng] of [
      [-11.055, -171.08],
      [-14.545, -168.15],
      [18.12, 145.76],
      [-40.32, -9.94],
    ]) {
      assert.equal(countryFromLatLng(lat, lng), 'OTHER')
    }
  })

  test('r23-4: locked `$`/`£`/`¥` incl SGD/HKD; US$ still empty; reverse FX', () => {
    assert.equal(TARGET_FX_CURRENCIES.length, 116)
    assert.ok(symbolsForCurrency('SGD').includes('$'))
    assert.ok(symbolsForCurrency('HKD').includes('$'))
    const cases = [
      ['SGD', '$5', 'SGD'],
      ['HKD', '$5', 'HKD'],
      ['TWD', '$5', 'TWD'],
      ['KYD', '$5', 'KYD'],
      ['FKP', '£5', 'FKP'],
      ['CNY', '¥ 100', 'CNY'],
      ['MXN', '$5', 'MXN'],
    ]
    for (const [code, raw, unit] of cases) {
      const hits = analyzeText(raw, { ...lockedFx(code), includeCurrencyHits: true })
      assert.ok(hits.length >= 1, `${code} ${raw}`)
      assert.equal(hits[0].unit, unit, `${code} unit`)
    }
    assert.equal(
      analyzeText('US$ 99', { ...lockedFx('SGD'), includeCurrencyHits: true }).filter(
        (h) => h.kind === 'currency',
      ).length,
      0,
    )
    for (const code of ['EUR', 'JPY', 'SGD', 'AUD', 'CHF', 'GTQ', 'ZMW', 'KYD', 'HKD']) {
      for (const raw of [...REVERSE_FX_SAMPLES_R20, ...REVERSE_FX_SAMPLES_R21]) {
        const hits = analyzeText(raw, { ...lockedFx(code), includeCurrencyHits: true }).filter(
          (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
        )
        assert.equal(hits.length, 0, `${code} reverse ${raw}`)
      }
    }
  })

  test('r23-2: red-circle rule layer — bare digits → LIMIT when layout found', () => {
    assert.equal(bareSpeedLimitEligible({}), false)
    assert.equal(bareSpeedLimitEligible({ signLayout: { found: true } }), true)
    assert.equal(promotePostedDigitText('5', { signLayout: { found: true } }), 'LIMIT 5')
    assert.equal(promotePostedDigitText('(5)', { signLayout: { found: true } }), 'LIMIT 5')
    const opts = {
      ...appEngineOptions({
        srcConfig: 'UK',
        manualSrc: 'UK',
        locationRegion: 'UK',
        sourceCurrencyConfig: 'OFF',
        currencyConfig: 'OFF',
      }),
      includeCurrencyHits: true,
      autoCurrencyRegion: true,
      targetCurrency: 'OFF',
      signLayout: { found: true },
    }
    assert.ok(analyzeText('5', opts).some((h) => h.label === '8 km/h'))
    assert.ok(analyzeText('30', { ...opts, srcConfig: 'US', manualSrc: 'US', locationRegion: 'US' }).some(
      (h) => h.label === '50 km/h',
    ))
    // Without layout, bare digit still empty
    assert.deepEqual(
      analyzeText('5', { ...opts, signLayout: null, redCircleSign: false }),
      [],
    )
  })

  test('r23-3: uncertain both ways — glyph/confidence; no fixed-value lists', () => {
    // Structural misses
    assert.equal(textLooksOcrUncertain('510"'), true)
    assert.equal(textLooksOcrUncertain('1H mile'), true)
    assert.equal(textLooksOcrUncertain('4H mile'), true)
    assert.equal(textLooksOcrUncertain('2x4In'), true)
    // Correct value strings are NOT uncertain by themselves
    assert.equal(textLooksOcrUncertain('5 mile'), false)
    assert.equal(textLooksOcrUncertain('12 cups'), false)
    assert.equal(textLooksOcrUncertain('145 mile'), false)
    assert.equal(
      ocrLooksUncertain({
        text: '5 mile',
        beforeText: '½ mile',
        afterText: '5 mile',
        minWordConfidence: 70,
      }),
      true,
    )
    for (const t of ['1½ cups', '½ mile', '2½"']) {
      assert.equal(textLooksOcrUncertain(t), false, t)
    }
    for (const t of ['1%2 cups', '1H mile', '4H mile', '21,"', '6  2"', '510"']) {
      assert.equal(textLooksOcrUncertain(t), true, t)
    }
    for (const t of [
      '24"',
      '2 × 4 in',
      "6' 2\"",
      '79¢/lb',
      '$4.99/lb',
      '12 oz',
      '2,500 lb',
      '5 miles',
      '12 cups',
      '145 mile',
    ]) {
      assert.equal(textLooksOcrUncertain(t), false, t)
    }
    assert.equal(
      ocrLooksUncertain({
        text: '2 × 4 in',
        beforeText: '2 x 4 in',
        afterText: '2 × 4 in',
        minWordConfidence: 80,
      }),
      false,
    )
    assert.equal(
      ocrLooksUncertain({
        text: '$4.99/lb',
        beforeText: '$4.99/lb',
        afterText: '$4.99 / lb',
        minWordConfidence: 85,
      }),
      false,
    )
  })

  test('r23-6: keep R20/R21/R22 wins', () => {
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
  })

      })
