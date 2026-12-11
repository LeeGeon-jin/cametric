#!/usr/bin/env python3
"""Synthesize Canada imperial-unit label images (C1–C12). Commercial-safe procedural art."""
from __future__ import annotations

import argparse
import csv
import json
import math
import os
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "ml" / "ca_imperial" / "data" / "synth"

# Situation codes are data priorities, not model class IDs.
SITUATIONS = {
    "C1": "grocery_dual_price",
    "C2": "recipe",
    "C3": "lumber",
    "C4": "package_net",
    "C5": "nutrition_facts",
    "C6": "oven_dial",
    "C7": "real_estate",
    "C8": "clearance",
    "C9": "scale",
    "C10": "psi",
    "C11": "tape_height",
    "C12": "misc_dual",
}

# Negatives: metric-only / skip list (speed, distance, weather, fuel, milk) + clutter
NEGATIVE_TEXTS = [
    "MAXIMUM 80 km/h",
    "100 km",
    "22°C",
    "Diesel 1,59 $/L",
    "Lait 2 L",
    "Milk 1 L",
    "EXIT 2 km",
    "Vent 30 km/h",
    "Prix 3,99 $/kg",
    "Net wt 500 g",
]

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
]


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    prefer = [p for p in FONT_CANDIDATES if ("Bold" in p) == bold or not bold]
    for path in prefer + FONT_CANDIDATES:
        if os.path.isfile(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return ImageFont.load_default()


def bg(w: int, h: int, rng: random.Random) -> Image.Image:
    c1 = tuple(rng.randint(180, 255) for _ in range(3))
    c2 = tuple(rng.randint(140, 230) for _ in range(3))
    img = Image.new("RGB", (w, h), c1)
    draw = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        col = tuple(int(c1[i] * (1 - t) + c2[i] * t) for i in range(3))
        draw.line([(0, y), (w, y)], fill=col)
    # subtle noise
    px = img.load()
    for _ in range(w * h // 40):
        x, y = rng.randint(0, w - 1), rng.randint(0, h - 1)
        n = rng.randint(-18, 18)
        r, g, b = px[x, y]
        px[x, y] = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)))
    return img


def degrade(img: Image.Image, rng: random.Random) -> Image.Image:
    if rng.random() < 0.45:
        img = img.filter(ImageFilter.GaussianBlur(radius=rng.uniform(0.4, 1.8)))
    if rng.random() < 0.35:
        # mild JPEG-like compression
        from io import BytesIO

        buf = BytesIO()
        q = rng.randint(35, 85)
        img.save(buf, format="JPEG", quality=q)
        buf.seek(0)
        img = Image.open(buf).convert("RGB")
    if rng.random() < 0.25:
        # slight perspective via affine
        w, h = img.size
        dx = rng.randint(-8, 8)
        dy = rng.randint(-6, 6)
        img = img.transform(
            img.size,
            Image.AFFINE,
            (1, rng.uniform(-0.04, 0.04), dx, rng.uniform(-0.03, 0.03), 1, dy),
            fillcolor=(30, 30, 30),
        )
    return img


