"""
Video Assembler Module
Combines animations, icons, subtitles, and voiceovers into final video using MoviePy
"""

import os
import hashlib
from typing import List, Dict, Optional
from pathlib import Path
from datetime import datetime
from moviepy import (
    VideoFileClip, AudioFileClip, ImageClip,
    CompositeVideoClip, concatenate_videoclips,
    CompositeAudioClip, ColorClip
)

try:
    from moviepy import TextClip  # Requires ImageMagick
    IMAGEMAGICK_AVAILABLE = True
except Exception:
    TextClip = None
    IMAGEMAGICK_AVAILABLE = False


def with_duration(clip, duration: float):
    if hasattr(clip, "set_duration"):
        return clip.set_duration(duration)
    if hasattr(clip, "with_duration"):
        return clip.with_duration(duration)
    return clip


def with_position(clip, position):
    if hasattr(clip, "set_position"):
        return clip.set_position(position)
    if hasattr(clip, "with_position"):
        return clip.with_position(position)
    return clip


def with_fps(clip, fps: int):
    if hasattr(clip, "set_fps"):
        return clip.set_fps(fps)
    if hasattr(clip, "with_fps"):
        return clip.with_fps(fps)
    return clip


def with_opacity(clip, opacity: float):
    if hasattr(clip, "set_opacity"):
        return clip.set_opacity(opacity)
    if hasattr(clip, "with_opacity"):
        return clip.with_opacity(opacity)
    return clip


def with_start(clip, start: float):
    if hasattr(clip, "set_start"):
        return clip.set_start(start)
    if hasattr(clip, "with_start"):
        return clip.with_start(start)
    return clip


def with_resize(clip, size=None, **kwargs):
    if hasattr(clip, "resize"):
        return clip.resize(size if size is not None else None, **kwargs)
    if hasattr(clip, "resized"):
        return clip.resized(size if size is not None else None, **kwargs)
    return clip


def with_crossfadein(clip, duration: float):
    if hasattr(clip, "crossfadein"):
        try:
            return clip.crossfadein(duration)
        except Exception:
            pass
    try:
        from moviepy import vfx
        if hasattr(clip, "fx"):
            return clip.fx(vfx.crossfadein, duration)
    except Exception:
        pass
    return clip


