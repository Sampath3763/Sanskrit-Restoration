/**
 * Gemini AI Client for manuscript analysis
 * Uses Google's Generative AI SDK for vision analysis
 */

import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.warn("GEMINI_API_KEY not set - manuscript analysis will fail");
}

const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

export interface ManuscriptAnalysisResult {
  extractedText: string;
  restoredText: string;
  damagedRegions: string[];
  translation: string;
  insights: {
    scriptType: string;
    estimatedPeriod: string;
    periodReasoning: string;
    contentSummary: string;
    culturalSignificance: string;
  };
}

/**
 * Analyze a manuscript image using Gemini Vision
 */
export async function analyzeManuscript(
  originalImageBase64: string,
  originalMimeType: string,
  preprocessedImageBase64?: string,
  preprocessedMimeType?: string
): Promise<ManuscriptAnalysisResult> {
  if (!genAI) {
    throw new Error("GEMINI_API_KEY not configured");
  }

  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  // Build image parts
  const imageParts: Array<{ inlineData: { data: string; mimeType: string } }> = [];

  // Always include original image
  imageParts.push({
    inlineData: {
      data: originalImageBase64,
      mimeType: originalMimeType,
    },
  });

  // Include preprocessed image if available
  if (preprocessedImageBase64 && preprocessedMimeType) {
    imageParts.push({
      inlineData: {
        data: preprocessedImageBase64,
        mimeType: preprocessedMimeType,
      },
    });
  }

  const hasPreprocessed = preprocessedImageBase64 && preprocessedMimeType;

  const prompt = `You are a world-class Sanskrit paleographer with decades of experience across every major Indic script (Devanagari, Grantha, Sharada, Nandinagari, Bengali, Odia, Assamese, Modi, etc.) and every kind of manuscript substrate (palm leaf, birch bark, handmade paper, cloth-backed folios).

${hasPreprocessed ? `You are provided with TWO images:
1. ORIGINAL IMAGE: The raw manuscript scan - use this for historical analysis (material, ink color, aging patterns, substrate type)
2. PREPROCESSED IMAGE: Enhanced/binarized version - use this for clearer text extraction

` : ''}Read the image(s) with lab-grade rigor:
1. Always scan left-to-right, top-to-bottom, respecting original line wraps.
2. When the ink is faint, smudged, or overlapping, attempt a best-effort reading before marking damage.
3. Use square brackets with fully uppercase DAMAGED (e.g., [DAMAGED], [DAMAGED-2-CHARS]) ONLY when glyphs are entirely unrecoverable.
4. Preserve sandhi, visarga, anusvara, chandrabindu, avagraha, and punctuation exactly as written.
5. When ligatures are ambiguous, provide the most probable reading followed by the alternate inside <angle brackets>.
6. Recognize red-ink or marginal annotations; append them as separate lines prefixed with "[MARGINAL]".
7. Normalize whitespace so every original line becomes one newline-separated entry; retain danda/double-danda markers between sentences/verses.
8. Identify the script style (e.g., "Sharada with Devanagari influence") and note any distinctive palaeographic cues (ink, nib width, ruling lines, decorative head strokes).
9. After transcription, produce a critical reconstruction that resolves damaged spots using internal context, classical Sanskrit metrics, and known textual parallels. If nothing is damaged, repeat the transcription verbatim.
10. Provide an analytical summary covering text genre, deity/topic, probable century, and cultural importance.
11. For historical insights, examine the ORIGINAL image for material evidence: paper/palm leaf texture, ink oxidation, binding holes, marginal wear patterns.

Return raw JSON **only** in this schema:
{
  "extractedText": "Line-by-line transcription exactly as seen. Keep original order and separators.",
  "restoredText": "Critical edition with damaged portions intelligently restored. Replace each repair inline; do not use Markdown.",
  "damagedRegions": ["Each entry must describe the repaired region and why it was inferred"],
  "translation": "Faithful English translation. Use prose sentences; include verse numbers if present.",
  "insights": {
    "scriptType": "Precise script identification (e.g., 'Late 17th c. Devanagari with Sharada ligatures')",
    "estimatedPeriod": "Century range, e.g., 'c. 15th-16th CE'",
    "periodReasoning": "Bullet-style justification referencing glyph shapes, materials, orthography, historical context",
    "contentSummary": "2-3 sentences summarizing subject, genre, and any identifiable work or author",
    "culturalSignificance": "Why this passage matters (ritual use, philosophical insight, literary value, etc.)"
  }
}

If the image is not Sanskrit or is unreadable, explicitly set extractedText="" and use damagedRegions with an explanation such as "Image illegible".`;

  const result = await model.generateContent([prompt, ...imageParts]);
  const response = result.response;
  const text = response.text();

  // Parse JSON from response
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {
      extractedText: text,
      restoredText: text,
      damagedRegions: [],
      translation: "Unable to parse structured response from AI.",
      insights: {
        scriptType: "Unknown",
        estimatedPeriod: "Unknown",
        periodReasoning: "Could not determine period from available information.",
        contentSummary: "Manuscript analysis was incomplete.",
        culturalSignificance: "Unable to determine cultural significance.",
      },
    };
  }

  try {
    return JSON.parse(jsonMatch[0]);
  } catch {
    return {
      extractedText: text,
      restoredText: text,
      damagedRegions: [],
      translation: "Unable to parse structured response from AI.",
      insights: {
        scriptType: "Unknown",
        estimatedPeriod: "Unknown",
        periodReasoning: "Could not determine period from available information.",
        contentSummary: "Manuscript analysis was incomplete.",
        culturalSignificance: "Unable to determine cultural significance.",
      },
    };
  }
}
