import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  analyzeText,
  enrichHit,
  detectUnits,
  getCrossRate,
  shouldAutoSourceCurrency,
  resolveFxSourceOptions,
  localeCurrencyHint,
  disambiguateCurrencySymbol,
  fxBaseFromHit,
} from '../js/engine.js'
import { defaultPrefs, readPrefs, writePrefs } from '../js/storage.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }
}

const fxCache = {
  rates: { USD: 1, CAD: 1.35, GBP: 0.78, EUR: 0.92, MXN: 17, BRL: 5, CNY: 7.2, JPY: 150 },
  dateKey: '2026-04-10',
  fetchedAt: Date.now(),
}

test('cm-1: US/CA/UK auto-source USD/CAD/GBP', () => {
  assert.equal(shouldAutoSourceCurrency('US', { manualSrc: 'US' }), true)
  assert.equal(shouldAutoSourceCurrency('CA', { manualSrc: 'CA' }), true)
  assert.equal(shouldAutoSourceCurrency('UK', { manualSrc: 'UK' }), true)
  assert.equal(shouldAutoSourceCurrency('US', { lang: 'en-US' }), true)
  assert.equal(shouldAutoSourceCurrency('CA', { lang: 'en-CA' }), true)
  assert.equal(shouldAutoSourceCurrency('UK', { lang: 'en-GB' }), true)
  assert.equal(shouldAutoSourceCurrency('US', { timeZone: 'America/New_York' }), true)
  assert.equal(shouldAutoSourceCurrency('CA', { timeZone: 'America/Toronto' }), true)
  assert.equal(shouldAutoSourceCurrency('UK', { timeZone: 'Europe/London' }), true)
  assert.deepEqual(resolveFxSourceOptions({ srcConfig: 'US', manualSrc: 'US' }), {
    source: 'USD',
    lock: false,
    auto: true,
  })
  assert.deepEqual(resolveFxSourceOptions({ srcConfig: 'CA', manualSrc: 'CA' }), {
    source: 'CAD',
    lock: false,
    auto: true,
  })
  assert.deepEqual(resolveFxSourceOptions({ srcConfig: 'UK', manualSrc: 'UK' }), {
    source: 'GBP',
    lock: false,
    auto: true,
  })
  assert.equal(localeCurrencyHint({ srcConfig: 'US' }), 'USD')
  assert.equal(localeCurrencyHint({ srcConfig: 'CA' }), 'CAD')
  assert.equal(localeCurrencyHint({ srcConfig: 'UK' }), 'GBP')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'US', text: '$9.99' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'CA', text: '$9.99' }), 'CAD')
})

test('cm-2: elsewhere no auto — es-MX / de / ja need manual source', () => {
  // AUTO defaulting unit region to US must NOT auto-currency
  assert.equal(shouldAutoSourceCurrency('US', { manualSrc: 'AUTO', lang: 'es-MX' }), false)
  assert.equal(shouldAutoSourceCurrency('US', { manualSrc: 'AUTO', lang: 'de' }), false)
  assert.equal(shouldAutoSourceCurrency('US', { manualSrc: 'AUTO', lang: 'ja' }), false)
  assert.equal(shouldAutoSourceCurrency('US', { lang: 'es', timeZone: 'America/Mexico_City' }), false)
  assert.deepEqual(
    resolveFxSourceOptions({
      srcConfig: 'US',
      manualSrc: 'US',
      lang: 'es',
      sourceCurrencyConfig: 'OFF',
    }),
    { source: 'USD', lock: false, auto: true },
  )
  assert.deepEqual(
    resolveFxSourceOptions({
      srcConfig: 'US',
      manualSrc: 'AUTO',
      lang: 'es',
      sourceCurrencyConfig: 'OFF',
    }),
    { source: 'OFF', lock: true, auto: false },
  )
  assert.deepEqual(
    resolveFxSourceOptions({
      srcConfig: 'US',
      manualSrc: 'AUTO',
      lang: 'de',
      sourceCurrencyConfig: 'OFF',
    }),
    { source: 'OFF', lock: true, auto: false },
  )
  assert.deepEqual(
    resolveFxSourceOptions({
      srcConfig: 'US',
      manualSrc: 'AUTO',
      lang: 'ja',
      sourceCurrencyConfig: 'OFF',
    }),
    { source: 'OFF', lock: true, auto: false },
  )
  assert.equal(localeCurrencyHint({ lang: 'es-MX' }), null)
  assert.equal(localeCurrencyHint({ lang: 'de' }), null)
  assert.equal(localeCurrencyHint({ lang: 'ja' }), null)
  assert.equal(localeCurrencyHint({ srcConfig: 'MX' }), null)
})

