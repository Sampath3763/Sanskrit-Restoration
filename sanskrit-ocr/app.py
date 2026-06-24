import os
from pathlib import Path

import google.generativeai as genai
from PIL import Image
from dotenv import load_dotenv
from copy_of_image_pre_processing import preprocess_image

# load API key
load_dotenv()
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))

script_dir = Path(__file__).resolve().parent
default_image = script_dir / "text3.png"
chosen_name = input(f"Enter image file name or path [{default_image.name}]: ").strip()

if chosen_name:
    candidate = Path(chosen_name)
    image_path = candidate if candidate.is_absolute() else (script_dir / candidate)
else:
    image_path = default_image

if not image_path.is_file():
    raise FileNotFoundError(f"Image not found: {image_path}")

cleaned_image_path, _ = preprocess_image(image_path)

# model
model = genai.GenerativeModel("gemini-2.5-flash")

image = Image.open(cleaned_image_path)

prompt = """
Extract all Sanskrit text from this image accurately.
Return ONLY Devanagari script text. No explanations.
"""

response = model.generate_content([prompt, image])
text = response.text.strip()

# save output next to this script so VS Code always reads the latest text
output_path = script_dir / "sanskrit_output.txt"
with output_path.open("w", encoding="utf-8") as f:
    f.write(text)

print(f"Saved to {output_path}")