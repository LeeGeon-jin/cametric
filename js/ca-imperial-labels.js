/**
 * Situation labels learned from synth/download content (C1–C12 priorities).
 * Used by the CA pack classifier + OCR routing — not a hand-authored product taxonomy.
 */

export const CA_IMPERIAL_CLASSES = [
  'price_lb',
  'recipe',
  'lumber',
  'package_net',
  'nutrition',
  'oven_f',
  'real_estate',
  'clearance',
  'scale',
  'psi',
  'height',
  'misc_imperial',
  'metric_other',
]

/** Map research situation id → classifier class. */
export const SITUATION_TO_CLASS = {
  C1: 'price_lb',
  C2: 'recipe',
  C3: 'lumber',
  C4: 'package_net',
  C5: 'nutrition',
  C6: 'oven_f',
  C7: 'real_estate',
  C8: 'clearance',
  C9: 'scale',
  C10: 'psi',
  C11: 'height',
  C12: 'misc_imperial',
  NEG: 'metric_other',
  DL: 'misc_imperial',
}

export function isImperialClass(name) {
  return name && name !== 'metric_other'
}

/**
 * Shared Tesseract charset for any imperial situation.
 * 13-way situation at 96px is noisy — do not let a wrong topClass strip
 * digits/$/lb that digit-pack / Tesseract still need to read.
 * (Digit OCR itself remains outside this CA pack.)
 */
const IMPERIAL_CORE_WHITELIST =
  "0123456789.$,¢c/lbkg ozftin'\"×xX-½¼¾⅓⅔⅛°F() "

function withCore(extra) {
  // Dedupe while preserving order (Tesseract whitelist is a charset).
  const seen = new Set()
  let out = ''
  for (const ch of IMPERIAL_CORE_WHITELIST + (extra || '')) {
    if (seen.has(ch)) continue
    seen.add(ch)
    out += ch
  }
  return out
}

/** OCR parameter hints driven by predicted class (situation routing only). */
export function ocrHintsForClass(className) {
  switch (className) {
    case 'price_lb':
      return {
        whitelist: withCore('PrixCAD '),
        psm: '6',
        skipRedCircle: true,
        family: 'price',
      }
    case 'recipe':
      return {
        whitelist: withCore('cupstbspBakePreheat flour salt butter sugar ml '),
        psm: '6',
        skipRedCircle: true,
        family: 'recipe',
        fractionSensitive: true,
      }
    case 'lumber':
      return {
        whitelist: withCore('SPFSTUD '),
        psm: '7',
        skipRedCircle: true,
        family: 'lumber',
      }
    case 'package_net':
      return {
        whitelist: withCore('NetWtgoflmL'),
        psm: '6',
        skipRedCircle: true,
        family: 'package',
      }
    case 'nutrition':
      return {
        whitelist: withCore('NutritionFactsValeur nutritivePermLcupgcalServingSize'),
        psm: '6',
        skipRedCircle: true,
        family: 'nutrition',
        fractionSensitive: true,
      }
    case 'oven_f':
      return {
        whitelist: withCore('ahrenheitOVENBakeBROIL '),
        psm: '7',
        skipRedCircle: true,
        family: 'oven',
      }
    case 'real_estate':
      return {
        whitelist: withCore('sqfeetCondoLotCeilingLiving '),
        psm: '6',
        skipRedCircle: true,
        family: 're',
      }
    case 'clearance':
      return {
        whitelist: withCore('CLEARANCEMAXHEIGHTLOW '),
        psm: '7',
        skipRedCircle: true,
        family: 'clearance',
      }
    case 'scale':
      return {
        whitelist: withCore('WEIGHT '),
        psm: '7',
        skipRedCircle: true,
        family: 'scale',
      }
    case 'psi':
      return {
        whitelist: withCore('PSIpsiTireInflateMax '),
        psm: '7',
        skipRedCircle: true,
        family: 'psi',
      }
    case 'height':
      return {
        whitelist: withCore('′″HEIGHTTape marks '),
        psm: '7',
        skipRedCircle: true,
        family: 'height',
      }
    case 'misc_imperial':
      return {
        // No whitelist clamp — leave charset open for odd imperial signs.
        whitelist: null,
        psm: '6',
        skipRedCircle: true,
        family: 'misc',
      }
    default:
      return {
        whitelist: null,
        psm: null,
        skipRedCircle: false,
        family: 'other',
      }
  }
}
