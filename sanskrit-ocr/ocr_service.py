"""
Sanskrit OCR Service
Standalone script that can be called from Node.js to preprocess images and extract text.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import google.generativeai as genai
from PIL import Image
from dotenv import load_dotenv

from copy_of_image_pre_processing import preprocess_image

# Load environment variables
load_dotenv()

def run_ocr_service(input_image_path: str, output_dir: str | None = None) -> dict:
    """
    Run full OCR pipeline: preprocessing + Gemini extraction.

    Args:
        input_image_path: Path to the input image
        output_dir: Optional output directory for preprocessed images

    Returns:
        Dictionary with:
        - success: bool
        - preprocessed_image_path: str (path to cleaned image)
        - ocr_text: str (extracted Sanskrit text)
        - error: str | None (error message if failed)
        - stage_paths: dict (all preprocessing stage paths)
    """
    try:
        # Validate input
        input_path = Path(input_image_path)
        if not input_path.is_file():
            return {
                "success": False,
                "error": f"Input image not found: {input_image_path}",
                "preprocessed_image_path": None,
                "ocr_text": "",
                "stage_paths": {}
            }

        # Run preprocessing
        cleaned_path, stage_paths = preprocess_image(
            input_path,
            output_dir=output_dir,
            show_steps=False
        )

        # Configure Gemini
        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            return {
                "success": False,
                "error": "GEMINI_API_KEY not configured",
                "preprocessed_image_path": str(cleaned_path),
                "ocr_text": "",
                "stage_paths": {k: str(v) for k, v in stage_paths.items()}
            }

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel("gemini-2.5-flash")

        # Run OCR
        image = Image.open(cleaned_path)
        prompt = """Extract all Sanskrit text from this image accurately.
    Return ONLY Devanagari script text. No explanations.
    If any glyphs are unreadable or damaged, replace each unreadable segment with ****."""

        try:
            response = model.generate_content([prompt, image])
            ocr_text = (response.text or "").strip()
        except Exception as exc:
            return {
                "success": False,
                "error": f"Gemini OCR failed: {exc}",
                "preprocessed_image_path": str(cleaned_path),
                "ocr_text": "",
                "stage_paths": {k: str(v) for k, v in stage_paths.items()}
            }

        def is_asterisk_only(text: str) -> bool:
            stripped = "".join(ch for ch in text if not ch.isspace())
            return bool(stripped) and all(ch == "*" for ch in stripped)

        if not ocr_text or is_asterisk_only(ocr_text) or len(ocr_text) < 6:
            retry_prompt = """Extract the visible Sanskrit text from this image.
Return only Devanagari characters and punctuation. Do NOT use asterisks.
If something is unreadable, simply skip it and continue with readable text."""
            try:
                retry_response = model.generate_content([retry_prompt, image])
                retry_text = (retry_response.text or "").strip()
                if retry_text:
                    ocr_text = retry_text
            except Exception:
                pass

        if not ocr_text:
            ocr_text = "(No text extracted)"

        return {
            "success": True,
            "error": None,
            "preprocessed_image_path": str(cleaned_path),
            "ocr_text": ocr_text,
            "stage_paths": {k: str(v) for k, v in stage_paths.items()}
        }

    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "preprocessed_image_path": None,
            "ocr_text": "",
            "stage_paths": {}
        }

def main():
    """CLI entry point for Node.js integration."""
    if len(sys.argv) < 2:
        print(json.dumps({
            "success": False,
            "error": "Usage: python ocr_service.py <image_path> [output_dir]"
        }))
        sys.exit(1)

    input_path = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else None

    result = run_ocr_service(input_path, output_dir)
    print(json.dumps(result, ensure_ascii=False))

    sys.exit(0 if result["success"] else 1)

if __name__ == "__main__":
    main()
