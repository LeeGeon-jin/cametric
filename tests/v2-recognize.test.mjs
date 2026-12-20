import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import handler, {
  DEFAULT_MODEL,
  OPENROUTER_URL,
  RESPONSE_SCHEMA,
  buildOpenRouterBody,
  buildPrompt,
  createRateLimiter,
} from '../api/recognize.js'
import {
  box2dToRect,
  convertRecognizedItems,
  createStabilityDetector,
  engineCurrencyPrefix,
  fitLongEdge,
  frameDifference,
  itemToEngineText,
  resolveRecognizeSourceCurrency,
  sanitizeItems,
} from '../js/recognize-items.js'
import { saveToAlbum } from '../js/recognize-client.js'
import { appEngineOptions } from '../js/app-engine-options.js'
import { resolveFxSourceOptions } from '../js/engine.js'
import { countryLocalCurrency } from '../js/currencies.js'
import { resolveAutoRegion } from '../js/region-locate.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')

const IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='

function mockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v
    },
    end(b) {
      this.body = b
    },
  }
  return res
}

function mockReq(body, extra = {}) {
  return { method: 'POST', headers: { 'x-forwarded-for': '1.2.3.4' }, body, ...extra }
}

const item = (o) => ({
  raw_text: 'x',
  value: 1,
  unit: 'lb',
  unit_implied: false,
  currency: null,
  box_2d: [100, 100, 200, 300],
  ...o,
})

function upstreamOk(items) {
  return async () => ({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: JSON.stringify({ items }) } }] }),
  })
}

test('api: POST body shape, default model, strict schema, no arithmetic', async () => {
  let seen
  const res = mockRes()
  await handler(mockReq({ image: IMG, country: 'US' }), res, {
    apiKey: 'test-key',
    limiter: createRateLimiter({ max: 5 }),
    fetch: async (url, init) => {
      seen = { url, init }
      return upstreamOk([item({ value: 4.269, unit: 'price_per_gal', currency: 'USD' })])()
    },
  })
  assert.equal(res.statusCode, 200)
  assert.equal(JSON.parse(res.body).items.length, 1)
  assert.equal(seen.url, OPENROUTER_URL)
  const sent = JSON.parse(seen.init.body)
  assert.equal(sent.model, DEFAULT_MODEL)
  assert.equal(DEFAULT_MODEL, 'meta/muse-ember-1.1:free')
  assert.equal(sent.temperature, 0)
  assert.deepEqual(sent.reasoning, { effort: 'minimal' })
  assert.equal(sent.response_format.type, 'json_schema')
  assert.equal(sent.response_format.json_schema.strict, true)
  assert.equal(seen.init.headers.Authorization, 'Bearer test-key')
  assert.ok(!res.body.includes('test-key'))
  assert.match(sent.messages[0].content, /arithmetic/i)
})

test('api: OPENROUTER_MODEL env overrides default', async () => {
  const prev = process.env.OPENROUTER_MODEL
  process.env.OPENROUTER_MODEL = 'vendor/other-model'
  try {
    let model
    const res = mockRes()
    await handler(mockReq({ image: IMG, country: 'CA' }), res, {
      apiKey: 'k',
      limiter: createRateLimiter({ max: 5 }),
      fetch: async (_u, init) => {
        model = JSON.parse(init.body).model
        return upstreamOk([])()
      },
    })
    assert.equal(model, 'vendor/other-model')
  } finally {
    if (prev === undefined) delete process.env.OPENROUTER_MODEL
    else process.env.OPENROUTER_MODEL = prev
  }
})

test('api: per-IP rate limit returns 429 JSON with Retry-After', async () => {
  const limiter = createRateLimiter({ max: 2, windowMs: 60000 })
  const deps = { apiKey: 'k', limiter, fetch: upstreamOk([]) }
  for (let i = 0; i < 2; i++) {
    const r = mockRes()
    await handler(mockReq({ image: IMG, country: 'US' }), r, deps)
    assert.equal(r.statusCode, 200)
  }
  const blocked = mockRes()
  await handler(mockReq({ image: IMG, country: 'US' }), blocked, deps)
  assert.equal(blocked.statusCode, 429)
  assert.equal(JSON.parse(blocked.body).error.code, 'rate_limited')
  assert.ok(Number(blocked.headers['retry-after']) >= 1)
  const other = mockRes()
  await handler(
    mockReq({ image: IMG, country: 'US' }, { headers: { 'x-forwarded-for': '9.9.9.9' } }),
    other,
    deps,
  )
  assert.equal(other.statusCode, 200)
})

