/**
 * Tesseract.js OCR wrapper — local vendor build (offline); prefers focal-box crops.
 */

let workerPromise = null

function resolveAsset(path) {
  return new URL(path, document.baseURI).toString()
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
      tessedit_char_whitelist:
        "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ$£°./-#'\"%() ",
      preserve_interword_spaces: '1',
    })
    return worker
  })()
  return workerPromise
}

/**
 * Recognize image/canvas. Returns text + normalized boxes (0–1 within the image).
 */
export async function recognizeImage(canvasOrDataUrl, onProgress) {
  const worker = await getOcrWorker(onProgress)
  const result = await worker.recognize(canvasOrDataUrl)
  const text = result?.data?.text || ''
  const width = result?.data?.imageWidth || canvasOrDataUrl.width || 1
  const height = result?.data?.imageHeight || canvasOrDataUrl.height || 1
  const words = result?.data?.words || []
  const boxes = words
    .filter((w) => w.text && w.bbox)
    .map((w) => ({
      x0: w.bbox.x0 / width,
      y0: w.bbox.y0 / height,
      x1: w.bbox.x1 / width,
      y1: w.bbox.y1 / height,
      label: w.text,
      confidence: w.confidence,
    }))
  return { text, boxes, confidence: result?.data?.confidence ?? null, width, height }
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
  window.CAMetricOcr = { getOcrWorker, recognizeImage, mapBoxesToFullFrame, terminateOcr }
}
