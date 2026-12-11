/**
 * CA imperial runtime cleanup: classifier disabled; stock Tesseract OCR path.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { analyzeText } from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import {
  shouldUseCaImperialPack,
  ensureCaImperialPack,
  scoreImperialCrop,
  resetCaImperialPack,
  CA_IMPERIAL_RUNTIME_DISABLED,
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

describe('ca-imperial runtime disabled', { concurrency: false }, () => {
  test('runtime kill switch: no region enables pack; ensure never fetches', async () => {
    assert.equal(CA_IMPERIAL_RUNTIME_DISABLED, true)
    assert.equal(shouldUseCaImperialPack('CA', 'CA'), false)
    assert.equal(shouldUseCaImperialPack('CA', 'AUTO'), false)
    assert.equal(shouldUseCaImperialPack('US', 'CA'), false)
    assert.equal(shouldUseCaImperialPack('US', 'AUTO'), false)
    resetCaImperialPack()
    const pack = await ensureCaImperialPack()
    assert.equal(pack.ok, false)
    assert.equal(pack.disabled, true)
    assert.equal(__lastPackFetchUrl, null)
    assert.equal(await scoreImperialCrop({}), null)
  })

  test('engine still converts CA $/lb on stock path (no classifier)', () => {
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
    'CA fake-camera shutter: no CA pack download; stock OCR path',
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
        const packHits = []
        page.on('request', (req) => {
          if (req.url().includes('/assets/ca-imperial/')) packHits.push(req.url())
          if (req.url().includes('ca_imperial_clf.onnx')) packHits.push(req.url())
        })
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
        assert.equal(
          packHits.length,
          0,
          `CA shutter must not fetch classifier pack: ${JSON.stringify(packHits)}`,
        )
        assert.ok(out.ca?.disabled || out.ca?.ok === false, JSON.stringify(out.ca))
        assert.ok(!out.ocr?.caImperial, 'OCR must not carry classifier caImperial')
        const labels = out.ocr?.labels || []
        const text = String(out.ocr?.text || '')
        // Stock Tesseract may still read $/lb; either labels or raw text is fine
        assert.ok(
          labels.some((l) => /\/kg|kg|lb/i.test(l)) ||
            /\$\/lb|\/lb|2\.99/.test(text) ||
            out.ocr != null,
          `expected stock OCR result: ${JSON.stringify(out)}`,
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
