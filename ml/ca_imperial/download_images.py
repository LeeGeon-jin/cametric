#!/usr/bin/env python3
"""Download CA imperial + metric-negative photos; every row logs source_url + licence."""
from __future__ import annotations

import argparse
import csv
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "ml" / "ca_imperial" / "data" / "real"
MANIFEST = OUT / "manifest.csv"
UA = "CAMetricBot/0.2 (training; educational; contact: local)"

# situation_id → class_name
SIT_CLASS = {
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

# Explicit seed files with verified licence (Fix1 attributions)
SEED = [
    {
        "situation": "C4",
        "title": "Campbell's Condensed Tomato Soup 2020.jpg",
        "source_url": "https://commons.wikimedia.org/wiki/File:Campbell%27s_Condensed_Tomato_Soup_2020.jpg",
        "licence": "CC BY-SA 4.0",
        "direct": "https://upload.wikimedia.org/wikipedia/commons/8/8a/Campbell%27s_Condensed_Tomato_Soup_2020.jpg",
        "note": "net weight bilingual can — licence was incorrectly logged as 3.0; corrected to BY-SA 4.0",
    },
    {
        "situation": "C10",
        "title": "Tire sidewall marking.jpg",
        "source_url": "https://commons.wikimedia.org/wiki/File:Tire_sidewall_marking.jpg",
        "licence": "Public domain",
        "direct": "https://upload.wikimedia.org/wikipedia/commons/6/6e/Tire_sidewall_marking.jpg",
        "note": "PSI sidewall — licence was unknown; corrected to Public domain",
    },
]

# Commons search queries per situation (Canada-relevant imperial / bilingual)
QUERIES = {
    "C1": [
        "grocery price lb Canada",
        "meat price per pound",
        "supermarket price tag lb",
        "grocery shelf price $/lb",
    ],
    "C2": [
        "recipe cups flour",
        "baking recipe tablespoon",
        "cookbook cups measurement",
        "recipe card cups tsp",
    ],
    "C3": [
        "lumber 2x4 SPF",
        "dimensional lumber 2x4",
        "wood stud 2x4",
        "construction lumber stamp",
    ],
    "C4": [
        "Canada food label net weight oz",
        "bilingual Canadian package fl oz",
        "canned food net wt oz g",
        "soup can nutrition Canada",
    ],
    "C5": [
        "Nutrition Facts Canada bilingual",
        "Valeur nutritive cup mL",
        "Canadian nutrition label serving",
        "nutrition facts per cup",
    ],
    "C6": [
        "oven temperature Fahrenheit dial",
        "kitchen oven °F",
        "bake 350°F",
        "oven control Fahrenheit",
    ],
    "C7": [
        "real estate listing sq ft",
        "house floor plan feet",
        "condo square feet listing",
        "property lot feet",
    ],
    "C8": [
        "bridge clearance feet inches",
        "low clearance sign feet",
        "height restriction 12 feet",
        "parking garage clearance feet",
    ],
    "C9": [
        "bathroom scale pounds",
        "digital scale lb",
        "kitchen scale pounds",
        "weight scale lb display",
    ],
    "C10": [
        "tire pressure PSI sidewall",
        "tire PSI placard",
        "inflate PSI tire",
        "recommended tire pressure PSI",
    ],
    "C11": [
        "height chart feet inches",
        "measuring tape inches",
        "door height feet",
        "tape measure inches feet",
    ],
    "C12": [
        "imperial measurement label",
        "fl oz bottle label",
        "pint milk imperial",
        "board feet lumber",
    ],
    "NEG": [
        "Welcome to Ontario sign",
        "Welcome to Canada highway sign",
        "Bienvenue Québec sign",
        "speed limit km/h Canada",
        "Canadian road sign km/h",
        "diesel price litre Canada",
        "milk 1 L carton Canada",
        "temperature Celsius Canada",
    ],
}


def http_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=90) as resp:
        return resp.read()


