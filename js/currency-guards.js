/**
 * Round 11–13: gate currency OCR — no short-symbol false money; align with manual source FX.
 */

/**
 * Never treat these lone / short / ambiguous tokens as money — R20: even when that ISO is locked
 * (`Q`+GTQ, `lei`+RON, `kr`+SEK, … → no money).
 */
export const BANNED_SHORT_CURRENCY_TOKENS = new Set([
  'P', 'D', 'K', 'L', 'l', 'Q', 'R', 'E', 'Le', 'LE', 'Mt', 'MT', 'Sr', 'SR',
  'FG', 'KM', 'Br', 'BR', 'Nu', 'Rf', 'MK', 'ZK', 'VT', 'Ar',
  // R20 reverse FX — ambiguous words never money even with matching lock
  'lei', 'LEI', 'kr', 'KR', 'Kr',
])

/** Short token → ISO (historical map; R20 shortTokenAllowed always false). */
export const SHORT_TOKEN_SOURCE_MAP = {
  P: 'BWP',
  D: 'GMD',
  K: 'PGK', // also ZMW when ZMW locked — see shortTokenAllowed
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

/** Alternate short-token hosts (R13: ZMW accepts K). */
const SHORT_TOKEN_ALT = {
  K: ['ZMW', 'PGK'],
}

/** US/CA/UK auto: $ family + £ + p/¢ + ISO; also explicit foreign € / R$ / … */
const AUTO_REGION_SYMBOL_RE =
  /(?:US\$|CA\$|C\$|£|\$|¢|(?<![A-Za-z])p(?:ence)?(?![A-Za-z])|€|R\$|¥|￥|₹|zł|Kč|₽|₩|₫|₱|₺|₴|฿|₦|₪|元|円)/i

const EXPLICIT_FOREIGN_RE =
  /(?:€|R\$|¥|￥|₹|zł|Kč|₽|₩|₫|₱|₺|₴|฿|₦|₪|元|円|FCFA|(?<![A-Za-z])CFA\b)/i

const FALSE_MONEY_CONTEXT_RE =
  /\b(?:vitamin|vitamins|page|pages|pg\.?|grade|grades|zip(?:\s*code)?|postal|quarter|quarters|room|apt|apartment|highway|hwy|route|rt\.?|model|size|chapter|ch\.?|section|sec\.?|version|ver\.?|level|lvl|class|type|group|team|gate|dock|bay|aisle|row|seat|table|flight|tall|years?|stars?|dec(?:ember)?)\b/i

const VIDEO_RES_PENCE_RE = /^(?:480|720|1080|1440|2160)p$/i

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
    USD: ['US$', 'USD', '$', '＄', '¢'],
    CAD: ['CA$', 'C$', 'CAD', '$', '＄', '¢'],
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
    MXN: ['MXN$', 'MX$', 'MXN', '$', '＄'],
    KYD: ['CI$', 'KYD', '$', '＄'],
    BMD: ['BD$', 'BMD', '$', '＄'],
    BSD: ['B$', 'BSD', '$', '＄'],
    CVE: ['$', '＄', 'CVE'],
    // R24: all locked `$` / `£` / `¥` hosts
    ARS: ['ARS$', 'ARS', '$', '＄'],
    BBD: ['Bds$', 'BBD', '$', '＄'],
    BND: ['B$', 'BND', '$', '＄'],
    BZD: ['BZ$', 'BZD', '$', '＄'],
    CLP: ['CLP$', 'CLP', '$', '＄'],
    COP: ['COP$', 'COP', '$', '＄'],
    DOP: ['RD$', 'DOP', '$', '＄'],
    FJD: ['FJ$', 'FJD', '$', '＄'],
    GYD: ['G$', 'GYD', '$', '＄'],
    JMD: ['J$', 'JMD', '$', '＄'],
    LRD: ['L$', 'LRD', '$', '＄'],
    NAD: ['N$', 'NAD', '$', '＄'],
    SBD: ['SI$', 'SBD', '$', '＄'],
    SRD: ['SRD', 'Sr', '$', '＄'],
    TTD: ['TT$', 'TTD', '$', '＄'],
    UYU: ['$U', 'UYU', '$', '＄'],
    XCD: ['EC$', 'XCD', '$', '＄'],
    FKP: ['£', 'FKP'],
    GIP: ['£', 'GIP'],
    SHP: ['£', 'SHP'],
    SSP: ['£', 'SSP'],
    // R23/R24: locked SGD/HKD/TWD also honor bare `$` (US$ still blocked below)
    HKD: ['HK$', 'HKD', '$', '＄'],
    TWD: ['NT$', 'TWD', '$', '＄'],
    SGD: ['S$', 'SGD', '$', '＄'],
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
    GTQ: ['GTQ', 'Q'],
    HNL: ['HNL', 'L'],
    ZMW: ['ZMW', 'ZK', 'K'],
    MWK: ['MWK', 'MK'],
    MMK: ['MMK', 'Ks'],
    LAK: ['LAK', '₭'],
    KHR: ['KHR', '៛'],
    MYR: ['RM', 'MYR'],
    IDR: ['Rp', 'IDR'],
  }
  return map[c] || [c]
}

