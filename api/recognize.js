/**
 * Vercel Serverless Function — OpenRouter vision proxy for CAMetric v2.
 *
 * Env (Vercel project settings, never committed):
 *   OPENROUTER_API_KEY   required
 *   OPENROUTER_MODEL     optional, default "meta/muse-ember-1.1:free"
 *   RATE_LIMIT_MAX / RATE_LIMIT_WINDOW_MS  optional per-IP limit (default 20 / 10 min)
 *
 * The model only extracts text/values/boxes. All arithmetic and currency
 * conversion happens in deterministic client JS (js/engine.js).
 */

import {
  RECOGNIZE_UNITS,
  RECOGNIZE_COUNTRIES,
  normalizeCountry,
  sanitizeItems,
} from '../js/recognize-items.js'

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'
export const DEFAULT_MODEL = 'meta/muse-ember-1.1:free'
export const MAX_IMAGE_BYTES = 3_500_000

/** Capacitor Android WebView origin (`androidScheme: https`). The web app is same-origin. */
export const CORS_ORIGINS = ['https://localhost']

const DATA_URL_RE = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/

export const RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['raw_text', 'value', 'unit', 'unit_implied', 'currency', 'box_2d'],
        properties: {
          raw_text: { type: 'string' },
          value: { type: 'number' },
          unit: { type: 'string', enum: RECOGNIZE_UNITS },
          unit_implied: { type: 'boolean' },
          currency: { type: ['string', 'null'], enum: ['USD', 'CAD', 'GBP', null] },
          box_2d: {
            type: 'array',
            items: { type: 'number' },
            minItems: 4,
            maxItems: 4,
          },
        },
      },
    },
  },
}

export function buildPrompt(country) {
  const region = normalizeCountry(country)
  const common = [
    'You read photographed signs, labels, menus, price tags, gas pumps and packaging.',
    'Extract every imperial-unit measurement and every price that appears in the image.',
    'Return ONLY JSON matching the schema. For each item:',
    '- raw_text: the text exactly as printed.',
    '- value: the number as a plain number. Do NO arithmetic and NO unit or currency conversion. US gas prices written like "4.26 9/10" are 4.269. Cents/pence are written as major units: "99¢" is 0.99 and "91p" is 0.91.',
    `- unit: one of ${RECOGNIZE_UNITS.join(', ')}. Use price_per_* when a price is quoted per a unit, "price" for a bare price, "speed_limit" for a posted road speed limit, "mph" for other speeds, and "other" when nothing fits.`,
    '- unit_implied: true when the unit is not printed in the image and you inferred it, false when the unit symbol/word is visible.',
    '- currency: "USD", "CAD" or "GBP" for prices, otherwise null.',
    '- box_2d: [ymin, xmin, ymax, xmax] of the value and its unit, normalized to integers 0..1000 over the image height/width.',
    'Skip pure metric values (km/h, kg, g, L, ml, °C, m, cm, mm) and anything that is not a measurement or price.',
    'If nothing qualifies return {"items":[]}.',
  ]
  const regionRules =
    region === 'OTHER'
      ? [
          'Country context: OTHER (outside US/CA/UK).',
          'Extract ONLY values that have an explicit, visible imperial unit symbol or word (oz, lb, ft, in, mph, °F, gal, fl oz, ...), plus ordinary prices that clearly show a visible currency symbol or currency code (e.g. $4.50, AUD $12.90, A$12.90, €9.99, ¥500). Use unit "price" for those prices. Set currency to null unless the currency is USD, CAD or GBP. NEVER infer a unit for a bare number; unit_implied must be false for every item.',
        ]
      : [
          `Country context: ${region}.`,
          'You may infer the standard implied imperial unit for the country when it is not printed: ' +
            (region === 'US'
              ? 'US speed-limit signs are mph, US gasoline prices are per gallon (price_per_gal), US produce/deli prices are per lb. Set unit_implied true when inferred.'
              : region === 'UK'
                ? 'UK road signs for distance are miles (mi) and speed limits are mph, UK pump prices are pence per litre (metric: skip). Set unit_implied true when inferred.'
                : 'Canada road signs are metric (skip them); Canadian cooking/grocery labels may use lb/oz/°F and fuel is per litre (skip). Set unit_implied true when inferred.'),
        ];
  return [...common, ...regionRules].join('\n')
}

export function buildOpenRouterBody({ model, image, country }) {
  return {
    model,
    temperature: 0,
    reasoning: { effort: 'minimal' },
    messages: [
      { role: 'system', content: buildPrompt(country) },
      {
        role: 'user',
        content: [
          { type: 'text', text: `Country: ${normalizeCountry(country)}. Extract the items.` },
          { type: 'image_url', image_url: { url: image } },
        ],
      },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'cametric_items', strict: true, schema: RESPONSE_SCHEMA },
    },
  }
}

