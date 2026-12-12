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
import { REVERSE_SOURCE_CORPUS, REVERSE_LOCK_SOURCES } from './regression-fix13-16.mjs'
import { REGRESSION_FIX18S } from './regression-fix18s.mjs'
import { MULTILINE_MPH_CORPUS, REGRESSION_FIX19, realAppOpts } from './regression-fix19.mjs'
import { installTestLocation, DEFAULT_TEST_LOCATION } from './playwright-location.mjs'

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
    assert.match(app, /hitBit|ocr_uncertain/)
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
    // R20: no exemptions — locked GTQ/MZN/ZMW still yield no money for short tokens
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
        assert.equal(hits.length, 0, `${code} ${raw} ${JSON.stringify(hits.map((h) => h.label))}`)
      }
    }
  })

  test('r19-G: results ≥3 lines CSS; manual Analyze pointer-events', () => {
    const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
    assert.match(css, /#resultsPanel\.has-results[\s\S]*min-height:\s*(?:4\.85|5\.55|5\.7|5\.85|5\.9|6\.4|7\.25)rem/)
    assert.match(css, /#resultsPanel\.has-results[\s\S]*max-height:\s*(?:min\((?:18|20|22|24|32)vh|6\.\d+rem)/)
    assert.match(css, /#manualPanel[\s\S]*pointer-events:\s*auto/)
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    assert.match(html, /id="manualAnalyze"/)
  })

  test('r19 permanent corpus fix18s + fix19', () => {
    for (const sample of REGRESSION_FIX18S) assertSample(sample)
    for (const sample of REGRESSION_FIX19) assertSample(sample)
  })

    })
