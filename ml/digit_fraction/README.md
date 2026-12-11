# Digit / fraction pack (training)

Separate on-demand pack for **US + CA + UK** (not inside the CA imperial pack).

Chars: `0–9`, vulgar fractions, slash `1/2`, primes `′″'"`, `.` `,`, red-circle digits.

```bash
python3 ml/digit_fraction/synthesize.py
python3 ml/digit_fraction/download_images.py   # logs every source_url + licence
python3 ml/digit_fraction/train_export.py      # writes assets/digit-fraction/
```

Downloads: any licence OK; every row logged in `assets/digit-fraction/ATTRIBUTIONS.csv`.