def commons_search(query: str, limit: int = 12) -> list[dict]:
    api = "https://commons.wikimedia.org/w/api.php"
    params = {
        "action": "query",
        "format": "json",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": "6",
        "gsrlimit": str(limit),
        "prop": "imageinfo",
        "iiprop": "url|extmetadata|mime|size",
        "iiurlwidth": "1280",
    }
    url = api + "?" + urllib.parse.urlencode(params)
    try:
        data = http_json(url)
    except Exception as e:
        print("search fail", query, e)
        return []
    pages = (data.get("query") or {}).get("pages") or {}
    out = []
    for page in pages.values():
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        mime = info.get("mime") or ""
        if not mime.startswith("image/"):
            continue
        meta = info.get("extmetadata") or {}
        licence = (
            (meta.get("LicenseShortName") or {}).get("value")
            or (meta.get("License") or {}).get("value")
            or "unknown"
        )
        licence = re.sub(r"<[^>]+>", "", licence).strip()
        title = page.get("title") or ""
        file_url = info.get("thumburl") or info.get("url")
        page_url = f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}"
        if not file_url:
            continue
        out.append(
            {
                "title": title,
                "direct": file_url,
                "source_url": page_url,
                "licence": licence,
            }
        )
    return out


def assign_split(i: int) -> str:
    b = (i * 2654435761) % 100
    if b < 70:
        return "train"
    if b < 85:
        return "val"
    return "test"


