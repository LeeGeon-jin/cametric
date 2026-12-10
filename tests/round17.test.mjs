/**
 * Round 17: Limit/Max+unit, LIMIT case, Max speed precise, red-circle layout-only,
 * OCR confidence/dual, de/fr lang, reverse FX 0, 外区 6′/℉/acre, manual panel + 320,
 * degraded OCR dual numeric on real app asset paths.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  isUscaukContext,
  shouldUseSpeedLimitTable,
  ocrSanityCheck,
  normalizeOcrText,
  TARGET_FX_CURRENCIES,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { TESSDATA_EVAL, resolveOcrTessLang } from '../js/ocr-worker.js'
import {
  REGRESSION_FIX13_16,
  REVERSE_SOURCE_CORPUS,
} from './regression-fix13-16.mjs'
import { REGRESSION_FIX17 } from './regression-fix17.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

function usca(region) {
  return { srcConfig: region, manualSrc: region, lang: 'en' }
}

function outside(lang) {
  return appEngineOptions({ lang, manualSrc: 'AUTO', srcConfig: 'US' })
}

function assertCorpusSample(sample) {
  const opts = { manualSrc: sample.opts?.srcConfig || 'US', ...(sample.opts || {}) }
  if (!opts.manualSrc && opts.srcConfig) opts.manualSrc = opts.srcConfig
  if (!opts.lang && ['US', 'UK', 'CA'].includes(String(opts.srcConfig || '').toUpperCase())) {
    opts.lang = 'en'
  }
  const hits = analyzeText(sample.raw, opts)
  const exp = sample.expect
  if (exp.empty) {
    assert.deepEqual(hits, [], sample.id + ' ' + sample.raw)
    return
  }
  if (exp.noCurrency) {
    assert.ok(
      !hits.some((h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per')),
      sample.id,
    )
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
      `${sample.id} ${sample.raw} → ${JSON.stringify(hits.map((h) => h.label))}`,
    )
  }
  if (exp.units) {
    for (const u of exp.units) {
      assert.ok(hits.some((h) => h.unit === u), `${sample.id} unit ${u}`)
    }
  }
  if (exp.value != null && exp.unit) {
    assert.ok(
      hits.some((h) => h.unit === exp.unit && h.value === exp.value),
      `${sample.id} value`,
    )
  }
}

describe('round17', { concurrency: false }, () => {
  test('r17-A: Limit/Max + imperial; metric g/kg suppressed (R18)', () => {
    const us = usca('US')
    assert.deepEqual(analyzeText('Limit 500 g', us), [])
    assert.deepEqual(analyzeText('Max 2 kg', usca('UK')), [])
    assert.ok(analyzeText('Limit 5 lb', us).some((h) => /2\.27/.test(h.label)))
    assert.ok(!analyzeText('Limit 500 g', us).some((h) => h.unit === 'speed_limit'))
    const de = outside('de')
    assert.ok(analyzeText('12 oz', de).some((h) => h.unit === 'oz'))
    assert.ok(analyzeText('Limit 5 lb', de).some((h) => h.unit === 'lb'))
  })

  test('r17-B: LIMIT 25; Max speed precise; red-circle text empty', () => {
    const us = usca('US')
    assert.ok(analyzeText('LIMIT 25', us).some((h) => h.label === '40 km/h'))
    assert.ok(analyzeText('Limit 25', us).some((h) => h.label === '40 km/h'))
    const maxSp = analyzeText('Max speed 70', us)
    assert.ok(maxSp.some((h) => h.unit === 'mph' && /112/.test(h.label)))
    assert.ok(!maxSp.some((h) => h.unit === 'speed_limit'))
    assert.ok(!shouldUseSpeedLimitTable('Max speed 70', { unit: 'mph' }, us))
    assert.ok(analyzeText('MAX SPEED 70', us).some((h) => h.label === '110 km/h'))
    assert.ok(analyzeText('MAXIMUM SPEED 70', us).some((h) => h.label === '110 km/h'))
    assert.deepEqual(analyzeText('red circle 5', usca('UK')), [])
    assert.deepEqual(analyzeText('square 10', us), [])
  })

  test('r17-C: OCR reject/uncertain; confidence; tessdata_best eval note', () => {
    assert.ok(ocrSanityCheck('zz', null, { wordConfidence: 10, lang: 'en' }).reject)
    assert.ok(TESSDATA_EVAL.decision)
    assert.match(TESSDATA_EVAL.before, /packaged|LSTM|raw/i)
    assert.match(TESSDATA_EVAL.after, /preprocess/i)
    assert.match(String(TESSDATA_EVAL.tessdata_best), /not shipped|evaluated/i)
    assert.equal(normalizeOcrText('72℉'), '72°F')
    assert.equal(normalizeOcrText('6′'), "6'")
  })

  test('r17-D: de/fr OCR lang mapping + number locale', () => {
    assert.equal(resolveOcrTessLang('de').tess, 'eng')
    assert.equal(resolveOcrTessLang('de').locale, 'de')
    assert.equal(resolveOcrTessLang('fr-FR').locale, 'fr')
    assert.ok(
      analyzeText('2.500 lb', {
        srcConfig: 'US',
        lang: 'de',
        numberLocale: 'de',
        manualSrc: 'AUTO',
      }).some((h) => /1134|1\.134|1 134|1,134/.test(h.label.replace(/\s/g, ''))),
    )
    assert.ok(
      analyzeText('2.500 lb', {
        srcConfig: 'US',
        lang: 'fr',
        numberLocale: 'fr',
        manualSrc: 'AUTO',
      }).some((h) => /1134|1\.134|1 134|1,134/.test(h.label.replace(/\s/g, ''))),
    )
  })

  test('r17-E: reverse source currency 0 on real app path', () => {
    assert.equal(TARGET_FX_CURRENCIES.length, 116)
    const off = appEngineOptions({
      sourceCurrencyConfig: 'OFF',
      currencyConfig: 'OFF',
      srcConfig: 'US',
      manualSrc: 'AUTO',
      lang: 'de',
    })
    for (const raw of REVERSE_SOURCE_CORPUS) {
      assert.ok(
        !analyzeText(raw, { ...off, includeCurrencyHits: true }).some(
          (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
        ),
        'OFF ' + raw,
      )
    }
  })

  test('r17-F: 外区 6′ / ℉ / acre', () => {
    for (const lang of ['de', 'fr', 'ja', 'zh']) {
      const opts = outside(lang)
      assert.equal(isUscaukContext(opts), false, lang)
      assert.ok(analyzeText("6'", opts).some((h) => h.unit === 'ft'), lang + " 6'")
      assert.ok(analyzeText('6′', opts).some((h) => h.unit === 'ft'), lang + ' 6′')
      assert.ok(analyzeText('72℉', opts).some((h) => h.unit === 'fahrenheit'), lang + ' ℉')
      assert.ok(analyzeText('1 acre', opts).some((h) => h.unit === 'acre'), lang + ' acre')
    }
  })

  test('r17-G: manual OCR panel visible in index.html + CSS 320', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    assert.match(html, /id="manualPanel"/)
    assert.match(html, /id="manualInput"/)
    assert.match(html, /id="manualAnalyze"/)
    const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
    assert.match(css, /#manualPanel[\s\S]*visibility:\s*visible/)
    assert.match(css, /#resultsPanel\.has-results[\s\S]*max-height:\s*(?:min\(|(?:20|22|28)vh)/)
    assert.match(css, /#resultsPanel\.has-results[\s\S]*min-height:\s*(?:3\.6|4\.85)rem/)
  })

  test('r17 permanent corpus fix13–17 every sample', () => {
    assert.ok(REGRESSION_FIX13_16.length >= 40)
    assert.ok(REGRESSION_FIX17.length >= 10)
    for (const sample of REGRESSION_FIX13_16) assertCorpusSample(sample)
    for (const sample of REGRESSION_FIX17) assertCorpusSample(sample)
  })

  test(
    'r17-H: degraded OCR dual numeric + real index.html assets (no dump-dom)',
    { timeout: 180000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }

      // Prove harness + app share real asset paths from index.html
      const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
      assert.match(indexHtml, /vendor\/tesseract\/tesseract\.min\.js/)
      assert.match(indexHtml, /js\/app\.js/)
      assert.ok(fs.existsSync(path.join(root, 'tests/r17-ocr-harness.html')))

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
            res.writeHead(200, { 'Content-Type': 'text/plain' })
            res.end('ok')
            try {
              resolveResult(JSON.parse(Buffer.concat(chunks).toString('utf8')))
            } catch (e) {
              resolveResult({ ok: false, error: String(e) })
            }
          })
          return
        }
        const rel = urlPath === '/' ? '/tests/r17-ocr-harness.html' : urlPath
        const file = path.join(root, rel.replace(/^\//, ''))
        if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.writeHead(404)
          res.end('missing ' + rel)
          return
        }
        const ext = path.extname(file)
        const types = {
          '.html': 'text/html',
          '.js': 'text/javascript',
          '.mjs': 'text/javascript',
          '.css': 'text/css',
          '.wasm': 'application/wasm',
          '.gz': 'application/gzip',
          '.json': 'application/json',
        }
        res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' })
        fs.createReadStream(file).pipe(res)
      })

      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({ headless: true })
      try {
        const page = await browser.newPage()
        await page.goto(`http://127.0.0.1:${port}/tests/r17-ocr-harness.html`, {
          waitUntil: 'networkidle',
          timeout: 120000,
        })
        const payload = await Promise.race([
          resultPromise,
          page.waitForFunction(() => {
            const t = document.getElementById('out')?.textContent || ''
            return t && t !== 'pending' && t.startsWith('{')
          }, null, { timeout: 150000 }).then(async () => {
            return JSON.parse(await page.$eval('#out', (el) => el.textContent))
          }),
        ])
        assert.equal(payload.ok, true, JSON.stringify(payload, null, 2))
        assert.equal(payload.dual, true)
        assert.equal(payload.dualNumeric, true)
        assert.equal(payload.tessOk, true)
        assert.ok(payload.tessdataEval?.decision)
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r17-G-layout-playwright: real index.html manual panel + 320≥3 rows clear shutter',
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
        const page = await browser.newPage({ viewport: { width: 320, height: 568 } })
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 60000 })
        // Stub getUserMedia so app boots without camera permission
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
        await page.reload({ waitUntil: 'networkidle', timeout: 60000 })

        const manual = page.locator('#manualPanel')
        await assert.ok(await manual.count())
        const box = await manual.boundingBox()
        assert.ok(box && box.width > 0 && box.height > 0, 'manualPanel visible at 320')

        // Inject ≥3 result rows and assert shutter not covered
        await page.evaluate(() => {
          const panel = document.getElementById('resultsPanel')
          if (!panel) return
          panel.classList.remove('hidden')
          panel.classList.add('has-results')
          panel.innerHTML =
            '<ul><li>8 km/h</li><li>3.2 km</li><li>£0.99</li><li>1,134 kg</li><li>473 ml</li></ul>'
        })
        const overlap = await page.evaluate(() => {
          const shutter = document.getElementById('shutterBtn')
          const panel = document.getElementById('resultsPanel')
          if (!shutter || !panel) return { ok: false, reason: 'missing' }
          const a = shutter.getBoundingClientRect()
          const b = panel.getBoundingClientRect()
          const hit = !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom)
          return {
            ok: !hit,
            shutter: { top: a.top, bottom: a.bottom },
            panel: { top: b.top, bottom: b.bottom, height: b.height },
          }
        })
        assert.equal(overlap.ok, true, JSON.stringify(overlap))
        assert.ok(overlap.panel.height >= 40, '≥3 compact rows height')
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )
})
