import { categoryOf, convertImperial } from './convert'
import type { Detection, ImperialUnit } from './types'

interface PatternRule {
  unit: ImperialUnit
  /** Must match number + unit; capture group 1 = numeric value. */
  regex: RegExp
}

/**
 * Longer / more specific unit spellings first so "fl oz" wins over "oz",
 * "fahrenheit" over bare "F", etc.
 */
const RULES: PatternRule[] = [
  {
    unit: 'fahrenheit',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:°\s*[Ff]|degrees?\s*F(?:ahrenheit)?|Fahrenheit)\b/gi,
  },
  {
    unit: 'fl_oz',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:fl\.?\s*ozs?|fluid\s*ounces?)\b/gi,
  },
  {
    unit: 'gallon',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:gallons?|gal\.?)\b/gi,
  },
  {
    unit: 'quart',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:quarts?|qts?\.?)\b/gi,
  },
  {
    unit: 'pint',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:pints?|pts?\.?)\b/gi,
  },
  {
    unit: 'cup',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:cups?)\b/gi,
  },
  {
    unit: 'tbsp',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:tbsps?|tablespoons?)\b/gi,
  },
  {
    unit: 'tsp',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:tsps?|teaspoons?)\b/gi,
  },
  {
    unit: 'lb',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:lbs?\.?|pounds?)\b/gi,
  },
  {
    unit: 'oz',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:ozs?\.?|ounces?)\b/gi,
  },
  {
    unit: 'mi',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:miles?|mi\.?)\b/gi,
  },
  {
    unit: 'yd',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:yards?|yds?\.?)\b/gi,
  },
  {
    unit: 'ft',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:feet|foot|ft\.?)\b/gi,
  },
  {
    unit: 'in',
    regex: /(-?\d+(?:[.,]\d+)?)\s*(?:inches|inch|ins?\.?)\b/gi,
  },
  // Bare °F / trailing F after a number (narrower: avoid matching random F letters)
  {
    unit: 'fahrenheit',
    regex: /(-?\d+(?:[.,]\d+)?)\s*°?\s*F\b/g,
  },
]

function parseNumber(raw: string): number | null {
  const normalized = raw.replace(',', '.')
  const n = Number.parseFloat(normalized)
  return Number.isFinite(n) ? n : null
}

function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd
}

export function detectImperialUnits(text: string): Detection[] {
  if (!text.trim()) return []

  type Hit = {
    start: number
    end: number
    raw: string
    value: number
    unit: ImperialUnit
  }

  const hits: Hit[] = []

  for (const rule of RULES) {
    rule.regex.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = rule.regex.exec(text)) !== null) {
      const value = parseNumber(match[1])
      if (value === null) continue
      const start = match.index
      const end = start + match[0].length
      // Prefer earlier rules (more specific); skip if overlaps an accepted hit
      if (hits.some((h) => overlap(h.start, h.end, start, end))) continue
      hits.push({
        start,
        end,
        raw: match[0].trim(),
        value,
        unit: rule.unit,
      })
    }
  }

  hits.sort((a, b) => a.start - b.start)

  return hits.map((hit, index) => {
    const metric = convertImperial(hit.value, hit.unit)
    return {
      id: `${hit.start}-${hit.unit}-${index}`,
      raw: hit.raw,
      value: hit.value,
      imperialUnit: hit.unit,
      category: categoryOf(hit.unit),
      metricValue: metric.metricValue,
      metricUnit: metric.metricUnit,
      metricLabel: metric.metricLabel,
    }
  })
}
