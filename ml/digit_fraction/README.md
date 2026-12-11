# US/CA/UK measure head (numbers + units)

Separate on-demand pack for **US + CA + UK** (not inside the CA imperial pack).

## Runtime (shipped)

Pretrained **PP-OCRv4 English** recognition (variable-length CTC) + optional det,
served via ONNX Runtime Web:

- `assets/digit-fraction/ppocr/en_PP-OCRv4_rec.onnx`
- `assets/digit-fraction/ppocr/en_PP-OCRv3_det.onnx`
- Multi-crop preprocess in `js/digit-fraction.js` (ink-bbox, bands, red-circle, invert)

**Size budget dropped** — on-demand pack may exceed 100MB; accuracy first.

Reads **numbers and units**: `0–9`, fractions (`1/3`), primes, unit words
(`lb` `oz` `cups` `ft` `in` `mph` `mL` `FL OZ` `psi` `LIMIT` …).

- Elsewhere → Tesseract only  
- Model fail / empty / very low conf → **Tesseract + uncertain**  
- Conflict with Tesseract → **model wins + uncertain**

## Eval / data

```bash
# English RapidOCR config points at shipped ONNX + en_dict
python3 - <<'PY'
# see assets/digit-fraction/ppocr/rapidocr_en.yaml
PY
```

Real-photo holdout is **image-disjoint** by `source_url`, balanced across
`red_circle` / `height` / `volume` / `fraction` / `limit` (red_circle capped).
Every row logs `source_url` + `licence` in `ATTRIBUTIONS.csv`.

Legacy TinySlot CE trainer (`train_export.py`) is retained for experiments only;
the shipped pack is PP-OCR.
