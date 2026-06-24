"""
Main video generation pipeline for historical ancient-literature videos.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Dict

from script_generator import generate_mock_scenes, generate_scene_breakdown
from image_generator import generate_images
from animation_generator import generate_animations
from voiceover_generator import generate_voiceovers
from video_assembler import assemble_final_video


def load_dotenv_file(dotenv_path: Path) -> None:
    """Load KEY=VALUE pairs from .env into process environment if missing."""

    if not dotenv_path.exists():
        return

    for raw_line in dotenv_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def load_config() -> Dict:
    """Load runtime config from environment with safe defaults."""

    load_dotenv_file(Path(__file__).parent / ".env")

    if os.getenv("VOICE_PROVIDER"):
        voice_provider = os.getenv("VOICE_PROVIDER", "google_cloud_tts")
    elif os.getenv("OPENAI_API_KEY"):
        voice_provider = "openai_tts"
    elif os.getenv("ELEVENLABS_API_KEY"):
        voice_provider = "elevenlabs"
    else:
        voice_provider = "google_cloud_tts"

    raw_resolution = os.getenv("OUTPUT_RESOLUTION", "").lower().strip()
    output_resolution = [1080, 1080]
    if raw_resolution:
        if "x" in raw_resolution:
            parts = raw_resolution.split("x", 1)
            if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
                output_resolution = [int(parts[0]), int(parts[1])]
        elif raw_resolution.isdigit():
            size = int(raw_resolution)
            output_resolution = [size, size]

    return {
        "paths": {
            "images": "generated/images",
            "animations": "generated/animations",
            "audio": "generated/audio",
            "output": "output",
        },
        "pipeline": {
            "scene_count": int(os.getenv("SCENE_COUNT", "5")),
            "output_resolution": output_resolution,
            "fps": int(os.getenv("OUTPUT_FPS", "30")),
        },
        "models": {
            "llm": {
                "api_key_env": os.getenv("GEMINI_API_KEY_ENV", "GEMINI_API_KEY"),
                "model": os.getenv("GEMINI_MODEL", "gemini-2.0-flash"),
                "temperature": float(os.getenv("LLM_TEMPERATURE", "0.6")),
                "max_tokens": int(os.getenv("LLM_MAX_TOKENS", "4096")),
            },
            "image_generation": {
                "api_key_env": os.getenv("HF_API_KEY_ENV", "HF_TOKEN"),
                "model": os.getenv("HF_IMAGE_MODEL", "black-forest-labs/FLUX.1-schnell"),
            },
            "voiceover": {
                "provider": voice_provider,
                "api_key": os.getenv("GOOGLE_TTS_API_KEY", ""),
                "api_key_env": os.getenv("ELEVENLABS_API_KEY_ENV", "ELEVENLABS_API_KEY"),
                "api_key_env_openai": os.getenv("OPENAI_API_KEY_ENV", "OPENAI_API_KEY"),
                "voice_name": os.getenv("VOICE_NAME", "en-US-Neural2-D"),
                "openai_model": os.getenv("OPENAI_TTS_MODEL", "gpt-4o-mini-tts"),
                "openai_voice": os.getenv("OPENAI_TTS_VOICE", "alloy"),
                "language_code": "en-US",
                "audio_encoding": "MP3",
                "speaking_rate": float(os.getenv("VOICE_SPEAKING_RATE", "1.0")),
                "pitch": float(os.getenv("VOICE_PITCH", "0.0")),
            },
        },
    }


def pick_scene_count_from_text(source_text: str, configured_count: int) -> int:
    """Choose 4 or 5 scenes from the input text and configured value."""

    # If user sets SCENE_COUNT, still keep it inside requested range.
    if configured_count:
        return max(4, min(5, configured_count))

    word_count = len(source_text.split())
    return 4 if word_count < 60 else 5


def setup_directories(config: Dict) -> None:
    """Create required output directories."""

    project_root = Path(__file__).parent
    for rel_path in config["paths"].values():
        (project_root / rel_path).mkdir(parents=True, exist_ok=True)


def run_pipeline(topic: str, language: str, config: Dict) -> Path:
    """Run the end-to-end generation pipeline."""

    print("=" * 60)
    print("HISTORICAL VIDEO GENERATION PIPELINE")
    print("=" * 60)

    selected_scene_count = pick_scene_count_from_text(
        source_text=topic,
        configured_count=config["pipeline"].get("scene_count", 5),
    )
    config["pipeline"]["scene_count"] = selected_scene_count
    print(f"   🎞️  Scene count selected: {selected_scene_count} (auto 4-5 range)")

    try:
        scenes, _ = generate_scene_breakdown(topic, config, language)
    except Exception as exc:
        print(f"   ⚠️  Scene generation failed: {exc}")
        print("   🔄 Falling back to mock scenes for test run")
        scenes = generate_mock_scenes(topic, scene_count=config["pipeline"]["scene_count"])

    image_paths = generate_images(scenes, topic, config)
    animation_paths = generate_animations(scenes, image_paths, config)
    audio_paths = generate_voiceovers(scenes, config, language)

    final_video = assemble_final_video(
        scenes=scenes,
        animation_paths=animation_paths,
        audio_paths=audio_paths,
        topic=topic,
        language=language,
        config=config,
    )

    return final_video
