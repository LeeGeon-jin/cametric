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

/** OCR parameter hints driven by predicted class. */
export function ocrHintsForClass(className) {
  switch (className) {
    case 'price_lb':
      return {
        whitelist: "0123456789.$,¢c/lbkg PrixCAD ",
        psm: '6',
        skipRedCircle: true,
        family: 'price',
      }
    case 'recipe':
      return {
        whitelist: "0123456789½¼¾⅓⅔⅛.,cupstbspoz°FBakePreheat flour salt butter sugar ml ",
        psm: '6',
        skipRedCircle: true,
        family: 'recipe',
        fractionSensitive: true,
      }
    case 'lumber':
      return {
        whitelist: "0123456789xX×'\"SPFSTUD ftin.- ",
        psm: '7',
        skipRedCircle: true,
        family: 'lumber',
      }
    case 'package_net':
      return {
        whitelist: '0123456789.,NetWtgozflmL()/- ',
        psm: '6',
        skipRedCircle: true,
        family: 'package',
      }
    case 'nutrition':
      return {
        whitelist: '0123456789½¼¾.,NutritionFactsValeur nutritivePermLcupgcalozServingSize()/- ',
        psm: '6',
        skipRedCircle: true,
        family: 'nutrition',
        fractionSensitive: true,
      }
    case 'oven_f':
      return {
        whitelist: '0123456789°FahrenheitOVENBakeBROIL ',
        psm: '7',
        skipRedCircle: true,
        family: 'oven',
      }
    case 'real_estate':
      return {
        whitelist: "0123456789.,sqftfeet'\"×xCondoLotCeilingLiving ",
        psm: '6',
        skipRedCircle: true,
        family: 're',
      }
    case 'clearance':
      return {
        whitelist: "0123456789'\"CLEARANCEMAXHEIGHTLOW ftin. ",
        psm: '7',
        skipRedCircle: true,
        family: 'clearance',
      }
    case 'scale':
      return {
        whitelist: '0123456789.,lb ozWEIGHT ',
        psm: '7',
        skipRedCircle: true,
        family: 'scale',
      }
    case 'psi':
      return {
        whitelist: '0123456789.,PSIpsiTireInflateMax ',
        psm: '7',
        skipRedCircle: true,
        family: 'psi',
      }
    case 'height':
      return {
        whitelist: "0123456789'\"′″ftinHEIGHTTape marks ",
        psm: '7',
        skipRedCircle: true,
        family: 'height',
      }
    case 'misc_imperial':
      return {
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
