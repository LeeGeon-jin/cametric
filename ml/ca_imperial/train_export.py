#!/usr/bin/env python3
"""Train tiny CA imperial-content classifier from synth (+ optional downloads) → ONNX."""
from __future__ import annotations

import csv
import json
import random
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset

ROOT = Path(__file__).resolve().parents[2]
SYNTH = ROOT / "ml" / "ca_imperial" / "data" / "synth"
DL = ROOT / "ml" / "ca_imperial" / "data" / "download"
PACK = ROOT / "assets" / "ca-imperial"
IMG = 96


class TinyClf(nn.Module):
    """~100k params — content-learned imperial vs not (no hand category head)."""

    def __init__(self) -> None:
        super().__init__()
        self.net = nn.Sequential(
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
            nn.Linear(96, 1),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x).squeeze(-1)


def load_rows() -> list[dict]:
    rows = []
    man = SYNTH / "manifest.csv"
    if man.is_file():
        with man.open(encoding="utf-8") as f:
            for r in csv.DictReader(f):
                r["imperial"] = str(r["imperial"]).lower() in {"1", "true", "yes"}
                rows.append(r)
    # Downloads: treat successful downloads as imperial-positive content samples
    attr = DL / "ATTRIBUTIONS.csv"
    if attr.is_file():
        with attr.open(encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if str(r.get("download_ok")).lower() not in {"1", "true", "yes"}:
                    continue
                path = r.get("path") or ""
                if not path or not (ROOT / path).is_file():
                    continue
                # Skip milk/fuel etc. not in curated list; curated list already excludes speed
                rows.append(
                    {
                        "path": path,
                        "split": "train",
                        "imperial": True,
                        "situation": r.get("situation") or "DL",
                        "gt_text": r.get("notes") or "",
                        "hint": "download",
                        "source": "download",
                        "licence": r.get("licence") or "unknown",
                        "source_url": r.get("source_url") or "",
                    }
                )
    return rows


class ImgDS(Dataset):
    def __init__(self, rows: list[dict], train: bool) -> None:
        self.rows = rows
        self.train = train

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, i: int):
        r = self.rows[i]
        img = Image.open(ROOT / r["path"]).convert("RGB").resize((IMG, IMG), Image.BILINEAR)
        arr = np.asarray(img, dtype=np.float32) / 255.0
        if self.train and random.random() < 0.5:
            arr = np.flip(arr, axis=1).copy()
        x = torch.from_numpy(arr).permute(2, 0, 1)
        y = torch.tensor(1.0 if r["imperial"] else 0.0)
        return x, y


@torch.no_grad()
def eval_acc(model: nn.Module, loader: DataLoader, device: torch.device) -> float:
    model.eval()
    correct = 0
    total = 0
    for x, y in loader:
        x, y = x.to(device), y.to(device)
        logit = model(x)
        pred = (torch.sigmoid(logit) >= 0.5).float()
        correct += (pred == y).sum().item()
        total += y.numel()
    return correct / max(1, total)


def main() -> None:
    rows = load_rows()
    train_rows = [r for r in rows if r["split"] == "train"]
    hold_rows = [r for r in rows if r["split"] == "holdout"]
    if not hold_rows:
        # carve a holdout
        random.Random(0).shuffle(train_rows)
        n = max(40, len(train_rows) // 8)
        hold_rows = train_rows[:n]
        train_rows = train_rows[n:]
    assert train_rows, "no training rows — run synthesize.py first"

    device = torch.device("cpu")
    model = TinyClf().to(device)
    opt = torch.optim.Adam(model.parameters(), lr=8e-4)
    n_pos = sum(1 for r in train_rows if r["imperial"])
    n_neg = max(1, len(train_rows) - n_pos)
    # weight positives down slightly / negatives up so metric-skip signs aren't ignored
    pos_weight = torch.tensor([n_neg / max(1, n_pos)], device=device)
    loss_fn = nn.BCEWithLogitsLoss(pos_weight=pos_weight)
    train_loader = DataLoader(ImgDS(train_rows, True), batch_size=64, shuffle=True, num_workers=0)
    hold_loader = DataLoader(ImgDS(hold_rows, False), batch_size=64, shuffle=False)

    best_score = -1.0
    best_acc = 0.0
    best_state = None
    for epoch in range(14):
        model.train()
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            loss = loss_fn(model(x), y)
            loss.backward()
            opt.step()
        acc = eval_acc(model, hold_loader, device)
        neg_rows = [r for r in hold_rows if not r["imperial"]]
        neg_acc = (
            eval_acc(model, DataLoader(ImgDS(neg_rows, False), batch_size=64), device) if neg_rows else 0
        )
        score = 0.7 * acc + 0.3 * neg_acc
        print(f"epoch {epoch+1} holdout_acc={acc:.4f} neg_acc={neg_acc:.4f} score={score:.4f}")
        if score >= best_score:
            best_score = score
            best_acc = acc
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    if best_state:
        model.load_state_dict(best_state)
    model.eval()

    PACK.mkdir(parents=True, exist_ok=True)
    onnx_path = PACK / "ca_imperial_clf.onnx"
    for stale in PACK.glob("ca_imperial_clf.onnx*"):
        stale.unlink()
    dummy = torch.randn(1, 3, IMG, IMG)
    torch.onnx.export(
        model,
        dummy,
        str(onnx_path),
        input_names=["input"],
        output_names=["logit"],
        dynamic_axes={"input": {0: "batch"}, "logit": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    # Ensure single-file ONNX (no external .data)
    try:
        import onnx

        m = onnx.load(str(onnx_path))
        onnx.save_model(m, str(onnx_path), save_as_external_data=False)
    except Exception as e:  # noqa: BLE001
        print("onnx re-save note:", e)

    # Metrics on holdout with per-situation honesty
    by_sit: dict[str, list[int]] = {}
    model.eval()
    with torch.no_grad():
        for r in hold_rows:
            img = Image.open(ROOT / r["path"]).convert("RGB").resize((IMG, IMG), Image.BILINEAR)
            arr = np.asarray(img, dtype=np.float32) / 255.0
            x = torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0)
            p = torch.sigmoid(model(x)).item()
            pred = 1 if p >= 0.5 else 0
            truth = 1 if r["imperial"] else 0
            ok = int(pred == truth)
            sit = r.get("situation") or "?"
            by_sit.setdefault(sit, []).append(ok)

    metrics = {
        "holdout_accuracy": best_acc,
        "selection_score": best_score,
        "holdout_n": len(hold_rows),
        "train_n": len(train_rows),
        "img_size": IMG,
        "onnx": str(onnx_path.relative_to(ROOT)),
        "onnx_bytes": onnx_path.stat().st_size,
        "params": sum(p.numel() for p in model.parameters()),
        "by_situation_holdout": {k: {"n": len(v), "acc": sum(v) / len(v)} for k, v in sorted(by_sit.items())},
    }
    (PACK / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    (PACK / "manifest.json").write_text(
        json.dumps(
            {
                "id": "ca-imperial-v1",
                "region": "CA",
                "version": 1,
                "imgSize": IMG,
                "models": {
                    "classifier": "ca_imperial_clf.onnx",
                },
                "threshold": 0.5,
                "runtime": "onnxruntime-web",
                "notes": "Content-trained imperial-relevant detector; not a hand category taxonomy.",
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
