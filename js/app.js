/**
 * Main UI orchestrator (PROMPT_SPEC + Q7 layout + fix-11).
 */

import { CameraController } from './camera.js'
import { recognizeImage, mapBoxesToFullFrame } from './ocr-worker.js'
import {
  analyzeText,
  fetchFxRates,
  fxIsFresh,
  FX_STALE_MS,
  getCrossRate,
  resolveBubbleLayout,
  sourceCurrency,
} from './engine.js'
import {
  addHistoryEntry,
  listHistory,
  clearHistory,
  readPrefs,
  writePrefs,
  migrateLangPrefs,
  mapNavigatorLanguages,
  SUPPORTED_LANGS,
} from './storage.js'

const state = {
  fx: null,
  busy: false,
  i18n: {},
  lang: 'en',
  lastResults: [],
  lastRawText: '',
  lastBoxes: [],
  statusKey: null,
  fxTimer: null,
}

const $ = (id) => document.getElementById(id)

function industryFromSrc() {
  const industryEl = $('industryMode')
  if (industryEl && industryEl.value) return industryEl.value
  return 'auto'
}

async function loadI18n(lang) {
  const code = SUPPORTED_LANGS.includes(lang) ? lang : 'en'
  const res = await fetch(`i18n/${code}.json`, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`i18n ${code} missing`)
  state.i18n = await res.json()
  state.lang = code
  document.documentElement.lang =
    code === 'zh' ? 'zh-CN' : code === 'zh-TW' ? 'zh-TW' : code
  applyI18n()
}

function t(key, fallback = '') {
  return state.i18n[key] || fallback || key
}

function localeForLang(code) {
  if (code === 'zh') return 'zh-CN'
  if (code === 'zh-TW') return 'zh-TW'
  if (code === 'fil') return 'fil-PH'
  return code
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n')
    if (key) el.textContent = t(key)
  })
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder')
    if (key) el.setAttribute('placeholder', t(key))
  })
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria')
    if (key) el.setAttribute('aria-label', t(key))
  })
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title')
    if (key) el.setAttribute('title', t(key))
  })
  document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
    const key = el.getAttribute('data-i18n-alt')
    if (key) el.setAttribute('alt', t(key))
  })
  const langSelect = $('langSelect')
  if (langSelect) langSelect.value = state.lang
  // Keep selected <option> values; refresh option labels via data-i18n above.
  showInstallHint()
  setNetworkStatus(navigator.onLine, !!state.fx?.stale)
  refreshDynamicUiAfterLang()
}

/** Re-apply status / results / overlay labels after a language pack load. */
function refreshDynamicUiAfterLang() {
  if (state.statusKey === 'done_hits' && state.lastResults?.length) {
    setStatus(
      t('done_hits', `Found ${state.lastResults.length} conversion(s)`).replace(
        '{n}',
        String(state.lastResults.length),
      ),
      'done_hits',
    )
  } else if (state.statusKey === 'done_none') {
    setStatus(t('done_none', 'Scan complete — no units found'), 'done_none')
  } else if (state.statusKey === 'camera_ready') {
    setStatus(t('camera_ready', 'Align label in the box, then snap'), 'camera_ready')
  } else if (state.statusKey === 'fx_ok') {
    setStatus(t('fx_ok', 'FX rates ready'), 'fx_ok')
  } else if (state.statusKey === 'fx_stale') {
    setStatus(t('fx_stale', 'Using cached FX rates'), 'fx_stale')
  } else if (state.statusKey === 'fx_fail') {
    setStatus(t('fx_fail', 'FX unavailable — units only'), 'fx_fail')
  } else if (state.statusKey === 'currency_set') {
    setStatus(t('currency_set', 'Currency updated'), 'currency_set')
  }

  if (state.lastRawText) {
    const results = analyzeText(state.lastRawText, engineOptions())
    state.lastResults = results
    renderResultsList(results)
    if (state.lastBoxes?.length && camera) {
      placeDomBubbles(results, state.lastBoxes)
    }
  } else if (state.lastResults?.length) {
    renderResultsList(state.lastResults)
  }
}

function i18nStrings() {
  return {
    unit_sheng: t('unit_sheng', 'L'),
    apparel_eu_cn: t('apparel_eu_cn', 'EU/CN'),
    apparel_cn: t('apparel_cn', 'CN'),
  }
}

