export type UnitCategory = 'weight' | 'length' | 'volume' | 'temperature'

export type ImperialUnit =
  | 'lb'
  | 'oz'
  | 'in'
  | 'ft'
  | 'yd'
  | 'mi'
  | 'fl_oz'
  | 'cup'
  | 'tbsp'
  | 'tsp'
  | 'pint'
  | 'quart'
  | 'gallon'
  | 'fahrenheit'

export type MetricUnit = 'kg' | 'g' | 'm' | 'cm' | 'mm' | 'km' | 'L' | 'ml' | 'celsius'

export interface Detection {
  id: string
  raw: string
  value: number
  imperialUnit: ImperialUnit
  category: UnitCategory
  metricValue: number
  metricUnit: MetricUnit
  metricLabel: string
}

export interface ManualResult {
  metricValue: number
  metricUnit: MetricUnit
  metricLabel: string
}
