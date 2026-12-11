#!/usr/bin/env python3
"""Mass-expand real Commons photos to ≥3000 across C1–C12+NEG (URL+licence each)."""
from __future__ import annotations

import argparse
import csv
import json
import re
import time
import urllib.parse
import urllib.request
from collections import Counter

from download_images import MANIFEST, OUT, SIT_CLASS, http_bytes, save_row
from expand_downloads2 import load_rows

UA = "CAMetricBot/0.4 (training; educational)"
TARGET_REAL = 3000
# Soft floor per situation once global target reached (balance scarce domains).
MIN_PER_SIT = 150

CATS = {
    "C1": [
        "Category:Price tags",
        "Category:Supermarkets",
        "Category:Grocery stores",
        "Category:Grocery stores in Canada",
        "Category:Food markets",
        "Category:Supermarket aisles",
        "Category:Produce departments",
        "Category:Meat displays",
        "Category:Butcher shops",
        "Category:Farmers' markets",
    ],
    "C2": [
        "Category:Measuring cups",
        "Category:Baking",
        "Category:Cookbooks",
        "Category:Recipes",
        "Category:Kitchen utensils",
        "Category:Measuring spoons",
        "Category:Flour",
        "Category:Cake decorating",
        "Category:Home baking",
        "Category:Cooking",
    ],
    "C3": [
        "Category:Lumber",
        "Category:Dimensional lumber",
        "Category:Woodworking",
        "Category:Timber framing",
        "Category:Timber",
        "Category:Wood",
        "Category:Construction",
        "Category:Carpentry",
        "Category:Softwood",
        "Category:Building materials",
    ],
    "C4": [
        "Category:Canned food",
        "Category:Food packaging",
        "Category:Soft drink cans",
        "Category:Food labels",
        "Category:Beverage packaging",
        "Category:Glass bottles",
        "Category:Plastic bottles",
        "Category:Soup",
        "Category:Canned fish",
        "Category:Food containers",
    ],
    "C5": [
        "Category:Nutrition facts labels",
        "Category:Food labeling",
        "Category:Nutrition",
        "Category:Nutrition information",
        "Category:Food science",
        "Category:Dietary supplements",
        "Category:Food energy",
        "Category:Vitamins",
    ],
    "C6": [
        "Category:Ovens",
        "Category:Stoves",
        "Category:Kitchen appliances",
        "Category:Cooking appliances",
        "Category:Microwave ovens",
        "Category:Electric ovens",
        "Category:Gas ovens",
        "Category:Kitchen ranges",
        "Category:Baking ovens",
    ],
    "C7": [
        "Category:Floor plans",
        "Category:House plans",
        "Category:Architectural drawings",
        "Category:Architectural plans",
        "Category:Real estate",
        "Category:Housing",
        "Category:Floor plan images",
        "Category:Architecture of Canada",
        "Category:Houses in Canada",
        "Category:Building interiors",
    ],
    "C8": [
        "Category:Height limit signs",
        "Category:Prohibitory road signs",
        "Category:Road signs",
        "Category:Bridge signs",
        "Category:Warning road signs",
        "Category:Clearance signs",
        "Category:Road signs in the United States",
        "Category:Road signs in Canada",
    ],
    "C9": [
        "Category:Weighing scales",
        "Category:Kitchen scales",
        "Category:Bathroom scales",
        "Category:Balance scales",
        "Category:Digital scales",
        "Category:Spring scales",
        "Category:Postal scales",
        "Category:Measuring instruments",
    ],
    "C10": [
        "Category:Tire pressure gauges",
        "Category:Tires",
        "Category:Automobile tires",
        "Category:Vehicle parts",
        "Category:Tire manufacturers",
        "Category:Pressure gauges",
        "Category:Automotive equipment",
        "Category:Wheels",
    ],
    "C11": [
        "Category:Tape measures",
        "Category:Length measuring instruments",
        "Category:Rulers",
        "Category:Measuring instruments",
        "Category:Calipers",
        "Category:Folding rules",
        "Category:Yardsticks",
        "Category:Metrology",
    ],
    "C12": [
        "Category:Bilingual signs in Canada",
        "Category:Imperial units",
        "Category:United States customary units",
        "Category:Units of measurement",
        "Category:Metrication",
        "Category:Signs in Canada",
        "Category:Bilingual signs",
        "Category:Conversion of units",
        "Category:Canadian English",
    ],
    "NEG": [
        "Category:Welcome signs in Canada",
        "Category:Road signs in Canada",
        "Category:Road signs in Ontario",
        "Category:Road signs in Quebec",
        "Category:Road signs in British Columbia",
        "Category:Road signs in Alberta",
        "Category:Metric units",
        "Category:Speed limit road signs",
        "Category:Kilometre signs",
        "Category:Metrication in Canada",
        "Category:Celsius",
        "Category:SI units",
    ],
}

