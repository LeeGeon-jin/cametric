/**
 * Canada imperial pack prototype: pack size, attributions, holdout metrics,
 * real Chromium fake-camera → shutter → $/lb conversion (CA region).
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { analyzeText } from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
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
  test('pack files present; on-demand size ≤ ~10MB', () => {
    const onnx = path.join(root, 'assets/ca-imperial/ca_imperial_clf.onnx')
    const man = path.join(root, 'assets/ca-imperial/manifest.json')
    const attr = path.join(root, 'assets/ca-imperial/ATTRIBUTIONS.csv')
    const wasmGz = path.join(root, 'vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm.gz')
    const sizeJson = path.join(root, 'assets/ca-imperial/pack-size.json')
    for (const f of [onnx, man, attr, wasmGz, sizeJson]) {
      assert.ok(fs.existsSync(f), f)
    }
    const sizes = JSON.parse(fs.readFileSync(sizeJson, 'utf8'))
    assert.ok(sizes.total_bytes > 0)
    assert.ok(
      sizes.total_mb <= 10.5,
      `pack too large: ${sizes.total_mb} MB (budget ~10MB gzipped ORT + model)`,
    )
    // Attributions must log licence + source_url for every download attempt
    const csv = fs.readFileSync(attr, 'utf8')
    assert.match(csv, /source_url/)
    assert.match(csv, /licence/)
    assert.match(csv, /commons-ca-cans-dual/)
  })

  test('honest holdout metrics file', () => {
    const m = JSON.parse(
      fs.readFileSync(path.join(root, 'assets/ca-imperial/metrics.json'), 'utf8'),
    )
    assert.ok(typeof m.holdout_accuracy === 'number')
    assert.ok(m.holdout_n >= 50)
    assert.ok(m.by_situation_holdout?.NEG, 'NEG holdout present')
    // Honest: do not claim perfect — NEG is the hard class
    assert.ok(m.holdout_accuracy < 1, 'must not claim perfect holdout')
    assert.ok(m.holdout_accuracy >= 0.7, `holdout too low: ${m.holdout_accuracy}`)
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
    'fake-camera → shutter → CA pack + $/lb result (Toronto)',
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
        // Montreal / Toronto CA GPS — no getUserMedia stub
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
          labels: [...(document.querySelectorAll('#resultsPanel li') || [])].map((li) =>
            li.textContent.trim(),
          ),
          region: window.__cametricLocation?.region,
        }))
        assert.equal(out.region, 'CA', JSON.stringify(out))
        // Pack should attempt load under CA
        assert.ok(out.ca, `expected __cametricCaImperial: ${JSON.stringify(out)}`)
        if (out.ca.ok === false) {
          assert.fail(`CA pack failed: ${out.ca.reason}`)
        }
        assert.ok(
          typeof out.ca.score === 'number',
          `missing classifier score: ${JSON.stringify(out.ca)}`,
        )
        const labels = out.ocr?.labels || out.labels || []
        const text = String(out.ocr?.text || '')
        const okLabel =
          labels.some((l) => /\/kg|kg|lb/i.test(l)) ||
          /\$\/lb|\/lb|2\.99/.test(text)
        assert.ok(
          okLabel,
          `expected $/lb→metric path via shutter: ${JSON.stringify(out)}`,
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
})