/** Per-IP fixed-window limiter (best effort per warm serverless instance). */
export function createRateLimiter({ max = 20, windowMs = 10 * 60 * 1000, now = () => Date.now() } = {}) {
  const hits = new Map()
  return {
    check(key) {
      const t = now()
      if (hits.size > 5000) {
        for (const [k, v] of hits) if (v.reset <= t) hits.delete(k)
      }
      let entry = hits.get(key)
      if (!entry || entry.reset <= t) {
        entry = { count: 0, reset: t + windowMs }
        hits.set(key, entry)
      }
      entry.count += 1
      if (entry.count > max) {
        return { ok: false, retryAfterSec: Math.max(1, Math.ceil((entry.reset - t) / 1000)) }
      }
      return { ok: true, remaining: max - entry.count }
    },
  }
}

function envInt(name, fallback) {
  const n = Number.parseInt(process.env[name] || '', 10)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

let defaultLimiter = null
function limiter() {
  if (!defaultLimiter) {
    defaultLimiter = createRateLimiter({
      max: envInt('RATE_LIMIT_MAX', 20),
      windowMs: envInt('RATE_LIMIT_WINDOW_MS', 10 * 60 * 1000),
    })
  }
  return defaultLimiter
}

export function resetRateLimiterForTest() {
  defaultLimiter = null
}

export function clientIp(req) {
  const xff = req.headers?.['x-forwarded-for']
  const first = Array.isArray(xff) ? xff[0] : xff
  if (first) return String(first).split(',')[0].trim()
  const real = req.headers?.['x-real-ip']
  if (real) return String(Array.isArray(real) ? real[0] : real).trim()
  return req.socket?.remoteAddress || 'unknown'
}

function sendJson(res, status, body, headers = {}) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v)
  res.end(JSON.stringify(body))
}

function sendError(res, status, code, message, headers) {
  sendJson(res, status, { error: { code, message } }, headers)
}

/** @returns {boolean} whether the request comes from an allowed cross-origin client */
function applyCors(req, res) {
  res.setHeader('Vary', 'Origin')
  const origin = req.headers?.origin
  if (!CORS_ORIGINS.includes(origin)) return false
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Expose-Headers', 'Retry-After')
  return true
}

function sendPreflight(res) {
  res.statusCode = 204
  res.setHeader('Access-Control-Allow-Methods', 'POST')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Max-Age', '86400')
  res.end()
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return JSON.parse(req.body)
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8'))
    return req.body
  }
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_IMAGE_BYTES * 1.4) throw Object.assign(new Error('too large'), { code: 'too_large' })
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
}

export default async function handler(req, res, deps = {}) {
  const fetchImpl = deps.fetch || globalThis.fetch
  const rate = deps.limiter || limiter()

  const corsAllowed = applyCors(req, res)
  if (req.method === 'OPTIONS' && corsAllowed) return sendPreflight(res)

  if (req.method !== 'POST') {
    return sendError(res, 405, 'method_not_allowed', 'Use POST.', { Allow: 'POST' })
  }

  const verdict = rate.check(clientIp(req))
  if (!verdict.ok) {
    return sendError(res, 429, 'rate_limited', 'Rate limit reached. Please try again later.', {
      'Retry-After': String(verdict.retryAfterSec),
    })
  }

  const apiKey = deps.apiKey ?? process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    return sendError(res, 500, 'server_misconfigured', 'Recognition is not configured.')
  }

  let body
  try {
    body = await readBody(req)
  } catch (err) {
    const tooLarge = err?.code === 'too_large'
    return sendError(
      res,
      tooLarge ? 413 : 400,
      tooLarge ? 'too_large' : 'bad_request',
      tooLarge ? 'Image too large.' : 'Invalid JSON body.',
    )
  }

  const image = body?.image
  const m = typeof image === 'string' ? DATA_URL_RE.exec(image) : null
  if (!m) {
    return sendError(res, 400, 'bad_request', 'image must be a JPEG base64 data URL.')
  }
  if (Math.floor((m[1].length * 3) / 4) > MAX_IMAGE_BYTES) {
    return sendError(res, 413, 'too_large', 'Image too large.')
  }
  const country = String(body?.country || '').toUpperCase()
  if (!RECOGNIZE_COUNTRIES.includes(country)) {
    return sendError(res, 400, 'bad_request', 'country must be US, CA, UK or OTHER.')
  }

  const model = deps.model || process.env.OPENROUTER_MODEL || DEFAULT_MODEL
  let upstream
  try {
    upstream = await fetchImpl(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': 'CAMetric',
      },
      body: JSON.stringify(buildOpenRouterBody({ model, image, country })),
    })
  } catch {
    return sendError(res, 502, 'upstream_error', 'Recognition service unreachable.')
  }

  if (upstream.status === 429) {
    return sendError(res, 429, 'rate_limited', 'Rate limit reached. Please try again later.', {
      'Retry-After': '30',
    })
  }
  if (!upstream.ok) {
    return sendError(res, 502, 'upstream_error', `Recognition service error (${upstream.status}).`)
  }

  let items
  try {
    const data = await upstream.json()
    let content = data?.choices?.[0]?.message?.content
    if (Array.isArray(content)) content = content.map((p) => p?.text || '').join('')
    items = sanitizeItems(JSON.parse(String(content || '{}')).items)
  } catch {
    return sendError(res, 502, 'upstream_error', 'Unreadable recognition response.')
  }

  return sendJson(res, 200, { items })
}
