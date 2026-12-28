/**
 * Main UI orchestrator (v2: OpenRouter vision via /api/recognize + deterministic local engine).
 */

import { CameraController } from './camera.js'
import { textLooksOcrUncertain } from './ocr-normalize.js'
import {
  RecognizeError,
  canvasToJpegBlob,
  canvasToJpegDataUrl,
  compressToCanvas,
  loadImageFile,
  recognizeImage,
  renderExportCanvas,
  saveToAlbum,
} from './recognize-client.js'
import { convertRecognizedItems } from './recognize-items.js'
import {
  analyzeText,
  resolveConversionText,
  fetchFxRates,
  fxRateAvailable,
  fxSourceName,
  FX_STALE_MS,
  TARGET_FX_CURRENCIES,
  currencyOptionLabel,
  inferRegionPreset,
  resolveFxSourceOptions,
  sourceCurrency,
  isUscaukContext,
} from './engine.js'
import { resolveAutoRegion, regionFromLocaleTz } from './region-locate.js'
import { appEngineOptions } from './app-engine-options.js'
import { formatFxStatusMessage as formatFxStatusMessagePure } from './fx-status.js'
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
import { isNativeApp } from './native-platform.js'

export { appEngineOptions } from './app-engine-options.js'
export { formatFxStatusMessage as formatFxStatusMessageForTest } from './fx-status.js'

const state = {
  fx: null,
  busy: false,
  i18n: {},
  lang: 'en',
  lastResults: [],
  lastRawText: '',
  /** v2 vision: sanitized API items, converted rows, frozen JPEG */
  lastItems: [],
  lastConverted: [],
  frozenUrl: '',
  country: 'OTHER',
  statusKey: null,
  /** R19: GPS → IP → locale resolved region { region, source, country } */
  location: null,
}

const $ = (id) => document.getElementById(id)

function locationRegionForOpts() {
  const loc = state.location
  if (!loc || !loc.region) return ''
  return String(loc.region).toUpperCase()
}

function locationCountryForOpts() {
  const c = state.location?.country
  return c ? String(c).toUpperCase() : ''
}

function locationTerritoryForOpts() {
  return !!state.location?.territory || false
}

function currencyLocale() {
  return state.lang === 'zh' ? 'zh-CN' : state.lang === 'zh-TW' ? 'zh-TW' : state.lang || 'en'
}

/** R13 #11: collapsed select shows short ISO (SBD); expanded list shows full names. */
function paintFxSelectLabels(sel, { expanded = false } = {}) {
  if (!sel) return
  const locale = currencyLocale()
  for (const opt of sel.options) {
    if (opt.value === 'OFF') continue
    const full = opt.dataset.fullLabel || currencyOptionLabel(opt.value, locale)
    opt.dataset.fullLabel = full
    if (expanded) {
      opt.textContent = full
    } else {
      // Selected row: short code; others keep full so open list is readable once expanded handler runs
      opt.textContent = opt.value === sel.value ? opt.value : full
    }
  }
  // When collapsed, force the selected option text to the short code
  if (!expanded) {
    const cur = sel.selectedOptions?.[0]
    if (cur && cur.value !== 'OFF') cur.textContent = cur.value
  }
}

function wireFxSelectShortLabels(sel) {
  if (!sel || sel.dataset.shortLabelWired === '1') return
  sel.dataset.shortLabelWired = '1'
  sel.addEventListener('focus', () => paintFxSelectLabels(sel, { expanded: true }))
  sel.addEventListener('mousedown', () => paintFxSelectLabels(sel, { expanded: true }))
  sel.addEventListener('blur', () => paintFxSelectLabels(sel, { expanded: false }))
  sel.addEventListener('change', () => paintFxSelectLabels(sel, { expanded: false }))
}

