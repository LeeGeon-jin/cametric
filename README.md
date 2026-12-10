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
- Currency FX: **OFF + every currency from the 35-language table** (see below); OCR symbols/codes; explicit unavailable if rate missing
- Daily FX cache (~24h / same UTC date); status shows **data date + source**
- History in IndexedDB
- Metric-only price units (kg / L — no traditional Chinese market units)

## FX sources (free, no API keys in repo)

Fallback chain (tried in order):

1. **[open.er-api.com](https://open.er-api.com/v6/latest/USD)** — primary (covers the full language-table set including TWD/HKD/…)
2. [frankfurter.dev](https://api.frankfurter.dev/v1/latest?base=USD) — ECB fallback (subset; incomplete codes → unavailable)

Rates cache in LocalStorage for ~24h / same UTC `dateKey`. Paid/higher-quota options if you later need them (not wired; document only): Open Exchange Rates, exchangerate-api.com paid tiers, currencyapi.com, Fixer.io.

## Language → countries → currencies (R6 #16)

Every UI language maps to the countries/regions it covers and their currencies. The Currency FX dropdown offers the **union** of these ISO codes (plus OFF). OCR recognizes codes/symbols (`HK# CAMetric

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
- Currency FX: **OFF + every currency from the 35-language table** (see below); OCR symbols/codes; explicit unavailable if rate missing
- Daily FX cache (~24h / same UTC date); status shows **data date + source**
- History in IndexedDB
- Metric-only price units (kg / L — no traditional Chinese market units)

## FX sources (free, no API keys in repo)

Fallback chain (tried in order):

1. **[open.er-api.com](https://open.er-api.com/v6/latest/USD)** — primary (covers the full language-table set including TWD/HKD/…)
2. [frankfurter.dev](https://api.frankfurter.dev/v1/latest?base=USD) — ECB fallback (subset; incomplete codes → unavailable)

Rates cache in LocalStorage for ~24h / same UTC `dateKey`. Paid/higher-quota options if you later need them (not wired; document only): Open Exchange Rates, exchangerate-api.com paid tiers, currencyapi.com, Fixer.io.
, `NT# CAMetric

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
- Currency FX: **OFF + every currency from the 35-language table** (see below); OCR symbols/codes; explicit unavailable if rate missing
- Daily FX cache (~24h / same UTC date); status shows **data date + source**
- History in IndexedDB
- Metric-only price units (kg / L — no traditional Chinese market units)

## FX sources (free, no API keys in repo)

Fallback chain (tried in order):

1. **[open.er-api.com](https://open.er-api.com/v6/latest/USD)** — primary (covers the full language-table set including TWD/HKD/…)
2. [frankfurter.dev](https://api.frankfurter.dev/v1/latest?base=USD) — ECB fallback (subset; incomplete codes → unavailable)

Rates cache in LocalStorage for ~24h / same UTC `dateKey`. Paid/higher-quota options if you later need them (not wired; document only): Open Exchange Rates, exchangerate-api.com paid tiers, currencyapi.com, Fixer.io.
, `R# CAMetric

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
- Currency FX: **OFF + every currency from the 35-language table** (see below); OCR symbols/codes; explicit unavailable if rate missing
- Daily FX cache (~24h / same UTC date); status shows **data date + source**
- History in IndexedDB
- Metric-only price units (kg / L — no traditional Chinese market units)

## FX sources (free, no API keys in repo)

Fallback chain (tried in order):

1. **[open.er-api.com](https://open.er-api.com/v6/latest/USD)** — primary (covers the full language-table set including TWD/HKD/…)
2. [frankfurter.dev](https://api.frankfurter.dev/v1/latest?base=USD) — ECB fallback (subset; incomplete codes → unavailable)

Rates cache in LocalStorage for ~24h / same UTC `dateKey`. Paid/higher-quota options if you later need them (not wired; document only): Open Exchange Rates, exchangerate-api.com paid tiers, currencyapi.com, Fixer.io.
, `₹`, `₩`, `₫`, `₱`, `₺`, `₴`, `zł`, `Kč`, `kr`, `R`, `S/`, …) with region/lang disambiguation. Missing rates show **`{CODE} unavailable`** — never a silent source-currency fallback.

| UI language | Countries / regions | Currencies |
|-------------|---------------------|------------|
| `en` | United States, United Kingdom, Australia, Canada, New Zealand, Ireland, Singapore, South Africa, India, Philippines | USD, GBP, AUD, CAD, NZD, EUR, SGD, ZAR, INR, PHP |
| `bg` | Bulgaria | BGN |
| `hr` | Croatia | EUR |
| `cs` | Czechia | CZK |
| `da` | Denmark | DKK |
| `nl` | Netherlands, Belgium | EUR |
| `et` | Estonia | EUR |
| `fi` | Finland | EUR |
| `fr` | France, Belgium, Switzerland, Canada, Luxembourg | EUR, CHF, CAD |
| `de` | Germany, Austria, Switzerland, Liechtenstein | EUR, CHF |
| `el` | Greece, Cyprus | EUR |
| `hu` | Hungary | HUF |
| `ga` | Ireland | EUR |
| `it` | Italy, Switzerland, San Marino, Vatican City | EUR, CHF |
| `lv` | Latvia | EUR |
| `lt` | Lithuania | EUR |
| `mt` | Malta | EUR |
| `pl` | Poland | PLN |
| `pt` | Portugal, Brazil | EUR, BRL |
| `ro` | Romania | RON |
| `sk` | Slovakia | EUR |
| `sl` | Slovenia | EUR |
| `es` | Spain, Mexico, Argentina, Colombia, Chile, Peru, Uruguay | EUR, MXN, ARS, COP, CLP, PEN, UYU |
| `sv` | Sweden | SEK |
| `zh` | China, Singapore | CNY, SGD |
| `zh-TW` | Taiwan, Hong Kong, Macau | TWD, HKD, MOP |
| `ja` | Japan | JPY |
| `ko` | South Korea | KRW |
| `th` | Thailand | THB |
| `vi` | Vietnam | VND |
| `km` | Cambodia | KHR |
| `ms` | Malaysia, Brunei, Singapore | MYR, BND, SGD |
| `id` | Indonesia | IDR |
| `fil` | Philippines | PHP |
| `ru` | Russia, Belarus, Kazakhstan | RUB, BYN, KZT |

**Selectable Target FX (42):** ARS (ARS$), AUD (A$), BGN (лв), BND (B$), BRL (R$), BYN (Br), CAD (CA$), CHF (CHF), CLP (CLP$), CNY (￥), COP (COP$), CZK (Kč), DKK (kr), EUR (€), GBP (£), HKD (HK$), HUF (Ft), IDR (Rp), INR (₹), JPY (¥), KHR (៛), KRW (₩), KZT (₸), MOP (MOP$), MXN (MX$), MYR (RM), NZD (NZ$), PEN (S/), PHP (₱), PLN (zł), RON (lei), RUB (₽), SEK (kr), SGD (S$), THB (฿), TRY (₺), TWD (NT$), UAH (₴), USD ($), UYU (UYU$), VND (₫), ZAR (R).

Source of truth: `js/currencies.js` (`LANG_REGION_CURRENCIES`, `TARGET_FX_CURRENCIES`).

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