/** UK pence amount (99p / 5p each) — not BWP short P. */
export function isUkPenceRaw(raw) {
  const s = String(raw || '').trim()
  if (VIDEO_RES_PENCE_RE.test(s)) return false
  return (
    /^\d+(?:[.,]\d+)?p(?:ence)?(?:\s*each)?$/i.test(s) ||
    /^\d+(?:[.,]\d+)?p(?:ence)?\s*(?:\/|\bper\b)/i.test(s) ||
    /^\d+(?:[.,]\d+)?\s+pence\b/i.test(s)
  )
}

function extractShortToken(raw) {
  const s = String(raw || '').trim()
  if (isUkPenceRaw(s)) return null
  const m = s.match(
    /^(?:(\d+(?:[.,]\d+)?)\s*([A-Za-z]{1,3})|([A-Za-z]{1,3})\s*(\d+(?:[.,]\d+)?))$/,
  )
  if (!m) return null
  return (m[2] || m[3] || '').trim() || null
}

/**
 * R20: banned short tokens never become money — even when that ISO is the locked source
 * (`Q 4` + GTQ, `MT 59601` + MZN, `K 50` + ZMW → no money).
 */
function shortTokenAllowed(_tok, _lockedSource) {
  return false
}

function rawUsesBannedShortToken(raw, lockedSource) {
  if (isUkPenceRaw(raw)) return false
  const tok = extractShortToken(raw)
  if (!tok) return false
  if (shortTokenAllowed(tok, lockedSource)) return false
  if (BANNED_SHORT_CURRENCY_TOKENS.has(tok)) return true
  if (BANNED_SHORT_CURRENCY_TOKENS.has(tok.toUpperCase())) return true
  return false
}

/**
 * Match a currency symbol with longest-prefix / word-boundary rules (R13 #3).
 * Bare `$` must not eat `US$` / `R$`; bare `R` must not eat `Kr`/`Fr`/`Rp`/`RM`/`R$`.
 */
export function rawMatchesSymbol(raw, sym) {
  const s = String(raw || '')
  const token = String(sym || '')
  if (!token) return false
  if (token === '$' || token === '＄') {
    // Longest-prefix: reject tagged dollars (US$/R$/MX$/…)
    return /(?<![A-Za-z])(?:\$|＄)/.test(s) && !/[A-Za-z](?:\$|＄)/.test(s)
  }
  if (token === 'R') {
    return /(?<![A-Za-z])R(?!\$|[A-Za-z])/.test(s)
  }
  if (token === 'K') {
    // Must not match inside Kč (č is not [A-Za-z])
    if (/Kč/i.test(s)) return false
    return /(?<![A-Za-z])K(?![A-Za-z\u00C0-\u024F])/.test(s)
  }
  if (token === 'L' || token === 'l') {
    // HNL/LSL short L — must not match inside `lei`
    return /(?<![A-Za-z])[Ll](?![A-Za-z])/.test(s)
  }
  if (token === 'D') {
    return /(?<![A-Za-z])D(?![A-Za-z])/.test(s)
  }
  if (token === 'Q') {
    return /(?<![A-Za-z])Q(?![A-Za-z])/.test(s)
  }
  if (token === 'E') {
    return /(?<![A-Za-z])E(?![A-Za-z])/.test(s)
  }
  if (token === 'P') {
    // Prefix P (BWP) — not UK 99p
    return /(?<![A-Za-z0-9])P(?=\s*\d)/.test(s)
  }
  if (token === 'p' || token === 'pence') {
    return isUkPenceRaw(s) || /(?<![A-Za-z])p(?:ence)?(?![A-Za-z])/i.test(s)
  }
  // Tagged dollars (S$/A$/US$…) — letter run must not be a longer prefix (US$ ≠ S$)
  if (/^[A-Za-z]{1,3}\$$/.test(token)) {
    const letters = token.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?:^|[^A-Za-z])${letters}\\$`, 'i').test(s)
  }
  if (/^[A-Za-z]{2,}$/.test(token)) {
    const esc = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?:^|[^A-Za-z])${esc}(?:[^A-Za-z]|$)`, 'i').test(s)
  }
  const esc = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(esc, 'i').test(s)
}

