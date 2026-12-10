import test from 'node:test'
import assert from 'node:assert/strict'
import {
  OCCASIONS,
  REGION_OCCASION_MATRIX,
  getOccasionCell,
  inferOccasion,
  isMetricContext,
  resolveOccasionDefaults,
  matrixStats,
  LIQUID_STANDARDS,
} from '../js/region-unit-matrix.js'
import { analyzeText, detectUnits } from '../js/engine.js'

const REGIONS = ['US', 'CA', 'UK']

/** One representative probe per occasion — asserts convert behavior / default system. */
const CELL_PROBES = {
  road_distance_speed: {
    text: 'Speed limit 60 mph · 5 miles ahead',
    US: (hits) => hits.some((h) => /km\/h|km\b/.test(h.label)),
    CA: () => isMetricContext('CA', 'road_distance_speed') === true,
    UK: (hits) => hits.some((h) => /km\/h|km\b/.test(h.label)),
  },
  fuel_price: {
    text: 'Pump 3.459 /gal',
    US: (hits) => hits.some((h) => /\/L/.test(h.label)),
    CA: () => getOccasionCell('CA', 'fuel_price').convert === false,
    UK: () => getOccasionCell('UK', 'fuel_price').convert === false,
  },
  fuel_economy: {
    text: '30 mpg',
    US: (hits) => hits.some((h) => /7\.8/.test(h.label)),
    CA: (hits) => hits.some((h) => /9\.4/.test(h.label)),
    UK: (hits) => hits.some((h) => /9\.4/.test(h.label)),
  },
  grocery_meat_produce: {
    text: 'Beef 2 lb',
    US: (hits) => hits.some((h) => /kg/.test(h.label)),
    CA: (hits) => hits.some((h) => /kg/.test(h.label)),
    UK: () => getOccasionCell('UK', 'grocery_meat_produce').system === 'metric',
  },
  grocery_bulk: {
    text: 'Bulk almonds $8 /lb',
    US: (hits) => hits.some((h) => /\/kg/.test(h.label) || h.kind === 'price_per_weight'),
    CA: (hits) => hits.some((h) => /lb|kg/.test(h.raw + h.label)),
    UK: () => getOccasionCell('UK', 'grocery_bulk').convert === false,
  },
  grocery_beverage: {
    text: 'Soda 16 oz can',
    US: (hits) => hits.some((h) => /473/.test(h.label)),
    CA: (hits) => hits.some((h) => /473/.test(h.label)),
    UK: (hits) => hits.some((h) => /473/.test(h.label)),
  },
  grocery_milk: {
    text: 'Milk 1 pint',
    US: (hits) => hits.some((h) => /473|0\.47/.test(h.label)),
    CA: (hits) => hits.some((h) => /568/.test(h.label)),
    UK: (hits) => hits.some((h) => /568/.test(h.label)),
  },
  bar_beer: {
    text: 'Beer 16 oz',
    US: (hits) => hits.some((h) => /473/.test(h.label)),
    CA: (hits) => hits.some((h) => /473/.test(h.label)),
    UK: (hits) => hits.some((h) => /473/.test(h.label)),
  },
  bar_spirits: {
    text: 'Whisky 1.5 fl oz',
    US: (hits) => hits.some((h) => /ml/.test(h.label)),
    CA: (hits) => hits.some((h) => /ml/.test(h.label)),
    UK: () => getOccasionCell('UK', 'bar_spirits').convert === false,
  },
  recipe_cup_spoon: {
    text: '1 cup flour',
    US: (hits) => hits.some((h) => /236/.test(h.label)),
    CA: (hits) => hits.some((h) => /250/.test(h.label)),
    UK: (hits) => hits.some((h) => /250/.test(h.label)),
  },
  recipe_oz: {
    text: 'Recipe: 8 oz flour',
    US: (hits) => hits.some((h) => /g|kg/.test(h.label)),
    CA: (hits) => hits.some((h) => /g|kg/.test(h.label)),
    UK: (hits) => hits.some((h) => /g|kg/.test(h.label)),
  },
  wind_speed: {
    text: 'Wind 20 mph',
    US: (hits) => hits.some((h) => /km\/h/.test(h.label)),
    CA: () => getOccasionCell('CA', 'wind_speed').convert === false,
    UK: (hits) => hits.some((h) => /km\/h/.test(h.label)),
  },
  clearance: {
    text: "Clearance 14'6\"",
    US: (hits) => hits.some((h) => /m\b/.test(h.label)),
    CA: (hits) => hits.some((h) => /m\b/.test(h.label)),
    UK: (hits) => hits.some((h) => /4\.42\s*m/.test(h.label)),
  },
  oven_temp: {
    text: 'Preheat oven 350°F',
    US: (hits) => hits.some((h) => /°C/.test(h.label)),
    CA: (hits) =>
      getOccasionCell('CA', 'oven_temp').convert === true &&
      hits.some((h) => /°C/.test(h.label)),
    UK: () => getOccasionCell('UK', 'oven_temp').system === 'metric' || getOccasionCell('UK', 'oven_temp').convert === false,
  },
  weather_temp: {
    text: 'Today 20°',
    US: (hits) => hits.some((h) => /-6\.67/.test(h.label)),
    CA: (hits) => hits.some((h) => /^20(\.0+)? °C$/.test(h.label.trim()) || h.label.replace(/\s/g, '') === '20°C'),
    UK: (hits) => hits.some((h) => h.label.replace(/\s/g, '') === '20°C'),
  },
  body_temp: {
    text: 'Fever 100°F',
    US: (hits) => hits.some((h) => /°C/.test(h.label)),
    CA: () => isMetricContext('CA', 'body_temp'),
    UK: () => isMetricContext('UK', 'body_temp'),
  },
  height: {
    text: 'Height 5\'10"',
    US: (hits) => hits.some((h) => /cm|m\b/.test(h.label)),
    CA: (hits) => hits.some((h) => /cm|m\b/.test(h.label)),
    UK: (hits) => hits.some((h) => /cm|m\b/.test(h.label)),
  },
  weight: {
    text: '12 st 4 lb',
    US: (hits) => hits.some((h) => /kg/.test(h.label)),
    CA: (hits) => hits.some((h) => /kg/.test(h.label)),
    UK: (hits) => hits.some((h) => /7[78]\./.test(h.label)),
  },
  house_area: {
    text: 'Apartment 1200 sq ft',
    US: (hits) => hits.some((h) => /m²/.test(h.label)),
    CA: (hits) => hits.some((h) => /m²/.test(h.label)),
    UK: (hits) => hits.some((h) => /m²/.test(h.label)),
  },
  land_area: {
    text: 'Plot 2 acres',
    US: (hits) => hits.some((h) => /ha/.test(h.label)),
    CA: (hits) => hits.some((h) => /ha/.test(h.label)),
    UK: (hits) => hits.some((h) => /ha/.test(h.label)),
  },
  lumber: {
    text: 'Board 8 feet',
    US: (hits) => hits.some((h) => /m\b|cm/.test(h.label)),
    CA: (hits) => hits.some((h) => /m\b|cm/.test(h.label)),
    UK: (hits) => hits.some((h) => /m\b|cm/.test(h.label)),
  },
  tire_pressure: {
    text: 'Tire 32 psi',
    US: (hits) => hits.some((h) => /kPa/.test(h.label)),
    CA: (hits) => hits.some((h) => /kPa/.test(h.label)),
    UK: (hits) => hits.some((h) => /kPa/.test(h.label)),
  },
  room_furniture: {
    text: 'Desk 60 inches',
    US: (hits) => hits.some((h) => /cm|m\b/.test(h.label)),
    CA: (hits) => hits.some((h) => /cm|m\b/.test(h.label)),
    UK: (hits) => hits.some((h) => /cm|m\b/.test(h.label)),
  },
  screen_size: {
    text: 'TV 55 inch screen',
    US: (hits) => hits.some((h) => /cm|m\b/.test(h.label)),
    CA: (hits) => hits.some((h) => /cm|m\b/.test(h.label)),
    UK: (hits) => hits.some((h) => /cm|m\b/.test(h.label)),
  },
  aviation_marine: {
    text: 'Cruise 220 knots',
    US: (hits) => hits.some((h) => /km\/h/.test(h.label)),
    CA: (hits) => hits.some((h) => /km\/h/.test(h.label)),
    UK: (hits) => hits.some((h) => /km\/h/.test(h.label)),
  },
  parcel_luggage: {
    text: 'Luggage 50 lb',
    US: (hits) => hits.some((h) => /kg/.test(h.label)),
    CA: (hits) => hits.some((h) => /kg/.test(h.label)),
    UK: () => getOccasionCell('UK', 'parcel_luggage').convert === false,
  },
  freight_tonnage: {
    text: '7.5 tons',
    US: (hits) => hits.some((h) => /6\.8/.test(h.label)),
    // CA W&M Act: ton = 2000 lb (short)
    CA: (hits) => hits.some((h) => /6\.8/.test(h.label)),
    UK: (hits) => hits.some((h) => /7\.62/.test(h.label)),
  },
  outdoor_sports: {
    text: 'Race 5 miles',
    US: (hits) => hits.some((h) => /km/.test(h.label)),
    CA: (hits) => hits.some((h) => /km/.test(h.label)),
    UK: (hits) => hits.some((h) => /km/.test(h.label)),
  },
}

