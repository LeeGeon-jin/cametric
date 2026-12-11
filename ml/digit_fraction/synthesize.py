#!/usr/bin/env python3
"""Synthesize digit/fraction/prime/red-circle ROI images for slot training."""
from __future__ import annotations

import argparse
import csv
import os
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from charset import CHAR_TO_IDX, CHARS, normalize_label

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "ml" / "digit_fraction" / "data" / "synth"

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/croscore/Arimo-Bold.ttf",
    "/usr/share/fonts/truetype/croscore/Arimo-Regular.ttf",
]

FRACTIONS = list("½¼¾⅓⅔⅛")
DIGITS = list("0123456789")


def font(size: int, bold: bool = True) -> ImageFont.ImageFont:
    prefer = [p for p in FONT_CANDIDATES if ("Bold" in p) == bold or not bold]
    for path in prefer + FONT_CANDIDATES:
        if os.path.isfile(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return ImageFont.load_default()


def sample_label(rng: random.Random, kind: str) -> tuple[str, str]:
    if kind == "red_circle":
        n = rng.choice([5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 5, 20, 30])
        return str(n), kind
    if kind == "fraction":
        pick = rng.random()
        if pick < 0.35:
            return rng.choice(FRACTIONS), kind
        if pick < 0.7:
            return f"{rng.choice(DIGITS[1:])}{rng.choice(FRACTIONS)}", kind
        return f"{rng.choice(DIGITS[1:])}/{rng.choice(DIGITS[2:])}", kind
    if kind == "height":
        ft = rng.choice(DIGITS[4:8])
        inch = rng.randint(0, 11)
        return f"{ft}'{inch}\"", kind
    if kind == "price":
        return f"{rng.randint(0, 9)}.{rng.randint(0, 99):02d}", kind
    # mixed short
    return rng.choice(
        [
            f"{rng.randint(1, 9)}x{rng.randint(2, 8)}",
            f"{rng.randint(1, 9)}-{rng.randint(1, 9)}",
            f"{rng.randint(10, 99)}",
            f"{rng.choice(DIGITS)}{rng.choice(FRACTIONS)}",
        ]
    ), kind


def bg(w: int, h: int, rng: random.Random, red_circle: bool = False) -> Image.Image:
    if red_circle:
        img = Image.new("RGB", (w, h), (250, 250, 250))
        draw = ImageDraw.Draw(img)
        m = max(2, min(w, h) // 12)
        draw.ellipse([m, m, w - m - 1, h - m - 1], outline=(200, 20, 20), width=max(4, m))
        return img
    c1 = tuple(rng.randint(210, 255) for _ in range(3))
    img = Image.new("RGB", (w, h), c1)
    return img


def degrade(img: Image.Image, rng: random.Random) -> Image.Image:
    if rng.random() < 0.4:
        img = img.filter(ImageFilter.GaussianBlur(radius=rng.uniform(0.2, 1.2)))
    if rng.random() < 0.35:
        from io import BytesIO

        buf = BytesIO()
        img.save(buf, format="JPEG", quality=rng.randint(40, 90))
        buf.seek(0)
        img = Image.open(buf).convert("RGB")
    if rng.random() < 0.2:
        dx = rng.randint(-4, 4)
        dy = rng.randint(-3, 3)
        img = img.transform(
            img.size,
            Image.AFFINE,
            (1, rng.uniform(-0.03, 0.03), dx, rng.uniform(-0.03, 0.03), 1, dy),
            fillcolor=(40, 40, 40),
        )
    return img


def render_roi(text: str, kind: str, rng: random.Random) -> Image.Image:
    red = kind == "red_circle"
    w = rng.randint(100, 200)
    h = rng.randint(48, 88) if not red else rng.randint(90, 140)
    if red:
        w = h
    img = bg(w, h, rng, red_circle=red)
    draw = ImageDraw.Draw(img)
    fsize = rng.randint(26, 52) if not red else rng.randint(32, int(h * 0.5))
    fnt = font(fsize, bold=True)
    bbox = draw.textbbox((0, 0), text, font=fnt)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    while (tw > w * 0.8 or th > h * 0.72) and fsize > 14:
        fsize -= 2
        fnt = font(fsize, bold=True)
        bbox = draw.textbbox((0, 0), text, font=fnt)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = (w - tw) // 2 + rng.randint(-2, 2)
    y = (h - th) // 2 + rng.randint(-2, 2) - bbox[1]
    draw.text((x, y), text, fill=(15, 15, 15), font=fnt)
    return degrade(img, rng)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=5000)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    rng = random.Random(args.seed)
    OUT.mkdir(parents=True, exist_ok=True)
    for stale in OUT.glob("*.png"):
        stale.unlink()

    kinds = ["fraction", "height", "price", "red_circle", "mixed", "red_circle", "fraction"]
    rows = []
    for i in range(args.n):
        kind = kinds[i % len(kinds)]
        text, kind = sample_label(rng, kind)
        if i < len(CHARS):
            text = CHARS[i] if CHARS[i].strip() else "0"
            kind = "charset_cover"
        text = normalize_label(text) or "0"
        # Ensure encodable
        if any(c not in CHAR_TO_IDX for c in text):
            text = "0"
        img = render_roi(text, kind, rng)
        name = f"s{i:05d}.png"
        img.save(OUT / name)
        split = "holdout" if i >= int(args.n * 0.88) else "train"
        rows.append(
            {
                "path": f"ml/digit_fraction/data/synth/{name}",
                "split": split,
                "gt_text": text,
                "kind": kind,
                "source": "synth",
                "licence": "generated",
                "source_url": "",
            }
        )

    man = OUT / "manifest.csv"
    with man.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(
            f,
            fieldnames=["path", "split", "gt_text", "kind", "source", "licence", "source_url"],
        )
        w.writeheader()
        w.writerows(rows)
    print(f"wrote {len(rows)} → {OUT} holdout={sum(1 for r in rows if r['split']=='holdout')}")


if __name__ == "__main__":
    main()
