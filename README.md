# CAMetric

Privacy-first **PWA**: point your phone camera at imperial labels / price tags, OCR on-device (Tesseract.js), overlay metric conversions and optional local-currency **price per kg**.

Spec: see [`PROMPT_SPEC.md`](./PROMPT_SPEC.md) (from Google AI Mode Q1–Q7).

## Features

- Rear-camera preview + focal box + shutter snapshot workflow
- Offline-capable Workbox service worker (models / CSS / JS cache-first; FX network-first)
- **Region presets:** US (US liquid + USD), UK (imperial liquid + GBP), CA (US liquid + CAD)
- Units: lb, oz, fl oz, gal/pt/qt, °F, mph/mpg, mi, sq ft, acre, psi, stone, short/long ton, hp, knots, bare inches (`12"`), fractions/ranges; `$/lb` `£/lb` → **/kg**; `$/gal` `$/pt` `$/qt` `$/fl oz` → **/L**; pack price+size → unit price; € ¥ CA$ A$
- Industry-aware oz vs fl oz disambiguation (UK gal vs US gal follows region preset)
- i18n: 35 UI languages (`navigator.language` on first visit)
- Currency toggle: OFF / CNY / JPY / EUR / TWD
- Near-real-time FX (~60s stale window): refresh on snap when stale + background timer; status shows local FX time
- History in IndexedDB
- Metric-only price units (kg / L — no traditional Chinese market units)

## FX sources (free, no API keys in repo)

Fallback chain (tried in order):

1. [open.er-api.com](https://open.er-api.com/v6/latest/USD) — free, no key
2. [Frankfurter](https://www.frankfurter.app/) (`api.frankfurter.app`) — ECB-based, free, no key

Rates cache in LocalStorage; `FX_STALE_MS` ≈ 60s for near-live refresh. Paid/higher-quota options if you later need them (not wired; document only): Open Exchange Rates, exchangerate-api.com paid tiers, currencyapi.com, Fixer.io.

## Develop

Static files — Tailwind rebuild + SW REV bump via build script:

```bash
npm test
npm run build          # rebuild css/tailwind.css + bump sw.js REV
npx serve -l 5173 .
```

Open `https://localhost:5173` (camera needs a secure context).

## Stack

Vanilla HTML5 + local Tailwind CSS 3.4 + Tesseract.js + Workbox

## License

Apache-2.0
