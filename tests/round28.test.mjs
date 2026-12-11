/**
 * Round 28 (narrowed): fix false uncertain on correct 79¢/lb, SPEED LIMIT 35,
 * pack 6×330 ml; real OCR harness (no synthetic beforeText); honest counts.
 * Digit-misread / red-circle empty-digit items deferred (digit-fraction model).
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { analyzeText, TARGET_FX_CURRENCIES } from '../js/engine.js'
import {
  textLooksOcrUncertain,
  ocrLooksUncertain,
  isHighConfTrustedMeasure,
} from '../js/ocr-normalize.js'
import { countryFromLatLng } from '../js/region-locate.js'
import { symbolsForCurrency } from '../js/currency-guards.js'
import { REGRESSION_FIX21, realAppOpts } from './regression-fix21.mjs'
import { REGRESSION_FIX20 } from './regression-fix20.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const gt = JSON.parse(
  fs.readFileSync(path.join(root, 'tests/fixtures/r25-border-ground-truth.json'), 'utf8'),
)

describe('round28', { concurrency: false }, () => {
  test('r28-1: high-conf trusted measures not false uncertain', () => {
    assert.equal(typeof isHighConfTrustedMeasure, 'function')
    assert.equal(isHighConfTrustedMeasure('79¢/lb', 87), true)
    assert.equal(isHighConfTrustedMeasure('79¢/Ib', 87), true) // normalize Ib→lb
    assert.equal(isHighConfTrustedMeasure('SPEED LIMIT 35', 90), true)
    assert.equal(isHighConfTrustedMeasure('6 × 330 ml', 90), true)
    assert.equal(isHighConfTrustedMeasure('6 × 330 ml', 40), false) // needs high conf
    assert.equal(isHighConfTrustedMeasure('12 cups', 90), false) // not in narrow allowlist
    assert.equal(isHighConfTrustedMeasure('1H mile', 90), false)

    // Dual-pass Ib/llb noise must not false+ when winning text is trusted + high conf
    assert.equal(
      ocrLooksUncertain({
        text: '79¢/lb',
        beforeText: '79¢/Ib',
        afterText: '79¢llb',
        minSymbolConfidence: 87,
        minWordConfidence: 14,
        meanConfidence: 14,
      }),
      false,
    )
    assert.equal(
      ocrLooksUncertain({
        text: 'SPEED LIMIT 35',
        beforeText: 'SPEED LIMIT 35',
        afterText: 'SPEED LIMIT 3S',
        minSymbolConfidence: 92,
        minWordConfidence: 40,
      }),
      false,
    )
    assert.equal(
      ocrLooksUncertain({
        text: '6 × 330 ml',
        beforeText: '6 Xx 330 mi',
        afterText: '6 × 330 ml',
        minSymbolConfidence: 88,
        minWordConfidence: 55,
      }),
      false,
    )

    // Glyph loss still uncertain (not short-circuited by trusted allowlist on win)
    assert.equal(
      ocrLooksUncertain({
        text: '5 mile',
        beforeText: '½ mile',
        afterText: '5 mile',
        minSymbolConfidence: 80,
      }),
      true,
    )
    assert.equal(textLooksOcrUncertain('2x4In'), true)
    assert.equal(textLooksOcrUncertain('510"'), true)
  })

  test('r28-2: preserve borders / FX / regressions (R26–R27 wins)', () => {
    assert.equal(countryFromLatLng(48.997, -123.07), 'US', 'point-roberts')
    const alaska = gt.border_samples.filter((b) => /alaska|gt-ak-/i.test(b.id))
    assert.ok(alaska.length > 7, `alaska samples ${alaska.length}`)
    for (const code of TARGET_FX_CURRENCIES.slice(0, 5)) {
      assert.ok(symbolsForCurrency(code)?.length)
    }
    const lumber = analyzeText('2 × 4 in', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.equal(lumber.length, 1)
    for (const sample of [...REGRESSION_FIX20.slice(0, 5), ...REGRESSION_FIX21.slice(0, 5)]) {
      const hits = analyzeText(sample.raw, sample.opts || {})
      if (sample.expect?.empty) assert.deepEqual(hits, [], sample.id)
    }
    // No direct_text soft-pass remnants in R28 harness
    const html = fs.readFileSync(path.join(root, 'tests/r28-ocr-harness.html'), 'utf8')
    assert.doesNotMatch(html, /via:\s*'direct_text'|beforeText:\s*'½ mile'/)
    assert.match(html, /isHighConfTrustedMeasure/)
  })

  test(
    'r28-3: Playwright real OCR — 79¢/lb, SPEED LIMIT 35, pack 330 ml not uncertain',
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
        const rel = urlPath === '/' ? '/tests/r28-ocr-harness.html' : urlPath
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
})
