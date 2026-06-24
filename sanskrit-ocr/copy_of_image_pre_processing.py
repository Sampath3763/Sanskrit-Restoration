"""Image preprocessing helpers for Sanskrit OCR input."""

from __future__ import annotations

import os
from datetime import datetime
from pathlib import Path
from tkinter import Tk, filedialog

import cv2
import matplotlib.pyplot as plt
import numpy as np


def preprocess_image(
    image_path: str | Path,
    output_dir: str | Path | None = None,
    show_steps: bool = False,
) -> tuple[Path, dict[str, Path]]:
    path = Path(image_path)
    if not path.is_file():
        raise FileNotFoundError(f"Image not found: {path}")
    image = cv2.imread(str(path))
    if image is None:
        raise ValueError(f"Failed to load image: {path}")
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    denoise = cv2.fastNlMeansDenoising(gray, None, 30, 7, 21)
    clahe = cv2.createCLAHE(clipLimit=3.5, tileGridSize=(8, 8))
    contrast = clahe.apply(denoise)
    kernel = np.array([[0, -1, 0], [-1, 5, -1], [0, -1, 0]])
    sharp = cv2.filter2D(contrast, -1, kernel)
    _, otsu = cv2.threshold(sharp, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    adaptive = cv2.adaptiveThreshold(
        sharp,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        15,
        3,
    )
    adaptive2 = cv2.adaptiveThreshold(
        contrast,
        255,
        cv2.ADAPTIVE_THRESH_MEAN_C,
        cv2.THRESH_BINARY,
        21,
        5,
    )
    bg = cv2.GaussianBlur(gray, (55, 55), 0)
    normalized = cv2.divide(gray, bg, scale=255)
    morph_kernel = np.ones((2, 2), np.uint8)
    cleaned = cv2.morphologyEx(adaptive, cv2.MORPH_CLOSE, morph_kernel)
    if show_steps:
        _display_pipeline(image, contrast, sharp, otsu, adaptive, adaptive2, normalized, cleaned)
    base_output = Path(output_dir) if output_dir else Path(__file__).resolve().parent / "outputs"
    base_output.mkdir(parents=True, exist_ok=True)
    job_id = datetime.now().strftime("%Y%m%d%H%M%S%f")
    stage_images = {
        "contrast": contrast,
        "sharpened": sharp,
        "otsu": otsu,
        "adaptive_gaussian": adaptive,
        "adaptive_mean": adaptive2,
        "normalized": normalized,
        "cleaned": cleaned,
    }
    stage_paths: dict[str, Path] = {}
    for stage, img in stage_images.items():
        img_to_save = img
        if img_to_save.dtype != np.uint8:
            img_to_save = cv2.normalize(img_to_save, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)
        save_path = base_output / f"{path.stem}_{job_id}_{stage}.png"
        cv2.imwrite(str(save_path), img_to_save)
        stage_paths[stage] = save_path
    return stage_paths["cleaned"], stage_paths


def _display_pipeline(*images) -> None:
    titles = [
        "Original",
        "Contrast",
        "Sharpened",
        "Otsu",
        "Adaptive Gaussian",
        "Adaptive Mean",
        "Normalized",
        "Final Cleaned",
    ]
    plt.figure(figsize=(18, 10))
    for idx, img in enumerate(images):
        plt.subplot(2, 4, idx + 1)
        if idx == 0:
            plt.imshow(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
        else:
            plt.imshow(img, cmap="gray")
        plt.title(titles[idx])
        plt.axis("off")
    plt.tight_layout()
    plt.show()


def _select_image_via_dialog() -> Path:
    Tk().withdraw()
    img_path = filedialog.askopenfilename(
        title="Select an Image",
        filetypes=[("Image Files", "*.jpg *.jpeg *.png *.bmp *.tiff")],
    )
    if not img_path:
        raise ValueError("No file selected")
    return Path(img_path)


def main() -> None:
    selected = _select_image_via_dialog()
    cleaned_path, stage_paths = preprocess_image(selected, show_steps=True)
    print("Cleaned image saved at:", cleaned_path)
    print("All stages:")
    for label, path in stage_paths.items():
        print(f"  {label}: {path}")


if __name__ == "__main__":
    main()