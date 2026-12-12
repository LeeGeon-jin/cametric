/**
 * Round 18: suppress metric same-value bubbles; Limit/Max+gal/cups/psi;
 * real red-circle plates; OCR uncertain UI; Net wt ≠ ¢; reverse FX; manual clickable.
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
import { detectRedCircleSign, applySignLayoutToOcrText } from '../js/sign-layout.js'
import { REGRESSION_FIX13_16, REVERSE_SOURCE_CORPUS } from './regression-fix13-16.mjs'
import { REGRESSION_FIX17 } from './regression-fix17.mjs'
import { REGRESSION_FIX18 } from './regression-fix18.mjs'
import { installTestLocation, DEFAULT_TEST_LOCATION } from './playwright-location.mjs'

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
      `${sample.id} → ${JSON.stringify(hits.map((h) => h.label))}`,
    )
  }
  if (exp.units) {
    for (const u of exp.units) {
      assert.ok(hits.some((h) => h.unit === u), `${sample.id} unit ${u}`)
    }
  }
}

describe('round18', { concurrency: false }, () => {
  test('r18 priority: metric same-value bubbles suppressed', () => {
    const us = usca('US')
    for (const raw of ['5 kg', 'Max 2 kg', 'Limit 500 g', '454 g', 'Net wt 454 g']) {
      assert.deepEqual(analyzeText(raw, us), [], raw)
      assert.ok(!analyzeText(raw, us).some((h) => h.unit === 'speed_limit'), raw)
    }
  })

  test('r18-A: Limit/Max + gal/cups/psi (外区也换)', () => {
    const us = usca('US')
    assert.ok(analyzeText('Limit 1 gal', us).some((h) => h.unit === 'gal' && /3[,.]79/.test(h.label)))
    assert.ok(analyzeText('Max 2 cups', us).some((h) => h.unit === 'cup'))
    assert.ok(analyzeText('Limit 32 psi', us).some((h) => h.unit === 'psi' && /220/.test(h.label)))
    assert.ok(analyzeText('Max 16 fl oz', us).some((h) => h.unit === 'fl_oz'))
    assert.ok(!analyzeText('Limit 1 gal', us).some((h) => h.unit === 'speed_limit'))
    for (const lang of ['de', 'fr', 'ja']) {
      const opts = outside(lang)
      assert.ok(analyzeText('Limit 1 gal', opts).some((h) => h.unit === 'gal'), lang)
      assert.ok(analyzeText('Max 2 cups', opts).some((h) => h.unit === 'cup'), lang)
      assert.ok(analyzeText('Limit 32 psi', opts).some((h) => h.unit === 'psi'), lang)
    }
  })

  test('r18-B: sign layout rewrite bare digit → LIMIT table', () => {
    assert.deepEqual(applySignLayoutToOcrText('30', { found: true }), {
      text: 'LIMIT 30',
      applied: true,
      mph: 30,
    })
    assert.equal(applySignLayoutToOcrText('30', { found: false }).applied, false)
    assert.ok(analyzeText('LIMIT 30', usca('US')).some((h) => h.label === '50 km/h'))
    assert.ok(analyzeText('LIMIT 20', usca('UK')).some((h) => h.label === '30 km/h'))
    assert.ok(analyzeText('LIMIT 5', usca('UK')).some((h) => h.label === '8 km/h'))
    assert.deepEqual(analyzeText('30', usca('US')), [])
  })

  test('r18-C: Net wt 454 g/c ≠ ¢; uncertain i18n key present', () => {
    assert.equal(normalizeOcrText('Net wt 454c'), 'Net wt 454 g')
    const usMoney = {
      ...usca('US'),
      includeCurrencyHits: true,
      autoCurrencyRegion: true,
      targetCurrency: 'OFF',
    }
    assert.ok(
      !analyzeText(normalizeOcrText('Net wt 454c'), usMoney).some(
        (h) => h.kind === 'currency' || /\$/.test(h.label),
      ),
    )
    assert.ok(analyzeText('99¢', usMoney).some((h) => h.label === '$0.99'))
    const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
    assert.ok(en.ocr_uncertain)
    const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
    assert.match(app, /ocr_uncertain/)
  })

  test('r18-E: reverse source currency 0', () => {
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
        raw,
      )
    }
    for (const code of ['EUR', 'JPY', 'SGD']) {
      const locked = appEngineOptions({
        sourceCurrencyConfig: code,
        currencyConfig: 'USD',
        fxCache: { rates: { USD: 1, [code]: 1.1 }, base: 'USD' },
        manualSrc: 'AUTO',
        lang: 'de',
      })
      for (const raw of ['Q 50', 'lei 20', 'K 50']) {
        assert.ok(
          !analyzeText(raw, { ...locked, includeCurrencyHits: true }).some(
            (h) => h.kind === 'currency' || String(h.kind || '').startsWith('price_per'),
          ),
          `${code} ${raw}`,
        )
      }
    }
  })

  test('r18-G: manual OCR clickable CSS + HTML hooks', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    assert.match(html, /id="manualPanel"/)
    assert.match(html, /id="manualAnalyze"/)
    const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
    assert.match(css, /#manualPanel[\s\S]*pointer-events:\s*auto/)
    assert.match(css, /#manualPanel\s*>\s*summary[\s\S]*pointer-events:\s*auto/)
    assert.match(css, /#resultsPanel\.has-results[\s\S]*max-height:\s*(?:min\(|(?:20|22|28)vh)/)
  })

  test('r18 permanent corpus fix13–18', () => {
    for (const sample of REGRESSION_FIX13_16) assertCorpusSample(sample)
    for (const sample of REGRESSION_FIX17) assertCorpusSample(sample)
    for (const sample of REGRESSION_FIX18) assertCorpusSample(sample)
  })

  test('r18 sign-layout detector on synthetic red ring', () => {
    // Minimal synthetic canvas via pure math buffer isn't available in node without canvas.
    // Unit-level: applySignLayoutToOcrText + detector export shape.
    assert.equal(typeof detectRedCircleSign, 'function')
    assert.equal(applySignLayoutToOcrText('20', { found: true }).text, 'LIMIT 20')
    assert.equal(applySignLayoutToOcrText('Speed limit 20', { found: true }).applied, false)
  })

    })
