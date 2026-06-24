"""
Animation Generator Module - Local OpenCV Animations
Creates motion animations for historical storytelling videos using OpenCV.
"""

from typing import List, Dict
from pathlib import Path
import sys
import os

# Add project directory to path for imports
sys.path.append(str(Path(__file__).parent))

def generate_animations(scenes: List[Dict], image_paths: List[Path], config: Dict) -> List[Path]:
    """
    Generate animations for all scenes using local OpenCV processing

    Args:
        scenes: List of scene dictionaries
        image_paths: List of paths to generated images
        config: Configuration dictionary

    Returns:
        List of paths to generated animation videos
    """

    base_path = Path(__file__).parent

    # Create animation prompts from scenes with historical motion cues.
    animation_prompts = []
    for scene in scenes:
        base_action = scene.get('character_action', 'historical reenactment')
        scene_desc = scene.get('scene_description', '')[:180]
        lower_text = f"{base_action} {scene_desc}".lower()

        if any(k in lower_text for k in ['walk', 'travel', 'journey', 'road', 'march']):
            prompt = f"slow cinematic side-pan of travelers in a historical setting, {base_action}, {scene_desc}"
        elif any(k in lower_text for k in ['write', 'scribe', 'manuscript', 'recite', 'teach']):
            prompt = f"close-up historical documentary motion, hand movement and manuscript detail, {base_action}, {scene_desc}"
        elif any(k in lower_text for k in ['temple', 'court', 'market', 'gathering', 'ceremony']):
            prompt = f"wide establishing shot with subtle push-in camera, crowd atmosphere, {base_action}, {scene_desc}"
        else:
            prompt = f"historical cinematic motion, gentle camera parallax, {base_action}, {scene_desc}"

        animation_prompts.append(prompt)

    try:
        # Use local OpenCV animations with enhanced motion
        print("🎬 Generating animations with local OpenCV processing...")
        try:
            from scripts.local_animatediff import generate_animations_batch
        except ImportError:
            from local_animatediff import generate_animations_batch

        animation_paths = generate_animations_batch(
            image_paths=[str(p) for p in image_paths],
            prompts=animation_prompts,
            config=config
        )

        print(f"✓ Generated {len(animation_paths)} motion animations")
        return [Path(p) for p in animation_paths]

    except Exception as e:
        print(f"❌ Animation generation failed: {e}")
        raise  # Re-raise to stop pipeline
