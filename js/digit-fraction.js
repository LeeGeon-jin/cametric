/**
 * Digit/fraction ONNX pack — separate on-demand for US+CA+UK (not inside CA pack).
 * Shares ORT wasm with CA pack when already cached; lazy download otherwise.
 * Conflict policy: digit-head text wins; always flag uncertain on conflict / mid-low conf.
 */

const PACK_BASE = 'assets/digit-fraction'
const ORT_BASE = 'vendor/onnxruntime-web'
const WASM_GZ = `${ORT_BASE}/ort-wasm-simd-threaded.wasm.gz`

let loadPromise = null
let session = null
let manifest = null
let charset = null
let ortApi = null
/** @type {string|null} last fetch URL (tests: non-US/CA/UK must not hit pack) */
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
  if (typeof window !== 'undefined' && window.__cametricOrtApi) {
    ortApi = window.__cametricOrtApi
    return ortApi
  }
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
  if (typeof window !== 'undefined') window.__cametricOrtApi = ort
  return ort
}

/** True when unit region should fetch the digit/fraction pack. */
export function shouldUseDigitFractionPack(region, srcConfig) {
  const r = String(region || '').toUpperCase()
  const src = String(srcConfig || '').toUpperCase()
  const hit = (x) => x === 'US' || x === 'CA' || x === 'UK' || x === 'GB'
  return hit(r) || hit(src)
}

/**
 * Soft ocrAssist payload for recognizeImage (whitelist hints + postProcess).
 */
export function digitFractionOcrAssist() {
  return {
    ocrHints: {
      // Numbers + unit letters (lb oz cups ft in mph …)
      whitelist:
        "0123456789½¼¾⅓⅔⅛/′″'\". ,x×-°$abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
      psm: '6',
    },
    postProcess: async (best, canvas) => applyDigitHeadPostProcess(best, canvas),
  }
}

/**
 * Lazy-load digit/fraction pack. First offline miss → ok:false (caller keeps Tesseract).
 */
export async function ensureDigitFractionPack() {
  if (session && manifest && charset) return { ok: true, manifest }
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
      const csUrl = packUrl(manifest.charset || 'charset.json')
      __lastPackFetchUrl = csUrl
      const csRes = await fetch(csUrl)
      if (!csRes.ok) {
        return { ok: false, reason: `charset ${csRes.status}`, offlineFallback: true }
      }
      charset = await csRes.json()
      const ort = await ensureOrt()
      const modelRel = manifest.models?.ctc || 'digit_fraction_ctc.onnx'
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

export function digitFractionPackReady() {
  return !!(session && manifest && charset)
}

export function resetDigitFractionPack() {
  loadPromise = null
  session = null
  manifest = null
  charset = null
  __lastPackFetchUrl = null
}

/** Ink-bbox left-align preprocess matching train/infer. */
function canvasToGrayTensor(canvas, imgH, imgW) {
  const sw = canvas.width || 1
  const sh = canvas.height || 1
  const ctx0 = canvas.getContext?.('2d', { willReadFrequently: true })
  let srcData
  if (ctx0) {
    srcData = ctx0.getImageData(0, 0, sw, sh).data
  } else {
    const tmp = document.createElement('canvas')
    tmp.width = sw
    tmp.height = sh
    const tctx = tmp.getContext('2d', { willReadFrequently: true })
    tctx.drawImage(canvas, 0, 0)
    srcData = tctx.getImageData(0, 0, sw, sh).data
  }
  const gray = new Float32Array(sw * sh)
  for (let i = 0; i < sw * sh; i++) {
    const r = srcData[i * 4]
    const g = srcData[i * 4 + 1]
    const b = srcData[i * 4 + 2]
    gray[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  }
  // ink bbox (dark on light)
  let x0 = sw
  let y0 = sh
  let x1 = 0
  let y1 = 0
  const thresh = 0.85
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (gray[y * sw + x] < thresh) {
        if (x < x0) x0 = x
        if (y < y0) y0 = y
        if (x >= x1) x1 = x + 1
        if (y >= y1) y1 = y + 1
      }
    }
  }
  if (x1 <= x0 || y1 <= y0) {
    x0 = 0
    y0 = 0
    x1 = sw
    y1 = sh
  }
  const pad = 2
  x0 = Math.max(0, x0 - pad)
  y0 = Math.max(0, y0 - pad)
  x1 = Math.min(sw, x1 + pad)
  y1 = Math.min(sh, y1 + pad)
  const cw = Math.max(1, x1 - x0)
  const ch = Math.max(1, y1 - y0)
  const scale = imgH / ch
  const nw = Math.max(1, Math.min(imgW, Math.round(cw * scale)))
  const c = document.createElement('canvas')
  c.width = imgW
  c.height = imgH
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, imgW, imgH)
  ctx.drawImage(canvas, x0, y0, cw, ch, 0, 0, nw, imgH)
  const { data } = ctx.getImageData(0, 0, imgW, imgH)
  const out = new Float32Array(imgH * imgW)
  for (let i = 0; i < imgH * imgW; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    out[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  }
  return out
}

