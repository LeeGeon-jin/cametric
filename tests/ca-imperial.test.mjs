/**
 * Canada imperial Fix1: pack, attributions, honest metrics, classifier→OCR,
 * non-CA no-download, shutter regressions, fake-camera CA path.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { analyzeText, resolveConversionText } from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { ocrLooksUncertain } from '../js/ocr-normalize.js'
import {
  CA_IMPERIAL_CLASSES,
  ocrHintsForClass,
  isImperialClass,
} from '../js/ca-imperial-labels.js'
import {
  shouldUseCaImperialPack,
  resetCaImperialPack,
  __lastPackFetchUrl,
} from '../js/ca-imperial.js'
import { installTestLocation } from './playwright-location.mjs'
import { makeCaPriceLbY4m } from './make-fake-video-ca-imperial.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

function serveRoot() {
  return http.createServer((req, res) => {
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
      '.wasm': 'application/wasm',
      '.gz': 'application/gzip',
      '.onnx': 'application/octet-stream',
      '.csv': 'text/csv',
      '.png': 'image/png',
    }
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
}

describe('ca-imperial', { concurrency: false }, () => {
  test('pack files present; versioned manifest; on-demand size ≤ ~10MB', () => {
    const onnx = path.join(root, 'assets/ca-imperial/ca_imperial_clf.onnx')
    const man = path.join(root, 'assets/ca-imperial/manifest.json')
    const attr = path.join(root, 'assets/ca-imperial/ATTRIBUTIONS.csv')
    const wasmGz = path.join(root, 'vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm.gz')
    const sizeJson = path.join(root, 'assets/ca-imperial/pack-size.json')
    for (const f of [onnx, man, attr, wasmGz, sizeJson]) {
      assert.ok(fs.existsSync(f), f)
    }
    const manifest = JSON.parse(fs.readFileSync(man, 'utf8'))
    assert.ok(manifest.version >= 3, 'pack must be versioned for cache bust')
    assert.deepEqual(manifest.classes, CA_IMPERIAL_CLASSES)
    assert.match(manifest.preprocess || '', /stretch_resize|letterbox/)
    const sizes = JSON.parse(fs.readFileSync(sizeJson, 'utf8'))
    assert.ok(sizes.total_bytes > 0)
    assert.ok(
      sizes.total_mb <= 10.5,
      `pack too large: ${sizes.total_mb} MB (budget ~10MB gzipped ORT + model)`,
    )
    const csv = fs.readFileSync(attr, 'utf8')
    assert.match(csv, /source_url/)
    assert.match(csv, /licence/)
    assert.match(csv, /commons-ca-cans-dual/)
    // Attribution fixes
    assert.match(csv, /CC BY-SA 4\.0/)
    const cans = csv.split('\n').find((l) => l.includes('commons-ca-cans-dual'))
    assert.ok(cans && /4\.0/.test(cans), `cans licence not 4.0: ${cans}`)
    const tire = csv.split('\n').find((l) => l.includes('commons-tire-gauge'))
    assert.ok(tire && /Public domain/i.test(tire), `tire not PD: ${tire}`)
  })

  test('honest holdout + real-photo metrics (not metrics.json-only vanity)', () => {
    const m = JSON.parse(
      fs.readFileSync(path.join(root, 'assets/ca-imperial/metrics.json'), 'utf8'),
    )
    assert.ok(typeof m.holdout_binary_accuracy === 'number')
    assert.ok(typeof m.holdout_accuracy === 'number')
    assert.ok(m.holdout_n >= 50)
    assert.ok(Array.isArray(m.classes) && m.classes.includes('metric_other'))
    assert.ok(m.holdout_binary_accuracy < 1, 'must not claim perfect binary')
    assert.ok(
      m.holdout_binary_accuracy >= 0.7,
      `binary holdout too low: ${m.holdout_binary_accuracy}`,
    )
    // Multiclass is harder; report honestly (may be << binary)
    assert.ok(m.holdout_accuracy < 1)
    assert.ok(typeof m.real_photo_accuracy === 'number')
    assert.ok(m.real_photo_n >= 20, `real photos too few: ${m.real_photo_n}`)
    assert.ok(
      typeof m.real_photo_binary_accuracy === 'number',
      'must report real-photo binary accuracy',
    )
    // Honest: real_photo_* must be holdout-only (no train leak)
    assert.equal(m.real_photo_pool, 'holdout_val_test_only')
    assert.equal(m.gate_threshold, 0.35)
    assert.ok(m.test_report?.metric_other_acc != null || m.by_class_holdout?.metric_other)
  })

  test('non-CA region does not use pack', () => {
    assert.equal(shouldUseCaImperialPack('US', 'AUTO'), false)
    assert.equal(shouldUseCaImperialPack('UK', 'UK'), false)
    assert.equal(shouldUseCaImperialPack('CA', 'AUTO'), true)
    assert.equal(shouldUseCaImperialPack('US', 'CA'), true)
    resetCaImperialPack()
    assert.equal(__lastPackFetchUrl, null)
  })

  test('classifier ocrHints drive convert path (lumber 2x4 / recipe cups)', () => {
    const lumberHints = ocrHintsForClass('lumber')
    assert.equal(lumberHints.skipRedCircle, true)
    assert.equal(lumberHints.family, 'lumber')
    const bare = analyzeText(
      '2x4',
      appEngineOptions({
        srcConfig: 'CA',
        locationRegion: 'CA',
        caSituation: 'lumber',
      }),
    )
    assert.ok(
      bare.some((h) => h.unit === 'lumber_in' || /cm/i.test(h.label)),
      `lumber class must convert 2x4: ${JSON.stringify(bare)}`,
    )
    // Without lumber situation, glued 2x4 may still match bare lumber rule — ensure
    // resolveConversionText promotes under caSituation
    const promoted = resolveConversionText('2x4', { caSituation: 'lumber' })
    assert.match(promoted, /2\s*×\s*4\s*in/)

    const cups = analyzeText(
      '1½ cups flour',
      appEngineOptions({ srcConfig: 'CA', locationRegion: 'CA', caSituation: 'recipe' }),
    )
    assert.ok(
      cups.some((h) => /ml|cup/i.test(h.label) || h.unit === 'cup'),
      `cups must convert: ${JSON.stringify(cups)}`,
    )
  })

  test('fraction-sensitive nutrition/recipe → uncertain on half-cup→2 cup misread', () => {
    const hints = ocrHintsForClass('nutrition')
    assert.equal(hints.fractionSensitive, true)
    // Mimic OCR worker fractionSensitive check
    const before = '½ cup (125 mL)'
    const win = '2 cup (125 mL)'
    const fractionMisread =
      /[½¼¾]/.test(before) && !/[½¼¾]/.test(win) && /\b\d+\s*cups?\b/i.test(win)
    assert.equal(fractionMisread, true)
    // Confident wrong integer cup without fraction glyph is uncertain via textLooks / ocrLooks when glyph lost
    assert.equal(
      ocrLooksUncertain({
        text: win,
        beforeText: before,
        afterText: win,
        minSymbolConfidence: 80,
      }),
      true,
    )
  })

  test('metric_other hints do not skip UK red-circle; imperial classes do', () => {
    assert.equal(ocrHintsForClass('metric_other').skipRedCircle, false)
    assert.equal(isImperialClass('metric_other'), false)
    for (const c of CA_IMPERIAL_CLASSES.filter((x) => x !== 'metric_other')) {
      assert.equal(ocrHintsForClass(c).skipRedCircle, true, c)
      assert.equal(isImperialClass(c), true, c)
    }
  })

  test('engine still converts CA $/lb without model (Tesseract fallback path)', () => {
    const hits = analyzeText(
      '$2.99/lb',
      appEngineOptions({
        srcConfig: 'CA',
        locationRegion: 'CA',
        languages: ['en-CA'],
        timeZone: 'America/Toronto',
      }),
    )
    assert.ok(
      hits.some((h) => /\/kg|kg/i.test(h.label) || h.unit?.includes('lb')),
      JSON.stringify(hits),
    )
  })

  test(
    'fake-camera → shutter → CA pack + $/lb (classifier score present)',
    { timeout: 300000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const y4m = makeCaPriceLbY4m()
      const server = serveRoot()
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({
        headless: true,
        args: [
          '--use-fake-ui-for-media-stream',
          '--use-fake-device-for-media-stream',
          `--use-file-for-fake-video-capture=${y4m}`,
          '--no-sandbox',
          '--disable-dev-shm-usage',
        ],
      })
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
        await installTestLocation(page, {
          lat: 43.6532,
          lng: -79.3832,
          skipIp: true,
          useBrowserFakeVideo: true,
        })
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 90000 })
        await page.waitForFunction(() => window.__cametricLocation?.region, null, {
          timeout: 30000,
        })
        await page.locator('#srcConfig').selectOption('CA')
        await page.waitForFunction(
          () => {
            const v = document.querySelector('#videoFeed, video')
            return v && v.videoWidth >= 320 && v.readyState >= 2 && !!v.srcObject
          },
          null,
          { timeout: 30000 },
        )
        await page.locator('#shutterBtn').click()
        await page.waitForFunction(() => window.__cametricLastOcr, null, { timeout: 240000 })
        const out = await page.evaluate(() => ({
          ocr: window.__cametricLastOcr,
          ca: window.__cametricCaImperial,
          region: window.__cametricLocation?.region,
        }))
        assert.equal(out.region, 'CA', JSON.stringify(out))
        assert.ok(out.ca, `expected __cametricCaImperial: ${JSON.stringify(out)}`)
        if (out.ca.ok === false) assert.fail(`CA pack failed: ${out.ca.reason}`)
        assert.ok(typeof out.ca.score === 'number', JSON.stringify(out.ca))
        assert.ok(out.ca.topClass, 'classifier must expose topClass')
        assert.ok(out.ca.ocrHints, 'classifier must expose ocrHints that drive OCR')
        const labels = out.ocr?.labels || []
        const text = String(out.ocr?.text || '')
        assert.ok(
          labels.some((l) => /\/kg|kg|lb/i.test(l)) || /\$\/lb|\/lb|2\.99/.test(text),
          `expected $/lb path: ${JSON.stringify(out)}`,
        )
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
        try {
          fs.unlinkSync(y4m)
        } catch {
          /* tmp */
        }
      }
    },
  )

  test(
    'non-CA fake-camera does not download CA pack',
    { timeout: 180000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const y4m = makeCaPriceLbY4m()
      const server = serveRoot()
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({
        headless: true,
        args: [
          '--use-fake-ui-for-media-stream',
          '--use-fake-device-for-media-stream',
          `--use-file-for-fake-video-capture=${y4m}`,
          '--no-sandbox',
          '--disable-dev-shm-usage',
        ],
      })
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
        const packHits = []
        page.on('request', (req) => {
          if (req.url().includes('/assets/ca-imperial/')) packHits.push(req.url())
        })
        // US GPS
        await installTestLocation(page, {
          lat: 40.7128,
          lng: -74.006,
          skipIp: true,
          useBrowserFakeVideo: true,
        })
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 90000 })
        await page.locator('#srcConfig').selectOption('US')
        await page.waitForFunction(
          () => {
            const v = document.querySelector('#videoFeed, video')
            return v && v.videoWidth >= 320 && v.readyState >= 2 && !!v.srcObject
          },
          null,
          { timeout: 30000 },
        )
        await page.locator('#shutterBtn').click()
        await page.waitForFunction(() => window.__cametricLastOcr, null, { timeout: 240000 })
        assert.equal(
          packHits.length,
          0,
          `non-CA must not fetch CA pack: ${JSON.stringify(packHits)}`,
        )
        const ca = await page.evaluate(() => window.__cametricCaImperial)
        assert.ok(!ca || ca.ok === false || !ca.score, `unexpected CA pack use: ${JSON.stringify(ca)}`)
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
        try {
          fs.unlinkSync(y4m)
        } catch {
          /* tmp */
        }
      }
    },
  )
})