QUERIES = {
    "C1": [
        "grocery price tag lb",
        "meat $/lb supermarket",
        "produce price per pound",
        "99¢/lb banana",
        "Canada grocery shelf price",
        "butcher price board lb",
        "deli price per pound",
        "bulk food price lb",
        "seafood $/lb market",
        "supermarket price label Canada",
    ],
    "C2": [
        "measuring cups flour",
        "1½ cups recipe",
        "tablespoons recipe card",
        "baking recipe cups",
        "cookbook measurement cups",
        "kitchen measuring spoons",
        "recipe ingredients cups tsp",
        "home baking cups flour",
        "cake recipe tablespoon",
        "metric and cup recipe",
    ],
    "C3": [
        "2x4 lumber SPF",
        "dimensional lumber stamp",
        "wood stud 2x4",
        "construction lumber stack",
        "SPF stud grade stamp",
        "timber 2x6 lumber",
        "plywood sheet lumber yard",
        "framing lumber 2x4",
        "lumber yard Canada",
        "softwood lumber stamp",
    ],
    "C4": [
        "canned food net wt oz",
        "soup can label bilingual",
        "Net Wt oz g package",
        "fl oz bottle label",
        "Canadian food package bilingual",
        "soft drink can nutrition",
        "canned tuna net weight",
        "jar label net weight oz",
        "beverage can fl oz",
        "food packaging oz ml",
    ],
    "C5": [
        "Nutrition Facts label",
        "valeur nutritive Canada",
        "serving size cup nutrition",
        "NutritionFactsValeurNutritive",
        "food label calories serving",
        "nutrition information panel",
        "cereal nutrition facts",
        "yogurt nutrition label",
        "bilingual nutrition facts",
        "Daily Value nutrition label",
    ],
    "C6": [
        "oven Fahrenheit dial",
        "bake 350°F oven",
        "kitchen oven temperature F",
        "gas oven control knobs",
        "electric oven display Fahrenheit",
        "oven thermostat Fahrenheit",
        "stove dial degrees F",
        "kitchen range oven knobs",
        "toaster oven Fahrenheit",
        "baking oven 375 F",
    ],
    "C7": [
        "house floor plan sq ft",
        "real estate floor plan",
        "architectural plan feet",
        "condo floor plan",
        "housing floorplan living room",
        "house plan square feet",
        "apartment floor plan",
        "building floor plan Canada",
        "residential floor plan",
        "lot size feet plan",
    ],
    "C8": [
        "low clearance 8 ft sign",
        "bridge clearance feet",
        "height limit feet inches",
        "MAX HEIGHT clearance sign",
        "parking garage clearance ft",
        "truck height restriction",
        "railway bridge clearance",
        "low bridge warning feet",
    ],
    "C9": [
        "digital bathroom scale lb",
        "kitchen scale ounces",
        "weighing scale pounds",
        "bathroom scale display lb",
        "postal scale kg lb",
        "spring scale pounds",
        "kitchen digital scale oz",
        "body weight scale lb",
    ],
    "C10": [
        "tire pressure gauge PSI",
        "tire sidewall PSI marking",
        "inflate to PSI tire",
        "tire pressure PSI sticker",
        "auto tire PSI gauge",
        "bike tire PSI",
        "Max Press PSI tire",
        "tire inflation pressure",
    ],
    "C11": [
        "tape measure inches",
        "measuring tape feet inches",
        "steel tape measure imperial",
        "ruler inches centimeters",
        "folding rule inches",
        "height tape measure feet",
        "cloth tape measure inches",
        "yardstick inches",
    ],
    "C12": [
        "dual unit label oz ml",
        "imperial metric conversion sign",
        "bilingual Canada sign inches",
        "fl oz bottle Canada",
        "US customary units label",
        "metric and imperial sign",
        "Canada dual unit packaging",
        "inches cm dual label",
    ],
    "NEG": [
        "Welcome to Ontario sign",
        "Welcome to Canada road sign",
        "km/h Canada speed limit",
        "Bienvenue au Québec",
        "Celsius temperature Canada",
        "metric road sign Canada",
        "kilometres per hour sign",
        "Welcome British Columbia",
        "Alberta welcome sign",
        "Canada metric speed limit",
    ],
}


