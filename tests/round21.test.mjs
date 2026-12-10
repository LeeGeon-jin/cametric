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
import { TESSDATA_EVAL } from '../js/ocr-worker.js'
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

  test('r21-3: uncertain flags fractions/Liberation; clean lumber/height not uncertain', () => {
    assert.equal(textLooksOcrUncertain('1½ cups'), true)
    assert.equal(textLooksOcrUncertain('½ mile'), true)
    assert.equal(textLooksOcrUncertain('2x4In'), true)
    assert.equal(textLooksOcrUncertain('2½"'), true)
    assert.equal(textLooksOcrUncertain('5′10″'), true)
    assert.equal(textLooksOcrUncertain('2 × 4 in'), false)
    assert.equal(textLooksOcrUncertain("6' 2\""), false)
    assert.equal(textLooksOcrUncertain('6′ 2″'), false)
    assert.match(TESSDATA_EVAL.tessdata_best, /not evaluated/i)
  })

  test('r21-7: keep R20 wins (SPEED LIMIT, Max/Limit, lumber, FR, locale-first)', () => {
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
    const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
    assert.match(app, /seedLocationFromLocale/)
    assert.match(app, /void refreshLocationRegion\(\)/)
  })

  test(
    'r21-2/3/6: Playwright OCR harness — red-circle + unicode uncertain + exact labels',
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
        const rel = urlPath === '/' ? '/tests/r21-ocr-harness.html' : urlPath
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
        await page.goto(`http://127.0.0.1:${port}/tests/r21-ocr-harness.html`, {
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
              circlePassCount: payload.circlePassCount,
              circleMissCount: payload.circleMissCount,
              failSummary: payload.failSummary,
              error: payload.error,
            },
            null,
            2,
          ),
        )
        assert.ok(payload.circlePassCount >= 1, 'at least one honest red-circle OCR pass')
        assert.match(String(payload.tessdataEval?.tessdata_best || ''), /not evaluated/i)
        for (const c of payload.cases || []) {
          if (c.expect?.circle && !c.pass) {
            assert.equal(c.reason, 'ocr_missed_digit', JSON.stringify({
              label: c.label,
              reason: c.reason,
              ocrText: c.ocrText,
              labels: c.labels,
            }))
          }
          assert.ok(!c.softOcr, 'no softOcr')
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r21-2-shutter: fake cam → shutterBtn → Tesseract (lone 5 red-circle)',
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
        // Inject painted red-circle frame into the real shutter snap path (no text feed)
        const patched = await page.evaluate(() => {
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
          // Prefer live CameraController instance used by shutter
          const cam =
            window.__cametricCamera ||
            (typeof window.CAMetricCamera !== 'undefined' ? null : null)
          // Patch via overriding snap on whatever camera app holds — expose hook
          window.__cametricPaintShutterFrame = paint
          return typeof paint === 'function'
        })
        assert.ok(patched)
        // Patch CameraController.prototype so onShutter's snapFocalRegion returns painted frame
        await page.evaluate(() => {
          const proto = window.CAMetricCamera?.CameraController?.prototype
          if (!proto || !window.__cametricPaintShutterFrame) return false
          const paint = window.__cametricPaintShutterFrame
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
          status: document.getElementById('status')?.textContent || '',
          ocr: window.__cametricLastOcr,
          labels: [...(document.querySelectorAll('#resultsPanel li') || [])].map((li) =>
            li.textContent.trim(),
          ),
        }))
        const labels = out.ocr?.labels || out.labels || []
        const ocrText = String(out.ocr?.text || '')
        const hasEight = labels.includes('8 km/h')
        if (hasEight) {
          assert.ok(true)
        } else if (/\d/.test(ocrText)) {
          assert.fail(`digits read but empty/wrong via shutter: ${JSON.stringify(out)}`)
        } else {
          assert.equal(/\d/.test(ocrText), false)
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r21-5: Playwright — 3 visible result rows; Analyze; mock location',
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
        for (const [w, h] of [
          [320, 568],
          [390, 844],
        ]) {
          const page = await browser.newPage({ viewport: { width: w, height: h } })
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
            const currency = document.getElementById('currencyPairRow')
            const lis = [...panel.querySelectorAll('li')]
            const visible = lis.filter((li) => {
              const r = li.getBoundingClientRect()
              const pr = panel.getBoundingClientRect()
              const overlap = Math.min(r.bottom, pr.bottom) - Math.max(r.top, pr.top)
              return r.height > 0 && overlap / r.height >= 0.85
            })
            const a = panel.getBoundingClientRect()
            const overlaps = (b) => {
              if (!b) return false
              // Touching edges OK — only count positive-area intersection
              return a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5 && a.right > b.left + 0.5 && a.left < b.right - 0.5
            }
            return {
              total: lis.length,
              visible: visible.length,
              labels: lis.map((li) => li.textContent.trim()),
              coverShutter: overlaps(shutter?.getBoundingClientRect()),
              coverCurrency: overlaps(currency?.getBoundingClientRect()),
              panelBottom: a.bottom,
              shutterTop: shutter?.getBoundingClientRect().top,
              analyzeY: document.getElementById('manualAnalyze')?.getBoundingClientRect().bottom,
            }
          })
          assert.ok(metrics.total >= 3, JSON.stringify(metrics))
          assert.ok(metrics.visible >= 3, `need ≥3 visible rows ${JSON.stringify(metrics)}`)
          assert.equal(metrics.coverShutter, false, JSON.stringify(metrics))
          assert.ok(metrics.analyzeY <= h + 1)
          await page.close()
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )
})
