"""
Local OpenCV Animation System
Creates motion animations for historical storytelling videos using OpenCV.
"""

import os
import cv2
import numpy as np
from pathlib import Path
from PIL import Image

def generate_animation(image_path: str, prompt: str, output_path: str) -> str:
    """
    Generate animation using local OpenCV processing (no APIs, no complex models)

    Args:
        image_path: Path to input image
        prompt: Animation description prompt
        output_path: Where to save the output video

    Returns:
        Path to generated animation file
    """
    # Ensure output directory exists
    output_dir = os.path.dirname(output_path)
    if output_dir and not os.path.exists(output_dir):
        os.makedirs(output_dir, exist_ok=True)

    print(f"🎬 Generating local animation...")
    print(f"   Input: {image_path}")
    print(f"   Prompt: {prompt}")
    print(f"   Output: {output_path}")

    # Load image
    img = Image.open(image_path)
    img_array = np.array(img)

    # Video settings
    fps = 30
    duration = 4  # seconds
    total_frames = fps * duration
    height, width = img_array.shape[:2]

    # Create video writer
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    out = cv2.VideoWriter(output_path, fourcc, fps, (width, height))

    # Keep motion intentionally simple and stable: slight horizontal slide only.
    animation_type = "small_slide"
    print(f"   Animation type: {animation_type}")

    # Generate frames based on animation type
    for frame_num in range(total_frames):
        progress = frame_num / total_frames

        if animation_type == "small_slide":
            # Very subtle horizontal drift for calm storytelling.
            pan_distance = max(8, int(width * 0.03))
            x_offset = int(pan_distance * np.sin(progress * 2 * np.pi))
            frame = img_array[:, max(0, x_offset):max(0, x_offset)+width]

            if frame.shape[1] < width:
                remainder = width - frame.shape[1]
                if x_offset > 0:
                    frame = np.concatenate([frame, img_array[:, :remainder]], axis=1)
                else:
                    frame = np.concatenate([img_array[:, -remainder:], frame], axis=1)

        # Ensure frame is correct size
        if frame.shape[:2] != (height, width):
            frame = cv2.resize(frame, (width, height))

        # Convert to BGR for OpenCV - handle both RGB and RGBA
        if len(frame.shape) == 2:
            # Grayscale
            frame = cv2.cvtColor(frame, cv2.COLOR_GRAY2BGR)
        elif frame.shape[2] == 4:  # RGBA image
            frame = cv2.cvtColor(frame, cv2.COLOR_RGBA2BGR)
        elif frame.shape[2] == 3:  # RGB image
            frame = cv2.cvtColor(frame, cv2.COLOR_RGB2BGR)

        out.write(frame)

    out.release()
    print("✅ Animation generated successfully!")
    return output_path

def generate_animations_batch(image_paths: list, prompts: list, config: dict) -> list:
    """
    Generate animations for multiple scenes using local processing

    Args:
        image_paths: List of input image paths
        prompts: List of animation prompts
        config: Configuration dictionary

    Returns:
        List of generated animation file paths
    """
    animation_paths = []
    base_path = Path(__file__).parent
    animations_dir = base_path / config['paths']['animations']
    animations_dir.mkdir(parents=True, exist_ok=True)

    print("🎬 Generating animations with local processing...")

    for i, (image_path, prompt) in enumerate(zip(image_paths, prompts), 1):
        output_path = animations_dir / f"animation_{i:02d}.mp4"

        print(f"   [{i}/{len(image_paths)}] Processing scene {i}...")

        try:
            animation_path = generate_animation(
                image_path=str(image_path),
                prompt=prompt,
                output_path=str(output_path)
            )
            animation_paths.append(animation_path)
            print(f"       ✅ Saved: {Path(animation_path).name}")

        except Exception as e:
            print(f"       ❌ Failed: {e}")
            continue

    return animation_paths