import { describe, expect, it } from 'vitest'
import { detectImperialUnits } from './detect'

describe('detectImperialUnits', () => {
  it('returns empty for blank text', () => {
    expect(detectImperialUnits('')).toEqual([])
    expect(detectImperialUnits('   ')).toEqual([])
  })

  it('detects mixed label values', () => {
    const hits = detectImperialUnits('Net Wt 12 oz (340g) and 2 lb pack, width 8 in')
    const units = hits.map((h) => h.imperialUnit)
    expect(units).toContain('oz')
    expect(units).toContain('lb')
    expect(units).toContain('in')

    const oz = hits.find((h) => h.imperialUnit === 'oz')!
    expect(oz.value).toBe(12)
    expect(oz.metricUnit).toBe('g')
    expect(oz.metricValue).toBeCloseTo(340.1942775, 3)
  })

  it('prefers fl oz over oz', () => {
    const hits = detectImperialUnits('Contains 16 fl oz')
    expect(hits).toHaveLength(1)
    expect(hits[0].imperialUnit).toBe('fl_oz')
    expect(hits[0].value).toBe(16)
  })

  it('detects temperature forms', () => {
    const a = detectImperialUnits('Bake at 350°F for 20 min')
    expect(a.some((h) => h.imperialUnit === 'fahrenheit' && h.value === 350)).toBe(true)

    const b = detectImperialUnits('Preheat 180 F')
    expect(b.some((h) => h.imperialUnit === 'fahrenheit' && h.value === 180)).toBe(true)
  })

  it('detects cooking volume units', () => {
    const hits = detectImperialUnits('1 cup flour, 2 tbsp sugar, 1 tsp salt')
    const byUnit = Object.fromEntries(hits.map((h) => [h.imperialUnit, h.value]))
    expect(byUnit.cup).toBe(1)
    expect(byUnit.tbsp).toBe(2)
    expect(byUnit.tsp).toBe(1)
  })

  it('does not double-count overlapping matches', () => {
    const hits = detectImperialUnits('12 ounces')
    expect(hits).toHaveLength(1)
    expect(hits[0].imperialUnit).toBe('oz')
  })
})
