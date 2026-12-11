"""Shared stretch-resize preprocess — must match js/ca-imperial.js canvasToTensor."""
from __future__ import annotations

import numpy as np
from PIL import Image

IMG = 96


def letterbox_rgb(img: Image.Image, size: int = IMG) -> np.ndarray:
    """Name kept for call-sites; implements stretch-resize (train≡infer)."""
    return resize_rgb(img, size)


def resize_rgb(img: Image.Image, size: int = IMG) -> np.ndarray:
    """Return float32 CHW array in [0,1] — identical to browser canvasToTensor."""
    img = img.convert("RGB").resize((size, size), Image.BILINEAR)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    return arr.transpose(2, 0, 1)  # CHW
