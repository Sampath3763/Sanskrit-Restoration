import { pgTable, text, serial, timestamp, json } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const manuscriptsTable = pgTable("manuscripts", {
  id: serial("id").primaryKey(),
  ocrExtractedText: text("ocr_extracted_text").notNull().default(""),
  extractedText: text("extracted_text").notNull(),
  restoredText: text("restored_text").notNull(),
  damagedRegions: json("damaged_regions").$type<string[]>().notNull().default([]),
  translation: text("translation").notNull(),
  scriptType: text("script_type").notNull(),
  estimatedPeriod: text("estimated_period").notNull(),
  periodReasoning: text("period_reasoning").notNull(),
  contentSummary: text("content_summary").notNull(),
  culturalSignificance: text("cultural_significance").notNull(),
  processedAt: timestamp("processed_at").notNull().defaultNow(),
});

export const insertManuscriptSchema = createInsertSchema(manuscriptsTable).omit({ id: true, processedAt: true });
export type InsertManuscript = z.infer<typeof insertManuscriptSchema>;
export type Manuscript = typeof manuscriptsTable.$inferSelect;
