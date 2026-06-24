"""
Scene Script Generator Module
Uses Gemini to generate historical scene breakdowns from ancient-literature text.
"""

import json
import os
import re
import math
from typing import Dict, List, Optional
import google.generativeai as genai


def configure_gemini(config: Dict) -> genai.GenerativeModel:
    """Configure Gemini API with credentials"""
    api_key = os.getenv(config['models']['llm']['api_key_env'])
    
    if not api_key:
        raise ValueError(
            f"API key not found. Please set {config['models']['llm']['api_key_env']} "
            f"environment variable."
        )
    
    genai.configure(api_key=api_key)
    
    model = genai.GenerativeModel(
        model_name=config['models']['llm']['model'],
        generation_config={
            "temperature": config['models']['llm']['temperature'],
            "max_output_tokens": config['models']['llm']['max_tokens'],
        }
    )
    
    return model


def create_scene_prompt(source_text: str, scene_count: int, language: str = 'en') -> str:
    """Create a detailed prompt for historical scene generation."""
    
    language_instructions = {
        'en': 'in English',
        'hi': 'in Hindi (हिंदी)',
        'te': 'in Telugu (తెలుగు)'
    }
    
    lang_instruction = language_instructions.get(language, 'in English')
    
    prompt = f"""You are an expert historical visual storyteller.

Convert the following ancient-literature text into a cinematic educational storyboard.

SOURCE TEXT:
{source_text}

CRITICAL REQUIREMENTS:
- All voiceover_line text must be {lang_instruction}
- Keep the narrative faithful to the source text; do not invent modern events
- Use clear, simple, layman-friendly narration suitable for video voiceover
- Keep references visual: places, clothing, architecture, manuscripts, rituals, landscapes
- Visual context must be ancient Indian: Indian characters, Indian attire, Indian temples/palaces/courtyards, Indian manuscripts and art motifs
- Avoid Christianity-related or European religious imagery: no church, cross, crucifix, chapel, bible, cassock, cathedral, or stained-glass motifs
- Avoid modern objects, vehicles, screens, electronics, and modern words
- Maintain chronological flow from beginning to end of the source text
- Ensure scene-to-scene continuity: each new scene should feel like the next step of the same story
- Avoid abrupt topic jumps between scenes

Create exactly {scene_count} scenes that form a complete historical video.

Requirements:
- Each scene should be 4-8 seconds long
- Scene descriptions must be visually rich and image-generation friendly
- Character actions should be physically observable (walking, writing, speaking, gathering, praying, trading, etc.)
- Voiceover must be concise and clearly pronounceable for TTS
- Keep each voiceover_line between 12 and 28 words

Return ONLY a valid JSON array with this exact structure:

[
  {{
    "scene_number": 1,
    "scene_description": "Detailed visual description of the scene setting and environment",
        "character_action": "Specific action the historical character performs (e.g., 'scribe reading manuscript', 'traveler crossing stone bridge')",
    "voiceover_line": "Exact spoken narration for this scene"
  }},
  ...
]

Example for a historical topic:
[
  {{
    "scene_number": 1,
                "scene_description": "Dawn over an ancient Indian river city, sandstone temples and market streets with handwoven banners",
        "character_action": "a scribe opens a palm-leaf manuscript while townspeople gather nearby",
        "voiceover_line": "At sunrise, the city awakens as a scribe begins reciting verses preserved for generations"
  }},
  {{
    "scene_number": 2,
        "scene_description": "Courtyard teaching hall with oil lamps, carved pillars, and students seated on woven mats",
        "character_action": "the teacher gestures to painted diagrams while students repeat key lines",
        "voiceover_line": "In the learning hall, each line is repeated aloud so wisdom can be remembered accurately"
  }}
]

Now generate {scene_count} scenes based on the provided source text.

Return ONLY the JSON array, no additional text.
"""
    
    return prompt


def parse_scene_response(response_text: str) -> List[Dict]:
    """Parse and validate the scene JSON response"""
    
    # Try to extract JSON from the response
    response_text = response_text.strip()
    
    # Remove markdown code blocks if present
    if response_text.startswith("```json"):
        response_text = response_text[7:]
    if response_text.startswith("```"):
        response_text = response_text[3:]
    if response_text.endswith("```"):
        response_text = response_text[:-3]
    
    response_text = response_text.strip()
    
    try:
        scenes = json.loads(response_text)
    except json.JSONDecodeError as e:
        raise ValueError(f"Failed to parse scene JSON: {e}\nResponse: {response_text[:200]}")
    
    # Validate structure
    if not isinstance(scenes, list):
        raise ValueError("Scene response must be a JSON array")
    
    # Handle nested array structure (sometimes Gemini wraps scenes in extra array)
    if len(scenes) == 1 and isinstance(scenes[0], list):
        scenes = scenes[0]
    
    required_fields = [
        "scene_number", "scene_description", 
        "character_action", "voiceover_line"
    ]
    
    for i, scene in enumerate(scenes):
        if not isinstance(scene, dict):
            raise ValueError(f"Scene {i+1} must be a dictionary, got {type(scene)}")
        for field in required_fields:
            if field not in scene:
                raise ValueError(f"Scene {i+1} missing required field: {field}")
    
    return scenes


