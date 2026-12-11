/**
 * Measure head (numbers + units) — US/CA/UK on-demand pack.
 * Backend: pretrained PP-OCRv4 English recognition (variable-length CTC) via ORT Web.
 * Soft merge: model wins conflicts + uncertain; fail → Tesseract + uncertain.
 */

const PACK_BASE = 'assets/digit-fraction'
const ORT_BASE = 'vendor/onnxruntime-web'
const WASM_GZ = `${ORT_BASE}/ort-wasm-simd-threaded.wasm.gz`

let loadPromise = null
let session = null
let manifest = null
let charset = null
let ortApi = null
/** @type {string|null} */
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
      whitelist:
        "0123456789½¼¾⅓⅔⅛/′″'\". ,x×-°$abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
      psm: '6',
    },
    postProcess: async (best, canvas) => applyDigitHeadPostProcess(best, canvas),
  }
}

/**
 * Lazy-load measure pack (PP-OCRv4 rec). First offline miss → ok:false (Tesseract).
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
      const modelRel = manifest.models?.rec || manifest.models?.ctc || 'ppocr/en_PP-OCRv4_rec.onnx'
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

function getImageData(canvas) {
  const sw = canvas.width || 1
  const sh = canvas.height || 1
  const ctx0 = canvas.getContext?.('2d', { willReadFrequently: true })
  if (ctx0) return { data: ctx0.getImageData(0, 0, sw, sh).data, sw, sh }
  const tmp = document.createElement('canvas')
  tmp.width = sw
  tmp.height = sh
  const tctx = tmp.getContext('2d', { willReadFrequently: true })
  tctx.drawImage(canvas, 0, 0)
  return { data: tctx.getImageData(0, 0, sw, sh).data, sw, sh }
}

/** Ink-bbox crop on a source canvas → new canvas (RGB). */
export function inkBboxCrop(canvas, pad = 4) {
  const { data, sw, sh } = getImageData(canvas)
  let x0 = sw
  let y0 = sh
  let x1 = 0
  let y1 = 0
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4
      const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
      if (g < 210) {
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
  x0 = Math.max(0, x0 - pad)
  y0 = Math.max(0, y0 - pad)
  x1 = Math.min(sw, x1 + pad)
  y1 = Math.min(sh, y1 + pad)
  const cw = Math.max(1, x1 - x0)
  const ch = Math.max(1, y1 - y0)
  const out = document.createElement('canvas')
  out.width = cw
  out.height = ch
  const ctx = out.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, cw, ch)
  ctx.drawImage(canvas, x0, y0, cw, ch, 0, 0, cw, ch)
  return out
}

function bandCrop(canvas, y0Frac, y1Frac) {
  const w = canvas.width
  const h = canvas.height
  const y0 = Math.floor(h * y0Frac)
  const y1 = Math.max(y0 + 1, Math.floor(h * y1Frac))
  const out = document.createElement('canvas')
  out.width = w
  out.height = y1 - y0
  const ctx = out.getContext('2d')
  ctx.drawImage(canvas, 0, y0, w, y1 - y0, 0, 0, w, y1 - y0)
  return out
}

