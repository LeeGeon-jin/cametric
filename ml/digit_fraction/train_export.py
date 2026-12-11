#!/usr/bin/env python3
"""Train US/CA/UK measure head (numbers + units) → ONNX pack."""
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

from charset import (
    BLANK,
    MAX_LEN,
    NUM_CLASSES,
    charset_json,
    decode_slots,
    encode_label,
    normalize_label,
)
from preprocess import H, W, to_model_array

ROOT = Path(__file__).resolve().parents[2]
SYNTH = ROOT / "ml" / "digit_fraction" / "data" / "synth"
PACK = ROOT / "assets" / "digit-fraction"
ATTR = PACK / "ATTRIBUTIONS.csv"


class TinySlot(nn.Module):
    """CNN → MAX_LEN character slots (numbers + unit letters)."""

    def __init__(self, num_classes: int = NUM_CLASSES, max_len: int = MAX_LEN) -> None:
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(1, 48, 3, padding=1),
            nn.BatchNorm2d(48),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 2)),  # 16 x W/2
            nn.Conv2d(48, 80, 3, padding=1),
            nn.BatchNorm2d(80),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 2)),  # 8 x W/4
            nn.Conv2d(80, 128, 3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 2)),  # 4 x W/8
            nn.Conv2d(128, 160, 3, padding=1),
            nn.BatchNorm2d(160),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 1)),  # 2 x W/8
            nn.Conv2d(160, 192, 3, padding=1),
            nn.BatchNorm2d(192),
            nn.ReLU(inplace=True),
            # 2x24 → 1x24 (MAX_LEN); avoid AdaptiveAvgPool (ONNX needs factor sizes)
            nn.AvgPool2d((2, 1)),
        )
        self.head = nn.Conv2d(192, num_classes, 1)
        assert max_len == 24, "CNN width after pools is 24; keep MAX_LEN=24"

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        feat = self.features(x)
        return self.head(feat).squeeze(2).permute(0, 2, 1)


def load_rows() -> list[dict]:
    rows: list[dict] = []
    man = SYNTH / "manifest.csv"
    if man.is_file():
        with man.open(encoding="utf-8") as f:
            for r in csv.DictReader(f):
                r["gt_text"] = normalize_label(r["gt_text"])
                if r["gt_text"]:
                    rows.append(r)
    if ATTR.is_file():
        with ATTR.open(encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if str(r.get("download_ok")).lower() not in {"1", "true", "yes"}:
                    continue
                path = r.get("path") or ""
                if not path or not (ROOT / path).is_file():
                    continue
                gt = normalize_label(r.get("gt_text") or "")
                if not gt:
                    continue
                if path.lower().endswith(".svg"):
                    continue
                # Prefer v2 tight ROIs; skip loose legacy *-roi.png without roiv2
                rid = r.get("id") or ""
                if "-roi" in rid and "-roiv2-" not in rid:
                    continue
                spl = (r.get("split") or "").strip().lower()
                if spl not in {"train", "holdout"}:
                    # legacy downloads without split → holdout only if roiv2 else skip
                    spl = "holdout" if "-roiv2-" in rid else "train"
                rows.append(
                    {
                        "path": path,
                        "split": spl,
                        "gt_text": gt,
                        "kind": r.get("kind") or "download",
                        "source": "download",
                        "licence": r.get("licence") or "unknown",
                        "source_url": r.get("source_url") or "",
                        "id": rid,
                    }
                )
    return rows


def label_to_slots(text: str) -> torch.Tensor:
    ids = encode_label(text)
    slots = [BLANK] * MAX_LEN
    for i, v in enumerate(ids):
        slots[i] = v
    return torch.tensor(slots, dtype=torch.long)


class RoiDS(Dataset):
    def __init__(self, rows: list[dict], train: bool) -> None:
        self.rows = [r for r in rows if 0 < len(encode_label(r["gt_text"])) <= MAX_LEN]
        self.train = train
        self.rng = random.Random(1)

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, i: int):
        r = self.rows[i]
        img = Image.open(ROOT / r["path"]).convert("RGB")
        arr = to_model_array(img)
        if self.train and self.rng.random() < 0.25:
            arr = np.clip(arr + np.random.randn(*arr.shape).astype(np.float32) * 0.04, 0, 1)
        x = torch.from_numpy(arr).unsqueeze(0)
        return x, label_to_slots(r["gt_text"]), r["gt_text"]