def imperial_sample(rng: random.Random) -> tuple[str, str, str]:
    """Return (situation_id, gt_text, expected_unit_hint)."""
    sid = rng.choice(list(SITUATIONS.keys()))
    if sid == "C1":
        price = rng.choice(["2.99", "3,99", "4.49", "1.79", "0.99", "5,49"])
        kg = rng.choice(["6.59", "8,80", "9.90", "3.95"])
        if rng.random() < 0.5:
            text = f"{price} $/lb\n{kg} $/kg"
        else:
            text = f"Prix {price} $/lb\n{kg} $/kg"
        return sid, text, "lb"
    if sid == "C2":
        text = rng.choice(
            [
                "1½ cups flour",
                "¾ tsp salt",
                "2 tbsp butter",
                "1¾ cups sugar",
                "Bake 350°F 20 min",
                "½ cup milk",
                "3 oz chocolate",
                "Preheat oven to 375°F",
            ]
        )
        return sid, text, "recipe"
    if sid == "C3":
        text = rng.choice(["2x4", "2×4 SPF", "2x6 × 8'", '2" x 4"', "SPF 2x4 STUD"])
        return sid, text, "lumber"
    if sid == "C4":
        text = rng.choice(
            [
                "Net Wt 454 g (16 oz)",
                "540 mL / 19 fl oz",
                "398 mL (14 fl oz)",
                "Net 12 oz (340 g)",
                "680 mL / 24 fl oz",
            ]
        )
        return sid, text, "oz"
    if sid == "C5":
        text = rng.choice(
            [
                "Nutrition Facts\nValeur nutritive\nPer 1 cup (250 mL)",
                "Serving Size 1/2 cup (125 mL)",
                "Per 2 tbsp (30 mL)\nCalories 120",
                "Nutrition Facts / Valeur nutritive\nPer 1 oz (28 g)",
            ]
        )
        return sid, text, "nutrition"
    if sid == "C6":
        text = rng.choice(["350°F", "OVEN 400°F", "Bake 375 °F", "BROIL 450°F"])
        return sid, text, "fahrenheit"
    if sid == "C7":
        text = rng.choice(
            [
                "1,250 sq ft",
                "Condo 850 sq. ft.",
                "Lot 50 ft × 120 ft",
                "Ceiling 9 ft",
                "Living 22' × 14'",
            ]
        )
        return sid, text, "sqft"
    if sid == "C8":
        text = rng.choice(["CLEARANCE 12'6\"", "MAX HEIGHT 13'2\"", "12' 6\"", "LOW CLEARANCE 11'4\""])
        return sid, text, "ftin"
    if sid == "C9":
        text = rng.choice(["162.4 lb", "5 lb 3 oz", "WEIGHT 12.0 lb", "0 lb 0.0 oz"])
        return sid, text, "lb"
    if sid == "C10":
        text = rng.choice(["32 PSI", "Max 35 psi", "Tire 30 PSI", "Inflate to 36 psi"])
        return sid, text, "psi"
    if sid == "C11":
        text = rng.choice(["6'2\"", "5′10″", "HEIGHT 5' 8\"", "72 in", "Tape: 1 in marks"])
        return sid, text, "height"
    # C12
    text = rng.choice(
        [
            "Net 16 fl oz / 473 mL",
            "2,99 $/lb · 6,59 $/kg",
            "Limit 5 lb",
            "1 pinte (946 mL)",
            "Board 8 ft",
        ]
    )
    return sid, text, "misc"


