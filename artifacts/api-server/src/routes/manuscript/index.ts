import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { manuscriptsTable } from "@workspace/db/schema";
import { desc, eq } from "drizzle-orm";
import {
  ProcessManuscriptBody,
  GenerateAudioBody,
  GenerateVideoBody,
} from "@workspace/api-zod";
import {
  persistManuscriptFallback,
  getManuscriptFallback,
  listManuscriptsFallback,
} from "../../lib/manuscript-store";
import { runOcrService } from "../../lib/ocr-service";
import { analyzeManuscriptWithGroq } from "../../lib/groq-client";
import {
  AudioClientNotConfiguredError,
  isAudioConfigured,
  textToSpeech,
} from "@workspace/integrations-openai-ai-server/audio";
import { synthesizeWithGoogleTts } from "../../lib/google-tts";
import { synthesizeWithGtts } from "../../lib/gtts";
import { runVideoGenerator } from "../../lib/video-generator";
import { promises as fs } from "node:fs";
import { existsSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

type ManuscriptRecord = {
  id: string | number;
  processedAt: Date | string;
  ocrExtractedText: string;
  extractedText: string;
  restoredText: string;
  damagedRegions: string[];
  translation: string;
  scriptType: string;
  estimatedPeriod: string;
  periodReasoning: string;
  contentSummary: string;
  culturalSignificance: string;
};

const toApiResponse = (record: ManuscriptRecord) => ({
  id: String(record.id),
  ocrExtractedText: record.ocrExtractedText,
  extractedText: record.extractedText,
  restoredText: record.restoredText,
  damagedRegions: record.damagedRegions,
  translation: record.translation,
  insights: {
    scriptType: record.scriptType,
    estimatedPeriod: record.estimatedPeriod,
    periodReasoning: record.periodReasoning,
    contentSummary: record.contentSummary,
    culturalSignificance: record.culturalSignificance,
  },
  processedAt:
    record.processedAt instanceof Date
      ? record.processedAt.toISOString()
      : new Date(record.processedAt).toISOString(),
});

const router: IRouter = Router();

const findWorkspaceRoot = (startDir: string): string => {
  let current = path.resolve(startDir);
  while (true) {
    if (existsSync(path.join(current, "pnpm-workspace.yaml"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return path.resolve(startDir, "..", "..", "..");
    }
    current = parent;
  }
};

const workspaceRoot = findWorkspaceRoot(import.meta.dirname);
const mediaDir = path.resolve(workspaceRoot, "artifacts", "api-server", "data", "media");

const resolveWorkspacePath = (value: string): string =>
  path.isAbsolute(value) ? value : path.resolve(workspaceRoot, value);

const ensureMediaDir = async (): Promise<void> => {
  await fs.mkdir(mediaDir, { recursive: true });
};

const saveMediaFile = async (
  buffer: Buffer,
  extension: string,
): Promise<string> => {
  await ensureMediaDir();
  const safeExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
  const fileName = `${randomUUID()}.${safeExtension}`;
  await fs.writeFile(path.join(mediaDir, fileName), buffer);
  return `/api/media/${fileName}`;
};

const copyMediaFile = async (
  sourcePath: string,
  extension: string,
): Promise<string> => {
  await ensureMediaDir();
  const safeExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
  const fileName = `${randomUUID()}.${safeExtension}`;
  await fs.copyFile(sourcePath, path.join(mediaDir, fileName));
  return `/api/media/${fileName}`;
};

const getMediaMimeType = (fileName: string): string => {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === ".mp4") return "video/mp4";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".ogg") return "audio/ogg";
  if (ext === ".m4a") return "audio/mp4";
  return "application/octet-stream";
};

const getAudioMimeType = (buffer: Buffer): string => {
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x41 &&
    buffer[10] === 0x56 &&
    buffer[11] === 0x45
  ) {
    return "audio/wav";
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0x49 &&
    buffer[1] === 0x44 &&
    buffer[2] === 0x33
  ) {
    return "audio/mpeg";
  }
  if (
    buffer.length >= 2 &&
    buffer[0] === 0xff &&
    (buffer[1] & 0xe0) === 0xe0
  ) {
    return "audio/mpeg";
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x4f &&
    buffer[1] === 0x67 &&
    buffer[2] === 0x67 &&
    buffer[3] === 0x53
  ) {
    return "audio/ogg";
  }
  if (
    buffer.length >= 8 &&
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70
  ) {
    return "audio/mp4";
  }
  return "audio/mpeg";
};

const getAudioExtension = (mimeType: string): string => {
  if (mimeType === "audio/wav") return "wav";
  if (mimeType === "audio/ogg") return "ogg";
  if (mimeType === "audio/mp4") return "m4a";
  return "mp3";
};

