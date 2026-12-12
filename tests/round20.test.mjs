/**
 * Round 20 (+ supplement): test IP isolation, GPS cities, SPEED LIMIT table,
 * lumber pair, reverse FX no exemptions, FR miles, UI 3-line, honest OCR.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { analyzeText, TARGET_FX_CURRENCIES, isUscaukContext } from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { countryFromLatLng, REGION_CITY_FIXTURES } from '../js/region-locate.js'
import { REVERSE_LOCK_SOURCES, REVERSE_SOURCE_CORPUS } from './regression-fix13-16.mjs'
import {
  REGRESSION_FIX20,
  REVERSE_FX_SAMPLES_R20,
  realAppOpts,
} from './regression-fix20.mjs'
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
    if (urlPath === '/__result' && req.method === 'POST') {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        res.writeHead(200)
        res.end('ok')
        try {
          serveRoot._lastResult = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          serveRoot._resolveResult?.(serveRoot._lastResult)
        } catch (e) {
          serveRoot._resolveResult?.({ ok: false, error: String(e) })
        }
      })
      return
    }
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

describe('round20', { concurrency: false }, () => {
  test('r20-0: playwright helpers mock location (no runtime IP)', () => {
    assert.ok(DEFAULT_TEST_LOCATION.lat)
    assert.equal(DEFAULT_TEST_LOCATION.skipIp, true)
    const helper = fs.readFileSync(path.join(root, 'tests/playwright-location.mjs'), 'utf8')
    assert.match(helper, /__cametricRegionHooks/)
    assert.match(helper, /skipIp/)
  })

  test('r20-1: GPS city fixtures US/CA/OTHER', () => {
    for (const f of REGION_CITY_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
  })

  test('r20-2: SPEED LIMIT table; fix18b exact; Max70/Limit45; lumber pair; FR miles', () => {
    for (const sample of REGRESSION_FIX20) assertSample(sample)
    // lumber must be ONE hit
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
    assert.match(lumber[0].label, /5\.08\s*×\s*10\.16\s*cm/)
  })

  test('r20-4: reverse FX — locked source still no money (no exemptions)', () => {
    assert.equal(TARGET_FX_CURRENCIES.length, 116)
    const off = appEngineOptions({
      sourceCurrencyConfig: 'OFF',
      currencyConfig: 'OFF',
      srcConfig: 'US',
      manualSrc: 'AUTO',
      lang: 'de',
    })
    for (const raw of [...REVERSE_SOURCE_CORPUS, ...REVERSE_FX_SAMPLES_R20]) {
      assert.ok(
        !analyzeText(raw, { ...off, includeCurrencyHits: true }).some(
          (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
        ),
        'OFF ' + raw,
      )
    }
    for (const code of REVERSE_LOCK_SOURCES) {
      const locked = appEngineOptions({
        sourceCurrencyConfig: code,
        currencyConfig: 'USD',
        fxCache: { rates: { USD: 1, [code]: 1.25 }, base: 'USD' },
        manualSrc: 'AUTO',
        lang: 'de',
      })
      for (const raw of REVERSE_FX_SAMPLES_R20) {
        const hits = analyzeText(raw, { ...locked, includeCurrencyHits: true }).filter(
          (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
        )
        // R21: US$ also yields no money under non-USD locks (no exemption)
        assert.equal(
          hits.length,
          0,
          `${code} ${raw} → ${JSON.stringify(hits.map((h) => h.label + ':' + h.unit))}`,
        )
      }
    }
  })

  test('r20-5: CSS ≥3 lines (5.55rem) + fixed Analyze panel', () => {
    const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
    assert.match(css, /#resultsPanel\.has-results[\s\S]*min-height:\s*(?:5\.55|5\.7|5\.85|5\.9|6\.4|7\.25)rem/)
    assert.match(css, /#manualPanel\[open\]\s*>\s*div[\s\S]*position:\s*fixed/)
  })

  test('r20-locale-first: app seeds locale before awaiting GPS', () => {
    const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
    assert.match(app, /seedLocationFromLocale/)
    assert.match(app, /void refreshLocationRegion\(\)/)
    assert.match(app, /textLooksOcrUncertain/)
  })

    })
