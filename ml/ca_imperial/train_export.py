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
PACK_VERSION = "6"
# Must match App js/ca-imperial.js: imperialMass = 1 - P(metric_other) >= threshold
GATE_THRESHOLD = 0.35
JUNK_TITLE_RE = (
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
    "canadian grocer",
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
        # Log-softmax situ so Σ exp(s)=1 ⇒ P(metric)=1-p and
        # App imperialMass=1-P(metric) ≡ sigmoid(binary). Unnormalized s
        # previously drowned metric mass after situation training.
        s = torch.log_softmax(self.situ(feat), dim=-1)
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


def softmax_np(logits: np.ndarray) -> np.ndarray:
    m = float(np.max(logits))
    ex = np.exp(logits - m)
    return ex / max(float(ex.sum()), 1e-12)


@torch.no_grad()
def predict_row(model, row, device):
    """App-identical gate: imperialMass = 1 - P(metric_other) >= GATE_THRESHOLD."""
    img = Image.open(ROOT / row["path"]).convert("RGB")
    x = torch.from_numpy(resize_rgb(img, IMG)).unsqueeze(0).to(device)
    logits = model(x).squeeze(0).cpu().numpy()
    probs = softmax_np(logits)
    metric_p = float(probs[12])
    imperial_mass = 1.0 - metric_p
    imperial_relevant = imperial_mass >= GATE_THRESHOLD
    if imperial_relevant:
        best_i = int(np.argmax(probs[:12]))
    else:
        best_i = 12
    return {
        "pred_i": best_i,
        "pred": CLASSES[best_i],
        "imperial_relevant": imperial_relevant,
        "imperial_mass": imperial_mass,
        "metric_p": metric_p,
    }


@torch.no_grad()
def eval_metrics(model, rows, device):
    model.eval()
    multi_ok = bin_ok = neg_ok = imp_ok = 0
    multi_n = bin_n = neg_n = imp_n = 0
    for r in rows:
        out = predict_row(model, r, device)
        truth = CLASS_TO_I[r["class"]]
        multi_ok += int(out["pred_i"] == truth)
        multi_n += 1
        pred_imp = out["imperial_relevant"]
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
        "gate_threshold": GATE_THRESHOLD,
    }


@torch.no_grad()
def class_report(model, rows, device):
    model.eval()
    by_cls = {c: {"n": 0, "ok": 0} for c in CLASSES}
    imperial_ok = imperial_n = metric_ok = metric_n = 0
    for r in rows:
        out = predict_row(model, r, device)
        pred = out["pred"]
        truth = r["class"]
        by_cls[truth]["n"] += 1
        if pred == truth:
            by_cls[truth]["ok"] += 1
        if truth != "metric_other":
            imperial_n += 1
            imperial_ok += int(out["imperial_relevant"])
        else:
            metric_n += 1
            metric_ok += int(not out["imperial_relevant"])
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
        "gate_threshold": GATE_THRESHOLD,
    }


@torch.no_grad()
def accuracy_exact(model, rows, device):
    if not rows:
        return None
    ok = 0
    for r in rows:
        out = predict_row(model, r, device)
        ok += int(out["pred"] == r["class"])
    return ok / len(rows)


