import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import http from 'node:http'
import {
  analyzeText,
  normalizeOcrText,
  SPEED_LIMIT_MPH_KMH,
  TARGET_FX_CURRENCIES,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { filterOcrWords, OCR_CHAR_WHITELIST } from '../js/ocr-normalize.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('round14', { concurrency: false }, () => {
test('r14-a1: OCR whitelist includes comma, euro, cents, fractions, dashes', () => {
  for (const ch of [',', ':', '€', '¢', '½', '¼', '¾', '⅓', '⅔', '⅛', '–', '—', '×', '′', '″', '…']) {
    assert.ok(OCR_CHAR_WHITELIST.includes(ch), `missing whitelist char ${ch}`)
  }
})

test('r14-a2: Ib/1b → lb; ml kept distinct from mi', () => {
  assert.equal(normalizeOcrText('$3.99/Ib'), '$3.99/lb')
  assert.equal(normalizeOcrText('5 Ib'), '5 lb')
  assert.equal(normalizeOcrText('10 1b'), '10 lb')
  assert.ok(analyzeText('5 Ib', { srcConfig: 'US' }).some((h) => h.unit === 'lb' && h.value === 5))
  assert.ok(analyzeText('5 mi', { srcConfig: 'US' }).some((h) => h.unit === 'mi'))
  // ml is recognized then filtered as already-metric (no same-value bubble)
  assert.deepEqual(analyzeText('5 ml', { srcConfig: 'US' }), [])
})

test('r14-a3: low-confidence OCR words rejected rather than wrong', () => {
  const bad = filterOcrWords(
    [
      { text: 'xx', confidence: 12, bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } },
      { text: 'yy', confidence: 8, bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } },
    ],
    { minWordConfidence: 40, minMeanConfidence: 48 },
  )
  assert.equal(bad.rejected, true)
  assert.equal(bad.text, '')
})

test('r14-a4: cents, fractions, fr-CA, no cross-line pack merge', () => {
  const usMoney = {
    srcConfig: 'US',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
  }
  assert.ok(analyzeText('99¢', usMoney).some((h) => h.label === '$0.99'))
  assert.ok(analyzeText('79¢/lb', usMoney).some((h) => /\/kg/.test(h.label) && h.value === 0.79))
  assert.ok(analyzeText('2½"', { srcConfig: 'US' }).some((h) => h.unit === 'in' && h.value === 2.5))
  assert.ok(analyzeText('¼ m', { srcConfig: 'US' }).some((h) => h.label === '25 cm'))
  assert.ok(analyzeText('¾ tsp', { srcConfig: 'US' }).some((h) => h.unit === 'tsp' && h.value === 0.75))
  assert.ok(analyzeText('1½ cups', { srcConfig: 'US' }).some((h) => h.unit === 'cup' && h.value === 1.5))

  const fr = analyzeText('2,99 $/lb', {
    srcConfig: 'CA',
    numberLocale: 'fr-CA',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
  })
  assert.ok(fr.some((h) => h.kind === 'price_per_weight' && h.value === 2.99 && /\/kg/.test(h.label)))

  const cross = analyzeText('$3.99/Ib\n2 LB', usMoney)
  assert.ok(cross.some((h) => h.kind === 'price_per_weight' && h.value === 3.99))
  assert.ok(cross.some((h) => h.unit === 'lb' && h.value === 2))
  assert.ok(!cross.some((h) => h.fromPack), 'must not invent pack unit price across newline')
})