/** Fill a currency <select> with OFF + every language-table ISO code. */
function populateFxSelect(sel, selected, offKey, offFallback) {
  if (!sel) return
  const keep = selected || sel.value || 'OFF'
  const offLabel = t(offKey, offFallback)
  sel.innerHTML = ''
  const off = document.createElement('option')
  off.value = 'OFF'
  off.setAttribute('data-i18n', offKey)
  off.textContent = offLabel
  sel.appendChild(off)
  const locale = currencyLocale()
  for (const code of TARGET_FX_CURRENCIES) {
    const opt = document.createElement('option')
    opt.value = code
    const full = currencyOptionLabel(code, locale)
    opt.dataset.fullLabel = full
    opt.textContent = full
    sel.appendChild(opt)
  }
  if ([...sel.options].some((o) => o.value === keep)) sel.value = keep
  else sel.value = 'OFF'
  wireFxSelectShortLabels(sel)
  paintFxSelectLabels(sel, { expanded: false })
}

/** Target currency FX select. */
function populateCurrencySelect(selected) {
  populateFxSelect(
    $('currencyConfig'),
    selected,
    'currency_off',
    'OFF · target',
  )
}

/** Source currency select (from X → target). */
function populateSourceCurrencySelect(selected) {
  populateFxSelect(
    $('sourceCurrencyConfig'),
    selected,
    'source_currency_off',
    'OFF · source',
  )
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
  populateCurrencySelect($('currencyConfig')?.value || 'OFF')
  populateSourceCurrencySelect($('sourceCurrencyConfig')?.value || 'OFF')
  showInstallHint()
  setNetworkStatus(navigator.onLine, !!state.fx?.stale)
  refreshDynamicUiAfterLang()
}

/** Build FX status line from cached dataDate/source (never leave `{d}`/`{s}`). */
function formatFxStatusMessage(fx, { stale = false } = {}) {
  if (!fx) return t('fx_fail', 'FX unavailable — units only')
  const { date, src } = formatFxStatus(fx)
  return formatFxStatusMessagePure(
    { ...fx, dataDate: date || fx.dataDate, sourceName: src || fx.sourceName },
    {
      fx_ok: t('fx_ok', 'FX {d} · {s}'),
      fx_stale: t('fx_stale', 'Using cached FX {d} · {s}'),
      fx_fail: t('fx_fail', 'FX unavailable — units only'),
    },
    { stale },
  )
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
  } else if (state.statusKey === 'auto_capture_ready') {
    setStatus(t('auto_capture_ready'), 'auto_capture_ready')
  } else if (state.statusKey === 'network_required') {
    setStatus(t('network_required'), 'network_required')
  } else if (state.statusKey === 'rate_limited') {
    setStatus(t('rate_limited'), 'rate_limited')
  } else if (state.statusKey === 'recognize_failed') {
    setStatus(t('recognize_failed'), 'recognize_failed')
  } else if (state.statusKey === 'fx_ok' || state.statusKey === 'fx_stale') {
    // R12 #1: re-paint with dataDate/source — never raw `{d}` / `{s}`
    updateFxTimeLabel(state.fx)
    const stale = state.statusKey === 'fx_stale' || !!state.fx?.stale
    setStatus(formatFxStatusMessage(state.fx, { stale }), stale ? 'fx_stale' : 'fx_ok')
  } else if (state.statusKey === 'fx_fail') {
    setStatus(t('fx_fail', 'FX unavailable — units only'), 'fx_fail')
  } else if (state.statusKey === 'currency_set') {
    setStatus(t('currency_set', 'Currency updated'), 'currency_set')
  }

  // Always refresh the dock FX chip on lang change
  updateFxTimeLabel(state.fx)

  if (state.lastItems.length) {
    applyRecognition(state.lastItems)
  } else if (state.lastRawText) {
    const results = analyzeText(state.lastRawText, engineOptions(state.lastRawText))
    state.lastResults = results
    renderResultsList(results)
  } else if (state.lastResults?.length) {
    renderResultsList(state.lastResults)
  }
}