def http_json(url: str, retries: int = 8) -> dict:
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:
            last = e
            wait = min(120, 2**i + 2)
            print("retry", wait, e)
            time.sleep(wait)
    raise last  # type: ignore


def clean_licence(meta: dict) -> str:
    licence = (meta.get("LicenseShortName") or {}).get("value") or (meta.get("License") or {}).get("value") or "unknown"
    return re.sub(r"<[^>]+>", "", licence).strip() or "unknown"


def pages_to_hits(pages: dict) -> list[dict]:
    out = []
    for page in pages.values():
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        if not (info.get("mime") or "").startswith("image/"):
            continue
        title = page.get("title") or ""
        file_url = info.get("thumburl") or info.get("url")
        if not file_url:
            continue
        page_url = f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}"
        out.append(
            {
                "title": title,
                "direct": file_url,
                "source_url": page_url,
                "licence": clean_licence(info.get("extmetadata") or {}),
            }
        )
    return out


def category_files_paged(cat: str, limit: int = 200) -> list[dict]:
    api = "https://commons.wikimedia.org/w/api.php"
    out: list[dict] = []
    cont: dict = {}
    while len(out) < limit:
        params = {
            "action": "query",
            "format": "json",
            "generator": "categorymembers",
            "gcmtitle": cat,
            "gcmtype": "file",
            "gcmlimit": "50",
            "prop": "imageinfo",
            "iiprop": "url|extmetadata|mime|size",
            "iiurlwidth": "1280",
        }
        params.update(cont)
        data = http_json(api + "?" + urllib.parse.urlencode(params))
        pages = (data.get("query") or {}).get("pages") or {}
        out.extend(pages_to_hits(pages))
        cont_raw = data.get("continue") or {}
        if not cont_raw:
            break
        cont = {k: v for k, v in cont_raw.items()}
        time.sleep(0.4)
    return out[:limit]


def search_files(q: str, limit: int = 40) -> list[dict]:
    api = "https://commons.wikimedia.org/w/api.php"
    out: list[dict] = []
    cont: dict = {}
    while len(out) < limit:
        params = {
            "action": "query",
            "format": "json",
            "generator": "search",
            "gsrsearch": q,
            "gsrnamespace": "6",
            "gsrlimit": "20",
            "prop": "imageinfo",
            "iiprop": "url|extmetadata|mime|size",
            "iiurlwidth": "1280",
        }
        params.update(cont)
        data = http_json(api + "?" + urllib.parse.urlencode(params))
        pages = (data.get("query") or {}).get("pages") or {}
        out.extend(pages_to_hits(pages))
        cont_raw = data.get("continue") or {}
        if not cont_raw:
            break
        cont = {k: v for k, v in cont_raw.items()}
        time.sleep(0.4)
    return out[:limit]


def write_manifest(rows: list[dict]) -> None:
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
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    with MANIFEST.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in fields})


def sit_counts(rows: list[dict]) -> Counter:
    return Counter(r["situation"] for r in rows)


