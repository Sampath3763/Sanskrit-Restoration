import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export type StoredManuscript = {
  id: string;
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
  processedAt: string;
};

const STORE_PATH = path.resolve(
  import.meta.dirname,
  "..",
  "data",
  "manuscripts.json",
);

async function ensureStoreDir(): Promise<void> {
  await fs.mkdir(path.dirname(STORE_PATH), { recursive: true });
}

async function readStore(): Promise<StoredManuscript[]> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf8");
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

async function writeStore(records: StoredManuscript[]): Promise<void> {
  await ensureStoreDir();
  await fs.writeFile(STORE_PATH, JSON.stringify(records, null, 2), "utf8");
}

export async function persistManuscriptFallback(
  manuscript: Omit<StoredManuscript, "id" | "processedAt"> &
    Partial<Pick<StoredManuscript, "id" | "processedAt">>,
): Promise<StoredManuscript> {
  const entry: StoredManuscript = {
    ...manuscript,
    id: manuscript.id ?? randomUUID(),
    processedAt: manuscript.processedAt ?? new Date().toISOString(),
  };

  const existing = await readStore();
  const next = [entry, ...existing].slice(0, 100);
  await writeStore(next);

  return entry;
}

export async function listManuscriptsFallback(limit = 20): Promise<StoredManuscript[]> {
  const records = await readStore();
  return records.slice(0, limit);
}

export async function getManuscriptFallback(id: string): Promise<StoredManuscript | null> {
  const records = await readStore();
  return records.find((record) => record.id === id) ?? null;
}
