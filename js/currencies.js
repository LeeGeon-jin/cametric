/**
 * Language → countries/regions → currencies (R6 #16 + R7 #1).
 * Target FX ≈109 ISO codes; KPW selectable but er-api may mark unavailable.
 */

/** @typedef {{ countries: string[], currencies: string[] }} LangCurrencyRow */

export const LANG_REGION_CURRENCIES = {
  en: {
    countries: [
      'United States', 'United Kingdom', 'Australia', 'Canada', 'New Zealand',
      'Ireland', 'Singapore', 'South Africa', 'India', 'Philippines', 'Pakistan',
      'Nigeria', 'Ghana', 'Kenya', 'Uganda', 'Tanzania', 'Rwanda', 'Zambia',
      'Zimbabwe', 'Malawi', 'Botswana', 'Namibia', 'Lesotho', 'Eswatini',
      'Liberia', 'Sierra Leone', 'Gambia', 'Cameroon (en)', 'South Sudan',
      'Mauritius', 'Seychelles', 'Fiji', 'Papua New Guinea', 'Solomon Islands',
      'Vanuatu', 'Samoa', 'Tonga', 'Jamaica', 'Trinidad and Tobago', 'Barbados',
      'Bahamas', 'Belize', 'Guyana', 'Eastern Caribbean', 'Bermuda', 'Cayman Islands',
      'Falkland Islands', 'Gibraltar', 'Saint Helena', 'Caribbean guilder zone',
      'Sudan', 'Eritrea',
    ],
    currencies: [
      'USD', 'GBP', 'AUD', 'CAD', 'NZD', 'EUR', 'SGD', 'ZAR', 'INR', 'PHP',
      'PKR', 'NGN', 'GHS', 'KES', 'UGX', 'TZS', 'RWF', 'ZMW', 'ZWG', 'MWK',
      'BWP', 'NAD', 'LSL', 'SZL', 'LRD', 'SLE', 'GMD', 'XAF', 'SSP', 'MUR',
      'SCR', 'FJD', 'PGK', 'SBD', 'VUV', 'WST', 'TOP', 'JMD', 'TTD', 'BBD',
      'BSD', 'BZD', 'GYD', 'XCD', 'BMD', 'KYD', 'FKP', 'GIP', 'SHP', 'XCG',
      'SDG', 'ERN', 'NOK', 'ILS', 'LKR', 'NPR',
    ],
  },
  bg: { countries: ['Bulgaria'], currencies: ['EUR', 'BGN'] },
  hr: { countries: ['Croatia'], currencies: ['EUR'] },
  cs: { countries: ['Czechia'], currencies: ['CZK'] },
  da: { countries: ['Denmark'], currencies: ['DKK'] },
  nl: {
    countries: ['Netherlands', 'Belgium', 'Suriname', 'Aruba', 'Curaçao / Caribbean NL'],
    currencies: ['EUR', 'SRD', 'AWG', 'XCG'],
  },
  et: { countries: ['Estonia'], currencies: ['EUR'] },
  fi: { countries: ['Finland'], currencies: ['EUR'] },
  fr: {
    countries: [
      'France', 'Belgium', 'Switzerland', 'Canada', 'Luxembourg', 'Monaco',
      'West Africa (CFA)', 'Central Africa (CFA)', 'DR Congo', 'Guinea',
      'Madagascar', 'Burundi', 'Rwanda', 'Djibouti', 'Comoros', 'Seychelles',
      'Vanuatu', 'Haiti', 'French Pacific',
    ],
    currencies: [
      'EUR', 'CHF', 'CAD', 'XOF', 'XAF', 'CDF', 'GNF', 'MGA', 'BIF', 'RWF',
      'DJF', 'KMF', 'SCR', 'VUV', 'HTG', 'XPF',
    ],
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
  pt: {
    countries: ['Portugal', 'Brazil', 'Angola', 'Mozambique', 'Cabo Verde', 'São Tomé and Príncipe'],
    currencies: ['EUR', 'BRL', 'AOA', 'MZN', 'CVE', 'STN'],
  },
  ro: { countries: ['Romania', 'Moldova'], currencies: ['RON', 'MDL'] },
  sk: { countries: ['Slovakia'], currencies: ['EUR'] },
  sl: { countries: ['Slovenia'], currencies: ['EUR'] },
  es: {
    countries: [
      'Spain', 'Mexico', 'Argentina', 'Colombia', 'Chile', 'Peru', 'Uruguay',
      'Venezuela', 'Bolivia', 'Paraguay', 'Costa Rica', 'Panama', 'Cuba',
      'Dominican Republic', 'Guatemala', 'Honduras', 'Nicaragua', 'Ecuador',
      'El Salvador', 'Equatorial Guinea',
    ],
    currencies: [
      'EUR', 'MXN', 'ARS', 'COP', 'CLP', 'PEN', 'UYU', 'VES', 'BOB', 'PYG',
      'CRC', 'PAB', 'CUP', 'DOP', 'GTQ', 'HNL', 'NIO', 'USD', 'XAF',
    ],
  },
  sv: { countries: ['Sweden'], currencies: ['SEK'] },
  zh: { countries: ['China', 'Singapore'], currencies: ['CNY', 'SGD'] },
  'zh-TW': {
    countries: ['Taiwan', 'Hong Kong', 'Macau'],
    currencies: ['TWD', 'HKD', 'MOP'],
  },
  ja: { countries: ['Japan'], currencies: ['JPY'] },
  ko: {
    countries: ['South Korea', 'North Korea'],
    currencies: ['KRW', 'KPW'],
  },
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
    countries: ['Russia', 'Belarus', 'Kazakhstan', 'Kyrgyzstan'],
    currencies: ['RUB', 'BYN', 'KZT', 'KGS'],
  },
}