def build_synced_voiceover(scene_description: str, fallback_text: str = "", scene_number: int = 1) -> str:
    """Create a concise voiceover line that explains what is happening in the scene."""

    text = (scene_description or fallback_text or "").strip()
    if not text:
        return "An important moment from the ancient narrative unfolds in this scene."

    # Remove image-prompt style tokens and keep explanation-focused narration.
    clean = re.sub(r"\s+", " ", text)
    clean = re.sub(r"\bhistorical illustration of\b", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"\bwith period clothing, architecture,? and natural lighting\b", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"\bin an ancient indian royal or temple setting\b", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"\bin a historical setting\b", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"\bin an ancient indian setting\b", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"\s+,\s+", ", ", clean)
    clean = re.sub(r"\bin in\b", "in", clean, flags=re.IGNORECASE)
    clean = clean.strip(" ,.-")

    # Avoid repetitive fixed openings across scenes.
    clean = re.sub(r"^\s*in this scene\s*,?\s*", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"^\s*here\s*,?\s*", "", clean, flags=re.IGNORECASE)

    # Use continuity openers for easy story following.
    openers = [
        "First,",
        "Next,",
        "Then,",
        "After that,",
        "Finally,",
    ]
    opener = openers[(max(scene_number, 1) - 1) % len(openers)]

    # Start body in lower-case when prefixed by opener.
    body = clean[0].lower() + clean[1:] if len(clean) > 1 else clean.lower()
    line = f"{opener} {body}".strip()
    line = re.sub(r"\s+", " ", line)
    words = line.split()
    if len(words) > 26:
        line = " ".join(words[:26]).rstrip(",.;:-") + "."
    elif not line.endswith((".", "!", "?")):
        line += "."
    return line


def enforce_scene_voiceover_sync(scenes: List[Dict]) -> List[Dict]:
    """Fill missing voiceovers while preserving source-faithful generated narration."""

    for scene in scenes:
        existing_line = (scene.get("voiceover_line") or "").strip()
        if not existing_line:
            scene_desc = scene.get("scene_description", "")
            scene["voiceover_line"] = build_synced_voiceover(
                scene_description=scene_desc,
                fallback_text="",
                scene_number=int(scene.get("scene_number", 1))
            )

    # Ensure each scene has unique spoken text to avoid repeated narration.
    seen = {}
    for scene in scenes:
        line = scene.get("voiceover_line", "").strip()
        key = line.lower()
        if key in seen:
            action = scene.get("character_action", "figures continue the narrative").strip().rstrip(".")
            line = f"{line.rstrip('.')} Here, {action}."
            scene["voiceover_line"] = line
            key = line.lower()
        seen[key] = True

    return scenes


def _split_topic_into_unique_segments(topic: str, scene_count: int) -> List[str]:
    """Split source text into scene_count unique narrative segments."""

    normalized = re.sub(r"\s+", " ", topic).strip()
    if not normalized:
        return ["A key moment unfolds"] * scene_count

    # Prefer sentence-aware splitting first.
    raw_sentences = [s.strip(" ,") for s in re.split(r"(?<=[.!?])\s+", normalized) if s.strip()]
    sentences = raw_sentences if raw_sentences else [normalized]

    segments: List[str] = []

    if len(sentences) >= scene_count:
        stride = len(sentences) / scene_count
        for i in range(scene_count):
            start = int(i * stride)
            end = int((i + 1) * stride)
            chunk = " ".join(sentences[start:max(start + 1, end)]).strip()
            segments.append(chunk)
    else:
        # Fall back to word chunks, then expand with unique phase framing.
        words = normalized.split()
        per_chunk = max(4, math.ceil(len(words) / max(1, scene_count)))
        for i in range(scene_count):
            start = i * per_chunk
            end = min(len(words), (i + 1) * per_chunk)
            if start < len(words):
                segments.append(" ".join(words[start:end]).strip())

    phases = [
        "opening moment",
        "main action",
        "public reaction",
        "ceremonial transition",
        "closing moment",
    ]

    while len(segments) < scene_count:
        base = sentences[min(len(segments), len(sentences) - 1)]
        phase = phases[len(segments) % len(phases)]
        segments.append(f"{phase}: {base}")

    # Final uniqueness guard.
    used = set()
    unique_segments = []
    for i, seg in enumerate(segments[:scene_count], start=1):
        candidate = seg.strip().rstrip(".")
        lower = candidate.lower()
        if lower in used:
            candidate = f"Scene {i} continuation: {candidate}"
            lower = candidate.lower()
        used.add(lower)
        unique_segments.append(candidate)

    return unique_segments


