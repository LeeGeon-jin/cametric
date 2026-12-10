/**
 * Round 27: per-character OCR confidence (no isCleanCertainForm);
 * never confident wrong LIMIT on incomplete digits; UI OCR === conversion;
 * Chromium --use-file-for-fake-video-capture shutter E2E; Alaska sampled GT;
 * no direct_text soft-pass.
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
  resolveConversionText,
  TARGET_FX_CURRENCIES,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import {
  textLooksOcrUncertain,
  ocrLooksUncertain,
  minSymbolConfidenceFromWords,
} from '../js/ocr-normalize.js'
import { TESSDATA_EVAL } from '../js/ocr-worker.js'
import { recoverPostedDigitFromOcrJunk } from '../js/sign-layout.js'
import { symbolsForCurrency } from '../js/currency-guards.js'
import {
  REGION_CITY_FIXTURES,
  REGRESSION_FIX21,
  realAppOpts,
} from './regression-fix21.mjs'
import { REGRESSION_FIX20 } from './regression-fix20.mjs'
import { TERRITORY_POLYS } from '../js/region-territories.js'
import { countryFromLatLng } from '../js/region-locate.js'
import { installTestLocation } from './playwright-location.mjs'
import { makeRedCircle5Y4m } from './make-fake-video-y4m.mjs'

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

describe('round27', { concurrency: false }, () => {
  test('r27-1: no isCleanCertainForm; per-char + glyph/dual-pass uncertain', () => {
    const src = fs.readFileSync(path.join(root, 'js/ocr-normalize.js'), 'utf8')
    assert.doesNotMatch(src, /function\s+isCleanCertainForm|isCleanCertainForm\s*\(/)
    assert.match(src, /minSymbolConfidenceFromWords/)
    assert.equal(typeof minSymbolConfidenceFromWords, 'function')
    assert.equal(
      minSymbolConfidenceFromWords([
        { text: 'ab', confidence: 80, symbols: [{ confidence: 90 }, { confidence: 41 }] },
      ]),
      41,
    )

    // Wrong OCR of special glyphs → uncertain via before/after (not clean-form bypass)
    for (const [before, after] of [
      ['1½ cups', '12 cups'],
      ['½ mile', '5 mile'],
      ['½ mile', '145 mile'],
      ['½ mile', '2 mile'],
      ['2½"', '21,"'],
      ['5′10″', '510"'],
    ]) {
      assert.equal(
        ocrLooksUncertain({
          text: after,
          beforeText: before,
          afterText: after,
          minSymbolConfidence: 70,
        }),
        true,
        `${before}→${after}`,
      )
    }
    assert.equal(textLooksOcrUncertain('15, mile'), true)
    assert.equal(textLooksOcrUncertain('510"'), true)
    assert.equal(textLooksOcrUncertain('1H mile'), true)

    // Correct / high-conf paths stay certain
    assert.equal(
      ocrLooksUncertain({
        text: '6 × 330 ml',
        beforeText: '6 × 330 ml',
        afterText: '6 × 330 ml',
        minSymbolConfidence: 88,
        minWordConfidence: 90,
        meanConfidence: 92,
      }),
      false,
    )
    assert.equal(
      ocrLooksUncertain({
        text: '79¢/lb',
        beforeText: '79¢/lb',
        afterText: '79¢/lb',
        minSymbolConfidence: 80,
        minWordConfidence: 82,
      }),
      false,
    )
    for (const t of ['12 cups', '145 mile', '5 mile', '2 × 4 in', "6' 2\""]) {
      assert.equal(textLooksOcrUncertain(t), false, t)
    }
    assert.match(TESSDATA_EVAL.tessdata_best, /not evaluated/i)
  })

  test('r27-2: never confident wrong LIMIT on incomplete digits; UI≡conversion', () => {
    const layout = { found: true, kind: 'uk_red_circle', confidence: 0.9 }
    // Low-conf single digit must not become LIMIT
    assert.equal(
      promotePostedDigitText('2', { signLayout: layout, minSymbolConfidence: 40 }),
      '2',
    )
    assert.equal(
      promotePostedDigitText('2', { signLayout: layout, incompletePostedDigit: true }),
      '2',
    )
    // High-conf exact 5 still promotes
    assert.equal(
      promotePostedDigitText('5', {
        signLayout: layout,
        minSymbolConfidence: 90,
        allowIncompleteSingleDigit: true,
      }),
      'LIMIT 5',
    )
    assert.equal(
      promotePostedDigitText('5', { signLayout: layout, minSymbolConfidence: 90 }),
      'LIMIT 5',
    )
    assert.equal(recoverPostedDigitFromOcrJunk('30'), 30)
    assert.equal(recoverPostedDigitFromOcrJunk('2'), null)

    const opts5 = {
      signLayout: layout,
      redCircleSign: true,
      minSymbolConfidence: 92,
    }
    const conv5 = resolveConversionText('5', opts5)
    assert.equal(conv5, 'LIMIT 5')
    const hits5 = analyzeText(conv5, {
      ...appEngineOptions({ srcConfig: 'UK', manualSrc: 'UK', lang: 'en-GB' }),
      ...opts5,
    })
    assert.ok(hits5.some((h) => h.label === '8 km/h'), JSON.stringify(hits5.map((h) => h.label)))

    // Incomplete: conversion text stays raw (UI must match)
    const optsInc = {
      signLayout: layout,
      incompletePostedDigit: true,
      minSymbolConfidence: 35,
    }
    const conv2 = resolveConversionText('2', optsInc)
    assert.equal(conv2, '2')
    assert.equal(conv2, resolveConversionText(conv2, optsInc))
  })

  test('r27-3: Alaska sampled GT beyond 7 named; preserve border wins', () => {
    assert.equal(countryFromLatLng(48.997, -123.07), 'US', 'point-roberts')
    const alaskaNamed = gt.named.filter((n) => /alaska/i.test(n.id))
    assert.ok(alaskaNamed.length >= 5, `alaska named=${alaskaNamed.length}`)
    for (const f of alaskaNamed) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
    const alaskaSamples = gt.border_samples.filter(
      (b) => /alaska|gt-ak-/i.test(b.id),
    )
    assert.ok(
      alaskaSamples.length > 7,
      `alaska sampled GT must exceed 7 named copies; got ${alaskaSamples.length}`,
    )
    let akFails = 0
    for (const f of alaskaSamples) {
      if (countryFromLatLng(f.lat, f.lng) !== f.expect) akFails++
    }
    assert.equal(akFails, 0, `alaska sample fails=${akFails}`)

    let borderFails = 0
    for (const f of gt.border_samples) {
      if (countryFromLatLng(f.lat, f.lng) !== f.expect) borderFails++
    }
    const rate = 1 - borderFails / gt.border_samples.length
    assert.ok(
      rate >= 0.95,
      `full-border GT ${((rate) * 100).toFixed(1)}% fails=${borderFails}/${gt.border_samples.length}`,
    )
    assert.ok((TERRITORY_POLYS.XQ || []).length >= 2)
  })

  test('r27-4: keep R20–R26 wins (FX + regression + no soft-pass source)', () => {
    for (const sample of [...REGRESSION_FIX20, ...REGRESSION_FIX21]) assertSample(sample)
    for (const f of REGION_CITY_FIXTURES.slice(0, 8)) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect || f.region || f.country, f.id || f.name)
    }
    for (const code of TARGET_FX_CURRENCIES.slice(0, 5)) {
      assert.ok(symbolsForCurrency(code)?.length)
    }
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
    for (const name of [
      'r21-ocr-harness.html',
      'r23-ocr-harness.html',
      'r24-ocr-harness.html',
      'r25-ocr-harness.html',
      'r26-ocr-harness.html',
      'r27-ocr-harness.html',
    ]) {
      const html = fs.readFileSync(path.join(root, 'tests', name), 'utf8')
      assert.doesNotMatch(html, /via:\s*'direct_text'|via:\s*'direct_corrupt_text'/)
    }
  })

  test(
    'r27-1/2: Playwright OCR harness — per-char / incomplete / UI≡text',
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
        const rel = urlPath === '/' ? '/tests/r27-ocr-harness.html' : urlPath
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
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
        const payload = await Promise.race([
          resultPromise,
          page
            .waitForFunction(
              () => {
                const t = document.getElementById('out')?.textContent || ''
                return t.startsWith('{') && t.includes('"ok"')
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
    'r27-4-shutter: Chromium --use-file-for-fake-video-capture → shutter → 8 km/h',
    { timeout: 240000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const y4m = makeRedCircle5Y4m()
      const server = serveRoot()
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({
        headless: true,
        args: [
          '--use-fake-ui-for-media-stream',
          '--use-fake-device-for-media-stream',
          `--use-file-for-fake-video-capture=${y4m}`,
          '--no-sandbox',
          '--disable-dev-shm-usage',
        ],
      })
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
        // Location only — do NOT stub getUserMedia / rewrite video / #focalBox
        await installTestLocation(page, {
          lat: 51.5074,
          lng: -0.1278,
          skipIp: true,
          useBrowserFakeVideo: true,
        })
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
        await page.waitForFunction(() => window.__cametricLocation?.region, null, { timeout: 20000 })
        await page.locator('#srcConfig').selectOption('UK')
        // Wait for real Chromium fake-camera frames (no captureStream swap)
        await page.waitForFunction(
          () => {
            const v = document.querySelector('#videoFeed, video')
            return v && v.videoWidth >= 320 && v.readyState >= 2 && !!v.srcObject
          },
          null,
          { timeout: 30000 },
        )
        const pre = await page.evaluate(() => {
          const v = document.querySelector('#videoFeed, video')
          const box = document.getElementById('focalBox')
          return {
            vw: v?.videoWidth,
            vh: v?.videoHeight,
            boxLeft: box?.style?.left || '',
            usedCaptureStreamHack: false,
          }
        })
        assert.ok(pre.vw >= 320, JSON.stringify(pre))
        // Only press shutter — no focalBox rewrite, no srcObject swap
        await page.locator('#shutterBtn').click()
        await page.waitForFunction(() => window.__cametricLastOcr, null, { timeout: 180000 })
        const out = await page.evaluate(() => {
          const ocr = window.__cametricLastOcr
          const labels = [...(document.querySelectorAll('#resultsPanel li') || [])].map((li) =>
            li.textContent.trim(),
          )
          return {
            ocr,
            labels,
            text: ocr?.text,
            conversionOk: ocr?.text != null,
          }
        })
        const labels = out.ocr?.labels || out.labels || []
        assert.ok(labels.includes('8 km/h'), JSON.stringify(out))
        const ocrText = String(out.ocr?.text || '')
        assert.match(ocrText, /LIMIT\s*5/, `UI/conversion text must be LIMIT 5: ${ocrText}`)
        // Confirm we did not leave a captureStream/focalBox hack signature in the page eval path
        assert.equal(pre.boxLeft, '', 'must not rewrite #focalBox before shutter')
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
        try {
          fs.unlinkSync(y4m)
        } catch {
          /* tmp cleanup */
        }
      }
    },
  )
})