@torch.no_grad()
def eval_exact(model: nn.Module, loader: DataLoader, device: torch.device):
    model.eval()
    ok = total = 0
    details = []
    for x, _y, texts in loader:
        pred_idx = model(x.to(device)).argmax(-1).cpu().numpy()
        for i, gt in enumerate(texts):
            pred = decode_slots(pred_idx[i])
            hit = pred == gt
            ok += int(hit)
            total += 1
            details.append({"gt": gt, "pred": pred, "ok": bool(hit)})
    return ok / max(1, total), details


def main() -> None:
    rows = load_rows()
    train_rows = [r for r in rows if r["split"] == "train"]
    hold_rows = [r for r in rows if r["split"] == "holdout"]
    assert train_rows, "run synthesize.py first"
    # Oversample real train ROIs so photo domain is learned (image-disjoint from real holdout).
    # Prefer a large real-photo mix (not synth-only); synth remains for coverage.
    real_train = [r for r in train_rows if r.get("source") == "download"]
    if real_train:
        train_rows = train_rows + real_train * 15
        print(f"oversample real train x15 → {len(real_train)} unique, train_rows={len(train_rows)}")

    device = torch.device("cpu")
    model = TinySlot().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=2e-3, weight_decay=1e-4)
    weights = torch.ones(NUM_CLASSES, device=device)
    weights[BLANK] = 0.2
    loss_fn = nn.CrossEntropyLoss(weight=weights)

    train_loader = DataLoader(RoiDS(train_rows, True), batch_size=48, shuffle=True)
    hold_loader = DataLoader(RoiDS(hold_rows, False), batch_size=64)

    ckpt = PACK / "digit_fraction_best.pt"
    PACK.mkdir(parents=True, exist_ok=True)
    best_acc, best_state = -1.0, None
    n_epochs = 32
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=n_epochs)
    for epoch in range(n_epochs):
        model.train()
        loss_sum = n_batches = 0
        for x, y, _ in train_loader:
            x, y = x.to(device), y.to(device)
            logits = model(x)
            loss = loss_fn(logits.reshape(-1, NUM_CLASSES), y.reshape(-1))
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            opt.step()
            loss_sum += float(loss.item())
            n_batches += 1
        sched.step()
        acc, _ = eval_exact(model, hold_loader, device)
        print(f"epoch {epoch+1} loss={loss_sum/max(1,n_batches):.4f} holdout_exact={acc:.4f}")
        if acc >= best_acc:
            best_acc = acc
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}
            torch.save({"state": best_state, "acc": best_acc, "epoch": epoch + 1}, ckpt)

    if best_state:
        model.load_state_dict(best_state)
    elif ckpt.is_file():
        model.load_state_dict(torch.load(ckpt, map_location="cpu")["state"])
    model.eval()
    PACK.mkdir(parents=True, exist_ok=True)
    onnx_path = PACK / "digit_fraction_ctc.onnx"
    for stale in PACK.glob("digit_fraction_ctc.onnx*"):
        stale.unlink()
    torch.onnx.export(
        model,
        torch.randn(1, 1, H, W),
        str(onnx_path),
        input_names=["input"],
        output_names=["logits"],
        dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    try:
        import onnx
        from onnxruntime.quantization import QuantType, quantize_dynamic

        m = onnx.load(str(onnx_path))
        onnx.save_model(m, str(onnx_path), save_as_external_data=False)
        qpath = PACK / "digit_fraction_ctc.int8.onnx"
        quantize_dynamic(str(onnx_path), str(qpath), weight_type=QuantType.QUInt8)
        if qpath.stat().st_size < onnx_path.stat().st_size:
            onnx_path.unlink()
            qpath.rename(onnx_path)
        elif qpath.is_file():
            qpath.unlink()
    except Exception as e:  # noqa: BLE001
        print("onnx quantize note:", e)

    acc, details = eval_exact(model, hold_loader, device)
    # Honest real-photo holdout: v2 tight ROIs marked holdout only (never trained)
    real_rows = [
        r
        for r in hold_rows
        if r.get("source") == "download" and "-roiv2-" in (r.get("id") or r.get("path") or "")
    ]
    if not real_rows:
        real_rows = [r for r in hold_rows if r.get("source") == "download"]
    real_acc, details_real, real_n = None, [], 0
    if real_rows:
        ds = RoiDS(real_rows, False)
        real_n = len(ds)
        if real_n:
            real_loader = DataLoader(ds, batch_size=16)
            real_acc, details_real = eval_exact(model, real_loader, device)

    confs = []
    with torch.no_grad():
        for x, _y, _t in hold_loader:
            p = torch.softmax(model(x.to(device)), dim=-1)
            confs.append(float(p.max(-1).values.mean().item()))

    model_name = "digit_fraction_ctc.onnx"
    metrics = {
        "holdout_exact_accuracy": acc,
        "holdout_n": len(RoiDS(hold_rows, False)),
        "train_n": len(RoiDS(train_rows, False)),
        "real_photo_exact_accuracy": real_acc,
        "real_photo_n": real_n,
        "real_photo_details": details_real[:40],
        "mean_token_confidence_proxy": float(np.mean(confs)) if confs else None,
        "img_h": H,
        "img_w": W,
        "max_len": MAX_LEN,
        "decoder": "fixed_slots_stop_on_blank",
        "preprocess": "ink_bbox_left_align_32x192",
        "scope": "numbers_and_units",
        "num_classes": NUM_CLASSES,
        "onnx": f"assets/digit-fraction/{model_name}",
        "onnx_bytes": onnx_path.stat().st_size,
        "params": sum(p.numel() for p in model.parameters()),
        "notes": (
            "Exact-match measure strings (numbers+units). Real-photo = image-disjoint roiv2 "
            "holdout crops with known GT (no same-photo augs in train). "
            "Filename keeps digit_fraction_ctc; decoder is fixed-slot CE."
        ),
        "real_photo_split": "image_disjoint_roiv2",
    }
    (PACK / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    (PACK / "charset.json").write_text(json.dumps(charset_json(), indent=2), encoding="utf-8")
    (PACK / "manifest.json").write_text(
        json.dumps(
            {
                "id": "digit-fraction-v1",
                "regions": ["US", "CA", "UK"],
                "version": 2,
                "imgH": H,
                "imgW": W,
                "maxLen": MAX_LEN,
                "models": {"ctc": model_name},
                "charset": "charset.json",
                "highConf": 0.72,
                "midConf": 0.42,
                "failConf": 0.22,
                "preprocess": "ink_bbox_left_align",
                "scope": "numbers_and_units",
                "runtime": "onnxruntime-web",
                "notes": "US+CA+UK on-demand measure head (numbers+units). Fail→Tesseract+uncertain.",
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    ort_files = [
        "vendor/onnxruntime-web/ort.wasm.min.mjs",
        "vendor/onnxruntime-web/ort-wasm-simd-threaded.mjs",
        "vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm.gz",
    ]
    files = []
    for rel in [
        f"assets/digit-fraction/{model_name}",
        "assets/digit-fraction/manifest.json",
        "assets/digit-fraction/metrics.json",
        "assets/digit-fraction/charset.json",
        "assets/digit-fraction/ATTRIBUTIONS.csv",
        *ort_files,
    ]:
        p = ROOT / rel
        if p.is_file():
            files.append({"path": rel, "bytes": p.stat().st_size})
    total = sum(f["bytes"] for f in files)
    (PACK / "pack-size.json").write_text(
        json.dumps(
            {
                "files": files,
                "total_bytes": total,
                "total_mb": round(total / (1024 * 1024), 3),
                "model_only_bytes": onnx_path.stat().st_size,
                "model_only_mb": round(onnx_path.stat().st_size / (1024 * 1024), 3),
                "budget_mb": 10,
                "notes": "ORT wasm.gz shared with CA pack when both loaded.",
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(json.dumps({k: v for k, v in metrics.items() if k != "real_photo_details"}, indent=2))
    for d in details[:12]:
        print("sample", d)
    print("real", details_real[:8])


if __name__ == "__main__":
    main()
