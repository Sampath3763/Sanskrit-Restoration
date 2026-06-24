import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface GttsConfig {
  languageCode: string;
  pythonExecutable?: string;
}

function normalizeLanguage(languageCode: string): string {
  return languageCode.trim().toLowerCase().replace(/_/g, "-");
}

async function runPython(
  pythonExecutable: string,
  args: string[],
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(pythonExecutable, args, {
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(stderr || `gTTS failed with exit code ${code}`));
    });
  });
}

export async function synthesizeWithGtts(
  text: string,
  config: GttsConfig,
): Promise<Buffer> {
  const inputPath = join(tmpdir(), `gtts-input-${randomUUID()}.txt`);
  const outputPath = join(tmpdir(), `gtts-output-${randomUUID()}.mp3`);
  const pythonExecutable =
    config.pythonExecutable ?? process.env.AUDIO_PYTHON_EXECUTABLE ?? "python";
  const language = normalizeLanguage(config.languageCode);

  // For non-English languages, translate the text first using deep-translator,
  // then synthesize the translated text with gTTS in the target language.
  const script = [
    "import sys",
    "input_path = sys.argv[1]",
    "output_path = sys.argv[2]",
    "lang = sys.argv[3]",
    "with open(input_path, 'r', encoding='utf-8') as handle:",
    "    text = handle.read()",
    "if not text.strip():",
    "    raise SystemExit('Empty text for gTTS')",
    "# Translate if the target language is not English",
    "if lang != 'en':",
    "    try:",
    "        from deep_translator import GoogleTranslator",
    "        chunks = [text[i:i+4500] for i in range(0, len(text), 4500)]",
    "        translated_chunks = [GoogleTranslator(source='en', target=lang).translate(chunk) for chunk in chunks]",
    "        text = ' '.join(translated_chunks)",
    "    except Exception as e:",
    "        print(f'Translation failed, using original text: {e}', file=sys.stderr)",
    "from gtts import gTTS",
    "gTTS(text=text, lang=lang).save(output_path)",
  ].join("\n");

  try {
    await writeFile(inputPath, text, "utf8");
    await runPython(pythonExecutable, ["-c", script, inputPath, outputPath, language]);
    return await readFile(outputPath);
  } finally {
    await unlink(inputPath).catch(() => {});
    await unlink(outputPath).catch(() => {});
  }
}
