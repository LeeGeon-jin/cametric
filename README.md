# CAMetric

Privacy-first **PWA**: point your phone camera at imperial labels / price tags, OCR on-device (Tesseract.js), overlay metric conversions and optional local-currency **price per kg**.

Spec: see [`PROMPT_SPEC.md`](./PROMPT_SPEC.md) (from Google AI Mode Q1–Q7).

## Features

- Rear-camera preview + focal box + shutter snapshot workflow
- Offline-capable Workbox service worker (models / CSS / JS cache-first; FX network-first)
- Units: lb, oz, fl oz, gal, °F, mph/mi, plus recipe volumes; `$X/lb` / `£/lb` → target currency **/kg** (`price / 0.45359237 * rate`; FX OFF → source currency /kg)
- Industry-aware oz vs fl oz disambiguation
- i18n: 35 UI languages (`navigator.language` on first visit)
- Currency toggle: OFF / CNY / JPY / EUR / TWD (open.er-api.com, daily LocalStorage cache)
- History in IndexedDB
- Metric-only price units (kg / L — no traditional Chinese market units)

## Develop

Static files — no bundler required:

```bash
npm test
npx serve -l 5173 .
```

Open `https://localhost:5173` (camera needs a secure context).

## Stack

Vanilla HTML5 + local Tailwind CSS + Tesseract.js + Workbox

## License

Apache-2.0
