import type { ImperialUnit, ManualResult, MetricUnit, UnitCategory } from './types'

/** Exact SI factors (US customary where applicable). */
const TO_BASE: Record<ImperialUnit, { base: number; category: UnitCategory }> = {
  lb: { base: 0.45359237, category: 'weight' }, // kg
  oz: { base: 0.028349523125, category: 'weight' }, // kg
  in: { base: 0.0254, category: 'length' }, // m
  ft: { base: 0.3048, category: 'length' }, // m
  yd: { base: 0.9144, category: 'length' }, // m
  mi: { base: 1609.344, category: 'length' }, // m
  fl_oz: { base: 0.0295735295625, category: 'volume' }, // L
  cup: { base: 0.2365882365, category: 'volume' }, // L
  tbsp: { base: 0.01478676478125, category: 'volume' }, // L
  tsp: { base: 0.00492892159375, category: 'volume' }, // L
  pint: { base: 0.473176473, category: 'volume' }, // L
  quart: { base: 0.946352946, category: 'volume' }, // L
  gallon: { base: 3.785411784, category: 'volume' }, // L
  fahrenheit: { base: 0, category: 'temperature' },
}

export const UNIT_LABELS_ZH: Record<ImperialUnit, string> = {
  lb: '磅 (lb)',
  oz: '盎司 (oz)',
  in: '英寸 (in)',
  ft: '英尺 (ft)',
  yd: '码 (yd)',
  mi: '英里 (mi)',
  fl_oz: '液盎司 (fl oz)',
  cup: '杯 (cup)',
  tbsp: '汤匙 (tbsp)',
  tsp: '茶匙 (tsp)',
  pint: '品脱 (pint)',
  quart: '夸脱 (quart)',
  gallon: '加仑 (gallon)',
  fahrenheit: '华氏度 (°F)',
}

export const CATEGORY_UNITS: Record<UnitCategory, ImperialUnit[]> = {
  weight: ['lb', 'oz'],
  length: ['in', 'ft', 'yd', 'mi'],
  volume: ['fl_oz', 'cup', 'tbsp', 'tsp', 'pint', 'quart', 'gallon'],
  temperature: ['fahrenheit'],
}

export const CATEGORY_LABELS_ZH: Record<UnitCategory, string> = {
  weight: '重量',
  length: '长度',
  volume: '体积',
  temperature: '温度',
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  let digits: number
  if (abs >= 100) digits = 1
  else if (abs >= 10) digits = 2
  else if (abs >= 1) digits = 2
  else if (abs >= 0.1) digits = 2
  else digits = 3
  const fixed = n.toFixed(digits)
  return fixed.replace(/\.?0+$/, '')
}

function pickWeight(kg: number): { value: number; unit: MetricUnit } {
  // ≥0.5 kg → kg (e.g. 2 lb ≈ 0.91 kg); smaller masses stay in grams (12 oz ≈ 340 g).
  if (Math.abs(kg) >= 0.5) return { value: kg, unit: 'kg' }
  return { value: kg * 1000, unit: 'g' }
}

function pickLength(m: number): { value: number; unit: MetricUnit } {
  const abs = Math.abs(m)
  if (abs >= 1000) return { value: m / 1000, unit: 'km' }
  // Prefer meters from ~0.5 m so 1 yd stays in meters.
  if (abs >= 0.5) return { value: m, unit: 'm' }
  if (abs >= 0.01) return { value: m * 100, unit: 'cm' }
  return { value: m * 1000, unit: 'mm' }
}

function pickVolume(liters: number): { value: number; unit: MetricUnit } {
  if (Math.abs(liters) >= 1) return { value: liters, unit: 'L' }
  return { value: liters * 1000, unit: 'ml' }
}

const METRIC_SUFFIX: Record<MetricUnit, string> = {
  kg: 'kg',
  g: 'g',
  m: 'm',
  cm: 'cm',
  mm: 'mm',
  km: 'km',
  L: 'L',
  ml: 'ml',
  celsius: '°C',
}

export function convertImperial(value: number, unit: ImperialUnit): ManualResult {
  if (unit === 'fahrenheit') {
    const celsius = ((value - 32) * 5) / 9
    return {
      metricValue: celsius,
      metricUnit: 'celsius',
      metricLabel: `${formatNumber(celsius)} °C`,
    }
  }

  const { base, category } = TO_BASE[unit]
  const si = value * base
  let picked: { value: number; unit: MetricUnit }

  if (category === 'weight') picked = pickWeight(si)
  else if (category === 'length') picked = pickLength(si)
  else picked = pickVolume(si)

  return {
    metricValue: picked.value,
    metricUnit: picked.unit,
    metricLabel: `${formatNumber(picked.value)} ${METRIC_SUFFIX[picked.unit]}`,
  }
}

export function categoryOf(unit: ImperialUnit): UnitCategory {
  return TO_BASE[unit].category
}
