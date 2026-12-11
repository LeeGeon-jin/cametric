# Canada imperial pack (training)

Situation codes **C1–C12** are data-collection priorities. The shipped model is a
**13-way dual-head** classifier (`price_lb` … `misc_imperial` + `metric_other`)
that **drives OCR whitelist/PSM** (not decorative).

**Scope:** classifier / situation only. Digit & units reading stays with the
digit/units small model (US/CA/UK pack; fail → Tesseract + uncertain). Do not
absorb digit OCR into this CA pack — leave the soft `ocrAssist` hook for the
sibling.

```bash
python3 ml/ca_imperial/synthesize.py          # train/val/test; randomized text
python3 ml/ca_imperial/download_images.py     # initial Commons download (URL+licence)
python3 ml/ca_imperial/expand_downloads.py    # append more photos
python3 ml/ca_imperial/expand_downloads2.py   # categorymembers + retries
python3 ml/ca_imperial/train_export.py        # writes assets/ca-imperial/
```

Preprocess **stretch-resize 96** must match `js/ca-imperial.js` `canvasToTensor`.
Infer gate uses `imperialMass = 1 - P(metric_other)` (avoids 13-way softmax
collapse to always-metric). Pack assets are versioned (`manifest.version` →
`?v=` on model URL). First offline fetch miss → Tesseract fallback
(`offlineFallback`).

Downloads: any licence OK; every row in `assets/ca-imperial/ATTRIBUTIONS.csv`.
Honest metrics (incl. **real_photo_accuracy** / imperial recall) live in
`assets/ca-imperial/metrics.json`. `real_photo_*` is **holdout only** (val+test
reals; never train; never synth). Gate matches App:
`imperialMass = 1 - P(metric_other) >= 0.35`.

Curate with `curate_real.py` (imperial-reading evidence; drop junk/dupes;
NEG must not share Canada road-sign pool with C8). Fill with
`expand_curated.py` to the ≥3000 curated floor (URL + licence per image).
Synth remains extra and is excluded from the floor.