test('r7-matrix: complete US×CA×UK × occasion cells with sources', () => {
  const stats = matrixStats()
  assert.equal(stats.regions, 3)
  assert.equal(stats.occasions, OCCASIONS.length)
  assert.equal(stats.cells, 3 * OCCASIONS.length)
  for (const region of REGIONS) {
    for (const occasion of OCCASIONS) {
      const cell = getOccasionCell(region, occasion)
      assert.ok(cell, `${region}/${occasion}`)
      assert.ok(cell.defaultUnit, `${region}/${occasion} defaultUnit`)
      assert.ok(cell.standard, `${region}/${occasion} standard`)
      assert.ok(Array.isArray(cell.sources) && cell.sources.length, `${region}/${occasion} sources`)
      assert.equal(typeof cell.convert, 'boolean')
    }
  }
  assert.ok(Math.abs(LIQUID_STANDARDS.us_gal_L - 3.785411784) < 1e-9)
  assert.ok(Math.abs(LIQUID_STANDARDS.imp_gal_L - 4.54609) < 1e-9)
})

test('r7-matrix: inferOccasion from scene words', () => {
  assert.equal(inferOccasion('Pump 3.459 /gal'), 'fuel_price')
  assert.equal(inferOccasion('High 72 sunny'), 'weather_temp')
  assert.equal(inferOccasion('Pint of lager'), 'bar_beer')
  assert.equal(inferOccasion('1 cup sugar recipe'), 'recipe_cup_spoon')
  assert.equal(inferOccasion('', 'weather'), 'weather_temp')
  assert.equal(inferOccasion('', 'gas'), 'fuel_price')
})