function setNetworkStatus(online, staleFx = false) {
  const dot = $('networkStatus')
  if (!dot) return
  dot.title = online
    ? staleFx
      ? t('net_stale', 'Online (FX cache stale)')
      : t('net_online', 'Online')
    : t('net_offline', 'Offline')
  dot.classList.toggle('bg-emerald-400', online && !staleFx)
  dot.classList.toggle('bg-amber-400', online && staleFx)
  dot.classList.toggle('bg-rose-500', !online)
  dot.classList.toggle('animate-pulse', !online || staleFx)
}

function setStatus(msg, key) {
  const el = $('statusText')
  if (el) el.textContent = msg || ''
  if (arguments.length > 1) state.statusKey = key
}

function renderResultsList(results) {
  const list = $('resultsList')
  if (!list) return
  state.lastResults = results || []
  list.innerHTML = ''
  const panel = $('resultsPanel')
  if (panel) {
    panel.classList.toggle('hidden', !(results && results.length))
    panel.classList.toggle('has-results', !!(results && results.length))
  }
  if (!results.length) {
    return
  }
  for (const r of results) {
    const li = document.createElement('li')
    li.className =
      'rounded-lg bg-slate-800/80 border border-slate-700 px-3 py-2 flex justify-between gap-3 items-start'
    li.innerHTML = `<span class="text-slate-300 text-sm break-all">${escapeHtml(r.raw || '')}</span>
      <span class="text-emerald-300 font-semibold text-sm text-right">${escapeHtml(r.label || r.metricLabel || '')}</span>`
    list.appendChild(li)
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function clearOverlayDom() {
  const overlay = $('overlayContainer')
  if (overlay) overlay.innerHTML = ''
  camera?.clearOverlay()
}

function findBoxForHit(hit, fullBoxes) {
  if (!fullBoxes?.length) return null
  const raw = String(hit.raw || '').toLowerCase()
  return (
    fullBoxes.find(
      (b) =>
        raw &&
        b.label &&
        (raw.includes(String(b.label).toLowerCase()) ||
          String(b.label).toLowerCase().includes(raw)),
    ) || null
  )
}

function rectsOverlap(a, b, pad = 4) {
  return !(
    a.right + pad <= b.left ||
    a.left - pad >= b.right ||
    a.bottom + pad <= b.top ||
    a.top - pad >= b.bottom
  )
}

/** Place DOM chips; Collision avoidance via measured rects after layout, then pulse. */
function placeDomBubbles(enriched, fullBoxes) {
  const container = $('overlayContainer')
  if (!container) return
  container.innerHTML = ''
  state.lastBoxes = fullBoxes || []
  const host = container.getBoundingClientRect()
  const drafts = []

  enriched.forEach((hit, i) => {
    const bubble = document.createElement('div')
    bubble.className =
      'pointer-events-none absolute z-20 max-w-[70%] rounded-md bg-slate-950/90 border border-emerald-400/70 text-emerald-300 text-xs sm:text-sm font-semibold px-2 py-1 shadow-lg'
    bubble.textContent = hit.label || hit.metricLabel || ''
    bubble.style.visibility = 'hidden'
    container.appendChild(bubble)

    const word = findBoxForHit(hit, fullBoxes)
    let leftPct
    let topPct
    if (word && camera) {
      const p = camera.contentNormToElementNorm(
        Math.min(0.92, (word.x1 ?? word.x0 ?? 0) + 0.012),
        word.y0 ?? 0,
      )
      leftPct = p.x * 100
      topPct = p.y * 100
    } else {
      leftPct = 52
      topPct = 18 + i * 8
    }
    bubble.style.left = `${leftPct}%`
    bubble.style.top = `${topPct}%`
    bubble.style.transform = 'translateY(-10%)'
    void bubble.offsetWidth
    const br = bubble.getBoundingClientRect()
    drafts.push({
      el: bubble,
      leftPct,
      topPct,
      widthPx: br.width || 80,
      heightPx: br.height || 28,
    })
  })

  resolveBubbleLayout(drafts, { width: host.width, height: host.height })
  for (const d of drafts) {
    d.el.style.left = `${d.leftPct}%`
    d.el.style.top = `${Math.min(88, d.topPct)}%`
    d.el.style.visibility = 'visible'
    // Animate only after measured placement (A2)
    requestAnimationFrame(() => d.el.classList.add('animate-pulse-once'))
  }
}

let camera

function formatFxLocalTime(fx) {
  const ts = fx?.fetchedAt
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleTimeString(localeForLang(state.lang), {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return new Date(ts).toLocaleTimeString()
  }
}

function updateFxTimeLabel(fx) {
  const el = $('fxTimeLabel')
  if (!el) return
  if (!fx?.fetchedAt) {
    el.textContent = ''
    return
  }
  const when = formatFxLocalTime(fx)
  el.textContent = fx.stale
    ? t('fx_time_stale', 'FX {t} (stale)').replace('{t}', when)
    : t('fx_time_ok', 'FX {t}').replace('{t}', when)
  el.title = when
}

async function refreshFx({ force = false } = {}) {
  try {
    const fx = await fetchFxRates({ force, maxAgeMs: FX_STALE_MS })
    state.fx = fx
    setNetworkStatus(navigator.onLine, !!fx.stale)
    updateFxTimeLabel(fx)
    setStatus(
      fx.stale
        ? t('fx_stale', 'Using cached FX rates')
        : t('fx_ok', 'FX rates ready'),
      fx.stale ? 'fx_stale' : 'fx_ok',
    )
  } catch (err) {
    setNetworkStatus(navigator.onLine, true)
    updateFxTimeLabel(state.fx)
    setStatus(t('fx_fail', 'FX unavailable — units only'), 'fx_fail')
    console.warn(err)
  }
}

function startFxTimer() {
  if (state.fxTimer) clearInterval(state.fxTimer)
  state.fxTimer = setInterval(() => {
    if (!navigator.onLine) return
    if (!fxIsFresh(state.fx, Date.now(), FX_STALE_MS)) {
      refreshFx({ force: true })
    }
  }, FX_STALE_MS)
}

function engineOptions() {
  const prefs = readPrefs()
  const currencyConfig = $('currencyConfig')?.value || prefs.currencyConfig || 'OFF'
  const srcConfig = $('srcConfig')?.value || prefs.srcConfig || 'US'
  const src = sourceCurrency(srcConfig)
  return {
    targetCurrency: currencyConfig,
    sourceCurrency: src,
    srcConfig,
    industryMode: industryFromSrc(),
    fxCache: state.fx,
    exchangeRate:
      currencyConfig !== 'OFF'
        ? getCrossRate(src, currencyConfig, state.fx)
        : null,
    includeCurrencyHits: currencyConfig !== 'OFF',
    strings: i18nStrings(),
  }
}

async function onShutter() {
  if (state.busy) return
  if (!camera) return
  state.busy = true
  $('shutterBtn')?.setAttribute('disabled', 'true')
  setStatus(t('scanning', 'Scanning…'), 'scanning')
  clearOverlayDom()
  // A7: refresh FX on snap when stale
  if (!fxIsFresh(state.fx, Date.now(), FX_STALE_MS)) {
    await refreshFx({ force: true })
  }

  try {
    const { canvas: crop, full, offset } = camera.snapFocalRegion()
    if (full) camera.setContentSize(full.width, full.height)
    const frozenUrl = camera.showFrozen(full || crop)
    setStatus(t('ocr_running', 'OCR running…'), 'ocr_running')

    const ocr = await recognizeImage(crop, (m) => {
      if (m?.status === 'recognizing text' && m.progress != null) {
        setStatus(
          `${t('ocr_running', 'OCR running…')} ${Math.round(m.progress * 100)}%`,
          'ocr_running',
        )
      }
    })

    const fullBoxes = mapBoxesToFullFrame(ocr.boxes, offset)
    const opts = engineOptions()
    const results = analyzeText(ocr.text, opts)
    state.lastRawText = ocr.text
    state.lastBoxes = fullBoxes

    // Canvas = rectangles only; DOM = single chip set (no duplicate labels)
    const rectBoxes = results
      .map((r) => findBoxForHit(r, fullBoxes))
      .filter(Boolean)
      .map((b) => ({ ...b, label: undefined }))
    camera.drawBBoxes(rectBoxes.length ? rectBoxes : fullBoxes.map((b) => ({ ...b, label: undefined })), {
      drawLabels: false,
    })
    placeDomBubbles(results, fullBoxes)
    renderResultsList(results)

    await addHistoryEntry({
      ts: Date.now(),
      text: ocr.text,
      results,
      thumb: camera.thumbDataUrl(full || crop),
      image: frozenUrl,
    })

    setStatus(
      results.length
        ? t('done_hits', `Found ${results.length} conversion(s)`).replace(
            '{n}',
            String(results.length),
          )
        : t('done_none', 'Scan complete — no units found'),
      results.length ? 'done_hits' : 'done_none',
    )
  } catch (err) {
    console.error(err)
    setStatus(`${t('error', 'Error')}: ${err.message || err}`, 'error')
    camera.resumeLive()
  } finally {
    state.busy = false
    $('shutterBtn')?.removeAttribute('disabled')
  }
}

async function openHistory() {
  const panel = $('historyPanel')
  const list = $('historyList')
  if (!panel || !list) return
  panel.classList.remove('hidden')
  list.innerHTML = `<li class="text-slate-400">${t('loading', 'Loading…')}</li>`
  const rows = await listHistory(40)
  list.innerHTML = ''
  if (!rows.length) {
    list.innerHTML = `<li class="text-slate-400">${t('history_empty', 'No history yet')}</li>`
    return
  }
  const loc = localeForLang(state.lang)
  for (const row of rows) {
    const li = document.createElement('li')
    li.className = 'rounded-lg border border-slate-700 bg-slate-800/60 p-3 space-y-2'
    const when = new Date(row.ts).toLocaleString(loc)
    const summary = (row.results || [])
      .slice(0, 4)
      .map((r) => r.label || r.metricLabel)
      .join(' · ')
    li.innerHTML = `
      <div class="flex gap-3">
        ${row.thumb ? `<img src="${row.thumb}" alt="" class="w-16 h-16 object-cover rounded-md border border-slate-600"/>` : ''}
        <div class="min-w-0 flex-1">
          <div class="text-xs text-slate-400">${escapeHtml(when)}</div>
          <div class="text-sm text-emerald-300 mt-1 break-words">${escapeHtml(summary || t('no_hits', 'No hits'))}</div>
        </div>
      </div>`
    list.appendChild(li)
  }
}

function closeHistory() {
  $('historyPanel')?.classList.add('hidden')
}

/**
 * Only langSelect (langManual) persists lang.
 * migrateLangPrefs clears old auto-persisted langs once.
 */
function resolveStartupLang() {
  migrateLangPrefs()
  const prefs = readPrefs()
  if (prefs.langManual && prefs.lang && SUPPORTED_LANGS.includes(prefs.lang)) {
    return prefs.lang
  }
  const navList =
    (navigator.languages && navigator.languages.length
      ? [...navigator.languages]
      : null) ||
    (navigator.language ? [navigator.language] : []) ||
    []
  return mapNavigatorLanguages(navList)
}

function bindPrefs() {
  const prefs = migrateLangPrefs()
  const lang = resolveStartupLang()

  if ($('srcConfig')) $('srcConfig').value = prefs.srcConfig || 'US'
  if ($('currencyConfig')) $('currencyConfig').value = prefs.currencyConfig || 'OFF'
  if ($('industryMode')) $('industryMode').value = prefs.industryMode || 'auto'
  if ($('langSelect')) $('langSelect').value = lang

  $('srcConfig')?.addEventListener('change', (e) => {
    writePrefs({ srcConfig: e.target.value })
  })
  $('currencyConfig')?.addEventListener('change', (e) => {
    writePrefs({ currencyConfig: e.target.value })
    setStatus(t('currency_set', 'Currency updated'), 'currency_set')
  })
  $('industryMode')?.addEventListener('change', (e) => {
    writePrefs({ industryMode: e.target.value })
  })
  $('langSelect')?.addEventListener('change', async (e) => {
    const next = e.target.value
    writePrefs({ lang: next, langManual: true, langMigratedV2: true })
    await loadI18n(next) // applyI18n → refreshDynamicUiAfterLang
  })

  return lang
}

function showInstallHint() {
  const hint = $('installHint')
  const text = $('installHintText')
  if (!hint || !text) return
  if (readPrefs().installDismissed) {
    hint.classList.add('hidden')
    return
  }
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    // iOS Safari
    navigator.standalone
  if (standalone) {
    hint.classList.add('hidden')
    return
  }
  hint.classList.remove('hidden')
  text.textContent = isIos
    ? t(
        'install_ios',
        'iOS: Safari Share → Add to Home Screen',
      )
    : t(
        'install_android',
        'Install CAMetric on your home screen for app-like use',
      )
}

function isCameraSnapTarget(el) {
  if (!el || !el.closest) return false
  // Only camera media plane — not Live button, results list, or other chrome
  if (el.closest('#resumeBtn, #resultsList, #statusText, button, a, select, details, summary, input, textarea, label')) {
    return false
  }
  return !!(el.closest('#videoFeed, #frozenCanvasFrame, #focalBox, #bboxCanvas, #overlayContainer') ||
    el.id === 'viewport')
}

function bindDoubleSnap() {
  const viewport = $('viewport')
  if (!viewport) return
  let lastTap = 0
  viewport.addEventListener('dblclick', (e) => {
    if (!isCameraSnapTarget(e.target)) return
    e.preventDefault()
    onShutter()
  })
  viewport.addEventListener(
    'touchend',
    (e) => {
      if (!isCameraSnapTarget(e.target)) return
      const now = Date.now()
      if (now - lastTap < 350) {
        e.preventDefault()
        onShutter()
        lastTap = 0
      } else {
        lastTap = now
      }
    },
    { passive: false },
  )
}

async function init() {
  const lang = bindPrefs()
  try {
    await loadI18n(lang)
  } catch {
    await loadI18n('en')
  }

  setNetworkStatus(navigator.onLine, false)
  window.addEventListener('online', () => {
    setNetworkStatus(true, false)
    refreshFx()
  })
  window.addEventListener('offline', () => setNetworkStatus(false, true))

  camera = new CameraController({
    video: $('videoFeed'),
    overlay: $('bboxCanvas'),
    frozenImg: $('frozenCanvasFrame'),
    focalBox: $('focalBox'),
    onError: (err) => {
      setStatus(
        t(
          'camera_error',
          'Camera blocked — use HTTPS / allow permission',
        ) + `: ${err.message || err}`,
      )
    },
  })

  const ok = await camera.start()
  if (ok) {
    camera.setContentSize(
      $('videoFeed')?.videoWidth || 1280,
      $('videoFeed')?.videoHeight || 720,
    )
    setStatus(t('camera_ready', 'Align label in the box, then snap'), 'camera_ready')
  }

  $('shutterBtn')?.addEventListener('click', onShutter)
  $('historyBtn')?.addEventListener('click', openHistory)
  $('historyClose')?.addEventListener('click', closeHistory)
  $('historyClear')?.addEventListener('click', async () => {
    await clearHistory()
    openHistory()
  })
  $('resumeBtn')?.addEventListener('click', () => {
    clearOverlayDom()
    state.lastRawText = ''
    state.lastBoxes = []
    renderResultsList([])
    camera.resumeLive()
    setStatus(t('camera_ready', 'Align label in the box, then snap'), 'camera_ready')
  })
  $('installDismiss')?.addEventListener('click', () => {
    writePrefs({ installDismissed: true })
    $('installHint')?.classList.add('hidden')
  })

  $('manualAnalyze')?.addEventListener('click', () => {
    const text = $('manualInput')?.value || ''
    const results = analyzeText(text, engineOptions())
    // Manual Analyze: list only — no fake overlay boxes
    state.lastRawText = text
    state.lastBoxes = []
    clearOverlayDom()
    renderResultsList(results)
    setStatus(
      results.length
        ? t('done_hits', `Found ${results.length} conversion(s)`).replace(
            '{n}',
            String(results.length),
          )
        : t('done_none', 'Scan complete — no units found'),
      results.length ? 'done_hits' : 'done_none',
    )
  })

  bindDoubleSnap()
  showInstallHint()
  await refreshFx({ force: true })
  startFxTimer()

  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('./sw.js')
    } catch (err) {
      console.warn('SW register failed', err)
    }
  }
}

init()
