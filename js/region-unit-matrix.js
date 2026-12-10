/**
 * US × CA × UK × occasion → default unit matrix (R7 item 4 supplement).
 *
 * Each cell documents:
 * - defaultUnit: what shoppers/drivers usually see (or the imperial form CAMetric converts)
 * - system: us | imperial | metric | mixed
 * - convert: false → already metric in that region; do not treat bare numbers as imperial
 * - standard: conversion basis when convert is true
 * - sources: authoritative / reference links
 */

export const LIQUID_STANDARDS = {
  us_gal_L: 3.785411784,
  imp_gal_L: 4.54609,
  us_pint_L: 0.473176473,
  imp_pint_L: 0.56826125,
  us_fl_oz_ml: 29.5735295625,
  imp_fl_oz_ml: 28.4130625,
  us_cup_ml: 236.5882365,
  metric_cup_ml: 250,
  short_ton_kg: 907.18474,
  long_ton_kg: 1016.0469088,
  us_mpg_L100: 235.214583,
  imp_mpg_L100: 282.4809363,
}

const SRC = {
  nistHb44:
    'https://www.nist.gov/document/nist-hb-44-2024-appendix-c-general-tables-units-measurement',
  nistHb130: 'https://nvlpubs.nist.gov/nistpubs/hb/2025/NIST.HB.130-2025.pdf',
  caWmAct: 'https://laws-lois.justice.gc.ca/eng/acts/w-6/page-7.html',
  caWmActRoot: 'https://laws-lois.justice.gc.ca/eng/acts/w-6/',
  measurementCanada: 'https://www.ic.gc.ca/eic/site/mc-mc.nsf/eng/home',
  ukUnitsReg:
    'https://www.legislation.gov.uk/uksi/1986/1082/contents/made',
  ukTSRGD: 'https://www.legislation.gov.uk/uksi/2016/362/contents/made',
  govUkRoads: 'https://www.gov.uk/guidance/the-highway-code/traffic-signs',
  fdaCup: 'https://www.fda.gov/food/nutrition-facts-label/how-understand-and-use-nutrition-facts-label',
  bipm: 'https://www.bipm.org/en/measurement-units',
}

/** @typedef {'US'|'CA'|'UK'} RegionCode */
/** @typedef {{
 *   defaultUnit: string,
 *   system: 'us'|'imperial'|'metric'|'mixed',
 *   convert: boolean,
 *   standard: string,
 *   notes?: string,
 *   sources: string[],
 * }} OccasionCell */

/** Occasions covered by the matrix (R7 supplement list). */
export const OCCASIONS = [
  'road_distance_speed',
  'wind_speed',
  'clearance',
  'fuel_price',
  'fuel_economy',
  'grocery_meat_produce',
  'grocery_bulk',
  'grocery_beverage',
  'grocery_milk',
  'bar_beer',
  'bar_spirits',
  'recipe_cup_spoon',
  'recipe_oz',
  'oven_temp',
  'weather_temp',
  'body_temp',
  'height',
  'weight',
  'house_area',
  'land_area',
  'lumber',
  'tire_pressure',
  'room_furniture',
  'screen_size',
  'aviation_marine',
  'parcel_luggage',
  'freight_tonnage',
  'outdoor_sports',
]

/**
 * Full matrix: region → occasion → cell.
 * Canada is mixed: official metric for roads/fuel/weather; imperial habits for body/beer/real-estate.
 */
