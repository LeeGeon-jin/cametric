/**
 * Digit/fraction pack: size budget, attributions, holdout metrics,
 * region gating, merge policy (head wins + uncertain), soft ocrAssist wire.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { analyzeText } from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'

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

describe('digit-fraction', { concurrency: false }, () => {
  test('pack files present; model small; attributions log URL+licence', () => {
    const onnx = path.join(root, 'assets/digit-fraction/digit_fraction_ctc.onnx')
    const man = path.join(root, 'assets/digit-fraction/manifest.json')
    const attr = path.join(root, 'assets/digit-fraction/ATTRIBUTIONS.csv')
    const metrics = path.join(root, 'assets/digit-fraction/metrics.json')
    const sizeJson = path.join(root, 'assets/digit-fraction/pack-size.json')
    const charset = path.join(root, 'assets/digit-fraction/charset.json')
    for (const f of [onnx, man, attr, metrics, sizeJson, charset]) {
      assert.ok(fs.existsSync(f), f)
    }
    const sizes = JSON.parse(fs.readFileSync(sizeJson, 'utf8'))
    assert.ok(sizes.model_only_mb <= 1.5, `model too large: ${sizes.model_only_mb}`)
    assert.ok(sizes.total_mb <= 10.5, `pack+ORT too large: ${sizes.total_mb}`)
    // Combined with CA pack still ≤ ~10MB if ORT shared once
    const caSize = path.join(root, 'assets/ca-imperial/pack-size.json')
    if (fs.existsSync(caSize)) {
      const ca = JSON.parse(fs.readFileSync(caSize, 'utf8'))
      const ortGz = sizes.files?.find((f) => String(f.path).includes('wasm.gz'))?.bytes || 0
      const combined =
        (ca.total_bytes || 0) + (sizes.total_bytes || 0) - ortGz // shared ORT counted once
      assert.ok(
        combined / (1024 * 1024) <= 10.5,
        `CA+digit combined ${combined / (1024 * 1024)} MB exceeds ~10MB`,
      )
    }
    const csv = fs.readFileSync(attr, 'utf8')
    assert.match(csv, /source_url/)
    assert.match(csv, /licence/)
    const lines = csv.trim().split('\n').slice(1).filter(Boolean)
    assert.ok(lines.length >= 10, `too few attribution rows: ${lines.length}`)
    const okRows = lines.filter((l) => /,1,/.test(l) || /,"?1"?/.test(l))
    // download_ok column — at least some successes
    assert.ok(okRows.length >= 5, `too few successful downloads logged`)
  })

  test('honest holdout metrics (not perfect; real-photo section present)', () => {
    const m = JSON.parse(
      fs.readFileSync(path.join(root, 'assets/digit-fraction/metrics.json'), 'utf8'),
    )
    assert.ok(typeof m.holdout_exact_accuracy === 'number')
    assert.ok(m.holdout_n >= 50, `holdout_n ${m.holdout_n}`)
    assert.ok(m.holdout_exact_accuracy < 1, 'must not claim perfect holdout')
    // Exact full-string match on numbers+units is hard; require honest floor only
    assert.ok(
      m.holdout_exact_accuracy >= 0.25,
      `holdout too low: ${m.holdout_exact_accuracy}`,
    )
    assert.ok(m.scope === 'numbers_and_units' || m.decoder)
    // Real-photo: image-disjoint curated holdout across measure kinds (not digits-only)
    assert.ok('real_photo_exact_accuracy' in m)
    assert.ok(typeof m.real_photo_exact_accuracy === 'number')
    assert.ok(m.real_photo_n >= 10, `real_photo_n ${m.real_photo_n}`)
    // Diverse exact-match is hard; floor above legacy ~0.02, not a ship bar
    assert.ok(
      m.real_photo_exact_accuracy >= 0.15,
      `real_photo too low: ${m.real_photo_exact_accuracy}`,
    )
    assert.ok(m.real_photo_exact_accuracy < 1, 'must not claim perfect real-photo')
    if (m.real_photo_kinds) {
      const kinds = Object.keys(m.real_photo_kinds)
      assert.ok(kinds.length >= 3, `real holdout kinds too narrow: ${kinds}`)
    }
  })

  test('manifest is US+CA+UK separate pack (not inside CA imperial)', () => {
    const man = JSON.parse(
      fs.readFileSync(path.join(root, 'assets/digit-fraction/manifest.json'), 'utf8'),
    )
    assert.equal(man.id, 'digit-fraction-v1')
    assert.deepEqual(man.regions, ['US', 'CA', 'UK'])
    assert.ok(man.models?.ctc)
    const caMan = JSON.parse(
      fs.readFileSync(path.join(root, 'assets/ca-imperial/manifest.json'), 'utf8'),
    )
    assert.ok(!JSON.stringify(caMan).includes('digit_fraction'))
  })

  test('merge policy: model wins+uncertain; fail→Tesseract+uncertain', async () => {
    const mod = await import(pathToFileURL(path.join(root, 'js/digit-fraction.js')).href)
    const {
      mergeDigitHeadWithTesseract,
      shouldUseDigitFractionPack,
      normalizeDigitString,
    } = mod
    assert.equal(shouldUseDigitFractionPack('US', 'AUTO'), true)
    assert.equal(shouldUseDigitFractionPack('CA', 'AUTO'), true)
    assert.equal(shouldUseDigitFractionPack('UK', 'AUTO'), true)
    assert.equal(shouldUseDigitFractionPack('DE', 'AUTO'), false)
    assert.equal(shouldUseDigitFractionPack('OTHER', 'FR'), false)

    const conflict = mergeDigitHeadWithTesseract(
      { text: '1½ cups', confidence: 0.9, uncertain: false },
      '12 cups flour',
    )
    assert.equal(conflict.usedHead, true)
    assert.equal(conflict.text, '1½ cups')
    assert.equal(conflict.uncertain, true)
    assert.equal(conflict.conflict, true)

    const mid = mergeDigitHeadWithTesseract(
      { text: '½ mile', confidence: 0.5, uncertain: false },
      '½ mile',
    )
    assert.equal(mid.usedHead, true)
    assert.equal(mid.uncertain, true)

    const fail = mergeDigitHeadWithTesseract(
      { text: '', confidence: 0.1, uncertain: true },
      '2.99 $/lb',
    )
    assert.equal(fail.usedHead, false)
    assert.equal(fail.text, '2.99 $/lb')
    assert.equal(fail.uncertain, true)

    const failLow = mergeDigitHeadWithTesseract(
      { text: 'xx', confidence: 0.1, uncertain: false },
      '6 oz',
    )
    assert.equal(failLow.usedHead, false)
    assert.equal(failLow.text, '6 oz')
    assert.equal(failLow.uncertain, true)

    assert.equal(normalizeDigitString("5′10″"), '5\'10"')
  })

  test('engine still converts without digit pack (Tesseract fallback path)', () => {
    const hits = analyzeText(
      '1½ cups',
      appEngineOptions({
        srcConfig: 'US',
        locationRegion: 'US',
        languages: ['en-US'],
        timeZone: 'America/New_York',
      }),
    )
    assert.ok(hits.length >= 1, JSON.stringify(hits))
  })

  test(
    'browser: non-US/CA/UK does not fetch digit pack; US loads assist path',
    { timeout: 180000 },
    async () => {
      const { chromium } = await import('playwright')
      const server = serveRoot()
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({ headless: true })
      try {
        // OTHER / DE — must not request digit-fraction assets
        const pageDe = await browser.newPage()
        const hits = []
        pageDe.on('request', (req) => {
          // Module import of js/digit-fraction.js is OK; pack assets must not load off-region
          if (req.url().includes('assets/digit-fraction')) hits.push(req.url())
        })
        await pageDe.addInitScript(() => {
          navigator.geolocation.getCurrentPosition = (ok) =>
            ok({
              coords: { latitude: 52.52, longitude: 13.405, accuracy: 20 },
              timestamp: Date.now(),
            })
        })
        await pageDe.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' })
        await pageDe.selectOption('#srcConfig', 'DE').catch(() => {})
        await pageDe.waitForTimeout(1500)
        assert.equal(hits.length, 0, `DE must not fetch digit pack assets: ${hits}`)
        await pageDe.close()

        // Module-level region gate + merge available in page
        const pageUs = await browser.newPage()
        await pageUs.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' })
        const gate = await pageUs.evaluate(async () => {
          const mod = await import('/js/digit-fraction.js')
          return {
            us: mod.shouldUseDigitFractionPack('US', 'AUTO'),
            de: mod.shouldUseDigitFractionPack('DE', 'AUTO'),
            merge: mod.mergeDigitHeadWithTesseract(
              { text: '30 mph', confidence: 0.95 },
              'LIMIT 20',
            ),
          }
        })
        assert.equal(gate.us, true)
        assert.equal(gate.de, false)
        assert.equal(gate.merge.usedHead, true)
        assert.equal(gate.merge.text, '30 mph')
        assert.equal(gate.merge.uncertain, true) // conflict with Tesseract
        await pageUs.close()
      } finally {
        await browser.close()
        server.close()
      }
    },
  )
})
