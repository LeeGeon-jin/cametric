/**
 * Round 18 supplement — multiline uppercase MPH exact km/h; lock 2–4.
 * Permanent regressions via real appEngineOptions path (manual/shutter wiring).
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { analyzeText, isSpeedLimitMphContext } from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import {
  MULTILINE_MPH_CORPUS,
  REGRESSION_FIX18S,
  realAppOpts,
} from './regression-fix18s.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

function assertSample(sample) {
  const opts = { ...(sample.opts || {}) }
  const hits = analyzeText(sample.raw, opts)
  const exp = sample.expect
  if (exp.empty) {
    assert.deepEqual(hits, [], sample.id)
    return
  }
  if (exp.labels) {
    for (const lab of exp.labels) {
      assert.ok(
        hits.some((h) => h.label === lab),
        `${sample.id} missing ${lab}: ${JSON.stringify(hits.map((h) => ({ l: h.label, u: h.unit, r: h.raw })))}`,
      )
    }
  }
  if (exp.someLabel) {
    const re = exp.someLabel instanceof RegExp ? exp.someLabel : new RegExp(exp.someLabel)
    assert.ok(hits.some((h) => re.test(h.label)), sample.id)
  }
  if (exp.units) {
    for (const u of exp.units) assert.ok(hits.some((h) => h.unit === u), sample.id)
  }
  if (exp.unitsIncludes) {
    for (const u of exp.unitsIncludes) assert.ok(hits.some((h) => h.unit === u), sample.id)
  }
}

describe('round18s', { concurrency: false }, () => {
  test('r18s-1: multiline uppercase MPH exact; MAX SPEED table kept', () => {
    const us = realAppOpts({ srcConfig: 'US', manualSrc: 'US', lang: 'en-US' })
    const hits = analyzeText(MULTILINE_MPH_CORPUS, us)
    assert.ok(hits.some((h) => h.raw === '35 MPH' && h.label === '56.33 km/h' && h.unit === 'mph'))
    assert.ok(hits.some((h) => h.raw === '5 MPH' && h.label === '8.05 km/h' && h.unit === 'mph'))
    assert.ok(hits.some((h) => h.raw === 'MAX SPEED 70' && h.label === '110 km/h'))
    // Sibling MAX SPEED must not force MPH onto the plate table
    assert.equal(
      isSpeedLimitMphContext(MULTILINE_MPH_CORPUS, { raw: '35 MPH', start: 0, end: 6, unit: 'mph' }),
      false,
    )
  })

  test('r18s-2: lone lowercase 30/15 mph stay table', () => {
    assert.ok(
      analyzeText('30 mph', realAppOpts({ srcConfig: 'US', manualSrc: 'US' })).some(
        (h) => h.label === '50 km/h',
      ),
    )
    assert.ok(
      analyzeText('15 mph', realAppOpts({ srcConfig: 'UK', manualSrc: 'UK' })).some(
        (h) => h.label === '25 km/h',
      ),
    )
  })

  test('r18s-3/4: outside beer oz liquid; hp empty', () => {
    const de = realAppOpts({ lang: 'de', manualSrc: 'AUTO', srcConfig: 'US' })
    assert.ok(analyzeText('12 oz beer', de).some((h) => /354[,.]9/.test(h.label)))
    assert.deepEqual(analyzeText('200 hp', de), [])
  })

  test('r18s permanent corpus (change + locks)', () => {
    assert.ok(REGRESSION_FIX18S.length >= 8)
    for (const sample of REGRESSION_FIX18S) assertSample(sample)
  })

  test(
    'r18s real-path Playwright: manual analyze multiline MPH on index.html',
    { timeout: 120000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const server = http.createServer((req, res) => {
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
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({ headless: true })
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 700 } })
        await page.addInitScript(() => {
          navigator.mediaDevices = {
            getUserMedia: async () => {
              const c = document.createElement('canvas')
              c.width = 640
              c.height = 480
              return c.captureStream(1)
            },
          }
        })
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
        await page.locator('#manualPanel > summary').click()
        await page.locator('#manualInput').fill(MULTILINE_MPH_CORPUS)
        // Force US region for table/precise mix
        await page.locator('#srcConfig').selectOption('US')
        await page.locator('#manualAnalyze').click()
        await page.waitForFunction(() => {
          const panel = document.getElementById('resultsPanel')
          return panel?.classList.contains('has-results')
        })
        const text = await page.locator('#resultsPanel').innerText()
        assert.match(text, /56\.33/)
        assert.match(text, /8\.05/)
        assert.match(text, /110/)
        // Lock: lone 30 mph still table
        await page.locator('#manualInput').fill('30 mph')
        await page.locator('#manualAnalyze').click()
        await page.waitForTimeout(250)
        const t2 = await page.locator('#resultsPanel').innerText()
        assert.match(t2, /50/)
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )
})
