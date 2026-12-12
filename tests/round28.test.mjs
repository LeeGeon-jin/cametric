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

    })
