#!/usr/bin/env python3
"""Download many digit/fraction/red-circle photos; log every source_url + licence."""
from __future__ import annotations

import csv
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "ml" / "digit_fraction" / "data" / "download"
ROI = OUT / "rois"
ATTR = ROOT / "assets" / "digit-fraction" / "ATTRIBUTIONS.csv"
UA = "CAMetricDigitFractionTrainer/0.1 (non-commercial PWA training; contact cametric)"
API = "https://commons.wikimedia.org/w/api.php"

# Seed queries covering fractions, primes/height, red-circle digits, price numerals
QUERIES = [
    ("UK 30 mph speed limit red circle", "red_circle", "30"),
    ("UK 20 mph speed limit sign", "red_circle", "20"),
    ("UK 40 mph speed limit sign", "red_circle", "40"),
    ("UK 50 mph speed limit sign", "red_circle", "50"),
    ("5 mph speed limit round sign", "red_circle", "5"),
    ("speed limit 10 mph sign", "red_circle", "10"),
    ("United Kingdom 30mph speed limit", "red_circle", "30"),
    ("20 mph zone sign UK", "red_circle", "20"),
    ("measuring cup fraction", "fraction", ""),
    ("measuring spoons cup tablespoon", "fraction", ""),
    ("half cup measuring", "fraction", "½"),
    ("recipe card cups flour", "fraction", ""),
    ("nutrition facts 1/2 cup", "fraction", ""),
    ("vulgar fraction typography", "fraction", ""),
    ("low clearance feet inches sign", "height", ""),
    ("clearance 8ft height sign", "height", ""),
    ("tape measure inches feet", "height", ""),
    ("height chart feet inches", "height", ""),
    ("grocery price tag dollars", "price", ""),
    ("price per pound label", "price", ""),
    ("imperial recipe 1½ cups", "fraction", "1½"),
    ("¾ cup sugar recipe", "fraction", "¾"),
]

# Hand-curated Commons FilePaths (any licence OK; logged)
CURATED = [
    {
        "id": "commons-uk-traffic-670",
        "source_url": "https://commons.wikimedia.org/wiki/File:UK_traffic_sign_670.svg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/UK_traffic_sign_670.svg",
        "licence": "OGL-UK / Crown copyright (traffic signs)",
        "kind": "red_circle",
        "gt_text": "30",
        "notes": "UK 30 mph roundel SVG",
    },
    {
        "id": "commons-tape-measure",
        "source_url": "https://commons.wikimedia.org/wiki/File:Tape_measure.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Tape_measure.jpg",
        "licence": "CC-BY-SA-3.0",
        "kind": "height",
        "gt_text": "",
        "notes": "Inch tape measure",
    },
    {
        "id": "commons-measuring-tape-inch-cm",
        "source_url": "https://commons.wikimedia.org/wiki/File:Measuring_Tape_Inch%2BCM.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Measuring_Tape_Inch+CM.jpg",
        "licence": "Public domain",
        "kind": "height",
        "gt_text": "",
        "notes": "Measuring tape inch+cm",
    },
    {
        "id": "commons-low-clearance-8ft11in",
        "source_url": "https://commons.wikimedia.org/wiki/File:Low_clearance_8ft11in.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Low_clearance_8ft11in.jpg",
        "licence": "CC-BY-SA-4.0",
        "kind": "height",
        "gt_text": "8'11\"",
        "notes": "Clearance ft-in sign",
    },
    {
        "id": "commons-nutritionfacts",
        "source_url": "https://commons.wikimedia.org/wiki/File:NutritionFactsValeurNutritive.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/NutritionFactsValeurNutritive.jpg",
        "licence": "CC-BY-SA-4.0",
        "kind": "fraction",
        "gt_text": "",
        "notes": "Nutrition facts with cup fractions",
    },
    {
        "id": "commons-ca-cans-dual",
        "source_url": "https://commons.wikimedia.org/wiki/File:Canadian_canned_food_labels_showing_imperial_and_metric_units_of_measurement.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Canadian_canned_food_labels_showing_imperial_and_metric_units_of_measurement.jpg",
        "licence": "CC-BY-SA-3.0",
        "kind": "price",
        "gt_text": "",
        "notes": "Canadian dual unit cans",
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
            return True, data, f"http_{resp.status}_bytes_{len(data)}"
    except Exception as e:  # noqa: BLE001
        return False, b"", str(e)


def guess_gt_from_title(title: str, fallback: str) -> str:
    t = title.lower()
    import re

    m = re.search(r"\b(\d{1,3})\s*mph\b", t)
    if m:
        return m.group(1)
    m = re.search(r"\b(\d{1,3})\s*speed\b", t)
    if m:
        return m.group(1)
    for n in ("50", "40", "30", "20", "15", "10", "5", "60", "70", "45"):
        if re.search(rf"\b{n}\b", t):
            return n
    if "½" in title or "1/2" in t or "half cup" in t:
        return fallback or "½"
    if "¾" in title or "3/4" in t:
        return fallback or "¾"
    if "¼" in title or "1/4" in t:
        return fallback or "¼"
    return fallback or ""


def search_commons(limit_per_q: int = 12) -> list[dict]:
    found = []
    seen = set()
    for q, kind, gt in QUERIES:
        try:
            data = api_get(
                {
                    "action": "query",
                    "list": "search",
                    "srsearch": q,
                    "srnamespace": 6,
                    "srlimit": limit_per_q,
                }
            )
        except Exception as e:  # noqa: BLE001
            print("search fail", q, e)
            time.sleep(1)
            continue
        time.sleep(0.35)
        for hit in data.get("query", {}).get("search", []):
            title = hit["title"]
            if title in seen:
                continue
            seen.add(title)
            try:
                info = api_get(
                    {
                        "action": "query",
                        "titles": title,
                        "prop": "imageinfo",
                        "iiprop": "url|size|mime|extmetadata",
                        "iiurlwidth": 1280,
                    }
                )
            except Exception as e:  # noqa: BLE001
                print("info fail", title, e)
                time.sleep(1)
                continue
            time.sleep(0.25)
            pages = info.get("query", {}).get("pages", {})
            for p in pages.values():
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
                        "gt_text": guess_gt_from_title(title, gt),
                    }
                )
    return found


