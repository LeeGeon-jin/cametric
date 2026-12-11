"""Shared train/infer preprocess: ink bbox → left-aligned HxW grayscale."""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageOps

H, W = 32, 192


def ink_bbox(arr: np.ndarray, thresh: float = 0.85) -> tuple[int, int, int, int]:
    ink = arr < thresh
    if not ink.any():
        return 0, 0, arr.shape[0], arr.shape[1]
    ys = np.where(ink.any(axis=1))[0]
    xs = np.where(ink.any(axis=0))[0]
    return int(ys[0]), int(xs[0]), int(ys[-1]) + 1, int(xs[-1]) + 1


def to_model_array(img: Image.Image) -> np.ndarray:
    g = ImageOps.grayscale(img)
    arr = np.asarray(g, dtype=np.float32) / 255.0
    y0, x0, y1, x1 = ink_bbox(arr)
    pad = 2
    y0 = max(0, y0 - pad)
    x0 = max(0, x0 - pad)
    y1 = min(arr.shape[0], y1 + pad)
    x1 = min(arr.shape[1], x1 + pad)
    crop = arr[y0:y1, x0:x1]
    ch, cw = crop.shape
    if ch < 1 or cw < 1:
        return np.ones((H, W), dtype=np.float32)
    scale = H / ch
    nw = max(1, min(W, int(round(cw * scale))))
    pil = Image.fromarray((crop * 255).astype(np.uint8), mode="L").resize((nw, H), Image.BILINEAR)
    resized = np.asarray(pil, dtype=np.float32) / 255.0
    out = np.ones((H, W), dtype=np.float32)
    out[:, :nw] = resized
    return out