router.get("/media/:fileName", async (req, res) => {
  const { fileName } = req.params;
  if (!/^[a-f0-9-]+\.[a-z0-9]+$/i.test(fileName)) {
    res.status(400).json({
      error: "INVALID_MEDIA",
      message: "Invalid media file name.",
    });
    return;
  }

  const filePath = path.join(mediaDir, fileName);
  const resolvedPath = path.resolve(filePath);
  if (!resolvedPath.startsWith(mediaDir + path.sep)) {
    res.status(400).json({
      error: "INVALID_MEDIA",
      message: "Invalid media file path.",
    });
    return;
  }

  try {
    await fs.access(resolvedPath);
    res.type(getMediaMimeType(fileName));
    res.setHeader("Accept-Ranges", "bytes");
    res.sendFile(resolvedPath);
  } catch {
    res.status(404).json({
      error: "MEDIA_NOT_FOUND",
      message: "Generated media file was not found.",
    });
  }
});

router.post("/manuscript/process", async (req, res) => {
  const parsed = ProcessManuscriptBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "VALIDATION_ERROR",
      message: parsed.error.message,
    });
    return;
  }

  const { imageBase64, mimeType } = parsed.data;

  try {
    // Step 1: Run OCR preprocessing and extraction
    req.log.info("Running OCR preprocessing and extraction");
    const imageBuffer = Buffer.from(imageBase64, "base64");
    const ocrResult = await runOcrService(imageBuffer, mimeType);

    let ocrExtractedText = "";
    let preprocessedImageBase64: string | undefined;
    let preprocessedMimeType: string | undefined;
    let preprocessingStages: Array<{
      stage: string;
      imageBase64: string;
      mimeType: string;
    }> = [];

    if (ocrResult.preprocessedImagePath) {
      req.log.info("OCR preprocessing successful");
      ocrExtractedText = ocrResult.ocrText;

      // Read the preprocessed image and convert to base64
      try {
        const preprocessedBuffer = await fs.readFile(ocrResult.preprocessedImagePath);
        preprocessedImageBase64 = preprocessedBuffer.toString("base64");
        preprocessedMimeType = "image/png";
      } catch (err) {
        req.log.warn({ err }, "Failed to read preprocessed image");
      }

      if (ocrResult.stagePaths && Object.keys(ocrResult.stagePaths).length > 0) {
        const stageEntries = Object.entries(ocrResult.stagePaths);
        const stageResults = await Promise.all(
          stageEntries.map(async ([stage, stagePath]) => {
            try {
              const buffer = await fs.readFile(stagePath);
              return {
                stage,
                imageBase64: buffer.toString("base64"),
                mimeType: "image/png",
              };
            } catch (err) {
              req.log.warn({ err, stage }, "Failed to read preprocessing stage image");
              return null;
            }
          }),
        );

        preprocessingStages = stageResults.filter(Boolean) as Array<{
          stage: string;
          imageBase64: string;
          mimeType: string;
        }>;
      }
    } else {
      req.log.warn(
        { error: ocrResult.error },
        "OCR preprocessing failed, using original image only"
      );
    }


    // Step 2: Run Groq analysis on images
    req.log.info("Running Groq analysis on manuscript images");
    const analysisResult = await analyzeManuscriptWithGroq(
      imageBase64,
      mimeType,
      preprocessedImageBase64,
      preprocessedMimeType,
      ocrExtractedText,
    );

    const ocrTrimmed = ocrExtractedText.trim();
    const isOnlyAsterisks = ocrTrimmed.length > 0 && /^[*\s]+$/.test(ocrTrimmed);
    if (!ocrTrimmed || isOnlyAsterisks) {
      ocrExtractedText = analysisResult.extractedText?.trim() || "(No text extracted)";
    }

    const manuscriptValues = {
      ocrExtractedText,
      extractedText: analysisResult.extractedText ?? "",
      restoredText: analysisResult.restoredText ?? "",
      damagedRegions: analysisResult.damagedRegions ?? [],
      translation: analysisResult.translation ?? "",
      scriptType: analysisResult.insights?.scriptType ?? "Unknown",
      estimatedPeriod: analysisResult.insights?.estimatedPeriod ?? "Unknown",
      periodReasoning: analysisResult.insights?.periodReasoning ?? "",
      contentSummary: analysisResult.insights?.contentSummary ?? "",
      culturalSignificance: analysisResult.insights?.culturalSignificance ?? "",
    };

    let persistedResponse;

    // Try database first, fall back to JSON file storage
    if (db) {
      try {
        const [saved] = await db
          .insert(manuscriptsTable)
          .values(manuscriptValues)
          .returning();
        persistedResponse = toApiResponse(saved);
      } catch (dbErr) {
        req.log.error(
          { err: dbErr },
          "Database write failed. Falling back to local manuscript store",
        );
        const fallbackRecord = await persistManuscriptFallback(manuscriptValues);
        persistedResponse = toApiResponse(fallbackRecord);
      }
    } else {
      // No database configured, use fallback store
      const fallbackRecord = await persistManuscriptFallback(manuscriptValues);
      persistedResponse = toApiResponse(fallbackRecord);
    }

    res.json({
      ...persistedResponse,
      preprocessedImageBase64,
      preprocessedMimeType,
      preprocessingStages,
    });
  } catch (err) {
    req.log.error({ err }, "Error processing manuscript");

    const status =
      typeof err === "object" && err && "status" in err
        ? Number((err as { status?: number }).status)
        : null;

    const fallbackMessage =
      typeof err === "object" && err && "message" in err
        ? String((err as { message?: string }).message)
        : "Failed to process manuscript image.";

    if (status && Number.isFinite(status) && status < 500) {
      res.status(status).json({
        error: "PROCESSING_ERROR",
        message: fallbackMessage,
      });
      return;
    }

    res.status(500).json({
      error: "PROCESSING_ERROR",
      message: "Failed to process manuscript image.",
    });
  }
});

