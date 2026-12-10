/**
 * Round 19: fix18b + tbsp/bags + red-circle OCR honesty + uncertain-with-results +
 * reverse FX locks + layout + kill fake passes.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  normalizeOcrText,
  TARGET_FX_CURRENCIES,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { TESSDATA_EVAL } from '../js/ocr-worker.js'
import { REVERSE_SOURCE_CORPUS, REVERSE_LOCK_SOURCES } from './regression-fix13-16.mjs'
import { REGRESSION_FIX18S } from './regression-fix18s.mjs'
import { MULTILINE_MPH_CORPUS, REGRESSION_FIX19, realAppOpts } from './regression-fix19.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

function assertSample(sample) {
  const hits = analyzeText(sample.raw, sample.opts || {})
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
    assert.ok(hits.some((h) => re.test(h.label)), `${sample.id} ${JSON.stringify(hits.map((h) => h.label))}`)
  }
  if (exp.units) {
    for (const u of exp.units) assert.ok(hits.some((h) => h.unit === u), sample.id)
  }
}

describe('round19', { concurrency: false }, () => {
  test('r19 fix18b multiline MPH exact; MAX SPEED kept', () => {
    const hits = analyzeText(MULTILINE_MPH_CORPUS, realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))
    assert.ok(hits.some((h) => h.raw === '35 MPH' && h.label === '56.33 km/h'))
    assert.ok(hits.some((h) => h.raw === '5 MPH' && h.label === '8.05 km/h'))
    assert.ok(hits.some((h) => h.raw === 'MAX SPEED 70' && h.label === '110 km/h'))
  })

  test('r19 UK/CA gal/cups imperial lock; US volumes', () => {
    assert.ok(/18[,.]18/.test(analyzeText('Limit 4 gal', realAppOpts({ srcConfig: 'UK', manualSrc: 'UK' }))[0]?.label || ''))
    assert.ok(/4[,.]55/.test(analyzeText('1 gal', realAppOpts({ srcConfig: 'UK', manualSrc: 'UK' }))[0]?.label || ''))
    assert.equal(analyzeText('MAX 12 cups', realAppOpts({ srcConfig: 'UK', manualSrc: 'UK' }))[0]?.label, '3 L')
    assert.ok(/15[,.]14/.test(analyzeText('Limit 4 gal', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))[0]?.label || ''))
    assert.ok(/2[,.]84/.test(analyzeText('MAX 12 cups', realAppOpts({ srcConfig: 'US', manualSrc: 'US' }))[0]?.label || ''))
  })

  test('r19-A: tbsp converts; bags empty; qt/pt/ft/in/mi', () => {
    const us = realAppOpts({ srcConfig: 'US', manualSrc: 'US' })
    assert.ok(analyzeText('Max 2 tbsp', us).some((h) => /29[,.]57/.test(h.label) && h.unit === 'tbsp'))
    assert.deepEqual(analyzeText('Max 4 bags', us), [])
    assert.ok(!analyzeText('Max 2 tbsp', us).some((h) => h.unit === 'speed_limit'))
    assert.ok(!analyzeText('Max 4 bags', us).some((h) => /km\/h/.test(h.label)))
    assert.ok(analyzeText('Max 2 qt', us).some((h) => h.unit === 'quart'))
    assert.ok(analyzeText('Limit 1 pt', us).some((h) => h.unit === 'pint'))
    assert.ok(analyzeText('Max 6 ft', us).some((h) => h.unit === 'ft'))
    assert.ok(analyzeText('Limit 12 in', us).some((h) => h.unit === 'in'))
    assert.ok(analyzeText('Max 2 mi', us).some((h) => h.unit === 'mi'))
  })

  test('r19-C: Net wt ¢g not money; lumber ×; uncertain UI wiring', () => {
    const money = {
      ...realAppOpts({ srcConfig: 'US', manualSrc: 'US' }),
      includeCurrencyHits: true,
      autoCurrencyRegion: true,
      targetCurrency: 'OFF',
    }
    assert.equal(normalizeOcrText('Net wt 454 ¢g'), 'Net wt 454 g')
    assert.ok(
      !analyzeText(normalizeOcrText('Net wt 454 ¢g'), money).some(
        (h) => h.kind === 'currency' || /^\$/.test(h.label),
      ),
    )
    const lumber = analyzeText(normalizeOcrText('2 × 4 in'), money)
    assert.ok(lumber.some((h) => /5[,.]08/.test(h.label)))
    assert.ok(lumber.some((h) => /10[,.]16/.test(h.label)))
    assert.deepEqual(analyzeText(normalizeOcrText('6 × 330 ml'), money), [])
    const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
    assert.match(app, /ocr\.uncertain/)
    assert.match(app, /hitBit|ocr_uncertain/)
    assert.ok(TESSDATA_EVAL.degradedPhotoSamples?.length >= 5)
  })

  test('r19-E: reverse FX locks (OFF + GTQ/ZMW/HNL/GMD/MZN/SLE/KMF/SGD…)', () => {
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
    // Short token → ISO only when that source is locked; unrelated locks stay silent.
    const tokenHost = { Q: 'GTQ', MT: 'MZN', K: 'ZMW' }
    for (const code of REVERSE_LOCK_SOURCES) {
      const locked = appEngineOptions({
        sourceCurrencyConfig: code,
        currencyConfig: 'USD',
        fxCache: { rates: { USD: 1, [code]: 1.25 }, base: 'USD' },
        manualSrc: 'AUTO',
        lang: 'de',
      })
      for (const raw of ['Q 4', 'MT 59601', 'US$ 99', 'kr 5', '5 Ft tall', 'Q 50', 'K 50']) {
        const hits = analyzeText(raw, { ...locked, includeCurrencyHits: true }).filter(
          (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
        )
        if (/US\$/.test(raw)) {
          assert.ok(!hits.some((h) => h.unit === code), `${code} remapped ${raw}`)
          continue
        }
        if (/Ft tall/i.test(raw) || /^kr\b/i.test(raw)) {
          assert.equal(hits.length, 0, `${code} ${raw}`)
          continue
        }
        const tok = (raw.match(/^([A-Za-z]+)/) || [])[1]
        const host = tokenHost[tok]
        if (host && host === code) {
          // Legitimate locked short-token host (GTQ←Q, MZN←MT, ZMW←K)
          continue
        }
        assert.equal(hits.length, 0, `${code} ${raw} ${JSON.stringify(hits.map((h) => h.label))}`)
      }
    }
  })

  test('r19-G: results ≥3 lines CSS; manual Analyze pointer-events', () => {
    const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
    assert.match(css, /#resultsPanel\.has-results[\s\S]*min-height:\s*4\.85rem/)
    assert.match(css, /#resultsPanel\.has-results[\s\S]*max-height:\s*min\(20vh/)
    assert.match(css, /#manualPanel[\s\S]*pointer-events:\s*auto/)
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    assert.match(html, /id="manualAnalyze"/)
  })

  test('r19 permanent corpus fix18s + fix19', () => {
    for (const sample of REGRESSION_FIX18S) assertSample(sample)
    for (const sample of REGRESSION_FIX19) assertSample(sample)
  })

  test(
    'r19-H Playwright OCR harness (honest red-circle + dual + Net wt)',
    { timeout: 240000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      assert.ok(fs.existsSync(path.join(root, 'tests/r19-ocr-harness.html')))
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
        const rel = urlPath === '/' ? '/tests/r19-ocr-harness.html' : urlPath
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
        await page.goto(`http://127.0.0.1:${port}/tests/r19-ocr-harness.html`, {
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
              { timeout: 200000 },
            )
            .then(async () => JSON.parse(await page.$eval('#out', (el) => el.textContent))),
        ])
        assert.equal(payload.ok, true, JSON.stringify(payload, null, 2))
        assert.ok(payload.dualNumeric)
        assert.ok(payload.circlePassCount >= 1, 'at least one honest red-circle OCR pass')
        assert.ok(payload.tessdataEval?.decision)
        // No fake: every circle miss must be reason=ocr_missed_digit, never painted LIMIT
        for (const c of payload.cases || []) {
          if (c.expect?.circle && !c.pass) {
            assert.equal(c.reason, 'ocr_missed_digit', c.label)
            assert.ok(!/\bLIMIT\b/.test(c.ocrText || ''), c.label + ' invented LIMIT')
          }
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r19-G/E browser: de-DE+ja-JP Analyze clickable 320/390; reverse lock; 3 lines',
    { timeout: 180000 },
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
        for (const [w, h, lang] of [
          [320, 568, 'de'],
          [390, 700, 'ja'],
        ]) {
          const page = await browser.newPage({ viewport: { width: w, height: h } })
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
          await page.locator('#langSelect').selectOption(lang)
          await page.locator('#manualPanel > summary').click()
          const analyze = page.locator('#manualAnalyze')
          assert.ok(await analyze.isVisible())
          const box = await analyze.boundingBox()
          assert.ok(box && box.y + box.height <= h, `Analyze on-screen ${lang} ${w}`)
          // Clickable: elementFromPoint hits the button
          const hit = await page.evaluate(() => {
            const el = document.getElementById('manualAnalyze')
            const r = el.getBoundingClientRect()
            const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            return top === el || el.contains(top)
          })
          assert.equal(hit, true, `Analyze clickable ${lang} ${w}`)

          await page.locator('#manualInput').fill('Max 2 tbsp')
          await page.locator('#srcConfig').selectOption('US')
          await analyze.click()
          await page.waitForFunction(() => document.getElementById('resultsPanel')?.classList.contains('has-results'))
          assert.match(await page.locator('#resultsPanel').innerText(), /29|ml/)

          // Reverse FX: Q 4 with locked EUR must not money
          await page.locator('#sourceCurrencyConfig').selectOption('EUR')
          await page.locator('#currencyConfig').selectOption('USD')
          await page.locator('#manualInput').fill('Q 4')
          await analyze.click()
          await page.waitForTimeout(250)
          const qText = await page.locator('#resultsPanel').innerText().catch(() => '')
          assert.ok(!/\$|€|GTQ/i.test(qText), `Q 4 no money (${lang} ${w}): ${qText}`)

          // 3 full lines height
          await page.evaluate(() => {
            const panel = document.getElementById('resultsPanel')
            panel.classList.add('has-results')
            panel.innerHTML = '<ul><li>29.57 ml</li><li>3.79 L</li><li>220.6 kPa</li></ul>'
          })
          const metrics = await page.evaluate(() => {
            const panel = document.getElementById('resultsPanel')
            const lis = [...panel.querySelectorAll('li')]
            return {
              height: panel.getBoundingClientRect().height,
              lineCount: lis.length,
              firstLine: lis[0]?.getBoundingClientRect().height || 0,
            }
          })
          assert.equal(metrics.lineCount, 3)
          assert.ok(metrics.height >= 60, JSON.stringify(metrics))
          await page.close()
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )
})
