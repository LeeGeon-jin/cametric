/**
 * Browser helpers for v2: compress → /api/recognize, and render the export image.
 */

import {
  RECOGNIZE_MAX_EDGE,
  box2dToRect,
  fitLongEdge,
  sanitizeItems,
} from './recognize-items.js'
import { apiUrl, nativePlugin } from './native-platform.js'

export class RecognizeError extends Error {
  constructor(code, message, status = 0) {
    super(message || code)
    this.code = code
    this.status = status
  }
}

/** Draw any image source onto a canvas whose long edge is ≤ 1280px. */
export function compressToCanvas(source, maxEdge = RECOGNIZE_MAX_EDGE) {
  const sw = source.videoWidth || source.naturalWidth || source.width
  const sh = source.videoHeight || source.naturalHeight || source.height
  const { width, height } = fitLongEdge(sw, sh, maxEdge)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').drawImage(source, 0, 0, width, height)
  return canvas
}

export function canvasToJpegDataUrl(canvas, quality = 0.82) {
  return canvas.toDataURL('image/jpeg', quality)
}

export function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new RecognizeError('bad_image', 'Could not read image'))
    }
    img.src = url
  })
}

/**
 * POST the compressed JPEG data URL to the serverless proxy.
 * @returns {Promise<object[]>} sanitized items
 */
export async function recognizeImage(imageDataUrl, country, { endpoint = apiUrl('/api/recognize'), fetchImpl } = {}) {
  const doFetch = fetchImpl || globalThis.fetch.bind(globalThis)
  let res
  try {
    res = await doFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: imageDataUrl, country }),
    })
  } catch {
    throw new RecognizeError('network', 'Network unavailable')
  }
  let data = null
  try {
    data = await res.json()
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) {
    const code = data?.error?.code || (res.status === 429 ? 'rate_limited' : 'upstream_error')
    throw new RecognizeError(code, data?.error?.message, res.status)
  }
  return sanitizeItems(data?.items)
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/**
 * Paint metric labels over their box_2d regions (covering the imperial text).
 * `overlays`: [{ label, box_2d }]. Used for the export canvas.
 */
export function drawOverlays(ctx, width, height, overlays) {
  for (const o of overlays) {
    const r = box2dToRect(o.box_2d, width, height)
    const pad = Math.max(3, Math.round(height * 0.006))
    let fontPx = Math.max(12, Math.min(r.h * 0.85, Math.round(height * 0.045)))
    ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, sans-serif`
    let tw = ctx.measureText(o.label).width
    const maxW = Math.max(r.w, width * 0.5)
    while (tw + pad * 2 > maxW && fontPx > 10) {
      fontPx -= 1
      ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, sans-serif`
      tw = ctx.measureText(o.label).width
    }
    const bw = Math.max(r.w, tw + pad * 2)
    const bh = Math.max(r.h, fontPx + pad * 2)
    let bx = r.x + r.w / 2 - bw / 2
    let by = r.y + r.h / 2 - bh / 2
    bx = Math.min(Math.max(0, bx), width - bw)
    by = Math.min(Math.max(0, by), height - bh)
    ctx.fillStyle = 'rgba(2, 6, 23, 0.92)'
    roundRect(ctx, bx, by, bw, bh, 6)
    ctx.fill()
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = '#6ee7b7'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(o.label, bx + bw / 2, by + bh / 2 + 1)
  }
}

/** Frozen JPEG + overlays → export canvas (full frozen resolution). */
export async function renderExportCanvas(imageDataUrl, overlays) {
  const img = await new Promise((resolve, reject) => {
    const i = new Image()
    i.onload = () => resolve(i)
    i.onerror = () => reject(new RecognizeError('bad_image', 'Could not read image'))
    i.src = imageDataUrl
  })
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth || img.width
  canvas.height = img.naturalHeight || img.height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  drawOverlays(ctx, canvas.width, canvas.height, overlays)
  return canvas
}

export function canvasToJpegBlob(canvas, quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new RecognizeError('export_failed', 'Export failed'))),
      'image/jpeg',
      quality,
    )
  })
}

async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(bin)
}

/**
 * Save to photo album: device gallery in the Android app (its WebView supports neither
 * Web Share nor blob downloads), Web Share with files on supporting (mobile) browsers,
 * else a plain <a download> JPEG.
 * @returns {Promise<'saved'|'shared'|'downloaded'|'cancelled'>}
 */
export async function saveToAlbum(blob, filename = 'cametric.jpg', nav = globalThis.navigator) {
  const album = nativePlugin('PhotoAlbum')
  if (album) {
    await album.saveJpeg({ filename, data: await blobToBase64(blob) })
    return 'saved'
  }
  const file = new File([blob], filename, { type: 'image/jpeg' })
  if (nav?.share && nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file] })
      return 'shared'
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return 'downloaded'
}