def generate_scene_breakdown(topic: str, config: Dict, language: str = 'en') -> tuple[List[Dict], Optional[Dict]]:
    """
    Main function to generate scene breakdown from source text.
    
    Args:
        topic: User-provided ancient-literature source text or title
        config: Configuration dictionary
        language: Language code ('en', 'hi', 'te')
        
    Returns:
        Tuple of (scenes_list, compliance_report)
        compliance_report is always None in historical mode (kept for compatibility)
    """
    
    lang_names = {'en': 'English', 'hi': 'Hindi', 'te': 'Telugu'}
    print(f"   📜 Source text/topic: {topic[:120]}{'...' if len(topic) > 120 else ''}")
    print(f"   🌐 Language: {lang_names.get(language, 'English')}")
    print(f"   🤖 Using: {config['models']['llm']['model']}")

    if language != 'en':
        print("   ⚠️  Historical pipeline is optimized for English source text and voiceover")
    
    # Configure Gemini
    model = configure_gemini(config)
    
    # Generate prompt from source text
    scene_count = config['pipeline']['scene_count']
    prompt = create_scene_prompt(topic, scene_count, language)
    
    print(f"   🔄 Generating {scene_count} historical scenes...")
    
    # Generate scenes
    response = model.generate_content(prompt)
    
    # Parse response
    scenes = parse_scene_response(response.text)
    
    # Validate scene count
    if len(scenes) != scene_count:
        print(f"   ⚠️  Warning: Expected {scene_count} scenes, got {len(scenes)}")

    scenes = enforce_scene_voiceover_sync(scenes)
    
    compliance_report = None
    
    # Display preview
    print(f"\n   Preview of scenes:")
    for scene in scenes[:2]:  # Show first 2 scenes
        print(f"   • Scene {scene['scene_number']}: {scene['scene_description'][:60]}...")
    
    if len(scenes) > 2:
        print(f"   • ... and {len(scenes) - 2} more scenes")
    
    return scenes, compliance_report


# Fallback function for testing without API key
def generate_mock_scenes(topic: str, scene_count: int = 5) -> List[Dict]:
    """Generate mock scenes for testing purposes"""
    
    print("   ⚠️  Using mock scene generation (for testing)")
    
    normalized = re.sub(r"\s+", " ", topic).strip()
    lower = normalized.lower()
    scenes = []

    epic_keywords = ["rama", "sita", "shiva", "bow", "swayamvara"]
    is_indian_epic_mode = any(k in lower for k in epic_keywords)

    if is_indian_epic_mode:
        phase_descriptions = [
            "A grand ancient Indian swayamvara court with carved stone pillars, oil lamps, royal banners, and gathered kings awaiting the challenge",
            "Prince Rama steps forward before the assembly and firmly grips Lord Shiva's mighty bow while the court watches in silence",
            "With effortless strength, Rama lifts and breaks the bow, and the hall erupts in astonishment and reverent applause",
            "Princess Sita joyfully garlands Rama as elders bless the union and musicians begin a ceremonial celebration",
            "The royal court continues festive rituals with flower offerings, conch sounds, and blessings for the divine couple",
        ]
        phase_actions = [
            "kings, sages, and citizens gather respectfully in the royal hall",
            "Rama advances confidently and takes hold of the sacred bow",
            "witnesses react with awe as the bow breaks",
            "Sita places the garland around Rama and they bow to elders",
            "priests and musicians perform traditional celebratory rites",
        ]

        for i in range(scene_count):
            desc = phase_descriptions[min(i, len(phase_descriptions) - 1)]
            action = phase_actions[min(i, len(phase_actions) - 1)]
            scenes.append(
                {
                    "scene_number": i + 1,
                    "scene_description": desc,
                    "character_action": action,
                    "voiceover_line": build_synced_voiceover(desc, normalized, i + 1),
                }
            )
    else:
        segments = _split_topic_into_unique_segments(topic, scene_count)
        action_templates = [
            "the setting and main characters are introduced",
            "the central event begins and key details become clear",
            "the consequences of the event are seen by everyone present",
            "people respond and the meaning of the event becomes clearer",
            "the story concludes with the final outcome",
        ]

        for i, chunk in enumerate(segments, start=1):
            action_text = action_templates[(i - 1) % len(action_templates)]
            transition = ["At first", "Soon after", "Then", "Afterward", "In the end"][(i - 1) % 5]
            voiceover_line = chunk.strip()
            if voiceover_line and not voiceover_line.endswith((".", "!", "?")):
                voiceover_line += "."
            scene_description = (
                f"An ancient Indian manuscript recitation scene representing this passage: {chunk}. "
                f"The same traditional setting continues with palm-leaf manuscripts, stone architecture, Indian attire, and brass lamps"
            )
            scenes.append(
                {
                    "scene_number": i,
                    "scene_description": scene_description,
                    "character_action": action_text,
                    "voiceover_line": voiceover_line,
                }
            )

    return enforce_scene_voiceover_sync(scenes)
