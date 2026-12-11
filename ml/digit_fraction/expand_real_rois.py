#!/usr/bin/env python3
"""
Expand real measure photos + tight GT ROIs for usable real-photo holdout.

- Commons API search for labeled measure scenes
- Tight interior crops (red-circle digits / text bands)
- Split real ROIs into train (~75%) vs holdout (~25%) by id hash
- Log every source_url + licence into ATTRIBUTIONS.csv
"""
from __future__ import annotations

import csv
import hashlib
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "ml" / "digit_fraction" / "data" / "download"
ROI = OUT / "rois_v2"
ATTR = ROOT / "assets" / "digit-fraction" / "ATTRIBUTIONS.csv"
UA = "CAMetricDigitFractionTrainer/0.2 (non-commercial PWA training; contact cametric)"
API = "https://commons.wikimedia.org/w/api.php"

QUERIES = [
    ("UK traffic sign 30 mph roundel", "red_circle", "30"),
    ("UK 20 mph speed limit round sign", "red_circle", "20"),
    ("UK 40 mph speed limit sign", "red_circle", "40"),
    ("UK 50 mph speed limit sign", "red_circle", "50"),
    ("5 mph speed limit sign round", "red_circle", "5"),
    ("United Kingdom 30mph speed limit reminder", "red_circle", "30"),
    ("20 mph zone sign UK red", "red_circle", "20"),
    ("nutrition facts 1/2 cup serving", "fraction", "1/2 cup"),
    ("measuring cup 1 cup marking", "fraction", "1 cup"),
    ("half cup measuring cup", "fraction", "½ cup"),
    ("¾ cup measuring", "fraction", "¾ cup"),
    ("tape measure inches feet", "height", ""),
    ("low clearance feet inches", "height", ""),
    ("tire pressure PSI gauge", "psi", ""),
    ("oven 350 degrees Fahrenheit dial", "oven", "350°F"),
    ("price per pound grocery tag", "price", ""),
    ("2x4 lumber stamp SPF", "lumber", "2x4"),
]

# Hand-verified Commons files with known GT (any licence OK)
CURATED = [
    {
        "id": "curated-uk-670-svg",
        "source_url": "https://commons.wikimedia.org/wiki/File:UK_traffic_sign_670.svg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/UK_traffic_sign_670.svg",
        "licence": "OGL-UK / Crown copyright (traffic signs)",
        "kind": "red_circle",
        "gt_text": "30",
        "notes": "UK 30 roundel SVG — rasterize locally",
    },
    {
        "id": "curated-low-clearance-8ft11in",
        "source_url": "https://commons.wikimedia.org/wiki/File:Low_clearance_8ft11in.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Low_clearance_8ft11in.jpg",
        "licence": "CC-BY-SA-4.0",
        "kind": "height",
        "gt_text": "8'11\"",
        "notes": "Clearance ft-in",
    },
    {
        "id": "curated-nutritionfacts",
        "source_url": "https://commons.wikimedia.org/wiki/File:NutritionFactsValeurNutritive.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/NutritionFactsValeurNutritive.jpg",
        "licence": "CC-BY-SA-4.0",
        "kind": "fraction",
        "gt_text": "",
        "notes": "Nutrition facts — ROI only if GT set later",
    },
]


def api_get(params: dict) -> dict:
    params = {**params, "format": "json"}
    url = API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode())


def fetch_bytes(url: str) -> tuple[bool, bytes, str]:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = resp.read()
            if len(data) < 400:
                return False, b"", f"too_small:{len(data)}"
            return True, data, f"bytes_{len(data)}"
    except Exception as e:  # noqa: BLE001
        return False, b"", str(e)


def guess_gt(title: str, fallback: str) -> str:
    t = title.lower()
    m = re.search(r"\b(\d{1,3})\s*mph\b", t)
    if m:
        return m.group(1)
    for n in ("80", "70", "60", "55", "50", "45", "40", "35", "30", "25", "20", "15", "10", "5"):
        if re.search(rf"\b{n}\b", t) and ("mph" in t or "speed" in t or "limit" in t):
            return n
    if "2x4" in t or "2×4" in title:
        return "2x4"
    if "350" in t and ("oven" in t or "fahrenheit" in t or "°f" in t or "degree" in t):
        return "350°F"
    if "half cup" in t or "½ cup" in title:
        return "½ cup"
    if "1/2 cup" in t:
        return "1/2 cup"
    if "¾" in title or "3/4 cup" in t:
        return "¾ cup"
    return fallback or ""


def raster_roundel(digit: str, dest: Path) -> None:
    img = Image.new("RGB", (256, 256), (255, 255, 255))
    d = ImageDraw.Draw(img)
    d.ellipse([12, 12, 244, 244], outline=(200, 0, 0), width=16)
    try:
        f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 100 if len(digit) < 3 else 72)
    except OSError:
        f = ImageFont.load_default()
    d.text((128, 128), digit, fill=(0, 0, 0), font=f, anchor="mm")
    img.save(dest)


