/**
 * Language → countries/regions → currencies for all 35 UI packs (R6 item 16).
 * Target FX list is the union of these currencies (plus OFF in the UI).
 */

/** @typedef {{ countries: string[], currencies: string[] }} LangCurrencyRow */

/** Primary countries/regions where each UI language is official or widely used. */
export const LANG_REGION_CURRENCIES = {
  en: {
    countries: [
      'United States',
      'United Kingdom',
      'Australia',
      'Canada',
      'New Zealand',
      'Ireland',
      'Singapore',
      'South Africa',
      'India',
      'Philippines',
    ],
    currencies: ['USD', 'GBP', 'AUD', 'CAD', 'NZD', 'EUR', 'SGD', 'ZAR', 'INR', 'PHP'],
  },
  bg: { countries: ['Bulgaria'], currencies: ['BGN'] },
  hr: { countries: ['Croatia'], currencies: ['EUR'] },
  cs: { countries: ['Czechia'], currencies: ['CZK'] },
  da: { countries: ['Denmark'], currencies: ['DKK'] },
  nl: { countries: ['Netherlands', 'Belgium'], currencies: ['EUR'] },
  et: { countries: ['Estonia'], currencies: ['EUR'] },
  fi: { countries: ['Finland'], currencies: ['EUR'] },
  fr: {
    countries: ['France', 'Belgium', 'Switzerland', 'Canada', 'Luxembourg'],
    currencies: ['EUR', 'CHF', 'CAD'],
  },
  de: {
    countries: ['Germany', 'Austria', 'Switzerland', 'Liechtenstein'],
    currencies: ['EUR', 'CHF'],
  },
  el: { countries: ['Greece', 'Cyprus'], currencies: ['EUR'] },
  hu: { countries: ['Hungary'], currencies: ['HUF'] },
  ga: { countries: ['Ireland'], currencies: ['EUR'] },
  it: {
    countries: ['Italy', 'Switzerland', 'San Marino', 'Vatican City'],
    currencies: ['EUR', 'CHF'],
  },
  lv: { countries: ['Latvia'], currencies: ['EUR'] },
  lt: { countries: ['Lithuania'], currencies: ['EUR'] },
  mt: { countries: ['Malta'], currencies: ['EUR'] },
  pl: { countries: ['Poland'], currencies: ['PLN'] },
  pt: { countries: ['Portugal', 'Brazil'], currencies: ['EUR', 'BRL'] },
  ro: { countries: ['Romania'], currencies: ['RON'] },
  sk: { countries: ['Slovakia'], currencies: ['EUR'] },
  sl: { countries: ['Slovenia'], currencies: ['EUR'] },
  es: {
    countries: [
      'Spain',
      'Mexico',
      'Argentina',
      'Colombia',
      'Chile',
      'Peru',
      'Uruguay',
    ],
    currencies: ['EUR', 'MXN', 'ARS', 'COP', 'CLP', 'PEN', 'UYU'],
  },
  sv: { countries: ['Sweden'], currencies: ['SEK'] },
  zh: { countries: ['China', 'Singapore'], currencies: ['CNY', 'SGD'] },
  'zh-TW': {
    countries: ['Taiwan', 'Hong Kong', 'Macau'],
    currencies: ['TWD', 'HKD', 'MOP'],
  },
  ja: { countries: ['Japan'], currencies: ['JPY'] },
  ko: { countries: ['South Korea'], currencies: ['KRW'] },
  th: { countries: ['Thailand'], currencies: ['THB'] },
  vi: { countries: ['Vietnam'], currencies: ['VND'] },
  km: { countries: ['Cambodia'], currencies: ['KHR'] },
  ms: {
    countries: ['Malaysia', 'Brunei', 'Singapore'],
    currencies: ['MYR', 'BND', 'SGD'],
  },
  id: { countries: ['Indonesia'], currencies: ['IDR'] },
  fil: { countries: ['Philippines'], currencies: ['PHP'] },
  ru: {
    countries: ['Russia', 'Belarus', 'Kazakhstan'],
    currencies: ['RUB', 'BYN', 'KZT'],
  },
}

