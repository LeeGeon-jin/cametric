/**
 * Canada imperial pack — ONNX Runtime Web, lazy on-demand when CA region applies.
 * Multi-class content classifier (C1–C12 priorities) drives OCR whitelist/PSM + convert path.
 */
import {
  CA_IMPERIAL_CLASSES,
  isImperialClass,
  ocrHintsForClass,
} from './ca-imperial-labels.js'

const PACK_BASE = 'assets/ca-imperial'
const ORT_BASE = 'vendor/onnxruntime-web'
const WASM_GZ = `${ORT_BASE}/ort-wasm-simd-threaded.wasm.gz`

let loadPromise = null
let session = null
let manifest = null
let ortApi = null
/** @type {string|null} last fetch URL (for tests: non-CA must not hit pack) */
export let __lastPackFetchUrl = null

function resolveAsset(path) {
  const rel = String(path || '').replace(/^\.\//, '')
  try {
    const href = typeof location !== 'undefined' ? location.href : document.baseURI
    if (/^https?:/i.test(href)) {
      return new URL('/' + rel, location.origin).toString()
    }
  } catch {
    /* fall through */
  }
  return new URL(rel, document.baseURI).toString()
}

/** Cache-bust pack assets with manifest version. */
function packUrl(rel) {
  const v = manifest?.version ?? 'pending'
  const base = resolveAsset(`${PACK_BASE}/${rel}`)
  const join = base.includes('?') ? '&' : '?'
  return `${base}${join}v=${encodeURIComponent(v)}`
}

async function gunzipToUint8Array(buf) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream unavailable — cannot unpack ORT wasm.gz')
  }
  const ds = new DecompressionStream('gzip')
  const stream = new Response(buf).body.pipeThrough(ds)
  const ab = await new Response(stream).arrayBuffer()
  return new Uint8Array(ab)
}

async function ensureOrt() {
  if (ortApi) return ortApi
  const url = resolveAsset(`${ORT_BASE}/ort.wasm.min.mjs`)
  const mod = await import(url)
  const ort = {
    InferenceSession: mod.InferenceSession,
    Tensor: mod.Tensor,
    env: mod.env,
  }
  const gz = await fetch(resolveAsset(WASM_GZ))
  if (!gz.ok) throw new Error(`ORT wasm.gz HTTP ${gz.status}`)
  const wasmBinary = await gunzipToUint8Array(await gz.arrayBuffer())
  ort.env.wasm.numThreads = 1
  ort.env.wasm.simd = true
  ort.env.wasm.proxy = false
  ort.env.wasm.wasmBinary = wasmBinary
  ort.env.wasm.wasmPaths = {
    mjs: resolveAsset(`${ORT_BASE}/ort-wasm-simd-threaded.mjs`),
  }
  ortApi = ort
  return ort
}

/**
 * Lazy-load CA imperial pack. First offline miss → ok:false (caller falls back to Tesseract).
 * @returns {Promise<{ok:boolean, reason?:string, manifest?:object}>}
 */
export async function ensureCaImperialPack() {
  if (session && manifest) return { ok: true, manifest }
  if (loadPromise) return loadPromise
  loadPromise = (async () => {
    try {
      const manUrl = resolveAsset(`${PACK_BASE}/manifest.json`)
      __lastPackFetchUrl = manUrl
      const manRes = await fetch(manUrl)
      if (!manRes.ok) {
        return { ok: false, reason: `manifest ${manRes.status}`, offlineFallback: true }
      }
      manifest = await manRes.json()
      const ort = await ensureOrt()
      const modelRel = manifest.models?.classifier || 'ca_imperial_clf.onnx'
      const modelUrl = packUrl(modelRel)
      __lastPackFetchUrl = modelUrl
      session = await ort.InferenceSession.create(modelUrl, {
        executionProviders: ['wasm'],
      })
      return { ok: true, manifest }
    } catch (err) {
      session = null
      loadPromise = null
      return {
        ok: false,
        reason: String(err?.message || err),
        offlineFallback: true,
      }
    }
  })()
  return loadPromise
}

export function caImperialPackReady() {
  return !!(session && manifest)
}

export function resetCaImperialPack() {
  loadPromise = null
  session = null
  manifest = null
  ortApi = null
  __lastPackFetchUrl = null
}

export function shouldUseCaImperialPack(region, srcConfig) {
  const r = String(region || '').toUpperCase()
  const src = String(srcConfig || '').toUpperCase()
  return r === 'CA' || src === 'CA'
}

/** Shared train/infer preprocess: stretch-resize RGB → float32 NCHW /255 (identical to train). */
export function canvasToTensor(canvas, imgSize) {
  const c = document.createElement('canvas')
  c.width = imgSize
  c.height = imgSize
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(canvas, 0, 0, imgSize, imgSize)
  const { data } = ctx.getImageData(0, 0, imgSize, imgSize)
  const out = new Float32Array(3 * imgSize * imgSize)
  const plane = imgSize * imgSize
  for (let i = 0; i < plane; i++) {
    out[i] = data[i * 4] / 255
    out[plane + i] = data[i * 4 + 1] / 255
    out[2 * plane + i] = data[i * 4 + 2] / 255
  }
  return out
}

function softmax(logits) {
  const arr = Array.from(logits)
  const m = Math.max(...arr)
  const exps = arr.map((x) => Math.exp(x - m))
  const s = exps.reduce((a, b) => a + b, 0) || 1
  return exps.map((e) => e / s)
}

/**
 * Classify shutter crop → situation class + OCR hints that drive read/convert.
 * @returns {Promise<null|object>}
 */
export async function scoreImperialCrop(canvas) {
  if (!session || !manifest) return null
  const ort = await ensureOrt()
  const imgSize = manifest.imgSize || 96
  const threshold = manifest.threshold ?? 0.35
  const classes = manifest.classes || CA_IMPERIAL_CLASSES
  const t0 = performance.now()
  const tensor = new ort.Tensor('float32', canvasToTensor(canvas, imgSize), [1, 3, imgSize, imgSize])
  const feeds = { [session.inputNames[0]]: tensor }
  const result = await session.run(feeds)
  const raw = result[session.outputNames[0]].data
  const probs = softmax(raw)
  const metricIdx = classes.indexOf('metric_other')
  const metricP = metricIdx >= 0 ? probs[metricIdx] : 0
  // Situation pack only: gate on P(not metric_other). Do not require a single
  // situation class to beat threshold (13-way softmax was collapsing to metric).
  const imperialMass = 1 - metricP
  const imperialRelevant = imperialMass >= threshold
  // Situation among imperial classes when gated on; else metric_other
  let bestI = metricIdx >= 0 ? metricIdx : 0
  if (imperialRelevant) {
    bestI = 0
    for (let i = 0; i < probs.length; i++) {
      if (i === metricIdx) continue
      if (probs[i] > probs[bestI] || bestI === metricIdx) bestI = i
    }
  }
  const topClass = classes[bestI] || 'metric_other'
  const score = imperialRelevant ? imperialMass : metricP
  const hints = ocrHintsForClass(imperialRelevant ? topClass : 'metric_other')
  return {
    score,
    topClass,
    imperialRelevant,
    threshold,
    metricP,
    imperialMass,
    probs: Object.fromEntries(classes.map((c, i) => [c, probs[i]])),
    ocrHints: hints,
    ms: Math.round(performance.now() - t0),
    packId: manifest.id || 'ca-imperial',
    version: manifest.version,
  }
}

export { CA_IMPERIAL_CLASSES, isImperialClass, ocrHintsForClass }
