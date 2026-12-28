import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import handler, { createRateLimiter } from '../api/recognize.js'
import { recognizeImage, saveToAlbum } from '../js/recognize-client.js'
import { apiUrl, isNativeApp, nativePlugin } from '../js/native-platform.js'
import { CameraController } from '../js/camera.js'
import { buildAndroidWeb } from '../scripts/build-android-web.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const APP_ORIGIN = 'https://localhost'
const IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='

function nativeCapacitor(plugins = {}) {
  return { isNativePlatform: () => true, Plugins: plugins }
}

async function withCapacitor(cap, fn) {
  const prev = globalThis.Capacitor
  globalThis.Capacitor = cap
  try {
    return await fn()
  } finally {
    if (prev === undefined) delete globalThis.Capacitor
    else globalThis.Capacitor = prev
  }
}

async function callApi({ method = 'POST', origin, limiter = createRateLimiter({ max: 5 }) } = {}) {
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v
    },
    end(b = '') {
      this.body = b
    },
  }
  const headers = { 'x-forwarded-for': '1.2.3.4', ...(origin ? { origin } : {}) }
  await handler({ method, headers, body: { image: IMG, country: 'US' } }, res, {
    apiKey: 'k',
    limiter,
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: '{"items":[]}' } }] }),
    }),
  })
  return res
}

test('cors: app preflight succeeds and does not use up the rate limit', async () => {
  const limiter = createRateLimiter({ max: 1 })
  for (let i = 0; i < 3; i++) {
    const res = await callApi({ method: 'OPTIONS', origin: APP_ORIGIN, limiter })
    assert.equal(res.statusCode, 204)
    assert.equal(res.headers['access-control-allow-origin'], APP_ORIGIN)
    assert.match(res.headers['access-control-allow-methods'], /POST/)
    assert.match(res.headers['access-control-allow-headers'], /content-type/i)
  }
  assert.equal((await callApi({ origin: APP_ORIGIN, limiter })).statusCode, 200)
})

test('cors: app can read success and rate-limit responses', async () => {
  const limiter = createRateLimiter({ max: 1 })
  const ok = await callApi({ origin: APP_ORIGIN, limiter })
  const limited = await callApi({ origin: APP_ORIGIN, limiter })
  assert.equal(ok.statusCode, 200)
  assert.equal(limited.statusCode, 429)
  for (const res of [ok, limited]) {
    assert.equal(res.headers['access-control-allow-origin'], APP_ORIGIN)
    assert.equal(res.headers.vary, 'Origin')
  }
})

test('cors: other origins and the same-origin web app get no CORS grant', async () => {
  for (const origin of [undefined, 'https://cametric.vercel.app', 'https://evil.example', 'https://localhost.evil.example']) {
    const post = await callApi({ origin })
    assert.equal(post.statusCode, 200)
    assert.equal(post.headers['access-control-allow-origin'], undefined)
    const preflight = await callApi({ method: 'OPTIONS', origin })
    assert.equal(preflight.statusCode, 405)
    assert.equal(preflight.headers['access-control-allow-origin'], undefined)
  }
})

test('recognize endpoint: relative on the web, production inside the app', async () => {
  const seen = []
  const fetchImpl = async (url) => {
    seen.push(url)
    return { ok: true, status: 200, json: async () => ({ items: [] }) }
  }
  await recognizeImage(IMG, 'US', { fetchImpl })
  await withCapacitor(nativeCapacitor(), () => recognizeImage(IMG, 'US', { fetchImpl }))
  assert.deepEqual(seen, ['/api/recognize', 'https://cametric.vercel.app/api/recognize'])
})

test('native helpers stay inert on the web, including with a web Capacitor runtime', () => {
  const web = { isNativePlatform: () => false, Plugins: { PhotoAlbum: {} } }
  for (const cap of [undefined, web]) {
    assert.equal(isNativeApp(cap), false)
    assert.equal(apiUrl('/api/x', cap), '/api/x')
    assert.equal(nativePlugin('PhotoAlbum', cap), null)
  }
})

test('saveToAlbum: app writes the exact JPEG bytes through the gallery plugin', async () => {
  const bytes = Uint8Array.from({ length: 70000 }, (_, i) => i % 256)
  const calls = []
  const cap = nativeCapacitor({ PhotoAlbum: { saveJpeg: async (o) => calls.push(o) } })
  const outcome = await withCapacitor(cap, () => saveToAlbum(new Blob([bytes]), 'a.jpg', {}))
  assert.equal(outcome, 'saved')
  assert.equal(calls[0].filename, 'a.jpg')
  assert.deepEqual(new Uint8Array(Buffer.from(calls[0].data, 'base64')), bytes)
})

test('saveToAlbum: a denied storage permission surfaces as an error', async () => {
  const cap = nativeCapacitor({
    PhotoAlbum: { saveJpeg: async () => Promise.reject(new Error('Storage permission denied')) },
  })
  await withCapacitor(cap, () =>
    assert.rejects(saveToAlbum(new Blob(['x']), 'a.jpg', {}), /Storage permission denied/),
  )
})

test('camera: refusal is not re-prompted, other failures still fall back', async () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const run = async (name) => {
    let prompts = 0
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        mediaDevices: {
          getUserMedia: async () => {
            prompts += 1
            throw Object.assign(new Error(name), { name })
          },
        },
      },
    })
    assert.equal(await new CameraController({ video: null }).start(), false)
    return prompts
  }
  try {
    assert.equal(await run('NotAllowedError'), 1)
    assert.equal(await run('OverconstrainedError'), 2)
  } finally {
    if (prev) Object.defineProperty(globalThis, 'navigator', prev)
    else delete globalThis.navigator
  }
})

test('camera: streamLost only after a running stream was cut off', () => {
  const cam = new CameraController({ video: null })
  const withTracks = (...states) => ({ getVideoTracks: () => states.map((readyState) => ({ readyState })) })
  assert.equal(cam.streamLost(), false)
  cam.stream = withTracks('live')
  assert.equal(cam.streamLost(), false)
  cam.stream = withTracks('ended')
  assert.equal(cam.streamLost(), true)
})

test('android web bundle: only frontend runtime files', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cametric-android-'))
  try {
    await buildAndroidWeb(out)
    assert.deepEqual(fs.readdirSync(out).sort(), [
      'apple-touch-icon.png',
      'assets',
      'css',
      'favicon.ico',
      'i18n',
      'index.html',
      'js',
      'manifest.json',
    ])
    assert.deepEqual(fs.readdirSync(path.join(out, 'assets')), ['icons'])
    assert.equal(fs.readdirSync(path.join(out, 'i18n')).length, 35)
  } finally {
    fs.rmSync(out, { recursive: true, force: true })
  }
})

test('android project: identity, permissions and origin match the web/API side', () => {
  const config = JSON.parse(read('capacitor.config.json'))
  assert.equal(config.appId, 'io.github.leegeonjin.cametric')
  assert.equal(config.appName, 'CAMetric')
  assert.equal(config.server.androidScheme, 'https')
  const manifest = read('android/app/src/main/AndroidManifest.xml')
  for (const p of ['INTERNET', 'ACCESS_NETWORK_STATE', 'CAMERA', 'ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION']) {
    assert.ok(manifest.includes(`android.permission.${p}"`), p)
  }
})
