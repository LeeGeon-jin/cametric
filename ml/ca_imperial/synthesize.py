#!/usr/bin/env python3
"""Synthesize CA imperial + metric-negative images (Fix1).

Randomized numbers/units/fonts/layouts. Imperial vs negative share many card
styles; metric hard-negatives on grocery-white cards force content learning.
Situation-family accents remain randomized so they are not a sole cue.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import random
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "ml" / "ca_imperial" / "data" / "synth"

CLASS_BY_SIT = {
    "C1": "price_lb",
    "C2": "recipe",
    "C3": "lumber",
    "C4": "package_net",
    "C5": "nutrition",
    "C6": "oven_f",
    "C7": "real_estate",
    "C8": "clearance",
    "C9": "scale",
    "C10": "psi",
    "C11": "height",
    "C12": "misc_imperial",
    "NEG": "metric_other",
}

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSans.ttf",
]


def font(size: int, rng: random.Random, bold: bool = True) -> ImageFont.ImageFont:
    paths = [p for p in FONT_CANDIDATES if os.path.isfile(p)]
    if bold:
        paths = [p for p in paths if "Bold" in p] + paths
    rng.shuffle(paths)
    for path in paths:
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
        from io import BytesIO

        buf = BytesIO()
        img.save(buf, format="JPEG", quality=rng.randint(35, 85))
        buf.seek(0)
        img = Image.open(buf).convert("RGB")
    if rng.random() < 0.25:
        dx = rng.randint(-8, 8)
        dy = rng.randint(-6, 6)
        img = img.transform(
            img.size,
            Image.AFFINE,
            (1, rng.uniform(-0.04, 0.04), dx, rng.uniform(-0.03, 0.03), 1, dy),
            fillcolor=(30, 30, 30),
        )
    return img


def sample_imperial(rng: random.Random) -> tuple[str, str]:
    sid = rng.choice([k for k in CLASS_BY_SIT if k != "NEG"])
    if sid == "C1":
        a = rng.choice(["0.79", "1.29", "2.99", "3,99", "4.49", "5.99", "12.49", "79¢"])
        b = rng.choice(["1.74", "2.84", "6.59", "8,80", "9.90"])
        if a.endswith("¢"):
            text = rng.choice([f"{a}/lb", f"{a}/lb\n{b} $/kg"])
        else:
            text = rng.choice(
                [f"{a} $/lb\n{b} $/kg", f"Prix {a} $/lb", f"${a}/lb", f"{a}/lb · {b}/kg"]
            )
        return sid, text
    if sid == "C2":
        return sid, rng.choice(
            [
                "1½ cups flour",
                "¾ tsp salt",
                "2 tbsp butter",
                "1¾ cups sugar",
                f"Bake {rng.choice([325, 350, 375, 400])}°F {rng.randint(10, 45)} min",
                "½ cup milk",
                f"{rng.randint(2, 8)} oz chocolate",
                "Preheat oven to 375°F",
                "1/2 cup sugar",
            ]
        )
    if sid == "C3":
        return sid, rng.choice(["2x4", "2×4 SPF", "2x6 × 8'", '2" x 4"', "SPF 2x4 STUD", "2 x 4 in", "2×6"])
    if sid == "C4":
        return sid, rng.choice(
            [
                "Net Wt 454 g (16 oz)",
                "540 mL / 19 fl oz",
                "398 mL (14 fl oz)",
                "Net 12 oz (340 g)",
                "680 mL / 24 fl oz",
                f"{rng.randint(200, 900)} mL / {rng.randint(8, 32)} fl oz",
            ]
        )
    if sid == "C5":
        return sid, rng.choice(
            [
                "Nutrition Facts\nValeur nutritive\nPer 1 cup (250 mL)",
                "Serving Size 1/2 cup (125 mL)",
                "Per 2 tbsp (30 mL)\nCalories 120",
                "Nutrition Facts / Valeur nutritive\nPer 1 oz (28 g)",
                "Per ½ cup (125 mL)",
            ]
        )
    if sid == "C6":
        t = rng.choice([300, 325, 350, 375, 400, 425, 450])
        return sid, rng.choice([f"{t}°F", f"OVEN {t}°F", f"Bake {t} °F", f"BROIL {t}°F"])
    if sid == "C7":
        return sid, rng.choice(
            [
                f"{rng.randint(600, 2200):,} sq ft",
                f"Condo {rng.randint(500, 1200)} sq. ft.",
                f"Lot {rng.choice([40, 50, 60])} ft × {rng.choice([100, 120, 150])} ft",
                f"Ceiling {rng.choice([8, 9, 10])} ft",
                "Living 22' × 14'",
            ]
        )
    if sid == "C8":
        return sid, rng.choice(
            [
                "CLEARANCE 12'6\"",
                "MAX HEIGHT 13'2\"",
                "12' 6\"",
                "LOW CLEARANCE 11'4\"",
                f"{rng.randint(8, 14)}'{rng.randint(0, 11)}\"",
            ]
        )
    if sid == "C9":
        return sid, rng.choice(
            [
                f"{rng.uniform(100, 220):.1f} lb",
                f"{rng.randint(1, 20)} lb {rng.randint(0, 15)} oz",
                f"WEIGHT {rng.uniform(5, 30):.1f} lb",
            ]
        )
    if sid == "C10":
        p = rng.choice([28, 30, 32, 35, 36, 40])
        return sid, rng.choice([f"{p} PSI", f"Max {p} psi", f"Tire {p} PSI", f"Inflate to {p} psi"])
    if sid == "C11":
        return sid, rng.choice(
            [
                "6'2\"",
                "5′10″",
                "HEIGHT 5' 8\"",
                "72 in",
                "Tape: 1 in marks",
                f"{rng.randint(5, 6)}'{rng.randint(0, 11)}\"",
            ]
        )
    return sid, rng.choice(
        [
            "Net 16 fl oz / 473 mL",
            "2,99 $/lb · 6,59 $/kg",
            "Limit 5 lb",
            "1 pinte (946 mL)",
            "Board 8 ft",
        ]
    )


def sample_negative(rng: random.Random) -> tuple[str, str, str]:
    """Return (sid, text, style) where style ∈ {road, panel, white_hard}."""
    style = rng.choices(["road", "panel", "white_hard"], weights=[0.40, 0.30, 0.30])[0]
    if style == "white_hard":
        # Same grocery-white family as imperial — content must decide
        text = rng.choice(
            [
                "Prix 3,99 $/kg",
                "Net wt 500 g",
                "Milk 1 L",
                "Lait 2 L",
                "Diesel 1,59 $/L",
                "22°C",
                "TEMP 20 C",
                "OPEN 9–5",
                "Welcome to Ontario",
                "Welcome to Canada",
                "Bienvenue au Québec",
                "Recycle / Recycler",
            ]
        )
    elif style == "road":
        text = rng.choice(
            [
                "MAXIMUM 80 km/h",
                "100 km",
                "EXIT 2 km",
                "Vent 30 km/h",
                "Welcome to Ontario",
                "Welcome to Canada",
            ]
        )
    else:
        text = rng.choice(
            [
                "22°C",
                "Diesel 1,59 $/L",
                "Lait 2 L",
                "Milk 1 L",
                "Bienvenue au Québec",
                "Parking P1",
                "Washrooms / Toilettes",
            ]
        )
    return "NEG", text, style


def draw_card(w: int, h: int, text: str, rng: random.Random, imperial: bool, style: str = "") -> Image.Image:
    img = bg(w, h, rng)
    draw = ImageDraw.Draw(img)
    margin = rng.randint(18, 40)
    card = [margin, margin, w - margin, h - margin]

    # Shared grocery-white family used for BOTH imperial and white_hard metric
    grocery_fills = [(255, 255, 255), (252, 252, 245), (255, 248, 240), (248, 248, 248)]

    if imperial or style == "white_hard":
        fill = rng.choice(grocery_fills)
        outline = (20, 20, 20)
        color = (10, 10, 10)
        # Mild situation accents (randomized; also applied rarely to hard-neg so not a sole cue)
        if imperial and rng.random() < 0.55:
            if "$/lb" in text or "¢/lb" in text:
                fill = (255, 255, 255)
            elif "Nutrition" in text or "Valeur" in text:
                fill = (255, 255, 255)
            elif "PSI" in text.upper() or "psi" in text:
                fill = (240, 240, 245)
            elif "°F" in text:
                fill = (30, 30, 35)
                color = (240, 240, 240)
            elif "CLEARANCE" in text:
                fill = (250, 220, 60)
        if style == "white_hard" and rng.random() < 0.2:
            # Occasional accent on hard-neg too — breaks color⇒label shortcut
            fill = rng.choice([(250, 220, 60), (240, 240, 245), (30, 30, 35)])
            color = (10, 10, 10) if fill[0] > 100 else (240, 240, 240)
        draw.rounded_rectangle(card, radius=rng.randint(4, 16), fill=fill, outline=outline, width=2)
        if ("$/lb" in text or "¢/lb" in text) and rng.random() < 0.5:
            draw.rectangle([margin, margin, w - margin, margin + 10], fill=(200, 30, 30))
        elif style == "white_hard" and rng.random() < 0.25:
            draw.rectangle([margin, margin, w - margin, margin + 10], fill=(200, 30, 30))
    elif style == "road" and ("km/h" in text or "MAXIMUM" in text or "Welcome" in text):
        fill = (255, 255, 255)
        outline = (180, 20, 20)
        color = (10, 10, 10)
        draw.rounded_rectangle(card, radius=rng.randint(4, 16), fill=fill, outline=outline, width=2)
        if "km/h" in text or "MAXIMUM" in text:
            cx, cy = w // 2, h // 2
            r = min(w, h) // 2 - margin
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(200, 20, 20), width=18)
    else:
        if "km" in text and "$" not in text:
            fill, outline, color = (40, 120, 70), (255, 255, 255), (255, 255, 255)
        elif "°C" in text or "Vent" in text:
            fill, outline, color = (30, 90, 180), (255, 255, 255), (255, 255, 255)
        elif "$/L" in text or "Lait" in text or "Milk" in text or "Diesel" in text:
            fill, outline, color = (255, 250, 230), (80, 60, 20), (40, 30, 10)
        else:
            fill = rng.choice([(220, 235, 255), (230, 255, 230), (40, 40, 50)])
            outline = (20, 20, 20)
            color = (10, 10, 10) if fill[0] > 100 else (230, 230, 230)
        draw.rounded_rectangle(card, radius=rng.randint(4, 16), fill=fill, outline=outline, width=2)

    lines = text.split("\n")
    size = rng.randint(22, 42) if len(text) < 40 else rng.randint(16, 28)
    f = font(size, rng, bold=True)
    y = margin + rng.randint(16, 40)
    align = rng.choice(["center", "center", "left"])
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=f)
        tw = bbox[2] - bbox[0]
        x = ((w - tw) // 2 + rng.randint(-8, 8)) if align == "center" else (margin + rng.randint(8, 28))
        draw.text((x, y), line, font=f, fill=color)
        y += size + rng.randint(6, 14)
        if y > h - margin - 20:
            break
    return degrade(img, rng)


def make_one(idx: int, imperial: bool, rng: random.Random) -> dict:
    w = rng.choice([320, 384, 416, 480, 512])
    h = rng.choice([320, 384, 416, 480])
    style = ""
    if imperial:
        sid, text = sample_imperial(rng)
    else:
        sid, text, style = sample_negative(rng)
    img = draw_card(w, h, text, rng, imperial=imperial, style=style)
    bucket = (idx * 2654435761) % 100
    if bucket < 70:
        split = "train"
    elif bucket < 85:
        split = "val"
    else:
        split = "test"
    cls = CLASS_BY_SIT[sid]
    sub = OUT / split / cls
    sub.mkdir(parents=True, exist_ok=True)
    name = f"{'imp' if imperial else 'neg'}_{idx:05d}_{sid}.jpg"
    path = sub / name
    img.save(path, quality=rng.randint(70, 92))
    return {
        "path": str(path.relative_to(ROOT)),
        "split": split,
        "imperial": imperial,
        "situation": sid,
        "class": cls,
        "gt_text": text,
        "source": "synth",
        "licence": "generated",
        "source_url": "",
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n-imperial", type=int, default=1400)
    ap.add_argument("--n-negative", type=int, default=900)
    ap.add_argument("--seed", type=int, default=27)
    args = ap.parse_args()
    rng = random.Random(args.seed)
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    rows = []
    i = 0
    for _ in range(args.n_imperial):
        rows.append(make_one(i, True, rng))
        i += 1
    for _ in range(args.n_negative):
        rows.append(make_one(i, False, rng))
        i += 1
    with (OUT / "manifest.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(
            f,
            fieldnames=[
                "path",
                "split",
                "imperial",
                "situation",
                "class",
                "gt_text",
                "source",
                "licence",
                "source_url",
            ],
        )
        w.writeheader()
        w.writerows(rows)
    summary = {
        "n": len(rows),
        "by_split": {s: sum(1 for r in rows if r["split"] == s) for s in ("train", "val", "test")},
        "imperial": sum(1 for r in rows if r["imperial"]),
        "negative": sum(1 for r in rows if not r["imperial"]),
        "classes": sorted({r["class"] for r in rows}),
    }
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
