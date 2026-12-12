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

    })
