/**
 * Groq (OpenAI-compatible) client for manuscript analysis.
 * Uses OCR text as input and returns structured JSON output.
 */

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

const fallbackResult: ManuscriptAnalysisResult = {
  extractedText: "",
  restoredText: "",
  damagedRegions: [],
  translation: "",
  insights: {
    scriptType: "Unknown",
    estimatedPeriod: "Unknown",
    periodReasoning: "",
    contentSummary: "",
    culturalSignificance: "",
  },
};

function safeJsonExtract(text: string): ManuscriptAnalysisResult {
  const stripCodeFences = (value: string) =>
    value.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();

  const sanitizeJson = (value: string) => {
    let cleaned = stripCodeFences(value);
    cleaned = cleaned
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/,\s*([}\]])/g, "$1");
    return cleaned;
  };

  const extractJson = (value: string) => {
    const start = value.indexOf("{");
    const end = value.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return value.slice(start, end + 1);
    }
    return null;
  };

  const extractField = (value: string, field: string) => {
    const regex = new RegExp(`${field}\\s*\\"?\\s*:\\s*[\"']([\\s\\S]*?)[\"']\\s*(,|})`, "i");
    const match = value.match(regex);
    return match ? match[1].trim() : "";
  };

  const candidate = extractJson(text);
  if (candidate) {
    const sanitized = sanitizeJson(candidate);
    try {
      return JSON.parse(sanitized);
    } catch {
      // fall through to heuristic extraction
    }
  }

  const cleaned = sanitizeJson(text);
  const extractedText = extractField(cleaned, "extractedText") || cleaned;
  const restoredText = extractField(cleaned, "restoredText") || extractedText;
  const translation = extractField(cleaned, "translation") || "";
  const scriptType = extractField(cleaned, "scriptType") || fallbackResult.insights.scriptType;
  const estimatedPeriod = extractField(cleaned, "estimatedPeriod") || fallbackResult.insights.estimatedPeriod;
  const periodReasoning = extractField(cleaned, "periodReasoning");
  const contentSummary = extractField(cleaned, "contentSummary") || "Manuscript analysis was incomplete.";
  const culturalSignificance = extractField(cleaned, "culturalSignificance");

  return {
    ...fallbackResult,
    extractedText,
    restoredText,
    translation,
    insights: {
      scriptType,
      estimatedPeriod,
      periodReasoning,
      contentSummary,
      culturalSignificance,
    },
  };
}

export async function analyzeManuscriptWithGroq(
  originalImageBase64: string,
  originalMimeType: string,
  preprocessedImageBase64?: string,
  preprocessedMimeType?: string,
  ocrText?: string,
): Promise<ManuscriptAnalysisResult> {
  if (!originalImageBase64.trim()) {
    return {
      ...fallbackResult,
      translation: "No image data was provided for analysis.",
      insights: {
        ...fallbackResult.insights,
        contentSummary: "No image data was available for analysis.",
      },
    };
  }

  const model =
    process.env.MANUSCRIPT_VISION_MODEL?.trim() ||
    "meta-llama/llama-4-scout-17b-16e-instruct";

  const systemPrompt =
    "You are a world-class Sanskrit paleographer and philologist. " +
    "You will receive manuscript images and must produce a structured JSON response.";

  const hasPreprocessed = Boolean(preprocessedImageBase64 && preprocessedMimeType);
  const cleanedOcr = (ocrText ?? "").trim();
  const ocrSection = cleanedOcr
    ? `OCR TEXT (from preprocessing):\n${cleanedOcr}\n\n`
    : "";

  const userPrompt = `You are provided with ${hasPreprocessed ? "two" : "one"} image${hasPreprocessed ? "s" : ""}:
${hasPreprocessed ? "1. ORIGINAL IMAGE: the raw manuscript scan.\n2. PREPROCESSED IMAGE: enhanced/binarized for legibility.\n\n" : ""}${ocrSection}Return RAW JSON ONLY (no prose, no Markdown, no code fences). Use this exact schema and keys:
{
  "extractedText": "Line-by-line transcription exactly as seen. Keep original order and separators.",
  "restoredText": "Critical edition with damaged portions intelligently restored. Replace each repair inline; do not use Markdown.",
  "damagedRegions": ["Each entry must describe the repaired region and why it was inferred"],
  "translation": "Faithful English translation that includes BOTH (a) the OCR text content when present and (b) any reconstructed text, in order. Use prose sentences; include verse numbers if present.",
  "insights": {
    "scriptType": "Precise script identification (e.g., 'Late 17th c. Devanagari with Sharada ligatures')",
    "estimatedPeriod": "Century range, e.g., 'c. 15th-16th CE'",
    "periodReasoning": "Bullet-style justification referencing orthography, vocabulary, and internal evidence",
    "contentSummary": "2-3 sentences summarizing subject, genre, and any identifiable work or author",
    "culturalSignificance": "Why this passage matters (ritual use, philosophical insight, literary value, etc.)"
  }
}
\nAlways provide a best-effort English translation, even if partial. Never say the translation is unavailable or requires more context.
If the image is not Sanskrit or is unreadable, set extractedText="" and explain in damagedRegions, but still supply a minimal, best-effort translation from any legible fragments.`;

  const { openai } = await import("@workspace/integrations-openai-ai-server");
  const content: Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }> = [
    { type: "text", text: userPrompt },
    {
      type: "image_url",
      image_url: {
        url: `data:${originalMimeType};base64,${originalImageBase64}`,
      },
    },
  ];

  if (hasPreprocessed && preprocessedImageBase64 && preprocessedMimeType) {
    content.push({
      type: "image_url",
      image_url: {
        url: `data:${preprocessedMimeType};base64,${preprocessedImageBase64}`,
      },
    });
  }

  const response = await openai.chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content },
    ],
    temperature: 0.2,
  });

  const message = response.choices[0]?.message?.content ?? "";
  return safeJsonExtract(message);
}
