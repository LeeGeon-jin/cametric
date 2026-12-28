# CAMetric

**Point your camera at imperial signs and price tags. See metric, right on the photo.**

👉 **Try it now: https://cametric.vercel.app** — free, open source, no app download, no sign-up, no ads. Works in mobile and desktop browsers.

CAMetric reads imperial numbers and units from a photo (gas station price boards, grocery price tags, road signs and more) and overlays the converted metric values right where they appear. You can also add live currency conversion across 116 currencies, or turn it off. The interface is available in 35 languages.

| Gas prices: $/gal → €/L | Grocery: $/lb → €/kg | Speed limit: mph → km/h |
| :---: | :---: | :---: |
| <img src="docs/screenshots/01-gas-currency-metric.png" width="240" alt="US gas station prices converted to EUR per litre"> | <img src="docs/screenshots/02-grocery-currency-metric.png" width="240" alt="Canadian market prices per lb converted to EUR per kg"> | <img src="docs/screenshots/03-sign-metric.png" width="240" alt="Speed limit 55 converted to 90 km/h"> |

<sub>Photos in the screenshots above are from Wikimedia Commons: [gas station](https://commons.wikimedia.org/wiki/File:High_fuel_prices_at_Miami_International_Airport_Chevron_station,_April_16,_2011.jpg) by Daniel Christensen ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)); [market price tags](https://commons.wikimedia.org/wiki/File:Byward_Market_(35011596394).jpg) by Ross Dunn ([CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)); [speed limit sign](https://commons.wikimedia.org/wiki/File:11_Speed_Limits_Of_Angeles_Crest_Highway_Are_55_MPH_%26_Under.jpg) by The Fun Chronicles ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)).</sub>

## Highlights

- 📷 **Camera or upload:** auto-captures when you hold steady, or tap the shutter; or pick a photo from your album.
- 🔍 **Reads the sign for you:** detects numbers and units. In the US, Canada and the UK it also understands implied imperial units (like $/gal on a gas price board or mph on a speed limit sign); elsewhere it converts clearly written imperial units.
- 🧮 **Reliable math:** the vision model only reads the photo; all unit and currency conversion is done locally with fixed formulas.
- 💱 **Optional live currency conversion:** 116 currencies, with daily rates; or switch it off for unit-only conversion.
- 🖼️ **Results in place:** converted values are drawn over the original numbers, and you can save the converted photo.
- 🌍 **35 UI languages.**
- 🆓 **Free and open source** (Apache-2.0).

---

Privacy-first **PWA**: point your phone camera at imperial labels / price tags; a vision model (via a Vercel serverless proxy to OpenRouter) reads the photo, and **all conversion math stays local and deterministic**. Converted metric values and optional local-currency prices are drawn in place over the frozen photo.

Spec: see [`PROMPT_SPEC.md`](./PROMPT_SPEC.md) (from Google AI Mode Q1–Q7).

## Features

- Rear-camera preview with **auto-capture on steady aim**, an always-visible manual shutter, photo upload / album picker and retake. Photos are compressed client-side to a max 1280 px long-edge JPEG before upload
- Vision recognition via `POST /api/recognize` (country context `US`/`CA`/`UK`/`OTHER`; no manual industry/occasion selection). The model only extracts `raw_text`, `value`, `unit`, `unit_implied`, `currency`, `box_2d`; it never does arithmetic. Outside US/CA/UK only **explicit** imperial unit symbols are extracted
- **Save to Album:** frozen photo + overlay labels rendered to a JPEG; Web Share (files) on mobile, `<a download>` fallback
- Internet is required for recognition (offline shows a localized message); the Workbox service worker still caches the app shell (never `/api/`)
- **Region presets:** Auto (GPS → free IP country → language/timezone; manual lock unchanged) · US · UK · CA · other
- **Region rules:** There is no industry/occasion picker. Outside US/CA/UK only **explicit** imperial tokens convert (`12 oz`, `fl oz`, `gal`, `mph`, `°F`…) — no bare °/speed inference; `mph` stays precise (no limit table); `oz`→weight, `fl oz`/`gal`/`cup`→US customary. US/CA/UK may infer implied imperial units.
- Units: lb, oz / fl oz (beverage context), gal / pt / qt, cups (US cooking 236.59 ml · **FDA Nutrition Facts ≈240 ml** · UK/CA metric 250 ml), °F / bare °, mph / mpg (UK & CA use imperial gallon; **CA paint cans labeled “gallon” → US gal 3.785 L**), mi, sq ft, acre, psi, stone (+ `12 st 4 lb` merge), `7 lb 8 oz` merge, short/long/metric ton, hp, knots, bare inches (`12"`), clearance (`14'6"`), speed limits
- **Explicit °C/°F always win** (`Oven 200°C` / `Oven 220C` stays °C). Bare oven °: **UK→°C**; CA ≤260→°C, ≥275→°F (`Roast 25 min at 400°` → 204.44 °C); US→°F. Thermostat/Fever ≥50 → °F. **Weather High/Low:** US→°F; CA/UK ≥50 → °F (`High 72°`), else °C (`High 5°`)
- **Gas mark:** `Gas mark ½` / `Gas 4` / `GAS 6` → °C (**mark 3 = 160 °C**, standard UK gas mark table)
- **US/UK speed limits:** posted mph→integer km/h table (5→8, 10→15, 15→25, 20→30, 30→50, 70→110, …) for sign contexts (`Speed limit`, all-caps `MAX SPEED`, bare `Max`/`Limit`/`LIMIT`/`MAXIMUM` N, zones, standalone single-line `N mph`/`N MPH`). Multiline uppercase `N MPH` lists are exact (35→56.33, 5→8.05) and do not inherit a sibling `MAX SPEED` table. Title-case `Max speed` is precise. Real UK red-circle plate layout (canvas) promotes bare OCR digits to `LIMIT N`; free-text “red circle” phrases are not limits. Outside table → nearest 5. CA limits stay km/h. Wind/Gusts/Walk/Hurricane/`Car max` stay precise. `Limit`/`Max` + imperial unit (gal/cups/psi/fl oz/lb…) convert; metric g/kg never emit same-value bubbles; per/each/items/pack/customer/household ≠ limit. Already `km/h` never re-converts. Bare digits alone are never limits. Road-sign **miles→km** to 1 decimal (2→3.2; 5→`8.0`)
- **ft vs Ft:** lowercase `ft` / `feet` is always length; Hungarian forint is capital `Ft` only (`1 990 Ft`; `990 Ft/kg` keeps `/kg`)
- Ranges as spans (`1-2 cups`, `65-70°F`, `$2-$3/lb` → lower–upper, never a leading minus); thousands (`12,500 miles`); English `.` decimal; `de`/`fr` `2.500 lb` → `1 134 kg` (English rejects ambiguous `2.500 lb`); `fr` space thousands (`2 500 lb`); large near-integers drop spare decimals
- Prices: US/CA/UK auto keeps `$` / `US$` / `C$` / `CA$` / `£` / `p` / `¢` + ISO. **Short tokens never money** (`P` `D` `K` `L` `Q` `R` `Le` `MT` `Sr` `FG` `KM` `Br`…). `L`/`l` = litres (metric). Elsewhere: geolocated local currency when it is on the supported source list; otherwise skip unlabeled prices (never guess USD). Manual source always wins
- Cents / fractions / fr-CA: `99¢`, `79¢/lb`, `2½"`, `1½ cups`, `2,99 $/lb`; no cross-line pack merges (`$3.99/lb` + next-line `2 LB`)
- Metric unit prices reuse distinctive symbols (`R$ 19,90/kg`, `¥500/kg`, `145.9p/litre`→£/L, `165.9 ¢/L`, `990 HUF/kg`, `99p/100g`) and keep the denominator after FX
- i18n: 35 UI languages; currency dropdown names via `Intl.DisplayNames`
- **Currency FX (source → target):** US/CA/UK auto-source USD/CAD/GBP. Elsewhere, if Source is unset, use the startup-geolocated country’s local currency when that code is supported (AU→AUD, JP→JPY, FR/DE→EUR, NZ→NZD); if geo is missing or the tender is unsupported, skip unlabeled prices — never guess USD. A manual **source currency** always wins; target OFF keeps conversion off. Source + target persist; both lists ≈114 ISO codes. Missing rates → unavailable
- FX freshness by **data date** (provider UTC date), not fetch wall-clock alone; status shows data date + source
- History in IndexedDB
- Metric-only price units (kg / L — no traditional Chinese market units)
- `npm run build` rebuilds Tailwind CSS and stamps SW `REV` from content hash (do not hand-edit)

## FX sources (free, no API keys in repo)

Fallback chain (tried in order):

1. **[open.er-api.com](https://open.er-api.com/v6/latest/USD)** — primary (~166 USD rates). **If this request succeeds, CAMetric uses it** even when some codes (e.g. KPW) are missing → unavailable. It does **not** chase frankfurter for missing codes.
2. [frankfurter.dev](https://api.frankfurter.dev/v1/latest?base=USD) — ECB fallback only when er-api fails (~29 codes; incomplete targets → unavailable)

Cache is fresh if we **already successfully fetched today**, or the provider **data date** is today, or the last success is still within the stale window (~daily / 24h cadence) — so weekend frankfurter dates do **not** trigger a double fetch every request.


## Region × occasion → default units (R7)

Config module: [`js/region-unit-matrix.js`](./js/region-unit-matrix.js) (`REGION_OCCASION_MATRIX`).  
AUTO infers the occasion from nearby words, then applies the region cell. Cells marked **metric / convert=false** are already SI for that country — CAMetric will **not** re-interpret them as imperial (e.g. CA/UK fuel **$/L**, CA road **km**, UK/CA weather **°C**).

Standards used throughout:

| Measure | US | Imperial (UK/CA liquid & mpg) | Source |
| --- | --- | --- | --- |
| Gallon | 3.785411784 L (231 in³) | 4.54609 L | [NIST HB 44 App. C](https://www.nist.gov/document/nist-hb-44-2024-appendix-c-general-tables-units-measurement) |
| Pint | 0.473176473 L | 0.56826125 L | NIST HB 44 |
| Fluid ounce | 29.5735295625 ml | 28.4130625 ml | NIST HB 44 |
| Cup | 236.5882365 ml (US cooking); FDA Nutrition Facts ≈240 ml | 250 ml metric cup (UK/CA recipes) | NIST HB 44; [FDA label](https://www.fda.gov/food/nutrition-facts-label/how-understand-and-use-nutrition-facts-label) |
| mpg → L/100km | 235.214583 / mpg | 282.4809363 / mpg | NIST gallon definitions |
| Paint gallon (CA) | US gal 3.785411784 L when label says gallon | Official retail is litres; US-brand cans keep US gal | [Measurement Canada](https://www.ic.gc.ca/eic/site/mc-mc.nsf/eng/home); NIST US gal |
| Ton | short 907.18474 kg (=2000 lb) | long 1016.0469088 kg; UK `T`/`t` = tonne | NIST HB 44; [CA Weights and Measures Act](https://laws-lois.justice.gc.ca/eng/acts/w-6/) (ton = 2000 lb) |
| Gas mark | — | ¼≈110, ½≈120, 1=140 … **3=160** … 9=240 °C | UK oven scales |

Primary legal / standards sources (prefer over tertiary summaries):

- Canada: [Measurement Canada](https://www.ic.gc.ca/eic/site/mc-mc.nsf/eng/home), [Weights and Measures Act (laws-lois.justice.gc.ca)](https://laws-lois.justice.gc.ca/eng/acts/w-6/)
- UK: [legislation.gov.uk](https://www.legislation.gov.uk/) units / TSRGD; [GOV.UK Highway Code traffic signs](https://www.gov.uk/guidance/the-highway-code/traffic-signs)
- US: [NIST HB 44](https://www.nist.gov/document/nist-hb-44-2024-appendix-c-general-tables-units-measurement), [NIST HB 130](https://nvlpubs.nist.gov/nistpubs/hb/2025/NIST.HB.130-2025.pdf)

Aviation / screen sizes may follow international convention (knots, diagonal inches) rather than domestic statute.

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
| Wind speed | mph | **km/h (metric)** | mph |
| Clearance | ft/in | m signs; convert ft/in | `14'6"` → m |
| Oven temperature | °F | Bake/Preheat → °F; else °C | °C / Gas mark |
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
| Freight / tonnage | short ton | **ton = 2000 lb (W&M Act)**; t/T = tonne | word ton/tons = long; **T/t = tonne** |
| Outdoor / sports | yd / mi | m/km; convert yd/mi | yd / mi |

## Language → countries → currencies

Every UI language maps to the countries/regions it covers and their currencies. The Currency FX dropdown offers the **union** of these ISO codes (plus OFF). Recognized codes/symbols (HK dollar as `HK` + `$ `, `NT$`, `R$`, `zł`, `Kč`, `₽`, `€`, `£`, `¥` / `￥`, `₦`, `KSh`, …) with disambiguation.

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
- `js/currencies.js` — language→currency table + currency rules
- `js/camera.js` — MediaStream + steady-aim motion watch
- `js/recognize-client.js` — image compression, `/api/recognize` client, overlay export, Save to Album
- `js/recognize-items.js` — schema sanitising, items → engine text, stability detector
- `api/recognize.js` — Vercel serverless OpenRouter proxy (rate limited)
- `js/native-platform.js` — Android app detection, API base URL, native plugin access
- `android/`, `capacitor.config.json` — Capacitor Android project
- `js/storage.js` — prefs + IndexedDB history
- `i18n/*.json` — 35 language packs
- `sw.js` — Workbox precache / runtime
- `tests/*.mjs` — Node test runner

## Tests

```bash
npm install   # installs playwright (dependency) + Chromium via postinstall
npm test      # ensure-playwright then full Node test suite (API handler is tested with a mocked upstream)
```

## Deployment (Vercel)

Set these environment variables (never commit them):

| Variable | Required | Notes |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | yes | OpenRouter key, read only by `api/recognize.js` |
| `OPENROUTER_MODEL` | no | default `meta/muse-ember-1.1` |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | no | per-IP limit, default 20 requests / 10 min (best effort per warm instance) |

## Android app (Capacitor)

`android/` wraps the same web app in a Capacitor shell (`io.github.leegeonjin.cametric`, Android 7.0+). The UI and conversion code are shared; only `js/native-platform.js` knows about the app:

- Recognition calls go to `https://cametric.vercel.app/api/recognize`. The API allows the app's WebView origin `https://localhost` (`CORS_ORIGINS` in `api/recognize.js`), so the deployed API must include that change for the app to work.
- **Save to Album** writes to `Pictures/CAMetric` through the native `PhotoAlbum` plugin.
- No service worker: the APK already contains the app shell.

Build a debug APK (needs Node 22+, JDK 21 and the Android SDK, with `ANDROID_HOME` set):

```bash
npm install
npm run android:sync            # allow-listed web files -> dist/android-web -> android/
cd android && ./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

Run `npm run android:sync` again after every web change. After changing `assets/icons/icon-512x512.png`, run `npm run android:icons` and commit the result.

### Signed releases

Pushing a tag like `v2.3.0` runs [`android-release.yml`](./.github/workflows/android-release.yml). It builds a signed `cametric-v2.3.0.apk` and uploads it to the GitHub Release for that tag (creating the Release if there is none). `versionName` is the tag without `v`; `versionCode` is `major * 1000000 + minor * 1000 + patch`.

Repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 release.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | key alias |
| `ANDROID_KEY_PASSWORD` | key password |

Create the key once with `keytool -genkeypair -v -keystore release.keystore -alias cametric -keyalg RSA -keysize 4096 -validity 10000`. Keep a backup: Android only installs updates signed with the same key. Never commit it.

## License

Apache-2.0