function i18nStrings() {
  return {
    unit_sheng: t('unit_sheng', 'L'),
    apparel_eu_cn: t('apparel_eu_cn', 'EU/CN'),
    apparel_cn: t('apparel_cn', 'CN'),
    fx_unavailable: t('fx_unavailable', '{code} unavailable'),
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
  // Keep install hint from overlapping the results panel on short phones.
  const install = $('installHint')
  if (install && results?.length) {
    install.classList.add('hidden')
  } else if (install && !readPrefs().installDismissed) {
    showInstallHint()
  }
  if (!results.length) {
    return
  }
  for (const r of results) {
    const li = document.createElement('li')
    li.className =
      'rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 flex justify-between gap-2 items-center'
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
}

/** Paint metric chips in place over the frozen image at each item's box_2d. */
function renderInPlaceOverlay(converted) {
  const container = $('overlayContainer')
  if (!container) return
  container.innerHTML = ''
  const lay = camera?.contentLayout()
  if (!lay) return
  for (const row of converted) {
    const [ymin, xmin, ymax, xmax] = row.item.box_2d
    const x = lay.offsetX + (xmin / 1000) * lay.dispW
    const y = lay.offsetY + (ymin / 1000) * lay.dispH
    const w = ((xmax - xmin) / 1000) * lay.dispW
    const h = ((ymax - ymin) / 1000) * lay.dispH
    const chip = document.createElement('div')
    chip.className =
      'metric-chip pointer-events-none absolute z-20 rounded-md bg-slate-950/95 border border-emerald-400/80 text-emerald-300 font-bold px-1 shadow-lg animate-pulse-once'
    chip.textContent = row.label
    chip.dataset.label = row.label
    chip.style.visibility = 'hidden'
    container.appendChild(chip)
    let font = Math.max(11, Math.min(26, h * 0.8))
    chip.style.fontSize = `${font}px`
    const maxW = lay.hostW * 0.94
    while (chip.offsetWidth > maxW && font > 9) {
      font -= 1
      chip.style.fontSize = `${font}px`
    }
    const cw = Math.max(w, chip.offsetWidth)
    const ch = Math.max(h, chip.offsetHeight)
    chip.style.width = `${cw}px`
    chip.style.height = `${ch}px`
    const left = Math.min(Math.max(0, x + w / 2 - cw / 2), Math.max(0, lay.hostW - cw))
    const top = Math.min(Math.max(0, y + h / 2 - ch / 2), Math.max(0, lay.hostH - ch))
    chip.style.left = `${left}px`
    chip.style.top = `${top}px`
    chip.style.visibility = 'visible'
  }
}

function setFrozenUi(frozen) {
  $('retakeBtn')?.classList.toggle('hidden', !frozen)
  $('saveAlbumBtn')?.classList.toggle('hidden', !(frozen && state.lastConverted.length))
}

let camera

function formatFxStatus(fx) {
  if (!fx) return ''
  const date = fx.dataDate || fx.dateKey || ''
  const src = fx.sourceName || fxSourceName(fx.sourceUrl) || (fx.source === 'cache' ? 'cache' : 'fx')
  return { date, src }
}

function updateFxTimeLabel(fx) {
  const el = $('fxTimeLabel')
  if (!el) return
  if (!fx?.rates) {
    el.textContent = ''
    return
  }
  const { date, src } = formatFxStatus(fx)
  const tpl = fx.stale
    ? t('fx_time_stale', 'FX {d} · {s} (stale)')
    : t('fx_time_ok', 'FX {d} · {s}')
  el.textContent = tpl.replace(/\{d\}/g, date || '—').replace(/\{s\}/g, src || 'fx')
  el.title = `${date || '—'} ${src || 'fx'}`
}

async function refreshFx({ force = false } = {}) {
  try {
    const fx = await fetchFxRates({ force, maxAgeMs: FX_STALE_MS })
    state.fx = fx
    setNetworkStatus(navigator.onLine, !!fx.stale)
    updateFxTimeLabel(fx)
    const cur = $('currencyConfig')?.value
    const twdNote =
      cur === 'TWD' && !fxRateAvailable('TWD', fx)
        ? ` — ${t('fx_unavailable', '{code} unavailable').replace('{code}', 'TWD')}`
        : ''
    setStatus(
      formatFxStatusMessage(fx, { stale: !!fx.stale }) + twdNote,
      fx.stale ? 'fx_stale' : 'fx_ok',
    )
  } catch (err) {
    setNetworkStatus(navigator.onLine, true)
    updateFxTimeLabel(state.fx)
    setStatus(t('fx_fail', 'FX unavailable — units only'), 'fx_fail')
    console.warn(err)
  }
}

function resolvedSrcConfig(text = '') {
  const prefs = readPrefs()
  const manual = $('srcConfig')?.value || prefs.srcConfig || 'AUTO'
  const languages =
    typeof navigator !== 'undefined' && Array.isArray(navigator.languages)
      ? [...navigator.languages]
      : []
  if (state.lang) languages.unshift(state.lang)
  if (prefs.lang) languages.push(prefs.lang)
  if (typeof navigator !== 'undefined' && navigator.language) {
    languages.push(navigator.language)
  }
  return inferRegionPreset({
    manualSrc: manual,
    text,
    lang: state.lang || prefs.lang || (typeof navigator !== 'undefined' ? navigator.language : '') || '',
    languages,
    timeZone:
      (typeof Intl !== 'undefined' &&
        Intl.DateTimeFormat().resolvedOptions().timeZone) ||
      '',
    locationRegion: locationRegionForOpts(),
  })
}

function engineOptions(text = '') {
  const prefs = readPrefs()
  const currencyConfig = $('currencyConfig')?.value || prefs.currencyConfig || 'OFF'
  const sourceCurrencyConfig =
    $('sourceCurrencyConfig')?.value || prefs.sourceCurrencyConfig || 'OFF'
  const manualSrc = $('srcConfig')?.value || prefs.srcConfig || 'AUTO'
  const srcConfig = resolvedSrcConfig(text || state.lastRawText || '')
  const lang = state.lang || prefs.lang || 'en'
  const languages =
    (typeof navigator !== 'undefined' && navigator.languages && [...navigator.languages]) ||
    (typeof navigator !== 'undefined' && navigator.language ? [navigator.language] : [])
  const timeZone =
    (typeof Intl !== 'undefined' && Intl.DateTimeFormat().resolvedOptions().timeZone) || ''
  const locationRegion = locationRegionForOpts()
  return appEngineOptions({
    text: text || state.lastRawText || '',
    lang,
    manualSrc,
    srcConfig,
    sourceCurrencyConfig,
    currencyConfig,
    languages,
    timeZone,
    locationRegion,
    locationSource: state.location?.source || '',
    locationCountry: locationCountryForOpts(),
    locationTerritory: locationTerritoryForOpts(),
    fxCache: state.fx,
    strings: i18nStrings(),
  })
}

/** R20: locale/TZ immediately so shutter + Manual Analyze never wait on GPS/IP. */
function seedLocationFromLocale() {
  const prefs = readPrefs()
  const manualSrc = $('srcConfig')?.value || prefs.srcConfig || 'AUTO'
  const languages =
    (typeof navigator !== 'undefined' && navigator.languages && [...navigator.languages]) ||
    (typeof navigator !== 'undefined' && navigator.language ? [navigator.language] : [])
  const timeZone =
    (typeof Intl !== 'undefined' && Intl.DateTimeFormat().resolvedOptions().timeZone) || ''
  const man = String(manualSrc || 'AUTO').toUpperCase()
  if (man && man !== 'AUTO') {
    let region = 'OTHER'
    if (man === 'UK' || man === 'GB' || man === 'GBP') region = 'UK'
    else if (man === 'CA' || man === 'CAD') region = 'CA'
    else if (man === 'US' || man === 'USD') region = 'US'
    state.location = { region, source: 'manual', country: region === 'OTHER' ? null : region }
  } else {
    const region = regionFromLocaleTz({
      lang: state.lang || prefs.lang || '',
      languages,
      timeZone,
    })
    state.location = {
      region,
      source: 'locale',
      country: region === 'OTHER' ? null : region,
    }
  }
  if (typeof window !== 'undefined') window.__cametricLocation = state.location
  return state.location
}

/**
 * R19/R20: GPS → free IP → language/TZ. Manual src lock unchanged.
 * Inject hooks via window.__cametricRegionHooks for permanent Playwright tests.
 * Does not block shutter/manual — call after seedLocationFromLocale().
 */
async function refreshLocationRegion() {
  const prefs = readPrefs()
  const manualSrc = $('srcConfig')?.value || prefs.srcConfig || 'AUTO'
  const hooks =
    (typeof window !== 'undefined' && window.__cametricRegionHooks) || {}
  const languages =
    (typeof navigator !== 'undefined' && navigator.languages && [...navigator.languages]) ||
    (typeof navigator !== 'undefined' && navigator.language ? [navigator.language] : [])
  const timeZone =
    (typeof Intl !== 'undefined' && Intl.DateTimeFormat().resolvedOptions().timeZone) || ''
  try {
    const resolved = await resolveAutoRegion({
      manualSrc,
      lang: state.lang || prefs.lang || '',
      languages,
      timeZone,
      geolocation: hooks.geolocation,
      fetchImpl: hooks.fetchImpl,
      endpoints: hooks.endpoints,
      skipGps: !!hooks.skipGps,
      skipIp: !!hooks.skipIp,
      gpsResult: hooks.gpsResult,
      ipResult: hooks.ipResult,
      ipCountry: hooks.ipCountry,
      lat: hooks.lat,
      lng: hooks.lng,
      ignoreOffline: !!hooks.ignoreOffline,
    })
    state.location = resolved
    if (typeof window !== 'undefined') {
      window.__cametricLocation = resolved
    }
    return resolved
  } catch (err) {
    const fallback = {
      region: inferRegionPreset({
        manualSrc,
        lang: state.lang || prefs.lang || '',
        languages,
        timeZone,
      }),
      source: 'locale',
      country: null,
      error: String(err?.message || err),
    }
    if (
      fallback.region === 'US' &&
      !isUscaukContext({
        manualSrc: 'AUTO',
        srcConfig: 'US',
        lang: state.lang || prefs.lang || '',
        languages,
        timeZone,
      })
    ) {
      fallback.region = 'OTHER'
    }
    state.location = fallback
    if (typeof window !== 'undefined') window.__cametricLocation = fallback
    return fallback
  }
}


/** Convert sanitized API items with the deterministic engine and paint list + in-place overlay. */
function applyRecognition(items) {
  const converted = convertRecognizedItems(items, {
    country: state.country,
    engineOptions: (text) => engineOptions(text),
  })
  state.lastItems = items
  state.lastConverted = converted
  state.lastResults = converted.map((r) => ({ ...r.hit, raw: r.item.raw_text, label: r.label }))
  state.lastRawText = ''
  renderResultsList(state.lastResults)
  renderInPlaceOverlay(converted)
  setFrozenUi(true)
  return converted
}

function resetToLive({ keepStatus = false } = {}) {
  clearOverlayDom()
  state.lastRawText = ''
  state.lastItems = []
  state.lastConverted = []
  state.frozenUrl = ''
  renderResultsList([])
  camera?.resumeLive()
  camera?.resetMotionWatch()
  setFrozenUi(false)
  if (!keepStatus) {
    setStatus(t('auto_capture_ready'), 'auto_capture_ready')
  }
  void restoreLostCamera()
}

function recognitionErrorKey(err) {
  if (err instanceof RecognizeError) {
    if (err.code === 'rate_limited') return 'rate_limited'
    if (err.code === 'network') return 'network_required'
  }
  return 'recognize_failed'
}

/** Freeze the (already ≤1280px) canvas, call /api/recognize, overlay converted values. */
async function runRecognition(canvas, { auto = false } = {}) {
  if (state.busy) return
  if (!navigator.onLine) {
    setStatus(t('network_required'), 'network_required')
    return
  }
  state.busy = true
  $('shutterBtn')?.setAttribute('disabled', 'true')
  $('uploadBtn')?.setAttribute('disabled', 'true')
  clearOverlayDom()
  state.lastItems = []
  state.lastConverted = []
  try {
    const dataUrl = canvasToJpegDataUrl(canvas)
    state.frozenUrl = camera.showFrozen(dataUrl)
    camera.setContentSize(canvas.width, canvas.height)
    setFrozenUi(true)
    setStatus(t('recognizing'), 'recognizing')

    const country = resolvedSrcConfig('')
    state.country = country
    const items = await recognizeImage(dataUrl, country)
    const converted = applyRecognition(items)

    await addHistoryEntry({
      ts: Date.now(),
      text: items.map((i) => i.raw_text).join(' | '),
      results: state.lastResults,
      thumb: camera.thumbDataUrl(canvas),
      image: dataUrl,
    })

    setStatus(
      converted.length
        ? t('done_hits', `Found ${converted.length} conversion(s)`).replace(
            '{n}',
            String(converted.length),
          )
        : t('done_none', 'Scan complete — no units found'),
      converted.length ? 'done_hits' : 'done_none',
    )
  } catch (err) {
    console.error(err)
    const key = recognitionErrorKey(err)
    resetToLive({ keepStatus: true })
    setStatus(t(key), key)
  } finally {
    state.busy = false
    $('shutterBtn')?.removeAttribute('disabled')
    $('uploadBtn')?.removeAttribute('disabled')
    void auto
  }
}

async function onShutter({ auto = false } = {}) {
  if (state.busy || !camera || camera.frozen) return
  const video = $('videoFeed')
  if (!video || video.readyState < 2) return
  await runRecognition(compressToCanvas(video), { auto })
}

async function onPhotoPicked(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file || state.busy) return
  try {
    const img = await loadImageFile(file)
    await runRecognition(compressToCanvas(img))
  } catch (err) {
    console.error(err)
    setStatus(t('recognize_failed'), 'recognize_failed')
  }
}

async function onSaveAlbum() {
  if (!state.frozenUrl || !state.lastConverted.length) return
  try {
    const canvas = await renderExportCanvas(
      state.frozenUrl,
      state.lastConverted.map((r) => ({ label: r.label, box_2d: r.item.box_2d })),
    )
    const blob = await canvasToJpegBlob(canvas)
    const outcome = await saveToAlbum(blob, `cametric-${Date.now()}.jpg`)
    if (outcome !== 'cancelled') setStatus(t('album_saved'), 'album_saved')
  } catch (err) {
    console.error(err)
    setStatus(`${t('error', 'Error')}: ${err.message || err}`, 'error')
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

  if ($('srcConfig')) $('srcConfig').value = prefs.srcConfig || 'AUTO'
  populateCurrencySelect(prefs.currencyConfig || 'OFF')
  populateSourceCurrencySelect(prefs.sourceCurrencyConfig || 'OFF')
  if ($('langSelect')) $('langSelect').value = lang

  $('srcConfig')?.addEventListener('change', (e) => {
    writePrefs({ srcConfig: e.target.value })
    // Manual region lock / AUTO re-resolve GPS→IP→locale
    void refreshLocationRegion()
  })
  $('currencyConfig')?.addEventListener('change', (e) => {
    writePrefs({ currencyConfig: e.target.value })
    const code = e.target.value
    if (code !== 'OFF' && state.fx && !fxRateAvailable(code, state.fx)) {
      setStatus(
        t('fx_unavailable', '{code} unavailable').replace('{code}', code),
        'fx_unavailable',
      )
    } else {
      setStatus(t('currency_set', 'Currency updated'), 'currency_set')
    }
    updateFxTimeLabel(state.fx)
  })
  $('sourceCurrencyConfig')?.addEventListener('change', (e) => {
    writePrefs({ sourceCurrencyConfig: e.target.value })
    setStatus(t('currency_set', 'Currency updated'), 'currency_set')
    updateFxTimeLabel(state.fx)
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
  if (isNativeApp() || readPrefs().installDismissed) {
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
  if (el.closest('#retakeBtn, #resultsList, #statusText, button, a, select, details, summary, input, textarea, label')) {
    return false
  }
  return !!(el.closest('#videoFeed, #frozenCanvasFrame, #overlayContainer') ||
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

async function startCamera() {
  const ok = await camera.start()
  if (!ok) return
  camera.setContentSize(
    $('videoFeed')?.videoWidth || 1280,
    $('videoFeed')?.videoHeight || 720,
  )
  setStatus(t('auto_capture_ready'), 'auto_capture_ready')
  camera.startMotionWatch(() => void onShutter({ auto: true }), {
    onHold: () => {
      if (!state.busy && !camera.frozen) setStatus(t('auto_capture_hold'), 'auto_capture_hold')
    },
  })
}

/** Reopen the camera after Android took it away in the background; a frozen result stays up. */
async function restoreLostCamera() {
  if (!isNativeApp() || state.busy || document.hidden) return
  if (!camera || camera.frozen || !camera.streamLost()) return
  await startCamera()
}

async function init() {
  document.documentElement.classList.toggle('native-app', isNativeApp())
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
  window.addEventListener('offline', () => {
    setNetworkStatus(false, true)
    setStatus(t('network_required'), 'network_required')
  })

  camera = new CameraController({
    video: $('videoFeed'),
    frozenImg: $('frozenCanvasFrame'),
    onError: (err) => {
      setStatus(
        t(
          'camera_error',
          'Camera blocked — use HTTPS / allow permission',
        ) + `: ${err.message || err}`,
      )
    },
  })

  await startCamera()
  document.addEventListener('visibilitychange', () => void restoreLostCamera())

  // R20: locale/TZ immediately; GPS/IP updates region later (never block shutter/manual)
  if (typeof window !== 'undefined') {
    window.__cametricRefreshLocation = refreshLocationRegion
    window.__cametricGetLocation = () => state.location
  }
  seedLocationFromLocale()
  void refreshLocationRegion()

  $('shutterBtn')?.addEventListener('click', () => void onShutter())
  $('uploadBtn')?.addEventListener('click', () => $('photoInput')?.click())
  $('photoInput')?.addEventListener('change', onPhotoPicked)
  $('saveAlbumBtn')?.addEventListener('click', onSaveAlbum)
  window.addEventListener('resize', () => {
    if (state.lastConverted.length) renderInPlaceOverlay(state.lastConverted)
  })
  $('historyBtn')?.addEventListener('click', openHistory)
  $('historyClose')?.addEventListener('click', closeHistory)
  $('historyClear')?.addEventListener('click', async () => {
    await clearHistory()
    openHistory()
  })
  $('retakeBtn')?.addEventListener('click', () => resetToLive())
  $('installDismiss')?.addEventListener('click', () => {
    writePrefs({ installDismissed: true })
    $('installHint')?.classList.add('hidden')
  })

  $('manualAnalyze')?.addEventListener('click', () => {
    const text = $('manualInput')?.value || ''
    const results = analyzeText(text, engineOptions(text))
    // Manual Analyze: list only — no fake overlay boxes
    state.lastRawText = text
    state.lastItems = []
    state.lastConverted = []
    clearOverlayDom()
    renderResultsList(results)
    setFrozenUi(!!camera?.frozen)
    const uncertain = textLooksOcrUncertain(text)
    const hitMsg = results.length
      ? t('done_hits', `Found ${results.length} conversion(s)`).replace(
          '{n}',
          String(results.length),
        )
      : t('done_none', 'Scan complete — no units found')
    if (uncertain) {
      setStatus(
        results.length
          ? `${hitMsg} · ${t('ocr_uncertain', 'OCR uncertain — retake or use Manual OCR')}`
          : t('ocr_uncertain', 'OCR uncertain — retake or use Manual OCR'),
        'ocr_uncertain',
      )
    } else if (($('srcConfig')?.value || 'AUTO') === 'AUTO') {
      const inferred = resolvedSrcConfig(text)
      setStatus(results.length ? `${hitMsg} · ${inferred}` : hitMsg, results.length ? 'done_hits' : 'done_none')
    } else {
      setStatus(hitMsg, results.length ? 'done_hits' : 'done_none')
    }
  })

  bindDoubleSnap()
  showInstallHint()
  await refreshFx({ force: false })

  // The APK already ships these files; a service worker would serve stale ones after an app update.
  if ('serviceWorker' in navigator && !isNativeApp()) {
    try {
      await navigator.serviceWorker.register('./sw.js')
    } catch (err) {
      console.warn('SW register failed', err)
    }
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  init()
}
