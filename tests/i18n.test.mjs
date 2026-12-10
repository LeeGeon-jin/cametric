import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SUPPORTED_LANGS,
  mapNavigatorLanguages,
  mapOneNavigatorLanguage,
} from '../js/storage.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const i18nDir = path.join(root, 'i18n')
const KEYS = Object.keys(
  JSON.parse(fs.readFileSync(path.join(i18nDir, 'en.json'), 'utf8')),
).sort()

test('exactly 35 supported languages', () => {
  assert.equal(SUPPORTED_LANGS.length, 35)
  const files = fs.readdirSync(i18nDir).filter((f) => f.endsWith('.json'))
  assert.equal(files.length, 35)
  for (const code of SUPPORTED_LANGS) {
    assert.ok(
      fs.existsSync(path.join(i18nDir, `${code}.json`)),
      `missing pack ${code}`,
    )
  }
})

test('every pack has complete non-empty keys matching English', () => {
  const en = JSON.parse(fs.readFileSync(path.join(i18nDir, 'en.json'), 'utf8'))
  for (const code of SUPPORTED_LANGS) {
    const pack = JSON.parse(
      fs.readFileSync(path.join(i18nDir, `${code}.json`), 'utf8'),
    )
    assert.deepEqual(Object.keys(pack).sort(), KEYS, code)
    for (const key of KEYS) {
      assert.ok(String(pack[key] || '').trim(), `${code}.${key} empty`)
    }
    if (code !== 'en') {
      for (const key of KEYS) {
        // Long English UI strings must not be left as placeholders.
        if (String(en[key]).length > 28) {
          assert.notEqual(
            pack[key],
            en[key],
            `${code}.${key} still English placeholder`,
          )
        }
      }
    }
  }
})

test('default / unmatched → English', () => {
  assert.equal(mapNavigatorLanguages([]), 'en')
  assert.equal(mapNavigatorLanguages(['xx-YY']), 'en')
  assert.equal(mapNavigatorLanguages(undefined), 'en')
})

test('Chinese region mapping', () => {
  assert.equal(mapOneNavigatorLanguage('zh-TW'), 'zh-TW')
  assert.equal(mapOneNavigatorLanguage('zh-HK'), 'zh-TW')
  assert.equal(mapOneNavigatorLanguage('zh-MO'), 'zh-TW')
  assert.equal(mapOneNavigatorLanguage('zh-Hant'), 'zh-TW')
  assert.equal(mapOneNavigatorLanguage('zh-CN'), 'zh')
  assert.equal(mapOneNavigatorLanguage('zh-Hans-CN'), 'zh')
  assert.equal(mapOneNavigatorLanguage('zh'), 'zh')
})

test('navigator.languages order preference', () => {
  assert.equal(mapNavigatorLanguages(['fr-FR', 'en']), 'fr')
  assert.equal(mapNavigatorLanguages(['xx', 'ja-JP', 'en']), 'ja')
  assert.equal(mapNavigatorLanguages(['zh-TW', 'zh-CN']), 'zh-TW')
})

test('EU and SEA codes resolve', () => {
  for (const code of ['de', 'pl', 'ga', 'mt', 'ko', 'th', 'vi', 'km', 'ms', 'id', 'fil']) {
    assert.equal(mapOneNavigatorLanguage(code), code)
  }
})

test('Filipino matches fil and tl', () => {
  assert.equal(mapOneNavigatorLanguage('fil'), 'fil')
  assert.equal(mapOneNavigatorLanguage('fil-PH'), 'fil')
  assert.equal(mapOneNavigatorLanguage('tl'), 'fil')
  assert.equal(mapOneNavigatorLanguage('tl-PH'), 'fil')
  assert.equal(mapNavigatorLanguages(['tl-PH', 'en']), 'fil')
})

test('Russian matches ru', () => {
  assert.equal(mapOneNavigatorLanguage('ru'), 'ru')
  assert.equal(mapOneNavigatorLanguage('ru-RU'), 'ru')
  assert.equal(mapNavigatorLanguages(['ru-RU', 'en']), 'ru')
})

test('5: remaining UI string keys present in all packs', () => {
  const required = [
    'industry_label',
    'industry_auto',
    'currency_off',
    'currency_cny',
    'src_us',
    'src_uk',
    'manual_label',
    'analyze',
    'snap',
    'install_dismiss',
  ]
  for (const code of SUPPORTED_LANGS) {
    const pack = JSON.parse(
      fs.readFileSync(path.join(i18nDir, `${code}.json`), 'utf8'),
    )
    for (const key of required) {
      assert.ok(String(pack[key] || '').trim(), `${code}.${key}`)
    }
  }
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')
  assert.ok(app.includes('toLocaleString(loc)'))
  assert.ok(app.includes('localeForLang'))
})
