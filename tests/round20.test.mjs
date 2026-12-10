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
        // US$ may detect as USD but must never remap to locked non-USD source
        if (/US\$/.test(raw)) {
          assert.ok(!hits.some((h) => h.unit === code), `${code} remapped ${raw}`)
          continue
        }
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
    assert.match(css, /#resultsPanel\.has-results[\s\S]*min-height:\s*5\.55rem/)
    assert.match(css, /#manualPanel\[open\]\s*>\s*div[\s\S]*position:\s*fixed/)
  })

  test('r20-locale-first: app seeds locale before awaiting GPS', () => {
    const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
    assert.match(app, /seedLocationFromLocale/)
    assert.match(app, /void refreshLocationRegion\(\)/)
    assert.match(app, /textLooksOcrUncertain/)
  })

  test(
    'r20-G Playwright: mock location; Analyze clickable 320+390×844; 3 lines; no shutter cover',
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
        for (const [w, h, lang] of [
          [320, 568, 'de'],
          [390, 844, 'ja'],
        ]) {
          const page = await browser.newPage({ viewport: { width: w, height: h } })
          await installTestLocation(page, DEFAULT_TEST_LOCATION)
          await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
          await page.waitForFunction(() => window.__cametricLocation?.region, null, { timeout: 15000 })
          await page.locator('#langSelect').selectOption(lang)
          await page.evaluate(() => {
            const d = document.getElementById('manualPanel')
            if (d) d.open = true
          })
          const analyze = page.locator('#manualAnalyze')
          assert.ok(await analyze.isVisible())
          const box = await analyze.boundingBox()
          assert.ok(box && box.y + box.height <= h + 1, `Analyze on-screen ${lang} ${w}x${h} ${JSON.stringify(box)}`)
          const hit = await page.evaluate(() => {
            const el = document.getElementById('manualAnalyze')
            const r = el.getBoundingClientRect()
            const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            return !!(top && (top === el || el.contains(top)))
          })
          assert.equal(hit, true, `Analyze clickable ${lang} ${w}`)

          await page.evaluate(() => {
            const panel = document.getElementById('resultsPanel')
            panel.classList.add('has-results')
            panel.innerHTML = '<ul><li>29.57 ml</li><li>3.79 L</li><li>220.6 kPa</li></ul>'
          })
          const metrics = await page.evaluate(() => {
            const panel = document.getElementById('resultsPanel')
            const shutter = document.getElementById('shutterBtn')
            const currency = document.getElementById('currencyPairRow')
            const a = panel.getBoundingClientRect()
            const s = shutter?.getBoundingClientRect()
            const c = currency?.getBoundingClientRect()
            const overlaps = (b) =>
              b && !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom)
            return {
              height: a.height,
              lineCount: panel.querySelectorAll('li').length,
              coverShutter: overlaps(s),
              coverCurrency: overlaps(c),
            }
          })
          assert.equal(metrics.lineCount, 3)
          assert.ok(metrics.height >= 72, JSON.stringify(metrics))
          assert.equal(metrics.coverShutter, false, JSON.stringify(metrics))
          await page.close()
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r20-H Playwright OCR harness (honest circle + concrete fractions)',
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
        const rel = urlPath === '/' ? '/tests/r20-ocr-harness.html' : urlPath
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
        await page.goto(`http://127.0.0.1:${port}/tests/r20-ocr-harness.html`, {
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
              { timeout: 260000 },
            )
            .then(async () => JSON.parse(await page.$eval('#out', (el) => el.textContent))),
        ])
        assert.equal(payload.ok, true, JSON.stringify(payload, null, 2))
        assert.ok(payload.circlePassCount >= 1)
        assert.ok(payload.tessdataEval?.decision)
        for (const c of payload.cases || []) {
          if (c.expect?.circle && !c.pass) {
            assert.equal(c.reason, 'ocr_missed_digit', c.label)
          }
          // No softOcr fake passes
          assert.ok(c.reason !== 'ocr_soft_miss', c.label)
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )
})
