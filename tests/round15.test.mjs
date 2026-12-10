import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  normalizeOcrText,
  ocrSanityCheck,
  SPEED_LIMIT_MPH_KMH,
  TARGET_FX_CURRENCIES,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { filterOcrWords, looksLikeMeasurement } from '../js/ocr-normalize.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('round15', { concurrency: false }, () => {
test('r15-1: OCR sanity rejects eu-thousands lookalikes, absurd inches, × mi', () => {
  assert.equal(analyzeText('2.500 lb', { srcConfig: 'US' }).length, 0)
  assert.equal(analyzeText('215"', { srcConfig: 'US' }).length, 0)
  assert.equal(analyzeText('510"', { srcConfig: 'US' }).length, 0)
  assert.ok(ocrSanityCheck('2.500 lb', { raw: '2.500 lb', unit: 'lb', value: 2.5 }).reject)
  assert.ok(ocrSanityCheck('215"', { raw: '215"', unit: 'in', value: 215 }).reject)
  // Fractions / primes still parse when sane
  assert.ok(analyzeText('2½"', { srcConfig: 'US' }).some((h) => h.value === 2.5))
  assert.ok(analyzeText('1½ cups', { srcConfig: 'US' }).some((h) => h.value === 1.5))
})

test('r15-2: speed table only for signs; weather/walk/max speed precise', () => {
  assert.ok(analyzeText('Speed limit 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('Max 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('Limit 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('MAXIMUM 70', { srcConfig: 'UK' }).some((h) => h.label === '110 km/h'))
  assert.ok(analyzeText('30 mph zone', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('LIMIT 5', { srcConfig: 'UK' }).some((h) => h.label === '8 km/h'))
  assert.deepEqual(analyzeText('red circle 5', { srcConfig: 'UK' }), [])

  for (const raw of ['Gusts 40 mph', 'Winds 25 mph', 'Walk 3 mph', 'Hurricane 120 mph']) {
    const hits = analyzeText(raw, { srcConfig: 'US', manualSrc: 'US' })
    assert.ok(
      hits.some((h) => h.unit === 'mph'),
      raw + ' should stay precise mph: ' + JSON.stringify(hits.map((h) => h.label)),
    )
    assert.ok(!hits.some((h) => h.unit === 'speed_limit'), raw)
  }
  // R16: Car max precise; road MAX SPEED + bare N mph use table
  assert.ok(
    analyzeText('Car Max 70 mph', { srcConfig: 'US', manualSrc: 'US' }).some((h) => h.unit === 'mph'),
  )
  assert.ok(analyzeText('MAX SPEED 70', { srcConfig: 'US', manualSrc: 'US' }).some((h) => h.label === '110 km/h'))
  assert.ok(analyzeText('30 mph', { srcConfig: 'US', manualSrc: 'US' }).some((h) => h.label === '50 km/h'))
})

test('r15-3: restore bare Max/Limit; units after Max/Limit skipped', () => {
  assert.ok(analyzeText('Max 30', { srcConfig: 'US' }).some((h) => h.label === '50 km/h'))
  assert.ok(analyzeText('Limit 55', { srcConfig: 'US' }).some((h) => h.label === '90 km/h'))
  assert.ok(analyzeText('Max 7.5T', { srcConfig: 'UK' }).some((h) => h.unit === 'tonne'))
  // R17 A: Limit/Max + unit convert (not empty, not speed)
  assert.ok(analyzeText('Limit 500 g', { srcConfig: 'US' }).some((h) => h.label === '0.5 kg'))
  assert.ok(analyzeText('Max 2 kg', { srcConfig: 'UK' }).some((h) => h.label === '2 kg'))
})

test('r15-4: bare numbers never speed limits', () => {
  for (const raw of ['5', '10', '15', '30', '70', '100', '500', '007']) {
    assert.deepEqual(analyzeText(raw, { srcConfig: 'US' }), [], raw)
    assert.deepEqual(analyzeText(raw, { srcConfig: 'UK' }), [], raw)
  }
})

test('r15-5: source-currency reverse corpus 0 without price context', () => {
  const reverse = [
    'Q 50', 'K 50', 'L 50', 'D 50', 'MT 500', 'Le 10', 'KM 50', 'US$ 10',
    'lei 20', 'kr 50', '50 kr', 'P 50', 'Sr 10', 'Rs 500', 'Ft 100', '100 Ft',
    'km 5', 'page 12', 'Grade 3', '1080p', 'zip MT 10001',
  ]
  const off = appEngineOptions({
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
    srcConfig: 'US',
  })
  for (const raw of reverse) {
    assert.ok(
      !analyzeText(raw, { ...off, includeCurrencyHits: true }).some(
        (h) => h.kind === 'currency' || h.kind === 'price_per_metric' || h.kind === 'price_per_weight',
      ),
      'reverse hit: ' + raw,
    )
  }
  const sgd = appEngineOptions({
    sourceCurrencyConfig: 'SGD',
    currencyConfig: 'USD',
    fxCache: { rates: { USD: 1, SGD: 1.3 }, base: 'USD' },
  })
  assert.ok(!analyzeText('US$ 10', { ...sgd, includeCurrencyHits: true }).some((h) => h.unit === 'SGD'))
})

test('r15-6: 2,99 $/lb, 12 Ibs, 6’2”, 12 OZ', () => {
  assert.equal(normalizeOcrText('12 Ibs'), '12 lb')
  assert.equal(normalizeOcrText('12 OZ'), '12 oz')
  assert.ok(analyzeText('12 Ibs', { srcConfig: 'US' }).some((h) => h.unit === 'lb' && h.value === 12))
  assert.ok(analyzeText('12 OZ', { srcConfig: 'US' }).some((h) => h.unit === 'oz' && h.value === 12))
  assert.ok(
    analyzeText('6\u2019 2\u201d', { srcConfig: 'US' }).some((h) => h.unit === 'height_in' && h.value === 74),
  )
  assert.ok(
    analyzeText("6'2\"", { srcConfig: 'US' }).some((h) => h.unit === 'height_in' && h.value === 74),
  )
  const fr = analyzeText('2,99 $/lb', {
    srcConfig: 'CA',
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
  })
  assert.ok(fr.some((h) => h.kind === 'price_per_weight' && h.value === 2.99))
})

test('r15-ocr-playwright: degraded vs clean camera frames (before/after)', { timeout: 240000 }, async () => {
  let chromium
  try {
    ;({ chromium } = await import('playwright'))
  } catch (err) {
    assert.fail(
      'playwright package missing — run `npm install` (playwright is a dependency) / `npm test` runs scripts/ensure-playwright.mjs first. ' +
        String(err?.message || err),
    )
  }
  assert.ok(fs.existsSync(path.join(root, 'assets/models/eng.traineddata.gz')))

  let resolveResult
  const resultPromise = new Promise((resolve) => {
    resolveResult = resolve
  })

  const harness = path.join(root, 'tests/r15-ocr-harness.html')
  fs.writeFileSync(
    harness,
    `<!doctype html>
<html><head><meta charset="utf-8"/><title>r15 ocr</title></head>
<body>
<pre id="out">pending</pre>
<script src="/vendor/tesseract/tesseract.min.js"></script>
<script type="module">
import { recognizeImage, terminateOcr, preprocessOcrCanvas } from '/js/ocr-worker.js'
import { analyzeText } from '/js/engine.js'
import { appEngineOptions } from '/js/app-engine-options.js'

function paintText(text, { blur = 0, fontSize = 56, w = 720, h = 240, noise = false } = {}) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#f3f3f3'
  ctx.fillRect(0, 0, w, h)
  if (noise) {
    const img = ctx.getImageData(0, 0, w, h)
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() * 40) | 0
      img.data[i] = img.data[i+1] = img.data[i+2] = 220 + (n % 30)
    }
    ctx.putImageData(img, 0, 0)
  }
  if (blur) ctx.filter = 'blur(' + blur + 'px)'
  ctx.fillStyle = '#111'
  ctx.font = 'bold ' + fontSize + 'px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2)
  ctx.filter = 'none'
  return c
}

async function run(label, text, paintOpts, expect) {
  const canvas = paintText(text, paintOpts)
  const ocr = await recognizeImage(canvas)
  const hits = analyzeText(ocr.text, {
    ...appEngineOptions({
      srcConfig: expect.region || 'US',
      manualSrc: expect.region || 'US',
      lang: 'en-US',
      sourceCurrencyConfig: 'OFF',
      currencyConfig: 'OFF',
      text: ocr.text,
    }),
    includeCurrencyHits: true,
    autoCurrencyRegion: true,
    targetCurrency: 'OFF',
    srcConfig: expect.region || 'US',
    manualSrc: expect.region || 'US',
  })
  return {
    label,
    ocrText: ocr.text,
    beforeText: ocr.beforeText || null,
    afterText: ocr.afterText || null,
    preprocess: !!ocr.preprocess,
    rejected: !!ocr.rejected,
    uncertain: !!ocr.uncertain,
    labels: hits.map((h) => h.label),
    units: hits.map((h) => h.unit),
    expect,
  }
}

try {
  const cases = []
  cases.push(await run('clean-limit', 'Speed limit 30', { fontSize: 52 }, { region: 'US', label: '50 km/h' }))
  cases.push(await run('clean-ibs', '12 Ibs', { fontSize: 64 }, { region: 'US', unit: 'lb' }))
  cases.push(await run('clean-oz', '12 OZ', { fontSize: 64 }, { region: 'US', unit: 'oz' }))
  // Degraded: blur+noise — must not invent silent wrong speed/money; prefer empty/uncertain
  cases.push(await run('degraded-junk', '####', { fontSize: 40, blur: 5, noise: true }, { region: 'US', allowEmpty: true }))
  await terminateOcr()
  const scored = cases.map((c) => {
    if (c.expect.allowEmpty) {
      const bad = (c.labels || []).some((l) => /km\\/h/.test(l) || /^[£$€]/.test(l))
      return { ...c, pass: c.rejected || c.uncertain || c.labels.length === 0 || !bad }
    }
    if (c.expect.label) return { ...c, pass: (c.labels || []).includes(c.expect.label) }
    if (c.expect.unit) return { ...c, pass: (c.units || []).includes(c.expect.unit) }
    return { ...c, pass: false }
  })
  // Dual-pass evidence: at least one case recorded before/after texts
  const dual = scored.some((c) => c.beforeText != null || c.afterText != null)
  const payload = { ok: scored.every((x) => x.pass) && dual, dual, cases: scored }
  document.getElementById('out').textContent = JSON.stringify(payload)
  await fetch('/__result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
} catch (err) {
  const payload = { ok: false, error: String(err && err.stack || err) }
  document.getElementById('out').textContent = JSON.stringify(payload)
  await fetch('/__result', { method: 'POST', body: JSON.stringify(payload) })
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
    const rel = urlPath === '/' ? '/tests/r15-ocr-harness.html' : urlPath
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
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
  let json
  try {
    const page = await browser.newPage()
    await page.goto(`http://127.0.0.1:${port}/tests/r15-ocr-harness.html`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    })
    json = await Promise.race([
      resultPromise,
      page.waitForFunction(() => {
        const t = document.getElementById('out')?.textContent || ''
        return t && t !== 'pending'
      }, { timeout: 180000 }).then(async () => {
        const t = await page.textContent('#out')
        return JSON.parse(t)
      }),
    ])
  } finally {
    await browser.close()
    server.close()
  }
  assert.ok(json, 'no playwright OCR result')
  assert.equal(json.ok, true, JSON.stringify(json, null, 2))
  assert.ok(json.dual, 'expected before/after dual-pass fields')
})

test('r15: FX 116 + low-speed table intact', () => {
  assert.equal(TARGET_FX_CURRENCIES.length, 116)
  assert.equal(SPEED_LIMIT_MPH_KMH[5], 8)
  assert.equal(SPEED_LIMIT_MPH_KMH[15], 25)
  assert.ok(looksLikeMeasurement('Speed limit 30'))
  assert.ok(filterOcrWords([{ text: 'zz', confidence: 5 }]).rejected)
})
}) // describe