function invertCanvas(canvas) {
  const { data, sw, sh } = getImageData(canvas)
  const out = document.createElement('canvas')
  out.width = sw
  out.height = sh
  const ctx = out.getContext('2d')
  const img = ctx.createImageData(sw, sh)
  for (let i = 0; i < sw * sh; i++) {
    img.data[i * 4] = 255 - data[i * 4]
    img.data[i * 4 + 1] = 255 - data[i * 4 + 1]
    img.data[i * 4 + 2] = 255 - data[i * 4 + 2]
    img.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return out
}

/**
 * PP-OCR RecResizeImg: height=48, dynamic width, BGR, (x/255-0.5)/0.5, NCHW.
 */
function canvasToPpocrTensor(canvas, imgH = 48, maxW = 480) {
  const ink = inkBboxCrop(canvas, 3)
  const sw = ink.width || 1
  const sh = ink.height || 1
  let newW = Math.max(1, Math.round((sw * imgH) / sh))
  const targetW = Math.min(Math.max(newW, 48), maxW)
  const scaled = document.createElement('canvas')
  scaled.width = targetW
  scaled.height = imgH
  const sctx = scaled.getContext('2d', { willReadFrequently: true })
  sctx.fillStyle = '#ffffff'
  sctx.fillRect(0, 0, targetW, imgH)
  // left-align resized content
  const drawW = Math.min(targetW, newW)
  sctx.drawImage(ink, 0, 0, sw, sh, 0, 0, drawW, imgH)
  const { data } = sctx.getImageData(0, 0, targetW, imgH)
  const out = new Float32Array(3 * imgH * targetW)
  // CHW BGR
  for (let y = 0; y < imgH; y++) {
    for (let x = 0; x < targetW; x++) {
      const i = (y * targetW + x) * 4
      const r = data[i] / 255
      const g = data[i + 1] / 255
      const b = data[i + 2] / 255
      const o = y * targetW + x
      out[0 * imgH * targetW + o] = (b - 0.5) / 0.5
      out[1 * imgH * targetW + o] = (g - 0.5) / 0.5
      out[2 * imgH * targetW + o] = (r - 0.5) / 0.5
    }
  }
  return { data: out, dims: [1, 3, imgH, targetW] }
}

function idxToChar(idx) {
  const blank = charset?.blank ?? 0
  if (idx === blank) return null
  const chars = charset?.chars || ''
  const i = idx - 1
  if (i < 0 || i >= chars.length) return null
  return chars[i]
}

/** Classic CTC greedy (collapse repeats, drop blanks) — variable length. */
export function decodeCtcGreedy(indices) {
  const blank = charset?.blank ?? 0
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
  return out.join('').trim()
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
    /(LIMIT\s+\d{1,3}|\d*\s*[½¼¾⅓⅔⅛]\s*(?:cups?|tsp|tbsp|oz|lb|mile[s]?)?|\d+\s*\/\s*\d+\s*(?:cups?)?|\d+\s*['′]\s*\d+\s*[″"]?|\d+[.,]\d+\s*(?:\/?\s*\$?\/?lb|lb|oz)?|\d+\s*(?:mph|psi|°?F|lb|oz|ft|in|cups?|miles?|mL|ml|FL\s*OZ)?|\b\d{1,3}\b)/iu,
  )
  return m ? m[0] : ''
}

/**
 * Conflict / fail policy:
 * - model wins on conflict + uncertain
 * - model fail / empty / below failConf → Tesseract + uncertain
 */
export function mergeDigitHeadWithTesseract(head, tessText) {
  const headText = String(head?.text || '').trim()
  const tess = String(tessText || '')
  const high = manifest?.highConf ?? 0.85
  const mid = manifest?.midConf ?? 0.5
  const fail = manifest?.failConf ?? 0.3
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

  const bareDigit = String(headText).replace(/[)\].,;:]+$/g, '').trim()
  let text = /^\d{1,3}$/.test(bareDigit) ? bareDigit : headText
  // Bare 1–3 digit head in US/CA/UK measure context → posted limit (UK mph→km/h needs LIMIT N).
  // Price-like Tesseract is protected earlier via weakBare fallback.
  if (/^\d{1,3}$/.test(bareDigit)) {
    text = `LIMIT ${bareDigit}`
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
  const imgH = manifest.imgH || charset.img_h || 48
  const maxW = manifest.imgWMax || charset.img_w_max || 480
  const high = manifest.highConf ?? 0.85
  const mid = manifest.midConf ?? 0.5
  const t0 = performance.now()
  const { data, dims } = canvasToPpocrTensor(canvas, imgH, maxW)
  const tensor = new ort.Tensor('float32', data, dims)
  const feeds = { [session.inputNames[0]]: tensor }
  const result = await session.run(feeds)
  const out = result[session.outputNames[0]]
  const odims = out.dims || []
  const odata = out.data
  let T = 1
  let C = charset.num_classes || 97
  if (odims.length === 3) {
    T = odims[1]
    C = odims[2]
  } else if (odims.length === 2) {
    T = odims[0]
    C = odims[1]
  }
  const indices = []
  const confs = []
  // Outputs are already probabilities for this ONNX export
  const alreadyProb =
    T > 0 &&
    (() => {
      let s = 0
      for (let c = 0; c < C; c++) s += odata[c]
      return s > 0.9 && s < 1.1
    })()
  for (let t = 0; t < T; t++) {
    let bestI = 0
    let bestV = -Infinity
    for (let c = 0; c < C; c++) {
      const v = odata[t * C + c]
      if (v > bestV) {
        bestV = v
        bestI = c
      }
    }
    let p
    if (alreadyProb) {
      p = bestV
    } else {
      let sumExp = 0
      for (let c = 0; c < C; c++) sumExp += Math.exp(odata[t * C + c] - bestV)
      p = 1 / sumExp
    }
    indices.push(bestI)
    if (bestI !== (charset.blank ?? 0)) confs.push(p)
  }
  const text = decodeCtcGreedy(indices).replace(/[)\].,;:]+$/g, '').trim()
  const confidence = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : 0
  return {
    text,
    confidence,
    uncertain: !text || confidence < high || confidence < mid,
    ms: performance.now() - t0,
    packId: manifest.id || 'digit-fraction-v1',
    backend: manifest.backend || 'en_PP-OCRv4_mobile_rec',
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

function measureScore(text, conf, tag) {
  let s = conf || 0
  if (looksLikeMeasureHead(text)) s += 0.15
  if (/\d/.test(text)) s += 0.05
  if (/\b(fl\s*oz|ml|cup|limit|lb|oz)\b/i.test(text)) s += 0.08
  if (tag === 'red_interior') s += 0.04
  if (tag === 'ink') s += 0.02
  return s
}

/**
 * Multi-crop PP-OCR recognition: red interior, ink-bbox, bands, invert variants.
 */
export async function readBestDigitRoi(canvas, options = {}) {
  if (!session) return null
  const preferPostedDigit = options.redCircle === true
  const candidates = []
  if (options.redCircle !== false) {
    try {
      const crop = cropRedCircleInterior(canvas)
      if (crop) candidates.push({ canvas: crop, tag: 'red_interior' })
    } catch {
      /* optional */
    }
  }
  try {
    candidates.push({ canvas: inkBboxCrop(canvas), tag: 'ink' })
  } catch {
    /* optional */
  }
  candidates.push({ canvas, tag: 'full' })
  try {
    candidates.push({ canvas: bandCrop(canvas, 0.15, 0.55), tag: 'band_top' })
    candidates.push({ canvas: bandCrop(canvas, 0.35, 0.75), tag: 'band_mid' })
    candidates.push({ canvas: bandCrop(canvas, 0.5, 0.95), tag: 'band_bot' })
  } catch {
    /* optional */
  }
  // invert full for light-on-dark labels
  try {
    candidates.push({ canvas: invertCanvas(canvas), tag: 'invert' })
  } catch {
    /* optional */
  }

  let best = null
  const lines = []
  for (const c of candidates) {
    try {
      const r = await readDigitRoi(c.canvas)
      if (!r || !r.text) continue
      lines.push({ text: r.text, confidence: r.confidence, tag: c.tag })
      const score = measureScore(r.text, r.confidence, c.tag)
      if (!best || score > best._score) best = { ...r, roi: c.tag, _score: score }
    } catch {
      /* one roi optional */
    }
  }
  // Join SPEED + LIMIT + digits when fragmented across crops
  if (lines.length) {
    const joined = joinMeasureFragments(lines)
    if (joined && looksLikeMeasureHead(joined.text)) {
      const score = measureScore(joined.text, joined.confidence, 'joined')
      if (!best || score > (best._score || 0)) {
        best = {
          text: joined.text,
          confidence: joined.confidence,
          uncertain: false,
          ms: best?.ms || 0,
          packId: manifest?.id || 'digit-fraction-v1',
          backend: manifest?.backend || 'en_PP-OCRv4_mobile_rec',
          roi: 'joined',
          _score: score,
        }
      }
    }
  }
  if (best) {
    best.postedDigitContext = preferPostedDigit
    delete best._score
  }
  return best
}

function joinMeasureFragments(lines) {
  const texts = lines.map((l) => String(l.text || '').trim()).filter(Boolean)
  const hasSpeed = texts.some((t) => /^SPEED$/i.test(t))
  const hasLimit = texts.some((t) => /^LIMIT$/i.test(t))
  const digit = texts.find((t) => /^\d{1,3}$/.test(t))
  if (hasSpeed && hasLimit && digit) {
    const conf =
      lines.reduce((a, l) => a + (l.confidence || 0), 0) / Math.max(1, lines.length)
    return { text: `SPEED LIMIT ${digit}`, confidence: conf }
  }
  if (hasLimit && digit) {
    const conf =
      lines.reduce((a, l) => a + (l.confidence || 0), 0) / Math.max(1, lines.length)
    return { text: `LIMIT ${digit}`, confidence: conf }
  }
  return null
}

/** True if string looks like a measure (units / fractions / primes / LIMIT). */
export function looksLikeMeasureHead(text) {
  const t = String(text || '').trim()
  if (!t) return false
  if (/[½¼¾⅓⅔⅛]/.test(t)) return true
  if (/['′″"]/.test(t)) return true
  if (/\b(lb|oz|cups?|ft|in|mph|miles?|tbsp|tsp|psi|fl|mL|ml|LIMIT|Max)\b/i.test(t)) return true
  if (/°\s*F\b|\d+\s*°\s*F\b/i.test(t)) return true
  if (/\$|\/lb/i.test(t)) return true
  if (/^\d{1,3}$/.test(t)) return true
  if (/^LIMIT\s+\d{1,3}$/i.test(t)) return true
  if (/^SPEED\s+LIMIT\s+\d{1,3}$/i.test(t)) return true
  if (/\d+\s*\/\s*\d+/.test(t)) return true
  return false
}

/**
 * Soft postProcess: measure head on ROI; model wins + uncertain on conflict;
 * weak/empty head → keep Tesseract + uncertain.
 */
function promotePostedLimitText(text) {
  const raw = String(text || '').trim()
  if (/\bLIMIT\s+\d{1,3}\b/i.test(raw)) return raw
  const bare = raw.replace(/[)\].,;:]+$/g, '').trim()
  // Measure-head US/CA/UK path: bare posted digits need LIMIT for mph→km/h.
  if (/^\d{1,3}$/.test(bare)) return `LIMIT ${bare}`
  return raw
}

export async function applyDigitHeadPostProcess(best, canvas) {
  if (!session || !canvas || !canvas.width) return best
  try {
    const red = !!best?.signLayout?.found
    const head = await readBestDigitRoi(canvas, { redCircle: red })
    if (!head?.text) {
      return {
        ...best,
        text: promotePostedLimitText(best?.text),
        uncertain: true,
        digitHead: { used: false, reason: 'head_empty', confidence: head?.confidence },
      }
    }
    const tess = String(best?.text || '')
    const headClean = String(head.text || '').replace(/[)\].,;:]+$/g, '').trim()
    head.text = headClean
    // Latin PP-OCR dict has no ½ — painted 2½" often becomes 29"/21" etc. Flag uncertain.
    if (/^\d{2,}\s*["″]$/.test(headClean)) {
      head.uncertain = true
    }
    const priceLikeTess = /\$|\/\s*lb|\/lb|¢/i.test(tess)
    const layoutLim = tess.match(/\bLIMIT\s+(\d{1,3})\b/i)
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
        text: promotePostedLimitText(best?.text),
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
