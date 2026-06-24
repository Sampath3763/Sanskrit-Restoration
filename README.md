# Sanskrit Restore

Sanskrit Restore is a monorepo for restoring and understanding Sanskrit manuscript images. It combines OCR preprocessing, AI-assisted text restoration, translation, TTS audio generation, and optional short-form video generation.

## What this project includes

- Manuscript image processing and OCR extraction
- Sanskrit text restoration and reconstruction hints
- English translation and structured insights
- Text-to-speech generation
- Optional manuscript-to-video pipeline
- Full-stack workspace with API, frontend, shared types, and DB package

## Monorepo structure

```text
artifacts/
  api-server/                Express API server
  sanskrit-manuscript/       Vite + React frontend
  mockup-sandbox/            UI sandbox app
lib/
  api-spec/                  OpenAPI source
  api-zod/                   Generated zod validators/types
  api-client-react/          Generated React API client
  db/                        Drizzle schema and migration scripts
sanskrit-ocr/                Python OCR preprocessing service/tools
videogenerator/              Python video generation pipeline
scripts/                     Workspace helper scripts
```

## Tech stack

- Node.js + TypeScript + pnpm workspaces
- Express (API server)
- React + Vite (frontend)
- Drizzle ORM + PostgreSQL (optional)
- Python OCR and media tooling
- OpenAPI + Orval code generation

## Prerequisites

- Node.js 20+
- pnpm 10+
- Python 3.10+
- PostgreSQL (optional, JSON fallback exists for manuscript history)
- Optional for video pipeline:
  - ffmpeg available in PATH
  - ImageMagick (used when MoviePy text rendering path is selected)

## Environment setup

1. Copy the template:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

2. Fill required keys in `.env`.

Important note for fresh clones:

- `attached_assets/secrets/` is intentionally gitignored. Your own credentials file is not in the repository.
- If you want Google Cloud TTS, create `attached_assets/secrets/` (if missing) and place your own service-account JSON there.
- Set `GOOGLE_APPLICATION_CREDENTIALS` in `.env` to that local JSON file path.
- If you do not have Google credentials, leave `GOOGLE_APPLICATION_CREDENTIALS` unset. The API will return a clear `503 TTS_UNAVAILABLE` unless another audio provider is configured.

Minimum recommended keys for end-to-end flow:

- `PORT` (default `8082`)
- `GEMINI_API_KEY`
- `GROQ_API_KEY`
- `DATABASE_URL` (optional but recommended)
- `VITE_API_BASE_URL` (frontend; usually `http://localhost:8082`)

Extra keys for audio/video features:

- `GOOGLE_APPLICATION_CREDENTIALS` (if using Google Cloud TTS client)
- `ELEVENLABS_API_KEY` (optional)
- `OPENAI_API_KEY` (optional)
- `HF_TOKEN` (for Hugging Face image generation in video pipeline)

## Install dependencies

Install JavaScript workspace dependencies:

```bash
pnpm install
```

Set up OCR Python environment:

Linux/macOS:

```bash
bash scripts/setup-ocr.sh
```

Windows:

```bat
scripts\setup-ocr.bat
```

## Run the apps

> **Note:** When testing or running the application, you can use the files located in the `OCR-Images-Annotation` directory as your sample input data.

### 0) Start SANS_RAG first (required for Knowledge Graphs in main UI)

The main Sanskrit Restore UI now includes an in-app Knowledge Graphs page at `/knowledge-graphs`.
To get live query/rebuild responses there, start the SANS_RAG FastAPI backend first:

```powershell
cd SANS_RAG
.\venv\Scripts\activate
.\venv\Scripts\uvicorn api:app --reload --port 8000
```

If this server is not running, the Knowledge Graphs UI still opens, but live API calls (query/rebuild) will fail.

### 1) API server

The API server reads root `.env` and serves under `/api`.

Cross-platform commands:

```bash
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/api-server run start
```

Development command available (POSIX-style env export):

```bash
pnpm --filter @workspace/api-server run dev
```

### 2) Frontend app

```bash
pnpm --filter @workspace/sanskrit-manuscript run dev
```

Default URL is typically `http://localhost:5174`.

### 3) Optional DB push

```bash
pnpm --filter @workspace/db run push
```

### 4) Optional API type regeneration

```bash
pnpm --filter @workspace/api-spec run codegen
```

## API overview

Base path: `/api`

Main routes:

- `GET /healthz`
- `POST /manuscript/process`
- `POST /manuscript/tts`
- `POST /manuscript/video`
- `GET /manuscript/history`

OpenAPI spec location:

- `lib/api-spec/openapi.yaml`

## Video pipeline usage (optional)

The Python video pipeline lives in `videogenerator/`.

Typical run flow:

1. Ensure required Python packages are installed in your active environment.
2. Provide needed environment keys in `videogenerator/.env` or root process environment.
3. Run the main entrypoint from the folder.

```bash
cd videogenerator
python main.py
```

## Security notes

- `.env` files are gitignored and should never be committed.
- Rotate API keys immediately if they are ever exposed.
- Keep service-account files outside version control.

## Useful root scripts

- `pnpm run build` - full typecheck + package builds
- `pnpm run typecheck` - workspace type checks

## Troubleshooting

- If install fails, verify you are using pnpm (not npm/yarn).
- If API fails to start, confirm `PORT` is set in root `.env`.
- If OCR fails, verify `GEMINI_API_KEY` and Python environment setup.
- If frontend cannot reach API, check `VITE_API_BASE_URL`.
- If video assembly fails, verify ffmpeg/ImageMagick availability and Python media libs.

## License

MIT
