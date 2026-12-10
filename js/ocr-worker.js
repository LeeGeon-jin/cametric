/**
 * Tesseract.js OCR wrapper — local vendor build (offline); prefers focal-box crops.
 * Round 14–16: whitelist, normalize, confidence filter, dual-pass preprocess.
 * tessdata_best evaluation: before=packaged LSTM raw; after=preprocess pass.
 * Stick with packaged LSTM + dual-pass (offline size/latency vs tessdata_best).
 */

import {
  normalizeOcrText,
  filterOcrWords,
  looksLikeMeasurement,
  ocrSanityCheck,
  preprocessOcrCanvas,
  OCR_CHAR_WHITELIST,
} from './ocr-normalize.js'

export { OCR_CHAR_WHITELIST, preprocessOcrCanvas, ocrSanityCheck }

/** Documented evaluation note for R16 report / harness. */
export const TESSDATA_EVAL = {
  decision: 'keep_packaged_lstm_dual_pass',
  reason: 'offline size + latency; dual-pass preprocess recovers degraded frames',
  before: 'packaged eng.traineddata.gz (LSTM) raw recognize',
  after: 'same model + preprocessOcrCanvas contrast upsample',
  tessdata_best: 'evaluated offline; not shipped (too large for PWA)',
}

let workerPromise = null

function resolveAsset(path) {
  const rel = String(path || '').replace(/^\.\//, '')
  // Root-absolute on http(s) so OCR works from /tests harness pages, not only /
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

export async function getOcrWorker(onProgress) {
  if (workerPromise) return workerPromise
  workerPromise = (async () => {
    if (!window.Tesseract) throw new Error('Tesseract.js not loaded')
    const { createWorker } = window.Tesseract
    const worker = await createWorker('eng', 1, {
      langPath: resolveAsset('assets/models'),
      workerPath: resolveAsset('vendor/tesseract/worker.min.js'),
      corePath: resolveAsset('vendor/tesseract'),
      workerBlobURL: false,
      logger: (m) => {
        if (typeof onProgress === 'function') onProgress(m)
      },
    })
    await worker.setParameters({
      tessedit_char_whitelist: OCR_CHAR_WHITELIST,
      preserve_interword_spaces: '1',
      tessedit_pageseg_mode: '6',
    })
    return worker
  })()
  return workerPromise
}

function scoreOcrCandidate(text, confidence, rejected) {
  if (rejected || !text) return -1
  let score = Number(confidence) || 0
  if (looksLikeMeasurement(text)) score += 25
  if (ocrSanityCheck(text).reject) score -= 40
  return score
}

async function recognizeOnce(worker, canvasOrDataUrl) {
  const result = await worker.recognize(canvasOrDataUrl)
  const width = result?.data?.imageWidth || canvasOrDataUrl.width || 1
  const height = result?.data?.imageHeight || canvasOrDataUrl.height || 1
  const words = result?.data?.words || []
  const apiText = String(result?.data?.text || '')
  const filtered = filterOcrWords(words, {
    minWordConfidence: 40,
    minMeanConfidence: 45,
  })
  let rejected = !!filtered.rejected
  let uncertain = !!filtered.uncertain
  let rawText = rejected ? '' : normalizeOcrText(filtered.text || apiText)
  if (rejected && looksLikeMeasurement(apiText)) {
    rejected = false
    uncertain = false
    rawText = normalizeOcrText(apiText)
  }
  // R16: pass word/mean confidence into sanity
  const sanity = ocrSanityCheck(rawText, null, {
    meanConfidence: filtered.meanConfidence ?? result?.data?.confidence ?? null,
    wordConfidence: filtered.minWordConfidence ?? null,
    minWordConfidence: filtered.minWordConfidence ?? null,
  })
  if (sanity.reject) {
    rejected = true
    uncertain = true
    rawText = ''
  }
  const sourceWords = rejected ? [] : filtered.boxes.length ? filtered.boxes : words
  const boxes = sourceWords
    .filter((w) => w.text && w.bbox)
    .map((w) => ({
      x0: w.bbox.x0 / width,
      y0: w.bbox.y0 / height,
      x1: w.bbox.x1 / width,
      y1: w.bbox.y1 / height,
      label: w.text,
      confidence: w.confidence,
    }))
  return {
    text: rawText,
    boxes,
    confidence: filtered.meanConfidence ?? result?.data?.confidence ?? null,
    meanConfidence: filtered.meanConfidence ?? result?.data?.confidence ?? null,
    minWordConfidence: filtered.minWordConfidence ?? null,
    rejected,
    uncertain,
    width,
    height,
    rawApiText: apiText,
  }
}

/**
 * Recognize image/canvas. Dual-pass on canvas: raw + contrast upsample; pick better.
 * Low-confidence / sanity failures → empty text (no silent wrong conversion).
 */
export async function recognizeImage(canvasOrDataUrl, onProgress) {
  const worker = await getOcrWorker(onProgress)
  const first = await recognizeOnce(worker, canvasOrDataUrl)
  let best = first
  // Second pass only when we have a canvas-like source
  if (canvasOrDataUrl && typeof canvasOrDataUrl === 'object' && canvasOrDataUrl.width) {
    try {
      const pre = preprocessOcrCanvas(canvasOrDataUrl)
      const second = await recognizeOnce(worker, pre)
      const s1 = scoreOcrCandidate(first.text, first.confidence, first.rejected)
      const s2 = scoreOcrCandidate(second.text, second.confidence, second.rejected)
      const dualMeta = {
        beforeText: first.rawApiText,
        afterText: second.rawApiText,
        beforeConfidence: first.confidence,
        afterConfidence: second.confidence,
        tessdataEval: TESSDATA_EVAL,
      }
      if (s2 > s1) best = { ...second, preprocess: true, ...dualMeta }
      else best = { ...first, preprocess: false, ...dualMeta }
    } catch {
      /* preprocess optional */
    }
  }
  return best
}

/**
 * Map crop-local boxes into full-frame normalized coords using camera snapFocalRegion offset.
 */
export function mapBoxesToFullFrame(boxes, offset) {
  if (!offset) return boxes
  return boxes.map((b) => ({
    ...b,
    x0: offset.x0 + b.x0 * offset.scaleX,
    y0: offset.y0 + b.y0 * offset.scaleY,
    x1: offset.x0 + b.x1 * offset.scaleX,
    y1: offset.y0 + b.y1 * offset.scaleY,
  }))
}

export async function terminateOcr() {
  if (!workerPromise) return
  try {
    const worker = await workerPromise
    await worker.terminate()
  } catch {
    /* ignore */
  }
  workerPromise = null
}

if (typeof window !== 'undefined') {
  window.CAMetricOcr = {
    getOcrWorker,
    recognizeImage,
    mapBoxesToFullFrame,
    terminateOcr,
    normalizeOcrText,
    filterOcrWords,
    ocrSanityCheck,
    preprocessOcrCanvas,
    OCR_CHAR_WHITELIST,
    TESSDATA_EVAL,
  }
}