router.post("/manuscript/tts", async (req, res) => {
  const parsed = GenerateAudioBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "VALIDATION_ERROR",
      message: parsed.error.message,
    });
    return;
  }
  try {
    const googleCredentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    const googleVoiceName = process.env.GOOGLE_TTS_VOICE;

    // Map frontend language to TTS language codes
    const languageMap: Record<string, { google: string; gtts: string }> = {
      english: { google: "en-US", gtts: "en" },
      hindi: { google: "hi-IN", gtts: "hi" },
      telugu: { google: "te-IN", gtts: "te" },
      sanskrit: { google: "hi-IN", gtts: "hi" },
    };
    const langKey = (parsed.data.language || "english").toLowerCase();
    const langCodes = languageMap[langKey] ?? languageMap.english;
    const isEnglish = langKey === "english";

    let audioBuffer: Buffer;

    // For non-English languages, use gTTS directly — it translates the English
    // text into the target language before speaking. Google Cloud TTS only reads
    // the text as-is without translation.
    if (!isEnglish) {
      try {
        audioBuffer = await synthesizeWithGtts(parsed.data.text, {
          languageCode: langCodes.gtts,
          pythonExecutable: process.env.OCR_PYTHON_EXECUTABLE,
        });
      } catch (gttsErr) {
        req.log.warn({ err: gttsErr }, "gTTS failed for non-English language");
        res.status(503).json({
          error: "TTS_UNAVAILABLE",
          message: `Failed to generate ${langKey} audio. Ensure gTTS is installed in the Python environment.`,
        });
        return;
      }
    } else if (googleCredentialsPath) {
      try {
        process.env.GOOGLE_APPLICATION_CREDENTIALS =
          resolveWorkspacePath(googleCredentialsPath);
        audioBuffer = await synthesizeWithGoogleTts(parsed.data.text, {
          languageCode: langCodes.google,
          voiceName: googleVoiceName,
        });
      } catch (googleErr) {
        req.log.warn({ err: googleErr }, "Google TTS failed, trying fallbacks");

        try {
          if (isAudioConfigured()) {
            audioBuffer = await textToSpeech(parsed.data.text, "alloy", "mp3");
          } else {
            audioBuffer = await synthesizeWithGtts(parsed.data.text, {
              languageCode: langCodes.gtts,
              pythonExecutable: process.env.OCR_PYTHON_EXECUTABLE,
            });
          }
        } catch (fallbackErr) {
          req.log.warn({ err: fallbackErr }, "Fallback TTS failed");
          res.status(503).json({
            error: "TTS_UNAVAILABLE",
            message:
              "Google TTS failed and no fallback audio provider is available.",
          });
          return;
        }
      }
    } else {
      try {
        if (isAudioConfigured()) {
          audioBuffer = await textToSpeech(parsed.data.text, "alloy", "mp3");
        } else {
          audioBuffer = await synthesizeWithGtts(parsed.data.text, {
            languageCode: langCodes.gtts,
            pythonExecutable: process.env.OCR_PYTHON_EXECUTABLE,
          });
        }
      } catch (fallbackErr) {
        req.log.warn({ err: fallbackErr }, "Fallback TTS failed");
        res.status(503).json({
          error: "TTS_UNAVAILABLE",
          message:
            "Text-to-speech is not configured. Install gTTS in the Python environment.",
        });
        return;
      }
    }
    const audioMimeType = getAudioMimeType(audioBuffer);
    const audioUrl = await saveMediaFile(
      audioBuffer,
      getAudioExtension(audioMimeType),
    );

    res.json({
      audioBase64: audioBuffer.toString("base64"),
      mimeType: audioMimeType,
      audioUrl,
    });
  } catch (err) {
    if (err instanceof AudioClientNotConfiguredError) {
      res.status(503).json({
        error: "TTS_UNAVAILABLE",
        message:
          err instanceof Error ? err.message : "Text-to-speech is not configured.",
      });
      return;
    }
    req.log.error({ err }, "Text-to-speech failed");
    res.status(500).json({
      error: "TTS_ERROR",
      message: "Failed to generate audio.",
    });
  }
});

