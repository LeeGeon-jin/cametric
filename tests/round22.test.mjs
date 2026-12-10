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
    assert.match(TESSDATA_EVAL.tessdata_best, /not evaluated/i)
  })

  test('r22-7: keep R20/R21 wins + lumber', () => {
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
  })

  test(
    'r22-2/3/4: Playwright OCR harness — hard red-circle + confidence uncertain',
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
        const rel = urlPath === '/' ? '/tests/r22-ocr-harness.html' : urlPath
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
        await page.goto(`http://127.0.0.1:${port}/tests/r22-ocr-harness.html`, {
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
              failSummary: payload.failSummary,
              error: payload.error,
              cases: (payload.cases || []).map((c) => ({
                label: c.label,
                pass: c.pass,
                reason: c.reason,
                ocrText: c.ocrText,
                labels: c.labels,
                uncertain: c.uncertain,
              })),
            },
            null,
            2,
          ),
        )
        // No soft ocr_missed_digit blanket
        for (const c of payload.cases || []) {
          assert.notEqual(c.reason, 'ocr_missed_digit')
          if (c.expect?.circle) assert.equal(c.pass, true, JSON.stringify(c))
        }
        assert.match(String(payload.tessdataEval?.tessdata_best || ''), /not evaluated/i)
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r22-2-shutter: fake cam → shutter → lone 5 must yield 8 km/h',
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
        await installTestLocation(page, {
          lat: 51.5074,
          lng: -0.1278,
          skipIp: true,
        })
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
        assert.ok(
          labels.includes('8 km/h'),
          `R22 hard: lone 5 must yield 8 km/h via shutter: ${JSON.stringify(out)}`,
        )
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r22-5: ≥3 visible result rows clear shutter',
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
        assert.equal(metrics.coverShutter, false, JSON.stringify(metrics))
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )
})
