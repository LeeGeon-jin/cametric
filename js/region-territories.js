/**
 * Territory unit rules (GPS polygons + IP ISO → US|UK|OTHER).
 * Currency: ALL territories → no auto FX (same as OTHER). Auto only US50+DC / CA / UK mainland.
 * UM (Wake, Midway, …) → OTHER units.
 */

/** ISO → unit region. Mainland US/CA/GB handled in mapCountryToRegion. */
export const TERRITORY_UNIT_ISO = {
  // US customary / mph home rules
  GU: 'US',
  VI: 'US',
  MP: 'US',
  AS: 'US',
  // UK imperial / mph home rules
  FK: 'UK',
  SH: 'UK',
  JE: 'UK',
  GG: 'UK',
  IM: 'UK',
  KY: 'UK',
  AI: 'UK',
  MS: 'UK',
  TC: 'UK',
  // Metric / non-home → OTHER
  PR: 'OTHER',
  VG: 'OTHER',
  IO: 'OTHER',
  GI: 'OTHER',
  BM: 'OTHER',
  PN: 'OTHER',
  // US minor outlying (Wake, Midway, …) → OTHER units (supplement)
  UM: 'OTHER',
  // UK SBAs in Cyprus (Akrotiri & Dhekelia)
  XQ: 'OTHER',
  XA: 'OTHER',
}

/** Every territory ISO — blocks auto currency (user must pick source/target). */
export const ALL_TERRITORY_ISO = new Set(Object.keys(TERRITORY_UNIT_ISO))

export function territoryBlocksCurrencyAuto(country) {
  const c = String(country || '')
    .toUpperCase()
    .trim()
  return ALL_TERRITORY_ISO.has(c)
}

export function mapTerritoryIsoToUnitRegion(country) {
  const c = String(country || '')
    .toUpperCase()
    .trim()
  return TERRITORY_UNIT_ISO[c] || null
}

/**
 * Approximate closed rings [lng, lat]° — enough for city-center GPS fixtures.
 */
