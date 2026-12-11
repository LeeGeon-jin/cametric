# US/CA/UK measure head (numbers + units)

Separate on-demand pack for **US + CA + UK** (not inside the CA imperial pack).

Reads **numbers and units** that appear: `0–9`, fractions, primes, plus unit words
(`lb` `oz` `cups` `ft` `in` `mph` `°F` `psi` `LIMIT` …).

- Elsewhere → Tesseract only  
- Model fail / empty / very low conf → **Tesseract + uncertain**  
- Conflict with Tesseract → **model wins + uncertain**

```bash
python3 ml/digit_fraction/synthesize.py
python3 ml/digit_fraction/download_images.py   # logs every source_url + licence
python3 ml/digit_fraction/train_export.py      # writes assets/digit-fraction/
```

Downloads: any licence OK; every row logged in `assets/digit-fraction/ATTRIBUTIONS.csv`.
