import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  isUscaukContext,
  resolveIndustryAndOccasion,
  shouldUseSpeedLimitTable,
  SPEED_LIMIT_MPH_KMH,
  TARGET_FX_CURRENCIES,
} from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { ocrSanityCheck, normalizeOcrText } from '../js/ocr-normalize.js'
import { REGRESSION_FIX13_16, REVERSE_SOURCE_CORPUS } from './regression-fix13-16.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

function outside(lang) {
  return appEngineOptions({
    lang,
    manualSrc: 'AUTO',
    srcConfig: 'US',
    industryMode: 'baking',
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
  })
}

function usca(region = 'US') {
  return appEngineOptions({
    lang: 'en',
    manualSrc: region,
    srcConfig: region,
    industryMode: 'auto',
    sourceCurrencyConfig: 'OFF',
    currencyConfig: 'OFF',
  })
}

describe('round16', { concurrency: false }, () => {
  test('r16-1: Limit/Max + unit/per/each/pack/customer/household ≠ speed', () => {
    const us = usca('US')
    for (const raw of [
      'Limit 5 each',
      'Max 10 per pack',
      'Limit 2 items',
      'Max 3 customer',
      'Max 4 household',
      'Limit 500 g',
      'Max 2 kg',
    ]) {
      assert.deepEqual(
        analyzeText(raw, us).filter((h) => h.unit === 'speed_limit' || /km\/h/.test(h.label)),
        [],
        raw,
      )
    }
  })

  test('r16-2: already km/h not reconverted; MPH plate + MAX SPEED table; Car max precise', () => {
    const us = usca('US')
    assert.deepEqual(analyzeText('50 km/h', us), [])
    assert.ok(analyzeText('30 MPH', us).some((h) => h.label === '50 km/h'))
    assert.ok(analyzeText('MAX SPEED 70', us).some((h) => h.label === '110 km/h'))
    const car = analyzeText('Car Max 120 mph', us)
    assert.ok(car.some((h) => h.unit === 'mph' && /193/.test(h.label)))
    assert.ok(!car.some((h) => h.unit === 'speed_limit'))
    // R17: free-text red circle empty; LIMIT plate still tables
    assert.deepEqual(analyzeText('red circle 5"', { srcConfig: 'UK', manualSrc: 'UK' }), [])
    assert.ok(analyzeText('LIMIT 5', { srcConfig: 'UK', manualSrc: 'UK' }).some((h) => h.label === '8 km/h'))
  })

  test('r16-3: OCR word confidence into sanity; ×ml≠mi; fractions; de/fr 2.500', () => {
    assert.ok(
      ocrSanityCheck('zz', null, { wordConfidence: 10, lang: 'en' }).reject,
    )
    assert.equal(normalizeOcrText('×330ml').includes('mi'), false)
    assert.deepEqual(analyzeText('×330ml', usca('US')), [])
    assert.ok(analyzeText("5'10\"", usca('US')).some((h) => /1\.78|1,78/.test(h.label)))
    assert.ok(
      analyzeText('2.500 lb', { srcConfig: 'US', lang: 'de', numberLocale: 'de', manualSrc: 'AUTO' }).some(
        (h) => /1134|1\.134|1 134|1,134/.test(h.label.replace(/\s/g, '')),
      ),
    )
    assert.deepEqual(
      analyzeText('2.500 lb', { srcConfig: 'US', lang: 'en', numberLocale: 'en', manualSrc: 'US' }),
      [],
    )
  })

  test('r16-4: source-currency reverse list 0 on real app path (locked + OFF)', () => {
    assert.equal(TARGET_FX_CURRENCIES.length, 116)
    // Real app outside USCAUK / OFF source: short tokens and foreign US$ stay 0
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
    for (const code of ['EUR', 'JPY', 'SGD', 'AUD', 'CHF']) {
      const locked = appEngineOptions({
        sourceCurrencyConfig: code,
        currencyConfig: 'USD',
        fxCache: { rates: { USD: 1, [code]: 1.1 }, base: 'USD' },
        manualSrc: 'AUTO',
        lang: 'de',
      })
      for (const raw of REVERSE_SOURCE_CORPUS) {
        if (/US\$/.test(raw)) {
          // Explicit US$ may remain USD — must not remap to the locked source
          assert.ok(
            !analyzeText(raw, { ...locked, includeCurrencyHits: true }).some((h) => h.unit === code),
            `${code} remapped ${raw}`,
          )
          continue
        }
        assert.ok(
          !analyzeText(raw, { ...locked, includeCurrencyHits: true }).some(
            (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
          ),
          `${code} ${raw}`,
        )
      }
    }
  })

  test('r16-5: CSS 320 results scroll; no shutter cover', () => {
    const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
    assert.match(css, /#resultsPanel\.has-results[\s\S]*max-height:\s*(?:min\(|(?:20|22|28)vh)/)
    assert.match(css, /#resultsPanel\.has-results[\s\S]*overflow-y:\s*auto/)
    assert.match(css, /footer[\s\S]*z-index:\s*30/)
  })

  test('r16-no-occasion: outside US/CA/UK hide industry; ignore prefs; explicit imperial only', () => {
    for (const lang of ['de', 'fr', 'ja', 'zh', 'en-AU']) {
      const opts = outside(lang)
      assert.equal(isUscaukContext(opts), false, lang)
      assert.equal(opts.hideIndustryUi, true, lang)
      assert.equal(opts.industryMode, 'off', lang)
      assert.equal(opts.occasion, null, lang)
      // Even if caller passes baking, engine ignores outside USCAUK
      const forced = resolveIndustryAndOccasion({ ...opts, industryMode: 'baking' })
      assert.equal(forced.industryMode, 'off')
      assert.equal(forced.hideIndustryUi, true)

      assert.ok(analyzeText('12 oz', opts).some((h) => h.unit === 'oz'))
      assert.ok(analyzeText('12 fl oz', opts).some((h) => h.unit === 'fl_oz'))
      assert.ok(analyzeText('1 gal', opts).some((h) => /3[,.]79/.test(h.label)))
      assert.ok(analyzeText('30 mph', opts).some((h) => h.unit === 'mph' && /48/.test(h.label)))
      assert.deepEqual(analyzeText('350', opts), [])
      assert.deepEqual(analyzeText('Bake at 350', opts), [])
      assert.deepEqual(analyzeText('Speed limit 30', opts), [])
      assert.deepEqual(analyzeText('Max 30', opts), [])
      assert.ok(!shouldUseSpeedLimitTable('30 MPH', { unit: 'mph' }, opts))
    }
    const us = usca('US')
    assert.equal(isUscaukContext(us), true)
    assert.equal(us.hideIndustryUi, false)
    assert.ok(analyzeText('30 MPH', us).some((h) => h.label === '50 km/h'))
  })

  test('r16-html: industryControls wrapper present for show/hide', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    assert.match(html, /id="industryControls"/)
    assert.match(html, /id="industryMode"/)
  })

  test('r16 permanent regression corpus fix13–16', () => {
    assert.ok(REGRESSION_FIX13_16.length >= 40)
    for (const sample of REGRESSION_FIX13_16) {
      const opts = { manualSrc: sample.opts?.srcConfig || 'US', ...(sample.opts || {}) }
      // Ensure USCAUK gate for US/UK/CA samples unless lang forces outside
      if (!opts.manualSrc && opts.srcConfig) opts.manualSrc = opts.srcConfig
      if (!opts.lang && ['US', 'UK', 'CA'].includes(String(opts.srcConfig || '').toUpperCase())) {
        opts.lang = 'en'
      }
      const hits = analyzeText(sample.raw, opts)
      const exp = sample.expect
      if (exp.empty) {
        assert.deepEqual(hits, [], sample.id + ' ' + sample.raw)
        continue
      }
      if (exp.noCurrency) {
        assert.ok(
          !hits.some((h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per')),
          sample.id,
        )
        continue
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
  })

  test('r16-320-layout-playwright: results do not cover shutter (no dump-dom)', { timeout: 120000 }, async () => {
    let chromium
    try {
      ;({ chromium } = await import('playwright'))
    } catch (err) {
      assert.fail('playwright missing: ' + err)
    }
    const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
    const pageHtml = `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=320"/>
<style>${css}
html,body{margin:0;width:320px;height:568px}
body{display:flex;flex-direction:column;background:#0f172a;color:#fff}
#viewport{flex:1;min-height:0;display:flex;flex-direction:column;position:relative}
#stage{position:relative;flex:1;min-height:0}
#focalBox{position:absolute;border:2px solid #38bdf8}
#overlayContainer{position:absolute;left:0;right:0}
#resultsPanel.has-results{display:block;flex-shrink:0;border-top:1px solid #334155;padding:4px}
footer{flex-shrink:0;padding:6px;position:relative;z-index:30;background:#020617}
#shutterBtn{width:56px;height:56px;border-radius:999px;background:#fff;margin:0 auto;display:block}
#currencyPairRow{min-height:2rem}
</style></head><body>
<header style="height:48px;flex-shrink:0"></header>
<main id="viewport"><div id="stage" class="relative flex-1">
  <div id="focalBox"></div><div id="overlayContainer"></div>
</div>
<div id="resultsPanel" class="has-results"><ul>
  <li>8 km/h</li><li>3.2 km</li><li>£0.99</li><li>1,134 kg</li><li>473 ml</li>
</ul></div></main>
<footer><div style="min-height:3.75rem"><button id="shutterBtn" type="button"></button></div>
<div id="currencyPairRow">from → to</div></footer>
</body></html>`

    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html' })
      res.end(pageHtml)
    })
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    const { port } = server.address()
    const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 568 } })
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' })
      const metrics = await page.evaluate(() => {
        const shutter = document.getElementById('shutterBtn').getBoundingClientRect()
        const currency = document.getElementById('currencyPairRow').getBoundingClientRect()
        const results = document.getElementById('resultsPanel').getBoundingClientRect()
        const ov = document.getElementById('overlayContainer').getBoundingClientRect()
        const overlap = (a, b) => !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right)
        return {
          overlayH: ov.height,
          resultH: results.height,
          shutterTop: shutter.top,
          resultsBottom: results.bottom,
          coversShutter: overlap(results, shutter),
          coversCurrency: overlap(results, currency),
        }
      })
      assert.ok(metrics.overlayH >= 152, 'overlay ' + metrics.overlayH)
      assert.ok(metrics.resultH > 0)
      assert.equal(metrics.coversShutter, false, JSON.stringify(metrics))
      assert.equal(metrics.coversCurrency, false, JSON.stringify(metrics))
      assert.ok(metrics.resultsBottom <= metrics.shutterTop + 1, JSON.stringify(metrics))
    } finally {
      await browser.close()
      server.close()
    }
  })

  test('r16: low-speed table + FX 116 intact', () => {
    assert.equal(SPEED_LIMIT_MPH_KMH[5], 8)
    assert.equal(SPEED_LIMIT_MPH_KMH[15], 25)
    assert.equal(TARGET_FX_CURRENCIES.length, 116)
  })
})