test('api: validation and misconfiguration errors', async () => {
  const mk = (req, deps = {}) => {
    const res = mockRes()
    return handler(req, res, { apiKey: 'k', limiter: createRateLimiter({ max: 50 }), fetch: upstreamOk([]), ...deps }).then(
      () => res,
    )
  }
  assert.equal((await mk({ method: 'GET', headers: {} })).statusCode, 405)
  assert.equal((await mk(mockReq({ image: 'nope', country: 'US' }))).statusCode, 400)
  assert.equal((await mk(mockReq({ image: IMG, country: 'FR' }))).statusCode, 400)
  const big = 'data:image/jpeg;base64,' + 'A'.repeat(5_000_000)
  assert.equal((await mk(mockReq({ image: big, country: 'US' }))).statusCode, 413)
  const noKey = await mk(mockReq({ image: IMG, country: 'US' }), { apiKey: '' })
  assert.equal(noKey.statusCode, 500)
  assert.equal(JSON.parse(noKey.body).error.code, 'server_misconfigured')
  const bad = await mk(mockReq({ image: IMG, country: 'US' }), {
    fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  })
  assert.equal(bad.statusCode, 502)
  const up429 = await mk(mockReq({ image: IMG, country: 'US' }), {
    fetch: async () => ({ ok: false, status: 429, json: async () => ({}) }),
  })
  assert.equal(up429.statusCode, 429)
})

test('api: schema requires all fields; prompt differs for OTHER', () => {
  const props = RESPONSE_SCHEMA.properties.items.items
  assert.deepEqual(
    [...props.required].sort(),
    ['box_2d', 'currency', 'raw_text', 'unit', 'unit_implied', 'value'].sort(),
  )
  assert.equal(props.additionalProperties, false)
  assert.ok(props.properties.unit.enum.includes('other'))
  assert.match(buildPrompt('OTHER'), /explicit/i)
  const otherPrompt = buildPrompt('OTHER')
  assert.match(otherPrompt, /imperial unit symbol or word/)
  assert.match(otherPrompt, /currency symbol or currency code/)
  assert.match(otherPrompt, /\$4\.50/)
  assert.match(otherPrompt, /AUD \$12\.90/)
  assert.match(otherPrompt, /A\$12\.90/)
  assert.match(otherPrompt, /€9\.99/)
  assert.match(otherPrompt, /¥500/)
  assert.match(otherPrompt, /unit "price"/)
  assert.match(otherPrompt, /currency to null unless the currency is USD, CAD or GBP/)
  assert.match(otherPrompt, /Skip pure metric values \(km\/h, kg, g, L, ml, °C, m, cm, mm\)/)
  assert.doesNotMatch(otherPrompt, /price_per_kg/)
  assert.doesNotMatch(buildPrompt('US'), /currency symbol or currency code/)
  assert.doesNotMatch(buildPrompt('CA'), /currency symbol or currency code/)
  assert.doesNotMatch(buildPrompt('UK'), /currency symbol or currency code/)
  assert.notEqual(otherPrompt, buildPrompt('US'))
  assert.equal(buildOpenRouterBody({ model: 'm', image: IMG, country: 'UK' }).model, 'm')
})

test('sanitizeItems drops malformed and clamps boxes', () => {
  const out = sanitizeItems([
    item({ value: 5, box_2d: [-10, 50, 2000, 20] }),
    item({ value: 'abc' }),
    item({ box_2d: [1, 2] }),
    null,
    item({ unit: 'bogus', currency: 'EUR' }),
  ])
  assert.equal(out.length, 2)
  assert.deepEqual(out[0].box_2d, [0, 20, 1000, 50])
  assert.equal(out[1].unit, 'other')
  assert.equal(out[1].currency, null)
  assert.deepEqual(sanitizeItems('x'), [])
})

