/**
 * Round 21: offline polygons + border grid; FX US$/Kč; uncertain; visible 3 rows;
 * keep R20 wins; kill soft asserts / US$ exemptions.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { analyzeText, TARGET_FX_CURRENCIES } from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { textLooksOcrUncertain } from '../js/ocr-normalize.js'
import {
  REGION_CITY_FIXTURES,
  REGION_BORDER_GRID,
  REGRESSION_FIX21,
  REVERSE_FX_SAMPLES_R21,
  realAppOpts,
} from './regression-fix21.mjs'
import { REGRESSION_FIX20, REVERSE_FX_SAMPLES_R20 } from './regression-fix20.mjs'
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
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.wasm': 'application/wasm',
      '.gz': 'application/gzip',
    }
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
}

describe('round21', { concurrency: false }, () => {
  test('r21-1: offline polygons — named cities + border grid', async () => {
    const locate = fs.readFileSync(path.join(root, 'js/region-locate.js'), 'utf8')
    assert.doesNotMatch(locate, /REGION_POINT_BOXES/)
    assert.doesNotMatch(locate, /US_TERRITORY_ISO/)
    assert.match(locate, /regionFromPolygons/)
    assert.ok(fs.existsSync(path.join(root, 'js/region-polygons-data.js')))
    const { countryFromLatLng } = await import('../js/region-locate.js')
    for (const f of REGION_CITY_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    for (const f of REGION_BORDER_GRID) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
  })

  test('r21-4: SGD US$ and ZMW/PGK Kč → no money; no US$ exemptions', () => {
    assert.equal(TARGET_FX_CURRENCIES.length, 116)
    for (const [code, raw] of [
      ['SGD', 'US$ 99'],
      ['ZMW', 'Kč 5'],
      ['PGK', 'Kč 5'],
    ]) {
      const locked = appEngineOptions({
        sourceCurrencyConfig: code,
        currencyConfig: 'EUR',
        fxCache: { rates: { USD: 1, [code]: 1.2, EUR: 0.9, CZK: 22 }, base: 'USD' },
        manualSrc: 'AUTO',
        lang: 'de',
      })
      const hits = analyzeText(raw, { ...locked, includeCurrencyHits: true }).filter(
        (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
      )
      assert.equal(hits.length, 0, `${code} ${raw}`)
    }
    // CZK lock still accepts Kč
    const czk = appEngineOptions({
      sourceCurrencyConfig: 'CZK',
      currencyConfig: 'EUR',
      fxCache: { rates: { USD: 1, CZK: 22, EUR: 0.9 }, base: 'USD' },
    })
    assert.ok(
      analyzeText('Kč 5', { ...czk, includeCurrencyHits: true }).some((h) => h.unit === 'CZK'),
    )
    for (const code of ['EUR', 'JPY', 'SGD', 'AUD', 'CHF', 'GTQ', 'ZMW']) {
      const locked = appEngineOptions({
        sourceCurrencyConfig: code,
        currencyConfig: 'USD',
        fxCache: { rates: { USD: 1, [code]: 1.25 }, base: 'USD' },
        manualSrc: 'AUTO',
        lang: 'de',
      })
      for (const raw of REVERSE_FX_SAMPLES_R21) {
        const hits = analyzeText(raw, { ...locked, includeCurrencyHits: true }).filter(
          (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
        )
        assert.equal(hits.length, 0, `${code} ${raw}`)
      }
    }
  })

  test('r21-3: R26 structural uncertain; correct fractions certain', () => {
    assert.equal(textLooksOcrUncertain('1½ cups'), false)
    assert.equal(textLooksOcrUncertain('½ mile'), false)
    assert.equal(textLooksOcrUncertain('24"'), false)
    assert.equal(textLooksOcrUncertain('12 cups'), false)
    assert.equal(textLooksOcrUncertain('2x4In'), true)
    assert.equal(textLooksOcrUncertain('1H mile'), true)
    assert.equal(textLooksOcrUncertain('2 × 4 in'), false)
    assert.equal(textLooksOcrUncertain("6' 2\""), false)
  })

  test('r21-7: keep R20 wins (SPEED LIMIT, Max/Limit, lumber, FR, locale-first)', () => {
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
    const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
    assert.match(app, /seedLocationFromLocale/)
    assert.match(app, /void refreshLocationRegion\(\)/)
  })

      })