test('r7-matrix: metric contexts skip re-conversion flags', () => {
  assert.equal(isMetricContext('CA', 'fuel_price'), true)
  assert.equal(isMetricContext('UK', 'fuel_price'), true)
  assert.equal(isMetricContext('US', 'fuel_price'), false)
  assert.equal(isMetricContext('CA', 'weather_temp'), true)
  assert.equal(isMetricContext('UK', 'road_distance_speed'), false)
  assert.equal(isMetricContext('CA', 'road_distance_speed'), true)
})

for (const occasion of OCCASIONS) {
  for (const region of REGIONS) {
    test(`r7-matrix cell ${region}/${occasion}`, () => {
      const cell = REGION_OCCASION_MATRIX[region][occasion]
      assert.ok(cell)
      const probe = CELL_PROBES[occasion]
      assert.ok(probe, `probe missing for ${occasion}`)
      const defaults = resolveOccasionDefaults(region, occasion, { text: probe.text })
      assert.equal(defaults.region, region === 'UK' ? 'UK' : region)
      const hits = analyzeText(probe.text, {
        srcConfig: region,
        industryMode: 'auto',
        occasion,
        targetCurrency: 'OFF',
        includeCurrencyHits: true,
      })
      const check = probe[region]
      assert.equal(typeof check, 'function')
      assert.ok(check(hits, cell, defaults), `${region}/${occasion} failed: ${JSON.stringify(hits.map((h) => h.label))}`)
    })
  }
}

test('r7-matrix: CA/UK fuel /L remains metric; US /gal converts', () => {
  const us = analyzeText('3.459 /gal', { srcConfig: 'US', industryMode: 'gas', targetCurrency: 'OFF' })
  assert.ok(us.some((h) => /\/L/.test(h.label)))
  assert.equal(getOccasionCell('CA', 'fuel_price').convert, false)
  assert.equal(getOccasionCell('UK', 'fuel_price').convert, false)
})

test('r7-matrix: draught pint regions', () => {
  assert.ok(analyzeText('Draught pint', { srcConfig: 'UK' }).some((h) => /568/.test(h.label)))
  assert.ok(analyzeText('Pint of lager', { srcConfig: 'CA' }).some((h) => /568/.test(h.label)))
})
