from __future__ import annotations

import os
from pathlib import Path
from typing import List
from uuid import uuid4

import google.generativeai as genai
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from PIL import Image
from dotenv import load_dotenv

from copy_of_image_pre_processing import preprocess_image

SCRIPT_DIR = Path(__file__).resolve().parent
OUTPUTS_DIR = SCRIPT_DIR / "outputs"
UPLOADS_DIR = SCRIPT_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)

load_dotenv()
api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    raise RuntimeError("GEMINI_API_KEY is not set in the environment")

genai.configure(api_key=api_key)
MODEL = genai.GenerativeModel("gemini-2.5-flash")
PROMPT = (
    "Extract all Sanskrit text from this image accurately.\n"
    "Return ONLY Devanagari script text. No explanations."
)

app = FastAPI(title="Sanskrit OCR Studio")
templates = Jinja2Templates(directory=str(SCRIPT_DIR / "templates"))
app.mount("/outputs", StaticFiles(directory=OUTPUTS_DIR), name="outputs")


def _run_ocr(image_path: Path) -> str:
    image = Image.open(image_path)
    try:
        response = MODEL.generate_content([PROMPT, image])
    except Exception as exc:  # pragma: no cover - depends on remote API
        raise RuntimeError(f"Gemini request failed: {exc}") from exc
    text = (response.text or "").strip()
    if not text:
        return "(No text returned)"
    return text


def _stage_options(stage_paths: dict[str, Path]) -> List[dict[str, str]]:
    options: List[dict[str, str]] = []
    for stage, path in stage_paths.items():
        label = stage.replace("_", " ").title()
        url = f"/outputs/{path.name}"
        options.append({"label": label, "url": url})
    return options


@app.get("/", response_class=HTMLResponse)
async def index(request: Request) -> HTMLResponse:
    return templates.TemplateResponse(
        request=request,
        name="index.html",
        context={
            "request": request,
            "cleaned_url": None,
            "stages": [],
            "ocr_text": "",
            "error": None,
        },
    )


@app.post("/process", response_class=HTMLResponse)
async def process_image(request: Request, file: UploadFile = File(...)) -> HTMLResponse:
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file uploaded")
    suffix = Path(file.filename).suffix or ".png"
    temp_path = UPLOADS_DIR / f"{uuid4().hex}{suffix}"
    contents = await file.read()
    temp_path.write_bytes(contents)
    try:
        cleaned_path, stage_paths = preprocess_image(temp_path)
        ocr_text = _run_ocr(cleaned_path)
    except Exception as exc:
        return templates.TemplateResponse(
            request=request,
            name="index.html",
            context={
                "request": request,
                "cleaned_url": None,
                "stages": [],
                "ocr_text": "",
                "error": str(exc),
            },
            status_code=500,
        )
    stage_list = _stage_options(stage_paths)
    context = {
        "request": request,
        "cleaned_url": f"/outputs/{cleaned_path.name}",
        "stages": stage_list,
        "ocr_text": ocr_text,
        "error": None,
    }
    return templates.TemplateResponse(request=request, name="index.html", context=context)