/** Display meta: ISO → symbol + short English name (UI can localize later). */
export const CURRENCY_META = {
  ARS: { symbol: 'ARS$', name: 'Argentine Peso' },
  AUD: { symbol: 'A$', name: 'Australian Dollar' },
  BGN: { symbol: 'лв', name: 'Bulgarian Lev' },
  BND: { symbol: 'B$', name: 'Brunei Dollar' },
  BRL: { symbol: 'R$', name: 'Brazilian Real' },
  BYN: { symbol: 'Br', name: 'Belarusian Ruble' },
  CAD: { symbol: 'CA$', name: 'Canadian Dollar' },
  CHF: { symbol: 'CHF', name: 'Swiss Franc' },
  CLP: { symbol: 'CLP$', name: 'Chilean Peso' },
  CNY: { symbol: '￥', name: 'Chinese Yuan' },
  COP: { symbol: 'COP$', name: 'Colombian Peso' },
  CZK: { symbol: 'Kč', name: 'Czech Koruna' },
  DKK: { symbol: 'kr', name: 'Danish Krone' },
  EUR: { symbol: '€', name: 'Euro' },
  GBP: { symbol: '£', name: 'British Pound' },
  HKD: { symbol: 'HK$', name: 'Hong Kong Dollar' },
  HUF: { symbol: 'Ft', name: 'Hungarian Forint' },
  IDR: { symbol: 'Rp', name: 'Indonesian Rupiah' },
  INR: { symbol: '₹', name: 'Indian Rupee' },
  JPY: { symbol: '¥', name: 'Japanese Yen' },
  KHR: { symbol: '៛', name: 'Cambodian Riel' },
  KRW: { symbol: '₩', name: 'Korean Won' },
  KZT: { symbol: '₸', name: 'Kazakhstani Tenge' },
  MOP: { symbol: 'MOP$', name: 'Macanese Pataca' },
  MXN: { symbol: 'MX$', name: 'Mexican Peso' },
  MYR: { symbol: 'RM', name: 'Malaysian Ringgit' },
  NZD: { symbol: 'NZ$', name: 'New Zealand Dollar' },
  PEN: { symbol: 'S/', name: 'Peruvian Sol' },
  PHP: { symbol: '₱', name: 'Philippine Peso' },
  PLN: { symbol: 'zł', name: 'Polish Zloty' },
  RON: { symbol: 'lei', name: 'Romanian Leu' },
  RUB: { symbol: '₽', name: 'Russian Ruble' },
  SEK: { symbol: 'kr', name: 'Swedish Krona' },
  SGD: { symbol: 'S$', name: 'Singapore Dollar' },
  THB: { symbol: '฿', name: 'Thai Baht' },
  TRY: { symbol: '₺', name: 'Turkish Lira' },
  TWD: { symbol: 'NT$', name: 'New Taiwan Dollar' },
  UAH: { symbol: '₴', name: 'Ukrainian Hryvnia' },
  USD: { symbol: '$', name: 'US Dollar' },
  UYU: { symbol: 'UYU$', name: 'Uruguayan Peso' },
  VND: { symbol: '₫', name: 'Vietnamese Dong' },
  ZAR: { symbol: 'R', name: 'South African Rand' },
}

/** Sorted unique ISO codes from all 35 language rows (+ TRY/UAH for common OCR symbols). */
export const TARGET_FX_CURRENCIES = (() => {
  const set = new Set()
  for (const row of Object.values(LANG_REGION_CURRENCIES)) {
    for (const c of row.currencies) set.add(c)
  }
  // Explicitly covered OCR symbols even if not a primary UI-lang country currency
  set.add('TRY')
  set.add('UAH')
  return [...set].sort()
})()

/** Alias of TARGET_FX_CURRENCIES — rates that must be present or marked unavailable. */
export const FX_REQUIRED_TARGETS = TARGET_FX_CURRENCIES

/** Symbol map including OFF. */
export const CURRENCY_SYMBOLS = {
  OFF: '',
  ...Object.fromEntries(
    Object.entries(CURRENCY_META).map(([code, m]) => [code, m.symbol]),
  ),
}

export function getCurrencySymbol(code) {
  if (!code || code === 'OFF') return ''
  return CURRENCY_SYMBOLS[code] || CURRENCY_META[code]?.symbol || code
}

export function currencyOptionLabel(code) {
  const meta = CURRENCY_META[code]
  if (!meta) return code
  return `${code} · ${meta.name} (${meta.symbol})`
}

/**
 * Disambiguate ambiguous symbols (kr, R, S/, $) using text / lang / region.
 * @returns {string|null} ISO code or null
 */
