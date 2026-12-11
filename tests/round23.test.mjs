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
import { TESSDATA_EVAL } from '../js/ocr-worker.js'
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
    assert.match(TESSDATA_EVAL.tessdata_best, /not evaluated/i)
  })

  test('r23-6: keep R20/R21/R22 wins', () => {
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
  })

  test(
    'r23-2/3/5: Playwright OCR harness — hard circles + uncertain both ways',
    { timeout: 300000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      let resolveResult
      const resultPromise = new Promise((resolve) => {
        resolveResult = resolve
      })
      const server = http.createServer((req, res) => {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
        if (urlPath === '/__result' && req.method === 'POST') {
          const chunks = []
          req.on('data', (c) => chunks.push(c))
          req.on('end', () => {
            res.writeHead(200)
            res.end('ok')
            try {
              resolveResult(JSON.parse(Buffer.concat(chunks).toString('utf8')))
            } catch (e) {
              resolveResult({ ok: false, error: String(e) })
            }
          })
          return
        }
        const rel = urlPath === '/' ? '/tests/r23-ocr-harness.html' : urlPath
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
          '.css': 'text/css',
          '.wasm': 'application/wasm',
          '.gz': 'application/gzip',
        }
        res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' })
        fs.createReadStream(file).pipe(res)
      })
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({ headless: true })
      try {
        const page = await browser.newPage()
        await page.goto(`http://127.0.0.1:${port}/tests/r23-ocr-harness.html`, {
          waitUntil: 'networkidle',
          timeout: 120000,
        })
        const payload = await Promise.race([
          resultPromise,
          page
            .waitForFunction(
              () => {
                const t = document.getElementById('out')?.textContent || ''
                return t && t !== 'pending' && t.startsWith('{')
              },
              null,
              { timeout: 280000 },
            )
            .then(async () => JSON.parse(await page.$eval('#out', (el) => el.textContent))),
        ])
        assert.equal(
          payload.ok,
          true,
          JSON.stringify(
            {
              ok: payload.ok,
              falsePositiveCount: payload.falsePositiveCount,
              uncertainMissCount: payload.uncertainMissCount,
              failSummary: payload.failSummary,
              error: payload.error,
            },
            null,
            2,
          ),
        )
        for (const c of payload.cases || []) {
          assert.notEqual(c.reason, 'ocr_missed_digit')
          if (c.expect?.circle) assert.equal(c.pass, true, JSON.stringify(c))
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r23-2-shutter: fake cam → shutter → lone 5 → 8 km/h',
    { timeout: 240000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const server = serveRoot()
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({ headless: true })
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
        await installTestLocation(page, { lat: 51.5074, lng: -0.1278, skipIp: true })
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
        await page.waitForFunction(() => window.__cametricLocation?.region, null, { timeout: 20000 })
        await page.locator('#srcConfig').selectOption('UK')
        await page.evaluate(() => {
          const paint = () => {
            const c = document.createElement('canvas')
            c.width = 640
            c.height = 640
            const ctx = c.getContext('2d')
            ctx.fillStyle = '#1a1a1a'
            ctx.fillRect(0, 0, c.width, c.height)
            const cx = c.width / 2
            const cy = c.height / 2
            const R = 240
            ctx.beginPath()
            ctx.arc(cx, cy, R * 0.9, 0, Math.PI * 2)
            ctx.fillStyle = '#ffffff'
            ctx.fill()
            ctx.strokeStyle = '#c41212'
            ctx.lineWidth = 32
            ctx.beginPath()
            ctx.arc(cx, cy, R, 0, Math.PI * 2)
            ctx.stroke()
            ctx.fillStyle = '#111'
            ctx.font = 'bold 280px Arial, Helvetica, sans-serif'
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText('5', cx, cy + 10)
            return c
          }
          window.__cametricPaintShutterFrame = paint
          const proto = window.CAMetricCamera?.CameraController?.prototype
          if (!proto) return false
          proto.snapFocalRegion = function snapFocalRegionPainted() {
            const canvas = paint()
            return {
              canvas,
              full: canvas,
              offset: { x0: 0, y0: 0, scaleX: 1, scaleY: 1, fullW: canvas.width, fullH: canvas.height },
            }
          }
          proto.snapFull = function snapFullPainted() {
            return paint()
          }
          return true
        })
        await page.locator('#shutterBtn').click()
        await page.waitForFunction(() => window.__cametricLastOcr, null, { timeout: 180000 })
        const out = await page.evaluate(() => ({
          ocr: window.__cametricLastOcr,
          labels: [...(document.querySelectorAll('#resultsPanel li') || [])].map((li) =>
            li.textContent.trim(),
          ),
        }))
        const labels = out.ocr?.labels || out.labels || []
        assert.ok(labels.includes('8 km/h'), JSON.stringify(out))
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r23-5: ≥3 visible result rows clear shutter',
    { timeout: 180000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const server = serveRoot()
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({ headless: true })
      try {
        const page = await browser.newPage({ viewport: { width: 320, height: 568 } })
        await installTestLocation(page, DEFAULT_TEST_LOCATION)
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
        await page.waitForFunction(() => window.__cametricLocation?.region, null, { timeout: 15000 })
        await page.evaluate(() => {
          const d = document.getElementById('manualPanel')
          if (d) d.open = true
        })
        await page.locator('#manualInput').fill('5 miles\n2 cups\n30 mph')
        await page.locator('#srcConfig').selectOption('US')
        await page.locator('#manualAnalyze').click()
        await page.waitForFunction(() => {
          const panel = document.getElementById('resultsPanel')
          return panel?.classList.contains('has-results') && panel.querySelectorAll('li').length >= 3
        }, null, { timeout: 15000 })
        const metrics = await page.evaluate(() => {
          const panel = document.getElementById('resultsPanel')
          const shutter = document.getElementById('shutterBtn')
          const lis = [...panel.querySelectorAll('li')]
          const visible = lis.filter((li) => {
            const r = li.getBoundingClientRect()
            const pr = panel.getBoundingClientRect()
            const overlap = Math.min(r.bottom, pr.bottom) - Math.max(r.top, pr.top)
            return r.height > 0 && overlap / r.height >= 0.85
          })
          const a = panel.getBoundingClientRect()
          const b = shutter?.getBoundingClientRect()
          const coverShutter =
            !!b && a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5 && a.right > b.left + 0.5 && a.left < b.right - 0.5
          return { total: lis.length, visible: visible.length, coverShutter }
        })
        assert.ok(metrics.visible >= 3, JSON.stringify(metrics))
        assert.equal(metrics.coverShutter, false)
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )
})