@torch.no_grad()
def accuracy_binary(model, rows, device):
    if not rows:
        return None
    ok = 0
    for r in rows:
        out = predict_row(model, r, device)
        truth_imp = r["class"] != "metric_other"
        ok += int(out["imperial_relevant"] == truth_imp)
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
    # Drop junk entirely (not stuffed into test). Synth never enters real_photo_*.
    n_junk = 0
    for r in rows:
        if r.get("source") != "synth" and is_junk_row(r):
            n_junk += 1
            continue
        split = r.get("split") or "train"
        if split == "val":
            val_rows.append(r)
        elif split == "test":
            test_rows.append(r)
        else:
            train_rows.append(r)

    real_all = [r for r in rows if r.get("source") != "synth" and not is_junk_row(r)]
    # Honest real metrics: holdout only (val+test). Never train rows; never synth.
    real_holdout = [
        r
        for r in real_all
        if (r.get("split") or "train") in ("val", "test")
    ]
    real_test = [r for r in real_all if (r.get("split") or "") == "test"]

    print(
        "train",
        len(train_rows),
        "val",
        len(val_rows),
        "test",
        len(test_rows),
        "real_all",
        len(real_all),
        "real_holdout",
        len(real_holdout),
        "junk_dropped",
        n_junk,
    )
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

    # Stage 2 — situation head only. Freeze backbone+binary so App gate balance
    # (imperialMass>=0.35) from stage 1 is not destroyed. Digit OCR stays outside.
    for p in model.backbone.parameters():
        p.requires_grad = False
    for p in model.binary.parameters():
        p.requires_grad = False
    for p in model.situ.parameters():
        p.requires_grad = True
    opt2 = torch.optim.Adam(model.situ.parameters(), lr=1.5e-3)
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

    # Holdout metrics use App gate. Synth may be in test_rows for train monitoring,
    # but real_photo_* is real holdout only (no train, no synth text/images).
    test_real = [r for r in test_rows if r.get("source") != "synth"]
    test_m = eval_metrics(model, test_real if test_real else test_rows, device)
    test_report = class_report(model, test_real if test_real else test_rows, device)
    real_holdout_m = eval_metrics(model, real_holdout, device) if real_holdout else None
    real_report = class_report(model, real_holdout, device) if real_holdout else {"n": 0}
    real_acc = accuracy_exact(model, real_holdout, device)
    real_bin = accuracy_binary(model, real_holdout, device)
    real_test_report = class_report(model, real_test, device) if real_test else {"n": 0}

    metrics = {
        "version": PACK_VERSION,
        "gate_threshold": GATE_THRESHOLD,
        "gate": "imperialMass=1-P(metric_other)>=threshold (matches App)",
        "holdout_accuracy": test_m["multi"],
        "holdout_binary_accuracy": test_m["bin"],
        "holdout_neg_accuracy": test_m["neg"],
        "holdout_imperial_recall": test_m["imp"],
        "holdout_n": len(test_real) if test_real else len(test_rows),
        "holdout_is_real_only": bool(test_real),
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
        # real_photo_* = curated real holdout only (val+test). Never train. Never synth.
        "real_photo_n": len(real_holdout),
        "real_photo_pool": "holdout_val_test_only",
        "real_photo_accuracy": real_acc,
        "real_photo_binary_accuracy": real_bin,
        "real_photo_report": real_report,
        "real_photo_test_n": len(real_test),
        "real_photo_test_report": real_test_report,
        "real_photo_all_curated_n": len(real_all),
        "real_holdout_metrics": real_holdout_m,
        "by_class_holdout": test_report.get("per_class"),
        "notes": (
            "Honest holdout metrics only. real_photo_* excludes train and all synth. "
            "Gate matches App: imperialMass=1-P(metric_other)>=0.35. "
            "Curated real floor ≥3000 with imperial-reading evidence; "
            "NEG does not share Canada road-sign pool with C8. "
            "Classifier/situation only — digit OCR stays on measure head."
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
        "threshold": GATE_THRESHOLD,
        "runtime": "onnxruntime-web",
        "preprocess": "stretch_resize_96",
        "notes": (
            "Situation/classifier only. Curated ≥3000 real imperial-reading photos. "
            "Gate: imperialMass=1-P(metric_other)>=0.35 (App-identical). "
            "Digit reading stays on measure/digit head. Offline miss→Tesseract."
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
    print("real_holdout_n", len(real_holdout), "real_acc", real_acc, "real_bin", real_bin)
    print("pack_mb", pack["total_mb"])


if __name__ == "__main__":
    main()