test('cm-3: OFF source → no FX; units still convert', () => {
  const unitHits = analyzeText('2 lb', {
    srcConfig: 'US',
    targetCurrency: 'EUR',
    sourceCurrency: 'USD',
    lockSourceCurrency: false,
    autoCurrencyRegion: false,
  })
  assert.ok(unitHits.some((h) => /kg/.test(h.label)))

  // Non-auto + source OFF → no currency bubbles (units still convert above)
  const priceHits = analyzeText('$ 99', {
    includeCurrencyHits: false,
    targetCurrency: 'OFF',
    sourceCurrency: 'USD',
    lockSourceCurrency: false,
    autoCurrencyRegion: false,
    sourceCurrencyConfig: 'OFF',
    lang: 'es',
    fxCache,
  })
  assert.ok(!priceHits.some((h) => h.kind === 'currency'))
  // Explicit detection still works when tests force includeCurrencyHits
  const detected = analyzeText('$ 99', {
    includeCurrencyHits: true,
    targetCurrency: 'OFF',
    autoCurrencyRegion: true,
    srcConfig: 'US',
    manualSrc: 'US',
  })
  assert.ok(detected.some((h) => h.kind === 'currency' && h.value === 99))
})

test('cm-4: manual source locks FX base (from X → Y)', () => {
  const locked = resolveFxSourceOptions({
    srcConfig: 'MX',
    lang: 'es',
    sourceCurrencyConfig: 'BRL',
  })
  assert.deepEqual(locked, { source: 'BRL', lock: true, auto: false })

  const hit = detectUnits('R$ 19,90')[0] || detectUnits('$ 19.90')[0]
  assert.ok(hit)
  assert.equal(
    fxBaseFromHit(hit, 'USD', {
      lockSourceCurrency: true,
      sourceCurrency: 'BRL',
      lang: 'es',
      srcConfig: 'MX',
    }),
    'BRL',
  )

  const rate = getCrossRate('BRL', 'CNY', fxCache)
  assert.ok(rate && rate > 0)
  const labeled = enrichHit(
    { ...hit, kind: hit.kind || 'currency', value: hit.value || 19.9, unit: 'BRL' },
    {
      targetCurrency: 'CNY',
      sourceCurrency: 'BRL',
      lockSourceCurrency: true,
      fxCache,
      exchangeRate: rate,
      includeCurrencyHits: true,
    },
  )
  assert.match(labeled.label, /¥|￥|CNY|元/)
})

test('cm-5: fix9 #5 locale→$ mapping disabled outside US/CA/UK', () => {
  assert.equal(disambiguateCurrencySymbol('$', { lang: 'es-MX', text: '$ 99' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'MX' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'CL' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'AU' }), 'USD')
  // Explicit prefixes still work
  assert.equal(disambiguateCurrencySymbol('MX$', {}), 'MXN')
  assert.equal(disambiguateCurrencySymbol('AU$', {}), 'AUD')
  // US/CA/UK still map
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'US' }), 'USD')
  assert.equal(disambiguateCurrencySymbol('$', { srcConfig: 'CA' }), 'CAD')
  assert.equal(localeCurrencyHint({ lockSourceCurrency: true, srcConfig: 'US' }), null)
})

test('cm-6: sourceCurrencyConfig persists in prefs', () => {
  localStorage.clear()
  assert.equal(defaultPrefs().sourceCurrencyConfig, 'OFF')
  writePrefs({ sourceCurrencyConfig: 'MXN', currencyConfig: 'CNY' })
  const prefs = readPrefs()
  assert.equal(prefs.sourceCurrencyConfig, 'MXN')
  assert.equal(prefs.currencyConfig, 'CNY')
  writePrefs({ sourceCurrencyConfig: 'OFF' })
  assert.equal(readPrefs().sourceCurrencyConfig, 'OFF')
})

test('cm-7: UI wires dual selects + 35-lang keys + README', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.match(html, /id="sourceCurrencyConfig"/)
  assert.match(html, /id="currencyConfig"/)
  assert.match(html, /data-i18n="currency_from_to_hint"/)
  assert.match(html, /data-i18n="source_currency_label"/)

  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.match(app, /populateSourceCurrencySelect/)
  assert.match(app, /sourceCurrencyConfig/)
  assert.match(app, /resolveFxSourceOptions/)
  assert.match(app, /app-engine-options\.js/)
  const optsMod = fs.readFileSync(path.join(root, 'js/app-engine-options.js'), 'utf8')
  assert.match(optsMod, /lockSourceCurrency/)

  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')
  assert.match(css, /#currencyPairRow/)
  assert.match(css, /#overlayContainer/)

  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.match(readme, /source currency|from X|source → target/i)
  assert.match(readme, /US\/CA\/UK/)

  const en = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'))
  for (const key of [
    'source_currency_label',
    'source_currency_off',
    'currency_from_to_hint',
    'currency_to_arrow',
    'currency_label',
  ]) {
    assert.ok(String(en[key] || '').trim(), key)
  }
  assert.match(en.currency_label, /target/i)

  const packs = fs.readdirSync(path.join(root, 'i18n')).filter((f) => f.endsWith('.json'))
  assert.equal(packs.length, 35)
  for (const f of packs) {
    const pack = JSON.parse(fs.readFileSync(path.join(root, 'i18n', f), 'utf8'))
    for (const key of [
      'source_currency_label',
      'source_currency_off',
      'currency_from_to_hint',
      'currency_to_arrow',
    ]) {
      assert.ok(String(pack[key] || '').trim(), `${f}.${key}`)
    }
  }
})
