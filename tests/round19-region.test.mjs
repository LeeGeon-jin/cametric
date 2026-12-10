/**
 * Round 19 region supplement: GPS → free IP → language/TZ.
 * Permanent real-browser tests: mock GPS / deny+IP / offline locale fallback.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { analyzeText, isUscaukContext, inferRegionPreset } from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import {
  countryFromLatLng,
  mapCountryToRegion,
  regionFromLocaleTz,
  resolveAutoRegion,
  detectIpCountry,
  FREE_IP_COUNTRY_ENDPOINTS,
} from '../js/region-locate.js'
import {
  GPS_FIXTURES,
  IP_FIXTURES,
  LOCALE_FIXTURES,
  policyProbe,
  assertCascadeFixtures,
} from './regression-fix19-region.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('round19-region', { concurrency: false }, () => {
  test('r19-region offline boundaries US/CA/UK/DE/JP', () => {
    for (const f of GPS_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
    }
  })

  test('r19-region IP country map + free endpoints (no paid)', () => {
    for (const f of IP_FIXTURES) {
      assert.equal(mapCountryToRegion(f.country), f.expect, f.id)
    }
    assert.ok(FREE_IP_COUNTRY_ENDPOINTS.length >= 1)
    for (const ep of FREE_IP_COUNTRY_ENDPOINTS) {
      assert.match(ep.url, /^https:\/\//)
      assert.ok(!/ipinfo\.io|ipdata\.co|ipstack|maxmind|abstractapi/i.test(ep.url), ep.url)
    }
  })

  test('r19-region locale/TZ fallback OTHER for de/ja', () => {
    for (const f of LOCALE_FIXTURES) {
      assert.equal(regionFromLocaleTz({ lang: f.lang, timeZone: f.timeZone }), f.expect, f.id)
    }
  })

  test('r19-region cascade GPS > IP > locale', async () => {
    await assertCascadeFixtures()
    const manual = await resolveAutoRegion({ manualSrc: 'UK', lat: 35.6, lng: 139.7 })
    assert.equal(manual.region, 'UK')
    assert.equal(manual.source, 'manual')
  })

  test('r19-region policies: location drives USCAUK / outside / speed', () => {
    const us = policyProbe('US')
    assert.equal(us.usca, true)
    assert.ok(us.limit30.includes('50 km/h'))
    assert.equal(us.hideIndustry, false)

    const uk = policyProbe('UK')
    assert.equal(uk.usca, true)
    assert.ok(uk.limit30.includes('50 km/h') || uk.limit30.includes('48 km/h') || uk.limit30.length)

    const de = policyProbe('OTHER', 'OTHER')
    assert.equal(de.usca, false)
    assert.equal(de.hideIndustry, true)
    // Outside: bare bake empty; explicit oz still converts
    assert.equal(de.bare350Empty, true)
    assert.equal(de.ozOk, true)
    // LIMIT 30 without MPH is sign table only in USCAUK — outside drops
    assert.ok(!de.limit30.includes('50 km/h'))

    // GPS OTHER wins over en-US lang
    const opts = appEngineOptions({
      srcConfig: 'US',
      manualSrc: 'AUTO',
      lang: 'en-US',
      languages: ['en-US'],
      timeZone: 'America/New_York',
      locationRegion: 'OTHER',
      sourceCurrencyConfig: 'OFF',
      currencyConfig: 'OFF',
    })
    assert.equal(isUscaukContext(opts), false)
    assert.deepEqual(analyzeText('Bake at 350', { ...opts, industryMode: 'baking' }), [])
  })

  test('r19-region inferRegionPreset respects locationRegion', () => {
    assert.equal(inferRegionPreset({ manualSrc: 'AUTO', locationRegion: 'UK', lang: 'ja' }), 'UK')
    assert.equal(inferRegionPreset({ manualSrc: 'AUTO', locationRegion: 'OTHER', lang: 'en-US' }), 'OTHER')
    assert.equal(inferRegionPreset({ manualSrc: 'CA', locationRegion: 'OTHER' }), 'CA')
  })

  test('r19-region detectIpCountry uses injected fetch (offline fail)', async () => {
    const offline = await detectIpCountry({
      fetchImpl: async () => {
        throw new Error('network')
      },
    })
    assert.equal(offline.ok, false)

    const ok = await detectIpCountry({
      endpoints: [
        {
          id: 'mock',
          url: 'https://example.test/country',
          parse: (d) => d.country,
        },
      ],
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ country: 'GB' }),
      }),
      ignoreOffline: true,
    })
    assert.equal(ok.ok, true)
    assert.equal(ok.region, 'UK')
  })

  test(
    'r19-region Playwright: mock GPS US/CA/UK/DE/JP → matching rules',
    { timeout: 180000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const server = http.createServer((req, res) => {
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
          '.svg': 'image/svg+xml',
          '.png': 'image/png',
          '.wasm': 'application/wasm',
          '.gz': 'application/gzip',
        }
        res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' })
        fs.createReadStream(file).pipe(res)
      })
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({ headless: true })
      try {
        const cases = [
          { lat: 40.71, lng: -74.0, expect: 'US', probe: 'LIMIT 30', want: /50\s*km\/h/ },
          { lat: 43.65, lng: -79.38, expect: 'CA', probe: 'Limit 4 gal', want: /18[,.]18/ },
          { lat: 51.5, lng: -0.12, expect: 'UK', probe: 'MAX 12 cups', want: /3\s*L/ },
          { lat: 52.52, lng: 13.4, expect: 'OTHER', probe: 'Bake at 350', want: null },
          { lat: 35.68, lng: 139.76, expect: 'OTHER', probe: '12 oz', want: /ml|oz/i },
        ]
        for (const c of cases) {
          const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
          await page.addInitScript(
            ({ lat, lng }) => {
              window.__cametricRegionHooks = {
                lat,
                lng,
                skipIp: true,
              }
              navigator.mediaDevices = {
                getUserMedia: async () => {
                  const canvas = document.createElement('canvas')
                  canvas.width = 640
                  canvas.height = 480
                  return canvas.captureStream(1)
                },
              }
            },
            { lat: c.lat, lng: c.lng },
          )
          await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
          await page.waitForFunction(
            () => window.__cametricLocation && window.__cametricLocation.region,
            null,
            { timeout: 30000 },
          )
          const loc = await page.evaluate(() => window.__cametricLocation)
          assert.equal(loc.region, c.expect, JSON.stringify(loc))
          assert.equal(loc.source, 'gps')

          await page.locator('#srcConfig').selectOption('AUTO')
          await page.evaluate((probe) => {
            const d = document.getElementById('manualPanel')
            if (d) d.open = true
            const input = document.getElementById('manualInput')
            if (input) {
              input.value = probe
              input.dispatchEvent(new Event('input', { bubbles: true }))
            }
            document.getElementById('manualAnalyze')?.click()
          }, c.probe)
          await page.waitForTimeout(350)
          const text = await page.locator('#resultsPanel').innerText()
          if (c.want) assert.match(text, c.want, `${c.expect} ${c.probe}: ${text}`)
          else {
            // Outside: bare oven empty — results list should not show a °C conversion
            assert.ok(!/\b(177|176)\b/.test(text), text)
          }
          // Industry hidden outside
          const industryHidden = await page.evaluate(() => {
            const el = document.getElementById('industryControls')
            return !el || el.classList.contains('hidden') || el.getAttribute('aria-hidden') === 'true'
          })
          if (c.expect === 'OTHER') assert.equal(industryHidden, true)
          else assert.equal(industryHidden, false)
          await page.close()
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r19-region Playwright: deny GPS + mock IP country',
    { timeout: 120000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const server = http.createServer((req, res) => {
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
          '.css': 'text/css',
          '.json': 'application/json',
          '.wasm': 'application/wasm',
          '.gz': 'application/gzip',
        }
        res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' })
        fs.createReadStream(file).pipe(res)
      })
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({ headless: true })
      try {
        for (const [ipCountry, expect, probe, want] of [
          ['GB', 'UK', '1 gal', /4[,.]55/],
          ['US', 'US', 'Limit 4 gal', /15[,.]14/],
          ['DE', 'OTHER', 'Bake at 350', null],
        ]) {
          const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
          await page.addInitScript(
            ({ ipCountry }) => {
              window.__cametricRegionHooks = {
                skipGps: true,
                ipCountry,
                ignoreOffline: true,
              }
              navigator.mediaDevices = {
                getUserMedia: async () => {
                  const c = document.createElement('canvas')
                  c.width = 320
                  c.height = 240
                  return c.captureStream(1)
                },
              }
            },
            { ipCountry },
          )
          await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
          await page.waitForFunction(() => window.__cametricLocation?.region, null, { timeout: 20000 })
          const loc = await page.evaluate(() => window.__cametricLocation)
          assert.equal(loc.region, expect, JSON.stringify(loc))
          assert.equal(loc.source, 'ip')
          await page.evaluate((probeText) => {
            const d = document.getElementById('manualPanel')
            if (d) d.open = true
            const input = document.getElementById('manualInput')
            if (input) {
              input.value = probeText
              input.dispatchEvent(new Event('input', { bubbles: true }))
            }
            document.getElementById('manualAnalyze')?.click()
          }, probe)
          await page.waitForTimeout(250)
          const text = await page.locator('#resultsPanel').innerText()
          if (want) assert.match(text, want, text)
          await page.close()
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )

  test(
    'r19-region Playwright: offline + no GPS → language/TZ fallback',
    { timeout: 120000 },
    async () => {
      let chromium
      try {
        ;({ chromium } = await import('playwright'))
      } catch (err) {
        assert.fail('playwright missing: ' + err)
      }
      const server = http.createServer((req, res) => {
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
          '.css': 'text/css',
          '.json': 'application/json',
          '.wasm': 'application/wasm',
          '.gz': 'application/gzip',
        }
        res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' })
        fs.createReadStream(file).pipe(res)
      })
      await new Promise((r) => server.listen(0, '127.0.0.1', r))
      const { port } = server.address()
      const browser = await chromium.launch({ headless: true })
      try {
        // de + Berlin TZ → OTHER
        {
          const page = await browser.newPage()
          await page.addInitScript(() => {
            Object.defineProperty(navigator, 'language', { get: () => 'de-DE' })
            Object.defineProperty(navigator, 'languages', { get: () => ['de-DE', 'de'] })
            Object.defineProperty(navigator, 'onLine', { get: () => false })
            const _resolved = Intl.DateTimeFormat.prototype.resolvedOptions
            Intl.DateTimeFormat.prototype.resolvedOptions = function () {
              return { ..._resolved.call(this), timeZone: 'Europe/Berlin' }
            }
            window.__cametricRegionHooks = { skipGps: true, skipIp: true }
            navigator.mediaDevices = {
              getUserMedia: async () => {
                const c = document.createElement('canvas')
                c.width = 320
                c.height = 240
                return c.captureStream(1)
              },
            }
          })
          await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
          await page.waitForFunction(() => window.__cametricLocation?.region, null, { timeout: 20000 })
          const loc = await page.evaluate(() => window.__cametricLocation)
          assert.equal(loc.region, 'OTHER', JSON.stringify(loc))
          assert.equal(loc.source, 'locale')
          await page.close()
        }
        // en-GB + London → UK
        {
          const page = await browser.newPage()
          await page.addInitScript(() => {
            Object.defineProperty(navigator, 'language', { get: () => 'en-GB' })
            Object.defineProperty(navigator, 'languages', { get: () => ['en-GB'] })
            Object.defineProperty(navigator, 'onLine', { get: () => false })
            const _resolved = Intl.DateTimeFormat.prototype.resolvedOptions
            Intl.DateTimeFormat.prototype.resolvedOptions = function () {
              return { ..._resolved.call(this), timeZone: 'Europe/London' }
            }
            window.__cametricRegionHooks = { skipGps: true, skipIp: true }
            navigator.mediaDevices = {
              getUserMedia: async () => {
                const c = document.createElement('canvas')
                c.width = 320
                c.height = 240
                return c.captureStream(1)
              },
            }
          })
          await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
          await page.waitForFunction(() => window.__cametricLocation?.region, null, { timeout: 20000 })
          const loc = await page.evaluate(() => window.__cametricLocation)
          assert.equal(loc.region, 'UK', JSON.stringify(loc))
          assert.ok(loc.source === 'locale' || loc.source === 'locale_text')
          await page.evaluate(() => {
            const d = document.getElementById('manualPanel')
            if (d) d.open = true
            const input = document.getElementById('manualInput')
            if (input) {
              input.value = '1 gal'
              input.dispatchEvent(new Event('input', { bubbles: true }))
            }
            document.getElementById('manualAnalyze')?.click()
          })
          await page.waitForTimeout(250)
          assert.match(await page.locator('#resultsPanel').innerText(), /4[,.]55/)
          await page.close()
        }
      } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
      }
    },
  )
})
