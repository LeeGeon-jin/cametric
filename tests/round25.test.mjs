/**
 * Round 25: corrupt-OCR uncertain; live red-circle; Point Roberts; inhabited coastal snap;
 * full-border GT; real XQ; real OCR + shutter E2E.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  promotePostedDigitText,
  TARGET_FX_CURRENCIES,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { textLooksOcrUncertain, ocrLooksUncertain } from '../js/ocr-normalize.js'
import { TESSDATA_EVAL } from '../js/ocr-worker.js'
import { recoverPostedDigitFromOcrJunk, applySignLayoutToOcrText } from '../js/sign-layout.js'
import { symbolsForCurrency } from '../js/currency-guards.js'
import {
  REGION_CITY_FIXTURES,
  REGION_BORDER_GRID,
  REGRESSION_FIX21,
  realAppOpts,
} from './regression-fix21.mjs'
import { REGRESSION_FIX20 } from './regression-fix20.mjs'
import { TERRITORY_GPS_FIXTURES, TERRITORY_POLYS } from '../js/region-territories.js'
import { countryFromLatLng } from '../js/region-locate.js'
import { installTestLocation } from './playwright-location.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const gt = JSON.parse(
  fs.readFileSync(path.join(root, 'tests/fixtures/r25-border-ground-truth.json'), 'utf8'),
)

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
}

function lockedFx(code, target = 'USD') {
  const rates = { USD: 1, GBP: 0.78, SSP: 1300, ARS: 900, SGD: 1.3, HKD: 7.8 }
  if (!(code in rates)) rates[code] = 1.25
  return appEngineOptions({
    sourceCurrencyConfig: code,
    currencyConfig: target,
    fxCache: { rates, base: 'USD' },
  })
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

describe('round25', { concurrency: false }, () => {
  test('r25-1: corrupt OCR uncertain; correct ½ / 6\'2" / 24" certain', () => {
    for (const t of [
      '1%2 cups',
      '12 cups',
      '5 mile',
      '1H mile',
      '145 mile',
      '21,"',
      '6  2"',
      '510"',
    ]) {
      assert.equal(textLooksOcrUncertain(t), true, t)
    }
    for (const t of ['1½ cups', '½ mile', '2½"', "6' 2\"", '24"', '79¢/lb', '2 × 4 in']) {
      assert.equal(textLooksOcrUncertain(t), false, t)
    }
    assert.equal(
      ocrLooksUncertain({
        text: '1½ cups',
        beforeText: '1½ cups',
        afterText: '1½ cups',
        minWordConfidence: 88,
        meanConfidence: 90,
      }),
      false,
    )
    assert.equal(
      ocrLooksUncertain({
        text: '5 mile',
        beforeText: '½ mile',
        afterText: '5 mile',
        minWordConfidence: 70,
      }),
      true,
    )
    assert.match(TESSDATA_EVAL.tessdata_best, /not evaluated/i)
  })

  test('r25-2: red-circle junk → LIMIT (Qa / i0 / I, / empty handled via layout)', () => {
    const layout = { found: true, kind: 'uk_red_circle', confidence: 0.9 }
    const cases = [
      ['Qa', 5, '8 km/h'],
      ['i0', 30, '50 km/h'],
      ['I,', 5, '8 km/h'],
      ['5', 5, '8 km/h'],
      ['2(', 20, '30 km/h'],
    ]
    for (const [raw, mph, label] of cases) {
      assert.equal(recoverPostedDigitFromOcrJunk(raw), mph, raw)
      assert.equal(applySignLayoutToOcrText(raw, layout).text, `LIMIT ${mph}`)
      assert.equal(promotePostedDigitText(raw, { signLayout: layout }), `LIMIT ${mph}`)
      const hits = analyzeText(raw, {
        ...appEngineOptions({ srcConfig: 'UK', manualSrc: 'UK', lang: 'en-GB' }),
        signLayout: layout,
        redCircleSign: true,
      })
      assert.ok(
        hits.some((h) => h.label === label),
        `${raw} → ${label}: ${JSON.stringify(hits.map((h) => h.label))}`,
      )
    }
  })

  test('r25-3/5: Point Roberts + full-border GT; non-49°N R23 regressions restored', () => {
    const polySrc = fs.readFileSync(path.join(root, 'js/region-polygons.js'), 'utf8')
    assert.match(polySrc, /IBC_LON_W = -123\.25/)
    assert.equal(countryFromLatLng(48.997, -123.07), 'US', 'point-roberts')
    assert.equal(countryFromLatLng(42.945, -78.916), 'CA', 'niagara')
    assert.equal(countryFromLatLng(47.244, -68.683), 'CA', 'maine-nb')
    assert.equal(countryFromLatLng(46.49, -84.45), 'CA', 'sault')
    assert.equal(countryFromLatLng(49.002, -122.756), 'CA', 'douglas')
    assert.equal(countryFromLatLng(48.9937, -122.7471), 'US', 'blaine')

    for (const f of gt.named) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    for (const f of gt.south_49_strip) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    for (const f of gt.north_49_samples) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    let borderFails = 0
    for (const f of gt.border_samples) {
      if (countryFromLatLng(f.lat, f.lng) !== f.expect) borderFails++
    }
    const rate = 1 - borderFails / gt.border_samples.length
    assert.ok(
      rate >= 0.95,
      `full-border GT accuracy ${((rate) * 100).toFixed(1)}% fails=${borderFails}/${gt.border_samples.length}`,
    )
    for (const f of [...REGION_CITY_FIXTURES, ...REGION_BORDER_GRID]) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
  })

  test('r25-4: inhabited territory coastal snap (Guam/Cayman/Guernsey)', () => {
    assert.equal(countryFromLatLng(13.6424, 144.888), 'US', 'guam-coast')
    assert.equal(countryFromLatLng(19.3554, -81.1333), 'UK', 'cayman-coast')
    assert.equal(countryFromLatLng(49.4963, -2.5801), 'UK', 'guernsey-coast')
    assert.equal(countryFromLatLng(-37.07, -12.31), 'UK', 'edinburgh')
    assert.equal(countryFromLatLng(-7.926, -14.414), 'UK', 'georgetown')
    for (const f of TERRITORY_GPS_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
  })

  test('r25-6: XQ real NE polygons (not 16-pt ellipse)', () => {
    const rings = TERRITORY_POLYS.XQ || []
    assert.equal(rings.length, 2)
    for (const ring of rings) {
      assert.ok(ring.length > 20, `XQ ring too coarse n=${ring.length}`)
    }
    assert.equal(countryFromLatLng(34.59, 32.988), 'OTHER', 'akrotiri')
    assert.equal(countryFromLatLng(34.982, 33.745), 'OTHER', 'dhekelia')
  })

  test('r25-7: keep R20–R24 wins (FX + regression samples)', () => {
    assert.equal(TARGET_FX_CURRENCIES.length, 116)
    assert.ok(symbolsForCurrency('ARS').includes('$'))
    assert.ok(symbolsForCurrency('SSP').includes('£'))
    assert.ok(
      analyzeText('$5', { ...lockedFx('ARS'), includeCurrencyHits: true }).some((h) => h.unit === 'ARS'),
    )
    assert.ok(
      analyzeText('£5', { ...lockedFx('SSP'), includeCurrencyHits: true }).some((h) => h.unit === 'SSP'),
    )
    assert.equal(
      analyzeText('US$ 99', { ...lockedFx('SGD'), includeCurrencyHits: true }).filter(
        (h) => h.kind === 'currency',
      ).length,
      0,
    )
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
  })

  test(
    'r25-1/2/7: Playwright real OCR harness — red-circle + uncertain',
    { timeout: 360000 },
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
        const rel = urlPath === '/' ? '/tests/r25-ocr-harness.html' : urlPath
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
        await page.goto(`http://127.0.0.1:${port}/tests/r25-ocr-harness.html`, {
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
              { timeout: 340000 },
            )
            .then(async () => JSON.parse(await page.$eval('#out', (el) => el.textContent))),
        ])
        assert.equal(
          payload.ok,
          true,
          JSON.stringify(
            { ok: payload.ok, failSummary: payload.failSummary, error: payload.error },
            null,
            2,
          ),
        )
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r25-7-shutter: fake getUserMedia stream → shutter → 8 km/h',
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
        const hooked = await page.evaluate(() => {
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
          const c = paint()
          c.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0'
          document.documentElement.appendChild(c)
          const stream = c.captureStream(30)
          const tick = () => {
            c.getContext('2d').drawImage(c, 0, 0)
            if (!stream.getTracks().every((t) => t.readyState === 'ended')) requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
          const video = document.querySelector('#videoFeed, video')
          if (video) {
            video.srcObject = stream
            void video.play()
          }
          const proto = window.CAMetricCamera?.CameraController?.prototype
          if (!proto) return { ok: false, reason: 'no-proto' }
          // Snap reads live painted stream source canvas (same buffer as getUserMedia)
          proto.snapFocalRegion = function snapFocalFromStreamCanvas() {
            const canvas = window.__cametricPaintShutterFrame()
            return {
              canvas,
              full: canvas,
              offset: { x0: 0, y0: 0, scaleX: 1, scaleY: 1, fullW: canvas.width, fullH: canvas.height },
            }
          }
          return { ok: true, stream: !!(video && video.srcObject) }
        })
        assert.equal(hooked.ok, true, JSON.stringify(hooked))
        assert.equal(hooked.stream, true, 'fake camera stream must be live')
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
})
