import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {
  LANG_REGION_CURRENCIES,
  TARGET_FX_CURRENCIES,
  FX_REQUIRED_TARGETS,
  CURRENCY_META,
  CURRENCY_SYMBOLS,
  detectUnits,
  enrichHit,
  disambiguateCurrencySymbol,
  fxRateAvailable,
  currencyOptionLabel,
} from '../js/engine.js'
import { SUPPORTED_LANGS } from '../js/storage.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

test('r6-16: every UI language has countries→currencies row', () => {
  assert.equal(SUPPORTED_LANGS.length, 35)
  for (const lang of SUPPORTED_LANGS) {
    const row = LANG_REGION_CURRENCIES[lang]
    assert.ok(row, `missing row for ${lang}`)
    assert.ok(row.countries?.length, lang)
    assert.ok(row.currencies?.length, lang)
    for (const c of row.currencies) {
      assert.ok(CURRENCY_META[c], `${lang} currency ${c} needs CURRENCY_META`)
      assert.ok(TARGET_FX_CURRENCIES.includes(c), `${c} not in TARGET_FX`)
    }
  }
})

test('r6-16: TARGET_FX equals required set; meta+symbols complete', () => {
  assert.deepEqual([...FX_REQUIRED_TARGETS].sort(), [...TARGET_FX_CURRENCIES].sort())
  assert.ok(TARGET_FX_CURRENCIES.length >= 30)
  for (const code of TARGET_FX_CURRENCIES) {
    assert.ok(CURRENCY_META[code], code)
    assert.ok(CURRENCY_SYMBOLS[code], code)
    assert.match(currencyOptionLabel(code), new RegExp(`^${code} ·`))
  }
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  assert.ok(html.includes('currencyConfig'))
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('populateCurrencySelect'))
  assert.ok(app.includes('TARGET_FX_CURRENCIES'))
})

test('r6-16: recognize distinctive symbols/codes with disambiguation', () => {
  const cases = [
    ['HK$12.50', 'HKD'],
    ['NT$100', 'TWD'],
    ['R$9.90', 'BRL'],
    ['S$5.00', 'SGD'],
    ['S/ 3.50', 'PEN'],
    ['₹199', 'INR'],
    ['₩12000', 'KRW'],
    ['₫50000', 'VND'],
    ['₱250', 'PHP'],
    ['₺80', 'TRY'],
    ['₴40', 'UAH'],
    ['zł 19.99', 'PLN'],
    ['Kč 120', 'CZK'],
    ['RM 15', 'MYR'],
    ['Rp 25000', 'IDR'],
    ['฿99', 'THB'],
    ['€12', 'EUR'],
    ['£3.50', 'GBP'],
  ]
  for (const [text, code] of cases) {
    const hits = detectUnits(text)
    assert.ok(
      hits.some((h) => h.kind === 'currency' && (h.unit === code || h.sourceHint === code)),
      `${text} → ${code}: ${JSON.stringify(hits)}`,
    )
  }
  assert.equal(disambiguateCurrencySymbol('kr', { lang: 'da' }), 'DKK')
  assert.equal(disambiguateCurrencySymbol('kr', { lang: 'sv' }), 'SEK')
  assert.equal(disambiguateCurrencySymbol('kr', { text: 'Norway price' }), 'NOK')
  assert.equal(disambiguateCurrencySymbol('R', { text: 'South Africa Rand' }), 'ZAR')
  assert.equal(disambiguateCurrencySymbol('R', { text: 'цена ₽', lang: 'ru' }), 'RUB')
  assert.equal(disambiguateCurrencySymbol('S/', {}), 'PEN')
  assert.equal(disambiguateCurrencySymbol('S$', {}), 'SGD')
})

test('r6-16: missing FX rate → explicit unavailable (never silent source)', () => {
  const hit = detectUnits('HK$88')[0]
  const empty = { rates: { USD: 1, EUR: 0.9 } }
  const out = enrichHit(hit, {
    targetCurrency: 'TWD',
    sourceCurrency: 'USD',
    fxCache: empty,
    strings: { fx_unavailable: '{code} unavailable' },
  })
  assert.equal(out.fxUnavailable, true)
  assert.match(out.label, /TWD unavailable/)
  assert.ok(!out.label.includes('88'))
  assert.equal(fxRateAvailable('HKD', empty), false)
  assert.equal(fxRateAvailable('EUR', empty), true)
})

test('r6-16: README has language→countries→currencies table', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  assert.match(readme, /Language.*Countries|语言|LANG_REGION|UI language/i)
  assert.ok(readme.includes('HKD') || readme.includes('HK$'))
  assert.ok(readme.includes('zh-TW'))
  assert.ok(readme.includes('TARGET_FX') || readme.includes('Target FX') || /\|.*en.*\|/.test(readme))
  for (const lang of ['en', 'zh', 'ja', 'ko', 'fil', 'ru', 'pt', 'es']) {
    assert.ok(readme.includes(lang), `README mentions ${lang}`)
  }
})
