# Sanskrit Manuscript Processing - OCR Integration Changes

## Overview

This document describes the changes made to integrate the Sanskrit OCR preprocessing pipeline into the main manuscript processing flow. The system now uses **Gemini OCR** with **image preprocessing** before sending images to the main AI vision model for analysis.

## What Changed

### 1. **New OCR Service Layer** (Python)

**File:** `sanskrit-ocr/ocr_service.py`

A standalone Python script that:
- Accepts an image path as input
- Runs the preprocessing pipeline (grayscale, denoising, contrast enhancement, binarization, morphological operations)
- Uses Google Gemini 2.5 Flash to extract raw Sanskrit text (OCR)
- Returns JSON output with:
  - Preprocessed image path
  - OCR extracted text
  - All intermediate preprocessing stage paths
  - Success/error status

**Usage:**
```bash
python ocr_service.py <input_image_path> [output_dir]
```

### 2. **Node.js Bridge** (TypeScript)

**File:** `artifacts/api-server/src/lib/ocr-service.ts`

A Node.js utility that:
- Accepts image buffer and MIME type
- Saves temporary image file
- Spawns Python subprocess to run `ocr_service.py`
- Parses JSON output from Python
- Cleans up temporary files
- Returns structured result to the API route

**Key Function:**
```typescript
runOcrService(imageBuffer: Buffer, mimeType: string): Promise<OcrServiceResult>
```

### 3. **Updated Database Schema**

**File:** `lib/db/src/schema/manuscripts.ts`

Added new field:
```typescript
ocrExtractedText: text("ocr_extracted_text").notNull().default("")
```

This stores the raw OCR text extracted by Gemini during preprocessing.

**Migration Required:** You need to apply database migrations:
```bash
pnpm --filter @workspace/db run push
```

### 4. **Updated API Response**

**File:** `lib/api-spec/openapi.yaml`

The `ManuscriptResult` schema now includes:
```yaml
ocrExtractedText:
  type: string
  description: Raw OCR-extracted Sanskrit text from Gemini (preprocessing output)
```

**Codegen Required:** Regenerate API client and Zod schemas:
```bash
pnpm --filter @workspace/api-spec run codegen
```

Note: The generated types in `lib/api-client-react/src/generated/api.schemas.ts` have been manually updated for now.

### 5. **Enhanced Manuscript Processing**

**File:** `artifacts/api-server/src/routes/manuscript/index.ts`

The `/manuscript/process` endpoint now:

1. **Runs OCR preprocessing first:**
   - Calls `runOcrService()` with uploaded image
   - Extracts raw Sanskrit text using Gemini OCR
   - Saves preprocessed (cleaned) image

2. **Uses preprocessed image for AI analysis:**
   - If preprocessing succeeds, sends cleaned image to main vision model
   - If preprocessing fails, falls back to original image (graceful degradation)

3. **Returns both OCR and AI analysis:**
   - `ocrExtractedText`: Raw OCR output from Gemini
   - `extractedText`: AI vision model's extraction (with [DAMAGED] markers)
   - `restoredText`: AI-reconstructed version
   - `translation`: English translation
   - `insights`: Historical analysis

### 6. **Updated Frontend Display**

**File:** `artifacts/sanskrit-manuscript/src/pages/result.tsx`

The result page now shows:

1. **Original Manuscript Image** (left column)
2. **Historical Insights** (left column)
3. **Gemini OCR Extraction** (right column, new!) - Shows raw OCR text with amber/yellow theme
4. **Sanskrit Reconstruction** (right column) - AI-reconstructed version with highlighted repairs
5. **English Translation** (right column) - With audio playback

The OCR extraction card only displays if `ocrExtractedText` is not empty.

## Flow Diagram

```
User uploads image
    ↓
Frontend (home.tsx) → Base64 encode
    ↓
POST /api/manuscript/process
    ↓
┌─────────────────────────────────────┐
│ Step 1: OCR Preprocessing           │
│ • Save temp file                    │
│ • Call Python ocr_service.py        │
│ • Preprocess (denoise, enhance)     │
│ • Extract text with Gemini OCR      │
│ • Return preprocessed image + text  │
└─────────────────────────────────────┘
    ↓
┌─────────────────────────────────────┐
│ Step 2: Main AI Analysis            │
│ • Use preprocessed image (or        │
│   fallback to original)             │
│ • Send to vision model with prompt  │
│ • Extract structured JSON:          │
│   - extractedText                   │
│   - restoredText                    │
│   - translation                     │
│   - insights                        │
└─────────────────────────────────────┘
    ↓
┌─────────────────────────────────────┐
│ Step 3: Persist Results             │
│ • Combine OCR + AI outputs          │
│ • Save to PostgreSQL                │
│ • Return to frontend                │
└─────────────────────────────────────┘
    ↓
Frontend (result.tsx) → Display all sections
```

