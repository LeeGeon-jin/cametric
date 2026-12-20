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
      // R13: drop SDG/ERN to keep TARGET_FX at 116 while adding MMK/LAK
      'NOK', 'ILS', 'LKR', 'NPR',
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
  km: { countries: ['Cambodia', 'Laos', 'Myanmar'], currencies: ['KHR', 'LAK', 'MMK'] },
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
  LAK: { symbol: '₭', name: 'Lao Kip' },
  LKR: { symbol: 'Rs', name: 'Sri Lankan Rupee' },
  LRD: { symbol: 'L$', name: 'Liberian Dollar' },
  NPR: { symbol: 'Rs', name: 'Nepalese Rupee' },
  LSL: { symbol: 'L', name: 'Lesotho Loti' },
  MDL: { symbol: 'L', name: 'Moldovan Leu' },
  MGA: { symbol: 'Ar', name: 'Malagasy Ariary' },
  MMK: { symbol: 'Ks', name: 'Myanmar Kyat' },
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
  set.add('MMK')
  set.add('LAK')
  set.add('KHR')
  return [...set].sort()
})()

export const FX_REQUIRED_TARGETS = TARGET_FX_CURRENCIES

/**
 * ISO 3166-1 alpha-2 → local tender. Used only to default OTHER-region source
 * FX when the code is already on TARGET_FX_CURRENCIES. Unsupported tenders
 * (ISK, ETB, …) are omitted so callers skip rather than guess USD.
 */
export const COUNTRY_LOCAL_CURRENCY = {
  AD: 'EUR', AE: 'AED', AF: 'AFN', AG: 'XCD', AI: 'XCD', AL: 'ALL', AM: 'AMD',
  AO: 'AOA', AR: 'ARS', AS: 'USD', AT: 'EUR', AU: 'AUD', AW: 'AWG', AX: 'EUR',
  AZ: 'AZN', BA: 'BAM', BB: 'BBD', BD: 'BDT', BE: 'EUR', BF: 'XOF', BG: 'EUR',
  BH: 'BHD', BI: 'BIF', BJ: 'XOF', BL: 'EUR', BM: 'BMD', BN: 'BND', BO: 'BOB',
  BQ: 'USD', BR: 'BRL', BS: 'BSD', BT: 'BTN', BW: 'BWP', BY: 'BYN', BZ: 'BZD',
  CA: 'CAD', CC: 'AUD', CD: 'CDF', CF: 'XAF', CG: 'XAF', CH: 'CHF', CI: 'XOF',
  CK: 'NZD', CL: 'CLP', CM: 'XAF', CN: 'CNY', CO: 'COP', CR: 'CRC', CU: 'CUP',
  CV: 'CVE', CW: 'XCG', CX: 'AUD', CY: 'EUR', CZ: 'CZK', DE: 'EUR', DJ: 'DJF',
  DK: 'DKK', DM: 'XCD', DO: 'DOP', DZ: 'DZD', EC: 'USD', EE: 'EUR', EG: 'EGP',
  EH: 'MAD', ER: 'ERN', ES: 'EUR', ET: 'ETB', FI: 'EUR', FJ: 'FJD', FK: 'FKP',
  FM: 'USD', FO: 'DKK', FR: 'EUR', GA: 'XAF', GB: 'GBP', GD: 'XCD', GE: 'GEL',
  GF: 'EUR', GG: 'GBP', GH: 'GHS', GI: 'GIP', GL: 'DKK', GM: 'GMD', GN: 'GNF',
  GP: 'EUR', GQ: 'XAF', GR: 'EUR', GT: 'GTQ', GU: 'USD', GW: 'XOF', GY: 'GYD',
  HK: 'HKD', HN: 'HNL', HR: 'EUR', HT: 'HTG', HU: 'HUF', ID: 'IDR', IE: 'EUR',
  IL: 'ILS', IM: 'GBP', IN: 'INR', IO: 'USD', IQ: 'IQD', IR: 'IRR', IS: 'ISK',
  IT: 'EUR', JE: 'GBP', JM: 'JMD', JO: 'JOD', JP: 'JPY', KE: 'KES', KG: 'KGS',
  KH: 'KHR', KI: 'AUD', KM: 'KMF', KN: 'XCD', KP: 'KPW', KR: 'KRW', KW: 'KWD',
  KY: 'KYD', KZ: 'KZT', LA: 'LAK', LB: 'LBP', LC: 'XCD', LI: 'CHF', LK: 'LKR',
  LR: 'LRD', LS: 'LSL', LT: 'EUR', LU: 'EUR', LV: 'EUR', LY: 'LYD', MA: 'MAD',
  MC: 'EUR', MD: 'MDL', ME: 'EUR', MF: 'EUR', MG: 'MGA', MH: 'USD', MK: 'MKD',
  ML: 'XOF', MM: 'MMK', MN: 'MNT', MO: 'MOP', MP: 'USD', MQ: 'EUR', MR: 'MRU',
  MS: 'XCD', MT: 'EUR', MU: 'MUR', MV: 'MVR', MW: 'MWK', MX: 'MXN', MY: 'MYR',
  MZ: 'MZN', NA: 'NAD', NC: 'XPF', NE: 'XOF', NF: 'AUD', NG: 'NGN', NI: 'NIO',
  NL: 'EUR', NO: 'NOK', NP: 'NPR', NR: 'AUD', NU: 'NZD', NZ: 'NZD', OM: 'OMR',
  PA: 'PAB', PE: 'PEN', PF: 'XPF', PG: 'PGK', PH: 'PHP', PK: 'PKR', PL: 'PLN',
  PM: 'EUR', PN: 'NZD', PR: 'USD', PS: 'ILS', PT: 'EUR', PW: 'USD', PY: 'PYG',
  QA: 'QAR', RE: 'EUR', RO: 'RON', RS: 'RSD', RU: 'RUB', RW: 'RWF', SA: 'SAR',
  SB: 'SBD', SC: 'SCR', SD: 'SDG', SE: 'SEK', SG: 'SGD', SH: 'SHP', SI: 'EUR',
  SJ: 'NOK', SK: 'EUR', SL: 'SLE', SM: 'EUR', SN: 'XOF', SO: 'SOS', SR: 'SRD',
  SS: 'SSP', ST: 'STN', SV: 'USD', SX: 'XCG', SY: 'SYP', SZ: 'SZL', TC: 'USD',
  TD: 'XAF', TF: 'EUR', TG: 'XOF', TH: 'THB', TJ: 'TJS', TK: 'NZD', TL: 'USD',
  TM: 'TMT', TN: 'TND', TO: 'TOP', TR: 'TRY', TT: 'TTD', TV: 'AUD', TW: 'TWD',
  TZ: 'TZS', UA: 'UAH', UG: 'UGX', UM: 'USD', US: 'USD', UY: 'UYU', UZ: 'UZS',
  VA: 'EUR', VC: 'XCD', VE: 'VES', VG: 'USD', VI: 'USD', VN: 'VND', VU: 'VUV',
  WF: 'XPF', WS: 'WST', XK: 'EUR', YE: 'YER', YT: 'EUR', ZA: 'ZAR', ZM: 'ZMW',
  ZW: 'ZWG',
}

