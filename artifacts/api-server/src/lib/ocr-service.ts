/**
 * Sanskrit OCR Service Bridge
 * Node.js wrapper for the Python OCR preprocessing and extraction pipeline.
 */

import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export interface OcrServiceResult {
  success: boolean;
  error: string | null;
  preprocessedImagePath: string | null;
  ocrText: string;
  stagePaths: Record<string, string>;
}

/**
 * Run the Python OCR service on an image.
 *
 * @param imageBuffer - Image buffer to process
 * @param mimeType - MIME type of the image
 * @returns OCR service result with preprocessed image path and extracted text
 */
export async function runOcrService(
  imageBuffer: Buffer,
  mimeType: string,
): Promise<OcrServiceResult> {
  const tempDir = path.resolve(import.meta.dirname, "..", "..", "temp");
  const outputDir = path.resolve(
    import.meta.dirname,
    "..",
    "..",
    "..",
    "sanskrit-ocr",
    "outputs",
  );

  // Ensure temp directory exists
  await fs.mkdir(tempDir, { recursive: true });

  // Save image buffer to temp file
  const extension = mimeType.split("/")[1]?.replace("jpeg", "jpg") || "png";
  const tempImagePath = path.join(tempDir, `${randomUUID()}.${extension}`);

  try {
    await fs.writeFile(tempImagePath, imageBuffer);

    // Path to Python script
    const pythonScriptPath = path.resolve(
      import.meta.dirname,
      "..",
      "..",
      "..",
      "sanskrit-ocr",
      "ocr_service.py",
    );

    // Check if Python script exists
    try {
      await fs.access(pythonScriptPath);
    } catch {
      return {
        success: false,
        error: "OCR service script not found",
        preprocessedImagePath: null,
        ocrText: "",
        stagePaths: {},
      };
    }

    // Run Python script
    const result = await runPythonScript(
      pythonScriptPath,
      [tempImagePath, outputDir],
      60000, // 60 second timeout
    );

    // Clean up temp file
    try {
      await fs.unlink(tempImagePath);
    } catch {
      // Ignore cleanup errors
    }

    return result;
  } catch (error) {
    // Clean up temp file on error
    try {
      await fs.unlink(tempImagePath);
    } catch {
      // Ignore cleanup errors
    }

    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
      preprocessedImagePath: null,
      ocrText: "",
      stagePaths: {},
    };
  }
}

/**
 * Run a Python script and parse JSON output.
 */
async function runPythonScript(
  scriptPath: string,
  args: string[],
  timeout: number,
): Promise<OcrServiceResult> {
  return new Promise((resolve) => {
    const pythonExecutable =
      process.env.OCR_PYTHON_EXECUTABLE ||
      (process.platform === "win32" ? "python" : "python3");

    const proc = spawn(pythonExecutable, [scriptPath, ...args], {
      cwd: path.dirname(scriptPath),
      env: {
        ...process.env,
        PYTHONIOENCODING: "utf-8",
      },
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    const timeoutId = setTimeout(() => {
      proc.kill();
      resolve({
        success: false,
        error: "OCR service timeout",
        preprocessedImagePath: null,
        ocrText: "",
        stagePaths: {},
      });
    }, timeout);

    proc.on("close", (code) => {
      clearTimeout(timeoutId);

      try {
        const result = JSON.parse(stdout);
        resolve({
          success: result.success,
          error: result.error,
          preprocessedImagePath: result.preprocessed_image_path,
          ocrText: result.ocr_text || "",
          stagePaths: result.stage_paths || {},
        });
      } catch (error) {
        resolve({
          success: false,
          error:
            stderr ||
            `Failed to parse OCR service output: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          preprocessedImagePath: null,
          ocrText: "",
          stagePaths: {},
        });
      }
    });

    proc.on("error", (error) => {
      clearTimeout(timeoutId);
      resolve({
        success: false,
        error: `Failed to start Python process: ${error.message}`,
        preprocessedImagePath: null,
        ocrText: "",
        stagePaths: {},
      });
    });
  });
}
