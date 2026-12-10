/**
 * Round 11/12: gate currency OCR — no short-symbol false money; align with manual source FX.
 */

/** Never treat these lone / short tokens as money unless that ISO is the locked source. */
export const BANNED_SHORT_CURRENCY_TOKENS = new Set([
  'P', 'D', 'K', 'L', 'l', 'Q', 'R', 'E', 'Le', 'LE', 'Mt', 'MT', 'Sr', 'SR',
  'FG', 'KM', 'Br', 'BR', 'Nu', 'Rf', 'MK', 'ZK', 'VT', 'Ar',
])

/** Short token → ISO when (and only when) that source is manually locked. */
export const SHORT_TOKEN_SOURCE_MAP = {
  P: 'BWP',
  D: 'GMD',
  K: 'PGK',
  L: 'HNL', // LSL also uses L; litre rule wins for suffix L — short L prefix only
  Q: 'GTQ',
  R: 'ZAR',
  Le: 'SLE',
  LE: 'SLE',
  MT: 'MZN',
  Mt: 'MZN',
  Sr: 'SRD',
  SR: 'SRD',
  FG: 'GNF',
  KM: 'KMF',
  Br: 'ETB',
  BR: 'ETB',
  ZK: 'ZMW',
  MK: 'MWK',
}

/** US/CA/UK auto: $ family + £ + p/¢ + ISO; also explicit foreign € / R$ / … (R12 #7). */
const AUTO_REGION_SYMBOL_RE =
  /(?:US\$|CA\$|C\$|£|\$|¢|(?<![A-Za-z])p(?:ence)?(?![A-Za-z])|€|R\$|¥|￥|₹|zł|Kč|₽|₩|₫|₱|₺|₴|฿|₦|₪|元|円)/i

const EXPLICIT_FOREIGN_RE =
  /(?:€|R\$|¥|￥|₹|zł|Kč|₽|₩|₫|₱|₺|₴|฿|₦|₪|元|円|FCFA|(?<![A-Za-z])CFA\b)/i

const FALSE_MONEY_CONTEXT_RE =
  /\b(?:vitamin|vitamins|page|pages|pg\.?|grade|grades|zip(?:\s*code)?|postal|quarter|quarters|room|apt|apartment|highway|hwy|route|rt\.?|model|size|chapter|ch\.?|section|sec\.?|version|ver\.?|level|lvl|class|type|group|team|gate|dock|bay|aisle|row|seat|table|flight)\b/i

/**
 * True when raw looks like a 3-letter ISO currency code adjacent to a number.
 */
export function rawHasIsoCode(raw, code) {
  const c = String(code || '').toUpperCase()
  if (!/^[A-Z]{3}$/.test(c)) return false
  return new RegExp(`(?:^|[^A-Za-z])${c}(?:[^A-Za-z]|$)`, 'i').test(String(raw || ''))
}

/**
 * Distinctive symbols / local forms allowed with a locked manual source.
 */
export function symbolsForCurrency(code) {
  const c = String(code || '').toUpperCase()
  const map = {
    USD: ['$', 'US$', 'USD', '¢', '＄'],
    CAD: ['$', 'CA$', 'C$', 'CAD', '¢', '＄'],
    GBP: ['£', 'GBP', 'p', 'pence'],
    EUR: ['€', 'EUR'],
    BRL: ['R$', 'BRL'],
    JPY: ['¥', '￥', '円', 'JPY'],
    CNY: ['￥', '¥', '元', 'CNY', 'RMB'],
    HUF: ['Ft', 'HUF'],
    PLN: ['zł', 'PLN'],
    CZK: ['Kč', 'CZK'],
    RUB: ['₽', 'руб', 'RUB'],
    INR: ['₹', 'Rs', '₨', 'INR'],
    KRW: ['₩', 'KRW'],
    CHF: ['CHF', 'Fr'],
    XAF: ['FCFA', 'XAF'],
    XOF: ['CFA', 'XOF'],
    PKR: ['Rs', '₨', 'PKR'],
    AUD: ['A$', 'AU$', 'AUD', '$'],
    NZD: ['NZ$', 'NZD', '$'],
    MXN: ['MX$', 'MXN', '$', '＄'],
    HKD: ['HK$', 'HKD'],
    TWD: ['NT$', 'TWD'],
    SGD: ['S$', 'SGD'],
    THB: ['฿', 'THB'],
    VND: ['₫', 'VND'],
    PHP: ['₱', 'PHP'],
    TRY: ['₺', 'TRY'],
    UAH: ['₴', 'UAH'],
    NGN: ['₦', 'NGN'],
    GHS: ['GH₵', 'GHS'],
    KES: ['KSh', 'KES'],
    ILS: ['₪', 'ILS'],
    SEK: ['kr', 'SEK'],
    NOK: ['NOK', 'kr'],
    DKK: ['DKK', 'kr'],
    ZAR: ['ZAR', 'R'],
    MZN: ['MZN', 'MT'],
    LSL: ['LSL'],
    BWP: ['BWP', 'P'],
    GMD: ['GMD', 'D'],
    PGK: ['PGK', 'K'],
    SLE: ['SLE', 'Le'],
    GNF: ['GNF', 'FG'],
    KMF: ['KMF', 'KM'],
    ETB: ['ETB', 'Br'],
    SRD: ['SRD', 'Sr'],
    GTQ: ['GTQ', 'Q'],
    HNL: ['HNL', 'L'],
    ZMW: ['ZMW', 'ZK'],
    MWK: ['MWK', 'MK'],
  }
  return map[c] || [c]
}

