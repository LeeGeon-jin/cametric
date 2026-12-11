#!/usr/bin/env python3
"""Fill curated real set to ≥3000 with imperial-evidence filters; NEG≠C8 Canada road pool."""
from __future__ import annotations

import argparse
import csv
import json
import time
from collections import Counter

from curate_real import CANADA_ROAD_POOL, NEG_BAN, NEG_OK, keep_row
from download_images import MANIFEST, OUT, SIT_CLASS, http_bytes, save_row
from expand_downloads2 import load_rows
from expand_downloads3 import category_files_paged, search_files, write_manifest

TARGET = 3000
MIN_PER = 180

CATS = {
    "C1": [
        "Category:Price tags",
        "Category:Grocery stores in Canada",
        "Category:Supermarket aisles",
        "Category:Meat displays",
        "Category:Farmers' markets",
    ],
    "C2": [
        "Category:Measuring cups",
        "Category:Measuring spoons",
        "Category:Cookbooks",
        "Category:Baking",
        "Category:Home baking",
    ],
    "C3": [
        "Category:Dimensional lumber",
        "Category:Lumber",
        "Category:Timber",
        "Category:Carpentry",
        "Category:Softwood",
    ],
    "C4": [
        "Category:Food labels",
        "Category:Canned food",
        "Category:Food packaging",
        "Category:Soft drink cans",
        "Category:Beverage packaging",
    ],
    "C5": [
        "Category:Nutrition facts labels",
        "Category:Food labeling",
        "Category:Nutrition information",
    ],
    "C6": [
        "Category:Ovens",
        "Category:Electric ovens",
        "Category:Gas ovens",
        "Category:Kitchen ranges",
        "Category:Cooking appliances",
    ],
    "C7": [
        "Category:Floor plans",
        "Category:House plans",
        "Category:Architectural drawings",
        "Category:Floor plan images",
    ],
    "C8": [
        # Clearance-only — NOT "Road signs in Canada"
        "Category:Height limit signs",
        "Category:Clearance signs",
        "Category:Bridge signs",
    ],
    "C9": [
        "Category:Bathroom scales",
        "Category:Kitchen scales",
        "Category:Weighing scales",
        "Category:Digital scales",
    ],
    "C10": [
        "Category:Tire pressure gauges",
        "Category:Automobile tires",
        "Category:Pressure gauges",
    ],
    "C11": [
        "Category:Tape measures",
        "Category:Length measuring instruments",
        "Category:Rulers",
        "Category:Folding rules",
    ],
    "C12": [
        "Category:Imperial units",
        "Category:United States customary units",
        "Category:Bilingual signs in Canada",
        "Category:Conversion of units",
    ],
    "NEG": [
        # Welcome / metric / km/h only — NO Canada road-sign categories shared with C8
        "Category:Welcome signs in Canada",
        "Category:Metric units",
        "Category:Metrication in Canada",
        "Category:Celsius",
        "Category:SI units",
        "Category:Kilometre signs",
    ],
}

QUERIES = {
    "C1": [
        "grocery price tag $/lb",
        "meat price per pound tag",
        "99¢/lb produce",
        "supermarket shelf price lb Canada",
        "butcher price board pounds",
    ],
    "C2": [
        "measuring cups flour recipe",
        "1½ cups baking",
        "tablespoon teaspoon measuring",
        "cookbook cups measurement",
        "recipe card cups tbsp",
    ],
    "C3": [
        "2x4 lumber SPF stamp",
        "dimensional lumber 2x6",
        "wood stud grade stamp",
        "framing lumber stack 2x4",
        "SPF stud lumber",
    ],
    "C4": [
        "Net Wt oz canned food label",
        "fl oz bottle bilingual Canada",
        "soup can net weight oz g",
        "food package oz ml dual",
        "canned tuna net wt",
    ],
    "C5": [
        "Nutrition Facts label serving",
        "valeur nutritive Canada label",
        "NutritionFacts bilingual Canada",
        "cereal nutrition facts panel",
        "Daily Value nutrition label",
    ],
    "C6": [
        "oven dial Fahrenheit 350",
        "bake 375°F oven control",
        "gas oven Fahrenheit knobs",
        "electric oven display °F",
        "kitchen range Fahrenheit",
    ],
    "C7": [
        "house floor plan sq ft",
        "condo floor plan square feet",
        "architectural plan feet inches",
        "real estate floorplan living",
        "apartment floor plan sqft",
    ],
    "C8": [
        "low clearance 8 ft sign",
        "bridge clearance feet inches",
        "MAX HEIGHT clearance parking",
        "vertical clearance 14 6",
        "low bridge strike feet",
    ],
    "C9": [
        "digital bathroom scale lb",
        "kitchen scale ounces display",
        "weighing scale pounds",
        "bathroom scale lb kg",
        "postal scale weight lb",
    ],
    "C10": [
        "tire pressure gauge PSI",
        "tire sidewall PSI marking",
        "inflate PSI tire sticker",
        "Max Press PSI tire",
        "tire inflation PSI",
    ],
    "C11": [
        "tape measure inches feet",
        "steel measuring tape imperial",
        "ruler inches centimeters dual",
        "folding rule inches",
        "height measuring tape feet",
    ],
    "C12": [
        "dual unit oz ml label Canada",
        "imperial metric conversion packaging",
        "fl oz and ml bilingual bottle",
        "inches cm dual label",
        "US customary units food label",
    ],
    "NEG": [
        "Welcome to Ontario road sign",
        "Welcome to Canada bilingual sign",
        "km/h speed limit Canada",
        "Bienvenue au Québec welcome",
        "Celsius temperature display Canada",
        "metric speed limit kilometres",
        "Welcome British Columbia highway",
        "Alberta welcome kilometre sign",
    ],
}


