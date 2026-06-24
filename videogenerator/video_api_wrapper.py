"""
Video Generator API Wrapper
Runs the video pipeline and returns JSON for API integration.
"""

from __future__ import annotations

import json
import sys
import io
import contextlib
from pathlib import Path

from main import load_config, run_pipeline, setup_directories


def create_fallback_video(text: str, output_dir: Path) -> Path:
    """Create a simple placeholder video when the full pipeline fails."""
    from datetime import datetime
    from PIL import Image, ImageDraw, ImageFont
    import numpy as np
    from moviepy import ImageClip

    # x264 requires even dimensions
    width, height = 720, 720
    img = Image.new("RGB", (width, height), (26, 26, 46))
    draw = ImageDraw.Draw(img)

    try:
        title_font = ImageFont.truetype("arial.ttf", 42)
        body_font = ImageFont.truetype("arial.ttf", 26)
    except Exception:
        title_font = ImageFont.load_default()
        body_font = ImageFont.load_default()

    title = "MANUSCRIPT VIDEO"
    title_bbox = draw.textbbox((0, 0), title, font=title_font)
    title_x = (width - (title_bbox[2] - title_bbox[0])) // 2
    draw.text((title_x, 80), title, font=title_font, fill=(255, 214, 0))

    body = (text or "").strip()
    if not body:
        body = "No translation available to render a full video."
    else:
        body = body[:800]

    max_width = width - 120
    words = body.split()
    lines = []
    current = []
    for word in words:
        test_line = " ".join(current + [word])
        bbox = draw.textbbox((0, 0), test_line, font=body_font)
        if bbox[2] - bbox[0] <= max_width:
            current.append(word)
        else:
            lines.append(" ".join(current))
            current = [word]
    if current:
        lines.append(" ".join(current))

    y = 170
    for line in lines[:14]:
        draw.text((60, y), line, font=body_font, fill=(255, 255, 255))
        y += 36

    output_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    output_path = output_dir / f"fallback_video_{timestamp}.mp4"

    # Convert to RGB numpy array (not RGBA) — x264 cannot handle alpha channels
    img_array = np.array(img.convert("RGB"))
    clip = ImageClip(img_array)
    if hasattr(clip, "set_duration"):
        clip = clip.set_duration(12)
    else:
        clip = clip.with_duration(12)
    clip.write_videofile(
        str(output_path),
        fps=24,
        codec="libx264",
        audio=False,
        logger=None,
        ffmpeg_params=["-pix_fmt", "yuv420p"],
    )
    clip.close()
    return output_path


def should_fallback(output_path: Path) -> bool:
    """Decide if the pipeline output is too short or tiny to keep."""
    try:
        if not output_path.exists():
            return True
        if output_path.stat().st_size < 120_000:
            return True
        from moviepy import VideoFileClip

        clip = VideoFileClip(str(output_path))
        duration = float(clip.duration or 0)
        clip.close()
        return duration < 4.0
    except Exception:
        return True


def main() -> None:
    if len(sys.argv) < 3:
        print(
            json.dumps(
                {
                    "success": False,
                    "error": "Usage: python video_api_wrapper.py <language_code> <topic>",
                }
            )
        )
        sys.exit(1)

    language = sys.argv[1]
    topic = " ".join(sys.argv[2:]).strip()

    if language not in {"en", "hi", "te"}:
        print(
            json.dumps(
                {
                    "success": False,
                    "error": f"Invalid language: {language}. Use en, hi, or te.",
                }
            )
        )
        sys.exit(1)

    if not topic:
        print(json.dumps({"success": False, "error": "Topic text is required."}))
        sys.exit(1)

    try:
        print("[video] Loading config", file=sys.stderr)
        config = load_config()
        setup_directories(config)

        # Redirect verbose pipeline logs away from stdout so JSON stays clean.
        log_buffer = io.StringIO()
        try:
            with contextlib.redirect_stdout(log_buffer):
                output_path = run_pipeline(topic, language, config)
            if should_fallback(Path(output_path)):
                print("Pipeline output too small, using fallback video", file=sys.stderr)
                output_dir = Path(__file__).parent / config["paths"]["output"]
                output_path = create_fallback_video(topic, output_dir)
        except Exception as exc:
            if log_buffer.getvalue():
                print(log_buffer.getvalue(), file=sys.stderr)
            print(f"Pipeline failed, using fallback video: {exc}", file=sys.stderr)
            output_dir = Path(__file__).parent / config["paths"]["output"]
            output_path = create_fallback_video(topic, output_dir)
        if log_buffer.getvalue():
            print(log_buffer.getvalue(), file=sys.stderr)

        print(
            json.dumps(
                {
                    "success": True,
                    "video_path": str(Path(output_path).resolve()),
                }
            )
        )
    except Exception as exc:
        print(json.dumps({"success": False, "error": str(exc)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