export const REGION_OCCASION_MATRIX = {
  US: {
    road_distance_speed: {
      defaultUnit: 'mi / mph',
      system: 'us',
      convert: true,
      standard: `1 mi = 1.609344 km; mph→km/h same factor`,
      sources: [SRC.nistHb44],
    },
    wind_speed: {
      defaultUnit: 'mph',
      system: 'us',
      convert: true,
      standard: '1 mph = 1.609344 km/h',
      sources: [SRC.nistHb44],
    },
    clearance: {
      defaultUnit: "ft'in\" height/width",
      system: 'us',
      convert: true,
      standard: '1 in = 0.0254 m',
      sources: [SRC.nistHb44],
    },
    fuel_price: {
      defaultUnit: 'USD / US gal',
      system: 'us',
      convert: true,
      standard: `1 US gal = ${LIQUID_STANDARDS.us_gal_L} L (231 in³)`,
      sources: [SRC.nistHb130, SRC.nistHb44],
    },
    fuel_economy: {
      defaultUnit: 'US mpg',
      system: 'us',
      convert: true,
      standard: `L/100km = ${LIQUID_STANDARDS.us_mpg_L100} / mpg`,
      sources: [SRC.nistHb44],
    },
    grocery_meat_produce: {
      defaultUnit: 'lb / oz',
      system: 'us',
      convert: true,
      standard: '1 lb = 0.45359237 kg; 1 oz = 28.349523125 g',
      sources: [SRC.nistHb130],
    },
    grocery_bulk: {
      defaultUnit: 'lb',
      system: 'us',
      convert: true,
      standard: '1 lb = 0.45359237 kg',
      sources: [SRC.nistHb130],
    },
    grocery_beverage: {
      defaultUnit: 'US fl oz',
      system: 'us',
      convert: true,
      standard: `1 US fl oz = ${LIQUID_STANDARDS.us_fl_oz_ml} ml`,
      sources: [SRC.nistHb44],
    },
    grocery_milk: {
      defaultUnit: 'US gal / qt / pt / fl oz',
      system: 'us',
      convert: true,
      standard: `US gal ${LIQUID_STANDARDS.us_gal_L} L`,
      sources: [SRC.nistHb130],
    },
    bar_beer: {
      defaultUnit: 'US fl oz / US pint',
      system: 'us',
      convert: true,
      standard: `US pint = ${LIQUID_STANDARDS.us_pint_L} L`,
      sources: [SRC.nistHb44],
    },
    bar_spirits: {
      defaultUnit: 'US fl oz',
      system: 'us',
      convert: true,
      standard: `1 US fl oz = ${LIQUID_STANDARDS.us_fl_oz_ml} ml`,
      sources: [SRC.nistHb44],
    },
    recipe_cup_spoon: {
      defaultUnit: 'US cup / tbsp / tsp',
      system: 'us',
      convert: true,
      standard: `1 US cup = ${LIQUID_STANDARDS.us_cup_ml} ml; FDA Nutrition Facts cup ≈ 240 ml`,
      notes: 'Cooking cup 236.59 ml; FDA label serving cup often 240 ml',
      sources: [SRC.nistHb44, SRC.fdaCup],
    },
    recipe_oz: {
      defaultUnit: 'oz (weight) or fl oz by context',
      system: 'us',
      convert: true,
      standard: 'Weight oz unless liquid context → fl oz',
      sources: [SRC.nistHb44],
    },
    oven_temp: {
      defaultUnit: '°F',
      system: 'us',
      convert: true,
      standard: '°C = (°F − 32) × 5/9',
      sources: [SRC.nistHb44],
    },
    weather_temp: {
      defaultUnit: '°F',
      system: 'us',
      convert: true,
      standard: '°C = (°F − 32) × 5/9',
      sources: [SRC.nistHb44],
    },
    body_temp: {
      defaultUnit: '°F',
      system: 'us',
      convert: true,
      standard: '°C = (°F − 32) × 5/9',
      sources: [SRC.nistHb44],
    },
    height: {
      defaultUnit: 'ft / in',
      system: 'us',
      convert: true,
      standard: '1 in = 0.0254 m',
      sources: [SRC.nistHb44],
    },
    weight: {
      defaultUnit: 'lb',
      system: 'us',
      convert: true,
      standard: '1 lb = 0.45359237 kg',
      sources: [SRC.nistHb44],
    },
    house_area: {
      defaultUnit: 'sq ft',
      system: 'us',
      convert: true,
      standard: '1 sq ft = 0.09290304 m²',
      sources: [SRC.nistHb44],
    },
    land_area: {
      defaultUnit: 'acre',
      system: 'us',
      convert: true,
      standard: '1 acre = 4046.8564224 m²',
      sources: [SRC.nistHb44],
    },
    lumber: {
      defaultUnit: 'ft / in',
      system: 'us',
      convert: true,
      standard: '1 ft = 0.3048 m',
      sources: [SRC.nistHb44],
    },
    tire_pressure: {
      defaultUnit: 'psi',
      system: 'us',
      convert: true,
      standard: '1 psi = 6.894757 kPa',
      sources: [SRC.nistHb44],
    },
    room_furniture: {
      defaultUnit: 'in / ft',
      system: 'us',
      convert: true,
      standard: '1 in = 2.54 cm',
      sources: [SRC.nistHb44],
    },
    screen_size: {
      defaultUnit: 'in (diagonal)',
      system: 'us',
      convert: true,
      standard: '1 in = 2.54 cm',
      sources: [SRC.nistHb44],
    },
    aviation_marine: {
      defaultUnit: 'kn / ft',
      system: 'us',
      convert: true,
      standard: '1 kn = 1.852 km/h; altitude in feet',
      sources: [SRC.nistHb44],
    },
    parcel_luggage: {
      defaultUnit: 'lb',
      system: 'us',
      convert: true,
      standard: '1 lb = 0.45359237 kg',
      sources: [SRC.nistHb130],
    },
    freight_tonnage: {
      defaultUnit: 'short ton',
      system: 'us',
      convert: true,
      standard: `1 short ton = ${LIQUID_STANDARDS.short_ton_kg} kg`,
      sources: [SRC.nistHb44],
    },
    outdoor_sports: {
      defaultUnit: 'yd / mi',
      system: 'us',
      convert: true,
      standard: '1 yd = 0.9144 m; 1 mi = 1.609344 km',
      sources: [SRC.nistHb44],
    },
  },

  CA: {
    road_distance_speed: {
      defaultUnit: 'km / km/h',
      system: 'metric',
      convert: false,
      standard: 'Already SI — do not re-convert',
      notes: 'Metric road signs since metrication',
      sources: [SRC.caWmActRoot, SRC.measurementCanada],
    },
    wind_speed: {
      defaultUnit: 'km/h',
      system: 'metric',
      convert: false,
      standard: 'Already SI — do not re-convert',
      sources: [SRC.measurementCanada],
    },
    clearance: {
      defaultUnit: 'm (metric signs); convert ft/in when present',
      system: 'mixed',
      convert: true,
      standard: '1 in = 0.0254 m',
      sources: [SRC.caWmActRoot],
    },
    fuel_price: {
      defaultUnit: 'CAD / L',
      system: 'metric',
      convert: false,
      standard: 'Litres since 1979 — do not treat as /gal',
      sources: [SRC.caWmActRoot, SRC.measurementCanada],
    },
    fuel_economy: {
      defaultUnit: 'L/100km (official); mpg if shown → imperial gal',
      system: 'mixed',
      convert: true,
      standard: `When mpg appears: L/100km = ${LIQUID_STANDARDS.imp_mpg_L100} / mpg`,
      notes: 'Official stickers are metric; spoken mpg uses imperial gallon heritage',
      sources: [SRC.caWmActRoot],
    },
    grocery_meat_produce: {
      defaultUnit: 'kg / g (labels); lb still common on signs',
      system: 'mixed',
      convert: true,
      standard: 'Convert lb/oz when present; ignore bare kg/g',
      sources: [SRC.caWmActRoot],
    },
    grocery_bulk: {
      defaultUnit: 'kg (metric) or lb (supplementary)',
      system: 'mixed',
      convert: true,
      standard: 'Convert lb when present',
      sources: [SRC.caWmActRoot],
    },
    grocery_beverage: {
      defaultUnit: 'mL / L',
      system: 'metric',
      convert: false,
      standard: 'Prepackaged liquids metric; convert only explicit fl oz/oz liquid',
      sources: [SRC.caWmActRoot],
    },
    grocery_milk: {
      defaultUnit: 'L / mL',
      system: 'metric',
      convert: false,
      standard: 'Milk metric since ~1980',
      sources: [SRC.measurementCanada],
    },
    bar_beer: {
      defaultUnit: 'imperial pint',
      system: 'imperial',
      convert: true,
      standard: `1 imp pint = ${LIQUID_STANDARDS.imp_pint_L} L`,
      notes: 'Canadian draught pint follows imperial 20 fl oz',
      sources: [SRC.caWmActRoot],
    },
    bar_spirits: {
      defaultUnit: 'mL (metric pours); oz in some bars',
      system: 'mixed',
      convert: true,
      standard: 'Convert fl oz/oz liquid when present',
      sources: [SRC.caWmActRoot],
    },
    recipe_cup_spoon: {
      defaultUnit: 'metric cup 250 ml / tbsp / tsp',
      system: 'mixed',
      convert: true,
      standard: `1 metric cup = ${LIQUID_STANDARDS.metric_cup_ml} ml`,
      sources: [SRC.caWmActRoot],
    },
    recipe_oz: {
      defaultUnit: 'oz / fl oz when recipes keep imperial',
      system: 'mixed',
      convert: true,
      standard: 'Weight oz unless beverage/liquid context',
      sources: [SRC.caWmActRoot],
    },
    oven_temp: {
      defaultUnit: 'Bare °: ≤260 → °C, ≥275 → °F; explicit °C/°F literal',
      system: 'mixed',
      convert: true,
      standard: 'Bake at 180° → °C; Bake at 350°/275° → °F; Thermostat/Fever high values → °F',
      sources: [SRC.caWmActRoot, SRC.measurementCanada],
    },
    weather_temp: {
      defaultUnit: '°C',
      system: 'metric',
      convert: false,
      standard: 'Official weather °C (Environment Canada)',
      sources: [SRC.measurementCanada, SRC.caWmActRoot],
    },
    body_temp: {
      defaultUnit: '°C',
      system: 'metric',
      convert: false,
      standard: 'Clinical °C; convert only explicit °F',
      sources: [SRC.caWmActRoot],
    },
    height: {
      defaultUnit: 'ft / in (colloquial); cm official',
      system: 'mixed',
      convert: true,
      standard: 'Convert ft/in when present',
      sources: [SRC.caWmActRoot],
    },
    weight: {
      defaultUnit: 'lb (colloquial); kg official',
      system: 'mixed',
      convert: true,
      standard: 'Convert lb/stone when present',
      sources: [SRC.caWmActRoot],
    },
    house_area: {
      defaultUnit: 'sq ft',
      system: 'mixed',
      convert: true,
      standard: 'Real-estate listings commonly sq ft',
      sources: [SRC.caWmActRoot],
    },
    land_area: {
      defaultUnit: 'acre (common) / hectare (official)',
      system: 'mixed',
      convert: true,
      standard: 'Convert acre when present; leave ha alone',
      sources: [SRC.caWmActRoot],
    },
    lumber: {
      defaultUnit: 'ft / in',
      system: 'mixed',
      convert: true,
      standard: 'Dimensional lumber still imperial',
      sources: [SRC.caWmActRoot],
    },
    tire_pressure: {
      defaultUnit: 'psi (also kPa on placard)',
      system: 'mixed',
      convert: true,
      standard: 'Convert psi; leave kPa alone',
      sources: [SRC.caWmActRoot],
    },
    room_furniture: {
      defaultUnit: 'in / ft',
      system: 'mixed',
      convert: true,
      standard: 'Convert in/ft when present',
      sources: [SRC.caWmActRoot],
    },
    screen_size: {
      defaultUnit: 'in (diagonal)',
      system: 'us',
      convert: true,
      standard: 'TV/monitor diagonals in inches worldwide retail',
      sources: [SRC.nistHb44],
    },
    aviation_marine: {
      defaultUnit: 'kn / ft',
      system: 'mixed',
      convert: true,
      standard: 'ICAO/aviation still kn & flight levels in feet',
      sources: [SRC.nistHb44],
    },
    parcel_luggage: {
      defaultUnit: 'kg (airline metric) / lb supplementary',
      system: 'mixed',
      convert: true,
      standard: 'Convert lb when present; leave kg alone',
      sources: [SRC.caWmActRoot],
    },
    freight_tonnage: {
      defaultUnit: 'ton = 2000 lb (short); tonne/t/T = 1000 kg',
      system: 'mixed',
      convert: true,
      standard: `Weights and Measures Act: ton = 2000 pounds → ${LIQUID_STANDARDS.short_ton_kg} kg`,
      sources: [SRC.caWmAct, SRC.caWmActRoot],
    },
    outdoor_sports: {
      defaultUnit: 'm / km (tracks); yards/miles in some sports',
      system: 'mixed',
      convert: true,
      standard: 'Convert yd/mi when present',
      sources: [SRC.caWmActRoot],
    },
  },

  UK: {
    road_distance_speed: {
      defaultUnit: 'mi / mph',
      system: 'imperial',
      convert: true,
      standard: 'Road signs legally miles & mph',
      sources: [SRC.ukUnitsReg],
    },
    wind_speed: {
      defaultUnit: 'mph',
      system: 'imperial',
      convert: true,
      standard: '1 mph = 1.609344 km/h',
      sources: [SRC.ukTSRGD, SRC.govUkRoads],
    },
    clearance: {
      defaultUnit: "ft'in\" (e.g. 14'6\")",
      system: 'imperial',
      convert: true,
      standard: "14'6\" = 4.4196 m",
      sources: [SRC.ukTSRGD, SRC.govUkRoads],
    },
    fuel_price: {
      defaultUnit: 'GBP / L',
      system: 'metric',
      convert: false,
      standard: 'Petrol/diesel sold by the litre — do not re-convert',
      sources: [SRC.ukUnitsReg],
    },
    fuel_economy: {
      defaultUnit: 'imperial mpg',
      system: 'imperial',
      convert: true,
      standard: `L/100km = ${LIQUID_STANDARDS.imp_mpg_L100} / mpg`,
      sources: [SRC.ukUnitsReg, SRC.nistHb44],
    },
    grocery_meat_produce: {
      defaultUnit: 'kg / g (retail metric)',
      system: 'metric',
      convert: false,
      standard: 'Trade metric; convert only explicit lb/oz',
      sources: [SRC.ukUnitsReg],
    },
    grocery_bulk: {
      defaultUnit: 'kg',
      system: 'metric',
      convert: false,
      standard: 'Metric retail; convert explicit lb',
      sources: [SRC.ukUnitsReg],
    },
    grocery_beverage: {
      defaultUnit: 'mL / L',
      system: 'metric',
      convert: false,
      standard: 'Metric bottles; convert fl oz when present',
      sources: [SRC.ukUnitsReg],
    },
    grocery_milk: {
      defaultUnit: 'pint (returnable) or litre',
      system: 'mixed',
      convert: true,
      standard: `Doorstep pint = imp pint ${LIQUID_STANDARDS.imp_pint_L} L; litre packs stay metric`,
      sources: [SRC.ukUnitsReg, SRC.govUkRoads],
    },
    bar_beer: {
      defaultUnit: 'imperial pint',
      system: 'imperial',
      convert: true,
      standard: `Draught beer/cider legally sold by the pint (${LIQUID_STANDARDS.imp_pint_L} L)`,
      sources: [SRC.ukUnitsReg, SRC.govUkRoads],
    },
    bar_spirits: {
      defaultUnit: 'ml (25/35/50 ml measures)',
      system: 'metric',
      convert: false,
      standard: 'Spirit measures metric; convert only explicit fl oz',
      sources: [SRC.ukUnitsReg],
    },
    recipe_cup_spoon: {
      defaultUnit: 'metric cup 250 ml / tbsp / tsp',
      system: 'mixed',
      convert: true,
      standard: `Metric cup ${LIQUID_STANDARDS.metric_cup_ml} ml common in modern UK recipes`,
      sources: [SRC.ukUnitsReg],
    },
    recipe_oz: {
      defaultUnit: 'oz (weight) still common in older recipes',
      system: 'mixed',
      convert: true,
      standard: 'Convert oz; liquid context → imp fl oz',
      sources: [SRC.ukUnitsReg],
    },
    oven_temp: {
      defaultUnit: '°C (gas mark supplementary)',
      system: 'metric',
      convert: false,
      standard: 'Convert only explicit °F',
      sources: [SRC.ukUnitsReg],
    },
    weather_temp: {
      defaultUnit: '°C',
      system: 'metric',
      convert: false,
      standard: 'Met Office °C',
      sources: [SRC.ukUnitsReg],
    },
    body_temp: {
      defaultUnit: '°C',
      system: 'metric',
      convert: false,
      standard: 'Clinical °C',
      sources: [SRC.ukUnitsReg],
    },
    height: {
      defaultUnit: 'ft / in',
      system: 'imperial',
      convert: true,
      standard: 'Personal height commonly ft/in',
      sources: [SRC.ukUnitsReg],
    },
    weight: {
      defaultUnit: 'stone + lb',
      system: 'imperial',
      convert: true,
      standard: '1 stone = 14 lb = 6.35029318 kg',
      sources: [SRC.ukUnitsReg, SRC.govUkRoads],
    },
    house_area: {
      defaultUnit: 'sq ft',
      system: 'mixed',
      convert: true,
      standard: 'Property listings often sq ft',
      sources: [SRC.ukUnitsReg],
    },
    land_area: {
      defaultUnit: 'acre',
      system: 'mixed',
      convert: true,
      standard: 'Acres still used; hectare also official',
      sources: [SRC.ukUnitsReg],
    },
    lumber: {
      defaultUnit: 'mm (trade) / ft in DIY',
      system: 'mixed',
      convert: true,
      standard: 'Convert ft/in when present; leave mm alone',
      sources: [SRC.ukUnitsReg],
    },
    tire_pressure: {
      defaultUnit: 'psi',
      system: 'mixed',
      convert: true,
      standard: 'PSI common on placards; also bar',
      sources: [SRC.ukUnitsReg],
    },
    room_furniture: {
      defaultUnit: 'ft / in / cm',
      system: 'mixed',
      convert: true,
      standard: 'Convert imperial lengths when present',
      sources: [SRC.ukUnitsReg],
    },
    screen_size: {
      defaultUnit: 'in (diagonal)',
      system: 'us',
      convert: true,
      standard: 'Diagonal inches',
      sources: [SRC.nistHb44],
    },
    aviation_marine: {
      defaultUnit: 'kn / ft',
      system: 'mixed',
      convert: true,
      standard: 'Aviation/marine kn & feet',
      sources: [SRC.nistHb44],
    },
    parcel_luggage: {
      defaultUnit: 'kg',
      system: 'metric',
      convert: false,
      standard: 'Airline/post metric; convert explicit lb',
      sources: [SRC.ukUnitsReg],
    },
    freight_tonnage: {
      defaultUnit: 'long ton (word ton/tons) / tonne (T/t)',
      system: 'mixed',
      convert: true,
      standard: `Word ton/tons → long ton ${LIQUID_STANDARDS.long_ton_kg} kg; road limit 7.5T / 7.5 t = metric tonne (already SI)`,
      sources: [SRC.ukUnitsReg, SRC.ukTSRGD, SRC.nistHb44],
    },
    outdoor_sports: {
      defaultUnit: 'yd / mi',
      system: 'imperial',
      convert: true,
      standard: 'Athletics tracks metric, but road races/miles & golf yards persist',
      sources: [SRC.ukUnitsReg],
    },
  },
}

