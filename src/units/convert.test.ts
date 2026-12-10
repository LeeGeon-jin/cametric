import { describe, expect, it } from 'vitest'
import { convertImperial } from './convert'

describe('convertImperial', () => {
  it('converts pounds to kilograms', () => {
    const r = convertImperial(2, 'lb')
    expect(r.metricUnit).toBe('kg')
    expect(r.metricValue).toBeCloseTo(0.90718474, 6)
    expect(r.metricLabel).toMatch(/kg/)
  })

  it('converts ounces to grams when under 1 kg', () => {
    const r = convertImperial(12, 'oz')
    expect(r.metricUnit).toBe('g')
    expect(r.metricValue).toBeCloseTo(340.1942775, 4)
  })

  it('converts inches to centimeters', () => {
    const r = convertImperial(8, 'in')
    expect(r.metricUnit).toBe('cm')
    expect(r.metricValue).toBeCloseTo(20.32, 6)
  })

  it('converts feet', () => {
    const r = convertImperial(6, 'ft')
    expect(r.metricValue).toBeCloseTo(1.8288, 4)
    expect(['m', 'cm']).toContain(r.metricUnit)
  })

  it('converts yards to meters', () => {
    const r = convertImperial(1, 'yd')
    expect(r.metricUnit).toBe('m')
    expect(r.metricValue).toBeCloseTo(0.9144, 6)
  })

  it('converts miles to kilometers', () => {
    const r = convertImperial(1, 'mi')
    expect(r.metricUnit).toBe('km')
    expect(r.metricValue).toBeCloseTo(1.609344, 6)
  })

  it('converts fluid ounces to milliliters', () => {
    const r = convertImperial(8, 'fl_oz')
    expect(r.metricUnit).toBe('ml')
    expect(r.metricValue).toBeCloseTo(236.5882365, 4)
  })

  it('converts cups to milliliters', () => {
    const r = convertImperial(1, 'cup')
    expect(r.metricUnit).toBe('ml')
    expect(r.metricValue).toBeCloseTo(236.5882365, 6)
  })

  it('converts tablespoons and teaspoons', () => {
    expect(convertImperial(1, 'tbsp').metricValue).toBeCloseTo(14.78676478125, 6)
    expect(convertImperial(1, 'tsp').metricValue).toBeCloseTo(4.92892159375, 6)
  })

  it('converts pints, quarts, gallons', () => {
    expect(convertImperial(1, 'pint').metricValue).toBeCloseTo(473.176473, 5)
    expect(convertImperial(1, 'quart').metricValue).toBeCloseTo(946.352946, 5)
    const gal = convertImperial(1, 'gallon')
    expect(gal.metricUnit).toBe('L')
    expect(gal.metricValue).toBeCloseTo(3.785411784, 6)
  })

  it('converts Fahrenheit to Celsius', () => {
    expect(convertImperial(32, 'fahrenheit').metricValue).toBeCloseTo(0, 9)
    expect(convertImperial(212, 'fahrenheit').metricValue).toBeCloseTo(100, 9)
    expect(convertImperial(98.6, 'fahrenheit').metricValue).toBeCloseTo(37, 1)
    expect(convertImperial(212, 'fahrenheit').metricUnit).toBe('celsius')
  })
})
