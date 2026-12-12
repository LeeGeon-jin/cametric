# CAMetric - Progressive Web App Spec Document

Canonical source: Google AI Mode conversation Q1–Q7  
Share: https://share.google/aimode/d0Sns5xDbJke5kaGa  
Saved verbatim mandate: Project store `internal/cametric-google-ai-full-spec.md`

## 1. Project Overview & Architecture

1.1 Core Mission: CAMetric is a high-performance, privacy-first, and serverless PWA for international travelers and expats in non-metric countries (US, UK). It captures text labels via the phone's camera, detects imperial units and currencies, and overlays converted metric values and target local currencies in real-time or via a single-tap frozen snapshot.

1.2 Technology Stack (No-Backend): runs entirely in browser.
- Frontend: Vanilla HTML5 / Tailwind CSS via CDN (or Vite + Vanilla JS for production). Ultra-lightweight.
- Recognition (v2): vision model through the `/api/recognize` Vercel proxy (OpenRouter); conversions stay local. (Local Tesseract OCR was removed.)
- Offline & caching: Google Workbox via custom Service Worker (`sw.js`).
- Storage: IndexedDB (native) for snapshots, exchange rates, scan histories.

## 2. Directory Structure

```
cametric/
├── index.html
├── manifest.json
├── sw.js
├── PROMPT_SPEC.md
├── css/styles.css
├── js/app.js          # Main controller & UI orchestrator
├── js/camera.js       # Camera stream & canvas capturing
├── js/recognize-client.js # /api/recognize client + overlay export
├── js/engine.js       # Regex patterns & conversion logic
├── js/storage.js      # IndexedDB wrapper for history and configurations
├── assets/icons/icon-192x192.png
├── assets/icons/icon-512x512.png
└── i18n/*.json          # 35 UI languages (complete packs)
```

## i18n (35 languages)

Keep zh + ja. EU-24 food-label official langs: bg, hr, cs, da, nl, en, et, fi, fr, de, el, hu, ga, it, lv, lt, mt, pl, pt, ro, sk, sl, es, sv. Also: zh-TW, ko, th, vi, km, ms, id, fil (also matches navigator tag `tl`), **ru**.

- Default: **English**
- First visit: match `navigator.languages` (zh-TW/zh-HK → Traditional; zh-CN → Simplified). No IP/geo. Unmatched → en.
- Persist manual `langSelect` choice in localStorage and prefer thereafter.
- `langSelect` shows **native** language names.

## 3.1 PWA Foundation

### manifest.json

```json
{
  "name": "CAMetric - Global Unit & Price Scanner",
  "short_name": "CAMetric",
  "start_url": "./index.html",
  "display": "standalone",
  "background_color": "#0F172A",
  "theme_color": "#3B82F6",
  "orientation": "portrait",
  "icons": [
    {
      "src": "assets/icons/icon-192x192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "assets/icons/icon-512x512.png",
      "sizes": "512x512",
      "type": "image/png"
    }
  ]
}
```

### sw.js (Workbox)

- Strategy 1 Cache First: local CSS/JS engine files, UI icons.
- Strategy 2 Network First with Cache Fallback: currency exchange rate API endpoint.
- Intercept network fetches for offline operation.

## 3.2 Conversion Engine (`js/engine.js`)

| Unit | Metric | Factor |
|------|--------|--------|
| Pound (lb) | kg / g | kg = lbs * 0.45359237 |
| Ounce (oz) | g | g = oz * 28.3495231 |
| Fluid Ounce (fl oz) | ml | ml = floz * 29.57353 |
| Gallon (gal) | L | L = gal * 3.78541178 |
| Fahrenheit (°F) | °C | C = (F - 32) * 5 / 9 |
| Mile (mi) / mph | km / km/h | km = mi * 1.609344 |
| Price per Pound | Price per kg | currency/kg = (Price / 0.45359237) * Rate (OFF → source currency /kg) |

Currency & Price Normalization:
1. Fetch from `https://open.er-api.com/v6/latest/USD` (er-api.com style); cache daily via LocalStorage.
2. Parse currency symbol + number patterns.
3. Calculate Source Currency → Target Currency from user config.

Industry mode (Q2): oz vs fl oz — prefer `fl` compound as volume; allow industry mode lock (baking / shopping apparel / auto repair).

### `getConversionResult` (Q7)

```js
function getConversionResult(rawValue, unitType, currentPrice) {
  const targetCurrency = document.getElementById('currencyConfig').value;
  let resultText = "";
  const metricValue = convertUnit(rawValue, unitType);
  resultText += `${metricValue.toFixed(2)} ${metricValue.unit}`;
  if (currentPrice) {
    const exchangeRate = targetCurrency === "OFF" ? 1 : getCachedRate(targetCurrency);
    const sym = targetCurrency === "OFF" ? getCurrencySymbol(sourceCurrency) : getCurrencySymbol(targetCurrency);
    if (unitType === 'lb' && exchangeRate != null) {
      const pricePerKg = (currentPrice / 0.45359237) * exchangeRate;
      resultText += ` / ${sym}${pricePerKg.toFixed(2)}/kg`;
    } else if (targetCurrency !== "OFF" && exchangeRate != null) {
      const localPrice = currentPrice * exchangeRate;
      resultText += ` / ${getCurrencySymbol(targetCurrency)}${localPrice.toFixed(2)}`;
    }
  }
  return resultText;
}
```

## 3.3 Camera (`js/camera.js`)

```js
getUserMedia({
  video: {
    facingMode: "environment",
    focusMode: "continuous",
    width: { ideal: 1920 },
    height: { ideal: 1080 }
  },
  audio: false
})
```

Dual layer: video/frozen image + overlay bboxes from Tesseract.

## 3.4 Snapshot Workflow

Snap / auto-capture → freeze (≤1280px JPEG) → `/api/recognize` vision items → deterministic engine → in-place overlay at `box_2d` → IndexedDB history (image base64 + metric JSON).

## 4. UI/UX Layout (Q7 wins over Q6 where they conflict)

- Body: `bg-slate-900 text-slate-100` Tailwind dark slate.
- **Top bar:** logo ("CA" blue / "Metric" white) + green `networkStatus` · `srcConfig` (🇺🇸 US Imperial/USD, 🇬🇧 UK Imperial/GBP) · `langSelect` (zh/en/ja/es) far right.
- **Main:** `#videoFeed`, `#overlayContainer`, `#frozenCanvasFrame`.
- **Footer:** `historyBtn` | `shutterBtn` | "货币转换" + `currencyConfig` OFF/CNY/JPY/EUR/TWD.

First visit: `navigator.language` → zh|en|ja|es.

## 5. Development Steps

1. `index.html` (Tailwind CDN) + `manifest.json`
2. `camera.js` + shutter freeze
3. `engine.js` full regexes + FX
4. `recognize-client.js` vision recognition client
5. `sw.js` Workbox offline
6. i18n JSON packs
7. Tests before push

## Out of scope

LinkedIn; paid APIs; cloud accounts; force-push.
