/**
 * Round 26: confidence/glyph uncertain (no fixed-value lists); no i0/qa maps;
 * Alaska GT; fake-camera→shutter E2E without snap stub; honest harness scoring.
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
      '.css': 'text/css',
      '.json': 'application/json',
      '.wasm': 'application/wasm',
      '.gz': 'application/gzip',
    }
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
}

describe('round26', { concurrency: false }, () => {
  test('r26-1: no fixed-value uncertain lists; structural + glyph/confidence', () => {
    const src = fs.readFileSync(path.join(root, 'js/ocr-normalize.js'), 'utf8')
    assert.doesNotMatch(src, /\^12\\s\*cups/)
    assert.doesNotMatch(src, /\^1H\\s\*mile/)
    assert.doesNotMatch(src, /\^145\\s\*mile/)
    assert.doesNotMatch(src, /\^5\\s\+mile/)

    for (const t of ['1%2 cups', '1H mile', '4H mile', '21,"', '6  2"', '510"', '2x4In', '5°10"']) {
      assert.equal(textLooksOcrUncertain(t), true, t)
    }
    for (const t of [
      '1½ cups',
      '½ mile',
      '2½"',
      '12 cups',
      '145 mile',
      '5 mile',
      '2 mile',
      '79¢/lb',
      '$4.99/lb',
      '2 × 4 in',
      "6' 2\"",
      '24"',
    ]) {
      assert.equal(textLooksOcrUncertain(t), false, t)
    }
    assert.equal(
      ocrLooksUncertain({
        text: '2 mile',
        beforeText: '½ mile',
        afterText: '2 mile',
        minWordConfidence: 70,
      }),
      true,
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
    assert.equal(
      ocrLooksUncertain({
        text: '79¢/lb',
        beforeText: '79¢/lb',
        afterText: '79¢/lb',
        minWordConfidence: 55,
        meanConfidence: 60,
      }),
      false,
    )
    assert.equal(
      ocrLooksUncertain({
        text: '2 × 4 in',
        beforeText: '2 × 4 in',
        afterText: '2 × 4 in',
        minWordConfidence: 55,
        meanConfidence: 60,
      }),
      false,
    )
    assert.match(TESSDATA_EVAL.tessdata_best, /not evaluated/i)
  })

  test('r26-2: no i0→30 / qa→5 maps; exact digits still LIMIT', () => {
    const src = fs.readFileSync(path.join(root, 'js/sign-layout.js'), 'utf8')
    assert.doesNotMatch(src, /qa\$\/i\.test.*return 5|return 5.*qa/i)
    assert.doesNotMatch(src, /i0\$\/i\.test.*return 30|return 30.*i0/i)
    assert.equal(recoverPostedDigitFromOcrJunk('Qa'), null)
    assert.equal(recoverPostedDigitFromOcrJunk('i0'), 10)
    assert.equal(recoverPostedDigitFromOcrJunk('I,'), null)
    const layout = { found: true, kind: 'uk_red_circle', confidence: 0.9 }
    for (const [raw, mph, label] of [
      ['5', 5, '8 km/h'],
      ['(5)', 5, '8 km/h'],
      ['30', 30, '50 km/h'],
      ['20', 20, '30 km/h'],
    ]) {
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

  test('r26-3: preserve R25 border/coast/XQ; Alaska in GT', () => {
    assert.equal(countryFromLatLng(48.997, -123.07), 'US', 'point-roberts')
    assert.equal(countryFromLatLng(42.945, -78.916), 'CA', 'niagara')
    assert.equal(countryFromLatLng(47.244, -68.683), 'CA', 'maine-nb')
    assert.equal(countryFromLatLng(13.6424, 144.888), 'US', 'guam')
    assert.equal(countryFromLatLng(19.3554, -81.1333), 'UK', 'cayman')
    assert.equal(countryFromLatLng(49.4963, -2.5801), 'UK', 'guernsey')
    const rings = TERRITORY_POLYS.XQ || []
    assert.ok(rings.length >= 2)
    assert.ok(rings.every((r) => r.length > 20))

    const alaska = gt.named.filter((n) => /alaska/i.test(n.id))
    assert.ok(alaska.length >= 5, `alaska named=${alaska.length}`)
    for (const f of alaska) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    let borderFails = 0
    for (const f of gt.border_samples) {
      if (countryFromLatLng(f.lat, f.lng) !== f.expect) borderFails++
    }
    const rate = 1 - borderFails / gt.border_samples.length
    assert.ok(
      rate >= 0.95,
      `full-border GT ${((rate) * 100).toFixed(1)}% fails=${borderFails}/${gt.border_samples.length}`,
    )
  })

  test('r26-4: keep R20–R25 wins (FX + regression samples)', () => {
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    for (const f of REGION_CITY_FIXTURES.slice(0, 8)) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect || f.region || f.country, f.id || f.name)
    }
    for (const code of TARGET_FX_CURRENCIES.slice(0, 5)) {
      assert.ok(symbolsForCurrency(code)?.length)
    }
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
  })

  test(
    'r26-1/2: Playwright real OCR harness — no skips; digits + uncertain',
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
        const rel = urlPath === '/' ? '/tests/r26-ocr-harness.html' : urlPath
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
        await page.goto(`http://127.0.0.1:${port}/tests/r26-ocr-harness.html`, {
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
    'r26-4-shutter: fake getUserMedia → real snapFocalRegion → 8 km/h',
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
          const proto = window.CAMetricCamera?.CameraController?.prototype
          return {
            ok: true,
            stream: !!(video && video.srcObject),
            vw: video.videoWidth,
            snapStubbed: !!(proto && proto.snapFocalRegion.name === 'snapFocalFromStreamCanvas'),
          }
        })
        assert.equal(hooked.ok, true, JSON.stringify(hooked))
        assert.equal(hooked.stream, true)
        assert.equal(hooked.snapStubbed, false, 'must not stub snapFocalRegion')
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
        // UI OCR text must not disagree with LIMIT digit used
        const ocrText = String(out.ocr?.text || '')
        assert.match(ocrText, /LIMIT\s*5|\b5\b/, `ocr text mismatch: ${ocrText}`)
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )
})