test('itemToEngineText: country rules', () => {
  assert.equal(itemToEngineText(item({ value: 4.269, unit: 'price_per_gal', currency: 'USD' }), 'US'), '$4.269/gal')
  assert.equal(itemToEngineText(item({ value: 60, unit: 'mph', unit_implied: false }), 'OTHER'), '60 mph')
  assert.equal(itemToEngineText(item({ value: 60, unit: 'mph', unit_implied: true }), 'OTHER'), null)
  assert.equal(itemToEngineText(item({ value: 350, unit: 'fahrenheit', unit_implied: true }), 'OTHER'), null)
  assert.equal(itemToEngineText(item({ value: 350, unit: 'fahrenheit', unit_implied: true }), 'US'), '350°F')
  assert.equal(itemToEngineText(item({ value: 60, unit: 'speed_limit', unit_implied: true }), 'US'), 'SPEED LIMIT 60')
  assert.equal(itemToEngineText(item({ unit: 'other' }), 'US'), null)
  assert.equal(itemToEngineText(item({ value: 0.99, unit: 'price', currency: 'USD' }), 'US'), '$0.99')
  assert.equal(itemToEngineText(item({ value: 0.91, unit: 'price', currency: 'GBP' }), 'UK'), '£0.91')
})

test('itemToEngineText: null currency falls back to source currency', () => {
  assert.equal(itemToEngineText(item({ value: 4.5, unit: 'price', currency: null }), 'OTHER'), null)
  assert.equal(
    itemToEngineText(item({ value: 4.5, unit: 'price', currency: null }), 'OTHER', 'AUD'),
    'AUD 4.50',
  )
  assert.equal(
    itemToEngineText(item({ value: 12.9, unit: 'price', currency: null }), 'OTHER', 'AUD'),
    'AUD 12.90',
  )
  assert.equal(
    itemToEngineText(item({ value: 3.99, unit: 'price_per_lb', currency: null }), 'OTHER', 'AUD'),
    'AUD 3.99/lb',
  )
  assert.equal(
    itemToEngineText(item({ value: 4.5, unit: 'price', currency: null }), 'OTHER', 'EUR'),
    'EUR 4.50',
  )
  assert.equal(
    itemToEngineText(item({ value: 3.99, unit: 'price_per_lb', currency: null }), 'OTHER', 'JPY'),
    'JPY 3.99/lb',
  )
  assert.equal(
    itemToEngineText(item({ value: 0.99, unit: 'price', currency: null }), 'US', 'USD'),
    '$0.99',
  )
  assert.equal(engineCurrencyPrefix('AUD'), 'AUD ')
  assert.equal(engineCurrencyPrefix('USD'), '$')
  assert.equal(resolveRecognizeSourceCurrency({ sourceCurrency: 'USD', sourceCurrencyConfig: 'OFF' }), null)
  assert.equal(
    resolveRecognizeSourceCurrency({
      sourceCurrency: 'AUD',
      sourceCurrencyConfig: 'AUD',
      lockSourceCurrency: true,
    }),
    'AUD',
  )
})

function opts(country, extra = {}) {
  const src = { US: 'US', CA: 'CA', UK: 'UK', OTHER: 'AUTO' }[country]
  return (text) =>
    appEngineOptions({ text, lang: 'en', srcConfig: src, manualSrc: src, ...extra })
}

test('convertRecognizedItems: US gas $4.269/gal -> per litre, 2 decimals', () => {
  const out = convertRecognizedItems(
    [item({ value: 4.269, unit: 'price_per_gal', currency: 'USD', raw_text: '4.26 9/10' })],
    { country: 'US', engineOptions: opts('US', { currencyConfig: 'USD', sourceCurrencyConfig: 'USD' }) },
  )
  assert.equal(out.length, 1)
  assert.match(out[0].label, /1\.13/)
})

test('convertRecognizedItems: speed limit US table vs exact mph OTHER', () => {
  const us = convertRecognizedItems([item({ value: 60, unit: 'speed_limit', unit_implied: true })], {
    country: 'US',
    engineOptions: opts('US'),
  })
  assert.match(us[0].label, /100/)
  const other = convertRecognizedItems([item({ value: 60, unit: 'mph', unit_implied: false })], {
    country: 'OTHER',
    engineOptions: opts('OTHER'),
  })
  assert.match(other[0].label, /96\.56/)
})

test('convertRecognizedItems: OTHER never converts implied units', () => {
  const out = convertRecognizedItems(
    [item({ value: 350, unit: 'fahrenheit', unit_implied: true }), item({ value: 12, unit: 'oz', unit_implied: true })],
    { country: 'OTHER', engineOptions: opts('OTHER') },
  )
  assert.equal(out.length, 0)
})

const FX_AUD = { rates: { USD: 1, AUD: 1.5, EUR: 0.9, JPY: 150, CNY: 7.2 }, base: 'USD' }

