/**
 * IndexedDB history + localStorage preferences (PROMPT_SPEC).
 */

const DB_NAME = 'cametric'
const DB_VERSION = 1
const STORE = 'history'
const PREF_KEY = 'cametric.prefs.v1'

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
    lang: null,
    currencyConfig: 'OFF',
    srcConfig: 'US',
    industryMode: 'auto',
  }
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

export function mapNavigatorLanguage(navLang) {
  const l = String(navLang || 'en').toLowerCase()
  if (l.startsWith('zh')) return 'zh'
  if (l.startsWith('ja')) return 'ja'
  if (l.startsWith('es')) return 'es'
  return 'en'
}

if (typeof window !== 'undefined') {
  window.CAMetricStorage = {
    addHistoryEntry,
    listHistory,
    clearHistory,
    readPrefs,
    writePrefs,
    mapNavigatorLanguage,
    defaultPrefs,
  }
}
