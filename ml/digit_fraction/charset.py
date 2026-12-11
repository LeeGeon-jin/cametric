"""Shared charset for digit/fraction slot reader."""
from __future__ import annotations

# Index 0 is pad/blank. Keep stable — bundled in assets/digit-fraction/charset.json
# Prefer ASCII primes; vulgar fractions that DejaVu can render.
CHARS = "0123456789½¼¾⅓⅔⅛/'\". ,x-"

BLANK = 0
CHAR_TO_IDX = {c: i + 1 for i, c in enumerate(CHARS)}
IDX_TO_CHAR = {i + 1: c for i, c in enumerate(CHARS)}
NUM_CLASSES = len(CHARS) + 1  # + blank


def normalize_label(text: str) -> str:
    """Map typographic primes/dashes into the charset."""
    t = (
        str(text)
        .replace("′", "'")
        .replace("″", '"')
        .replace("“", '"')
        .replace("”", '"')
        .replace("‘", "'")
        .replace("’", "'")
        .replace("×", "x")
        .replace("–", "-")
        .replace("—", "-")
        .replace(" ", "")
    )
    return "".join(ch for ch in t if ch in CHAR_TO_IDX)


def encode_label(text: str) -> list[int]:
    text = normalize_label(text)
    return [CHAR_TO_IDX[c] for c in text if c in CHAR_TO_IDX]


def decode_slots(indices) -> str:
    chars: list[str] = []
    for i in indices:
        i = int(i)
        if i == BLANK:
            break
        ch = IDX_TO_CHAR.get(i)
        if ch is not None:
            chars.append(ch)
    return "".join(chars)


def charset_json() -> dict:
    return {
        "blank": BLANK,
        "chars": CHARS,
        "num_classes": NUM_CLASSES,
        "max_len": 8,
        "decoder": "fixed_slots_stop_on_blank",
        "notes": "blank/pad=0; indices 1..N map to chars; stop at first blank",
    }
