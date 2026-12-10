/**
 * Pure FX status line helpers (no DOM) — shared by app.js and tests (R12/R13).
 */

export function formatFxStatusMessage(fx, strings = {}, { stale = false } = {}) {
  if (!fx) return strings.fx_fail || 'FX unavailable — units only'
  const date = fx.dataDate || fx.dateKey || '—'
  const src = fx.sourceName || 'fx'
  const tpl =
    stale || fx.stale
      ? strings.fx_stale || 'Using cached FX {d} · {s}'
      : strings.fx_ok || 'FX {d} · {s}'
  return String(tpl).replace(/\{d\}/g, date).replace(/\{s\}/g, src)
}