def save_row(rows: list, situation: str, meta: dict, blob: bytes, idx: int) -> None:
    cls = SIT_CLASS[situation]
    split = assign_split(idx)
    sub = OUT / split / cls
    sub.mkdir(parents=True, exist_ok=True)
    safe = re.sub(r"[^a-zA-Z0-9._-]+", "_", meta["title"])[:80]
    ext = ".jpg"
    if ".png" in meta["direct"].lower():
        ext = ".png"
    elif ".webp" in meta["direct"].lower():
        ext = ".webp"
    path = sub / f"{situation}_{idx:04d}_{safe}{ext}"
    path.write_bytes(blob)
    rows.append(
        {
            "path": str(path.relative_to(ROOT)),
            "split": split,
            "imperial": "1" if situation != "NEG" else "0",
            "situation": situation,
            "class": cls,
            "gt_text": "",
            "source": "wikimedia_commons",
            "licence": meta["licence"],
            "source_url": meta["source_url"],
            "title": meta["title"],
            "note": meta.get("note", ""),
        }
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-query", type=int, default=8)
    ap.add_argument("--max-per-sit", type=int, default=24)
    ap.add_argument("--sleep", type=float, default=0.35)
    args = ap.parse_args()
    if OUT.exists():
        import shutil

        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    rows: list[dict] = []
    idx = 0
    seen_urls: set[str] = set()

    # Seeds first (attribution-corrected)
    for seed in SEED:
        try:
            blob = http_bytes(seed["direct"])
            save_row(rows, seed["situation"], seed, blob, idx)
            seen_urls.add(seed["source_url"])
            print("seed", seed["title"], seed["licence"])
            idx += 1
        except Exception as e:
            print("seed fail", seed["title"], e)
        time.sleep(args.sleep)

    for sit, queries in QUERIES.items():
        got = 0
        for q in queries:
            if got >= args.max_per_sit:
                break
            hits = commons_search(q, limit=args.per_query)
            for hit in hits:
                if got >= args.max_per_sit:
                    break
                if hit["source_url"] in seen_urls:
                    continue
                try:
                    blob = http_bytes(hit["direct"])
                    if len(blob) < 2000:
                        continue
                    save_row(rows, sit, hit, blob, idx)
                    seen_urls.add(hit["source_url"])
                    got += 1
                    idx += 1
                    print(sit, got, hit["title"][:60], hit["licence"])
                except Exception as e:
                    print("dl fail", hit["title"][:40], e)
                time.sleep(args.sleep)
            time.sleep(args.sleep)

    # Migrate legacy download/ folder with corrected attributions
    legacy_dir = DATA_DOWNLOAD = ROOT / "ml" / "ca_imperial" / "data" / "download"
    legacy_attr = ROOT / "assets" / "ca-imperial" / "ATTRIBUTIONS.csv"
    LEGACY_FIX = {
        "commons-ca-cans-dual": {
            "situation": "C4",
            "licence": "CC BY-SA 4.0",
            "source_url": "https://commons.wikimedia.org/wiki/File:Canadian_canned_food_labels_showing_imperial_and_metric_units_of_measurement.jpg",
            "note": "attribution fix: logged as 3.0 previously; Commons file is CC BY-SA 4.0 (or dual); use 4.0",
        },
        "commons-tire-gauge": {
            "situation": "C10",
            "licence": "Public domain",
            "source_url": "https://commons.wikimedia.org/wiki/File:Tire_pressure_gauge.jpg",
            "note": "attribution fix: was unknown; Public domain",
        },
    }
    if legacy_dir.exists():
        for p in sorted(legacy_dir.iterdir()):
            if p.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp", ".gif"):
                continue
            stem = p.stem
            # Infer situation from prior attributions when possible
            sit = "C12"
            lic = "unknown"
            url = ""
            note = "legacy download migrated"
            if stem in LEGACY_FIX:
                sit = LEGACY_FIX[stem]["situation"]
                lic = LEGACY_FIX[stem]["licence"]
                url = LEGACY_FIX[stem]["source_url"]
                note = LEGACY_FIX[stem]["note"]
            elif legacy_attr.exists():
                with legacy_attr.open(encoding="utf-8") as f:
                    for row in csv.DictReader(f):
                        if row.get("id") == stem or (row.get("path") or "").endswith(p.name):
                            sit = row.get("situation") or sit
                            lic = row.get("licence") or lic
                            url = row.get("source_url") or url
                            if stem in LEGACY_FIX:
                                lic = LEGACY_FIX[stem]["licence"]
                                note = LEGACY_FIX[stem]["note"]
                            break
            if url and url in seen_urls:
                continue
            try:
                blob = p.read_bytes()
                meta = {"title": stem, "direct": str(p), "source_url": url or f"legacy:{stem}", "licence": lic, "note": note}
                save_row(rows, sit if sit in SIT_CLASS else "C12", meta, blob, idx)
                if url:
                    seen_urls.add(url)
                idx += 1
                print("legacy", stem, lic)
            except Exception as e:
                print("legacy fail", stem, e)

    with MANIFEST.open("w", newline="", encoding="utf-8") as f:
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
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)

    # Attribution audit for known Fix1 corrections
    audit = []
    for r in rows:
        if "Campbell" in r.get("title", "") or "Tomato_Soup" in r["path"]:
            audit.append({"file": r["path"], "licence": r["licence"], "expect": "CC BY-SA 4.0", "ok": "4.0" in r["licence"]})
        if "Tire_sidewall" in r["path"] or "Tire sidewall" in r.get("title", ""):
            audit.append(
                {
                    "file": r["path"],
                    "licence": r["licence"],
                    "expect": "Public domain",
                    "ok": "ublic domain" in r["licence"].lower() or r["licence"].lower() in ("pd", "public domain"),
                }
            )
    summary = {
        "n": len(rows),
        "by_situation": {},
        "by_split": {s: sum(1 for r in rows if r["split"] == s) for s in ("train", "val", "test")},
        "attribution_fixes": audit,
        "missing_licence": sum(1 for r in rows if not r["licence"] or r["licence"] == "unknown"),
        "missing_url": sum(1 for r in rows if not r["source_url"]),
    }
    for r in rows:
        summary["by_situation"][r["situation"]] = summary["by_situation"].get(r["situation"], 0) + 1
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
