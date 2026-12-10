/**
 * R21: offline point-in-polygon for US / CA / UK (+ IE/MX as OTHER).
 * Packed milli-degree delta rings from Natural Earth 10m (simplified).
 * US rings include CONUS + AK + HI. Overseas territories: see region-territories.js.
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

function snapDistance(lat, lng, polys, d = 0.05) {
  if (pointInPolys(lat, lng, polys)) return 0
  const offs = [
    [d, 0],
    [-d, 0],
    [0, d],
    [0, -d],
    [d, d],
    [d, -d],
    [-d, d],
    [-d, -d],
  ]
  let best = Infinity
  for (const [dy, dx] of offs) {
    if (pointInPolys(lat + dy, lng + dx, polys)) {
      const dist = Math.hypot(dy, dx)
      if (dist < best) best = dist
    }
  }
  return best
}

/** Vancouver Island + Gulf Islands (CA south of 49°). */
function inVancouverIslandArea(la, lo) {
  if (lo < -128.7 || lo > -123.15) return false
  if (la < 48.25 || la > 51.0) return false
  // Keep US mainland / Point Roberts / Blaine east of ~-123.05
  if (la < 49.05 && lo > -123.05) return false
  return true
}

/**
 * Classify lat/lng → US | CA | UK | OTHER using real offline polygons.
 * Territories checked first (GU→US units, PR/UM→OTHER, …).
 * No city bounding boxes.
 */
export function regionFromPolygons(lat, lng) {
  const la = Number(lat)
  const lo = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return 'OTHER'

  const terr = matchTerritory(la, lo)
  if (terr) return terr.region

  // Western 49th parallel (Pacific → Lake of the Woods), excl. Vancouver Island
  if (lo >= -124.8 && lo <= -95.0 && la >= 47.8 && la <= 50.2) {
    if (!inVancouverIslandArea(la, lo)) {
      return la < 49.0 ? 'US' : 'CA'
    }
  }

  // Detroit River / Windsor–Detroit micro-corridor (simplified coasts often leave a gap)
  if (la >= 42.25 && la <= 42.42 && lo >= -83.15 && lo <= -82.9) {
    return lo >= -83.04 ? 'CA' : 'US'
  }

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
    if (la >= 42.9 && la <= 43.3 && lo >= -79.2 && lo <= -78.9) return lo >= -79.06 ? 'US' : 'CA'
    return la < 49.0 ? 'US' : 'CA'
  }
  if (mx) return 'OTHER'

  // Coastal snap when city center sits in water on simplified coasts (Miami, Quebec…)
  const dists = {
    UK: snapDistance(la, lo, POLYS.UK),
    IE: snapDistance(la, lo, POLYS.IE),
    US: snapDistance(la, lo, POLYS.US),
    CA: snapDistance(la, lo, POLYS.CA),
    MX: snapDistance(la, lo, POLYS.MX),
  }
  let best = null
  let bestD = Infinity
  for (const [k, d] of Object.entries(dists)) {
    if (d < bestD) {
      bestD = d
      best = k
    }
  }
  if (best && bestD < Infinity) {
    if (best === 'UK') return 'UK'
    if (best === 'IE' || best === 'MX') return 'OTHER'
    return best
  }
  return 'OTHER'
}

/**
 * Full GPS classify: unit region + ISO when a territory matched (for currency gating).
 * Mainland → country US|CA|UK|null; territory → GU|KY|UM|…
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