def tight_red_interior(img: Image.Image) -> Image.Image:
    """Crop pale center of roundel; boost contrast — closer to synth."""
    w, h = img.size
    side = int(min(w, h) * 0.42)
    l = (w - side) // 2
    t = (h - side) // 2
    crop = img.crop((l, t, l + side, t + side)).convert("RGB")
    # Whitish background pad
    out = Image.new("RGB", (side + 16, side + 16), (255, 255, 255))
    out.paste(crop, (8, 8))
    g = ImageOps.grayscale(out)
    g = ImageOps.autocontrast(g)
    g = ImageEnhance.Contrast(g).enhance(1.4)
    return g.convert("RGB")


def tight_text_band(img: Image.Image, kind: str) -> Image.Image:
    w, h = img.size
    if kind == "height":
        box = (int(w * 0.15), int(h * 0.25), int(w * 0.85), int(h * 0.65))
    elif kind in {"fraction", "recipe", "price"}:
        box = (int(w * 0.1), int(h * 0.15), int(w * 0.9), int(h * 0.55))
    else:
        box = (int(w * 0.2), int(h * 0.3), int(w * 0.8), int(h * 0.7))
    crop = img.crop(box).convert("RGB")
    g = ImageOps.grayscale(crop)
    g = ImageOps.autocontrast(g)
    return g.convert("RGB")


def split_for(parent_id: str) -> str:
    """Image-level split: all ROIs from one photo stay together (no near-dupe leak)."""
    h = int(hashlib.md5(parent_id.encode()).hexdigest()[:8], 16)
    return "holdout" if (h % 100) < 25 else "train"