def draw_card(w: int, h: int, text: str, rng: random.Random, imperial: bool) -> Image.Image:
    img = bg(w, h, rng)
    draw = ImageDraw.Draw(img)
    margin = rng.randint(18, 40)
    card = [margin, margin, w - margin, h - margin]
    # Visually distinct families so the net learns content, not "white rectangle"
    if imperial:
        fill = rng.choice([(255, 255, 255), (252, 252, 245), (255, 248, 240), (248, 248, 248)])
        outline = (20, 20, 20)
        color = (10, 10, 10)
        if "$/lb" in text:
            fill = (255, 255, 255)
        elif "Nutrition" in text or "Valeur" in text:
            fill = (255, 255, 255)
            outline = (0, 0, 0)
        elif "PSI" in text.upper() or "psi" in text:
            fill = (240, 240, 245)
        elif "°F" in text:
            fill = (30, 30, 35)
            color = (240, 240, 240)
        elif "CLEARANCE" in text or "'" in text and '"' in text.replace("″", '"'):
            fill = (250, 220, 60)
            color = (10, 10, 10)
    else:
        # Metric-skip / negative: road signs, blue panels, green exit — not grocery white cards
        if "km/h" in text or "MAXIMUM" in text:
            fill = (255, 255, 255)
            outline = (180, 20, 20)
            color = (10, 10, 10)
            # red ring cue
            cx, cy = w // 2, h // 2
            r = min(w, h) // 2 - margin
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(200, 20, 20), width=18)
        elif "km" in text and "$" not in text:
            fill = (40, 120, 70)
            outline = (255, 255, 255)
            color = (255, 255, 255)
        elif "°C" in text or "Vent" in text:
            fill = (30, 90, 180)
            outline = (255, 255, 255)
            color = (255, 255, 255)
        elif "$/L" in text or "Lait" in text or "Milk" in text or "Diesel" in text:
            fill = (255, 250, 230)
            outline = (80, 60, 20)
            color = (40, 30, 10)
        else:
            fill = rng.choice([(220, 235, 255), (230, 255, 230), (40, 40, 50)])
            outline = (20, 20, 20)
            color = (10, 10, 10) if fill[0] > 100 else (230, 230, 230)
    draw.rounded_rectangle(card, radius=rng.randint(4, 16), fill=fill, outline=outline, width=2)
    lines = text.split("\n")
    size = rng.randint(22, 42) if len(text) < 40 else rng.randint(16, 28)
    f = font(size, bold=True)
    y = margin + rng.randint(16, 40)
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=f)
        tw = bbox[2] - bbox[0]
        x = (w - tw) // 2 + rng.randint(-8, 8)
        draw.text((x, y), line, font=f, fill=color)
        y += size + rng.randint(6, 14)
        if y > h - margin - 20:
            break
    if imperial and "$/lb" in text and rng.random() < 0.7:
        draw.rectangle([margin, margin, w - margin, margin + 10], fill=(200, 30, 30))
    return degrade(img, rng)


def make_one(idx: int, imperial: bool, rng: random.Random, out_dir: Path) -> dict:
    w = rng.choice([320, 384, 416, 480])
    h = rng.choice([320, 384, 416, 480])
    if imperial:
        sid, text, hint = imperial_sample(rng)
    else:
        sid, text, hint = "NEG", rng.choice(NEGATIVE_TEXTS), "metric_skip"
    img = draw_card(w, h, text, rng, imperial=imperial)
    split = "train" if rng.random() < 0.85 else "holdout"
    sub = out_dir / split / ("imperial" if imperial else "negative")
    sub.mkdir(parents=True, exist_ok=True)
    name = f"{'imp' if imperial else 'neg'}_{idx:05d}_{sid}.jpg"
    path = sub / name
    img.save(path, quality=rng.randint(70, 92))
    return {
        "path": str(path.relative_to(ROOT)),
        "split": split,
        "imperial": imperial,
        "situation": sid,
        "gt_text": text,
        "hint": hint,
        "source": "synth",
        "licence": "generated-CC0-equivalent",
        "source_url": "",
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n-imperial", type=int, default=900)
    ap.add_argument("--n-negative", type=int, default=450)
    ap.add_argument("--seed", type=int, default=27)
    args = ap.parse_args()
    rng = random.Random(args.seed)
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []
    i = 0
    for _ in range(args.n_imperial):
        rows.append(make_one(i, True, rng, OUT))
        i += 1
    for _ in range(args.n_negative):
        rows.append(make_one(i, False, rng, OUT))
        i += 1
    meta = OUT / "manifest.csv"
    with meta.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(
            f,
            fieldnames=[
                "path",
                "split",
                "imperial",
                "situation",
                "gt_text",
                "hint",
                "source",
                "licence",
                "source_url",
            ],
        )
        w.writeheader()
        w.writerows(rows)
    summary = {
        "n": len(rows),
        "imperial": sum(1 for r in rows if r["imperial"]),
        "negative": sum(1 for r in rows if not r["imperial"]),
        "holdout": sum(1 for r in rows if r["split"] == "holdout"),
        "situations": sorted({r["situation"] for r in rows if r["imperial"]}),
    }
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
