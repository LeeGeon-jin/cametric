#!/usr/bin/env python3
"""Append more Commons photos into existing real/ manifest (no wipe)."""
from __future__ import annotations

import csv
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

from download_images import (
    MANIFEST,
    OUT,
    ROOT,
    SIT_CLASS,
    assign_split,
    commons_search,
    http_bytes,
    save_row,
)

# Extra queries — Canada / bilingual / imperial situations + metric negatives
EXTRA = {
    "C1": [
        "price per pound grocery",
        "beef $/lb supermarket",
        "chicken price lb tag",
        "produce price per lb",
        "Canada grocery flyer lb",
        "deli price per pound",
        "99¢/lb",
        "meat counter price lb",
    ],
    "C2": [
        "measuring cups baking",
        "recipe 2 cups sugar",
        "tablespoon teaspoon recipe",
        "American cookbook cups",
        "baking instructions cups flour",
        "pancake recipe cups",
        "cookie recipe tbsp",
        "cake recipe cups butter",
    ],
    "C3": [
        "2x4 lumber stack",
        "construction stud SPF",
        "softwood lumber stamp",
        "dimensional lumber yard",
        "2x6 lumber",
        "framing lumber 2x4",
        "plywood sheet lumber",
        "Home Depot lumber 2x4",
    ],
    "C4": [
        "Net Wt oz canned food",
        "fl oz bottle label",
        "soup can 10.5 oz",
        "Canadian bilingual label oz",
        "juice carton fl oz",
        "condensed soup net weight",
        "tomato paste can oz",
        "beans can net wt",
    ],
    "C5": [
        "Nutrition Facts serving cup",
        "Valeur nutritive bilingual",
        "Canadian food label nutrition",
        "nutrition facts 1/2 cup",
        "serving size tbsp nutrition",
        "cereal nutrition facts cup",
        "yogurt nutrition facts",
        "nutrition label per oz",
    ],
    "C6": [
        "oven dial Fahrenheit",
        "stove oven °F knob",
        "bake 350 F recipe",
        "kitchen range Fahrenheit",
        "toaster oven temperature F",
        "oven temperature control",
        "gas oven Fahrenheit",
        "convection oven °F",
    ],
    "C7": [
        "floor plan sq ft",
        "MLS listing square feet",
        "apartment floorplan feet",
        "house listing sq.ft.",
        "architectural plan feet",
        "condo brochure sq ft",
        "room dimensions feet",
        "lot size feet Canada",
    ],
    "C8": [
        "low bridge clearance feet",
        "parking height restriction feet",
        "overhead clearance sign",
        "max height 13 feet",
        "truck clearance feet inches",
        "garage clearance feet",
        "bridge strike clearance",
        "vertical clearance sign",
    ],
    "C9": [
        "bathroom scale display lb",
        "analog bathroom scale pounds",
        "kitchen food scale oz",
        "digital body scale lb",
        "postage scale pounds",
        "hanging scale lb",
        "baby scale pounds",
        "spring scale lb",
    ],
    "C10": [
        "tire sidewall PSI",
        "car door tire pressure placard",
        "bike tire PSI",
        "tire inflator PSI gauge",
        "TPMS PSI",
        "recommended pressure PSI",
        "tire pressure sticker",
        "air compressor PSI",
    ],
    "C11": [
        "tape measure inches feet",
        "height rod feet inches",
        "door frame feet",
        "measuring stick inches",
        "ruler inches",
        "carpenter square inches",
        "yardstick feet",
        "growth chart feet",
    ],
    "C12": [
        "imperial units label",
        "pint bottle imperial",
        "quart milk imperial",
        "board foot lumber",
        "fluid ounce medicine",
        "gallon paint can US",
        "inch mark packaging",
        "dual unit package Canada",
    ],
    "NEG": [
        "Welcome to British Columbia sign",
        "Welcome to Alberta highway",
        "Bienvenue Québec autoroute",
        "Canada speed limit km/h sign",
        "maximum km/h road Canada",
        "gas station litre price Canada",
        "Celsius temperature Canada",
        "Canadian milk carton litres",
        "EXIT km Canada highway",
        "Ottawa road sign km",
        "Toronto street sign metric",
        "metric only Canadian packaging grams",
    ],
}


def load_existing() -> tuple[list[dict], set[str], int]:
    rows: list[dict] = []
    seen: set[str] = set()
    if MANIFEST.exists():
        with MANIFEST.open(encoding="utf-8") as f:
            for row in csv.DictReader(f):
                rows.append(row)
                if row.get("source_url"):
                    seen.add(row["source_url"])
    idx = len(rows)
    return rows, seen, idx


def main() -> None:
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("--per-query", type=int, default=10)
    ap.add_argument("--max-per-sit", type=int, default=40)
    ap.add_argument("--sleep", type=float, default=0.3)
    ap.add_argument("--target-new", type=int, default=400)
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    rows, seen, idx = load_existing()
    start_n = len(rows)
    added = 0

    for sit, queries in EXTRA.items():
        have = sum(1 for r in rows if r.get("situation") == sit)
        print(f"=== {sit} have={have} target+={args.max_per_sit}")
        got = 0
        for q in queries:
            if got >= args.max_per_sit or added >= args.target_new:
                break
            hits = commons_search(q, limit=args.per_query)
            for hit in hits:
                if got >= args.max_per_sit or added >= args.target_new:
                    break
                if hit["source_url"] in seen:
                    continue
                try:
                    blob = http_bytes(hit["direct"])
                    if len(blob) < 2000:
                        continue
                    save_row(rows, sit, hit, blob, idx)
                    seen.add(hit["source_url"])
                    got += 1
                    idx += 1
                    added += 1
                    print(sit, got, hit["title"][:55], hit["licence"])
                except Exception as e:
                    print("fail", hit["title"][:40], e)
                time.sleep(args.sleep)
            time.sleep(args.sleep)

    fields = [
        "path",
        "split",
        "imperial",
        "situation",
        "class",
        "gt_text",
        "source",
        "licence",
        "source_url",
        "title",
        "note",
    ]
    with MANIFEST.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in fields})

    by_sit = {}
    for r in rows:
        by_sit[r["situation"]] = by_sit.get(r["situation"], 0) + 1
    summary = {
        "n_before": start_n,
        "n_after": len(rows),
        "added": added,
        "by_situation": by_sit,
        "by_split": {s: sum(1 for r in rows if r.get("split") == s) for s in ("train", "val", "test")},
        "missing_licence": sum(1 for r in rows if not r.get("licence")),
        "missing_url": sum(1 for r in rows if not r.get("source_url")),
    }
    (OUT / "expand_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