export const TERRITORY_POLYS = {
  GU: [
    [
      [144.6, 13.22],
      [144.98, 13.22],
      [144.98, 13.68],
      [144.6, 13.68],
      [144.6, 13.22],
    ],
  ],
  VI: [
    // St. Croix
    [
      [-64.92, 17.66],
      [-64.55, 17.66],
      [-64.55, 17.82],
      [-64.92, 17.82],
      [-64.92, 17.66],
    ],
    // St. Thomas
    [
      [-65.05, 18.28],
      [-64.8, 18.28],
      [-64.8, 18.42],
      [-65.05, 18.42],
      [-65.05, 18.28],
    ],
    // St. John (west of BVI; keep east edge < Road Town)
    [
      [-64.82, 18.3],
      [-64.65, 18.3],
      [-64.65, 18.38],
      [-64.82, 18.38],
      [-64.82, 18.3],
    ],
  ],
  MP: [
    [
      [145.55, 14.05],
      [145.85, 14.05],
      [145.85, 15.3],
      [145.55, 15.3],
      [145.55, 14.05],
    ],
  ],
  AS: [
    // Tutuila (Pago Pago)
    [
      [-170.9, -14.4],
      [-170.5, -14.4],
      [-170.5, -14.15],
      [-170.9, -14.15],
      [-170.9, -14.4],
    ],
    // Ta'ū (R22 must-pass)
    [
      [-169.55, -14.28],
      [-169.42, -14.28],
      [-169.42, -14.21],
      [-169.55, -14.21],
      [-169.55, -14.28],
    ],
    // Ofu-Olosega
    [
      [-169.69, -14.2],
      [-169.62, -14.2],
      [-169.62, -14.15],
      [-169.69, -14.15],
      [-169.69, -14.2],
    ],
  ],
  FK: [
    [
      [-61.5, -52.5],
      [-57.5, -52.5],
      [-57.5, -51.1],
      [-61.5, -51.1],
      [-61.5, -52.5],
    ],
  ],
  SH: [
    [
      [-5.8, -16.05],
      [-5.6, -16.05],
      [-5.6, -15.88],
      [-5.8, -15.88],
      [-5.8, -16.05],
    ],
    [
      [-14.45, -8.05],
      [-14.25, -8.05],
      [-14.25, -7.85],
      [-14.45, -7.85],
      [-14.45, -8.05],
    ],
    [
      [-12.4, -37.2],
      [-12.2, -37.2],
      [-12.2, -37.05],
      [-12.4, -37.05],
      [-12.4, -37.2],
    ],
  ],
  JE: [
    [
      [-2.26, 49.15],
      [-1.98, 49.15],
      [-1.98, 49.27],
      [-2.26, 49.27],
      [-2.26, 49.15],
    ],
  ],
  GG: [
    [
      [-2.7, 49.4],
      [-2.45, 49.4],
      [-2.45, 49.52],
      [-2.7, 49.52],
      [-2.7, 49.4],
    ],
    [
      [-2.25, 49.68],
      [-2.15, 49.68],
      [-2.15, 49.74],
      [-2.25, 49.74],
      [-2.25, 49.68],
    ],
    [
      [-2.39, 49.41],
      [-2.33, 49.41],
      [-2.33, 49.46],
      [-2.39, 49.46],
      [-2.39, 49.41],
    ],
  ],
  IM: [
    [
      [-4.85, 54.0],
      [-4.3, 54.0],
      [-4.3, 54.45],
      [-4.85, 54.45],
      [-4.85, 54.0],
    ],
  ],
  KY: [
    [
      [-81.45, 19.25],
      [-79.7, 19.25],
      [-79.7, 19.75],
      [-81.45, 19.75],
      [-81.45, 19.25],
    ],
  ],
  AI: [
    [
      [-63.18, 18.15],
      [-62.95, 18.15],
      [-62.95, 18.3],
      [-63.18, 18.3],
      [-63.18, 18.15],
    ],
  ],
  MS: [
    [
      [-62.25, 16.65],
      [-62.1, 16.65],
      [-62.1, 16.82],
      [-62.25, 16.82],
      [-62.25, 16.65],
    ],
  ],
  TC: [
    [
      [-72.5, 21.15],
      [-71.05, 21.15],
      [-71.05, 21.98],
      [-72.5, 21.98],
      [-72.5, 21.15],
    ],
  ],
  PR: [
    [
      [-67.3, 17.85],
      [-65.2, 17.85],
      [-65.2, 18.55],
      [-67.3, 18.55],
      [-67.3, 17.85],
    ],
  ],
  VG: [
    // Tortola / Virgin Gorda — east of St. John
    [
      [-64.72, 18.38],
      [-64.25, 18.38],
      [-64.25, 18.55],
      [-64.72, 18.55],
      [-64.72, 18.38],
    ],
  ],
  IO: [
    [
      [71.2, -7.5],
      [72.55, -7.5],
      [72.55, -5.2],
      [71.2, -5.2],
      [71.2, -7.5],
    ],
  ],
  GI: [
    [
      [-5.37, 36.1],
      [-5.33, 36.1],
      [-5.33, 36.16],
      [-5.37, 36.16],
      [-5.37, 36.1],
    ],
  ],
  BM: [
    [
      [-64.9, 32.24],
      [-64.64, 32.24],
      [-64.64, 32.4],
      [-64.9, 32.4],
      [-64.9, 32.24],
    ],
  ],
  PN: [
    [
      [-130.15, -25.1],
      [-130.05, -25.1],
      [-130.05, -25.02],
      [-130.15, -25.02],
      [-130.15, -25.1],
    ],
  ],
  // Wake Island (UM) → OTHER
  UM: [
    [
      [166.58, 19.25],
      [166.68, 19.25],
      [166.68, 19.33],
      [166.58, 19.33],
      [166.58, 19.25],
    ],
    // Midway Atoll
    [
      [-177.45, 28.15],
      [-177.3, 28.15],
      [-177.3, 28.3],
      [-177.45, 28.3],
      [-177.45, 28.15],
    ],
  ],
  // Akrotiri & Dhekelia → OTHER
  XQ: [
    [
      [32.85, 34.55],
      [33.05, 34.55],
      [33.05, 34.68],
      [32.85, 34.68],
      [32.85, 34.55],
    ],
    [
      [33.65, 34.95],
      [33.9, 34.95],
      [33.9, 35.05],
      [33.65, 35.05],
      [33.65, 34.95],
    ],
  ],
}