/** ISO → symbol + English fallback name (UI prefers Intl.DisplayNames). */
export const CURRENCY_META = {
  AOA: { symbol: 'Kz', name: 'Angolan Kwanza' },
  ARS: { symbol: 'ARS$', name: 'Argentine Peso' },
  AUD: { symbol: 'A$', name: 'Australian Dollar' },
  AWG: { symbol: 'Afl', name: 'Aruban Florin' },
  BBD: { symbol: 'Bds$', name: 'Barbadian Dollar' },
  BGN: { symbol: 'лв', name: 'Bulgarian Lev' },
  BIF: { symbol: 'FBu', name: 'Burundian Franc' },
  BMD: { symbol: 'BD$', name: 'Bermudian Dollar' },
  BND: { symbol: 'B$', name: 'Brunei Dollar' },
  BOB: { symbol: 'Bs', name: 'Bolivian Boliviano' },
  BRL: { symbol: 'R$', name: 'Brazilian Real' },
  BSD: { symbol: 'B$', name: 'Bahamian Dollar' },
  BWP: { symbol: 'P', name: 'Botswana Pula' },
  BYN: { symbol: 'Br', name: 'Belarusian Ruble' },
  BZD: { symbol: 'BZ$', name: 'Belize Dollar' },
  CAD: { symbol: 'CA$', name: 'Canadian Dollar' },
  CDF: { symbol: 'FC', name: 'Congolese Franc' },
  CHF: { symbol: 'CHF', name: 'Swiss Franc' },
  CLP: { symbol: 'CLP$', name: 'Chilean Peso' },
  CNY: { symbol: '￥', name: 'Chinese Yuan' },
  COP: { symbol: 'COP$', name: 'Colombian Peso' },
  CRC: { symbol: '₡', name: 'Costa Rican Colón' },
  CUP: { symbol: '₱', name: 'Cuban Peso' },
  CVE: { symbol: '$', name: 'Cape Verdean Escudo' },
  CZK: { symbol: 'Kč', name: 'Czech Koruna' },
  DJF: { symbol: 'Fdj', name: 'Djiboutian Franc' },
  DKK: { symbol: 'kr', name: 'Danish Krone' },
  DOP: { symbol: 'RD$', name: 'Dominican Peso' },
  ERN: { symbol: 'Nfk', name: 'Eritrean Nakfa' },
  EUR: { symbol: '€', name: 'Euro' },
  FJD: { symbol: 'FJ$', name: 'Fijian Dollar' },
  FKP: { symbol: '£', name: 'Falkland Islands Pound' },
  GBP: { symbol: '£', name: 'British Pound' },
  GHS: { symbol: 'GH₵', name: 'Ghanaian Cedi' },
  GIP: { symbol: '£', name: 'Gibraltar Pound' },
  GMD: { symbol: 'D', name: 'Gambian Dalasi' },
  GNF: { symbol: 'FG', name: 'Guinean Franc' },
  GTQ: { symbol: 'Q', name: 'Guatemalan Quetzal' },
  GYD: { symbol: 'G$', name: 'Guyanese Dollar' },
  HKD: { symbol: 'HK$', name: 'Hong Kong Dollar' },
  HNL: { symbol: 'L', name: 'Honduran Lempira' },
  HTG: { symbol: 'G', name: 'Haitian Gourde' },
  HUF: { symbol: 'Ft', name: 'Hungarian Forint' },
  IDR: { symbol: 'Rp', name: 'Indonesian Rupiah' },
  ILS: { symbol: '₪', name: 'Israeli Shekel' },
  INR: { symbol: '₹', name: 'Indian Rupee' },
  JMD: { symbol: 'J$', name: 'Jamaican Dollar' },
  JPY: { symbol: '¥', name: 'Japanese Yen' },
  KES: { symbol: 'KSh', name: 'Kenyan Shilling' },
  KGS: { symbol: 'сом', name: 'Kyrgyzstani Som' },
  KHR: { symbol: '៛', name: 'Cambodian Riel' },
  KMF: { symbol: 'CF', name: 'Comorian Franc' },
  KPW: { symbol: '₩', name: 'North Korean Won' },
  KRW: { symbol: '₩', name: 'South Korean Won' },
  KYD: { symbol: 'CI$', name: 'Cayman Islands Dollar' },
  KZT: { symbol: '₸', name: 'Kazakhstani Tenge' },
  LKR: { symbol: 'Rs', name: 'Sri Lankan Rupee' },
  LRD: { symbol: 'L$', name: 'Liberian Dollar' },
  NPR: { symbol: 'Rs', name: 'Nepalese Rupee' },
  LSL: { symbol: 'L', name: 'Lesotho Loti' },
  MDL: { symbol: 'L', name: 'Moldovan Leu' },
  MGA: { symbol: 'Ar', name: 'Malagasy Ariary' },
  MOP: { symbol: 'MOP$', name: 'Macanese Pataca' },
  MUR: { symbol: '₨', name: 'Mauritian Rupee' },
  MWK: { symbol: 'MK', name: 'Malawian Kwacha' },
  MXN: { symbol: 'MX$', name: 'Mexican Peso' },
  MYR: { symbol: 'RM', name: 'Malaysian Ringgit' },
  MZN: { symbol: 'MT', name: 'Mozambican Metical' },
  NAD: { symbol: 'N$', name: 'Namibian Dollar' },
  NGN: { symbol: '₦', name: 'Nigerian Naira' },
  NIO: { symbol: 'C$', name: 'Nicaraguan Córdoba' },
  NOK: { symbol: 'kr', name: 'Norwegian Krone' },
  NZD: { symbol: 'NZ$', name: 'New Zealand Dollar' },
  PAB: { symbol: 'B/.', name: 'Panamanian Balboa' },
  PEN: { symbol: 'S/', name: 'Peruvian Sol' },
  PGK: { symbol: 'K', name: 'Papua New Guinean Kina' },
  PHP: { symbol: '₱', name: 'Philippine Peso' },
  PKR: { symbol: 'Rs', name: 'Pakistani Rupee' },
  PLN: { symbol: 'zł', name: 'Polish Zloty' },
  PYG: { symbol: '₲', name: 'Paraguayan Guaraní' },
  RON: { symbol: 'lei', name: 'Romanian Leu' },
  RUB: { symbol: '₽', name: 'Russian Ruble' },
  RWF: { symbol: 'FRw', name: 'Rwandan Franc' },
  SBD: { symbol: 'SI$', name: 'Solomon Islands Dollar' },
  SCR: { symbol: '₨', name: 'Seychellois Rupee' },
  SDG: { symbol: 'ج.س', name: 'Sudanese Pound' },
  SEK: { symbol: 'kr', name: 'Swedish Krona' },
  SGD: { symbol: 'S$', name: 'Singapore Dollar' },
  SHP: { symbol: '£', name: 'Saint Helena Pound' },
  SLE: { symbol: 'Le', name: 'Sierra Leonean Leone' },
  SRD: { symbol: 'Sr$', name: 'Surinamese Dollar' },
  SSP: { symbol: '£', name: 'South Sudanese Pound' },
  STN: { symbol: 'Db', name: 'São Tomé Dobra' },
  SZL: { symbol: 'E', name: 'Swazi Lilangeni' },
  THB: { symbol: '฿', name: 'Thai Baht' },
  TOP: { symbol: 'T$', name: 'Tongan Paʻanga' },
  TRY: { symbol: '₺', name: 'Turkish Lira' },
  TTD: { symbol: 'TT$', name: 'Trinidad and Tobago Dollar' },
  TWD: { symbol: 'NT$', name: 'New Taiwan Dollar' },
  TZS: { symbol: 'TSh', name: 'Tanzanian Shilling' },
  UAH: { symbol: '₴', name: 'Ukrainian Hryvnia' },
  UGX: { symbol: 'USh', name: 'Ugandan Shilling' },
  USD: { symbol: '$', name: 'US Dollar' },
  UYU: { symbol: 'UYU$', name: 'Uruguayan Peso' },
  VES: { symbol: 'Bs.', name: 'Venezuelan Bolívar' },
  VND: { symbol: '₫', name: 'Vietnamese Dong' },
  VUV: { symbol: 'VT', name: 'Vanuatu Vatu' },
  WST: { symbol: 'WS$', name: 'Samoan Tala' },
  XAF: { symbol: 'FCFA', name: 'Central African CFA Franc' },
  XCD: { symbol: 'EC$', name: 'East Caribbean Dollar' },
  XCG: { symbol: 'Cg', name: 'Caribbean Guilder' },
  XOF: { symbol: 'CFA', name: 'West African CFA Franc' },
  XPF: { symbol: '₣', name: 'CFP Franc' },
  ZAR: { symbol: 'R', name: 'South African Rand' },
  ZMW: { symbol: 'ZK', name: 'Zambian Kwacha' },
  ZWG: { symbol: 'ZiG', name: 'Zimbabwe Gold' },
}