function otherFxOpts(source, extra = {}) {
  return (text) =>
    appEngineOptions({
      text,
      lang: 'en',
      srcConfig: 'AUTO',
      manualSrc: 'AUTO',
      sourceCurrencyConfig: source,
      currencyConfig: 'CNY',
      fxCache: FX_AUD,
      locationCountry: 'AU',
      locationRegion: 'OTHER',
      ...extra,
    })
}

test('convertRecognizedItems: OTHER + AUD source converts plain and /lb prices', () => {
  const engineOptions = otherFxOpts('AUD')
  const plain = convertRecognizedItems(
    [
      item({ value: 4.5, unit: 'price', currency: null, raw_text: '$4.50' }),
      item({ value: 12.9, unit: 'price', currency: null, raw_text: 'AUD $12.90' }),
    ],
    { country: 'OTHER', engineOptions },
  )
  assert.equal(plain.length, 2)
  assert.match(plain[0].text, /^AUD 4\.50$/)
  assert.match(plain[0].label, /21\.60/)
  assert.match(plain[1].label, /61\.92/)

  const perLb = convertRecognizedItems(
    [item({ value: 3.99, unit: 'price_per_lb', currency: null, raw_text: '$3.99 / lb' })],
    { country: 'OTHER', engineOptions },
  )
  assert.equal(perLb.length, 1)
  assert.match(perLb[0].text, /^AUD 3\.99\/lb$/)
  assert.match(perLb[0].label, /\/kg/)
  assert.match(perLb[0].label, /42\.22/)

  const perGal = convertRecognizedItems(
    [item({ value: 3.99, unit: 'price_per_gal', currency: null, raw_text: '$3.99 / gal' })],
    { country: 'OTHER', engineOptions },
  )
  assert.equal(perGal.length, 1)
  assert.match(perGal[0].text, /^AUD 3\.99\/gal$/)
  assert.match(perGal[0].label, /\/L/)
})

test('convertRecognizedItems: OTHER + EUR/JPY source converts prices and imperial unit prices', () => {
  const eur = convertRecognizedItems(
    [
      item({ value: 4.5, unit: 'price', currency: null, raw_text: '€4.50' }),
      item({ value: 3.99, unit: 'price_per_lb', currency: null, raw_text: '€3.99/lb' }),
    ],
    { country: 'OTHER', engineOptions: otherFxOpts('EUR') },
  )
  assert.equal(eur.length, 2)
  assert.match(eur[0].label, /36\.00/)
  assert.match(eur[1].label, /\/kg/)

  const jpy = convertRecognizedItems(
    [
      item({ value: 500, unit: 'price', currency: null, raw_text: '¥500' }),
      item({ value: 399, unit: 'price_per_lb', currency: null, raw_text: '¥399/lb' }),
    ],
    { country: 'OTHER', engineOptions: otherFxOpts('JPY') },
  )
  assert.equal(jpy.length, 2)
  assert.match(jpy[0].label, /24\.00/)
  assert.match(jpy[1].label, /\/kg/)
})

test('convertRecognizedItems: OTHER without source currency still drops untagged prices', () => {
  const out = convertRecognizedItems(
    [item({ value: 4.5, unit: 'price', currency: null, raw_text: '$4.50' })],
    { country: 'OTHER', engineOptions: opts('OTHER') },
  )
  assert.equal(out.length, 0)
})

function otherGeoOpts(locationCountry, extra = {}) {
  return (text) =>
    appEngineOptions({
      text,
      lang: 'en',
      srcConfig: 'AUTO',
      manualSrc: 'AUTO',
      sourceCurrencyConfig: 'OFF',
      currencyConfig: 'CNY',
      fxCache: FX_AUD,
      locationCountry,
      locationRegion: 'OTHER',
      ...extra,
    })
}