def sit_counts(rows):
    return Counter(r["situation"] for r in rows)


def soft_target(target: int) -> int:
    return max(MIN_PER, (target + len(CATS) - 1) // len(CATS))


def needs(rows, sit, target):
    c = sit_counts(rows)
    n = c[sit]
    st = soft_target(target)
    if n < MIN_PER:
        return True
    min_c = min(c[s] for s in CATS)
    if n >= st and min_c < st - 20:
        return False
    if n >= int(st * 1.4):
        return False
    return len(rows) < target or n < st


def hit_ok(sit: str, hit: dict) -> bool:
    probe = {
        "situation": sit,
        "title": hit.get("title", ""),
        "source_url": hit.get("source_url", ""),
        "note": "",
        "path": "",
        "licence": hit.get("licence", ""),
    }
    ok, _ = keep_row(probe)
    if not ok:
        return False
    text = f"{hit.get('title','')} {hit.get('source_url','')}"
    if sit == "NEG" and (NEG_BAN.search(text) or CANADA_ROAD_POOL.search(text)):
        if not re_welcome(text):
            return False
    if sit == "C8" and CANADA_ROAD_POOL.search(text):
        return False
    return True


def re_welcome(text: str) -> bool:
    import re

    return bool(re.search(r"welcome|bienvenue|km/?h", text, re.I))


def try_save(rows, seen, idx, sit, hit, sleep):
    if hit["source_url"] in seen:
        return idx, False
    if not hit.get("licence"):
        return idx, False
    if not hit_ok(sit, hit):
        return idx, False
    try:
        blob = http_bytes(hit["direct"])
        if len(blob) < 1500:
            return idx, False
        save_row(rows, sit, hit, blob, idx)
        # Re-check after save (title-based)
        ok, reason = keep_row(rows[-1])
        if not ok:
            rows.pop()
            return idx, False
        seen.add(hit["source_url"])
        return idx + 1, True
    except Exception as e:
        if "429" in str(e):
            time.sleep(12)
        time.sleep(max(1.0, sleep))
        return idx, False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--target", type=int, default=TARGET)
    ap.add_argument("--max-new", type=int, default=3500)
    ap.add_argument("--sleep", type=float, default=1.0)
    args = ap.parse_args()

    import re as _re

    def path_idx(r: dict) -> int:
        m = _re.search(r"_(\d{4})_", r.get("path", ""))
        return int(m.group(1)) + 1 if m else 0

    rows, seen, idx = load_rows()
    # Drop non-curated leftovers that fail keep_row
    filtered = []
    for r in rows:
        ok, _ = keep_row(r)
        if ok:
            filtered.append(r)
        else:
            seen.discard(r.get("source_url"))
    rows = filtered
    idx = max(idx, max((path_idx(r) for r in rows), default=0))
    added = 0
    print("start_curated", len(rows), dict(sorted(sit_counts(rows).items())))

    while added < args.max_new and (
        len(rows) < args.target or any(sit_counts(rows)[s] < MIN_PER for s in CATS)
    ):
        order = sorted(CATS.keys(), key=lambda s: sit_counts(rows)[s])
        progressed = False
        for sit in order:
            if added >= args.max_new or not needs(rows, sit, args.target):
                continue
            for cat in CATS[sit]:
                if added >= args.max_new or not needs(rows, sit, args.target):
                    break
                try:
                    hits = category_files_paged(cat, limit=100)
                except Exception as e:
                    print("cat fail", cat, e)
                    time.sleep(8)
                    continue
                got = 0
                for hit in hits:
                    if got >= 30 or added >= args.max_new or not needs(rows, sit, args.target):
                        break
                    idx, ok = try_save(rows, seen, idx, sit, hit, args.sleep)
                    if ok:
                        added += 1
                        got += 1
                        progressed = True
                        if added % 25 == 0:
                            print("progress", len(rows), added, sit, dict(sorted(sit_counts(rows).items())))
                            write_manifest(rows)
                    time.sleep(args.sleep)
                time.sleep(1.2)
            for q in QUERIES.get(sit, []):
                if added >= args.max_new or not needs(rows, sit, args.target):
                    break
                try:
                    hits = search_files(q, limit=40)
                except Exception as e:
                    print("search fail", q, e)
                    time.sleep(6)
                    continue
                got = 0
                for hit in hits:
                    if got >= 18 or added >= args.max_new or not needs(rows, sit, args.target):
                        break
                    idx, ok = try_save(rows, seen, idx, sit, hit, args.sleep)
                    if ok:
                        added += 1
                        got += 1
                        progressed = True
                        if added % 25 == 0:
                            print("progress", len(rows), added, sit, dict(sorted(sit_counts(rows).items())))
                            write_manifest(rows)
                    time.sleep(args.sleep)
                time.sleep(1.0)
        if not progressed:
            print("no progress; stop")
            break
        if len(rows) >= args.target and all(sit_counts(rows)[s] >= MIN_PER for s in CATS):
            break

    # Final curate pass + resplit
    from curate_real import assign_split

    final = []
    seen_u = set()
    for r in rows:
        ok, _ = keep_row(r)
        if not ok:
            continue
        u = r.get("source_url") or ""
        if u in seen_u:
            continue
        seen_u.add(u)
        r = dict(r)
        r["split"] = assign_split(u or r.get("path", ""))
        final.append(r)
    write_manifest(final)
    summary = {
        "n": len(final),
        "added_this_run": added,
        "by_situation": dict(sorted(sit_counts(final).items())),
        "by_split": dict(Counter(r["split"] for r in final)),
        "missing": sum(1 for r in final if not r.get("licence") or not r.get("source_url")),
    }
    (OUT / "expand_curated_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("DONE", json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