export const TARGET_FX_CURRENCIES = (() => {
  const set = new Set()
  for (const row of Object.values(LANG_REGION_CURRENCIES)) {
    for (const c of row.currencies) set.add(c)
  }
  set.add('TRY')
  set.add('UAH')
  return [...set].sort()
})()

export const FX_REQUIRED_TARGETS = TARGET_FX_CURRENCIES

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

/** Localized currency option label via Intl.DisplayNames when available. */
export function currencyOptionLabel(code, locale = 'en') {
  const meta = CURRENCY_META[code]
  const sym = meta?.symbol || code
  let name = meta?.name || code
  try {
    const dn = new Intl.DisplayNames([locale], { type: 'currency' })
    const localized = dn.of(code)
    if (localized) name = localized
  } catch {
    /* keep English fallback */
  }
  return `${code} · ${name} (${sym})`
}

export function disambiguateCurrencySymbol(rawSymbol, options = {}) {
  const s = String(rawSymbol || '').trim()
  const text = String(options.text || '')
  const lang = String(options.lang || '').toLowerCase()
  const region = String(options.srcConfig || options.region || '').toUpperCase()

  const direct = {
    'HK$': 'HKD', NT$: 'TWD', 'R$': 'BRL', 'S$': 'SGD', 'S/': 'PEN',
    'CA$': 'CAD', 'C$': 'CAD', 'A$': 'AUD', 'AU$': 'AUD', 'NZ$': 'NZD',
    'MX$': 'MXN', 'MOP$': 'MOP', 'CLP$': 'CLP', 'COP$': 'COP', 'ARS$': 'ARS',
    '₹': 'INR', '₩': 'KRW', '₫': 'VND', '₱': 'PHP', '₺': 'TRY', '₴': 'UAH',
    zł: 'PLN', Kč: 'CZK', '₽': 'RUB', '฿': 'THB', '៛': 'KHR', '₸': 'KZT',
    '€': 'EUR', '£': 'GBP', '₦': 'NGN', 'GH₵': 'GHS', KSh: 'KES', '₪': 'ILS',
    FCFA: 'XAF', CFA: 'XOF', MT: 'MZN', Kz: 'AOA', RM: 'MYR', Rp: 'IDR',
  }
  if (direct[s]) return direct[s]
  if (/^HK\$$/i.test(s) || /^HKD$/i.test(s)) return 'HKD'
  if (/^NT\$$/i.test(s) || /^TWD$/i.test(s)) return 'TWD'
  if (/^R\$$/i.test(s)) return 'BRL'
  if (/^Rs\.?$/i.test(s)) {
    if (/LKR|Sri\s*Lanka|Colombo/i.test(text)) return 'LKR'
    if (/NPR|Nepal/i.test(text)) return 'NPR'
    if (/PKR|Pakistan|Karachi/i.test(text) || lang.startsWith('en')) return 'PKR'
    return 'PKR'
  }
  if (/^S\$$/i.test(s)) return 'SGD'
  if (/^S\/$/i.test(s)) return 'PEN'
  if (s === '¥' || s === '￥') {
    if (/JPY|円|Japan/i.test(text) || lang === 'ja') return 'JPY'
    if (/CNY|人民币|RMB|China|元/i.test(text) || lang === 'zh') return 'CNY'
    return lang === 'ja' ? 'JPY' : 'CNY'
  }
  if (/^kr\.?$/i.test(s)) {
    if (/DKK|Denmark|Danish|kroner/i.test(text) || lang === 'da') return 'DKK'
    if (/NOK|Norway|Norwegian/i.test(text)) return 'NOK'
    if (/SEK|Sweden|Swedish|kronor/i.test(text) || lang === 'sv') return 'SEK'
    if (lang === 'da') return 'DKK'
    if (lang === 'sv') return 'SEK'
    return 'SEK'
  }
  if (/^R$/i.test(s)) {
    if (/RUB|₽|руб|Russia/i.test(text) || lang === 'ru') return 'RUB'
    if (/ZAR|Rand|South Africa/i.test(text)) return 'ZAR'
    return 'ZAR'
  }
  if (s === '$') {
    if (/HK\$|Hong Kong|\bHKD\b/i.test(text) || region === 'HK') return 'HKD'
    if (/NT\$|Taiwan|\bTWD\b/i.test(text) || region === 'TW') return 'TWD'
    if (
      /MXN|Mexico|México|MX\$/i.test(text) ||
      region === 'MX' ||
      region === 'MEX' ||
      (lang.startsWith('es') && /Mexico|México/i.test(text))
    )
      return 'MXN'
    if (/CLP|Chile|CLP\$/i.test(text) || region === 'CL') return 'CLP'
    if (/COP|Colombia|COP\$/i.test(text) || region === 'CO') return 'COP'
    if (/ARS|Argentina|ARS\$/i.test(text) || region === 'AR') return 'ARS'
    if (/CA\$|C\$|Canada|\bCAD\b/i.test(text) || region === 'CA') return 'CAD'
    if (/A\$|AU\$|Australia|\bAUD\b/i.test(text) || region === 'AU') return 'AUD'
    if (/NZ\$|New Zealand|\bNZD\b/i.test(text) || region === 'NZ') return 'NZD'
    if (/S\$|Singapore|\bSGD\b/i.test(text) || region === 'SG') return 'SGD'
    if (/B\$\s*|Brunei|Bahamas/i.test(text)) return /Brunei/i.test(text) ? 'BND' : 'BSD'
    // Region presets: CA always CAD for bare `$99` and `$ 99`
    if (region === 'CA') return 'CAD'
    // UK bare `$` stays USD (tourist/US pricing); do not map to GBP
    return 'USD'
  }
  const upper = s.toUpperCase()
  if (CURRENCY_META[upper]) return upper
  return null
}