test('OTHER + no manual source + geolocated AU/JP converts with local currency', () => {
  assert.equal(countryLocalCurrency('AU'), 'AUD')
  assert.equal(countryLocalCurrency('JP'), 'JPY')
  assert.equal(countryLocalCurrency('FR'), 'EUR')
  assert.equal(countryLocalCurrency('NZ'), 'NZD')
  assert.deepEqual(
    resolveFxSourceOptions({
      srcConfig: 'OTHER',
      sourceCurrencyConfig: 'OFF',
      locationRegion: 'OTHER',
      locationCountry: 'AU',
    }),
    { source: 'AUD', lock: true, auto: false },
  )

  const au = convertRecognizedItems(
    [item({ value: 4.5, unit: 'price', currency: null, raw_text: '$4.50' })],
    { country: 'OTHER', engineOptions: otherGeoOpts('AU') },
  )
  assert.equal(au.length, 1)
  assert.match(au[0].text, /^AUD 4\.50$/)
  assert.match(au[0].label, /21\.60/)

  const jp = convertRecognizedItems(
    [item({ value: 500, unit: 'price', currency: null, raw_text: '¥500' })],
    { country: 'OTHER', engineOptions: otherGeoOpts('JP') },
  )
  assert.equal(jp.length, 1)
  assert.match(jp[0].text, /^JPY 500\.00$/)
  assert.match(jp[0].label, /24\.00/)
})

test('OTHER + no manual source + unsupported currency or no location skips', () => {
  assert.equal(countryLocalCurrency('IS'), null)
  assert.equal(countryLocalCurrency('ET'), null)
  assert.equal(countryLocalCurrency('AE'), null)

  const iceland = convertRecognizedItems(
    [item({ value: 4.5, unit: 'price', currency: null, raw_text: '$4.50' })],
    { country: 'OTHER', engineOptions: otherGeoOpts('IS') },
  )
  assert.equal(iceland.length, 0)

  const noLoc = convertRecognizedItems(
    [item({ value: 4.5, unit: 'price', currency: null, raw_text: '$4.50' })],
    { country: 'OTHER', engineOptions: otherGeoOpts('', { locationCountry: '' }) },
  )
  assert.equal(noLoc.length, 0)

  assert.deepEqual(
    resolveFxSourceOptions({
      srcConfig: 'OTHER',
      sourceCurrencyConfig: 'OFF',
      locationRegion: 'OTHER',
      lang: 'ja',
    }),
    { source: 'OFF', lock: true, auto: false },
  )
})

test('OTHER manual source overrides geolocated default', () => {
  const out = convertRecognizedItems(
    [item({ value: 500, unit: 'price', currency: null, raw_text: '¥500' })],
    {
      country: 'OTHER',
      engineOptions: otherGeoOpts('AU', { sourceCurrencyConfig: 'JPY' }),
    },
  )
  assert.equal(out.length, 1)
  assert.match(out[0].text, /^JPY 500\.00$/)
  assert.match(out[0].label, /24\.00/)
  assert.deepEqual(
    resolveFxSourceOptions({
      sourceCurrencyConfig: 'JPY',
      locationRegion: 'OTHER',
      locationCountry: 'AU',
    }),
    { source: 'JPY', lock: true, auto: false },
  )
})

test('OTHER geo default stays off when target currency conversion is off', () => {
  const out = convertRecognizedItems(
    [item({ value: 4.5, unit: 'price', currency: null, raw_text: '$4.50' })],
    { country: 'OTHER', engineOptions: otherGeoOpts('AU', { currencyConfig: 'OFF' }) },
  )
  assert.equal(out.length, 0)
})

test('GPS OTHER without ISO fills country from IP for geo currency', async () => {
  const resolved = await resolveAutoRegion({
    manualSrc: 'AUTO',
    lat: -33.8688,
    lng: 151.2093,
    ipCountry: 'AU',
    skipIp: false,
  })
  assert.equal(resolved.region, 'OTHER')
  assert.equal(resolved.source, 'gps')
  assert.equal(resolved.country, 'AU')
})

test('api prompt still tags only USD/CAD/GBP; AUD sanitizes to null', () => {
  const otherPrompt = buildPrompt('OTHER')
  assert.match(otherPrompt, /"USD", "CAD" or "GBP"/)
  assert.match(otherPrompt, /currency to null unless the currency is USD, CAD or GBP/)
  assert.match(otherPrompt, /\bAUD\b/)
  const cleaned = sanitizeItems([item({ value: 4.5, unit: 'price', currency: 'AUD' })])
  assert.equal(cleaned[0].currency, null)
})

test('geometry helpers', () => {
  assert.deepEqual(fitLongEdge(4000, 3000), { width: 1280, height: 960 })
  assert.deepEqual(fitLongEdge(3000, 4000), { width: 960, height: 1280 })
  assert.deepEqual(fitLongEdge(800, 600), { width: 800, height: 600 })
  assert.deepEqual(box2dToRect([100, 200, 300, 600], 1000, 500), { x: 200, y: 50, w: 400, h: 100 })
  assert.equal(frameDifference([0, 0], [10, 20]), 15)
  assert.equal(frameDifference([0], [0, 0]), Infinity)
})