/** Keyword → occasion for AUTO scene inference. */
export const OCCASION_HINTS = [
  { occasion: 'road_distance_speed', re: /\b(?:speed\s*limit|freeway|highway|motorway|exit\s*\d+|miles?\s*ahead)\b/i },
  { occasion: 'wind_speed', re: /\b(?:wind|gusts?|breeze)\b/i },
  { occasion: 'clearance', re: /\b(?:clearance|max\s*height|low\s*bridge|height\s*limit|width\s*limit)\b/i },
  { occasion: 'fuel_price', re: /\b(?:pump|petrol|gasoline|diesel|\/\s*gal|\/\s*L\b|per\s*litre|per\s*liter)\b/i },
  { occasion: 'fuel_economy', re: /\b(?:mpg|mi\/gal|L\/100\s*km|fuel\s*economy|gas\s*mileage)\b/i },
  { occasion: 'bar_beer', re: /\b(?:beer|ale|lager|stout|cider|draught|draft|pint\s+of)\b/i },
  { occasion: 'bar_spirits', re: /\b(?:whisky|whiskey|vodka|gin|rum|spirit|shot|neat)\b/i },
  { occasion: 'grocery_milk', re: /\b(?:milk|dairy|whole\s*milk|skim)\b/i },
  { occasion: 'grocery_beverage', re: /\b(?:soda|cola|juice|bottle|can|soft\s*drink)\b/i },
  { occasion: 'grocery_meat_produce', re: /\b(?:beef|chicken|pork|steak|produce|apple|banana|meat)\b/i },
  { occasion: 'grocery_bulk', re: /\b(?:bulk|loose|deli|per\s*lb|\/\s*lb)\b/i },
  { occasion: 'recipe_cup_spoon', re: /\b(?:recipe|cup|tbsp|tsp|tablespoon|teaspoon|bake|batter)\b/i },
  { occasion: 'recipe_oz', re: /\b(?:flour|sugar|butter|recipe)\b/i },
  { occasion: 'oven_temp', re: /\b(?:oven|bake\s*at|preheat|gas\s*mark)\b/i },
  { occasion: 'weather_temp', re: /\b(?:high|low|today|forecast|weather|feels\s*like|outside)\b/i },
  { occasion: 'body_temp', re: /\b(?:fever|body\s*temp|thermometer|oral\s*temp)\b/i },
  { occasion: 'height', re: /\b(?:tall|height|ft\s*\d|'\d|cm\s*tall)\b/i },
  { occasion: 'weight', re: /\b(?:weigh|weight|stone|lbs?\b|kg\b).{0,12}\b(?:person|body|i\s*am|he\s*is|she\s*is)?/i },
  { occasion: 'house_area', re: /\b(?:sq\.?\s*ft|square\s*feet|floor\s*area|apartment|flat\s*size)\b/i },
  { occasion: 'land_area', re: /\b(?:acre|hectare|plot|lot\s*size)\b/i },
  { occasion: 'lumber', re: /\b(?:2x4|lumber|timber|plywood|board\s*foot)\b/i },
  { occasion: 'tire_pressure', re: /\b(?:psi|tyre|tire\s*pressure|kPa)\b/i },
  { occasion: 'room_furniture', re: /\b(?:sofa|desk|mattress|wardrobe|shelf|room\s*size)\b/i },
  { occasion: 'screen_size', re: /\b(?:TV|television|monitor|display|screen)\b.*\b(?:in|inch)/i },
  { occasion: 'aviation_marine', re: /\b(?:knot|flight\s*level|altitude|cruise|yacht|nautical)\b/i },
  { occasion: 'parcel_luggage', re: /\b(?:luggage|baggage|parcel|shipping\s*weight|carry-?on)\b/i },
  { occasion: 'freight_tonnage', re: /\b(?:payload|freight|tonnage|short\s*ton|long\s*ton|\btons?\b)\b/i },
  { occasion: 'outdoor_sports', re: /\b(?:yard\s*line|marathon|golf|fairway|running\s*race)\b/i },
]

export function inferOccasion(text = '', industryMode = 'auto') {
  const mode = String(industryMode || 'auto')
  if (mode === 'weather') return 'weather_temp'
  if (mode === 'gas') return 'fuel_price'
  if (mode === 'beverage') return 'bar_beer'
  if (mode === 'baking') return 'recipe_cup_spoon'
  if (mode === 'grocery') return 'grocery_meat_produce'
  if (mode === 'apparel') return 'height'
  if (mode === 'auto_repair') return 'tire_pressure'

  const t = String(text || '')
  for (const hint of OCCASION_HINTS) {
    if (hint.re.test(t)) return hint.occasion
  }
  return null
}

export function getOccasionCell(region, occasion) {
  const r = String(region || 'US').toUpperCase()
  const key = r === 'GB' ? 'UK' : r
  const row = REGION_OCCASION_MATRIX[key] || REGION_OCCASION_MATRIX.US
  return row[occasion] || null
}

/** True when the region+occasion is already metric and bare imperial defaults must not apply. */
export function isMetricContext(region, occasion) {
  const cell = getOccasionCell(region, occasion)
  return !!(cell && cell.convert === false && cell.system === 'metric')
}

/**
 * Resolve default imperial interpretation for ambiguous detections.
 * Returns hints consumed by enrichHit / convertUnit.
 */
export function resolveOccasionDefaults(region, occasion, options = {}) {
  const cell = getOccasionCell(region, occasion)
  const presetRegion = String(region || 'US').toUpperCase() === 'CA' ? 'CA'
    : String(region || 'US').toUpperCase() === 'UK' || String(region || '').toUpperCase() === 'GB'
      ? 'UK'
      : 'US'

  const out = {
    region: presetRegion,
    occasion: occasion || null,
    cell,
    skipImperialDefaults: false,
    tempBare: presetRegion === 'US' ? 'F' : 'C',
    liquid: presetRegion === 'US' ? 'US' : 'UK',
    ton: presetRegion === 'US' ? 'short' : 'long',
    mpg: presetRegion === 'US' ? 'US' : 'UK',
    cup: presetRegion === 'US' ? 'US' : 'metric',
  }

  if (!cell) return out

  if (cell.convert === false) {
    out.skipImperialDefaults = true
    // Metric weather/oven/body: bare ° stays Celsius (pass-through)
    if (/temp/.test(occasion || '')) out.tempBare = 'C'
  }

  if (occasion === 'fuel_price' && cell.convert === false) {
    out.skipImperialDefaults = true
  }
  if (occasion === 'fuel_economy') {
    out.mpg = presetRegion === 'US' ? 'US' : 'UK'
  }
  if (occasion === 'bar_beer' || occasion === 'grocery_milk') {
    out.liquid = presetRegion === 'US' ? 'US' : 'UK'
  }
  if (occasion === 'recipe_cup_spoon') {
    out.cup = presetRegion === 'US' ? 'US' : 'metric'
  }
  if (occasion === 'freight_tonnage') {
    // CA W&M Act: ton = 2000 lb (short); UK ambiguous ton → long; US short
    if (presetRegion === 'UK') out.ton = 'long'
    else out.ton = 'short'
  }
  if (occasion === 'oven_temp' && presetRegion === 'CA') {
    out.tempBare = 'F'
  }
  if (occasion === 'wind_speed' && presetRegion === 'CA') {
    out.skipImperialDefaults = true
  }
  if (options.text && /\b(?:kg|km\/h|km\b|mL\b|ml\b|°\s*C|celsius|litre|liter|\/\s*L)\b/i.test(options.text)) {
    // Explicit metric tokens in text → never force imperial reinterpretation
    out.skipImperialDefaults = out.skipImperialDefaults || isMetricContext(presetRegion, occasion)
  }
  return out
}

export function matrixStats() {
  const regions = Object.keys(REGION_OCCASION_MATRIX)
  const occasions = OCCASIONS
  let cells = 0
  for (const r of regions) cells += Object.keys(REGION_OCCASION_MATRIX[r]).length
  return { regions: regions.length, occasions: occasions.length, cells }
}
