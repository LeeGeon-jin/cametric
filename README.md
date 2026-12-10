# CAMetric

Privacy-first **PWA**: point your phone camera at imperial labels / price tags, OCR on-device (Tesseract.js), overlay metric conversions and optional local-currency pricing.

Spec: see [`PROMPT_SPEC.md`](./PROMPT_SPEC.md) (from Google AI Mode Q1–Q7).

## Features

- Rear-camera preview + focal box + shutter snapshot workflow
- Offline-capable Workbox service worker (models / CSS / JS cache-first; FX network-first)
- **Region presets:** Auto (manual → currency hints in text → `navigator.languages` region tags such as `en-GB` → timezone) · US · UK · CA
- **Scene presets:** baking / grocery / beverage / apparel / auto repair / weather / gas (nearby words also help AUTO)
- Units: lb, oz / fl oz (beverage context), gal / pt / qt, cups (US 236.6 ml · UK/CA metric 250 ml), °F / bare ° (US→F, UK/CA→C), mph / mpg (UK & CA use imperial gallon), mi, sq ft, acre, psi, stone (+ `12 st 4 lb` merge), short/long ton (UK/CA bare tons → long), hp, knots, bare inches (`12"`)
- Ranges as spans (`2-3 lbs` → `0.91–1.36 kg`), thousands (`12,500 miles`), EU decimals (`19,99`), thousands dots (`₫50.000`)
- Price OCR: prefix codes/symbols and local suffixes (`19,99 zł`, `249 Kč`, `990 ₽`, `5 €`, `1000円`, …); `$` disambiguated by region
- i18n: 35 UI languages; currency dropdown names via `Intl.DisplayNames`
- Currency FX: OFF + ~114 ISO codes from the language table (including NOK, KPW). Missing rates → explicit unavailable
- FX freshness by **data date** (provider UTC date), not fetch wall-clock alone; status shows data date + source
- History in IndexedDB
- Metric-only price units (kg / L — no traditional Chinese market units)

## FX sources (free, no API keys in repo)

Fallback chain (tried in order):

