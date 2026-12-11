#!/usr/bin/env python3
"""Curate real Commons rows: keep only plausible imperial readings; drop junk/dupes/leaks.

NEG must not share Canada road-sign pool with C8 clearance.
Writes curated manifest + drop report. Does not delete image files.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import random
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "ml" / "ca_imperial" / "data" / "real"
MANIFEST = DATA / "manifest.csv"
CURATED = DATA / "manifest.curated.csv"
DROP_LOG = DATA / "curate_drop_report.json"

JUNK = (
    ".djvu",
    "pompe",
    "poston, arizona",
    "destroyer base",
    "naval air station",
    "canyon de chelle",
    "canyon de chelly",
    "descartes",
    "jubail",
    "american cyclop",
    "man of property",
    "condor19",
    "popular magazine",
    "physiognom",
    "ndbc station",
    "canadian grocer",  # page scans, rarely actual price tags
    "annual report of the trustees",
    "histogram comparing",
    "world map of speed limit",
    "mapillary",
    "panneau",  # French metric signs misfiled
    "wikipedia book",
    "svg.png",  # diagram exports
)

# Situation → title/url must match at least one (imperial reading evidence)
IMPERIAL_HINTS = {
    "C1": re.compile(
        r"(\$|¢|/lb|\blb\b|price\s*tag|price\s*board|grocery|supermarket|butcher|meat|"
        r"produce|banana|deli|aisle|shelf\s*label|bulk\s*food)",
        re.I,
    ),
    "C2": re.compile(
        r"(cup|tbsp|tsp|tablespoon|teaspoon|recipe|measuring\s*cup|bake|flour|cookbook)",
        re.I,
    ),
    "C3": re.compile(
        r"(2\s*[x×]\s*\d|lumber|spf|stud|timber|dimensional|wood\s*stud|framing)",
        re.I,
    ),
    "C4": re.compile(
        r"(net\s*wt|fl\.?\s*oz|\boz\b|can(ned)?|package|label|soup|bottle|wt\.?)",
        re.I,
    ),
    "C5": re.compile(
        r"(nutrition|valeur\s*nutritive|serving\s*size|facts\s*label|calories|daily\s*value)",
        re.I,
    ),
    "C6": re.compile(
        r"(oven|°\s*f|\bf\b|fahrenheit|bake\s*\d{2,3}|broil|stove|range\s*knob|thermostat)",
        re.I,
    ),
    "C7": re.compile(
        r"(floor\s*plan|floorplan|sq\.?\s*ft|sqft|square\s*feet|condo|house\s*plan|"
        r"real\s*estate|living|lot\s*size|architectural\s*(plan|drawing)|apartment\s*plan)",
        re.I,
    ),
    "C8": re.compile(
        r"(clearance|low\s*bridge|height\s*limit|max\s*height|ft\s*\d|\d\s*'\s*\d|bridge\s*strike|vertical\s*clearance)",
        re.I,
    ),
    "C9": re.compile(
        r"(scale|weigh|lb|oz|bathroom\s*scale|kitchen\s*scale|weight)",
        re.I,
    ),
    "C10": re.compile(
        r"(psi|tire|tyre|inflat|pressure\s*gauge|sidewall|kpa)",
        re.I,
    ),
    "C11": re.compile(
        r"(tape\s*measure|measuring\s*tape|tape|ruler|inch|\bin\b|feet|\bft\b|"
        r"height\s*tape|yardstick|folding\s*rule|measuring\s*rod|caliper|"
        r"metrology|measuring\s*instrument|length\s*measur)",
        re.I,
    ),
    "C12": re.compile(
        r"(dual|imperial|customary|oz\s*/\s*ml|inch|bilingual|metric\s*and|fl\.?\s*oz|"
        r"conversion|pint|quart|gallon|mile|yard|fahrenheit|units\s*of\s*measurement)",
        re.I,
    ),
}

# Metric / non-imperial cues that disqualify imperial situations
METRIC_POISON = re.compile(
    r"(km/?h|kilometre|kilometer|celsius|°\s*c\b|welcome\s+to\s+(ontario|canada|quebec|british)|"
    r"bienvenue|metrication|si\s*unit)",
    re.I,
)

# NEG: metric/welcome only — must NOT look like clearance/imperial height signs
NEG_OK = re.compile(
    r"(welcome|bienvenue|km/?h|kilometre|kilometer|celsius|°\s*c\b|metric|"
    r"speed\s*limit.*(km|metric)|ontario|quebec|british\s*columbia|alberta)",
    re.I,
)
NEG_BAN = re.compile(
    r"(clearance|low\s*bridge|height\s*limit|max\s*height|vertical\s*clearance|"
    r"bridge\s*strike|\d+\s*ft\s*\d|\d+'\s*\d+|road\s*signs?\s+in\s+canada)",
    re.I,
)

# Shared Canada road-sign pool — banned from both if ambiguous; C8 keeps clearance-only titles
CANADA_ROAD_POOL = re.compile(r"road\s*signs?\s+in\s+(canada|ontario|quebec|british|alberta)", re.I)


def blob_text(r: dict) -> str:
    # Paths use underscores (Floor_Plan); normalize so hints match.
    raw = f"{r.get('title','')} {r.get('source_url','')} {r.get('note','')} {r.get('path','')}"
    return raw.replace("_", " ").replace("%20", " ").replace("-", " ")


def file_md5(path: Path) -> str | None:
    p = ROOT / path if not Path(path).is_absolute() else Path(path)
    if not p.exists():
        return None
    h = hashlib.md5()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def keep_row(r: dict) -> tuple[bool, str]:
    sit = r.get("situation") or ""
    text = blob_text(r)
    low = text.lower()
    if any(j in low for j in JUNK):
        return False, "junk"
    if not r.get("source_url") or not r.get("licence"):
        return False, "missing_attr"
    if sit == "NEG":
        if NEG_BAN.search(text):
            return False, "neg_clearance_or_canada_road_pool"
        if CANADA_ROAD_POOL.search(text) and not re.search(r"welcome|bienvenue|km/?h", text, re.I):
            return False, "neg_canada_road_pool"
        if not NEG_OK.search(text):
            return False, "neg_no_metric_evidence"
        return True, "ok"
    # Imperial situations
    if METRIC_POISON.search(text) and sit != "C12":
        # C12 may mention metric in dual-unit context
        if not re.search(r"(dual|oz|inch|imperial|fl\.?\s*oz|/lb)", text, re.I):
            return False, "metric_poison"
    if CANADA_ROAD_POOL.search(text) and sit == "C8":
        # C8 may only keep if clearance evidence is strong
        if not re.search(r"(clearance|low\s*bridge|height\s*limit|vertical\s*clearance)", text, re.I):
            return False, "c8_canada_road_without_clearance"
    hint = IMPERIAL_HINTS.get(sit)
    if hint and not hint.search(text):
        return False, "no_imperial_hint"
    return True, "ok"


def assign_split(key: str, seed: int = 19) -> str:
    """Stable split by content key — prevents URL/title leaks across splits."""
    h = int(hashlib.md5(f"{seed}:{key}".encode()).hexdigest()[:8], 16) % 100
    if h < 70:
        return "train"
    if h < 85:
        return "val"
    return "test"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=19)
    args = ap.parse_args()
    random.seed(args.seed)

    rows = list(csv.DictReader(MANIFEST.open(encoding="utf-8")))
    drops: list[dict] = []
    kept: list[dict] = []
    seen_url: set[str] = set()
    seen_hash: set[str] = set()

    for r in rows:
        ok, reason = keep_row(r)
        if not ok:
            drops.append({"path": r.get("path"), "situation": r.get("situation"), "reason": reason, "title": r.get("title")})
            continue
        url = (r.get("source_url") or "").strip()
        if url in seen_url:
            drops.append({"path": r.get("path"), "situation": r.get("situation"), "reason": "dup_url", "title": r.get("title")})
            continue
        md5 = file_md5(r["path"])
        if md5 and md5 in seen_hash:
            drops.append({"path": r.get("path"), "situation": r.get("situation"), "reason": "dup_bytes", "title": r.get("title")})
            continue
        seen_url.add(url)
        if md5:
            seen_hash.add(md5)
        # Resplit by URL to kill split leaks
        key = url or r.get("path") or r.get("title") or ""
        r = dict(r)
        r["split"] = assign_split(key, args.seed)
        r["note"] = (r.get("note") or "") + (" | curated" if "curated" not in (r.get("note") or "") else "")
        kept.append(r)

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
    with CURATED.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for r in kept:
            w.writerow({k: r.get(k, "") for k in fields})

    # Also overwrite active manifest with curated set (training reads this)
    with MANIFEST.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for r in kept:
            w.writerow({k: r.get(k, "") for k in fields})

    by_sit = Counter(r["situation"] for r in kept)
    by_reason = Counter(d["reason"] for d in drops)
    by_split = Counter(r["split"] for r in kept)
    report = {
        "n_before": len(rows),
        "n_after": len(kept),
        "n_dropped": len(drops),
        "by_situation": dict(sorted(by_sit.items())),
        "by_split": dict(by_split),
        "drop_reasons": dict(by_reason),
        "min_sit": min(by_sit.values()) if by_sit else 0,
        "target_floor": 3000,
        "needs_expand": len(kept) < 3000,
    }
    DROP_LOG.write_text(json.dumps({"summary": report, "drops_sample": drops[:200]}, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
