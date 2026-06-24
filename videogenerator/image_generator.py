"""
Image Generator Module
Generates historical character and environment images using Hugging Face Router API.
"""

import io
from typing import List, Dict
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

try:
    from scripts.hf_image_client import generate_image
except ImportError:
    from hf_image_client import generate_image


def create_fallback_image(scene: Dict, output_path: Path) -> None:
    """Create a simple fallback image when API fails"""
    # Create a parchment-like 1080x1080 fallback image.
    img = Image.new('RGB', (1080, 1080), color='#dbc49a')
    draw = ImageDraw.Draw(img)

    # Add a gentle vertical parchment gradient.
    for y in range(1080):
        shade = 210 - int((y / 1080) * 50)
        draw.line((0, y, 1080, y), fill=(shade, shade - 8, shade - 28))

    # Try to load a font
    try:
        font_large = ImageFont.truetype("arial.ttf", 48)  # Scaled up for higher resolution
        font_small = ImageFont.truetype("arial.ttf", 32)  # Scaled up for higher resolution
    except Exception:
        font_large = ImageFont.load_default()
        font_small = ImageFont.load_default()

    # Add scene information
    scene_title = f"Scene {scene['scene_number']}"
    scene_desc = scene.get('scene_description', 'Historical scene')
    topic_text = scene_desc[:80] + "..." if len(scene_desc) > 80 else scene_desc  # More characters for larger image
    fallback_notice = "API UNAVAILABLE - FALLBACK IMAGE"

    # Center the text
    bbox = draw.textbbox((0, 0), scene_title, font=font_large)
    text_width = bbox[2] - bbox[0]
    draw.text(((1080 - text_width) // 2, 360), scene_title, fill='white', font=font_large)

    bbox = draw.textbbox((0, 0), topic_text, font=font_small)
    text_width = bbox[2] - bbox[0]
    draw.text(((1080 - text_width) // 2, 440), topic_text, fill='#3b2f1f', font=font_small)

    bbox = draw.textbbox((0, 0), fallback_notice, font=font_small)
    text_width = bbox[2] - bbox[0]
    draw.text(((1080 - text_width) // 2, 900), fallback_notice, fill='red', font=font_small)

    # Add simple manuscript motif accents.
    draw.rectangle([240, 610, 840, 790], outline='#3b2f1f', width=5)
    draw.line([280, 650, 800, 650], fill='#3b2f1f', width=3)
    draw.line([280, 690, 760, 690], fill='#3b2f1f', width=3)
    draw.line([280, 730, 820, 730], fill='#3b2f1f', width=3)

    # Save the image
    img.save(output_path)


def create_image_prompt(scene: Dict, topic: str) -> str:
    """Create detailed image generation prompt for a scene"""

    base_style = (
        "ancient Indian historical illustration inspired by classical Indian literature, "
        "cinematic composition, Indian characters with period-authentic Indian clothing, "
        "Indian temple/court/river-city architecture, palm-leaf manuscripts and traditional motifs, "
        "natural light, rich textures, realistic faces and environments, "
        "photorealistic, 4k quality, "
        "no modern objects, no electronics, no logos, no UI elements, "
        "no christianity symbols, no church, no cross, no crucifix, no bible, no cathedral"
    )

    prompt = f"{scene['scene_description']}, {scene['character_action']}, {base_style}"

    return prompt


def generate_images(scenes: List[Dict], topic: str, config: Dict) -> List[Path]:
    """
    Generate character images for all scenes using Hugging Face Router API

    Args:
        scenes: List of scene dictionaries
        topic: The source text or historical topic
        config: Configuration dictionary

    Returns:
        List of paths to generated images
    """

    base_path = Path(__file__).parent
    images_dir = base_path / config['paths']['images']
    images_dir.mkdir(parents=True, exist_ok=True)

    image_paths = []

    print(f"   🎨 Using Hugging Face Router API ({config['models']['image_generation']['model']})")

    for i, scene in enumerate(scenes, 1):
        output_path = images_dir / f"scene_{scene['scene_number']:02d}.png"

        print(f"   [{i}/{len(scenes)}] Generating image for scene {scene['scene_number']}...")

        try:
            prompt = create_image_prompt(scene, topic)
            print(f"       Prompt: {prompt[:80]}...")

            # Generate image using HF Router API
            image_bytes = generate_image(prompt, config)

            # Save image bytes to file
            image = Image.open(io.BytesIO(image_bytes))
            image.save(output_path)

            image_paths.append(output_path)
            print(f"       ✓ Saved: {output_path.name}")

        except Exception as e:
            print(f"       ❌ Error generating image: {e}")
            print("       🔄 Creating fallback image...")

            # Create a simple fallback image
            create_fallback_image(scene, output_path)

            image_paths.append(output_path)
            print(f"       ✓ Saved fallback: {output_path.name}")

    return image_paths
