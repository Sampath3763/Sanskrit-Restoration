# Sanskrit RAG Stack (FastAPI + FAISS + BM25)

This folder implements the exact stack from the provided architecture chart. It ingests every `.txt` file inside `../OCR-Images-Annotation`, filters the Sanskrit payload, chunks with `RecursiveCharacterTextSplitter`, embeds with `intfloat/multilingual-e5-base`, indexes with FAISS + BM25, and serves answers through FastAPI with optional Groq-powered LLaMA 3.1 generations.

| Layer | Technology |
| --- | --- |
| Backend API | FastAPI (served via Uvicorn) |
| Frontend | HTML/CSS page stored in `SansSandhi/static/rag.html` |
| LLM | LLaMA 3.1 via Groq API |
| Embeddings | `intfloat/multilingual-e5-base` |
| Vector store | FAISS inner-product index |
| Keyword search | BM25 (`rank-bm25`) |
| Chunking | `RecursiveCharacterTextSplitter` |
| Evaluation | Exact Match + F1 + optional LLM-as-Judge |

## 1. Environment setup (reuse the existing venv)

```powershell
cd SANS_RAG
.\venv\Scripts\activate
pip install -r requirements.txt
```

Keep everything inside this venv so the embeddings, FAISS bindings, and FastAPI stack remain consistent.

### `.env` template

```
SUPABASE_URL="postgresql://postgres:Your%23Pa55@db.example.supabase.co:5432/postgres"
GROQ_API_KEY=your_groq_key
GROQ_MODEL=llama-3.1-8b-instant  # optional override
```

> Wrap the Postgres URL in quotes if the password contains `#` so dotenv does not treat it as a comment.

## 2. Rebuild the index / push to Supabase

```powershell
.\venv\Scripts\python rag_app.py --rebuild --top-k 8 --question "काः देव्या दक्षिणा?"
```

- `--rebuild` forces fresh chunking + embeddings + FAISS/BM25 builds.
- Artifacts land in `SANS_RAG/artifacts` (`faiss.index`, `bm25.pkl`, `chunks.json`, `embeddings.npy`).
- If `SUPABASE_URL` is set the same chunks + vectors are truncated and re-uploaded to `sans_rag_chunks`.

Run without `--question` to enter the interactive CLI loop.

## 3. FastAPI server

```powershell
.\venv\Scripts\uvicorn api:app --reload --port 8000
```

Endpoints:
- `GET /health` – quick status + chunk count
- `POST /query` – JSON `{ "question": "...", "top_k": 5, "alpha": 0.65 }`
- `POST /rebuild` – trigger ingestion via the API
- `GET /contexts?limit=5` – preview stored chunks

## 4. Frontend (HTML + CSS)

A dedicated UI lives at `SansSandhi/static/rag.html`. Open it in a browser (or serve with any static server) and point it at the FastAPI base URL (defaults to `http://localhost:8000`). The page lets you enter Sanskrit questions, view Groq answers, inspect the retrieved context blocks, and download the raw JSON payload.

## 5. Evaluation workflow

Use the new helper to score predictions with Exact Match (EM), F1, and optional Groq LLM-as-judge:

```powershell
.\venv\Scripts\python evaluate.py data/sample_eval.json --use-judge
```

Each JSON entry must contain `question`, `reference`, and `prediction`. Passing `--use-judge` requires `GROQ_API_KEY` and prints the average 1-5 alignment rating.

## 6. Keyword + vector fusion

Retrieval blends FAISS cosine scores (`alpha`) with BM25 lexical relevance (`1 - alpha`). Adjust `alpha` per query (`0.0` = pure BM25, `1.0` = pure embeddings). This keeps long-form Sanskrit passages discoverable even when transliteration or sandhi variation makes either signal weak by itself.

## 7. Troubleshooting

- **Missing Groq key:** the API falls back to returning ranked passages only.
- **FAISS errors:** ensure `faiss-cpu` is installed inside the venv (handled by `requirements.txt`).
- **Supabase DNS issues:** verify the hostname inside `SUPABASE_URL` does not contain stray usernames (e.g., `username@host`).
- **Outdated embeddings:** delete `artifacts/` or call `POST /rebuild` to regenerate.