test('r14-b1: Limit/Max with weight units not speed; Max 7.5T is tonne', () => {
  assert.ok(analyzeText('Max 7.5T', { srcConfig: 'UK' }).some((h) => h.unit === 'tonne' && h.value === 7.5))
  assert.ok(!analyzeText('Limit 500 g', { srcConfig: 'US' }).some((h) => h.unit === 'speed_limit'))
  assert.ok(!analyzeText('Max 2 kg', { srcConfig: 'UK' }).some((h) => h.unit === 'speed_limit'))
  // R17 A: Limit/Max + unit 必换
  assert.ok(analyzeText('Limit 500 g', { srcConfig: 'US' }).some((h) => h.label === '0.5 kg'))
  assert.ok(analyzeText('Max 2 kg', { srcConfig: 'UK' }).some((h) => h.label === '2 kg'))
  assert.ok(
    analyzeText('Max 30 mph', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'),
  )
  // R16: MAX SPEED / MAXIMUM SPEED → posted-limit table
  assert.ok(
    analyzeText('MAX SPEED 70', { srcConfig: 'UK', manualSrc: 'UK' }).some((h) => h.label === '110 km/h'),
  )
  assert.ok(analyzeText('Max 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('Limit 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
})

test('r14-b2: bare digits are never speed limits (R15); signs still table', () => {
  assert.deepEqual(analyzeText('100', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('500', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('007', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('30', { srcConfig: 'US' }), [])
  assert.deepEqual(analyzeText('5', { srcConfig: 'UK' }), [])
  // R17: free-text red circle / square empty; real plates use LIMIT
  assert.deepEqual(analyzeText('red circle 5', { srcConfig: 'UK' }), [])
  assert.deepEqual(analyzeText('square 10', { srcConfig: 'US' }), [])
  assert.ok(analyzeText('LIMIT 5', { srcConfig: 'UK' }).some((h) => h.label === '8 km/h'))
  assert.ok(analyzeText('Limit 10', { srcConfig: 'US' }).some((h) => h.label === '15 km/h'))
  assert.equal(SPEED_LIMIT_MPH_KMH[5], 8)
  assert.equal(SPEED_LIMIT_MPH_KMH[10], 15)
  assert.equal(SPEED_LIMIT_MPH_KMH[15], 25)
})

test('r14-b3: wind + 0-60 mph stay precise non-negative ranges', () => {
  const wind = analyzeText('Wind 30 mph', { srcConfig: 'US' })
  assert.ok(wind.some((h) => h.unit === 'mph' && /48\.28|48,28/.test(h.label)))
  const accel = analyzeText('0-60 mph', { srcConfig: 'US' })
  assert.ok(accel.some((h) => h.unit === 'mph' && h.isRange && h.valueMin === 0 && h.valueMax === 60))
  assert.ok(!accel.some((h) => h.label.includes('-') && /km\/h/.test(h.label) && h.value < 0))
  assert.ok(accel.some((h) => /0–/.test(h.label) || /0-/.test(h.label)))
})

test('r14-b4: source-currency reverse corpus stays 0 without lock', () => {
  const reverse = [
    'Q 50', 'K 50', 'L 50', 'D 50', 'MT 500', 'Le 10', 'KM 50', 'US$ 10',
    'lei 20', 'page 12', 'Grade 3', '1080p',
  ]
  const off = appEngineOptions({
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    srcConfig: 'US',
  })
  for (const raw of reverse) {
    assert.ok(
      !analyzeText(raw, { ...off, includeCurrencyHits: true }).some((h) => h.kind === 'currency'),
      raw,
    )
  }
  // Locked SGD must not treat foreign US$ as SGD money when longest-prefix disagrees
  const sgd = appEngineOptions({
    sourceCurrencyConfig: 'SGD',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, SGD: 1.3 }, base: 'USD' },
  })
  assert.ok(
    !analyzeText('US$ 10', { ...sgd, includeCurrencyHits: true }).some((h) => h.unit === 'SGD'),
  )
})

test('r14-b6: $5-10 range; 99p/100g and 990 HUF/kg keep suffixes', () => {
  const us = {
    srcConfig: 'US',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
  }
  const range = analyzeText('$5-10', us)
  assert.ok(range.some((h) => h.isRange && h.valueMin === 5 && h.valueMax === 10))
  const uk = {
    srcConfig: 'UK',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    manualSrc: 'UK',
    targetCurrency: 'OFF',
  }
  assert.ok(analyzeText('99p/100g', uk).some((h) => /\/100g/.test(h.label)))
  assert.ok(analyzeText('990 HUF/kg', us).some((h) => /\/kg/.test(h.label) && h.value === 990))
})

test('r14-b5: 320 layout — focal intact + results ≥3 lines + overlay ≥152 (Playwright)', { timeout: 120000 }, async () => {
  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
  assert.match(css, /min-height:\s*152px/)
  assert.match(css, /#resultsPanel\.has-results[\s\S]*min-height:\s*3\.6rem/)
  assert.match(css, /#focalBox[\s\S]*max-width:\s*calc\(100%/)
  let chromium
  try {
    ;({ chromium } = await import('playwright'))
  } catch (err) {
    assert.fail('playwright missing: ' + err)
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=320"/>
<style>${css}
html,body{margin:0;width:320px;height:568px}
body{display:flex;flex-direction:column;background:#0f172a;color:#fff}
#viewport{flex:1;min-height:0;display:flex;flex-direction:column;position:relative}
#stage{position:relative;flex:1;min-height:0}
#focalBox{position:absolute;border:2px solid #38bdf8}
#overlayContainer{position:absolute;left:0;right:0}
#resultsPanel.has-results{display:block;flex-shrink:0;overflow:auto;border-top:1px solid #334155;padding:4px}
footer{flex-shrink:0;padding:6px}
</style></head><body>
<header style="height:48px;flex-shrink:0"></header>
<main id="viewport"><div id="stage" class="relative flex-1">
  <div id="focalBox"></div><div id="overlayContainer"></div>
</div>
<div id="resultsPanel" class="has-results"><ul>
  <li>8 km/h</li><li>3.2 km</li><li>£0.99</li>
</ul></div></main>
<footer><div style="min-height:3.75rem"></div></footer>
</body></html>`
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' })
    res.end(html)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const { port } = server.address()
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 } })
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' })
    const json = await page.evaluate(() => {
      const f = document.getElementById('focalBox').getBoundingClientRect()
      const r = document.getElementById('resultsPanel')
      const lis = [...r.querySelectorAll('li')].map((li) => li.getBoundingClientRect())
      const ov = document.getElementById('overlayContainer').getBoundingClientRect()
      return {
        focalW: f.width,
        focalH: f.height,
        focalRight: f.right,
        resultH: r.getBoundingClientRect().height,
        lineCount: lis.length,
        overlayH: ov.height,
      }
    })
    assert.ok(json.focalRight <= 320 + 1, `focal clipped: ${json.focalRight}`)
    assert.ok(json.focalW > 40 && json.focalH > 40, 'focal box missing')
    assert.equal(json.lineCount, 3)
    assert.ok(json.resultH >= 3 * 11 * 0.9, `results too short for 3 lines: ${json.resultH}`)
    assert.ok(json.overlayH >= 152, `overlay ${json.overlayH} < 152`)
  } finally {
    await browser.close()
    server.close()
  }
})

test('r14-ocr-path: fake camera canvas → Tesseract → analyzeText (clean + degraded)', { timeout: 180000 }, async () => {
  const chromePath = spawnSync('which', ['google-chrome'], { encoding: 'utf8' }).stdout.trim()
  assert.ok(chromePath, 'google-chrome required')
  assert.ok(fs.existsSync(path.join(root, 'assets/models/eng.traineddata.gz')))

  let resolveResult
  const resultPromise = new Promise((resolve) => {
    resolveResult = resolve
  })

  const harness = path.join(root, 'tests/r14-ocr-harness.html')
  fs.writeFileSync(
    harness,
    `<!doctype html>
<html><head><meta charset="utf-8"/><title>r14 ocr</title></head>
<body>
<pre id="out">pending</pre>
<script src="/vendor/tesseract/tesseract.min.js"></script>
<script type="module">
import { recognizeImage, terminateOcr } from '/js/ocr-worker.js'
import { analyzeText } from '/js/engine.js'
import { appEngineOptions } from '/js/app-engine-options.js'

function paintText(text, { blur = 0, fontSize = 64, w = 640, h = 240 } = {}) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  if (blur) ctx.filter = 'blur(' + blur + 'px)'
  ctx.fillStyle = '#000000'
  ctx.font = 'bold ' + fontSize + 'px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2)
  ctx.filter = 'none'
  return c
}

async function report(payload) {
  document.getElementById('out').textContent = JSON.stringify(payload)
  try {
    await fetch('/__result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  } catch (e) { /* ignore */ }
}

async function runCase(label, text, opts, expect) {
  const canvas = paintText(text, opts)
  // Fake camera shutter crop = painted canvas frame
  const ocr = await recognizeImage(canvas)
  const engineOpts = appEngineOptions({
    srcConfig: expect.region || 'US',
    manualSrc: expect.region || 'US',
    lang: 'en-US',
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    text: ocr.text,
  })
  const hits = analyzeText(ocr.text, {
    ...engineOpts,
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
    srcConfig: expect.region || 'US',
    manualSrc: expect.region || 'US',
  })
  return {
    label,
    ocrText: ocr.text,
    rejected: !!ocr.rejected,
    labels: hits.map((h) => h.label),
    units: hits.map((h) => h.unit),
    expect,
  }
}

try {
  const cases = []
  cases.push(await runCase('clean-speed', 'Speed limit 30', { fontSize: 56 }, { region: 'US', label: '50 km/h' }))
  cases.push(await runCase('clean-lb', '5 lb', { fontSize: 72 }, { region: 'US', unit: 'lb' }))
  cases.push(await runCase('clean-miles', '2 miles', { fontSize: 64 }, { region: 'US', label: '3.2 km' }))
  cases.push(await runCase('degraded-noise', '~~~~', { fontSize: 40, blur: 6 }, { region: 'US', allowEmpty: true }))
  await terminateOcr()
  const scored = cases.map((c) => {
    if (c.expect.allowEmpty) {
      const badSpeed = (c.labels || []).some((l) => /km\\/h/.test(l))
      const badMoney = (c.labels || []).some((l) => /^[£$€]/.test(l))
      return { ...c, pass: c.rejected || c.labels.length === 0 || (!badSpeed && !badMoney) }
    }
    if (c.expect.label) return { ...c, pass: (c.labels || []).includes(c.expect.label) }
    if (c.expect.unit) return { ...c, pass: (c.units || []).includes(c.expect.unit) }
    return { ...c, pass: false }
  })
  await report({ ok: scored.every((x) => x.pass), cases: scored })
} catch (err) {
  await report({ ok: false, error: String(err && err.stack || err) })
}
</script>
</body></html>`,
  )

  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
    if (urlPath === '/__result' && req.method === 'POST') {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8')
        res.writeHead(200, { 'Content-Type': 'text/plain' })
        res.end('ok')
        try {
          resolveResult(JSON.parse(raw))
        } catch (e) {
          resolveResult({ ok: false, error: String(e), raw })
        }
      })
      return
    }
    let rel = urlPath === '/' ? '/tests/r14-ocr-harness.html' : urlPath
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
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  const url = `http://127.0.0.1:${port}/tests/r14-ocr-harness.html`
  const userData = fs.mkdtempSync('/tmp/cametric-chrome-r14-ocr-')
  const chromeProc = spawn(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      `--user-data-dir=${userData}`,
      '--window-size=800,600',
      url,
    ],
    { stdio: ['ignore', 'ignore', 'ignore'] },
  )
  let json
  try {
    json = await Promise.race([
      resultPromise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('OCR harness timeout')), 140000),
      ),
    ])
  } finally {
    try {
      chromeProc.kill('SIGKILL')
    } catch {
      /* ignore */
    }
    server.close()
  }
  assert.ok(json, 'no OCR result')
  assert.equal(json.ok, true, JSON.stringify(json, null, 2))
})

test('r14: FX list still 116; R13 low-speed table intact', () => {
  assert.equal(TARGET_FX_CURRENCIES.length, 116)
  assert.equal(SPEED_LIMIT_MPH_KMH[5], 8)
  assert.equal(SPEED_LIMIT_MPH_KMH[70], 110)
})
}) // describe round14