test('stability detector: fires after hold; requireMotion prevents static auto-fire', () => {
  const d = createStabilityDetector({ threshold: 3, holdFrames: 3 })
  assert.equal(d.push(1), false)
  assert.equal(d.push(1), false)
  assert.equal(d.push(1), true)
  const m = createStabilityDetector({ threshold: 3, holdFrames: 3, requireMotion: true })
  for (let i = 0; i < 10; i++) assert.equal(m.push(0), false)
  assert.equal(m.push(50), false)
  assert.equal(m.push(0), false)
  assert.equal(m.push(0), false)
  assert.equal(m.push(0), true)
  const jittery = createStabilityDetector({ threshold: 3, holdFrames: 3 })
  assert.equal(jittery.push(1), false)
  jittery.push(1)
  jittery.push(9)
  assert.equal(jittery.steadyFrames, 0)
})

test('saveToAlbum: Web Share with files, cancel, and download fallback', async () => {
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' })
  let shared
  const ok = await saveToAlbum(blob, 'a.jpg', {
    canShare: () => true,
    share: async (d) => {
      shared = d
    },
  })
  assert.equal(ok, 'shared')
  assert.equal(shared.files[0].name, 'a.jpg')
  const cancelled = await saveToAlbum(blob, 'a.jpg', {
    canShare: () => true,
    share: async () => {
      throw Object.assign(new Error('x'), { name: 'AbortError' })
    },
  })
  assert.equal(cancelled, 'cancelled')

  const clicks = []
  const prevDoc = globalThis.document
  const prevCreate = URL.createObjectURL
  globalThis.document = {
    createElement: () => ({
      click() {
        clicks.push(this.download)
      },
      remove() {},
    }),
    body: { appendChild() {} },
  }
  URL.createObjectURL = () => 'blob:x'
  try {
    const dl = await saveToAlbum(blob, 'b.jpg', {})
    assert.equal(dl, 'downloaded')
    assert.deepEqual(clicks, ['b.jpg'])
  } finally {
    globalThis.document = prevDoc
    URL.createObjectURL = prevCreate
  }
})

test('v2 repo: Tesseract + industry UI removed, API/SW wired', () => {
  for (const gone of ['js/ocr-worker.js', 'assets/models', 'vendor/tesseract']) {
    assert.ok(!fs.existsSync(path.join(root, gone)), `${gone} should be removed`)
  }
  const html = read('index.html')
  assert.ok(!/tesseract/i.test(html))
  assert.ok(!/industry/i.test(html))
  assert.match(html, /id="shutterBtn"/)
  assert.match(html, /id="photoInput"/)
  assert.match(html, /id="saveAlbumBtn"/)
  assert.match(html, /id="retakeBtn"/)
  const sw = read('sw.js')
  assert.ok(!/tesseract|traineddata|ocr-worker/i.test(sw))
  assert.match(sw, /\/api\//)
  assert.match(sw, /recognize-client\.js/)
  const app = read('js/app.js')
  assert.ok(!/tesseract|ocr-worker/i.test(app))
  assert.ok(!/industryMode|hideIndustryUi/.test(app))
  const vercel = JSON.parse(read('vercel.json'))
  assert.equal(vercel.installCommand, 'npm install --omit=dev')
  assert.ok(JSON.stringify(vercel).includes('/api/'))
})

test('v2 i18n: new keys in all 35 packs, industry keys gone', () => {
  const dir = path.join(root, 'i18n')
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'))
  assert.equal(files.length, 35)
  const need = [
    'save_album',
    'retake',
    'upload_photo',
    'network_required',
    'rate_limited',
    'auto_capture_ready',
    'auto_capture_hold',
    'recognizing',
    'recognize_failed',
    'album_saved',
  ]
  for (const f of files) {
    const pack = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
    for (const k of need) assert.ok(String(pack[k] || '').trim(), `${f}:${k}`)
    assert.ok(!Object.keys(pack).some((k) => k.startsWith('industry_')), `${f} industry keys`)
  }
})

test('no committed secrets', () => {
  for (const f of ['api/recognize.js', 'js/recognize-client.js', 'js/app.js', 'vercel.json']) {
    assert.ok(!/sk-or-[A-Za-z0-9]/.test(read(f)), f)
  }
})
