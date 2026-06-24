-- Migration: Add OCR extracted text field to manuscripts table
-- Created: 2026-03-31
-- Description: Adds ocrExtractedText column to store raw OCR output from Gemini preprocessing

-- Add the new column with a default empty string
ALTER TABLE manuscripts
ADD COLUMN IF NOT EXISTS ocr_extracted_text TEXT NOT NULL DEFAULT '';

-- Add a comment to the column for documentation
COMMENT ON COLUMN manuscripts.ocr_extracted_text IS 'Raw OCR-extracted Sanskrit text from Gemini preprocessing pipeline';

-- Create an index for faster searching through OCR text (optional, can be added later if needed)
-- CREATE INDEX IF NOT EXISTS idx_manuscripts_ocr_text ON manuscripts USING gin(to_tsvector('english', ocr_extracted_text));

COMMENT ON TABLE manuscripts IS 'Stores processed Sanskrit manuscript data including OCR extraction, AI reconstruction, translation, and historical insights';
