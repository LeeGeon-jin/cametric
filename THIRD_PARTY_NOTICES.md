# Third-party notices — CA imperial recognition pack

CAMetric is a free / non-commercial web app. Training downloads may include NC and other web photos; **every downloaded image is logged** with `source_url` + `licence` (`unknown` if none) so a later commercial build can exclude rows.

## Runtime (shipped)

| Component | Path | Licence |
| --- | --- | --- |
| ONNX Runtime Web 1.20.1 | `vendor/onnxruntime-web/` | MIT — see `vendor/onnxruntime-web/LICENSE` |
| CA imperial ONNX classifier | `assets/ca-imperial/ca_imperial_clf.onnx` | Generated weights from synthetic + logged downloads (this project) |

The optional CA pack is **lazy / on-demand** (CacheFirst via Service Worker). Packaged transfer size (gzipped ORT wasm + model + manifests) is recorded in `assets/ca-imperial/pack-size.json` and targeted at **≤ ~10 MB**.

## Training downloads (logged)

See **`assets/ca-imperial/ATTRIBUTIONS.csv`** for every download:

- `source_url` + `licence` (required; `unknown` only if Commons had none)
- `situation` (C1–C12 data priority) + `class` (model label)
- `split` (train/val/test)
- `notes` (incl. attribution corrections)
- `download_ok`

Synthetic images are generated in-repo (`ml/ca_imperial/synthesize.py`) and marked `licence=generated` in the synth manifest (not shipped).

**Attribution fixes (Fix1):** Canadian canned dual-label photo → **CC BY-SA 4.0** (was 3.0); tire pressure gauge → **Public domain** (was unknown).

## ShareAlike reminder

Several Commons downloads use **CC BY-SA**. For redistribution of those **images** themselves, follow ShareAlike. The trained classifier weights are a separate binary artifact; keep the attribution CSV with the project.