function extractShortToken(raw) {
  const s = String(raw || '').trim()
  const m = s.match(
    /^(?:(\d+(?:[.,]\d+)?)\s*([A-Za-z]{1,3})|([A-Za-z]{1,3})\s*(\d+(?:[.,]\d+)?))$/,
  )
  if (!m) return null
  return (m[2] || m[3] || '').trim() || null
}

function rawUsesBannedShortToken(raw, lockedSource) {
  const tok = extractShortToken(raw)
  if (!tok) return false
  const src = String(lockedSource || '').toUpperCase()
  const mapped = SHORT_TOKEN_SOURCE_MAP[tok] || SHORT_TOKEN_SOURCE_MAP[tok.toUpperCase()]
  // Allow short token only when it maps to the locked manual source
  if (src && mapped && mapped === src) return false
  if (BANNED_SHORT_CURRENCY_TOKENS.has(tok)) return true
  if (BANNED_SHORT_CURRENCY_TOKENS.has(tok.toUpperCase())) return true
  return false
}

/**
 * Should this currency / price hit survive given auto vs manual source FX?
 */
export function currencyHitAllowed(hit, options = {}, text = '') {
  if (!hit) return false
  const kind = hit.kind || ''
  const isMoney =
    kind === 'currency' ||
    kind === 'price_per_weight' ||
    kind === 'price_per_volume' ||
    kind === 'price_per_metric'
  if (!isMoney) return true

  const raw = String(hit.raw || '')
  const window = String(text || '').slice(
    Math.max(0, (hit.start || 0) - 24),
    (hit.end || 0) + 24,
  )
  const auto = options.autoCurrencyRegion === true
  const locked =
    options.lockSourceCurrency === true &&
    options.sourceCurrency &&
    String(options.sourceCurrency).toUpperCase() !== 'OFF'
  const manual =
    String(options.manualSourceCurrency || options.sourceCurrencyConfig || 'OFF').toUpperCase()
  const lockedSrc = locked
    ? String(options.sourceCurrency).toUpperCase()
    : manual !== 'OFF'
      ? manual
      : ''

  if (rawUsesBannedShortToken(raw, lockedSrc)) return false
  if (FALSE_MONEY_CONTEXT_RE.test(window)) return false

  // Suffix L/l is always litre — never money (even if HNL/LSL locked)
  if (/\d\s*[Ll]\b/.test(raw) && !/LSL|HNL/i.test(raw)) return false

  const unit = String(hit.unit || hit.sourceHint || '').toUpperCase()

  const gating =
    auto ||
    locked ||
    manual !== 'OFF' ||
    options.autoCurrencyRegion === false ||
    options.lockSourceCurrency === false

  if (!gating) {
    return true
  }

  if (auto && !locked) {
    // US/CA/UK auto: $ family + £/p/¢ + ISO + explicit foreign (€/R$/…)
    if (AUTO_REGION_SYMBOL_RE.test(raw) || EXPLICIT_FOREIGN_RE.test(raw)) return true
    if (unit.length === 3 && raw.toUpperCase().includes(unit)) return true
    return false
  }

  if (locked || manual !== 'OFF') {
    const src = lockedSrc
    if (!src || src === 'OFF') return false
    // Ignore clear other-currency markers when locked to a different source
    if (EXPLICIT_FOREIGN_RE.test(raw)) {
      const syms = symbolsForCurrency(src)
      const ownForeign = syms.some((sy) => raw.includes(sy))
      if (!ownForeign && unit !== src && hit.kind === 'currency') return false
    }
    if (unit !== src && hit.kind === 'currency') {
      // Allow $ / ＄ / Rs when they are in the source's symbol list (MXN/INR/…)
      const syms = symbolsForCurrency(src)
      const ok = syms.some((sy) => {
        const esc = sy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        return new RegExp(esc, 'i').test(raw)
      })
      if (!ok && !rawHasIsoCode(raw, src)) return false
      // Remap bare $ under locked MXN etc. is handled by fxBaseFromHit lock
    }
    const syms = symbolsForCurrency(src)
    return (
      syms.some((sy) => {
        const esc = sy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        return new RegExp(esc, 'i').test(raw)
      }) ||
      rawHasIsoCode(raw, src) ||
      unit === src
    )
  }

  return false
}
