# Third-party notices — CA imperial recognition pack

CAMetric is a free / non-commercial web app. Training downloads may include NC and other web photos; **every downloaded image is logged** with `source_url` + `licence` (`unknown` if none) so a later commercial build can exclude rows.

## Runtime (shipped)

| Component | Path | Licence |
| --- | --- | --- |
| ONNX Runtime Web 1.20.1 | `vendor/onnxruntime-web/` | MIT — see `vendor/onnxruntime-web/LICENSE` |
| CA imperial ONNX classifier | `assets/ca-imperial/ca_imperial_clf.onnx` | Generated weights from synthetic + logged downloads (this project) |

The optional CA pack is **lazy / on-demand** (CacheFirst via Service Worker). Packaged transfer size (gzipped ORT wasm + model + manifests) is recorded in `assets/ca-imperial/pack-size.json` and targeted at **≤ ~10 MB**.

## Training downloads (logged)

See **`assets/ca-imperial/ATTRIBUTIONS.csv`** for every attempted download:

- `source_url`, `file_url`, `final_url`
- `licence` (or `unknown`)
- `situation` (C1–C12 data priority, not a model class id)
- `hand_check_oz` / `oz_on_pack` for package photos
- `download_ok` / `error`

Synthetic images are generated in-repo (`ml/ca_imperial/synthesize.py`) and marked `licence=generated-CC0-equivalent` in the synth manifest (not shipped).

## ShareAlike reminder

Several Commons downloads use **CC BY-SA**. For redistribution of those **images** themselves, follow ShareAlike. The trained classifier weights are a separate binary artifact; keep the attribution CSV with the project.
