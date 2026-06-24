import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";

export interface VideoGenerationResult {
  success: boolean;
  error: string | null;
  videoPath: string | null;
}

export async function runVideoGenerator(
  text: string,
  language: "en" | "hi" | "te",
): Promise<VideoGenerationResult> {
  const pythonExecutable =
    process.env.VIDEO_PYTHON_EXECUTABLE ||
    process.env.OCR_PYTHON_EXECUTABLE ||
    (process.platform === "win32" ? "python" : "python3");

  const scriptPath = path.resolve(
    import.meta.dirname,
    "..",
    "..",
    "..",
    "videogenerator",
    "video_api_wrapper.py",
  );

  try {
    await fs.access(scriptPath);
  } catch {
    return {
      success: false,
      error: "Video generator script not found",
      videoPath: null,
    };
  }

  return new Promise((resolve) => {
    const proc = spawn(pythonExecutable, [scriptPath, language, text], {
      cwd: path.dirname(scriptPath),
      env: {
        ...process.env,
        PYTHONIOENCODING: "utf-8",
        OUTPUT_RESOLUTION: process.env.OUTPUT_RESOLUTION || "512",
        SCENE_COUNT: process.env.SCENE_COUNT || "4",
        OUTPUT_FPS: process.env.OUTPUT_FPS || "24",
      },
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    proc.stderr.on("data", (data) => {
      const chunk = data.toString();
      stderr += chunk;
      process.stderr.write(chunk);
    });

    proc.on("close", () => {
      try {
        const payload = JSON.parse(stdout);
        resolve({
          success: Boolean(payload.success),
          error: payload.error ?? null,
          videoPath: payload.video_path ?? null,
        });
      } catch (error) {
        resolve({
          success: false,
          error:
            stderr ||
            `Failed to parse video generator output: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          videoPath: null,
        });
      }
    });

    proc.on("error", (error) => {
      resolve({
        success: false,
        error: `Failed to start video generator: ${error.message}`,
        videoPath: null,
      });
    });
  });
}
