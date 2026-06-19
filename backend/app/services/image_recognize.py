import base64
import io

import pytesseract
from PIL import Image, ImageEnhance, ImageFilter, ImageOps


def _preprocess_for_ocr(image: Image.Image) -> Image.Image:
    image = ImageOps.exif_transpose(image)
    if image.mode not in ("RGB", "L"):
        image = image.convert("RGB")

    width, height = image.size
    if max(width, height) < 1200:
        scale = 1200 / max(width, height)
        image = image.resize(
            (int(width * scale), int(height * scale)),
            Image.Resampling.LANCZOS,
        )

    gray = ImageOps.grayscale(image)
    gray = ImageOps.autocontrast(gray)
    gray = ImageEnhance.Contrast(gray).enhance(1.6)
    gray = gray.filter(ImageFilter.SHARPEN)
    return gray


def _run_ocr(image: Image.Image) -> str:
    configs = ("--psm 6", "--psm 11", "--psm 3", "--psm 4")
    best = ""
    for config in configs:
        text = pytesseract.image_to_string(image, lang="rus+eng", config=config)
        cleaned = text.strip()
        if len(cleaned) > len(best):
            best = cleaned
    return best


def extract_text_from_base64(image_base64: str) -> str:
    data = image_base64.strip()
    if "," in data:
        data = data.split(",", 1)[1]
    raw = base64.b64decode(data)
    image = Image.open(io.BytesIO(raw))
    processed = _preprocess_for_ocr(image)
    return _run_ocr(processed)
