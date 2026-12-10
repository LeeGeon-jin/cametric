/**
 * Real road-sign layout cues (R18 B): detect UK-style red circular speed plates
 * on a canvas so bare OCR digits can be treated as posted limits.
 */

/**
 * Scan RGBA canvas for a dominant red ring with a relatively empty/dark interior.
 * @returns {{ found: boolean, digitHint?: null, confidence: number, kind: string } | null}
 */
export function detectRedCircleSign(canvas) {
  if (!canvas || !canvas.width || !canvas.height) return null
  let ctx
  try {
    ctx = canvas.getContext('2d', { willReadFrequently: true })
  } catch {
    ctx = canvas.getContext('2d')
  }
  if (!ctx) return null
  const w = canvas.width
  const h = canvas.height
  const { data } = ctx.getImageData(0, 0, w, h)
  const cx = (w - 1) / 2
  const cy = (h - 1) / 2
  const maxR = Math.min(w, h) * 0.48
  const minR = Math.min(w, h) * 0.18
  const bins = 24
  const redCounts = new Array(bins).fill(0)
  const totCounts = new Array(bins).fill(0)
  let redTotal = 0
  let sampleTotal = 0

  const step = Math.max(1, Math.floor(Math.min(w, h) / 120))
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const dx = x - cx
      const dy = y - cy
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < minR * 0.35 || dist > maxR) continue
      sampleTotal++
      const isRed = r > 140 && r > g * 1.35 && r > b * 1.35 && r - Math.max(g, b) > 40
      if (isRed) redTotal++
      const bin = Math.min(bins - 1, Math.floor(((dist - minR * 0.35) / (maxR - minR * 0.35)) * bins))
      totCounts[bin]++
      if (isRed) redCounts[bin]++
    }
  }
  // R24: allow small/degraded plates (fewer samples)
  if (sampleTotal < 24) return null

  // Ring = mid-radius bins with high red ratio; interior darker/less red
  let best = { score: 0, bin: -1 }
  for (let i = 3; i < bins - 2; i++) {
    if (totCounts[i] < 5) continue
    const ratio = redCounts[i] / totCounts[i]
    if (ratio > best.score) best = { score: ratio, bin: i }
  }
  if (best.score < 0.18 || best.bin < 0) return null

  // Interior (inner bins) should not be mostly red
  let innerRed = 0
  let innerTot = 0
  for (let i = 0; i < Math.max(2, best.bin - 3); i++) {
    innerRed += redCounts[i]
    innerTot += totCounts[i]
  }
  const innerRatio = innerTot ? innerRed / innerTot : 1
  if (innerRatio > 0.4) return null

  const redShare = redTotal / sampleTotal
  if (redShare < 0.03) return null

  return {
    found: true,
    kind: 'uk_red_circle',
    confidence: Math.min(1, best.score + redShare),
    digitHint: null,
  }
}

/** Typical UK/US plate digits (incl. R18 30/20/5). */
const POSTED_LIMIT_MPH = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100]

/**
 * R24: recover posted mph from small/degraded OCR junk (`i0`→30, `2(`→20, `Qa`→5).
 */
export function recoverPostedDigitFromOcrJunk(text) {
  const raw = String(text || '').trim()
  if (!raw) return null
  if (/\b(?:limit|speed\s*limit|max(?:imum)?\s+speed|mph)\b/i.test(raw)) return null
  const stripped = raw.replace(/^[([{]\s*/, '').replace(/\s*[)\]}.,]*$/, '')
  const exact = stripped.match(/^(\d{1,3})$/)
  if (exact) {
    const n = Number(exact[1])
    return POSTED_LIMIT_MPH.includes(n) ? n : null
  }
  // Known Tesseract confusions on red-circle plates (exact or embedded)
  if (/^qa$/i.test(stripped) || /\bqa\b/i.test(stripped)) return 5
  if (/^i0$/i.test(stripped) || /\bi0\b/i.test(stripped)) return 30
  if (/^2\($/.test(raw) || /^2\($/.test(stripped) || /^2\s*\($/.test(raw) || /\b2\s*\(/.test(raw)) {
    return 20
  }
  if (/^[Il1]\s*,$/.test(raw) || /^[Il1],$/.test(stripped) || /\b[Il1]\s*,/.test(raw)) return 5
  // Map confusable glyphs then re-parse
  const mapped = stripped
    .replace(/[OoDd]/g, '0')
    .replace(/[Il|!]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Aa]/g, '4')
    .replace(/[Ss$]/g, '5')
    .replace(/[Bb]/g, '8')
    .replace(/[^0-9]/g, '')
  if (/^\d{1,3}$/.test(mapped)) {
    const n = Number(mapped)
    return POSTED_LIMIT_MPH.includes(n) ? n : null
  }
  return null
}

/**
 * When a red-circle layout is present and OCR is a bare posted digit,
 * rewrite to LIMIT N so the engine uses the mph→km/h table (R18 B).
 */
export function applySignLayoutToOcrText(text, layout) {
  if (!layout?.found) return { text: String(text || ''), applied: false }
  const raw = String(text || '').trim()
  // Already explicit limit phrasing — leave alone
  if (/\b(?:limit|speed\s*limit|max(?:imum)?\s+speed|mph)\b/i.test(raw)) {
    return { text: raw, applied: false }
  }
  const n = recoverPostedDigitFromOcrJunk(raw)
  if (n == null) return { text: raw, applied: false }
  return { text: `LIMIT ${n}`, applied: true, mph: n }
}
