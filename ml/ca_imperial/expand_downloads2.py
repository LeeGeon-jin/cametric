#!/usr/bin/env python3
"""Continue expanding real/ with retries + Commons categorymembers."""
from __future__ import annotations

import csv
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from download_images import MANIFEST, OUT, ROOT, SIT_CLASS, commons_search, http_bytes, save_row

UA = "CAMetricBot/0.3 (training; educational)"

CATEGORIES = {
    "C4": [
        "Category:Food labels",
        "Category:Nutrition facts labels",
        "Category:Canned food",
    ],
    "C5": [
        "Category:Nutrition facts labels",
        "Category:Nutrition information",
    ],
    "C1": [
        "Category:Price tags",
        "Category:Grocery stores",
    ],
    "C2": [
        "Category:Measuring cups",
        "Category:Recipes",
    ],
    "C3": [
        "Category:Dimensional lumber",
        "Category:Timber",
    ],
    "C6": [
        "Category:Ovens",
        "Category:Kitchen appliances",
    ],
    "C8": [
        "Category:Height limit signs",
        "Category:Road signs",
    ],
    "C9": [
        "Category:Bathroom scales",
        "Category:Weighing scales",
    ],
    "C10": [
        "Category:Tire pressure gauges",
        "Category:Automobile tires",
    ],
    "C11": [
        "Category:Tape measures",
        "Category:Measuring instruments",
    ],
    "NEG": [
        "Category:Welcome signs in Canada",
        "Category:Road signs in Canada",
        "Category:Speed limit road signs",
    ],
}

QUERIES = {
    "C4": ["Net Wt oz", "fl oz can label", "canned soup net weight", "Canadian food package bilingual"],
    "C5": ["NutritionFactsValeurNutritive", "valeur nutritive Canada", "serving size cup nutrition"],
    "C6": ["oven Fahrenheit dial", "bake 350°F", "kitchen oven temperature F"],
    "NEG": ["Welcome to Ontario", "Welcome to Canada sign", "km/h Canada road sign", "Bienvenue au Québec"],
    "C1": ["grocery price per pound", "99¢/lb banana", "meat $/lb tag"],
    "C2": ["1½ cups recipe", "measuring cups flour", "tablespoons recipe card"],
    "C3": ["2x4 lumber", "SPF stud lumber stamp"],
    "C8": ["low clearance 8ft", "bridge clearance feet"],
    "C9": ["digital bathroom scale lb", "kitchen scale ounces"],
    "C10": ["tire pressure gauge PSI", "tire sidewall PSI marking"],
    "C11": ["tape measure inches", "measuring tape feet inches"],
    "C12": ["dual unit label oz ml", "fl oz bottle Canada"],
}


def http_json(url: str, retries: int = 6) -> dict:
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:
            last = e
            wait = min(90, 2 ** i + 1)
            print("retry", wait, e)
            time.sleep(wait)
    raise last  # type: ignore


def category_files(cat: str, limit: int = 40) -> list[dict]:
    api = "https://commons.wikimedia.org/w/api.php"
    params = {
        "action": "query",
        "format": "json",
        "generator": "categorymembers",
        "gcmtitle": cat,
        "gcmtype": "file",
        "gcmlimit": str(limit),
        "prop": "imageinfo",
        "iiprop": "url|extmetadata|mime|size",
        "iiurlwidth": "1280",
    }
    url = api + "?" + urllib.parse.urlencode(params)
    data = http_json(url)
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
        licence = (meta.get("LicenseShortName") or {}).get("value") or (meta.get("License") or {}).get("value") or "unknown"
        import re

        licence = re.sub(r"<[^>]+>", "", licence).strip()
        title = page.get("title") or ""
        file_url = info.get("thumburl") or info.get("url")
        page_url = f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}"
        if file_url:
            out.append({"title": title, "direct": file_url, "source_url": page_url, "licence": licence})
    return out


def load_rows():
    rows = []
    seen = set()
    if MANIFEST.exists():
        with MANIFEST.open(encoding="utf-8") as f:
            for row in csv.DictReader(f):
                rows.append(row)
                if row.get("source_url"):
                    seen.add(row["source_url"])
    return rows, seen, len(rows)


def main():
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("--target-new", type=int, default=350)
    ap.add_argument("--sleep", type=float, default=1.2)
    args = ap.parse_args()

    rows, seen, idx = load_rows()
    start = len(rows)
    added = 0

    # Categories first (more reliable)
    for sit, cats in CATEGORIES.items():
        if added >= args.target_new:
            break
        for cat in cats:
            if added >= args.target_new:
                break
            try:
                hits = category_files(cat, limit=50)
            except Exception as e:
                print("cat fail", cat, e)
                time.sleep(5)
                continue
            got = 0
            for hit in hits:
                if added >= args.target_new or got >= 25:
                    break
                if hit["source_url"] in seen:
                    continue
                try:
                    blob = http_bytes(hit["direct"])
                    if len(blob) < 2000:
                        continue
                    save_row(rows, sit, hit, blob, idx)
                    seen.add(hit["source_url"])
                    idx += 1
                    added += 1
                    got += 1
                    print("CAT", sit, got, hit["title"][:50], hit["licence"])
                except Exception as e:
                    print("dl", e)
                time.sleep(args.sleep)
            time.sleep(args.sleep + 0.5)

    # Queries with retry-aware commons_search wrapper
    for sit, qs in QUERIES.items():
        if added >= args.target_new:
            break
        got = 0
        for q in qs:
            if added >= args.target_new or got >= 30:
                break
            try:
                # patch commons_search to use our http_json? call search API directly
                api = "https://commons.wikimedia.org/w/api.php"
                params = {
                    "action": "query",
                    "format": "json",
                    "generator": "search",
                    "gsrsearch": q,
                    "gsrnamespace": "6",
                    "gsrlimit": "12",
                    "prop": "imageinfo",
                    "iiprop": "url|extmetadata|mime|size",
                    "iiurlwidth": "1280",
                }
                data = http_json(api + "?" + urllib.parse.urlencode(params))
            except Exception as e:
                print("search fail", q, e)
                continue
            pages = (data.get("query") or {}).get("pages") or {}
            for page in pages.values():
                if added >= args.target_new or got >= 30:
                    break
                infos = page.get("imageinfo") or []
                if not infos:
                    continue
                info = infos[0]
                if not (info.get("mime") or "").startswith("image/"):
                    continue
                meta = info.get("extmetadata") or {}
                licence = (meta.get("LicenseShortName") or {}).get("value") or "unknown"
                import re

                licence = re.sub(r"<[^>]+>", "", licence).strip()
                title = page.get("title") or ""
                file_url = info.get("thumburl") or info.get("url")
                page_url = f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}"
                if not file_url or page_url in seen:
                    continue
                hit = {"title": title, "direct": file_url, "source_url": page_url, "licence": licence}
                try:
                    blob = http_bytes(hit["direct"])
                    if len(blob) < 2000:
                        continue
                    save_row(rows, sit, hit, blob, idx)
                    seen.add(page_url)
                    idx += 1
                    added += 1
                    got += 1
                    print("Q", sit, got, title[:50], licence)
                except Exception as e:
                    print("dl", e)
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
        "n_before": start,
        "n_after": len(rows),
        "added": added,
        "by_situation": by_sit,
        "by_split": {s: sum(1 for r in rows if r.get("split") == s) for s in ("train", "val", "test")},
    }
    (OUT / "expand_summary2.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
