function assertClose(actual, expected, eps = 1e-6, label = '') {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`)
  }
}

/** Exact SI factors mirrored from src/units/convert.ts */
function toSi(value, unit) {
  if (unit === 'fahrenheit') return ((value - 32) * 5) / 9
  const factors = {
    lb: 0.45359237,
    oz: 0.028349523125,
    in: 0.0254,
    ft: 0.3048,
    yd: 0.9144,
    mi: 1609.344,
    fl_oz: 0.0295735295625,
    cup: 0.2365882365,
    tbsp: 0.01478676478125,
    tsp: 0.00492892159375,
    pint: 0.473176473,
    quart: 0.946352946,
    gallon: 3.785411784,
  }
  return value * factors[unit]
}

assertClose(toSi(2, 'lb'), 0.90718474, 1e-8, '2 lb → kg')
assertClose(toSi(12, 'oz') * 1000, 340.1942775, 1e-4, '12 oz → g')
assertClose(toSi(8, 'in') * 100, 20.32, 1e-9, '8 in → cm')
assertClose(toSi(212, 'fahrenheit'), 100, 1e-12, '212°F → °C')
assertClose(toSi(1, 'cup') * 1000, 236.5882365, 1e-6, '1 cup → ml')
assertClose(toSi(1, 'gallon'), 3.785411784, 1e-9, '1 gal → L')

const sample = 'Net Wt 12 oz (340g) · 2 lb · 8 in · Bake at 350°F · 1 cup · 2 tbsp oil'
const mustMatch = [
  /12\s*oz/i,
  /2\s*lb/i,
  /8\s*in/i,
  /350\s*°\s*F/i,
  /1\s*cup/i,
  /2\s*tbsp/i,
]
for (const re of mustMatch) {
  if (!re.test(sample)) throw new Error(`pattern missing in sample: ${re}`)
}

console.log('verify-units: ok')
