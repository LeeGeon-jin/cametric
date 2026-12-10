# CAMetric

Privacy-first **PWA**: point your phone camera at imperial labels / price tags, OCR on-device (Tesseract.js), overlay metric conversions and optional local-currency **price per 斤**.

Spec: see [`PROMPT_SPEC.md`](./PROMPT_SPEC.md) (from Google AI Mode Q1–Q7).

## Features

- Rear-camera preview + focal box + shutter snapshot workflow
- Offline-capable Workbox service worker (models / CSS / JS cache-first; FX network-first)
- Units: lb, oz, fl oz, gal, °F, mph/mi, plus recipe volumes; `$X/lb` → target currency / 斤
- Industry-aware oz vs fl oz disambiguation
- i18n: zh / en / ja / es (`navigator.language` on first visit)
- Currency toggle: OFF / CNY / JPY / EUR / TWD (open.er-api.com, daily LocalStorage cache)
- History in IndexedDB

## Develop

Static files — no bundler required:

```bash
npm test
npx serve -l 5173 .
```

Open `https://localhost:5173` (camera needs a secure context).

## Stack

Vanilla HTML5 + Tailwind CDN + Tesseract.js + Workbox

## License

Apache-2.0