def raster_roundel_30(dest: Path) -> None:
    from PIL import Image, ImageDraw, ImageFont

    img = Image.new("RGB", (256, 256), (255, 255, 255))
    d = ImageDraw.Draw(img)
    d.ellipse([16, 16, 240, 240], outline=(200, 0, 0), width=18)
    try:
        f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 110)
    except OSError:
        f = ImageFont.load_default()
    d.text((128, 128), "30", fill=(0, 0, 0), font=f, anchor="mm")
    img.save(dest)


def make_roi(src: Path, dest: Path, kind: str) -> bool:
    from PIL import Image

    try:
        img = Image.open(src).convert("RGB")
    except Exception:
        return False
    w, h = img.size
    if kind == "red_circle":
        side = int(min(w, h) * 0.55)
        l = (w - side) // 2
        t = (h - side) // 2
        crop = img.crop((l, t, l + side, t + side))
    elif kind == "height":
        side_w = int(w * 0.55)
        side_h = int(h * 0.35)
        l = (w - side_w) // 2
        t = (h - side_h) // 2
        crop = img.crop((l, t, l + side_w, t + side_h))
    else:
        side_w = int(w * 0.5)
        side_h = int(h * 0.35)
        l = (w - side_w) // 2
        t = max(0, int(h * 0.2))
        crop = img.crop((l, t, l + side_w, min(h, t + side_h)))
    crop.save(dest)
    return True


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    ROI.mkdir(parents=True, exist_ok=True)
    ATTR.parent.mkdir(parents=True, exist_ok=True)
    rows: list[dict] = []

    # Curated direct downloads
    for item in CURATED:
        ext = ".svg" if item["file_url"].lower().endswith(".svg") else ".jpg"
        if "FilePath/" in item["file_url"]:
            leaf = item["file_url"].rsplit("/", 1)[-1]
            if "." in leaf:
                ext = "." + leaf.rsplit(".", 1)[-1].split("%")[0].lower()
                if len(ext) > 5:
                    ext = ".jpg"
        dest = OUT / f"{item['id']}{ext}"
        ok, data, note = fetch_bytes(item["file_url"])
        if ok:
            dest.write_bytes(data)
        time.sleep(0.3)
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
            }
        )
        print(("OK" if ok else "FAIL"), item["id"], note)

    # API search bulk
    found = search_commons(limit_per_q=10)
    print("api candidates", len(found))
    for i, item in enumerate(found):
        sid = f"commons-api-{i:03d}-{item['kind']}"
        ext = ".jpg"
        ul = item["url"].lower()
        if ".png" in ul:
            ext = ".png"
        elif ".gif" in ul:
            ext = ".gif"
        elif ".webp" in ul:
            ext = ".webp"
        dest = OUT / f"{sid}{ext}"
        ok, data, note = fetch_bytes(item["url"])
        if ok:
            dest.write_bytes(data)
        time.sleep(0.28)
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
            }
        )
        print(("OK" if ok else "FAIL"), sid, item["title"][:50], note)

    # Rasterize UK 30 SVG intent for training
    png = OUT / "commons-uk-30mph-roundel-png.png"
    raster_roundel_30(png)
    rows.append(
        {
            "id": "commons-uk-30mph-roundel-png",
            "source_url": "https://commons.wikimedia.org/wiki/File:UK_traffic_sign_670.svg",
            "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/UK_traffic_sign_670.svg",
            "licence": "OGL-UK / Crown copyright; locally rasterized for training",
            "kind": "red_circle",
            "gt_text": "30",
            "download_ok": "1",
            "path": str(png.relative_to(ROOT)),
            "notes": "PNG raster of UK 30 roundel",
        }
    )

    # ROI crops for rows with GT
    extra = []
    for r in rows:
        if r.get("download_ok") != "1" or not r.get("path") or not r.get("gt_text"):
            continue
        src = ROOT / r["path"]
        if not src.is_file() or src.suffix.lower() == ".svg":
            continue
        dest = ROI / f"{r['id']}-roi.png"
        if make_roi(src, dest, r.get("kind") or "mixed"):
            extra.append(
                {
                    "id": f"{r['id']}-roi",
                    "source_url": r["source_url"],
                    "file_url": r.get("file_url") or "",
                    "licence": r["licence"],
                    "kind": r["kind"],
                    "gt_text": r["gt_text"],
                    "download_ok": "1",
                    "path": str(dest.relative_to(ROOT)),
                    "notes": "center crop ROI for digit-head holdout; same licence as parent",
                }
            )
    rows.extend(extra)

    with ATTR.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(
            f,
            fieldnames=[
                "id",
                "source_url",
                "file_url",
                "licence",
                "kind",
                "gt_text",
                "download_ok",
                "path",
                "notes",
            ],
        )
        w.writeheader()
        w.writerows(rows)
    ok_n = sum(1 for r in rows if r["download_ok"] == "1")
    gt_n = sum(1 for r in rows if r["download_ok"] == "1" and r.get("gt_text"))
    print(f"ATTRIBUTIONS → {ATTR} ok={ok_n}/{len(rows)} with_gt={gt_n}")


if __name__ == "__main__":
    main()