/**
 * Build currency OCR rules: prefix codes/symbols + suffix local forms.
 */
export function buildCurrencyDetectionRules() {
  const num =
    '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:[.,]\\d+)?)'
  const rules = []
  const push = (unit, sourceHint, body, flags = 'gi') => {
    rules.push({
      kind: 'currency',
      unit,
      sourceHint,
      regex: new RegExp(body, flags),
    })
  }

  const prefixes = [
    ['HKD', 'HKD', `(?:HK\\$\\s*|HKD\\s*)${num}`],
    ['TWD', 'TWD', `(?:NT\\$\\s*|TWD\\s*)${num}`],
    ['BRL', 'BRL', `(?:R\\$\\s*|BRL\\s*)${num}`],
    ['SGD', 'SGD', `(?:S\\$\\s*|SGD\\s*)${num}`],
    ['PEN', 'PEN', `(?:S\\/\\s*|PEN\\s*)${num}`],
    ['CAD', 'CAD', `(?:CA\\$\\s*|C\\$\\s*|CAD\\s*)${num}`],
    ['AUD', 'AUD', `(?:A\\$\\s*|AU\\$\\s*|AUD\\s*)${num}`],
    ['NZD', 'NZD', `(?:NZ\\$\\s*|NZD\\s*)${num}`],
    ['MXN', 'MXN', `(?:MX\\$\\s*|MXN\\s*)${num}`],
    ['CLP', 'CLP', `(?:CLP\\$\\s*|CLP\\s*)${num}`],
    ['COP', 'COP', `(?:COP\\$\\s*|COP\\s*)${num}`],
    ['ARS', 'ARS', `(?:ARS\\$\\s*|ARS\\s*)${num}`],
    ['MOP', 'MOP', `(?:MOP\\$\\s*|MOP\\s*)${num}`],
    ['INR', 'INR', `(?:₹\\s*|INR\\s*|Rs\\.?\\s*)${num}`],
    ['PKR', 'PKR', `(?:PKR\\s*|Rs\\.?\\s*)${num}`],
    ['KRW', 'KRW', `(?:₩\\s*|KRW\\s*)${num}`],
    ['KPW', 'KPW', `(?:KPW\\s*)${num}`],
    ['VND', 'VND', `(?:₫\\s*|VND\\s*|đ\\s*)${num}`],
    ['PHP', 'PHP', `(?:₱\\s*|PHP\\s*)${num}`],
    ['TRY', 'TRY', `(?:₺\\s*|TRY\\s*)${num}`],
    ['UAH', 'UAH', `(?:₴\\s*|UAH\\s*)${num}`],
    ['PLN', 'PLN', `(?:zł\\s*|PLN\\s*)${num}`],
    ['CZK', 'CZK', `(?:Kč\\s*|CZK\\s*)${num}`],
    ['RUB', 'RUB', `(?:₽\\s*|RUB\\s*|руб\\.?\\s*)${num}`],
    ['THB', 'THB', `(?:฿\\s*|THB\\s*)${num}`],
    ['KHR', 'KHR', `(?:៛\\s*|KHR\\s*)${num}`],
    ['KZT', 'KZT', `(?:₸\\s*|KZT\\s*)${num}`],
    ['MYR', 'MYR', `(?:RM\\s*|MYR\\s*)${num}`],
    ['IDR', 'IDR', `(?:Rp\\.?\\s*|IDR\\s*)${num}`],
    ['HUF', 'HUF', `(?:HUF\\s*)${num}`],
    ['RON', 'RON', `(?:lei\\s*|RON\\s*)${num}`],
    ['BGN', 'BGN', `(?:лв\\.?\\s*|BGN\\s*)${num}`],
    ['CHF', 'CHF', `(?:CHF\\s*|Fr\\.?\\s*)${num}`],
    ['EUR', 'EUR', `(?:€\\s*|EUR\\s*)${num}`],
    ['GBP', 'GBP', `(?:£\\s*|GBP\\s*)${num}`],
    ['JPY', 'JPY', `(?:¥\\s*|JPY\\s*|円\\s*)${num}`],
    ['CNY', 'CNY', `(?:￥\\s*|CNY\\s*|RMB\\s*|元\\s*)${num}`],
    ['NGN', 'NGN', `(?:₦\\s*|NGN\\s*)${num}`],
    ['GHS', 'GHS', `(?:GH₵\\s*|GHS\\s*)${num}`],
    ['KES', 'KES', `(?:KSh\\s*|KES\\s*)${num}`],
    ['ILS', 'ILS', `(?:₪\\s*|ILS\\s*)${num}`],
    ['XAF', 'XAF', `(?:FCFA\\s*|XAF\\s*)${num}`],
    // CFA must not steal the trailing letters of FCFA
    ['XOF', 'XOF', `(?:(?<![A-Za-z])CFA\\s*|XOF\\s*)${num}`],
    ['AOA', 'AOA', `(?:Kz\\s*|AOA\\s*)${num}`],
    ['MZN', 'MZN', `(?:MT\\s*|MZN\\s*)${num}`],
    ['NOK', 'NOK', `(?:NOK\\s*)${num}`],
    ['BND', 'BND', `(?:B\\$\\s*|BND\\s*)${num}`],
  ]
  for (const [u, h, body] of prefixes) push(u, h, `${body}\\b`)

  const tail = '(?![A-Za-z0-9])'
  const suffixes = [
    ['PLN', 'PLN', `${num}\\s*zł${tail}`],
    ['CZK', 'CZK', `${num}\\s*Kč${tail}`],
    ['RUB', 'RUB', `${num}\\s*(?:₽|руб\\.?) ${tail}`.replace(` ${tail}`, `${tail}`)],
    ['RON', 'RON', `${num}\\s*lei\\b`],
    ['BGN', 'BGN', `${num}\\s*лв\\.?${tail}`],
    ['SEK', 'SEK', `${num}\\s*kr\\.?\\b`],
    ['EUR', 'EUR', `${num}\\s*€`],
    ['GBP', 'GBP', `${num}\\s*£`],
    ['JPY', 'JPY', `${num}\\s*円`],
    ['CNY', 'CNY', `${num}\\s*元`],
    // HUF "Ft" is case-sensitive — never match lowercase ft (feet). Added below with 'g'.
    ['USD', 'USD', `${num}\\s*USD\\b`],
    ['MXN', 'MXN', `${num}\\s*MXN\\b`],
    ['CLP', 'CLP', `${num}\\s*CLP\\b`],
    ['COP', 'COP', `${num}\\s*COP\\b`],
    ['DOP', 'DOP', `${num}\\s*RD\\$`],
    ['JMD', 'JMD', `${num}\\s*J\\$`],
    ['TTD', 'TTD', `${num}\\s*TT\\$`],
    ['FJD', 'FJD', `${num}\\s*FJ\\$`],
    ['NAD', 'NAD', `${num}\\s*N\\$`],
    ['LRD', 'LRD', `${num}\\s*L\\$`],
    ['BZD', 'BZD', `${num}\\s*BZ\\$`],
    ['XCD', 'XCD', `${num}\\s*EC\\$`],
    ['CRC', 'CRC', `${num}\\s*₡`],
    ['PYG', 'PYG', `${num}\\s*₲`],
    ['BOB', 'BOB', `${num}\\s*Bs\\.?`],
    ['GTQ', 'GTQ', `${num}\\s*Q\\b`],
  ]
  for (const [u, h, body] of suffixes) push(u, h, body)

  // Hungarian forint: capital F + lowercase t only (case-sensitive). Length "ft" wins otherwise.
  push('HUF', 'HUF', `${num}\\s*Ft(?![A-Za-z])`, 'g')
  push('HUF', 'HUF', `Ft\\s*${num}\\b`, 'g')

  push('SEK', 'SEK', `(?:(?<![A-Za-z])kr\\.?\\s*)${num}\\b`)
  push('ZAR', 'ZAR', `(?:(?<![A-Za-z])R\\s*)${num}\\b`)
  push('ZAR', 'ZAR', `(?:ZAR\\s*)${num}\\b`)
  // R99 style (ZAR) without space
  push('ZAR', 'ZAR', `(?:(?<![A-Za-z])R)${num}\\b`)

  // Extra local prefixes
  push('XAF', 'XAF', `(?:FCFA\\s*)${num}\\b`)
  push('XOF', 'XOF', `(?:(?<![A-Za-z])CFA\\s*)${num}\\b`)
  push('MZN', 'MZN', `(?:(?<![A-Za-z])MT\\s*)${num}\\b`)
  push('TZS', 'TZS', `(?:TSh\\s*|TZS\\s*)${num}\\b`)
  push('UGX', 'UGX', `(?:USh\\s*|UGX\\s*)${num}\\b`)
  push('PGK', 'PGK', `(?:(?<![A-Za-z])K\\s+)${num}\\b`)
  push('LSL', 'LSL', `(?:(?<![A-Za-z])L\\s+)${num}\\b`)
  push('HNL', 'HNL', `(?:(?<![A-Za-z])L\\s+)${num}\\b`)
  push('MUR', 'MUR', `(?:₨\\s*|MUR\\s*)${num}\\b`)
  push('LKR', 'LKR', `(?:LKR\\s*|Rs\\.?\\s*)${num}\\b`)
  push('NPR', 'NPR', `(?:NPR\\s*|Rs\\.?\\s*)${num}\\b`)
  push('JMD', 'JMD', `(?:J\\$\\s*|JMD\\s*)${num}\\b`)
  push('TTD', 'TTD', `(?:TT\\$\\s*|TTD\\s*)${num}\\b`)
  push('FJD', 'FJD', `(?:FJ\\$\\s*|FJD\\s*)${num}\\b`)
  push('NAD', 'NAD', `(?:N\\$\\s*|NAD\\s*)${num}\\b`)
  push('DOP', 'DOP', `(?:RD\\$\\s*|DOP\\s*)${num}\\b`)
  push('LRD', 'LRD', `(?:L\\$\\s*|LRD\\s*)${num}\\b`)
  push('BZD', 'BZD', `(?:BZ\\$\\s*|BZD\\s*)${num}\\b`)
  push('XCD', 'XCD', `(?:EC\\$\\s*|XCD\\s*)${num}\\b`)
  push('CRC', 'CRC', `(?:₡\\s*|CRC\\s*)${num}\\b`)
  push('PYG', 'PYG', `(?:₲\\s*|PYG\\s*)${num}\\b`)
  push('GTQ', 'GTQ', `(?:(?<![A-Za-z])Q\\s*)${num}\\b`)
  push('BOB', 'BOB', `(?:Bs\\.?\\s*|BOB\\s*)${num}\\b`)

  for (const code of TARGET_FX_CURRENCIES) {
    if (['USD', 'EUR', 'GBP', 'JPY', 'CNY'].includes(code)) continue
    push(code, code, `(?:${code}\\s*)${num}\\b`)
  }

  // Bare $ — do not steal metric unit prices ($1.65/L, $/kg, $/100g)
  push(
    'USD',
    'USD',
    `(?:(?:USD|US\\$)\\s*|\\$\\s*)${num}(?!\\s*(?:\\/|\\bper\\b)\\s*(?:L\\b|l\\b|litres?\\b|liters?\\b|kg\\b|100\\s*g\\b))\\b`,
  )
  return rules
}
