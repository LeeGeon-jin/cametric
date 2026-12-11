/**
 * Canada imperial pack — RUNTIME DISABLED.
 * Classifier download/load/score is off; OCR stays on the stock Tesseract path.
 * Labels helpers remain exported for offline/tests only (not applied at shutter).
 */
import {
  CA_IMPERIAL_CLASSES,
  isImperialClass,
  ocrHintsForClass,
} from './ca-imperial-labels.js'

/** Hard kill switch: no pack fetch, no ONNX, no OCR hint injection. */
export const CA_IMPERIAL_RUNTIME_DISABLED = true

/** @type {string|null} last fetch URL (tests: must stay null while disabled) */
export let __lastPackFetchUrl = null

export async function ensureCaImperialPack() {
  // Do not download or load ONNX / ORT / manifest.
  __lastPackFetchUrl = null
  return {
    ok: false,
    reason: 'ca_imperial_runtime_disabled',
    disabled: true,
    offlineFallback: true,
  }
}

export function caImperialPackReady() {
  return false
}

export function resetCaImperialPack() {
  __lastPackFetchUrl = null
}

/** Always false while runtime is disabled — no region may load the pack. */
export function shouldUseCaImperialPack(_region, _srcConfig) {
  return false
}

/** No-op while disabled. */
export async function scoreImperialCrop(_canvas) {
  return null
}

export { CA_IMPERIAL_CLASSES, isImperialClass, ocrHintsForClass }