export function disambiguateCurrencySymbol(rawSymbol, options = {}) {
  const s = String(rawSymbol || '').trim()
  const text = String(options.text || '')
  const lang = String(options.lang || '').toLowerCase()
  const region = String(options.srcConfig || options.region || '').toUpperCase()

  if (/^HK\$$/i.test(s) || /^HKD$/i.test(s)) return 'HKD'
  if (/^NT\$$/i.test(s) || /^TWD$/i.test(s)) return 'TWD'
  if (/^R\$$/i.test(s) || /^BRL$/i.test(s)) return 'BRL'
  if (/^S\$$/i.test(s) || /^SGD$/i.test(s)) return 'SGD'
  if (/^S\/$/i.test(s) || /^PEN$/i.test(s)) return 'PEN'
  if (/^CA\$$|^C\$$/i.test(s)) return 'CAD'
  if (/^A\$$|^AU\$$/i.test(s)) return 'AUD'
  if (/^NZ\$$/i.test(s)) return 'NZD'
  if (/^MX\$$/i.test(s)) return 'MXN'
  if (/^MOP\$$/i.test(s)) return 'MOP'
  if (s === '₹' || /^INR$/i.test(s)) return 'INR'
  if (s === '₩' || /^KRW$/i.test(s)) return 'KRW'
  if (s === '₫' || /^VND$/i.test(s)) return 'VND'
  if (s === '₱' || /^PHP$/i.test(s)) return 'PHP'
  if (s === '₺' || /^TRY$/i.test(s)) return 'TRY'
  if (s === '₴' || /^UAH$/i.test(s)) return 'UAH'
  if (s === 'zł' || /^PLN$/i.test(s)) return 'PLN'
  if (s === 'Kč' || /^CZK$/i.test(s)) return 'CZK'
  if (s === '₽' || /^RUB$/i.test(s)) return 'RUB'
  if (s === '฿' || /^THB$/i.test(s)) return 'THB'
  if (s === '៛' || /^KHR$/i.test(s)) return 'KHR'
  if (s === '₸' || /^KZT$/i.test(s)) return 'KZT'
  if (s === '€' || /^EUR$/i.test(s)) return 'EUR'
  if (s === '£' || /^GBP$/i.test(s)) return 'GBP'
  if (s === '¥' || s === '￥') {
    if (/JPY|円|Japan/i.test(text) || lang === 'ja') return 'JPY'
    if (/CNY|人民币|RMB|China/i.test(text) || lang === 'zh') return 'CNY'
    return lang === 'ja' ? 'JPY' : 'CNY'
  }

  // Scandinavian krone/krona
  if (/^kr\.?$/i.test(s)) {
    if (/DKK|Denmark|Danish|kroner/i.test(text) || lang === 'da') return 'DKK'
    if (/SEK|Sweden|Swedish|kronor/i.test(text) || lang === 'sv') return 'SEK'
    if (/NOK|Norway|Norwegian/i.test(text)) return 'NOK'
    if (lang === 'da') return 'DKK'
    if (lang === 'sv') return 'SEK'
    return 'SEK'
  }

  // South African Rand "R 99" — not Russian ruble
  if (/^R$/i.test(s)) {
    if (/ZAR|Rand|South Africa|RSA/i.test(text) || lang === 'en') {
      if (/RUB|₽|руб/i.test(text)) return 'RUB'
      if (/ZAR|Rand|South Africa/i.test(text)) return 'ZAR'
    }
    if (/RUB|₽|руб|Russia/i.test(text) || lang === 'ru') return 'RUB'
    if (/ZAR|Rand|South Africa/i.test(text)) return 'ZAR'
    return 'ZAR'
  }

  // Bare $ — region / text
  if (s === '$') {
    if (/HK\$|Hong Kong/i.test(text)) return 'HKD'
    if (/NT\$|Taiwan/i.test(text)) return 'TWD'
    if (/CA\$|C\$|Canada/i.test(text) || region === 'CA') return 'CAD'
    if (/A\$|AU\$|Australia/i.test(text)) return 'AUD'
    if (/NZ\$|New Zealand/i.test(text)) return 'NZD'
    if (/S\$|Singapore/i.test(text)) return 'SGD'
    if (/MX\$|Mexico/i.test(text)) return 'MXN'
    if (region === 'UK') return 'USD' // $ still usually USD even in UK text
    return 'USD'
  }

  const upper = s.toUpperCase()
  if (CURRENCY_META[upper]) return upper
  return null
}

/** All ISO codes we accept as OCR source currencies. */
export const RECOGNIZED_CURRENCY_CODES = [
  ...TARGET_FX_CURRENCIES,
  'NOK', // kr disambiguation only
]

/**
 * Build detection rules for multi-currency OCR (codes + distinctive symbols).
 * Order: specific prefixes first, bare $ / kr / R later.
 */
