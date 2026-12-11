# Canada imperial pack (training)

Situation codes **C1–C12** are data-collection priorities (see Project docs), **not** model class IDs.

```bash
python3 ml/ca_imperial/synthesize.py
python3 ml/ca_imperial/download_images.py   # logs every source_url + licence
python3 ml/ca_imperial/train_export.py      # writes assets/ca-imperial/
```

Downloads: any licence OK for this free app; every row logged in `assets/ca-imperial/ATTRIBUTIONS.csv`.
Skip CA speed / road distance / weather °C / fuel L / milk L.
