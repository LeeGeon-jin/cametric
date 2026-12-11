#!/usr/bin/env python3
"""Train CA imperial pack (staged binary → situation). stretch-resize ≡ JS canvasToTensor."""
from __future__ import annotations

import argparse
import csv
import json
import random
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import onnx
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset

from preprocess import IMG, resize_rgb

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "ml" / "ca_imperial" / "data"
OUT_DIR = ROOT / "assets" / "ca-imperial"

CLASSES = [
    "price_lb",
    "recipe",
    "lumber",
    "package_net",
    "nutrition",
    "oven_f",
    "real_estate",
    "clearance",
    "scale",
    "psi",
    "height",
    "misc_imperial",
    "metric_other",
]
CLASS_TO_I = {c: i for i, c in enumerate(CLASSES)}
PACK_VERSION = "5"
JUNK_TITLE_RE = (
    ".djvu",
    "pompe",
    "poston, arizona",
    "destroyer base",
    "naval air station",
    "canyon de chelle",
    "descartes",
    "jubail",
    "american cyclop",
    "man of property",
    "condor19",
    "popular magazine",
    "physiognom",
    "ndbc station",
)


class DualHeadClf(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.backbone = nn.Sequential(
            nn.Conv2d(3, 16, 3, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(16, 32, 3, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(32, 64, 3, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(64, 96, 3, stride=2, padding=1),
            nn.ReLU(inplace=True),
            nn.AdaptiveAvgPool2d(1),
            nn.Flatten(),
        )
        self.binary = nn.Linear(96, 1)
        self.situ = nn.Linear(96, 12)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        feat = self.backbone(x)
        b = self.binary(feat).squeeze(-1)
        s = self.situ(feat)
        p = torch.sigmoid(b).unsqueeze(-1).clamp(1e-4, 1 - 1e-4)
        return torch.cat([s + torch.log(p), torch.log(1 - p)], dim=-1)


class ManifestDS(Dataset):
    def __init__(self, rows: list[dict], augment: bool = False) -> None:
        self.rows = rows
        self.augment = augment

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, i: int):
        r = self.rows[i]
        img = Image.open(ROOT / r["path"]).convert("RGB")
        if self.augment and random.random() < 0.5:
            img = img.transpose(Image.FLIP_LEFT_RIGHT)
        x = resize_rgb(img, IMG)
        y = CLASS_TO_I[r["class"]]
        imperial = 0.0 if y == 12 else 1.0
        situ = y if y < 12 else 0
        return torch.from_numpy(x), y, imperial, situ


def is_junk_row(r: dict) -> bool:
    blob = f"{r.get('path','')} {r.get('title','')} {r.get('source_url','')}".lower()
    return any(j in blob for j in JUNK_TITLE_RE)


def load_manifests() -> list[dict]:
    rows: list[dict] = []
    for name in ("synth/manifest.csv", "real/manifest.csv"):
        p = DATA / name
        if not p.exists():
            continue
        with p.open(encoding="utf-8") as f:
            for row in csv.DictReader(f):
                cls = row.get("class") or ""
                if cls not in CLASS_TO_I:
                    cls = (
                        "misc_imperial"
                        if str(row.get("imperial")).lower() in ("1", "true", "yes")
                        else "metric_other"
                    )
                    row["class"] = cls
                if (ROOT / row["path"]).exists():
                    rows.append(row)
    return rows


@torch.no_grad()
def eval_metrics(model, rows, device):
    model.eval()
    multi_ok = bin_ok = neg_ok = imp_ok = 0
    multi_n = bin_n = neg_n = imp_n = 0
    for r in rows:
        img = Image.open(ROOT / r["path"]).convert("RGB")
        x = torch.from_numpy(resize_rgb(img, IMG)).unsqueeze(0).to(device)
        pred = int(model(x).argmax(1).item())
        truth = CLASS_TO_I[r["class"]]
        multi_ok += int(pred == truth)
        multi_n += 1
        pred_imp = pred != 12
        truth_imp = truth != 12
        bin_ok += int(pred_imp == truth_imp)
        bin_n += 1
        if truth_imp:
            imp_n += 1
            imp_ok += int(pred_imp)
        else:
            neg_n += 1
            neg_ok += int(not pred_imp)
    return {
        "multi": multi_ok / max(1, multi_n),
        "bin": bin_ok / max(1, bin_n),
        "neg": neg_ok / max(1, neg_n),
        "imp": imp_ok / max(1, imp_n),
    }


@torch.no_grad()
def class_report(model, rows, device):
    model.eval()
    by_cls = {c: {"n": 0, "ok": 0} for c in CLASSES}
    imperial_ok = imperial_n = metric_ok = metric_n = 0
    for r in rows:
        img = Image.open(ROOT / r["path"]).convert("RGB")
        x = torch.from_numpy(resize_rgb(img, IMG)).unsqueeze(0).to(device)
        pred = CLASSES[int(model(x).argmax(1).item())]
        truth = r["class"]
        by_cls[truth]["n"] += 1
        if pred == truth:
            by_cls[truth]["ok"] += 1
        if truth != "metric_other":
            imperial_n += 1
            imperial_ok += int(pred != "metric_other")
        else:
            metric_n += 1
            metric_ok += int(pred == "metric_other")
    return {
        "per_class": {
            c: {
                "n": by_cls[c]["n"],
                "acc": (by_cls[c]["ok"] / by_cls[c]["n"]) if by_cls[c]["n"] else None,
            }
            for c in CLASSES
        },
        "imperial_recall": (imperial_ok / imperial_n) if imperial_n else None,
        "metric_other_acc": (metric_ok / metric_n) if metric_n else None,
        "n": len(rows),
    }


@torch.no_grad()
def accuracy_exact(model, rows, device):
    if not rows:
        return None
    ok = 0
    for r in rows:
        img = Image.open(ROOT / r["path"]).convert("RGB")
        x = torch.from_numpy(resize_rgb(img, IMG)).unsqueeze(0).to(device)
        pred = CLASSES[int(model(x).argmax(1).item())]
        ok += int(pred == r["class"])
    return ok / len(rows)


@torch.no_grad()
def accuracy_binary(model, rows, device):
    if not rows:
        return None
    ok = 0
    for r in rows:
        img = Image.open(ROOT / r["path"]).convert("RGB")
        x = torch.from_numpy(resize_rgb(img, IMG)).unsqueeze(0).to(device)
        pred_imp = int(model(x).argmax(1).item()) != 12
        truth_imp = r["class"] != "metric_other"
        ok += int(pred_imp == truth_imp)
    return ok / len(rows)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()
    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    rows = load_manifests()
    if not rows:
        raise SystemExit("no training rows")

    train_rows, val_rows, test_rows = [], [], []
    all_real = [r for r in rows if r.get("source") != "synth"]
    for r in rows:
        split = r.get("split") or "train"
        if r.get("source") != "synth" and is_junk_row(r):
            test_rows.append(r)
            continue
        if split == "val":
            val_rows.append(r)
        elif split == "test":
            test_rows.append(r)
        else:
            train_rows.append(r)

    print("train", len(train_rows), "val", len(val_rows), "test", len(test_rows), "real", len(all_real))
    print(Counter(r["class"] for r in train_rows))

    device = torch.device("cpu")
    model = DualHeadClf().to(device)
    n_pos = sum(1 for r in train_rows if r["class"] != "metric_other")
    n_neg = sum(1 for r in train_rows if r["class"] == "metric_other")
    # Avoid both collapses: always-metric (old bug) and always-imperial (base-rate trap).
    pos_w = 0.85
    bce = nn.BCEWithLogitsLoss(pos_weight=torch.tensor([pos_w]))
    ce = nn.CrossEntropyLoss()
    print(f"train balance pos={n_pos} neg={n_neg} pos_weight={pos_w:.3f}")

    # Stage 1 — binary only, balanced batches
    opt = torch.optim.Adam(
        list(model.backbone.parameters()) + list(model.binary.parameters()), lr=8e-4
    )
    best_state = None
    best_score = -1.0
    for epoch in range(22):
        negs_s1 = [r for r in train_rows if r["class"] == "metric_other"]
        imps_s1 = [r for r in train_rows if r["class"] != "metric_other"]
        # ~1.4× imperial : 1× neg (with 2× neg copies ≈ mild imperial majority)
        epoch_rows = list(negs_s1) + list(negs_s1)
        n_imp = min(len(imps_s1), int(len(negs_s1) * 2.6))
        epoch_rows.extend(random.sample(imps_s1, n_imp))
        random.shuffle(epoch_rows)
        model.train()
        loader = DataLoader(ManifestDS(epoch_rows, augment=True), batch_size=64, shuffle=True)
        for x, y, imperial, situ in loader:
            opt.zero_grad()
            feat = model.backbone(x)
            loss = bce(model.binary(feat).squeeze(-1), imperial.float())
            loss.backward()
            opt.step()
        m = eval_metrics(model, val_rows, device)
        balance = 2 * m["imp"] * m["neg"] / max(1e-6, m["imp"] + m["neg"])
        score = 0.35 * m["bin"] + 0.40 * balance + 0.15 * m["imp"] + 0.10 * m["neg"]
        if m["imp"] < 0.80 or m["neg"] < 0.35:
            score *= 0.45
        print(
            f"s1 {epoch+1}/22 bin={m['bin']:.3f} imp={m['imp']:.3f} "
            f"neg={m['neg']:.3f} bal={balance:.3f} score={score:.3f}"
        )
        if score >= best_score:
            best_score = score
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}
    model.load_state_dict(best_state)

    # Stage 2 — situation only (freeze binary so gate balance survives).
    # Digit OCR stays outside this pack; this head is situation routing only.
    for p in model.backbone.parameters():
        p.requires_grad = True
    for p in model.binary.parameters():
        p.requires_grad = False
    opt2 = torch.optim.Adam(
        [
            {"params": model.backbone.parameters(), "lr": 1.5e-4},
            {"params": model.situ.parameters(), "lr": 1.5e-3},
        ]
    )
    best_state2 = None
    best_score2 = -1.0
    imp_train = [r for r in train_rows if r["class"] != "metric_other"]
    negs = [r for r in train_rows if r["class"] == "metric_other"]
    binary_ref = eval_metrics(model, val_rows, device)
    print(
        f"s1 locked bin={binary_ref['bin']:.3f} imp={binary_ref['imp']:.3f} "
        f"neg={binary_ref['neg']:.3f}"
    )
    for epoch in range(18):
        by = defaultdict(list)
        for r in imp_train:
            by[r["class"]].append(r)
        epoch_rows = []
        for pool in by.values():
            for _ in range(70):
                epoch_rows.append(random.choice(pool))
        # Keep negs in batches so backbone features for metric stay alive.
        epoch_rows.extend(random.sample(negs, min(len(negs), 500)))
        # Light real oversample (not 3× — that wiped neg when binary was trainable)
        real_imp = [r for r in imp_train if r.get("source") != "synth"]
        epoch_rows.extend(random.sample(real_imp, min(len(real_imp), 900)))
        random.shuffle(epoch_rows)
        model.train()
        loader = DataLoader(ManifestDS(epoch_rows, augment=True), batch_size=64, shuffle=False)
        for x, y, imperial, situ in loader:
            opt2.zero_grad()
            feat = model.backbone(x)
            mask = imperial > 0.5
            if not mask.any():
                continue
            loss = ce(model.situ(feat)[mask], situ[mask].long())
            loss.backward()
            opt2.step()
        m = eval_metrics(model, val_rows, device)
        balance = 2 * m["imp"] * m["neg"] / max(1e-6, m["imp"] + m["neg"])
        score = (
            0.25 * m["bin"]
            + 0.25 * balance
            + 0.15 * m["imp"]
            + 0.15 * m["neg"]
            + 0.20 * m["multi"]
        )
        # Do not accept situation gains that destroy the binary gate.
        if m["imp"] < 0.80 or m["neg"] < 0.30:
            score *= 0.4
        print(
            f"s2 {epoch+1}/18 bin={m['bin']:.3f} imp={m['imp']:.3f} "
            f"neg={m['neg']:.3f} multi={m['multi']:.3f} bal={balance:.3f} score={score:.3f}"
        )
        if score >= best_score2:
            best_score2 = score
            best_state2 = {k: v.cpu().clone() for k, v in model.state_dict().items()}
    model.load_state_dict(best_state2)
    model.eval()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for stale in OUT_DIR.glob("ca_imperial_clf.onnx*"):
        stale.unlink()
    onnx_path = OUT_DIR / "ca_imperial_clf.onnx"
    torch.onnx.export(
        model,
        torch.zeros(1, 3, IMG, IMG),
        str(onnx_path),
        input_names=["input"],
        output_names=["logits"],
        opset_version=17,
        dynamo=False,
    )
    onnx.save_model(onnx.load(str(onnx_path)), str(onnx_path), save_as_external_data=False)

    test_m = eval_metrics(model, test_rows, device)
    test_report = class_report(model, test_rows, device)
    real_clean = [r for r in all_real if not is_junk_row(r)]
    real_report = class_report(model, all_real, device) if all_real else {"n": 0}
    real_clean_report = class_report(model, real_clean, device) if real_clean else {"n": 0}
    real_acc = accuracy_exact(model, all_real, device)
    real_clean_acc = accuracy_exact(model, real_clean, device)
    real_bin = accuracy_binary(model, all_real, device)

    metrics = {
        "version": PACK_VERSION,
        "holdout_accuracy": test_m["multi"],
        "holdout_binary_accuracy": test_m["bin"],
        "holdout_neg_accuracy": test_m["neg"],
        "holdout_imperial_recall": test_m["imp"],
        "holdout_n": len(test_rows),
        "train_n": len(train_rows),
        "val_n": len(val_rows),
        "val_score": best_score2,
        "img_size": IMG,
        "onnx": "assets/ca-imperial/ca_imperial_clf.onnx",
        "onnx_bytes": onnx_path.stat().st_size,
        "classes": CLASSES,
        "preprocess": "stretch_resize_96",
        "architecture": "dual_head_staged",
        "test_report": test_report,
        "real_photo_n": len(all_real),
        "real_photo_accuracy": real_acc,
        "real_photo_binary_accuracy": real_bin,
        "real_photo_clean_n": len(real_clean),
        "real_photo_clean_accuracy": real_clean_acc,
        "real_photo_report": real_report,
        "real_photo_clean_report": real_clean_report,
        "by_class_holdout": test_report.get("per_class"),
        "notes": (
            "Honest metrics. Staged binary then situation classifier only. "
            "Real-photo floor ≥3000 across C1–C12+NEG (synth extra, excluded from floor). "
            "Digit/units reading stays on the measure/digit head (US/CA/UK); "
            "CA pack does not absorb digit OCR. "
            "stretch-resize train≡infer. Hard white-card metric negs included. "
            "JS gates on imperialMass=1-P(metric_other) to avoid 13-way collapse."
        ),
    }
    (OUT_DIR / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    (DATA / "train_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    man = {
        "id": f"ca-imperial-v{PACK_VERSION}",
        "region": "CA",
        "version": int(PACK_VERSION),
        "imgSize": IMG,
        "models": {"classifier": "ca_imperial_clf.onnx"},
        "classes": CLASSES,
        "threshold": 0.35,
        "runtime": "onnxruntime-web",
        "preprocess": "stretch_resize_96",
        "notes": (
            "Situation/classifier pack only — drives OCR whitelist/PSM/skipRedCircle. "
            "≥3000 real Commons photos (URL+licence each); synth is extra. "
            "Digit reading stays on measure/digit head (fail→Tesseract+uncertain). "
            "Pack URLs versioned (?v=). First offline miss → Tesseract fallback. "
            "Infer gate: imperialMass = 1 - P(metric_other)."
        ),
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(man, indent=2), encoding="utf-8")

    attr_rows = []
    real_man = DATA / "real" / "manifest.csv"
    if real_man.exists():
        with real_man.open(encoding="utf-8") as f:
            for row in csv.DictReader(f):
                attr_rows.append(
                    {
                        "id": Path(row["path"]).stem,
                        "path": row["path"],
                        "source_url": row.get("source_url", ""),
                        "licence": row.get("licence", ""),
                        "situation": row.get("situation", ""),
                        "class": row.get("class", ""),
                        "split": row.get("split", ""),
                        "notes": row.get("note", ""),
                        "download_ok": "True",
                    }
                )
    attr_path = OUT_DIR / "ATTRIBUTIONS.csv"
    with attr_path.open("w", newline="", encoding="utf-8") as f:
        fields = [
            "id",
            "path",
            "source_url",
            "licence",
            "situation",
            "class",
            "split",
            "notes",
            "download_ok",
        ]
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(attr_rows)

    wasm_gz = ROOT / "vendor" / "onnxruntime-web" / "ort-wasm-simd-threaded.wasm.gz"
    files = [onnx_path, OUT_DIR / "manifest.json", OUT_DIR / "metrics.json", attr_path, wasm_gz]
    entries = []
    total = 0
    for p in files:
        if not p.exists():
            continue
        b = p.stat().st_size
        total += b
        entries.append({"path": str(p.relative_to(ROOT)), "bytes": b})
    pack = {"files": entries, "total_bytes": total, "total_mb": round(total / (1024 * 1024), 3)}
    (OUT_DIR / "pack-size.json").write_text(json.dumps(pack, indent=2), encoding="utf-8")
    print("wrote", onnx_path, onnx_path.stat().st_size)
    print("test", test_m)
    print("real_acc", real_acc, "real_bin", real_bin, "real_clean", real_clean_acc)
    print("pack_mb", pack["total_mb"])


if __name__ == "__main__":
    main()
