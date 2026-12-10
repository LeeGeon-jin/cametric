# CAMetric

Mobile-first web app that uses the phone camera (client-side OCR via Tesseract.js) to read imperial units on labels / recipes / size tags and convert them to metric. Manual converter included. UI in Simplified Chinese.

## Features

- **Camera scan**: rear-camera preview, capture a frame, OCR, list metric conversions
- **Units**: weight (lb, oz), length (in, ft, yd, mi), volume (fl oz, cup, tbsp, tsp, pint, quart, gallon), temperature (°F)
- **Manual converter**: works without camera / offline after assets load
- **No paid API keys**: OCR runs in the browser

## Develop

```bash
npm install
npm run dev
```

Build:

```bash
npm run build
npm run preview
```

## Stack

Vite + React + TypeScript + Tesseract.js

## License

MIT