def sit_soft_target(target: int) -> int:
    return max(MIN_PER_SIT, (target + len(CATS) - 1) // len(CATS))


def needs_more(rows: list[dict], sit: str, target: int) -> bool:
    """Fill scarce situations first; do not let one domain soak the whole run."""
    counts = sit_counts(rows)
    c = counts[sit]
    st = sit_soft_target(target)
    if c < MIN_PER_SIT:
        return True
    min_c = min(counts[s] for s in CATS)
    # Hold this sit once it hit soft target while others lag.
    if c >= st and min_c < st - 15:
        return False
    # Hard ceiling so one category cannot dominate.
    if c >= int(st * 1.35):
        return len(rows) < target and min_c >= st - 15 and c < int(st * 1.5)
    if len(rows) < target:
        return True
    return c < st


def try_save(rows, seen, idx, sit, hit, sleep: float) -> tuple[int, bool]:
    if hit["source_url"] in seen:
        return idx, False
    if not hit.get("licence"):
        return idx, False
    try:
        blob = http_bytes(hit["direct"])
        if len(blob) < 1500:
            return idx, False
        save_row(rows, sit, hit, blob, idx)
        seen.add(hit["source_url"])
        return idx + 1, True
    except Exception as e:
        msg = str(e)
        if "429" in msg:
            time.sleep(10)
        else:
            print("dl", msg[:100])
        time.sleep(max(1.0, sleep))
        return idx, False


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--target", type=int, default=TARGET_REAL)
    ap.add_argument("--sleep", type=float, default=1.05)
    ap.add_argument("--max-new", type=int, default=2500)
    args = ap.parse_args()

    rows, seen, idx = load_rows()
    start = len(rows)
    added = 0
    print("start", start, "target", args.target)
    print("by_sit", dict(sorted(sit_counts(rows).items())))

    # Prefer scarce situations.
    while added < args.max_new and (
        len(rows) < args.target or any(sit_counts(rows)[s] < MIN_PER_SIT for s in CATS)
    ):
        order = sorted(CATS.keys(), key=lambda s: sit_counts(rows)[s])
        progressed = False
        for sit in order:
            if added >= args.max_new:
                break
            if not needs_more(rows, sit, args.target):
                continue
            # Categories
            for cat in CATS[sit]:
                if added >= args.max_new or not needs_more(rows, sit, args.target):
                    break
                try:
                    hits = category_files_paged(cat, limit=120)
                except Exception as e:
                    print("cat fail", cat, e)
                    time.sleep(8)
                    continue
                got = 0
                for hit in hits:
                    if got >= 35 or added >= args.max_new:
                        break
                    if not needs_more(rows, sit, args.target):
                        break
                    idx, ok = try_save(rows, seen, idx, sit, hit, args.sleep)
                    if ok:
                        added += 1
                        got += 1
                        progressed = True
                        if added % 25 == 0:
                            print(
                                "progress",
                                len(rows),
                                "added",
                                added,
                                sit,
                                dict(sorted(sit_counts(rows).items())),
                            )
                            write_manifest(rows)
                    time.sleep(args.sleep)
                time.sleep(1.5)
            # Search queries
            for q in QUERIES.get(sit, []):
                if added >= args.max_new or not needs_more(rows, sit, args.target):
                    break
                try:
                    hits = search_files(q, limit=50)
                except Exception as e:
                    print("search fail", q, e)
                    time.sleep(6)
                    continue
                got = 0
                for hit in hits:
                    if got >= 20 or added >= args.max_new:
                        break
                    if not needs_more(rows, sit, args.target):
                        break
                    idx, ok = try_save(rows, seen, idx, sit, hit, args.sleep)
                    if ok:
                        added += 1
                        got += 1
                        progressed = True
                        if added % 25 == 0:
                            print(
                                "progress",
                                len(rows),
                                "added",
                                added,
                                sit,
                                dict(sorted(sit_counts(rows).items())),
                            )
                            write_manifest(rows)
                    time.sleep(args.sleep)
                time.sleep(1.2)
        if not progressed:
            print("no progress this pass; stopping early")
            break
        if len(rows) >= args.target and all(sit_counts(rows)[s] >= MIN_PER_SIT for s in CATS):
            break

    write_manifest(rows)
    by_sit = dict(sorted(sit_counts(rows).items()))
    missing = sum(1 for r in rows if not r.get("licence") or not r.get("source_url"))
    summary = {
        "n_before": start,
        "n_after": len(rows),
        "added": added,
        "target": args.target,
        "by_situation": by_sit,
        "missing_url_or_licence": missing,
        "classes": {SIT_CLASS[s]: by_sit.get(s, 0) for s in SIT_CLASS},
    }
    (OUT / "expand_summary3.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("DONE", json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
