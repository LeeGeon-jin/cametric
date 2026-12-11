/**
 * Round 24: IBC 49°N knife + GT samples; red-circle junk OCR; uncertain both ways;
 * locked ARS…XCD `$` + SSP `£`; IO/PN/UM/XQ coasts; Tristan/Ascension UK; hard tests.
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
import { recoverPostedDigitFromOcrJunk, applySignLayoutToOcrText } from '../js/sign-layout.js'
import {
  REGION_CITY_FIXTURES,
  REGION_BORDER_GRID,
  REGRESSION_FIX21,
  REVERSE_FX_SAMPLES_R21,
  realAppOpts,
} from './regression-fix21.mjs'
import { REGRESSION_FIX20, REVERSE_FX_SAMPLES_R20 } from './regression-fix20.mjs'
import { TERRITORY_GPS_FIXTURES, TERRITORY_POLYS } from '../js/region-territories.js'
import { countryFromLatLng } from '../js/region-locate.js'
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const gt = JSON.parse(
  fs.readFileSync(path.join(root, 'tests/fixtures/r24-border-ground-truth.json'), 'utf8'),
)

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
    SHP: 0.78,
    SSP: 1300,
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
    ARS: 900,
    BBD: 2,
    BND: 1.3,
    BZD: 2,
    CLP: 900,
    COP: 4000,
    DOP: 58,
    FJD: 2.2,
    GYD: 210,
    JMD: 155,
    LRD: 190,
    NAD: 18,
    SBD: 8,
    SRD: 35,
    TTD: 6.8,
    UYU: 40,
    XCD: 2.7,
  }
  if (!(code in rates)) rates[code] = 1.25
  return appEngineOptions({
    sourceCurrencyConfig: code,
    currencyConfig: target,
    fxCache: { rates, base: 'USD' },
  })
}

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
    assert.ok(
      hits.some((h) => re.test(h.label)),
      `${sample.id} ${JSON.stringify(hits.map((h) => h.label))}`,
    )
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

describe('round24', { concurrency: false }, () => {
  test('r24-1: IBC 49°N knife — crossings + full GT strip; Douglas CA; no Blaine patch', () => {
    const polySrc = fs.readFileSync(path.join(root, 'js/region-polygons.js'), 'utf8')
    assert.match(polySrc, /IBC 49/)
    assert.doesNotMatch(polySrc, /inVancouverIslandArea/)
    // Still may mention OSM Blaine historically in comments from R23 — pack must be knife-based
    assert.match(polySrc, /No per-city Blaine/)

    for (const f of gt.border_crossings) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    let stripFails = 0
    for (const [lat, lng, expect] of gt.south_strip) {
      const got = countryFromLatLng(lat, lng)
      if (got !== expect) {
        stripFails++
        if (stripFails <= 5) assert.equal(got, expect, `strip ${lat},${lng}`)
      }
    }
    assert.equal(stripFails, 0, `GT south_strip fails=${stripFails}`)

    assert.equal(countryFromLatLng(49.002, -122.756), 'CA', 'douglas')
    assert.equal(countryFromLatLng(48.9937, -122.7471), 'US', 'blaine')
    assert.equal(countryFromLatLng(46.49, -84.45), 'CA', 'sault-grid')
    for (const f of [...REGION_CITY_FIXTURES, ...REGION_BORDER_GRID]) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
  })

  test('r24-2: red-circle digit OCR → LIMIT (no i0/qa fixed maps)', () => {
    const layout = { found: true, kind: 'uk_red_circle', confidence: 0.9 }
    // Fixed junk maps deleted: i0→10 via remap (not 30); qa invents nothing
    assert.equal(recoverPostedDigitFromOcrJunk('i0'), 10)
    assert.equal(recoverPostedDigitFromOcrJunk('Qa'), null)
    assert.equal(recoverPostedDigitFromOcrJunk('I,'), null)
    const cases = [
      ['(5)', 5, '8 km/h'],
      ['5', 5, '8 km/h'],
      ['30', 30, '50 km/h'],
      ['20.', 20, '30 km/h'],
      ['i0', 10, '15 km/h'],
    ]
    for (const [raw, mph, label] of cases) {
      assert.equal(recoverPostedDigitFromOcrJunk(raw), mph, raw)
      const rewritten = applySignLayoutToOcrText(raw, layout)
      assert.equal(rewritten.applied, true, raw)
      assert.equal(rewritten.text, `LIMIT ${mph}`, raw)
      assert.equal(
        promotePostedDigitText(raw, { signLayout: layout }),
        `LIMIT ${mph}`,
        `promote ${raw}`,
      )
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
    assert.equal(bareSpeedLimitEligible({ signLayout: layout }), true)
  })

  test('r24-3: R26 structural uncertain; correct values certain', () => {
    const mustUncertain = ['1%2 cups', '1H mile', '4H mile', '21,"', '6  2"', '510"', '2x4In', '5°10"']
    for (const t of mustUncertain) {
      assert.equal(textLooksOcrUncertain(t), true, `miss ${t}`)
    }
    for (const t of ['1½ cups', '½ mile', '2½"', '12 cups', '145 mile', '5 mile']) {
      assert.equal(textLooksOcrUncertain(t), false, `correct ${t}`)
    }
    assert.equal(
      ocrLooksUncertain({
        text: '5 mile',
        beforeText: '½ mile',
        afterText: '5 mile',
        minWordConfidence: 70,
      }),
      true,
    )
    assert.equal(
      ocrLooksUncertain({
        text: '2 mile',
        beforeText: '½ mile',
        afterText: '2 mile',
        minWordConfidence: 70,
      }),
      true,
    )
    for (const t of [
      '79¢/lb',
      "6' 2\"",
      '24"',
      '2 × 4 in',
      '$4.99/lb',
      '12 oz',
      '2,500 lb',
      '5 miles',
    ]) {
      assert.equal(textLooksOcrUncertain(t), false, `fp ${t}`)
      assert.equal(
        ocrLooksUncertain({
          text: t,
          beforeText: t,
          afterText: t,
          minWordConfidence: 55,
          meanConfidence: 60,
        }),
        false,
        `fp-ocr ${t}`,
      )
    }
    assert.match(TESSDATA_EVAL.tessdata_best, /not evaluated/i)
  })

  test('r24-4: locked `$` for ARS…XCD + SSP `£5`; keep SGD/HKD/US$ empty', () => {
    assert.equal(TARGET_FX_CURRENCIES.length, 116)
    const dollarCodes = [
      'ARS',
      'BBD',
      'BND',
      'BZD',
      'CLP',
      'COP',
      'DOP',
      'FJD',
      'GYD',
      'JMD',
      'LRD',
      'NAD',
      'SBD',
      'SRD',
      'TTD',
      'UYU',
      'XCD',
      'SGD',
      'HKD',
    ]
    for (const code of dollarCodes) {
      assert.ok(symbolsForCurrency(code).includes('$'), code)
      const hits = analyzeText('$5', { ...lockedFx(code), includeCurrencyHits: true })
      assert.ok(hits.length >= 1, `${code} $5`)
      assert.equal(hits[0].unit, code, `${code} unit`)
    }
    const ssp = analyzeText('£5', { ...lockedFx('SSP'), includeCurrencyHits: true })
    assert.ok(ssp.length >= 1, 'SSP £5')
    assert.equal(ssp[0].unit, 'SSP')
    assert.equal(
      analyzeText('US$ 99', { ...lockedFx('SGD'), includeCurrencyHits: true }).filter(
        (h) => h.kind === 'currency',
      ).length,
      0,
    )
    for (const code of ['EUR', 'JPY', 'SGD', 'AUD', 'CHF', 'GTQ', 'ZMW', 'KYD', 'HKD', 'ARS', 'SSP']) {
      for (const raw of [...REVERSE_FX_SAMPLES_R20, ...REVERSE_FX_SAMPLES_R21]) {
        const hits = analyzeText(raw, { ...lockedFx(code), includeCurrencyHits: true }).filter(
          (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
        )
        assert.equal(hits.length, 0, `${code} reverse ${raw}`)
      }
    }
  })

  test('r24-5/6: IO/PN/UM/XQ coast polygons (no rects); Tristan/Ascension UK', () => {
    for (const iso of ['IO', 'PN', 'UM', 'XQ']) {
      const rings = TERRITORY_POLYS[iso] || []
      assert.ok(rings.length >= 1, iso)
      for (const ring of rings) {
        assert.ok(ring.length > 6, `${iso} rect-like n=${ring.length}`)
      }
    }
    assert.equal(countryFromLatLng(-37.07, -12.31), 'UK', 'edinburgh')
    assert.equal(countryFromLatLng(-7.926, -14.414), 'UK', 'georgetown')
    for (const f of TERRITORY_GPS_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    // Uninhabited OTHER preserved
    for (const [lat, lng] of [
      [-11.055, -171.08],
      [-14.545, -168.15],
      [18.12, 145.76],
      [-40.32, -9.94],
    ]) {
      assert.equal(countryFromLatLng(lat, lng), 'OTHER')
    }
  })

  test('r24-7: keep R20/R21/R22/R23 wins', () => {
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
  })

  test(
    'r24-2/3/7: Playwright OCR harness — small/degraded circles + 14 uncertain',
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
        const rel = urlPath === '/' ? '/tests/r24-ocr-harness.html' : urlPath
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
        await page.goto(`http://127.0.0.1:${port}/tests/r24-ocr-harness.html`, {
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
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r24-7-shutter: getUserMedia stream + shutter → 8 km/h',
    { timeout: 240000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const { installTestLocation } = await import('./playwright-location.mjs')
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
        const hooked = await page.evaluate(async () => {
          const paintOnto = (c) => {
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
          }
          const c = document.createElement('canvas')
          c.width = 640
          c.height = 640
          paintOnto(c)
          c.style.cssText =
            'position:fixed;left:0;top:0;width:640px;height:640px;opacity:0.01;pointer-events:none;z-index:-1'
          document.documentElement.appendChild(c)
          const stream = c.captureStream(20)
          const tick = () => {
            paintOnto(c)
            if (!stream.getTracks().every((t) => t.readyState === 'ended')) requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
          const video = document.querySelector('#videoFeed, video')
          if (!video) return { ok: false, reason: 'no-video' }
          video.srcObject = stream
          await video.play().catch(() => {})
          await new Promise((resolve, reject) => {
            const t0 = Date.now()
            const check = () => {
              if (video.videoWidth >= 320 && video.readyState >= 2) resolve()
              else if (Date.now() - t0 > 8000) reject(new Error('video not ready'))
              else requestAnimationFrame(check)
            }
            check()
          })
          // R26: do NOT stub snapFocalRegion — shutter reads the fake camera stream
          return {
            ok: true,
            stream: !!(video && video.srcObject),
            vw: video.videoWidth,
            vh: video.videoHeight,
          }
        })
        assert.equal(hooked.ok, true, JSON.stringify(hooked))
        assert.equal(hooked.stream, true, 'fake camera stream must be live')
        assert.ok(hooked.vw >= 320, JSON.stringify(hooked))
        // Enlarge focal box so real snapFocalRegion covers the painted plate (no snap stub)
        await page.evaluate(() => {
          const box = document.getElementById('focalBox')
          const video = document.querySelector('#videoFeed, video')
          if (!box || !video) return
          const vr = video.getBoundingClientRect()
          box.style.position = 'fixed'
          box.style.left = vr.left + 'px'
          box.style.top = vr.top + 'px'
          box.style.width = vr.width + 'px'
          box.style.height = vr.height + 'px'
          box.style.margin = '0'
          box.style.transform = 'none'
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
})