1. **[open.er-api.com](https://open.er-api.com/v6/latest/USD)** — primary (~166 USD rates; covers nearly the full table; KPW typically missing → unavailable)
2. [frankfurter.dev](https://api.frankfurter.dev/v1/latest?base=USD) — ECB fallback (~29 codes; incomplete targets → unavailable)

Rates cache in LocalStorage keyed by the provider **data date** (daily). When that date rolls to a new UTC day (~24h cadence), CAMetric fetches again.


## Region × occasion → default units (R7)

Config module: [`js/region-unit-matrix.js`](./js/region-unit-matrix.js) (`REGION_OCCASION_MATRIX`).  
AUTO infers the occasion from nearby words, then applies the region cell. Cells marked **metric / convert=false** are already SI for that country — CAMetric will **not** re-interpret them as imperial (e.g. CA/UK fuel **$/L**, CA road **km**, UK/CA weather **°C**).

Standards used throughout:

| Measure | US | Imperial (UK/CA liquid & mpg) | Source |
| --- | --- | --- | --- |
| Gallon | 3.785411784 L (231 in³) | 4.54609 L | [NIST HB 44 App. C](https://www.nist.gov/document/nist-hb-44-2024-appendix-c-general-tables-units-measurement) |
| Pint | 0.473176473 L | 0.56826125 L | NIST HB 44 |
| Fluid ounce | 29.5735295625 ml | 28.4130625 ml | NIST HB 44 |
| Cup | 236.5882365 ml (US) | 250 ml metric cup (UK/CA recipes) | NIST HB 44; common metric-cup practice |
| mpg → L/100km | 235.214583 / mpg | 282.4809363 / mpg | NIST gallon definitions |
| Ton | short 907.18474 kg | long 1016.0469088 kg | NIST HB 44 |

Survey sources: [NIST HB 130](https://nvlpubs.nist.gov/nistpubs/hb/2025/NIST.HB.130-2025.pdf) (US package declarations), [UK metrication](https://en.wikipedia.org/wiki/Metrication_in_the_United_Kingdom), [Canada metrication](https://en.wikipedia.org/wiki/Metrication_in_Canada), [USMA Canada notes](https://usma.org/metrication-in-other-countries), [UK everyday units](https://www.ukentry.com/units-of-measure-used-in-the-uk.html).

| Occasion | US default | CA default | UK default |
| --- | --- | --- | --- |
| Road distance / speed | mi / mph → convert | **km / km/h (metric, no reconvert)** | mi / mph → convert |
| Fuel price | USD / US gal → /L | **CAD / L (metric)** | **GBP / L (metric)** |
| Fuel economy | US mpg | mpg→imp gal if shown; else L/100km | imperial mpg |
| Grocery meat / produce | lb / oz | kg labels; convert lb when present | kg (metric retail) |
| Grocery bulk | lb | kg or lb supplementary | kg |
| Grocery beverage | US fl oz | mL/L; convert explicit fl oz | mL/L |
| Grocery milk | US gal/qt/pt | L/mL | pint (doorstep) or litre |
| Bar beer | US fl oz / US pint | **imperial pint** | **imperial pint (legal)** |
| Bar spirits | US fl oz | mL / oz mix | ml measures (metric) |
| Recipe cup / spoons | US cup 236.6 ml | metric cup 250 ml | metric cup 250 ml |
| Recipe oz | weight oz (context→fl oz) | mixed | mixed |
| Oven temperature | °F | **°C** | **°C** |
| Weather temperature | °F | **°C** | **°C** |
| Body temperature | °F | **°C** | **°C** |
| Height | ft / in | ft/in colloquial; cm official | ft / in |
| Weight | lb | lb colloquial; kg official | stone + lb |
| House area | sq ft | sq ft (listings) | sq ft |
| Land area | acre | acre / hectare | acre / hectare |
| Lumber | ft / in | ft / in | mm trade / ft DIY |
| Tire pressure | psi | psi / kPa | psi / bar |
| Room / furniture | in / ft | in / ft | ft / in / cm |
| Screen / TV | in diagonal | in diagonal | in diagonal |
| Aviation / marine | kn / ft | kn / ft | kn / ft |
| Parcel / luggage | lb | kg / lb | kg |
| Freight / tonnage | short ton | tonne; ambiguous→long ton | long ton / tonne |
| Outdoor / sports | yd / mi | m/km; convert yd/mi | yd / mi |

## Language → countries → currencies

Every UI language maps to the countries/regions it covers and their currencies. The Currency FX dropdown offers the **union** of these ISO codes (plus OFF). OCR recognizes codes/symbols (HK dollar as `HK` + `$ `, `NT$`, `R$`, `zł`, `Kč`, `₽`, `€`, `£`, `¥` / `￥`, `₦`, `KSh`, …) with disambiguation.

| Language | Countries / regions | Currencies |
| --- | --- | --- |
| `en` | United States, United Kingdom, Australia, Canada, New Zealand, Ireland, Singapore, South Africa, India, Philippines, Pakistan, Nigeria, Ghana, Kenya, Uganda, Tanzania, Rwanda, Zambia, Zimbabwe, Malawi, Botswana, Namibia, Lesotho, Eswatini, Liberia, Sierra Leone, Gambia, Cameroon (en), South Sudan, Mauritius, Seychelles, Fiji, Papua New Guinea, Solomon Islands, Vanuatu, Samoa, Tonga, Jamaica, Trinidad and Tobago, Barbados, Bahamas, Belize, Guyana, Eastern Caribbean, Bermuda, Cayman Islands, Falkland Islands, Gibraltar, Saint Helena, Caribbean guilder zone, Sudan, Eritrea | USD, GBP, AUD, CAD, NZD, EUR, SGD, ZAR, INR, PHP, PKR, NGN, GHS, KES, UGX, TZS, RWF, ZMW, ZWG, MWK, BWP, NAD, LSL, SZL, LRD, SLE, GMD, XAF, SSP, MUR, SCR, FJD, PGK, SBD, VUV, WST, TOP, JMD, TTD, BBD, BSD, BZD, GYD, XCD, BMD, KYD, FKP, GIP, SHP, XCG, SDG, ERN, NOK, ILS |
| `bg` | Bulgaria | EUR, BGN |
| `hr` | Croatia | EUR |
| `cs` | Czechia | CZK |
| `da` | Denmark | DKK |
| `nl` | Netherlands, Belgium, Suriname, Aruba, Curaçao / Caribbean NL | EUR, SRD, AWG, XCG |
| `et` | Estonia | EUR |
| `fi` | Finland | EUR |
| `fr` | France, Belgium, Switzerland, Canada, Luxembourg, Monaco, West Africa (CFA), Central Africa (CFA), DR Congo, Guinea, Madagascar, Burundi, Rwanda, Djibouti, Comoros, Seychelles, Vanuatu, Haiti, French Pacific | EUR, CHF, CAD, XOF, XAF, CDF, GNF, MGA, BIF, RWF, DJF, KMF, SCR, VUV, HTG, XPF |
| `de` | Germany, Austria, Switzerland, Liechtenstein | EUR, CHF |
| `el` | Greece, Cyprus | EUR |
| `hu` | Hungary | HUF |
| `ga` | Ireland | EUR |
| `it` | Italy, Switzerland, San Marino, Vatican City | EUR, CHF |
| `lv` | Latvia | EUR |
| `lt` | Lithuania | EUR |
| `mt` | Malta | EUR |
| `pl` | Poland | PLN |
| `pt` | Portugal, Brazil, Angola, Mozambique, Cabo Verde, São Tomé and Príncipe | EUR, BRL, AOA, MZN, CVE, STN |
| `ro` | Romania, Moldova | RON, MDL |
| `sk` | Slovakia | EUR |
| `sl` | Slovenia | EUR |
| `es` | Spain, Mexico, Argentina, Colombia, Chile, Peru, Uruguay, Venezuela, Bolivia, Paraguay, Costa Rica, Panama, Cuba, Dominican Republic, Guatemala, Honduras, Nicaragua, Ecuador, El Salvador, Equatorial Guinea | EUR, MXN, ARS, COP, CLP, PEN, UYU, VES, BOB, PYG, CRC, PAB, CUP, DOP, GTQ, HNL, NIO, USD, XAF |
| `sv` | Sweden | SEK |
| `zh` | China, Singapore | CNY, SGD |
| `zh-TW` | Taiwan, Hong Kong, Macau | TWD, HKD, MOP |
| `ja` | Japan | JPY |
| `ko` | South Korea, North Korea | KRW, KPW |
| `th` | Thailand | THB |
| `vi` | Vietnam | VND |
| `km` | Cambodia | KHR |
| `ms` | Malaysia, Brunei, Singapore | MYR, BND, SGD |
| `id` | Indonesia | IDR |
| `fil` | Philippines | PHP |
| `ru` | Russia, Belarus, Kazakhstan, Kyrgyzstan | RUB, BYN, KZT, KGS |

**Selectable FX targets (114):** AOA, ARS, AUD, AWG, BBD, BGN, BIF, BMD, BND, BOB, BRL, BSD, BWP, BYN, BZD, CAD, CDF, CHF, CLP, CNY, COP, CRC, CUP, CVE, CZK, DJF, DKK, DOP, ERN, EUR, FJD, FKP, GBP, GHS, GIP, GMD, GNF, GTQ, GYD, HKD, HNL, HTG, HUF, IDR, ILS, INR, JMD, JPY, KES, KGS, KHR, KMF, KPW, KRW, KYD, KZT, LRD, LSL, MDL, MGA, MOP, MUR, MWK, MXN, MYR, MZN, NAD, NGN, NIO, NOK, NZD, PAB, PEN, PGK, PHP, PKR, PLN, PYG, RON, RUB, RWF, SBD, SCR, SDG, SEK, SGD, SHP, SLE, SRD, SSP, STN, SZL, THB, TOP, TRY, TTD, TWD, TZS, UAH, UGX, USD, UYU, VES, VND, VUV, WST, XAF, XCD, XCG, XOF, XPF, ZAR, ZMW, ZWG

## Quick start

```bash
# static hosting (any static server)
npx --yes serve .
# open https://localhost:3000 (camera needs secure context)
```

Or open `index.html` behind HTTPS / localhost. Allow camera permission, align a label in the box, snap.

## Project layout

- `index.html` — shell UI
- `js/app.js` — orchestrator
- `js/engine.js` — detection + conversion + FX
- `js/currencies.js` — language→currency table + OCR currency rules
- `js/camera.js` — MediaStream + focal crop
- `js/ocr-worker.js` — Tesseract worker wrapper
- `js/storage.js` — prefs + IndexedDB history
- `i18n/*.json` — 35 language packs
- `sw.js` — Workbox precache / runtime
- `tests/*.mjs` — Node test runner

## Tests

```bash
node --test tests/*.mjs
```

## License

MIT
