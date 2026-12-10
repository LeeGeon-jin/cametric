/**
 * Tesseract.js OCR wrapper — local vendor build (offline); prefers focal-box crops.
 * Round 14: expanded whitelist, normalize confusions, reject silent low-confidence junk.
 */

import {
  normalizeOcrText,
  filterOcrWords,
  looksLikeMeasurement,
  OCR_CHAR_WHITELIST,
} from './ocr-normalize.js'

export { OCR_CHAR_WHITELIST }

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
      // Slightly favor dictionary + word spacing for price tags / signs
      tessedit_pageseg_mode: '6',
    })
    return worker
  })()
  return workerPromise
}

/**
 * Recognize image/canvas. Returns text + normalized boxes (0–1 within the image).
 * Low-confidence garbage is dropped rather than shown as a wrong conversion.
 */
export async function recognizeImage(canvasOrDataUrl, onProgress) {
  const worker = await getOcrWorker(onProgress)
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
  let rawText = rejected ? '' : normalizeOcrText(filtered.text || apiText)
  // Short grocery / road labels often score low; keep when pattern is clear
  if (rejected && looksLikeMeasurement(apiText)) {
    rejected = false
    rawText = normalizeOcrText(apiText)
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
    rejected,
    width,
    height,
  }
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
    OCR_CHAR_WHITELIST,
  }
}
