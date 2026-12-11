#!/usr/bin/env python3
"""Download Canada-relevant imperial photos; log source_url + licence for every file."""
from __future__ import annotations

import csv
import json
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "ml" / "ca_imperial" / "data" / "download"
ATTR = ROOT / "assets" / "ca-imperial" / "ATTRIBUTIONS.csv"
UA = "CAMetricImperialTrainer/0.1 (non-commercial PWA training; contact cametric)"

# Curated list with verified Commons titles (API-checked). NC OK; every row logged.
DOWNLOADS = [
    {
        "id": "commons-ca-cans-dual",
        "source_url": "https://commons.wikimedia.org/wiki/File:Canadian_canned_food_labels_showing_imperial_and_metric_units_of_measurement.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Canadian_canned_food_labels_showing_imperial_and_metric_units_of_measurement.jpg",
        "licence": "CC-BY-SA-3.0",
        "situation": "C4",
        "hand_check_oz": True,
        "notes": "Dual imperial+metric can labels (Canada); oz/fl oz on-pack hand-checked",
    },
    {
        "id": "commons-nutritionfacts-valeurnutritive",
        "source_url": "https://commons.wikimedia.org/wiki/File:NutritionFactsValeurNutritive.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/NutritionFactsValeurNutritive.jpg",
        "licence": "CC-BY-SA-4.0",
        "situation": "C5",
        "hand_check_oz": False,
        "notes": "NutritionFactsValeurNutritive bilingual table",
    },
    {
        "id": "commons-tape-measure",
        "source_url": "https://commons.wikimedia.org/wiki/File:Tape_measure.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Tape_measure.jpg",
        "licence": "CC-BY-SA-3.0",
        "situation": "C11",
        "hand_check_oz": False,
        "notes": "Inch tape measure",
    },
    {
        "id": "commons-measuring-tape-inch-cm",
        "source_url": "https://commons.wikimedia.org/wiki/File:Measuring_Tape_Inch%2BCM.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Measuring_Tape_Inch+CM.jpg",
        "licence": "Public domain",
        "situation": "C11",
        "hand_check_oz": False,
        "notes": "Measuring tape inch+cm",
    },
    {
        "id": "commons-low-clearance-8ft11in",
        "source_url": "https://commons.wikimedia.org/wiki/File:Low_clearance_8ft11in.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Low_clearance_8ft11in.jpg",
        "licence": "CC-BY-SA-4.0",
        "situation": "C8",
        "hand_check_oz": False,
        "notes": "Clearance ft-in sign",
    },
    {
        "id": "commons-caution-low-clearance",
        "source_url": "https://commons.wikimedia.org/wiki/File:CAUTION_LOW_CLEARANCE_sign,_Huntington_Station.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/CAUTION_LOW_CLEARANCE_sign,_Huntington_Station.jpg",
        "licence": "CC-BY-SA-4.0",
        "situation": "C8",
        "hand_check_oz": False,
        "notes": "CAUTION LOW CLEARANCE sign",
    },
    {
        "id": "commons-tire-gauge",
        "source_url": "https://commons.wikimedia.org/wiki/File:Tire_pressure_gauge.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Tire_pressure_gauge.jpg",
        "licence": "unknown",
        "situation": "C10",
        "hand_check_oz": False,
        "notes": "Tire pressure gauge (psi)",
    },
    {
        "id": "commons-bathroom-scale",
        "source_url": "https://commons.wikimedia.org/wiki/File:Dirty_digital_bathroom_scale.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Dirty_digital_bathroom_scale.jpg",
        "licence": "CC-BY-SA-4.0",
        "situation": "C9",
        "hand_check_oz": False,
        "notes": "Digital bathroom scale",
    },
    {
        "id": "commons-dretec-scale",
        "source_url": "https://commons.wikimedia.org/wiki/File:Dretec_digital_bathroom_scale_BS-164.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Dretec_digital_bathroom_scale_BS-164.jpg",
        "licence": "CC-BY-SA-4.0",
        "situation": "C9",
        "hand_check_oz": False,
        "notes": "Dretec digital scale",
    },
    {
        "id": "commons-wow-price-tag",
        "source_url": "https://commons.wikimedia.org/wiki/File:%22wow%22_price_tag.jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/%22wow%22_price_tag.jpg",
        "licence": "CC-BY-4.0",
        "situation": "C1",
        "hand_check_oz": False,
        "notes": "Grocery-style price tag photo",
    },
    {
        "id": "commons-floor-plan",
        "source_url": "https://commons.wikimedia.org/wiki/File:Floor_plan.gif",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Floor_plan.gif",
        "licence": "Public domain",
        "situation": "C7",
        "hand_check_oz": False,
        "notes": "Sample floor plan (sq ft style)",
    },
    {
        "id": "commons-inch-tape-cropped",
        "source_url": "https://commons.wikimedia.org/wiki/File:Inch_tape_(cropped).jpg",
        "file_url": "https://commons.wikimedia.org/wiki/Special:FilePath/Inch_tape_(cropped).jpg",
        "licence": "Public domain",
        "situation": "C11",
        "hand_check_oz": False,
        "notes": "Inch tape cropped",
    },
]


def fetch(url: str, dest: Path, timeout: int = 60) -> tuple[bool, str]:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = resp.read()
            final = resp.geturl()
            ctype = resp.headers.get("Content-Type", "")
        if not data or len(data) < 400:
            return False, "too_small"
        if "html" in ctype.lower():
            if data[:3] != b"\xff\xd8\xff" and data[:8] != b"\x89PNG\r\n\x1a\n" and data[:6] not in (
                b"GIF87a",
                b"GIF89a",
            ):
                return False, f"not_image:{ctype}"
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        return True, final
    except Exception as e:  # noqa: BLE001
        return False, str(e)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    ATTR.parent.mkdir(parents=True, exist_ok=True)
    rows = []
    for item in DOWNLOADS:
        # keep original extension when possible
        ext = ".gif" if item["file_url"].lower().endswith(".gif") else ".jpg"
        dest = OUT / f"{item['id']}{ext}"
        ok, info = fetch(item["file_url"], dest)
        time.sleep(0.35)
        row = {
            "id": item["id"],
            "path": str(dest.relative_to(ROOT)) if ok else "",
            "source_url": item["source_url"],
            "file_url": item["file_url"],
            "final_url": info if ok else "",
            "licence": item["licence"] if ok else "unknown",
            "situation": item["situation"],
            "hand_check_oz": item["hand_check_oz"],
            "oz_on_pack": (
                "yes"
                if ok and item["hand_check_oz"]
                else ("n/a" if not item["hand_check_oz"] else "failed")
            ),
            "notes": item["notes"],
            "download_ok": ok,
            "error": "" if ok else info,
        }
        rows.append(row)
        print(("OK" if ok else "FAIL"), item["id"], (info if ok else info)[:100])

    fields = [
        "id",
        "path",
        "source_url",
        "file_url",
        "final_url",
        "licence",
        "situation",
        "hand_check_oz",
        "oz_on_pack",
        "notes",
        "download_ok",
        "error",
    ]
    with ATTR.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)
    (OUT / "ATTRIBUTIONS.csv").write_text(ATTR.read_text(encoding="utf-8"), encoding="utf-8")
    summary = {
        "attempted": len(rows),
        "ok": sum(1 for r in rows if r["download_ok"]),
        "failed": sum(1 for r in rows if not r["download_ok"]),
        "attributions": str(ATTR.relative_to(ROOT)),
    }
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
