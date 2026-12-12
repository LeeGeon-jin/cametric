import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
}

function startServer() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '')
    const file = path.join(root, rel)
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404)
      res.end('not found')
      return
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }))
  })
}

const ITEMS = [
  {
    raw_text: '4.26 9/10',
    value: 4.269,
    unit: 'price_per_gal',
    unit_implied: true,
    currency: 'USD',
    box_2d: [100, 100, 220, 500],
  },
  {
    raw_text: 'SPEED LIMIT 60',
    value: 60,
    unit: 'speed_limit',
    unit_implied: true,
    currency: null,
    box_2d: [500, 300, 640, 700],
  },
]

test('v2-ui: upload → /api/recognize (mocked) → in-place overlay → save → retake', { timeout: 120000 }, async () => {
  let chromium
  try {
    ;({ chromium } = await import('playwright'))
  } catch (err) {
    assert.fail('playwright missing: ' + err)
  }
  const { server, port } = await startServer()
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'en-US',
      timezoneId: 'America/New_York',
      permissions: ['camera'],
      serviceWorkers: 'block',
    })
    const page = await context.newPage()
    const requests = []
    await context.route('**/api/recognize', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}')
      requests.push(body)
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: ITEMS }),
      })
    })
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort())
    await page.addInitScript(() => {
      localStorage.setItem('cametric.prefs.v1', JSON.stringify({ srcConfig: 'US', lang: 'en' }))
    })
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' })

    assert.equal(await page.locator('#industryBar, #industryMode').count(), 0, 'no industry UI')
    await page.waitForSelector('#shutterBtn')
    await page.waitForFunction(() => typeof window.__cametricRefreshLocation === 'function')
    assert.ok(await page.locator('#shutterBtn').isVisible(), 'manual shutter always visible')
    assert.ok(await page.locator('#uploadBtn').isVisible(), 'upload button visible')

    await page.setInputFiles('#photoInput', path.join(root, 'tests/fixtures/red-circle-5.png'))
    await page.waitForSelector('#overlayContainer .metric-chip', { timeout: 30000 })

    assert.equal(requests.length, 1)
    assert.match(requests[0].image, /^data:image\/jpeg;base64,/)
    assert.ok(['US', 'CA', 'UK', 'OTHER'].includes(requests[0].country))

    const chips = await page.locator('#overlayContainer .metric-chip').allTextContents()
    assert.equal(chips.length, 2)
    assert.ok(chips.some((c) => /km\/h/.test(c)), chips.join('|'))
    assert.ok(chips.some((c) => /\/L/.test(c)), chips.join('|'))
    assert.ok(await page.locator('#saveAlbumBtn').isVisible())
    assert.ok(await page.locator('#retakeBtn').isVisible())

    const box = await page.locator('#frozenCanvasFrame').boundingBox()
    const chipBox = await page.locator('#overlayContainer .metric-chip').first().boundingBox()
    assert.ok(chipBox.x >= box.x - 1 && chipBox.x + chipBox.width <= box.x + box.width + 1, 'chip inside frame')

    const downloadPromise = page.waitForEvent('download', { timeout: 15000 })
    await page.click('#saveAlbumBtn')
    const download = await downloadPromise
    assert.match(download.suggestedFilename(), /\.jpg$/)

    await page.click('#retakeBtn')
    await page.waitForFunction(() => document.querySelectorAll('#overlayContainer .metric-chip').length === 0)
    assert.ok(await page.locator('#retakeBtn').isHidden())
  } finally {
    await browser.close()
    server.close()
  }
})

test('v2-ui: offline shows internet-required message instead of recognizing', { timeout: 120000 }, async () => {
  const { chromium } = await import('playwright')
  const { server, port } = await startServer()
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'en-US',
      permissions: ['camera'],
      serviceWorkers: 'block',
    })
    const page = await context.newPage()
    let called = 0
    await context.route('**/api/recognize', (route) => {
      called += 1
      return route.abort()
    })
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort())
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#shutterBtn')
    await page.waitForFunction(() => typeof window.__cametricRefreshLocation === 'function')
    await page.waitForFunction(() => document.getElementById('videoFeed')?.readyState >= 2)
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    })
    await page.click('#shutterBtn')
    await page.waitForFunction(() => /internet/i.test(document.getElementById('statusText')?.textContent || ''))
    assert.equal(called, 0)
  } finally {
    await browser.close()
    server.close()
  }
})