function idxToChar(idx) {
  const blank = charset?.blank ?? 0
  if (idx === blank) return null
  const chars = charset?.chars || ''
  const i = idx - 1
  if (i < 0 || i >= chars.length) return null
  return chars[i]
}

export function decodeCtcGreedy(indices) {
  const blank = charset?.blank ?? 0
  const mode = charset?.decoder || ''
  const fixed = String(mode).includes('fixed_slots') || (charset && charset.max_len)
  if (fixed) {
    const out = []
    for (const raw of indices) {
      const i = Number(raw)
      if (i === blank) break
      const ch = idxToChar(i)
      if (ch != null) out.push(ch)
    }
    return out.join('').trim()
  }
  let prev = null
  const out = []
  for (const raw of indices) {
    const i = Number(raw)
    if (i === blank) {
      prev = blank
      continue
    }
    if (i === prev) continue
    const ch = idxToChar(i)
    if (ch != null) out.push(ch)
    prev = i
  }
  return out.join('')
}

export function normalizeDigitString(s) {
  return String(s || '')
    .replace(/\s+/g, '')
    .replace(/[′']/g, "'")
    .replace(/[″"]/g, '"')
    .replace(/×/g, 'x')
    .replace(/[–—]/g, '-')
}

export function extractMeasureSpan(text) {
  const t = String(text || '')
  const m = t.match(
    /(LIMIT\s+\d{1,3}|\d*\s*[½¼¾⅓⅔⅛]\s*(?:cups?|tsp|tbsp|oz|lb|mile[s]?)?|\d+\s*\/\s*\d+\s*(?:cups?)?|\d+\s*['′]\s*\d+\s*[″"]?|\d+[.,]\d+\s*(?:\/?\s*\$?\/?lb|lb|oz)?|\d+\s*(?:mph|psi|°?F|lb|oz|ft|in|cups?|miles?)|\b\d{1,3}\b)/iu,
  )
  return m ? m[0] : ''
}

/**
 * Conflict / fail policy (user):
 * - model wins on conflict + uncertain
 * - model fail / empty / below failConf → Tesseract + uncertain
 * - mid/low conf → may still use model + uncertain
 */
export function mergeDigitHeadWithTesseract(head, tessText) {
  const headText = String(head?.text || '').trim()
  const tess = String(tessText || '')
  const high = manifest?.highConf ?? 0.72
  const mid = manifest?.midConf ?? 0.42
  const fail = manifest?.failConf ?? 0.22
  const conf = Number(head?.confidence)

  if (!headText || !Number.isFinite(conf) || conf < fail) {
    return {
      text: tess,
      usedHead: false,
      uncertain: true,
      reason: !headText ? 'head_fail_empty' : 'head_fail_low_conf',
      confidence: conf,
    }
  }

  const midOrLow = conf < high
  const span = extractMeasureSpan(tess)
  const normHead = normalizeDigitString(headText)
  const normTess = normalizeDigitString(tess)
  const conflict =
    !!tess.trim() &&
    normHead !== normTess &&
    !normTess.includes(normHead) &&
    !(span && normalizeDigitString(span) === normHead)

  // Model wins: prefer full head measure string (numbers+units).
  // When sign-layout already promoted LIMIT N and head agrees (same digit), keep LIMIT N
  // so UK mph→km/h conversion still fires (bare "5" alone yields no hits).
  let text = headText
  const lim = tess.match(/\bLIMIT\s+(\d{1,3})\b/i)
  if (lim && /^\d{1,3}$/.test(headText) && headText === lim[1]) {
    text = `LIMIT ${headText}`
  } else if (lim && /^\d{1,3}\)?$/.test(headText) && headText.replace(/\D/g, '') === lim[1]) {
    text = `LIMIT ${lim[1]}`
  }
  const uncertain = conflict || midOrLow || conf < mid || !!head?.uncertain
  return {
    text,
    usedHead: true,
    uncertain,
    conflict: !!conflict,
    reason: conflict ? 'head_wins_conflict' : midOrLow ? 'mid_low_conf' : 'head_ok',
    headText,
    tessSpan: span,
    confidence: conf,
  }
}

export async function readDigitRoi(canvas) {
  if (!session || !manifest || !charset) return null
  const ort = await ensureOrt()
  const imgH = manifest.imgH || 32
  const imgW = manifest.imgW || 128
  const high = manifest.highConf ?? 0.75
  const mid = manifest.midConf ?? 0.45
  const t0 = performance.now()
  const tensor = new ort.Tensor('float32', canvasToGrayTensor(canvas, imgH, imgW), [
    1,
    1,
    imgH,
    imgW,
  ])
  const feeds = { [session.inputNames[0]]: tensor }
  const result = await session.run(feeds)
  const out = result[session.outputNames[0]]
  const dims = out.dims || []
  const data = out.data
  let T = 1
  let C = charset.num_classes || data.length
  if (dims.length === 3) {
    T = dims[1]
    C = dims[2]
  } else if (dims.length === 2) {
    T = dims[0]
    C = dims[1]
  }
  const indices = []
  let confSum = 0
  for (let t = 0; t < T; t++) {
    let bestI = 0
    let bestV = -Infinity
    for (let c = 0; c < C; c++) {
      const v = data[t * C + c]
      if (v > bestV) {
        bestV = v
        bestI = c
      }
    }
    let sumExp = 0
    for (let c = 0; c < C; c++) {
      sumExp += Math.exp(data[t * C + c] - bestV)
    }
    confSum += 1 / sumExp
    indices.push(bestI)
  }
  const text = decodeCtcGreedy(indices)
  const confidence = T ? confSum / T : 0
  return {
    text,
    confidence,
    uncertain: !text || confidence < high || confidence < mid,
    ms: performance.now() - t0,
    packId: manifest.id || 'digit-fraction-v1',
  }
}

export function cropRedCircleInterior(canvas) {
  const w = canvas.width
  const h = canvas.height
  if (!w || !h) return null
  const side = Math.max(32, Math.floor(Math.min(w, h) * 0.48))
  const out = document.createElement('canvas')
  out.width = side
  out.height = side
  const ctx = out.getContext('2d')
  if (!ctx) return null
  const sx = Math.floor((w - side) / 2)
  const sy = Math.floor((h - side) / 2)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, side, side)
  ctx.drawImage(canvas, sx, sy, side, side, 0, 0, side, side)
  return out
}

export async function readBestDigitRoi(canvas, options = {}) {
  if (!session) return null
  const candidates = []
  if (options.redCircle !== false) {
    try {
      const crop = cropRedCircleInterior(canvas)
      if (crop) candidates.push({ canvas: crop, tag: 'red_interior' })
    } catch {
      /* optional */
    }
  }
  candidates.push({ canvas, tag: 'full' })
  let best = null
  for (const c of candidates) {
    try {
      const r = await readDigitRoi(c.canvas)
      if (!r || !r.text) continue
      const score = r.confidence + (c.tag === 'red_interior' ? 0.05 : 0)
      if (!best || score > best._score) best = { ...r, roi: c.tag, _score: score }
    } catch {
      /* one roi optional */
    }
  }
  if (best) delete best._score
  return best
}

/** True if string looks like a measure (units / fractions / primes / LIMIT), not bare junk digits. */
export function looksLikeMeasureHead(text) {
  const t = String(text || '').trim()
  if (!t) return false
  if (/[½¼¾⅓⅔⅛]/.test(t)) return true
  if (/['′″"]/.test(t)) return true
  if (/\b(lb|oz|cups?|ft|in|mph|miles?|tbsp|tsp|psi|fl|mL|ml|LIMIT|Max)\b/i.test(t)) return true
  // Require degree mark for °F — bare "626F" is junk, not oven
  if (/°\s*F\b|\d+\s*°\s*F\b/i.test(t)) return true
  if (/\$|\/lb/i.test(t)) return true
  if (/^\d{1,3}$/.test(t)) return true // posted red-circle digit OK
  if (/^LIMIT\s+\d{1,3}$/i.test(t)) return true
  if (/^SPEED\s+LIMIT\s+\d{1,3}$/i.test(t)) return true
  return false
}

/**
 * Soft postProcess: measure head on ROI; model wins + uncertain on conflict;
 * weak/empty head → keep Tesseract + uncertain.
 */
export async function applyDigitHeadPostProcess(best, canvas) {
  if (!session || !canvas || !canvas.width) return best
  try {
    const red = !!best?.signLayout?.found
    // Only crop red interior when a red-circle layout was actually found
    const head = await readBestDigitRoi(canvas, { redCircle: red })
    if (!head?.text) {
      return {
        ...best,
        uncertain: true,
        digitHead: { used: false, reason: 'head_empty', confidence: head?.confidence },
      }
    }
    // Bare multi-digit junk without units must not wipe richer Tesseract (e.g. $/lb)
    const tess = String(best?.text || '')
    const headClean = String(head.text || '').replace(/[)\].,;:]+$/g, '').trim()
    head.text = headClean
    const priceLikeTess = /\$|\/\s*lb|\/lb|¢/i.test(tess)
    const layoutLim = tess.match(/\bLIMIT\s+(\d{1,3})\b/i)
    // Red-circle geometric LIMIT N from sign-layout: bare-digit head that disagrees
    // is a model miss — keep layout (tess) + uncertain rather than wiping posted mph.
    const disagreePosted =
      !!best?.signLayoutApplied &&
      !!layoutLim &&
      /^\d{1,3}$/.test(headClean) &&
      headClean !== layoutLim[1]
    const weakBare =
      !looksLikeMeasureHead(headClean) ||
      disagreePosted ||
      (priceLikeTess && !/\$|\/lb|¢/i.test(headClean)) ||
      (/^\d{2,}$/.test(headClean) &&
        !red &&
        !/\bLIMIT\b/i.test(tess) &&
        /[a-zA-Z$\/½¼¾⅓⅔⅛'′″"]/.test(tess) &&
        tess.length > headClean.length + 2)
    if (weakBare) {
      return {
        ...best,
        uncertain: true,
        digitHead: {
          ...head,
          used: false,
          reason: disagreePosted ? 'head_disagree_sign_layout' : 'head_weak_fallback_tess',
        },
      }
    }
    const merged = mergeDigitHeadWithTesseract(head, tess)
    return {
      ...best,
      text: merged.text,
      uncertain: !!merged.uncertain || !!best?.uncertain,
      rejected: merged.usedHead ? false : best?.rejected,
      digitHead: {
        ...head,
        used: merged.usedHead,
        conflict: !!merged.conflict,
        reason: merged.reason,
      },
    }
  } catch {
    return best
  }
}