function pointInRing(lng, lat, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const yi = ring[i][1]
    const xj = ring[j][0]
    const yj = ring[j][1]
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function pointInPolys(lat, lng, polys) {
  for (const ring of polys) {
    if (pointInRing(lng, lat, ring)) return true
  }
  return false
}

/**
 * @returns {{ iso: string, region: 'US'|'UK'|'OTHER' } | null}
 */
/** Prefer OTHER neighbors before overlapping US/UK envelopes (VG before VI). */
const MATCH_ORDER = [
  'PR',
  'VG',
  'VI',
  'GU',
  'MP',
  'AS',
  'FK',
  'SH',
  'JE',
  'GG',
  'IM',
  'KY',
  'AI',
  'MS',
  'TC',
  'IO',
  'GI',
  'BM',
  'PN',
  'UM',
  'XQ',
]

export function matchTerritory(lat, lng) {
  const la = Number(lat)
  const lo = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null
  for (const iso of MATCH_ORDER) {
    const polys = TERRITORY_POLYS[iso]
    if (!polys) continue
    if (pointInPolys(la, lo, polys)) {
      const region = TERRITORY_UNIT_ISO[iso] || 'OTHER'
      return { iso, region }
    }
  }
  return null
}

/** Named GPS fixtures — ≥1 point per listed territory + Wake. */
export const TERRITORY_GPS_FIXTURES = [
  { id: 'terr-gu', iso: 'GU', lat: 13.4443, lng: 144.7937, expect: 'US' },
  { id: 'terr-vi', iso: 'VI', lat: 18.3381, lng: -64.93, expect: 'US' },
  { id: 'terr-mp', iso: 'MP', lat: 15.1784, lng: 145.748, expect: 'US' },
  { id: 'terr-as', iso: 'AS', lat: -14.2756, lng: -170.702, expect: 'US' },
  { id: 'terr-as-tau', iso: 'AS', lat: -14.233, lng: -169.514, expect: 'US' },
  { id: 'terr-fk', iso: 'FK', lat: -51.6971, lng: -57.8568, expect: 'UK' },
  { id: 'terr-sh', iso: 'SH', lat: -15.9266, lng: -5.7199, expect: 'UK' },
  { id: 'terr-je', iso: 'JE', lat: 49.188, lng: -2.107, expect: 'UK' },
  { id: 'terr-gg', iso: 'GG', lat: 49.455, lng: -2.537, expect: 'UK' },
  { id: 'terr-gg-alderney', iso: 'GG', lat: 49.71, lng: -2.2, expect: 'UK' },
  { id: 'terr-gg-sark', iso: 'GG', lat: 49.43, lng: -2.36, expect: 'UK' },
  { id: 'terr-im', iso: 'IM', lat: 54.152, lng: -4.486, expect: 'UK' },
  { id: 'terr-ky', iso: 'KY', lat: 19.2869, lng: -81.3674, expect: 'UK' },
  { id: 'terr-ai', iso: 'AI', lat: 18.2148, lng: -63.0574, expect: 'UK' },
  { id: 'terr-ms', iso: 'MS', lat: 16.7425, lng: -62.1874, expect: 'UK' },
  { id: 'terr-tc', iso: 'TC', lat: 21.7736, lng: -72.2719, expect: 'UK' },
  { id: 'terr-pr', iso: 'PR', lat: 18.4655, lng: -66.1057, expect: 'OTHER' },
  { id: 'terr-vg', iso: 'VG', lat: 18.4286, lng: -64.6185, expect: 'OTHER' },
  { id: 'terr-io', iso: 'IO', lat: -7.3195, lng: 72.4229, expect: 'OTHER' },
  { id: 'terr-gi', iso: 'GI', lat: 36.1408, lng: -5.3536, expect: 'OTHER' },
  { id: 'terr-bm', iso: 'BM', lat: 32.2942, lng: -64.7839, expect: 'OTHER' },
  { id: 'terr-pn', iso: 'PN', lat: -25.066, lng: -130.1, expect: 'OTHER' },
  { id: 'terr-akrotiri', iso: 'XQ', lat: 34.59, lng: 32.988, expect: 'OTHER' },
  { id: 'terr-dhekelia', iso: 'XQ', lat: 34.982, lng: 33.745, expect: 'OTHER' },
  { id: 'terr-wake-um', iso: 'UM', lat: 19.2823, lng: 166.647, expect: 'OTHER' },
]

/** IP ISO fixtures — ≥1 code per place + UM. */
export const TERRITORY_IP_FIXTURES = [
  { id: 'ip-gu', country: 'GU', expect: 'US' },
  { id: 'ip-vi', country: 'VI', expect: 'US' },
  { id: 'ip-mp', country: 'MP', expect: 'US' },
  { id: 'ip-as', country: 'AS', expect: 'US' },
  { id: 'ip-fk', country: 'FK', expect: 'UK' },
  { id: 'ip-sh', country: 'SH', expect: 'UK' },
  { id: 'ip-je', country: 'JE', expect: 'UK' },
  { id: 'ip-gg', country: 'GG', expect: 'UK' },
  { id: 'ip-im', country: 'IM', expect: 'UK' },
  { id: 'ip-ky', country: 'KY', expect: 'UK' },
  { id: 'ip-ai', country: 'AI', expect: 'UK' },
  { id: 'ip-ms', country: 'MS', expect: 'UK' },
  { id: 'ip-tc', country: 'TC', expect: 'UK' },
  { id: 'ip-pr', country: 'PR', expect: 'OTHER' },
  { id: 'ip-vg', country: 'VG', expect: 'OTHER' },
  { id: 'ip-io', country: 'IO', expect: 'OTHER' },
  { id: 'ip-gi', country: 'GI', expect: 'OTHER' },
  { id: 'ip-bm', country: 'BM', expect: 'OTHER' },
  { id: 'ip-pn', country: 'PN', expect: 'OTHER' },
  { id: 'ip-akrotiri-xq', country: 'XQ', expect: 'OTHER' },
  { id: 'ip-cyprus-cy', country: 'CY', expect: 'OTHER' },
  { id: 'ip-um', country: 'UM', expect: 'OTHER' },
]
