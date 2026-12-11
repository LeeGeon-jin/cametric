# Canada imperial pack (training)

**Runtime disabled in the app** (`CA_IMPERIAL_RUNTIME_DISABLED`): shutter OCR is
stock Tesseract only — no pack download/load, no whitelist/PSM/red-circle
intervention from this classifier.

Offline training notes below are retained for research; they are not wired into
production OCR while the runtime kill switch is on.

Situation codes **C1–C12** are data-collection priorities. The model is a
**13-way dual-head** classifier (`price_lb` … `misc_imperial` + `metric_other`).

```bash
python3 ml/ca_imperial/synthesize.py       # train/val/test; randomized text
python3 ml/ca_imperial/download_images.py  # logs every source_url + licence
python3 ml/ca_imperial/train_export.py     # writes assets/ca-imperial/
```

Preprocess **stretch-resize 96** must match `js/ca-imperial.js` `canvasToTensor`.
Pack assets are versioned (`manifest.version` → `?v=` on model URL). First offline
fetch miss → Tesseract fallback (`offlineFallback`).

Downloads: any licence OK; every row in `assets/ca-imperial/ATTRIBUTIONS.csv`.
Honest metrics (incl. **real_photo_accuracy**) live in `assets/ca-imperial/metrics.json`.
