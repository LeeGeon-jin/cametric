/**
 * R25: offline point-in-polygon for US / CA / UK (+ IE/MX as OTHER).
 * NE 10m admin-0 packed milli-degree rings + IBC 49°N knife
 * (Point Roberts → Lake of the Woods; NW Angle restored; outside corridor = NE).
 * No city patches. Overseas territories: region-territories.js.
 */
import { PACKED_REGION_POLYS } from './region-polygons-data.js'
import { matchTerritory } from './region-territories.js'

function decodeRing(deltas) {
  const ring = []
  let x = 0
  let y = 0
  for (let i = 0; i < deltas.length; i += 2) {
    x += deltas[i]
    y += deltas[i + 1]
    ring.push([x / 1000, y / 1000])
  }
  return ring
}

function decodePolys(packed) {
  return (packed || []).map(decodeRing)
}

const POLYS = {
  US: decodePolys(PACKED_REGION_POLYS.US),
  CA: decodePolys(PACKED_REGION_POLYS.CA),
  UK: decodePolys(PACKED_REGION_POLYS.UK),
  IE: decodePolys(PACKED_REGION_POLYS.IE),
  MX: decodePolys(PACKED_REGION_POLYS.MX),
}

/** Ray-cast point-in-ring (lng/lat degrees). */
export function pointInRing(lng, lat, ring) {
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

export function pointInPolys(lat, lng, polys) {
  for (const ring of polys) {
    if (pointInRing(lng, lat, ring)) return true
  }
  return false
}

/** Approx degree distance to nearest ring edge/vertex (for exclusive coastal snap). */
function distToPolys(lat, lng, polys) {
  if (pointInPolys(lat, lng, polys)) return 0
  let best = Infinity
  for (const ring of polys) {
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i]
      const [x2, y2] = ring[(i + 1) % ring.length]
      // point-segment distance in deg (adequate near borders)
      const dx = x2 - x1
      const dy = y2 - y1
      const len2 = dx * dx + dy * dy
      let t = len2 > 0 ? ((lng - x1) * dx + (lat - y1) * dy) / len2 : 0
      if (t < 0) t = 0
      else if (t > 1) t = 1
      const px = x1 + t * dx
      const py = y1 + t * dy
      const d = Math.hypot(lng - px, lat - py)
      if (d < best) best = d
    }
  }
  return best
}

/** ~0.015° ≈ 1.7km — harbor / riverfront centers that sit just offshore in NE water (e.g. Québec). */
const COASTAL_SNAP_DEG = 0.015
const COASTAL_MARGIN_DEG = 0.0003

/** IBC 49°N mainland corridor (Point Roberts → Lake of the Woods). Pack already knifed; snap follows parallel. */
const IBC_LON_W = -123.25
const IBC_LON_E = -95.153

function inIbcCorridor(la, lo) {
  return lo >= IBC_LON_W && lo <= IBC_LON_E && la >= 48.7 && la <= 49.3
}

/**
 * Classify lat/lng → US | CA | UK | OTHER using NE 10m polygons + IBC 49°N pack knife.
 * No per-city Blaine patches.
 */
export function regionFromPolygons(lat, lng) {
  const la = Number(lat)
  const lo = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return 'OTHER'

  const terr = matchTerritory(la, lo)
  if (terr) return terr.region

  const us = pointInPolys(la, lo, POLYS.US)
  const ca = pointInPolys(la, lo, POLYS.CA)
  const uk = pointInPolys(la, lo, POLYS.UK)
  const ie = pointInPolys(la, lo, POLYS.IE)
  const mx = pointInPolys(la, lo, POLYS.MX)

  if (ie && !uk) return 'OTHER'
  if (uk && !ie) return 'UK'
  if (ie && uk) return 'OTHER'
  if (mx && !us) return 'OTHER'
  if (us && mx) return 'OTHER'
  if (us && !ca && !mx) return 'US'
  if (ca && !us) return 'CA'
  if (us && ca) {
    // IBC corridor: legal parallel beats simplify overlap
    if (inIbcCorridor(la, lo)) return la < 49 ? 'US' : 'CA'
    const du = distToPolys(la, lo, POLYS.US)
    const dc = distToPolys(la, lo, POLYS.CA)
    return du <= dc ? 'US' : 'CA'
  }
  if (mx) return 'OTHER'

  // Exclusive coastal snap (harbor centers); require unique nearest country
  const dists = {
    US: distToPolys(la, lo, POLYS.US),
    CA: distToPolys(la, lo, POLYS.CA),
    UK: distToPolys(la, lo, POLYS.UK),
    IE: distToPolys(la, lo, POLYS.IE),
    MX: distToPolys(la, lo, POLYS.MX),
  }
  // IBC corridor water: legal parallel (NE coasts hug the wrong bank)
  if (
    inIbcCorridor(la, lo) &&
    la < 49 &&
    Math.min(dists.US, dists.CA) <= COASTAL_SNAP_DEG
  ) {
    return 'US'
  }
  if (
    inIbcCorridor(la, lo) &&
    la >= 49 &&
    Math.min(dists.US, dists.CA) <= COASTAL_SNAP_DEG
  ) {
    return 'CA'
  }
  const ordered = Object.entries(dists).sort((a, b) => a[1] - b[1])
  const [bestK, bestD] = ordered[0]
  const secondD = ordered[1][1]
  if (bestD <= COASTAL_SNAP_DEG && secondD - bestD >= COASTAL_MARGIN_DEG) {
    if (bestK === 'IE' || bestK === 'MX') return 'OTHER'
    return bestK
  }
  return 'OTHER'
}

/**
 * Full GPS classify: unit region + ISO when a territory matched (for currency gating).
 */
export function classifyLatLng(lat, lng) {
  const la = Number(lat)
  const lo = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(lo)) {
    return { region: 'OTHER', country: null, territory: false }
  }
  const terr = matchTerritory(la, lo)
  if (terr) {
    return { region: terr.region, country: terr.iso, territory: true }
  }
  const region = regionFromPolygons(la, lo)
  return {
    region,
    country: region === 'OTHER' ? null : region,
    territory: false,
  }
}

export { POLYS as REGION_POLYGONS }
