/**
 * Round 11: gate currency OCR — no short-symbol false money; align with manual source FX.
 */

/** Never treat these lone / short tokens as money (vitamins, litres, grades, …). */
export const BANNED_SHORT_CURRENCY_TOKENS = new Set([
  'P', 'D', 'K', 'L', 'l', 'Q', 'R', 'E', 'Le', 'LE', 'Mt', 'MT', 'Sr', 'SR',
  'FG', 'KM', 'Br', 'BR', 'Nu', 'Rf', 'MK', 'ZK', 'VT', 'Ar',
])

/** US/CA/UK auto-source may only keep these symbol families (+ ISO codes). */
const AUTO_REGION_SYMBOL_RE =
  /(?:US\$|CA\$|C\$|£|\$|¢|\bp(?:ence)?\b)/i

const FALSE_MONEY_CONTEXT_RE =
  /\b(?:vitamin|vitamins|page|pages|pg\.?|grade|grades|zip(?:\s*code)?|postal|quarter|quarters|room|apt|apartment|highway|hwy|route|rt\.?|model|size|chapter|ch\.?|section|sec\.?|version|ver\.?|level|lvl|class|type|group|team|gate|dock|bay|aisle|row|seat|table|flight|gate)\b/i

/**
 * True when raw looks like a 3-letter ISO currency code adjacent to a number.
 */
export function rawHasIsoCode(raw, code) {
  const c = String(code || '').toUpperCase()
  if (!/^[A-Z]{3}$/.test(c)) return false
  return new RegExp(`(?:^|[^A-Za-z])${c}(?:[^A-Za-z]|$)`, 'i').test(String(raw || ''))
}

/**
 * Distinctive multi-char symbols allowed with a locked manual source (not short singles).
 */
export function symbolsForCurrency(code) {
  const c = String(code || '').toUpperCase()
  const map = {
    USD: ['$', 'US$', 'USD', '¢'],
    CAD: ['$', 'CA$', 'C$', 'CAD', '¢'],
    GBP: ['£', 'GBP', 'p', 'pence'],
    EUR: ['€', 'EUR'],
    BRL: ['R$', 'BRL'],
    JPY: ['¥', '円', 'JPY'],
    CNY: ['￥', '¥', '元', 'CNY', 'RMB'],
    HUF: ['Ft', 'HUF'],
    PLN: ['zł', 'PLN'],
    CZK: ['Kč', 'CZK'],
    RUB: ['₽', 'руб', 'RUB'],
    INR: ['₹', 'INR'],
    KRW: ['₩', 'KRW'],
    CHF: ['CHF', 'Fr'],
    XAF: ['FCFA', 'XAF'],
    XOF: ['CFA', 'XOF'],
    PKR: ['Rs', '₨', 'PKR'],
    AUD: ['A$', 'AU$', 'AUD'],
    NZD: ['NZ$', 'NZD'],
    MXN: ['MX$', 'MXN'],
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
    NOK: ['NOK'],
    DKK: ['DKK'],
    ZAR: ['ZAR'],
    MZN: ['MZN'],
    LSL: ['LSL'],
    BWP: ['BWP'],
    GMD: ['GMD'],
    PGK: ['PGK'],
    SLE: ['SLE'],
    GNF: ['GNF'],
    KMF: ['KMF'],
    ETB: ['ETB'],
    SRD: ['SRD'],
    GTQ: ['GTQ'],
    HNL: ['HNL'],
  }
  return map[c] || [c]
}

function rawUsesBannedShortToken(raw) {
  const s = String(raw || '').trim()
  // e.g. "50 L", "P 50", "D 100", "Le 500", "MT 500"
  const m = s.match(
    /^(?:(\d+(?:[.,]\d+)?)\s*([A-Za-z]{1,3})|([A-Za-z]{1,3})\s*(\d+(?:[.,]\d+)?))$/,
  )
  if (!m) return false
  const tok = (m[2] || m[3] || '').trim()
  if (!tok) return false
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

  // Always drop banned short tokens + vitamin/page/grade/zip/quarter contexts
  if (rawUsesBannedShortToken(raw)) return false
  if (FALSE_MONEY_CONTEXT_RE.test(window)) return false

  const unit = String(hit.unit || hit.sourceHint || '').toUpperCase()

  // Tests / legacy callers with no auto/manual flags: keep distinctive hits, drop shorts
  const gating =
    auto ||
    locked ||
    manual !== 'OFF' ||
    options.autoCurrencyRegion === false ||
    options.lockSourceCurrency === false

  if (!gating) {
    // No FX-region context → still reject shorts (already done); allow other symbols
    return true
  }

  if (auto && !locked) {
    // US/CA/UK: only $/US$/C$/CA$/£/p/¢ + ISO
    if (AUTO_REGION_SYMBOL_RE.test(raw)) return true
    if (unit.length === 3 && raw.toUpperCase().includes(unit)) return true
    return false
  }

  if (locked || manual !== 'OFF') {
    const src = String(
      locked ? options.sourceCurrency : manual || options.sourceCurrency,
    ).toUpperCase()
    if (!src || src === 'OFF') return false
    if (unit !== src && hit.kind === 'currency') return false
    const syms = symbolsForCurrency(src)
    return (
      syms.some((sy) => {
        const esc = sy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        return new RegExp(esc, 'i').test(raw)
      }) || rawHasIsoCode(raw, src)
    )
  }

  // Explicit non-auto + source OFF → no money recognition
  return false
}
