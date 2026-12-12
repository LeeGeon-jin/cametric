/**
 * Round 22: NE 10m polygons (no rects); hard red-circle OCR; confidence uncertain;
 * locked-symbol `$`/`£`/`¥`; keep reverse FX + territory + R21 wins.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { analyzeText, TARGET_FX_CURRENCIES } from '../js/engine.js'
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

function serveRoot(defaultRel = '/index.html') {
  return http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
    if (urlPath === '/__result' && req.method === 'POST') {
      // Handled by dedicated harness servers
      res.writeHead(404)
      res.end('use harness server')
      return
    }
    const rel = urlPath === '/' ? defaultRel : urlPath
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
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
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
    KYD: 0.82,
    BMD: 1,
    BSD: 1,
    CVE: 100,
    FKP: 0.78,
    GIP: 0.78,
    SHP: 0.78,
    CNY: 7,
    JPY: 150,
    MXN: 17,
    SGD: 1.3,
    GBP: 0.78,
    AUD: 1.5,
    EUR: 0.9,
    CZK: 22,
    CHF: 0.9,
    GTQ: 7.8,
    ZMW: 25,
  }
  if (!(code in rates)) rates[code] = 1.25
  return appEngineOptions({
    sourceCurrencyConfig: code,
    currencyConfig: target,
    fxCache: { rates, base: 'USD' },
  })
}

describe('round22', { concurrency: false }, () => {
  test('r22-1: NE 10m polygons — no rect heuristics; must-pass cities + border + Taʻū', async () => {
    const polySrc = fs.readFileSync(path.join(root, 'js/region-polygons.js'), 'utf8')
    assert.doesNotMatch(polySrc, /inVancouverIslandArea/)
    assert.doesNotMatch(polySrc, /REGION_POINT_BOXES/)
    assert.match(polySrc, /COASTAL_SNAP_DEG/)
    // R24: IBC 49°N pack knife (not Detroit/Niagara rectangle heuristics)
    assert.match(polySrc, /IBC 49/)
    assert.doesNotMatch(polySrc, /Detroit River|Niagara/)
    const locate = fs.readFileSync(path.join(root, 'js/region-locate.js'), 'utf8')
    assert.doesNotMatch(locate, /REGION_POINT_BOXES/)
    assert.match(locate, /montreal-mile-end/)
    assert.match(locate, /northwest-angle/)
    const { countryFromLatLng } = await import('../js/region-locate.js')
    for (const f of REGION_CITY_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    for (const f of REGION_BORDER_GRID) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    for (const f of TERRITORY_GPS_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
  })

  test('r22-locked-symbol: bare $ / £ / ¥ honor lock; keep reverse FX', () => {
    assert.equal(TARGET_FX_CURRENCIES.length, 116)
    assert.ok(symbolsForCurrency('KYD').includes('$'))
    assert.ok(symbolsForCurrency('FKP').includes('£'))
    assert.ok(symbolsForCurrency('CNY').includes('¥') || symbolsForCurrency('CNY').includes('￥'))

    const cases = [
      ['KYD', '$5', 'KYD', /\$6\.10/],
      ['BMD', '$5', 'BMD', /\$5\.00/],
      ['FKP', '£5', 'FKP', /\$6\.41/],
      ['GIP', '£5', 'GIP', /\$6\.41/],
      ['CNY', '¥ 100', 'CNY', /\$14\.29/],
      ['MXN', '$5', 'MXN', /\$0\.29/],
    ]
    for (const [code, raw, unit, labRe] of cases) {
      const hits = analyzeText(raw, { ...lockedFx(code), includeCurrencyHits: true })
      assert.ok(hits.length >= 1, `${code} ${raw} empty`)
      assert.equal(hits[0].unit, unit, `${code} unit`)
      assert.match(String(hits[0].label), labRe, `${code} label ${hits[0].label}`)
    }
    // Explicit foreign form still empty under wrong lock
    assert.equal(
      analyzeText('US$ 99', { ...lockedFx('SGD'), includeCurrencyHits: true }).filter(
        (h) => h.kind === 'currency',
      ).length,
      0,
    )
    // Reverse FX corpus stays empty under assorted locks
    for (const code of ['EUR', 'JPY', 'SGD', 'AUD', 'CHF', 'GTQ', 'ZMW', 'KYD', 'FKP', 'CNY']) {
      const locked = lockedFx(code)
      for (const raw of [...REVERSE_FX_SAMPLES_R20, ...REVERSE_FX_SAMPLES_R21]) {
        const hits = analyzeText(raw, { ...locked, includeCurrencyHits: true }).filter(
          (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
        )
        assert.equal(hits.length, 0, `${code} reverse ${raw}`)
      }
    }
  })

  test('r22-3: R26 correct ½ certain; glyph-loss uncertain; no fixed-value lists', () => {
    assert.equal(textLooksOcrUncertain('1½ cups'), false)
    assert.equal(textLooksOcrUncertain('½ mile'), false)
    assert.equal(textLooksOcrUncertain('24"'), false)
    assert.equal(textLooksOcrUncertain('12 cups'), false)
    assert.equal(textLooksOcrUncertain('145 mile'), false)
    assert.equal(textLooksOcrUncertain('2x4In'), true)
    assert.equal(
      ocrLooksUncertain({
        text: '1½ cups',
        beforeText: '1½ cups',
        afterText: '1½ cups',
        meanConfidence: 90,
        minWordConfidence: 88,
      }),
      false,
    )
    // ½ glyph lost across passes → uncertain
    assert.equal(
      ocrLooksUncertain({
        text: '22"',
        beforeText: '2½"',
        afterText: '22"',
        meanConfidence: 80,
        minWordConfidence: 70,
      }),
      true,
    )
    // Winning clean lumber is certain
    assert.equal(
      ocrLooksUncertain({
        text: '2 × 4 in',
        beforeText: '2x4In',
        afterText: '2 × 4 in',
        meanConfidence: 75,
        minWordConfidence: 60,
      }),
      false,
    )
  })

  test('r22-7: keep R20/R21 wins + lumber', () => {
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
  })

      })
