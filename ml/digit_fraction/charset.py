"""Shared charset for US/CA/UK measure head (numbers + units)."""
from __future__ import annotations

# Index 0 is pad/blank. Letters cover unit words (lb, oz, cups, mph, LIMIT, …).
CHARS = (
    "0123456789"
    "½¼¾⅓⅔⅛"
    "/'\". ,x-°$"
    "abcdefghijklmnopqrstuvwxyz"
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
)

BLANK = 0
CHAR_TO_IDX = {c: i + 1 for i, c in enumerate(CHARS)}
IDX_TO_CHAR = {i + 1: c for i, c in enumerate(CHARS)}
NUM_CLASSES = len(CHARS) + 1
# Must match CNN width after pools (imgW=192 → /8 = 24) for ONNX-safe AvgPool
MAX_LEN = 24


def normalize_label(text: str) -> str:
    """Map typographic primes/dashes; keep letters for units; collapse spaces lightly."""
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
        .replace("\u00a0", " ")
    )
    # Keep single spaces between tokens; drop unknown glyphs
    out = []
    prev_space = False
    for ch in t:
        if ch in CHAR_TO_IDX:
            if ch == " ":
                if prev_space:
                    continue
                prev_space = True
            else:
                prev_space = False
            out.append(ch)
    return "".join(out).strip()


def encode_label(text: str) -> list[int]:
    text = normalize_label(text)
    return [CHAR_TO_IDX[c] for c in text if c in CHAR_TO_IDX][:MAX_LEN]


def decode_slots(indices) -> str:
    chars: list[str] = []
    for i in indices:
        i = int(i)
        if i == BLANK:
            break
        ch = IDX_TO_CHAR.get(i)
        if ch is not None:
            chars.append(ch)
    return "".join(chars).strip()


def charset_json() -> dict:
    return {
        "blank": BLANK,
        "chars": CHARS,
        "num_classes": NUM_CLASSES,
        "max_len": MAX_LEN,
        "decoder": "fixed_slots_stop_on_blank",
        "notes": "Measure head: numbers+units; blank/pad=0; stop at first blank",
    }