## Environment Setup

### Python Dependencies

Install required Python packages:

```bash
cd sanskrit-ocr
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### Environment Variables

**Required:**
- `GEMINI_API_KEY` - Google Gemini API key for OCR extraction

Add to `sanskrit-ocr/.env`:
```
GEMINI_API_KEY=your_gemini_api_key_here
```

**Optional:**
- `MANUSCRIPT_VISION_MODEL` - Override default vision model for main analysis

## Backward Compatibility

✅ **Graceful Fallback:** If OCR preprocessing fails (Python not installed, missing dependencies, etc.), the system automatically falls back to the original image processing flow.

✅ **Existing Data:** Old manuscripts in the database without `ocrExtractedText` will have an empty string, which is handled gracefully in the UI.

## Testing Checklist

- [ ] Upload a Sanskrit manuscript image
- [ ] Verify OCR preprocessing runs successfully
- [ ] Check that preprocessed image is used for AI analysis
- [ ] Confirm OCR extraction text appears in result page
- [ ] Verify Sanskrit reconstruction still works
- [ ] Test English translation and audio playback
- [ ] Test graceful fallback when Python OCR fails
- [ ] Verify database stores all fields correctly

## Troubleshooting

### "OCR service script not found"
- Ensure `sanskrit-ocr/ocr_service.py` exists
- Check file permissions

### "Failed to start Python process"
- Verify Python is installed and in PATH
- Check if virtual environment is activated
- Ensure all dependencies are installed (`pip install -r requirements.txt`)

### "GEMINI_API_KEY not configured"
- Add `GEMINI_API_KEY` to `.env` file in `sanskrit-ocr/` directory
- Obtain API key from Google AI Studio

### Preprocessing timeout
- Default timeout is 60 seconds
- For large images, OCR may take longer
- The system will fall back to original image if timeout occurs

## Future Enhancements

1. **Comparison View:** Side-by-side comparison of OCR vs AI reconstruction
2. **Edit Mode:** Allow users to correct OCR/reconstruction errors
3. **Confidence Scores:** Show confidence levels for OCR extraction
4. **Multiple OCR Engines:** Support for Tesseract, AWS Textract, etc.
5. **Preprocessing Visualization:** Show all preprocessing stages in UI

## Files Modified Summary

### New Files
- ✨ `sanskrit-ocr/ocr_service.py` - Python OCR service
- ✨ `sanskrit-ocr/requirements.txt` - Python dependencies
- ✨ `artifacts/api-server/src/lib/ocr-service.ts` - Node.js bridge

### Modified Files
- 📝 `lib/db/src/schema/manuscripts.ts` - Added `ocrExtractedText` field
- 📝 `lib/api-spec/openapi.yaml` - Added OCR field to API spec
- 📝 `lib/api-client-react/src/generated/api.schemas.ts` - Updated types
- 📝 `artifacts/api-server/src/routes/manuscript/index.ts` - Integrated OCR
- 📝 `artifacts/api-server/src/lib/manuscript-store.ts` - Added OCR field
- 📝 `artifacts/sanskrit-manuscript/src/pages/result.tsx` - Display OCR extraction

## Quick Start

1. **Install Python dependencies:**
   ```bash
   cd sanskrit-ocr
   pip install -r requirements.txt
   ```

2. **Set up environment variables:**
   ```bash
   echo "GEMINI_API_KEY=your_key_here" > sanskrit-ocr/.env
   ```

3. **Run database migration:**
   ```bash
   pnpm --filter @workspace/db run push
   ```

4. **Regenerate API client (optional but recommended):**
   ```bash
   pnpm --filter @workspace/api-spec run codegen
   ```

5. **Start the servers:**
   ```bash
   # Terminal 1: API server
   pnpm --filter @workspace/api-server run dev

   # Terminal 2: Frontend
   pnpm --filter @workspace/sanskrit-manuscript run dev
   ```

6. **Upload a manuscript image** and see the OCR extraction!

---

**Questions?** Check the main README or create an issue on GitHub.
