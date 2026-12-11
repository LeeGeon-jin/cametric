# Canada imperial pack (training)

Situation codes **C1–C12** are data-collection priorities. The shipped model is a
**13-way dual-head** classifier (`price_lb` … `misc_imperial` + `metric_other`)
that **drives OCR whitelist/PSM** (not decorative).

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
