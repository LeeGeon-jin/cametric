/**
 * IndexedDB history + localStorage preferences (PROMPT_SPEC).
 */

const DB_NAME = 'cametric'
const DB_VERSION = 1
const STORE = 'history'
const PREF_KEY = 'cametric.prefs.v1'

/** 35 UI languages — complete packs under i18n/*.json */
export const SUPPORTED_LANGS = [
  'en',
  'bg',
  'hr',
  'cs',
  'da',
  'nl',
  'et',
  'fi',
  'fr',
  'de',
  'el',
  'hu',
  'ga',
  'it',
  'lv',
  'lt',
  'mt',
  'pl',
  'pt',
  'ro',
  'sk',
  'sl',
  'es',
  'sv',
  'zh',
  'zh-TW',
  'ja',
  'ko',
  'th',
  'vi',
  'km',
  'ms',
  'id',
  'fil',
  'ru',
]

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, {
          keyPath: 'id',
          autoIncrement: true,
        })
        store.createIndex('by_ts', 'ts')
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function addHistoryEntry(entry) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    const payload = {
      ts: entry.ts || Date.now(),
      text: entry.text || '',
      results: entry.results || [],
      thumb: entry.thumb || null,
      image: entry.image || null,
    }
    const req = store.add(payload)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function listHistory(limit = 50) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const idx = tx.objectStore(STORE).index('by_ts')
    const req = idx.openCursor(null, 'prev')
    const out = []
    req.onsuccess = () => {
      const cursor = req.result
      if (!cursor || out.length >= limit) {
        resolve(out)
        return
      }
      out.push(cursor.value)
      cursor.continue()
    }
    req.onerror = () => reject(req.error)
  })
}

export async function clearHistory() {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const req = tx.objectStore(STORE).clear()
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
  })
}

export function defaultPrefs() {
  return {
    lang: null, // null = no manual choice; rematch navigator each visit
    langManual: false,
    langMigratedV2: false,
    currencyConfig: 'OFF',
    sourceCurrencyConfig: 'OFF',
    srcConfig: 'AUTO',
    industryMode: 'auto',
    installDismissed: false,
  }
}

/**
 * One-time lang migration:
 * - if saved lang === navigator auto-match → treat as auto (clear, rematch)
 * - if saved ≠ auto-match → keep as manual
 * - explicit langManual===true always kept
 */
export function migrateLangPrefs(prefs = null, navigatorLanguages = null) {
  const cur = prefs || readPrefs()
  if (cur.langMigratedV2) return cur
  if (cur.langManual === true) {
    return writePrefs({ langMigratedV2: true })
  }
  if (!cur.lang || !SUPPORTED_LANGS.includes(cur.lang)) {
    return writePrefs({ lang: null, langManual: false, langMigratedV2: true })
  }
  let navList = navigatorLanguages
  if (navList == null && typeof navigator !== 'undefined') {
    navList =
      (navigator.languages && navigator.languages.length
        ? [...navigator.languages]
        : null) ||
      (navigator.language ? [navigator.language] : []) ||
      []
  }
  const auto = mapNavigatorLanguages(navList || [])
  if (cur.lang === auto) {
    return writePrefs({ lang: null, langManual: false, langMigratedV2: true })
  }
  return writePrefs({ langManual: true, langMigratedV2: true })
}

export function readPrefs() {
  try {
    const raw = localStorage.getItem(PREF_KEY)
    if (!raw) return defaultPrefs()
    return { ...defaultPrefs(), ...JSON.parse(raw) }
  } catch {
    return defaultPrefs()
  }
}

export function writePrefs(patch) {
  const next = { ...readPrefs(), ...patch }
  localStorage.setItem(PREF_KEY, JSON.stringify(next))
  return next
}

/**
 * Map one BCP-47 tag to a supported UI lang code, or null if unmatched.
 * zh-TW / zh-HK / zh-MO / zh-Hant → Traditional (zh-TW)
 * zh-CN / zh / zh-Hans → Simplified (zh)
 */
export function mapOneNavigatorLanguage(navLang) {
  if (!navLang) return null
  const raw = String(navLang).trim()
  const lower = raw.toLowerCase().replace(/_/g, '-')

  // Chinese variants first (exact region / script)
  if (
    lower === 'zh-tw' ||
    lower === 'zh-hk' ||
    lower === 'zh-mo' ||
    lower.startsWith('zh-hant') ||
    lower === 'zh-cht'
  ) {
    return 'zh-TW'
  }
  if (
    lower === 'zh-cn' ||
    lower === 'zh-sg' ||
    lower.startsWith('zh-hans') ||
    lower === 'zh-chs' ||
    lower === 'zh'
  ) {
    return 'zh'
  }
  if (lower.startsWith('zh-')) {
    // other zh-* default to Simplified unless clearly TW/HK already handled
    return 'zh'
  }

  // Filipino: fil and historical/alternate Tagalog tag tl
  if (primaryOrFullIsFilipino(lower)) return 'fil'

  // Exact supported codes (case-insensitive primary)
  const primary = lower.split('-')[0]
  for (const code of SUPPORTED_LANGS) {
    if (code.toLowerCase() === lower) return code
  }
  for (const code of SUPPORTED_LANGS) {
    if (code.includes('-')) continue
    if (code.toLowerCase() === primary) return code
  }
  return null
}

function primaryOrFullIsFilipino(lower) {
  const primary = lower.split('-')[0]
  return primary === 'fil' || primary === 'tl' || lower === 'fil' || lower === 'tl'
}

/**
 * Walk navigator.languages (or a single language) → first supported match.
 * Unmatched → English (default).
 */
export function mapNavigatorLanguages(languages) {
  const list = Array.isArray(languages)
    ? languages
    : languages
      ? [languages]
      : []
  for (const tag of list) {
    const mapped = mapOneNavigatorLanguage(tag)
    if (mapped && SUPPORTED_LANGS.includes(mapped)) return mapped
  }
  return 'en'
}

/** @deprecated use mapNavigatorLanguages — kept for callers */
export function mapNavigatorLanguage(navLang) {
  return mapNavigatorLanguages(navLang ? [navLang] : [])
}

if (typeof window !== 'undefined') {
  window.CAMetricStorage = {
    addHistoryEntry,
    listHistory,
    clearHistory,
    readPrefs,
    writePrefs,
    migrateLangPrefs,
    mapNavigatorLanguage,
    mapNavigatorLanguages,
    mapOneNavigatorLanguage,
    SUPPORTED_LANGS,
    defaultPrefs,
  }
}