const TARGET_FX_SET = new Set(TARGET_FX_CURRENCIES)

/**
 * Local currency for a geolocated ISO country, or null when unknown / unsupported.
 * Never falls back to USD.
 */
export function countryLocalCurrency(country) {
  const iso = String(country || '')
    .toUpperCase()
    .trim()
  if (!/^[A-Z]{2}$/.test(iso)) return null
  const code = COUNTRY_LOCAL_CURRENCY[iso]
  if (!code || !TARGET_FX_SET.has(code)) return null
  return code
}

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

/**
 * Locale / timezone → currency hint.
 * Currency-manual: only reinforce US/CA/UK region defaults — never map es-MX/de/ja/… to local $.
 */
export function localeCurrencyHint(options = {}) {
  if (options.lockSourceCurrency || options.autoCurrencyRegion === false) return null
  const region = String(options.srcConfig || options.region || '').toUpperCase()
  if (region === 'CA') return 'CAD'
  if (region === 'UK' || region === 'GB') return 'GBP'
  if (region === 'US') return 'USD'
  return null
}

export function disambiguateCurrencySymbol(rawSymbol, options = {}) {
  const s = String(rawSymbol || '').trim()
  const text = String(options.text || '')
  const lang = String(options.lang || '').toLowerCase()
  const region = String(options.srcConfig || options.region || '').toUpperCase()
  const localeHint = localeCurrencyHint(options)

  const direct = {
    'HK$': 'HKD', NT$: 'TWD', 'R$': 'BRL', 'S$': 'SGD', 'S/': 'PEN',
    'CA$': 'CAD', 'A$': 'AUD', 'AU$': 'AUD', 'NZ$': 'NZD', 'US$': 'USD',
    'MX$': 'MXN', 'MOP$': 'MOP', 'CLP$': 'CLP', 'COP$': 'COP', 'ARS$': 'ARS',
    'FJ$': 'FJD', 'TT$': 'TTD', 'J$': 'JMD', 'EC$': 'XCD', 'BZ$': 'BZD',
    'RD$': 'DOP', 'L$': 'LRD', 'N$': 'NAD', 'T$': 'TOP', 'SI$': 'SBD',
    'G$': 'GYD', 'Z$': 'ZWG',
    '₹': 'INR', '₩': 'KRW', '₫': 'VND', '₱': 'PHP', '₺': 'TRY', '₴': 'UAH',
    zł: 'PLN', Kč: 'CZK', '₽': 'RUB', '฿': 'THB', '៛': 'KHR', '₸': 'KZT',
    '€': 'EUR', '£': 'GBP', '₦': 'NGN', 'GH₵': 'GHS', KSh: 'KES', '₪': 'ILS',
    FCFA: 'XAF', CFA: 'XOF', MT: 'MZN', Kz: 'AOA', RM: 'MYR', Rp: 'IDR',
    '₾': 'GEL', '֏': 'AMD', '₼': 'AZN', '₮': 'MNT', Nu: 'BTN', Rf: 'MVR',
    Afl: 'AWG', '₡': 'CRC', '₲': 'PYG',
  }
  if (direct[s]) return direct[s]
  if (/^US\$$/i.test(s)) return 'USD'
  if (/^HK\$$/i.test(s) || /^HKD$/i.test(s)) return 'HKD'
  if (/^NT\$$/i.test(s) || /^TWD$/i.test(s)) return 'TWD'
  if (/^R\$$/i.test(s)) return 'BRL'
  if (/^FJ\$$/i.test(s)) return 'FJD'
  if (/^EC\$$/i.test(s)) return 'XCD'
  if (/^T\$$/i.test(s)) return 'TOP'
  if (/^SI\$$/i.test(s)) return 'SBD'
  if (/^G\$$/i.test(s)) return 'GYD'
  if (/^Z\$$/i.test(s)) return 'ZWG'
  if (/^B\$$/i.test(s)) {
    if (/Bahamas|\bBSD\b/i.test(text)) return 'BSD'
    return 'BND'
  }
  if (/^C\$$/i.test(s)) {
    if (/Nicaragua|\bNIO\b|Managua/i.test(text) || region === 'NI' || localeHint === 'NIO')
      return 'NIO'
    return 'CAD'
  }
  if (/^Rs\.?$/i.test(s) || s === '₨') {
    if (
      options.lockSourceCurrency &&
      /^(INR|PKR|LKR|NPR|MUR)$/i.test(String(options.sourceCurrency || ''))
    ) {
      return String(options.sourceCurrency).toUpperCase()
    }
    if (/LKR|Sri\s*Lanka|Colombo/i.test(text) || localeHint === 'LKR') return 'LKR'
    if (/NPR|Nepal|Kathmandu/i.test(text) || localeHint === 'NPR') return 'NPR'
    if (/MUR|Mauritius/i.test(text) || localeHint === 'MUR') return 'MUR'
    if (/PKR|Pakistan|Karachi|Lahore|Islamabad/i.test(text) || localeHint === 'PKR' || region === 'PK')
      return 'PKR'
    if (/INR|India|₹/i.test(text)) return 'INR'
    return 'PKR'
  }
  if (/^S\$$/i.test(s)) return 'SGD'
  if (/^S\/$/i.test(s)) return 'PEN'
  if (s === '¥' || s === '￥') {
    if (
      options.lockSourceCurrency &&
      /^(JPY|CNY)$/i.test(String(options.sourceCurrency || ''))
    ) {
      return String(options.sourceCurrency).toUpperCase()
    }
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
    // R12: locked manual source that uses $ (MXN/AUD/…) wins over region defaults
    if (
      options.lockSourceCurrency &&
      options.sourceCurrency &&
      options.sourceCurrency !== 'OFF'
    ) {
      const locked = String(options.sourceCurrency).toUpperCase()
      // R24: locked source that uses bare `$`
      const dollarish = new Set([
        'USD',
        'CAD',
        'AUD',
        'NZD',
        'MXN',
        'KYD',
        'BMD',
        'BSD',
        'CVE',
        'SGD',
        'HKD',
        'TWD',
        'ARS',
        'BBD',
        'BND',
        'BZD',
        'CLP',
        'COP',
        'DOP',
        'FJD',
        'GYD',
        'JMD',
        'LRD',
        'NAD',
        'SBD',
        'SRD',
        'TTD',
        'UYU',
        'XCD',
      ])
      if (dollarish.has(locked)) return locked
    }
    // Currency-manual: locale→$ only for US→USD / CA→CAD.
    // UK keeps tourist-$ → USD (never map bare $ to GBP via localeHint).
    // Non-US/CA/UK regions no longer map bare $ to MXN/CLP/AUD/… — use manual source FX.
    if (localeHint === 'USD' || localeHint === 'CAD') return localeHint
    if (/CA\$|Canada|\bCAD\b/i.test(text) || region === 'CA') return 'CAD'
    if (/US\$|\bUSD\b/i.test(text) || region === 'US') return 'USD'
    if (region === 'UK' || region === 'GB') return 'USD' // tourist $
    // Distinctive tagged dollars (MX$/AU$/…) handled above; bare $ → USD label only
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
  // Include space / narrow-space thousands (hu 1 990), EU 1.299,00, Indian 1,25,000
  const num =
    '(\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+(?:[.,]\\d+)?|\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d{1,3}(?:,\\d{2})+,\\d{3}(?:\\.\\d+)?|\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:[.,]\\d+)?)'
  const rules = []
  const push = (unit, sourceHint, body, flags = 'gi') => {
    rules.push({
      kind: 'currency',
      unit,
      sourceHint,
      regex: new RegExp(body, flags),
    })
  }

  // Longest $ prefixes first so US$/FJ$ are not stolen by S$/J$
  const prefixes = [
    ['USD', 'USD', `(?:US\\$\\s*|USD\\s*)${num}`],
    ['HKD', 'HKD', `(?:HK\\$\\s*|HKD\\s*)${num}`],
    ['TWD', 'TWD', `(?:NT\\$\\s*|TWD\\s*)${num}`],
    ['FJD', 'FJD', `(?:FJ\\$\\s*|FJD\\s*)${num}`],
    ['TTD', 'TTD', `(?:TT\\$\\s*|TTD\\s*)${num}`],
    ['XCD', 'XCD', `(?:EC\\$\\s*|XCD\\s*)${num}`],
    ['BZD', 'BZD', `(?:BZ\\$\\s*|BZD\\s*)${num}`],
    ['DOP', 'DOP', `(?:RD\\$\\s*|DOP\\s*)${num}`],
    ['SBD', 'SBD', `(?:SI\\$\\s*|SBD\\s*)${num}`],
    ['BRL', 'BRL', `(?:R\\$\\s*|BRL\\s*)${num}`],
    ['CAD', 'CAD', `(?:CA\\$\\s*|CAD\\s*)${num}`],
    ['AUD', 'AUD', `(?:AU\\$\\s*|(?<![A-Z])A\\$\\s*|AUD\\s*)${num}`],
    ['NZD', 'NZD', `(?:NZ\\$\\s*|NZD\\s*)${num}`],
    ['TOP', 'TOP', `(?:T\\$\\s*|TOP\\s*)${num}`],
    ['GYD', 'GYD', `(?:G\\$\\s*|GYD\\s*)${num}`],
    ['ZWG', 'ZWG', `(?:Z\\$\\s*|ZWG\\s*|ZWL\\s*)${num}`],
    ['JMD', 'JMD', `(?:J\\$\\s*|JMD\\s*)${num}`],
    ['SGD', 'SGD', `(?:(?<![A-Z])S\\$\\s*|SGD\\s*)${num}`],
    // MXN$ before N$ so "MXN$ 99" is not stolen by NAD
    ['MXN', 'MXN', `(?:MXN\\$\\s*|MX\\$\\s*|MXN\\s*)${num}`],
    ['NAD', 'NAD', `(?:(?<![A-Za-z])N\\$\\s*|NAD\\s*)${num}`],
    ['LRD', 'LRD', `(?:(?<![A-Za-z])L\\$\\s*|LRD\\s*)${num}`],
    ['BND', 'BND', `(?:(?<![A-Za-z])B\\$\\s*|BND\\s*)${num}`],
    ['PEN', 'PEN', `(?:S\\/\\s*|PEN\\s*)${num}`],
    ['NIO', 'NIO', `(?:NIO\\s*)${num}`],
    ['CAD', 'CAD', `(?:(?<![A-Za-z])C\\$\\s*)${num}`],
    ['CLP', 'CLP', `(?:CLP\\$\\s*|CLP\\s*)${num}`],
    ['COP', 'COP', `(?:COP\\$\\s*|COP\\s*)${num}`],
    ['ARS', 'ARS', `(?:ARS\\$\\s*|ARS\\s*)${num}`],
    ['MOP', 'MOP', `(?:MOP\\$\\s*|MOP\\s*)${num}`],
    // ₹/INR for India; bare Rs/₨ stay on PKR first — place-name / lock remaps to INR
    ['INR', 'INR', `(?:₹\\s*|INR\\s*)${num}`],
    ['PKR', 'PKR', `(?:PKR\\s*|Rs\\.?\\s*|₨\\s*)${num}`],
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
    ['MZN', 'MZN', `(?:MZN\\s*)${num}`],
    ['NOK', 'NOK', `(?:NOK\\s*)${num}`],
    ['GEL', 'GEL', `(?:₾\\s*|GEL\\s*)${num}`],
    ['AMD', 'AMD', `(?:֏\\s*|AMD\\s*)${num}`],
    ['AZN', 'AZN', `(?:₼\\s*|AZN\\s*)${num}`],
    ['MNT', 'MNT', `(?:₮\\s*|MNT\\s*)${num}`],
    ['BTN', 'BTN', `(?:BTN\\s*)${num}`],
    ['MVR', 'MVR', `(?:MVR\\s*)${num}`],
    ['AWG', 'AWG', `(?:Afl\\.?\\s*|AWG\\s*)${num}`],
    ['BIF', 'BIF', `(?:Fbu\\s*|BIF\\s*)${num}`],
    ['RWF', 'RWF', `(?:FRw\\s*|RWF\\s*)${num}`],
    ['ZMW', 'ZMW', `(?:ZMW\\s*)${num}`],
    ['MWK', 'MWK', `(?:MWK\\s*)${num}`],
    ['VUV', 'VUV', `(?:VUV\\s*)${num}`],
    ['ETB', 'ETB', `(?:ETB\\s*|Br\\s*)${num}`],
    // Short tokens: detected but currencyHitAllowed only keeps them when that source is locked (R12 #5)
    ['BWP', 'BWP', `(?:BWP\\s*|(?<![A-Za-z])P\\s+)${num}`],
    ['SLE', 'SLE', `(?:SLE\\s*|(?<![A-Za-z])Le\\s+)${num}`],
    ['GMD', 'GMD', `(?:GMD\\s*|(?<![A-Za-z])D\\s+)${num}`],
    ['GNF', 'GNF', `(?:GNF\\s*|FG\\s*)${num}`],
    ['KMF', 'KMF', `(?:KMF\\s*|KM\\s*)${num}`],
    ['PGK', 'PGK', `(?:PGK\\s*|(?<![A-Za-z])K\\s+)${num}`],
    ['GTQ', 'GTQ', `(?:GTQ\\s*|(?<![A-Za-z])Q\\s*)${num}`],
    ['HNL', 'HNL', `(?:HNL\\s*)${num}`],
    ['ZMW', 'ZMW', `(?:ZMW\\s*|ZK\\s*)${num}`],
    ['MZN', 'MZN', `(?:MZN\\s*|(?<![A-Za-z])MT\\s*)${num}`],
    ['ZAR', 'ZAR', `(?:ZAR\\s*|(?<![A-Za-z])R(?=\\d|\\s)\\s*)${num}`],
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
    // R11: drop bare Q suffix (false grade/quarter hits) — ISO GTQ only via code loop
  ]
  for (const [u, h, body] of suffixes) push(u, h, body)

  // Hungarian forint: capital F + lowercase t only (case-sensitive). Length "ft" wins otherwise.
  push('HUF', 'HUF', `${num}\\s*Ft(?![A-Za-z])`, 'g')
  push('HUF', 'HUF', `Ft\\s*${num}\\b`, 'g')

  // Suffix local forms: FCFA / CFA only — never bare L (litres) or MT/R/P/…
  push('XAF', 'XAF', `${num}\\s*FCFA\\b`)
  push('XOF', 'XOF', `${num}\\s*(?<![A-Za-z])CFA\\b`)

  push('SEK', 'SEK', `(?:(?<![A-Za-z])kr\\.?\\s*)${num}\\b`)
  push('ZAR', 'ZAR', `(?:ZAR\\s*)${num}\\b`)
  // R99 style — gated: only when ZAR is locked source
  push('ZAR', 'ZAR', `(?:(?<![A-Za-z])R)${num}\\b`)

  push('XAF', 'XAF', `(?:FCFA\\s*)${num}\\b`)
  push('XOF', 'XOF', `(?:(?<![A-Za-z])CFA\\s*)${num}\\b`)
  push('MZN', 'MZN', `(?:MZN\\s*|(?<![A-Za-z])MT\\s*)${num}\\b`)
  push('MZN', 'MZN', `${num}\\s*MT\\b`)
  push('TZS', 'TZS', `(?:TSh\\s*|TZS\\s*)${num}\\b`)
  push('UGX', 'UGX', `(?:USh\\s*|UGX\\s*)${num}\\b`)
  push('PGK', 'PGK', `(?:PGK\\s*|(?<![A-Za-z])K\\s+)${num}\\b`)
  push('LSL', 'LSL', `(?:LSL\\s*)${num}\\b`)
  push('HNL', 'HNL', `(?:HNL\\s*|(?<![A-Za-z])L\\s+)${num}\\b`)
  push('MUR', 'MUR', `(?:₨\\s*|MUR\\s*)${num}\\b`)
  push('LKR', 'LKR', `(?:LKR\\s*)${num}\\b`)
  push('NPR', 'NPR', `(?:NPR\\s*)${num}\\b`)
  push('CRC', 'CRC', `(?:₡\\s*|CRC\\s*)${num}\\b`)
  push('PYG', 'PYG', `(?:₲\\s*|PYG\\s*)${num}\\b`)
  push('GTQ', 'GTQ', `(?:GTQ\\s*|(?<![A-Za-z])Q\\s*)${num}\\b`)
  push('BOB', 'BOB', `(?:Bs\\.?\\s*|BOB\\s*)${num}\\b`)
  push('SRD', 'SRD', `(?:SRD\\s*|(?<![A-Za-z])Sr\\.?\\s*)${num}\\b`)
  push('BWP', 'BWP', `(?:BWP\\s*|(?<![A-Za-z])P\\s+)${num}\\b`)
  push('GMD', 'GMD', `(?:GMD\\s*|(?<![A-Za-z])D\\s+)${num}\\b`)
  push('SLE', 'SLE', `(?:SLE\\s*|(?<![A-Za-z])Le\\s+)${num}\\b`)
  push('GNF', 'GNF', `(?:GNF\\s*|FG\\s*)${num}\\b`)
  push('KMF', 'KMF', `(?:KMF\\s*|KM\\s*)${num}\\b`)
  push('ETB', 'ETB', `(?:ETB\\s*|Br\\s*)${num}\\b`)
  push('ZMW', 'ZMW', `(?:ZMW\\s*|ZK\\s*)${num}\\b`)
  // R13 #9: ZMW short K (gated by currencyHitAllowed when ZMW locked)
  push('ZMW', 'ZMW', `(?:(?<![A-Za-z])K\\s+)${num}\\b`)
  // Suffix / fullwidth dollars (R12 #5): `99 $` / `99 ＄`
  // `$` is non-word — do not use `\b` after it (fails at EOS).
  push('USD', 'USD', `${num}\\s*(?:\\$|＄)(?![A-Za-z0-9])`)
  push('USD', 'USD', `(?:＄\\s*)${num}\\b`)
  push('MXN', 'MXN', `(?:MXN\\$\\s*)${num}\\b`)

  // ISO prefix + ISO suffix for every target FX code (R13 #9).
  // Case-sensitive so "1 cup" is never Cuban CUP, "10 ton" never Tongan TOP, etc.
  for (const code of TARGET_FX_CURRENCIES) {
    push(code, code, `(?:${code}\\s*)${num}\\b`, 'g')
    push(code, code, `${num}\\s*${code}\\b`, 'g')
  }

  // Bare $ — do not steal metric unit prices ($1.65/L, $/kg, $/100g)
  push(
    'USD',
    'USD',
    `(?:\\$\\s*)${num}(?!\\s*(?:\\/|\\bper\\b)\\s*(?:L\\b|l\\b|litres?\\b|liters?\\b|kg\\b|100\\s*g\\b))\\b`,
  )
  return rules
}