export function buildCurrencyDetectionRules() {
  const num =
    '(\\d{1,3}(?:\\.\\d{3})+,\\d+|\\d+(?:,\\d{3})*(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)'
  const rules = []

  const push = (unit, sourceHint, body) => {
    rules.push({
      kind: 'currency',
      unit,
      sourceHint,
      regex: new RegExp(body, 'gi'),
    })
  }

  // Distinctive symbols / prefixes (before bare $)
  push('HKD', 'HKD', `(?:HK\\$\\s*|HKD\\s*)${num}\\b`)
  push('TWD', 'TWD', `(?:NT\\$\\s*|TWD\\s*)${num}\\b`)
  push('BRL', 'BRL', `(?:R\\$\\s*|BRL\\s*)${num}\\b`)
  push('SGD', 'SGD', `(?:S\\$\\s*|SGD\\s*)${num}\\b`)
  push('PEN', 'PEN', `(?:S\\/\\s*|PEN\\s*)${num}\\b`)
  push('CAD', 'CAD', `(?:CA\\$\\s*|C\\$\\s*|CAD\\s*)${num}\\b`)
  push('AUD', 'AUD', `(?:A\\$\\s*|AU\\$\\s*|AUD\\s*)${num}\\b`)
  push('NZD', 'NZD', `(?:NZ\\$\\s*|NZD\\s*)${num}\\b`)
  push('MXN', 'MXN', `(?:MX\\$\\s*|MXN\\s*)${num}\\b`)
  push('MOP', 'MOP', `(?:MOP\\$\\s*|MOP\\s*)${num}\\b`)
  push('INR', 'INR', `(?:₹\\s*|INR\\s*)${num}\\b`)
  push('KRW', 'KRW', `(?:₩\\s*|KRW\\s*)${num}\\b`)
  push('VND', 'VND', `(?:₫\\s*|VND\\s*|đ\\s*)${num}\\b`)
  push('PHP', 'PHP', `(?:₱\\s*|PHP\\s*)${num}\\b`)
  push('TRY', 'TRY', `(?:₺\\s*|TRY\\s*)${num}\\b`)
  push('UAH', 'UAH', `(?:₴\\s*|UAH\\s*)${num}\\b`)
  push('PLN', 'PLN', `(?:zł\\s*|PLN\\s*)${num}\\b`)
  push('CZK', 'CZK', `(?:Kč\\s*|CZK\\s*)${num}\\b`)
  push('RUB', 'RUB', `(?:₽\\s*|RUB\\s*|руб\\.?\\s*)${num}\\b`)
  push('THB', 'THB', `(?:฿\\s*|THB\\s*)${num}\\b`)
  push('KHR', 'KHR', `(?:៛\\s*|KHR\\s*)${num}\\b`)
  push('KZT', 'KZT', `(?:₸\\s*|KZT\\s*)${num}\\b`)
  push('MYR', 'MYR', `(?:RM\\s*|MYR\\s*)${num}\\b`)
  push('IDR', 'IDR', `(?:Rp\\.?\\s*|IDR\\s*)${num}\\b`)
  push('HUF', 'HUF', `(?:Ft\\s*|HUF\\s*)${num}\\b`)
  push('RON', 'RON', `(?:lei\\s*|RON\\s*)${num}\\b`)
  push('BGN', 'BGN', `(?:лв\\.?\\s*|BGN\\s*)${num}\\b`)
  push('CHF', 'CHF', `(?:CHF\\s*|Fr\\.?\\s*)${num}\\b`)
  push('EUR', 'EUR', `(?:€\\s*|EUR\\s*)${num}\\b`)
  push('GBP', 'GBP', `(?:£\\s*|GBP\\s*)${num}\\b`)
  push('JPY', 'JPY', `(?:¥\\s*|JPY\\s*|円\\s*)${num}\\b`)
  push('CNY', 'CNY', `(?:￥\\s*|CNY\\s*|RMB\\s*|元\\s*)${num}\\b`)

  // kr / R with word boundaries — resolved further in fxBaseFromHit via disambiguate
  push('SEK', 'SEK', `(?:(?<![A-Za-z])kr\\.?\\s*)${num}\\b`)
  push('ZAR', 'ZAR', `(?:(?<![A-Za-z])R\\s+)${num}\\b`)
  push('ZAR', 'ZAR', `(?:ZAR\\s*)${num}\\b`)

  // ISO codes for remaining Latin-American / Nordic
  for (const code of ['ARS', 'CLP', 'COP', 'UYU', 'BYN', 'BND', 'DKK', 'SEK', 'NOK']) {
    push(code, code, `(?:${code}\\s*)${num}\\b`)
  }

  // Bare $ last
  push('USD', 'USD', `(?:(?:USD|US\\$)\\s*|\\$\\s*)${num}\\b`)

  return rules
}