def load_existing() -> list[dict]:
    if not ATTR.is_file():
        return []
    with ATTR.open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    ROI.mkdir(parents=True, exist_ok=True)
    rows = load_existing()
    seen_ids = {r["id"] for r in rows}

    # Curated
    for item in CURATED:
        if item["id"] in seen_ids:
            continue
        ext = ".svg" if item["file_url"].endswith(".svg") else ".jpg"
        dest = OUT / f"{item['id']}{ext}"
        ok, data, note = fetch_bytes(item["file_url"])
        if ok:
            dest.write_bytes(data)
        time.sleep(0.4)
        rows.append(
            {
                "id": item["id"],
                "source_url": item["source_url"],
                "file_url": item["file_url"],
                "licence": item["licence"],
                "kind": item["kind"],
                "gt_text": item.get("gt_text") or "",
                "download_ok": "1" if ok else "0",
                "path": str(dest.relative_to(ROOT)) if ok else "",
                "notes": f"{item.get('notes','')} | {note}",
                "split": "",
            }
        )
        seen_ids.add(item["id"])
        print(("OK" if ok else "FAIL"), item["id"], note)

    # Raster known roundels locally — train-only templates (never holdout)
    for digit in ("5", "10", "20", "30", "40", "50", "60", "70"):
        rid = f"raster-roundel-{digit}"
        if rid in seen_ids:
            continue
        dest = OUT / f"{rid}.png"
        raster_roundel(digit, dest)
        rows.append(
            {
                "id": rid,
                "source_url": "https://commons.wikimedia.org/wiki/File:UK_traffic_sign_670.svg",
                "file_url": "local-raster",
                "licence": "OGL-UK derived local raster for training",
                "kind": "red_circle",
                "gt_text": digit,
                "download_ok": "1",
                "path": str(dest.relative_to(ROOT)),
                "notes": "clean local raster roundel; train_only",
                "split": "train",
            }
        )
        seen_ids.add(rid)

    # API bulk
    found = []
    seen_titles = set()
    for q, kind, gt in QUERIES:
        try:
            data = api_get(
                {
                    "action": "query",
                    "list": "search",
                    "srsearch": q,
                    "srnamespace": 6,
                    "srlimit": 12,
                }
            )
        except Exception as e:  # noqa: BLE001
            print("search fail", q, e)
            time.sleep(1.2)
            continue
        time.sleep(0.45)
        for hit in data.get("query", {}).get("search", []):
            title = hit["title"]
            if title in seen_titles:
                continue
            seen_titles.add(title)
            try:
                info = api_get(
                    {
                        "action": "query",
                        "titles": title,
                        "prop": "imageinfo",
                        "iiprop": "url|mime|extmetadata",
                        "iiurlwidth": 1280,
                    }
                )
            except Exception as e:  # noqa: BLE001
                print("info fail", title[:40], e)
                time.sleep(1.0)
                continue
            time.sleep(0.35)
            for p in (info.get("query") or {}).get("pages", {}).values():
                ii = (p.get("imageinfo") or [None])[0]
                if not ii:
                    continue
                mime = ii.get("mime") or ""
                if not mime.startswith("image/") or "svg" in mime:
                    continue
                url = ii.get("thumburl") or ii.get("url")
                if not url:
                    continue
                meta = ii.get("extmetadata") or {}
                lic = (
                    (meta.get("LicenseShortName") or {}).get("value")
                    or (meta.get("License") or {}).get("value")
                    or "unknown"
                )
                found.append(
                    {
                        "title": title,
                        "url": url,
                        "page": "https://commons.wikimedia.org/wiki/"
                        + urllib.parse.quote(title.replace(" ", "_")),
                        "licence": lic,
                        "kind": kind,
                        "gt_text": guess_gt(title, gt),
                    }
                )

    print("api candidates", len(found))
    for i, item in enumerate(found):
        sid = f"expand-api-{i:03d}-{item['kind']}"
        if sid in seen_ids:
            continue
        ext = ".jpg"
        ul = item["url"].lower()
        if ".png" in ul:
            ext = ".png"
        elif ".webp" in ul:
            ext = ".webp"
        dest = OUT / f"{sid}{ext}"
        ok, data, note = fetch_bytes(item["url"])
        if ok:
            dest.write_bytes(data)
        time.sleep(0.4)
        rows.append(
            {
                "id": sid,
                "source_url": item["page"],
                "file_url": item["url"],
                "licence": item["licence"],
                "kind": item["kind"],
                "gt_text": item["gt_text"],
                "download_ok": "1" if ok else "0",
                "path": str(dest.relative_to(ROOT)) if ok else "",
                "notes": note,
                "split": "",
            }
        )
        seen_ids.add(sid)
        print(("OK" if ok else "FAIL"), sid, item["title"][:48], item["gt_text"], note)

    # Build tight ROIs with GT + train/holdout split
    extra = []
    for r in list(rows):
        if r.get("download_ok") != "1" or not r.get("path") or not r.get("gt_text"):
            continue
        if "-roi" in r["id"] or r["id"].endswith("-roiv2"):
            continue
        src = ROOT / r["path"]
        if not src.is_file() or src.suffix.lower() == ".svg":
            # SVG: already have rasters
            continue
        try:
            img = Image.open(src).convert("RGB")
        except Exception:
            continue
        kind = r.get("kind") or "mixed"
        if kind == "red_circle":
            crop = tight_red_interior(img)
        else:
            crop = tight_text_band(img, kind)
        # Mild variants for train domain coverage
        variants = [("base", crop)]
        if kind == "red_circle":
            blur = crop.filter(ImageFilter.GaussianBlur(0.8))
            variants.append(("blur", blur))
            dark = ImageEnhance.Brightness(crop).enhance(0.85)
            variants.append(("dim", dark))

        parent = r["id"]
        # Local raster templates stay train-only
        if parent.startswith("raster-roundel-") or "train_only" in (r.get("notes") or ""):
            spl = "train"
        else:
            spl = split_for(parent)
        for tag, im in variants:
            # Holdout photos: base crop only (no augs that would leak into train)
            if spl == "holdout" and tag != "base":
                continue
            rid = f"{parent}-roiv2-{tag}"
            if rid in seen_ids:
                # Re-assign split on rebuild of attributions
                continue
            dest = ROI / f"{rid}.png"
            im.save(dest)
            extra.append(
                {
                    "id": rid,
                    "source_url": r["source_url"],
                    "file_url": r.get("file_url") or "",
                    "licence": r["licence"],
                    "kind": kind,
                    "gt_text": r["gt_text"],
                    "download_ok": "1",
                    "path": str(dest.relative_to(ROOT)),
                    "notes": f"tight ROI v2 ({tag}); parent={parent}; split={spl}; image_disjoint",
                    "split": spl,
                }
            )
            seen_ids.add(rid)
            print("ROI", rid, r["gt_text"], spl, im.size)

    rows.extend(extra)

    # Normalize fieldnames
    fields = [
        "id",
        "source_url",
        "file_url",
        "licence",
        "kind",
        "gt_text",
        "download_ok",
        "path",
        "notes",
        "split",
    ]
    with ATTR.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            r.setdefault("split", "")
            w.writerow({k: r.get(k, "") for k in fields})

    ok_n = sum(1 for r in rows if r.get("download_ok") == "1")
    roi_hold = sum(1 for r in rows if r.get("split") == "holdout" and "-roiv2-" in r.get("id", ""))
    roi_train = sum(1 for r in rows if r.get("split") == "train" and "-roiv2-" in r.get("id", ""))
    print(f"ATTRIBUTIONS ok={ok_n} rows={len(rows)} roiv2_train={roi_train} roiv2_holdout={roi_hold}")


if __name__ == "__main__":
    main()
