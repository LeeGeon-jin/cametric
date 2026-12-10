# CAMetric

Privacy-first **PWA**: point your phone camera at imperial labels / price tags, OCR on-device (Tesseract.js), overlay metric conversions and optional local-currency **price per kg**.

Spec: see [`PROMPT_SPEC.md`](./PROMPT_SPEC.md) (from Google AI Mode Q1–Q7).

## Features

- Rear-camera preview + focal box + shutter snapshot workflow
- Offline-capable Workbox service worker (models / CSS / JS cache-first; FX network-first)
- **Region presets:** Auto (manual > £/C$/CA$ text > timezone/lang) · US · UK · CA
- **Scene presets:** baking / grocery / beverage / apparel / auto repair / **weather** / **gas**
- Units: lb, oz, fl oz, gal/pt/qt, °F, mph/mpg, mi, sq ft, acre, psi, stone, short/long ton, hp, knots, bare inches (`12"`), fractions/ranges (`2-3 lbs`, `1/2 gal`), thousands (`1,200 ft`), EU decimals (`$1.299,00`); `$/lb` `£/lb` → **/kg**; `$/gal` `$/pt` `$/qt` `$/fl oz` → **/L**; pack price+size → unit price; € ¥ CA$ C$ A$ AU$
- Weather scene: temps without requiring `°F`; gas scene: `N.NN/gal` without requiring `$`
- Industry-aware oz vs fl oz disambiguation (UK gal vs US gal follows region preset)
- i18n: 35 UI languages (`navigator.language` on first visit)
- Currency toggle: OFF / CNY / JPY / EUR / TWD (explicit unavailable if rate missing)
- Daily FX cache (~24h / same UTC date); status shows **data date + source**
- History in IndexedDB
- Metric-only price units (kg / L — no traditional Chinese market units)

## FX sources (free, no API keys in repo)

Fallback chain (tried in order):

1. **[open.er-api.com](https://open.er-api.com/v6/latest/USD)** — primary (includes **TWD**)
2. [frankfurter.dev](https://api.frankfurter.dev/v1/latest?base=USD) — ECB-based fallback (no TWD → UI shows unavailable)

Rates cache in LocalStorage for ~24h / same UTC `dateKey`. Paid/higher-quota options if you later need them (not wired; document only): Open Exchange Rates, exchangerate-api.com paid tiers, currencyapi.com, Fixer.io.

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