router.post("/manuscript/video", async (req, res) => {
  const parsed = GenerateVideoBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "VALIDATION_ERROR",
      message: parsed.error.message,
    });
    return;
  }

  const { text, language } = parsed.data;

  try {
    const result = await runVideoGenerator(text, language);

    if (!result.success || !result.videoPath) {
      req.log.error(
        { err: result.error },
        "Video generator returned no output",
      );
      res.status(500).json({
        error: "VIDEO_GENERATION_FAILED",
        message: result.error || "Failed to generate video.",
      });
      return;
    }

    const buffer = await fs.readFile(result.videoPath);
    const fileName = path.basename(result.videoPath);
    const fileSizeMb = Number((buffer.byteLength / (1024 * 1024)).toFixed(2));
    const videoUrl = await copyMediaFile(result.videoPath, "mp4");

    res.json({
      videoBase64: buffer.toString("base64"),
      mimeType: "video/mp4",
      fileName,
      fileSizeMb,
      videoUrl,
    });
  } catch (err) {
    req.log.error({ err }, "Video generation failed");
    res.status(500).json({
      error: "VIDEO_GENERATION_FAILED",
      message: "Failed to generate video.",
    });
  }
});

router.get("/manuscript/history", async (req, res) => {
  // Try database first if available
  if (db) {
    try {
      const manuscripts = await db
        .select({
          id: manuscriptsTable.id,
          scriptType: manuscriptsTable.scriptType,
          estimatedPeriod: manuscriptsTable.estimatedPeriod,
          contentSummary: manuscriptsTable.contentSummary,
          processedAt: manuscriptsTable.processedAt,
        })
        .from(manuscriptsTable)
        .orderBy(desc(manuscriptsTable.processedAt))
        .limit(20);

      res.json(
        manuscripts.map((m: {
          id: string | number;
          scriptType: string;
          estimatedPeriod: string;
          contentSummary: string;
          processedAt: Date;
        }) => ({
          id: String(m.id),
          scriptType: m.scriptType,
          estimatedPeriod: m.estimatedPeriod,
          contentSummary: m.contentSummary,
          processedAt: m.processedAt.toISOString(),
        })),
      );
      return;
    } catch (err) {
      req.log.error({ err }, "Error fetching manuscript history from database");
    }
  }

  // Fall back to JSON file storage
  try {
    const fallbackHistory = await listManuscriptsFallback(20);
    res.json(
      fallbackHistory.map((m) => ({
        id: m.id,
        scriptType: m.scriptType,
        estimatedPeriod: m.estimatedPeriod,
        contentSummary: m.contentSummary,
        processedAt: m.processedAt,
      })),
    );
  } catch (fallbackErr) {
    req.log.error(
      { err: fallbackErr },
      "Fallback manuscript history store failed",
    );
    res.status(500).json({
      error: "DB_ERROR",
      message: "Failed to fetch manuscript history.",
    });
  }
});

router.get("/manuscript/:id", async (req, res) => {
  const { id } = req.params;

  if (db) {
    const numericId = Number(id);
    if (Number.isFinite(numericId)) {
      try {
        const [record] = await db
          .select()
          .from(manuscriptsTable)
          .where(eq(manuscriptsTable.id, numericId))
          .limit(1);

        if (record) {
          res.json(toApiResponse(record));
          return;
        }
      } catch (err) {
        req.log.error({ err }, "Error fetching manuscript detail from database");
      }
    }
  }

  try {
    const fallbackRecord = await getManuscriptFallback(id);
    if (fallbackRecord) {
      res.json(toApiResponse(fallbackRecord));
      return;
    }
  } catch (fallbackErr) {
    req.log.error(
      { err: fallbackErr },
      "Fallback manuscript detail store failed",
    );
  }

  res.status(404).json({
    error: "NOT_FOUND",
    message: "Manuscript not found.",
  });
});

export default router;