def fit_duration(clip, target_duration: float):
    """Ensure a clip matches target duration without MoviePy loop dependency."""
    try:
        duration = float(getattr(clip, "duration", 0) or 0)
    except Exception:
        duration = 0

    if duration <= 0:
        return with_duration(clip, target_duration)

    if duration < target_duration:
        if hasattr(clip, "loop"):
            try:
                return clip.loop(duration=target_duration)
            except Exception:
                pass

        repeats = int(target_duration // duration) + 1
        combined = concatenate_videoclips([clip] * repeats, method="compose", bg_color=(0, 0, 0))
        if hasattr(combined, "subclip"):
            return combined.subclip(0, target_duration)
        return with_duration(combined, target_duration)

    if duration > target_duration:
        if hasattr(clip, "subclip"):
            return clip.subclip(0, target_duration)
        return with_duration(clip, target_duration)

    return clip


def create_subtitle_clip(text: str, duration: float, video_size: tuple):
    """Create a subtitle text clip optimized for mobile viewing"""

    # First try with TextClip if ImageMagick is available
    if IMAGEMAGICK_AVAILABLE and TextClip is not None:
        try:
            txt_clip = TextClip(
                text,
                fontsize=32,  # Reduced font size for mobile
                color='white',
                font='Arial-Bold',
                stroke_color='black',
                stroke_width=2,
                method='caption',
                size=(video_size[0] - 240, None),  # More margin for mobile
                align='center'
            )
            txt_clip = with_duration(txt_clip, duration)
            txt_clip = with_position(txt_clip, ('center', video_size[1] - 120))  # Higher position for mobile
            return txt_clip
        except Exception as e:
            pass  # Fall through to PIL-based subtitle

    # Fallback: Create subtitle using PIL (Pillow) - always works
    try:
        from PIL import Image, ImageDraw, ImageFont
        import numpy as np

        # Create a transparent image for subtitle background
        img_width, img_height = video_size
        subtitle_height = 160  # Reduced height for mobile
        img = Image.new('RGBA', (img_width, subtitle_height), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)

        # Draw semi-transparent black background with mobile-optimized padding
        bg_padding = 40  # Increased padding for mobile safety
        draw.rectangle(
            [(bg_padding, 30), (img_width - bg_padding, subtitle_height - 20)],
            fill=(0, 0, 0, 200)  # Slightly more opaque for mobile readability
        )

        # Use default font with mobile-optimized size
        try:
            font = ImageFont.truetype("arial.ttf", 28)  # Smaller font for mobile
        except:
            font = ImageFont.load_default()

        # Word wrap text with very conservative margins for mobile
        words = text.split()
        lines = []
        current_line = []
        max_text_width = img_width - 160  # Very conservative margin for mobile

        for word in words:
            test_line = ' '.join(current_line + [word])
            bbox = draw.textbbox((0, 0), test_line, font=font)
            if bbox[2] - bbox[0] < max_text_width:
                current_line.append(word)
            else:
                if current_line:
                    lines.append(' '.join(current_line))
                current_line = [word]
        if current_line:
            lines.append(' '.join(current_line))

        # Draw text lines with safe margins for mobile
        y_offset = 50
        text_margin = 50  # Generous margin from edges for mobile

        for line in lines[:3]:  # Max 3 lines
            bbox = draw.textbbox((0, 0), line, font=font)
            text_width = bbox[2] - bbox[0]

            # Ensure text doesn't go beyond safe margins
            max_allowed_width = img_width - (text_margin * 2)
            if text_width > max_allowed_width:
                # If still too wide, truncate with ellipsis
                original_line = line
                while text_width > max_allowed_width and len(line) > 10:
                    line = line[:-1]
                    bbox = draw.textbbox((0, 0), line + "...", font=font)
                    text_width = bbox[2] - bbox[0]
                if len(line) < len(original_line):
                    line += "..."

            x = max(text_margin, (img_width - text_width) // 2)  # Ensure minimum left margin

            # Draw outline for better readability on mobile
            for dx, dy in [(-1,-1), (-1,1), (1,-1), (1,1)]:
                draw.text((x+dx, y_offset+dy), line, font=font, fill=(0, 0, 0, 255))
            # Draw main text
            draw.text((x, y_offset), line, font=font, fill=(255, 255, 255, 255))
            y_offset += 35  # Tighter line spacing for mobile

        # Convert to ImageClip
        img_array = np.array(img)
        subtitle_clip = ImageClip(img_array, transparent=True)
        subtitle_clip = with_duration(subtitle_clip, duration)
        subtitle_clip = with_position(subtitle_clip, ('center', video_size[1] - subtitle_height - 30))  # Higher position

        return subtitle_clip
    except Exception as e:
        print(f"       ⚠️  Could not create subtitle: {e}")
        return None


def add_icon_overlay(video: VideoFileClip, icon_path: Path, position: str = 'top-right') -> CompositeVideoClip:
    """Add icon overlay to video"""
    
    if not icon_path.exists():
        return video
    
    # Load icon
    icon = ImageClip(str(icon_path), transparent=True)
    
    # Resize icon
    icon_size = 120
    icon = with_resize(icon, height=icon_size)
    icon = with_duration(icon, video.duration)
    
    # Set position
    if position == 'top-right':
        icon = icon.set_position((video.w - icon.w - 30, 30))
    elif position == 'top-left':
        icon = icon.set_position((30, 30))
    elif position == 'bottom-right':
        icon = icon.set_position((video.w - icon.w - 30, video.h - icon.h - 30))
    else:  # bottom-left
        icon = icon.set_position((30, video.h - icon.h - 30))
    
    # Composite
    return CompositeVideoClip([video, icon])


def create_checkbox_image(checked: bool, size: int = 80) -> ImageClip:
    """Create a checkbox image (checked or unchecked)"""
    
    try:
        from PIL import Image, ImageDraw
        import numpy as np
        
        # Create square image
        img = Image.new('RGBA', (size, size), (255, 255, 255, 0))  # Transparent background
        draw = ImageDraw.Draw(img)
        
        # Draw checkbox border
        border_color = (0, 150, 0, 255) if checked else (150, 0, 0, 255)  # Green for checked, red for unchecked
        draw.rectangle([5, 5, size-5, size-5], outline=border_color, width=4)
        
        if checked:
            # Draw checkmark
            check_color = (0, 150, 0, 255)
            # Draw checkmark as two lines
            draw.line([15, size//2, size//2-5, size-15], fill=check_color, width=4)
            draw.line([size//2-5, size-15, size-15, 15], fill=check_color, width=4)
        
        # Convert to ImageClip
        img_array = np.array(img)
        checkbox_clip = ImageClip(img_array, transparent=True)
        
        return checkbox_clip
        
    except Exception as e:
        print(f"       ⚠️  Error creating checkbox: {e}")
        return None


def add_checkbox_overlay(video: VideoFileClip, checked: bool, position: str = 'top-left', duration: float = None) -> CompositeVideoClip:
    """Add checkbox overlay to video"""
    
    checkbox = create_checkbox_image(checked)
    if checkbox is None:
        return video
    
    # Set duration to match video or specified duration
    if duration is None:
        duration = video.duration
    
    checkbox = with_duration(checkbox, duration)
    
    # Set position
    if position == 'top-left':
        checkbox = checkbox.set_position((50, 50))
    elif position == 'top-right':
        checkbox = checkbox.set_position((video.w - 130, 50))
    elif position == 'bottom-left':
        checkbox = checkbox.set_position((50, video.h - 130))
    elif position == 'bottom-right':
        checkbox = checkbox.set_position((video.w - 130, video.h - 130))
    else:
        checkbox = checkbox.set_position((50, 50))  # Default top-left
    
    # Composite
    return CompositeVideoClip([video, checkbox])


def create_title_card(title: str, duration: float, video_size: tuple) -> VideoFileClip:
    """Create an opening title card using PIL (always works)"""
    
    try:
        from PIL import Image, ImageDraw, ImageFont
        import numpy as np
        
        # Create background image
        img = Image.new('RGB', video_size, (26, 26, 46))  # Dark blue background
        draw = ImageDraw.Draw(img)
        
        # Try to use a nice font
        try:
            title_font = ImageFont.truetype("arial.ttf", 60)
            subtitle_font = ImageFont.truetype("arial.ttf", 45)
        except:
            title_font = ImageFont.load_default()
            subtitle_font = ImageFont.load_default()
        
        # Draw title text
        title_text = "ANCIENT LITERATURE VISUALIZATION"
        bbox = draw.textbbox((0, 0), title_text, font=title_font)
        title_width = bbox[2] - bbox[0]
        title_x = (video_size[0] - title_width) // 2
        title_y = video_size[1] // 3
        
        # White outline
        for dx, dy in [(-3,-3), (-3,3), (3,-3), (3,3)]:
            draw.text((title_x+dx, title_y+dy), title_text, font=title_font, fill=(255, 255, 255, 255))
        # Main text
        draw.text((title_x, title_y), title_text, font=title_font, fill=(255, 255, 255, 255))
        
        # Draw subtitle (topic)
        subtitle_text = title.upper()
        bbox = draw.textbbox((0, 0), subtitle_text, font=subtitle_font)
        subtitle_width = bbox[2] - bbox[0]
        subtitle_x = (video_size[0] - subtitle_width) // 2
        subtitle_y = video_size[1] // 2
        
        # Yellow outline
        for dx, dy in [(-2,-2), (-2,2), (2,-2), (2,2)]:
            draw.text((subtitle_x+dx, subtitle_y+dy), subtitle_text, font=subtitle_font, fill=(255, 214, 0, 255))
        # Main text
        draw.text((subtitle_x, subtitle_y), subtitle_text, font=subtitle_font, fill=(255, 214, 0, 255))
        
        # Convert to ImageClip
        img_array = np.array(img)
        title_clip = ImageClip(img_array, duration=duration)
        
        return title_clip
        
    except Exception as e:
        print(f"       ⚠️  Error creating title card: {e}")
        # Ultimate fallback: solid color clip
        from moviepy.video.VideoClip import ColorClip
        return ColorClip(size=video_size, color=(26, 26, 46), duration=duration)


def process_scene(
    scene: Dict,
    animation_path: Path,
    config: Dict
) -> VideoFileClip:
    """Process a single scene with overlays (no audio or subtitles - added later)"""

    # Load animation and ensure it's properly resized
    video = VideoFileClip(str(animation_path))
    
    # Resize to target resolution to avoid black bars (x264 needs even dims)
    raw_size = config['pipeline']['output_resolution']
    video_size = (raw_size[0] - raw_size[0] % 2, raw_size[1] - raw_size[1] % 2)
    video = with_resize(video, video_size)
    
    # Set fps to match target
    video = with_fps(video, config['pipeline']['fps'])
    
    # Ensure the video has no transparency issues
    if video.mask is not None:
        video = with_opacity(video, 1.0)

    # Analyze scene content to determine checkbox state
    scene_desc = scene.get('scene_description', '').lower()
    voiceover = scene.get('voiceover_line', '').lower()
    character_action = scene.get('character_action', '').lower()

    # Determine if this scene shows something that SHOULD be done (checked) or SHOULD NOT be done (unchecked)
    should_do_keywords = [
        'must', 'should', 'always', 'proper', 'correct', 'required', 'essential',
        'wear', 'use', 'check', 'inspect', 'follow', 'adhere', 'comply',
        'safe', 'safety', 'procedure', 'protocol', 'standard'
    ]

    should_not_do_keywords = [
        'never', 'don\'t', 'do not', 'avoid', 'dangerous', 'hazard', 'risk',
        'prohibited', 'forbidden', 'not allowed', 'unsafe', 'wrong', 'incorrect'
    ]

    # Check for positive/negative indicators
    should_do_score = sum(1 for keyword in should_do_keywords if keyword in scene_desc or keyword in voiceover or keyword in character_action)
    should_not_do_score = sum(1 for keyword in should_not_do_keywords if keyword in scene_desc or keyword in voiceover or keyword in character_action)

    # Add checkbox overlay if we have a clear indication
    # Removed checkbox overlays as requested
    # if should_do_score > should_not_do_score:
    #     # Should do - show checked box
    #     video = add_checkbox_overlay(video, checked=True, position='top-right')
    #     print(f"       ✅ Added checked checkbox (should do)")
    # elif should_not_do_score > should_do_score:
    #     # Should not do - show unchecked box
    #     video = add_checkbox_overlay(video, checked=False, position='top-right')
    #     print(f"       ❌ Added unchecked checkbox (should not do)")
    # else:
    #     # Neutral - no checkbox
    #     print(f"       ➖ No checkbox (neutral content)")

    return video


def assemble_final_video(
    scenes: List[Dict],
    animation_paths: List[Path],
    audio_paths: List[Path],
    topic: str,
    language: str,
    config: Dict
) -> Path:
    """
    Assemble final video from all components
    
    Args:
        scenes: List of scene dictionaries
        animation_paths: List of animation video paths
        audio_paths: List of audio paths
        topic: The source text topic
        language: Language code ('en', 'hi', 'te')
        config: Configuration dictionary
        
    Returns:
        Path to final assembled video
    """
    
    base_path = Path(__file__).parent
    output_dir = base_path / config['paths']['output']
    output_dir.mkdir(parents=True, exist_ok=True)
    
    # Generate output filename with bounded length (Windows-safe).
    import re
    # Sanitize topic name for filename (remove special characters, replace spaces with underscores)
    safe_topic = re.sub(r'[^\w\s-]', '', topic)  # Remove special chars
    safe_topic = re.sub(r'[-\s]+', '_', safe_topic)  # Replace spaces/hyphens with underscore
    safe_topic = safe_topic.strip('_').lower()  # Clean up and lowercase

    # Keep filename short to avoid OS/ffmpeg path-length issues on Windows.
    topic_hash = hashlib.sha1(topic.encode('utf-8')).hexdigest()[:10]
    safe_topic = safe_topic[:60].rstrip('_') if safe_topic else 'video'
    
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    output_path = output_dir / f"{safe_topic}_{topic_hash}_{timestamp}.mp4"
    
    video_clips = []
    
    # Resolution from config — x264 requires even dimensions
    raw_size = config['pipeline']['output_resolution']
    video_size = (raw_size[0] - raw_size[0] % 2, raw_size[1] - raw_size[1] % 2)
    fps = config['pipeline']['fps']
    
    # Create title card
    print(f"   📺 Creating title card...")
    title_card = create_title_card(topic, 3.0, video_size)
    video_clips.append(title_card)
    
    # Load all audio clips first to get total duration while preserving scene alignment.
    print(f"   🎤 Loading audio tracks...")
    scene_audio_clips = []
    valid_audio_clips = []
    audio_durations = []
    for ap in audio_paths:
        if ap and ap.exists():
            try:
                audio_clip = AudioFileClip(str(ap))
                scene_audio_clips.append(audio_clip)
                valid_audio_clips.append(audio_clip)
                audio_durations.append(audio_clip.duration)
            except Exception as e:
                print(f"       ⚠️  Skipping audio file {ap.name}: {e}")
                scene_audio_clips.append(None)
                audio_durations.append(5.0)  # Default duration if audio fails
        else:
            scene_audio_clips.append(None)
            audio_durations.append(5.0)  # Default duration if no audio

    # Keep timeline arrays aligned with scene count.
    if len(audio_durations) < len(scenes):
        missing = len(scenes) - len(audio_durations)
        audio_durations.extend([5.0] * missing)
        scene_audio_clips.extend([None] * missing)
    
    # Calculate total duration needed (title + all audio)
    title_duration = 3.0
    total_audio_duration = sum(audio_durations)
    total_video_duration = title_duration + total_audio_duration
    
    # Calculate duration per scene to fill the entire video
    num_scenes = len(scenes)
    scene_duration = total_audio_duration / num_scenes if num_scenes > 0 else 5.0
    
    print(f"   📊 Video planning: {total_video_duration:.1f}s total ({title_duration:.1f}s title + {total_audio_duration:.1f}s scenes)")
    print(f"   📸 Each of {num_scenes} scenes will be ~{scene_duration:.1f}s to fill the video")
    
    # Process each scene and set equal duration
    for i, (scene, animation_path) in enumerate(zip(scenes, animation_paths), 1):
        print(f"   [{i}/{len(scenes)}] Processing scene {scene['scene_number']}...")
        
        try:
            scene_clip = process_scene(
                scene=scene,
                animation_path=animation_path,
                config=config
            )
            
            # Use the corresponding audio duration for this specific scene
            target_duration = audio_durations[i-1] if i-1 < len(audio_durations) else scene_duration
            
            scene_clip = fit_duration(scene_clip, target_duration)
            print(f"       ⏱️  Scene set to {target_duration:.1f}s")
            
            video_clips.append(scene_clip)
            print(f"       ✓ Scene processed ({target_duration:.1f}s)")
        except Exception as e:
            print(f"       ⚠️  Error processing scene: {e}")
            # Try to add just the animation with duration adjustment
            try:
                video = VideoFileClip(str(animation_path))
                target_duration = audio_durations[i-1] if i-1 < len(audio_durations) else scene_duration
                video = fit_duration(video, target_duration)
                video_clips.append(video)
            except:
                print(f"       ❌ Skipping scene due to errors")
    
    # Concatenate all clips with crossfade transitions
    print(f"   🎬 Concatenating {len(video_clips)} clips with smooth transitions...")
    
    if len(video_clips) > 1:
        # Apply crossfade transition between consecutive clips
        crossfade_duration = 0.7
        
        # Create a list to hold clips with transitions
        clips_with_transitions = [video_clips[0]]
        
        for i in range(1, len(video_clips)):
            # Apply fade in to current clip
            clips_with_transitions.append(with_crossfadein(video_clips[i], crossfade_duration))
        
        # Concatenate without padding to ensure no gaps
        final_video = concatenate_videoclips(clips_with_transitions, method="compose", bg_color=(0, 0, 0))
    else:
        final_video = concatenate_videoclips(video_clips, method="compose", bg_color=(0, 0, 0))
    
    print(f"       ✓ Smooth transitions applied")
    
    # Attach audio track
    if valid_audio_clips:
        print(f"   🎤 Attaching audio track...")
        # Stack scene audio on a fixed timeline so each scene remains aligned.
        title_duration = 3.0
        placed = []
        current_start = title_duration
        for ac, duration in zip(scene_audio_clips, audio_durations):
            if ac is not None:
                placed.append(with_start(ac, current_start))
            current_start += duration
        composite_audio = CompositeAudioClip(placed)
        
        final_video = final_video.with_audio(composite_audio)
        print(f"       ✓ Audio track attached ({len(valid_audio_clips)} voiceovers)")
    else:
        print("       ℹ️  No valid audio clips found, exporting silent video")
    
    # Subtitle overlays are intentionally disabled.
    print("   📝 Subtitle overlay disabled")
    
    # Write final video
    print(f"   💾 Writing final video...")
    print(f"       Resolution: {video_size[0]}x{video_size[1]}")
    print(f"       FPS: {fps}")
    print(f"       Duration: {final_video.duration:.1f} seconds")
    
    # Use unique temp audio filename to avoid conflicts
    temp_audio_file = f'temp-audio-{datetime.now().strftime("%Y%m%d_%H%M%S_%f")}.m4a'
    
    try:
        final_video.write_videofile(
            str(output_path),
            fps=fps,
            codec='libx264',
            audio_codec='aac',
            temp_audiofile=temp_audio_file,
            remove_temp=False,  # We'll manually remove to avoid race conditions
            logger=None,  # Suppress moviepy progress bar for cleaner output
            ffmpeg_params=["-pix_fmt", "yuv420p"],
        )
    finally:
        # Clean up clips first
        for clip in video_clips:
            try:
                clip.close()
            except:
                pass
        
        # Clean up audio clips
        for audio_clip in valid_audio_clips:
            try:
                audio_clip.close()
            except:
                pass
        
        try:
            final_video.close()
        except:
            pass
        
        # Then remove temp audio file if it exists
        import time
        for attempt in range(3):
            try:
                if os.path.exists(temp_audio_file):
                    os.remove(temp_audio_file)
                break
            except PermissionError:
                if attempt < 2:
                    time.sleep(0.5)  # Wait a bit and retry
                else:
                    print(f"       ⚠️  Could not remove temp file: {temp_audio_file}")
    
    # Get file size
    file_size_mb = output_path.stat().st_size / (1024 * 1024)
    print(f"       [OK] Video saved: {output_path.name} ({file_size_mb:.1f} MB)")
    
    return output_path
