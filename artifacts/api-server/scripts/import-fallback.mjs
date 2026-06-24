import fs from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

const { Pool } = pg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(
  __dirname,
  "..",
  "..",
  "..",
  ".env",
);
dotenv.config({ path: rootEnvPath });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required to import manuscripts.");
  process.exit(1);
}

const storePath = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  "..",
  "data",
  "manuscripts.json",
);

async function readFallbackStore() {
  const raw = await fs.readFile(storePath, "utf8");
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

async function main() {
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();

  try {
    const records = await readFallbackStore();
    if (records.length === 0) {
      console.log("No records found in fallback store.");
      return;
    }

    let inserted = 0;
    for (const record of records) {
      await client.query(
        `INSERT INTO manuscripts (
          ocr_extracted_text,
          extracted_text,
          restored_text,
          damaged_regions,
          translation,
          script_type,
          estimated_period,
          period_reasoning,
          content_summary,
          cultural_significance,
          processed_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          record.ocrExtractedText ?? "",
          record.extractedText ?? "",
          record.restoredText ?? "",
          JSON.stringify(record.damagedRegions ?? []),
          record.translation ?? "",
          record.scriptType ?? "Unknown",
          record.estimatedPeriod ?? "Unknown",
          record.periodReasoning ?? "",
          record.contentSummary ?? "",
          record.culturalSignificance ?? "",
          record.processedAt ? new Date(record.processedAt) : new Date(),
        ],
      );
      inserted += 1;
    }

    console.log(`Imported ${inserted} records into Supabase.`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
