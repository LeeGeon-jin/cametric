/**
 * Main UI orchestrator (PROMPT_SPEC + Q7 layout + fix-11).
 */

import { CameraController } from './camera.js'
import { recognizeImage, mapBoxesToFullFrame } from './ocr-worker.js'
import {
  analyzeText,
  fetchFxRates,
  getCrossRate,
  sourceCurrency,
  synthesizeBoxesFromHits,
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
  showInstallHint()
}

function i18nStrings() {
  return {
    unit_jin: t('unit_jin', '斤'),
    unit_sheng: t('unit_sheng', '升'),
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

function setStatus(msg) {
  const el = $('statusText')
  if (el) el.textContent = msg || ''
}

function renderResultsList(results) {
  const list = $('resultsList')
  if (!list) return
  list.innerHTML = ''
  if (!results.length) {
    list.innerHTML = `<li class="text-slate-400 text-sm">${t('no_hits', 'No imperial units detected')}</li>`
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

function findBoxForHit(hit, fullBoxes, index) {
  if (!fullBoxes?.length) return null
  const raw = String(hit.raw || '').toLowerCase()
  const byText = fullBoxes.find(
    (b) =>
      raw &&
      b.label &&
      (raw.includes(String(b.label).toLowerCase()) ||
        String(b.label).toLowerCase().includes(raw)),
  )
  if (byText) return byText
  // Indexed synthetic boxes from Manual Analyze
  if (fullBoxes[index]?.synthetic) return fullBoxes[index]
  return null
}

function placeDomBubbles(enriched, fullBoxes) {
  const container = $('overlayContainer')
  if (!container) return
  container.innerHTML = ''
  enriched.forEach((hit, i) => {
    const bubble = document.createElement('div')
    bubble.className =
      'pointer-events-none absolute z-20 max-w-[70%] rounded-md bg-slate-950/90 border border-emerald-400/70 text-emerald-300 text-xs sm:text-sm font-semibold px-2 py-1 shadow-lg animate-pulse-once'
    bubble.textContent = hit.label || hit.metricLabel || ''

    const word = findBoxForHit(hit, fullBoxes, i)
    if (word && camera) {
      // Place label beside OCR/synthetic bbox (right edge), letterbox-aware
      const p = camera.contentNormToElementNorm(
        Math.min(0.92, (word.x1 ?? word.x0 ?? 0) + 0.012),
        word.y0 ?? 0,
      )
      bubble.style.left = `${p.x * 100}%`
      bubble.style.top = `${p.y * 100}%`
      bubble.style.transform = 'translateY(-10%)'
    } else {
      bubble.style.left = '12%'
      bubble.style.top = `${18 + i * 8}%`
    }
    container.appendChild(bubble)
  })
}

let camera

async function refreshFx() {
  try {
    const fx = await fetchFxRates()
    state.fx = fx
    setNetworkStatus(navigator.onLine, !!fx.stale)
    setStatus(
      fx.stale
        ? t('fx_stale', 'Using cached FX rates')
        : t('fx_ok', 'FX rates ready'),
    )
  } catch (err) {
    setNetworkStatus(navigator.onLine, true)
    setStatus(t('fx_fail', 'FX unavailable — units only'))
    console.warn(err)
  }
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
  setStatus(t('scanning', 'Scanning…'))
  clearOverlayDom()

  try {
    const { canvas: crop, full, offset } = camera.snapFocalRegion()
    if (full) camera.setContentSize(full.width, full.height)
    const frozenUrl = camera.showFrozen(full || crop)
    setStatus(t('ocr_running', 'OCR running…'))

    const ocr = await recognizeImage(crop, (m) => {
      if (m?.status === 'recognizing text' && m.progress != null) {
        setStatus(`${t('ocr_running', 'OCR running…')} ${Math.round(m.progress * 100)}%`)
      }
    })

    const fullBoxes = mapBoxesToFullFrame(ocr.boxes, offset)
    const opts = engineOptions()
    const results = analyzeText(ocr.text, opts)

    const labelBoxes = results.map((r, idx) => {
      const word = fullBoxes.find(
        (b) =>
          r.raw &&
          b.label &&
          r.raw.toLowerCase().includes(String(b.label).toLowerCase()),
      )
      if (word) return { ...word, label: r.label }
      return {
        x0: 0.1,
        y0: 0.15 + idx * 0.08,
        x1: 0.55,
        y1: 0.2 + idx * 0.08,
        label: r.label,
      }
    })
    camera.drawBBoxes(labelBoxes.length ? labelBoxes : fullBoxes)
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
    )
  } catch (err) {
    console.error(err)
    setStatus(`${t('error', 'Error')}: ${err.message || err}`)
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
    setStatus(t('currency_set', 'Currency updated'))
  })
  $('industryMode')?.addEventListener('change', (e) => {
    writePrefs({ industryMode: e.target.value })
  })
  $('langSelect')?.addEventListener('change', async (e) => {
    const next = e.target.value
    writePrefs({ lang: next, langManual: true, langMigratedV2: true })
    await loadI18n(next)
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
    setStatus(t('camera_ready', 'Align label in the box, then snap'))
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
    renderResultsList([])
    camera.resumeLive()
    setStatus(t('camera_ready', 'Align label in the box, then snap'))
  })
  $('installDismiss')?.addEventListener('click', () => {
    writePrefs({ installDismissed: true })
    $('installHint')?.classList.add('hidden')
  })

  $('manualAnalyze')?.addEventListener('click', () => {
    const text = $('manualInput')?.value || ''
    const results = analyzeText(text, engineOptions())
    // Manual path has no Tesseract word boxes — synthesize so chips sit beside
    // word-sized regions (demonstrates bbox-side placement, not left stack).
    const boxes = synthesizeBoxesFromHits(results)
    if (camera) {
      const vw = $('videoFeed')?.videoWidth || 1080
      const vh = $('videoFeed')?.videoHeight || 1920
      camera.setContentSize(vw, vh)
      camera.drawBBoxes(boxes.map((b, idx) => ({ ...b, label: results[idx]?.label || b.label })))
    }
    renderResultsList(results)
    placeDomBubbles(results, boxes)
  })

  bindDoubleSnap()
  showInstallHint()
  await refreshFx()

  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('./sw.js')
    } catch (err) {
      console.warn('SW register failed', err)
    }
  }
}

init()