function rawMatchesAnySymbol(raw, symbols) {
  // Longest first so MXN$ / US$ win over bare $
  const ordered = [...symbols].sort((a, b) => b.length - a.length)
  return ordered.some((sy) => rawMatchesSymbol(raw, sy))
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
  const fullText = String(text || options.text || '')
  const window = fullText.slice(
    Math.max(0, (hit.start || 0) - 24),
    (hit.end || 0) + 48,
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

  if (VIDEO_RES_PENCE_RE.test(raw.trim())) return false
  if (rawUsesBannedShortToken(raw, lockedSrc)) return false
  if (FALSE_MONEY_CONTEXT_RE.test(window)) return false

  // Suffix L/l is always litre — never money (even if HNL/LSL locked)
  if (/\d\s*[Ll]\b/.test(raw) && !/LSL|HNL/i.test(raw)) return false
  // HNL `L 50 ml` — volume, not lempira
  if (/\bL\s*\d+(?:[.,]\d+)?\s*ml\b/i.test(raw) || /\bL\s*\d+(?:[.,]\d+)?\s*ml\b/i.test(window)) {
    return false
  }
  if (/\bL\s+\d+(?:[.,]\d+)?\s*ml\b/i.test(window)) return false

  const unit = String(hit.unit || hit.sourceHint || '').toUpperCase()
  const isoHint = String(hit.sourceHint || '').toUpperCase()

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
    if (isUkPenceRaw(raw)) return true
    if (AUTO_REGION_SYMBOL_RE.test(raw) || EXPLICIT_FOREIGN_RE.test(raw)) return true
    // Explicit ISO in raw (990 HUF/kg → sourceHint HUF even when unit is kg)
    if (isoHint.length === 3 && raw.toUpperCase().includes(isoHint)) return true
    if (unit.length === 3 && /^[A-Z]{3}$/.test(unit) && raw.toUpperCase().includes(unit)) return true
    // Place-name Rs / ₨ (Karachi → PKR, Mauritius → MUR, …) kept under auto
    if (
      /Rs\.?|₨/i.test(raw) &&
      /PKR|INR|LKR|NPR|MUR|Pakistan|Karachi|Lahore|Islamabad|India|Nepal|Sri\s*Lanka|Mauritius|Colombo|Kathmandu/i.test(
        window + ' ' + fullText,
      )
    ) {
      return true
    }
    // includeCurrencyHits OFF-target still needs a recognizable money mark
    if (options.includeCurrencyHits === true && (isoHint.length === 3 || /Rs\.?|₨/i.test(raw))) {
      if (isoHint.length === 3 && raw.toUpperCase().includes(isoHint)) return true
      if (/Rs\.?|₨/i.test(raw)) return true
    }
    return false
  }

  if (locked || manual !== 'OFF') {
    const src = lockedSrc
    if (!src || src === 'OFF') return false
    const syms = symbolsForCurrency(src)

    // R21: explicit US$ is never money unless USD (or US$ listed) is the locked source
    if (/US\$/i.test(raw) && src !== 'USD' && !syms.some((sy) => /^US\$$/i.test(sy))) {
      return false
    }
    // R21: Kč never money unless CZK locked
    if (/Kč/i.test(raw) && src !== 'CZK') return false

    // Ignore clear other-currency markers when locked to a different source
    if (EXPLICIT_FOREIGN_RE.test(raw)) {
      const ownForeign = rawMatchesAnySymbol(raw, syms)
      if (!ownForeign && unit !== src && hit.kind === 'currency') return false
    }

    // Manual source: only complete tokens for that source (longest-prefix aware)
    if (rawMatchesAnySymbol(raw, syms) || rawHasIsoCode(raw, src) || unit === src) {
      // Extra: MXN must not accept US$/R$ even if `$` listed
      if (src === 'MXN' && /(?:US|R)\$/i.test(raw) && !/MXN\$|MX\$/i.test(raw)) return false
      // ZAR must not accept Kr/Fr/Rp/RM/R$
      if (src === 'ZAR' && /(?:\bKr\b|\bFr\b|\bRp\b|\bRM\b|R\$)/i.test(raw) && !/(?<![A-Za-z])R(?!\$|[A-Za-z])/.test(raw) && !/\bZAR\b/i.test(raw)) {
        return false
      }
      // GTQ: quarter context already filtered; also reject Q3-style
      if (src === 'GTQ' && /\bQ\d\b/i.test(raw)) return false
      // Foreign ISO unit under a different lock — allow shared `$` / `£` / yen glyphs
      // when the locked currency lists that bare symbol (R22 locked-symbol).
      // price_per_* hits store the imperial measure in `unit` (`gal` → `GAL`);
      // that is not a currency code, so only apply this check to currency hits.
      if (hit.kind === 'currency' && unit && /^[A-Z]{3}$/.test(unit) && unit !== src) {
        const dollarFamily = syms.some((sy) => sy === '$' || sy === '＄')
        const bareDollar = /(?<![A-Za-z])(?:\$|＄)/.test(raw) && !/[A-Za-z](?:\$|＄)/.test(raw)
        const poundFamily = syms.some((sy) => sy === '£') && unit === 'GBP' && /£/.test(raw)
        const yenFamily =
          (src === 'JPY' || src === 'CNY') &&
          (unit === 'JPY' || unit === 'CNY') &&
          /[¥￥円元]/.test(raw)
        if (!(dollarFamily && bareDollar) && !poundFamily && !yenFamily) return false
      }
      return true
    }
    return false
  }

  return false
}
