"""Sanskrit RAG pipeline built on FAISS + BM25 + Groq LLM."""
from __future__ import annotations

import hashlib
import json
import logging
import os
import pickle
import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Dict, Iterable, List, Sequence

import faiss
import numpy as np
from dotenv import load_dotenv
from langchain_text_splitters import RecursiveCharacterTextSplitter
from rank_bm25 import BM25Okapi
from sentence_transformers import SentenceTransformer

LOGGER = logging.getLogger("sans_rag.pipeline")
LOGGER.setLevel(logging.INFO)

load_dotenv(override=False)

SANSKRIT_PATTERN = re.compile(r"[\u0900-\u097F0-9\s\-_|.,;:!?()]+")
DEFAULT_MODEL = "intfloat/multilingual-e5-base"
DEFAULT_GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant")


@dataclass
class ChunkRecord:
    source: str
    chunk_id: int
    text: str
    local_chunk_id: int | None = None
    char_count: int | None = None
    token_count: int | None = None
    source_folder: str | None = None
    file_name: str | None = None
    sentence_count: int | None = None
    avg_tokens_per_sentence: float | None = None
    chunk_hash: str | None = None


class SupabaseStore:
    """Optional Postgres persistence for the chunk catalog."""

    def __init__(self, dsn: str, table_name: str = "sans_rag_chunks") -> None:  # pragma: no cover - runtime only
        try:
            import psycopg
            from psycopg import sql
            from psycopg.types.json import Jsonb
        except ImportError as exc:  # pragma: no cover
            raise RuntimeError("psycopg[binary] is required for Supabase sync") from exc
        self.psycopg = psycopg
        self.sql = sql
        self.Jsonb = Jsonb
        self.dsn = dsn
        self.table_name = table_name
        self._table_identifier = sql.Identifier(table_name)
        self._index_identifier = sql.Identifier(f"{table_name}_model_idx")
        self._hash_index_identifier = sql.Identifier(f"{table_name}_hash_idx")
        self.ensure_schema()

    @classmethod
    def from_env(cls) -> "SupabaseStore | None":
        dsn = os.getenv("SUPABASE_URL")
        if not dsn:
            return None
        try:
            return cls(dsn)
        except Exception as err:  # pragma: no cover - runtime safety
            LOGGER.error("Failed to initialize Supabase store: %s", err)
            return None

    def ensure_schema(self) -> None:
        psycopg = self.psycopg
        sql = self.sql
        create_table = sql.SQL(
            """
            CREATE TABLE IF NOT EXISTS {table} (
                id BIGSERIAL PRIMARY KEY,
                model_name TEXT NOT NULL,
                source TEXT NOT NULL,
                chunk_id INTEGER NOT NULL,
                local_chunk_id INTEGER,
                char_count INTEGER NOT NULL DEFAULT 0,
                token_count INTEGER NOT NULL DEFAULT 0,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                source_folder TEXT NOT NULL DEFAULT '',
                file_name TEXT NOT NULL DEFAULT '',
                sentence_count INTEGER NOT NULL DEFAULT 0,
                avg_tokens_per_sentence DOUBLE PRECISION NOT NULL DEFAULT 0,
                chunk_hash TEXT NOT NULL DEFAULT '',
                content TEXT NOT NULL,
                embedding JSONB NOT NULL
            );
            """
        ).format(table=self._table_identifier)
        create_index = sql.SQL(
            "CREATE INDEX IF NOT EXISTS {index} ON {table}(model_name)"
        ).format(index=self._index_identifier, table=self._table_identifier)
        create_hash_index = sql.SQL(
            "CREATE INDEX IF NOT EXISTS {index} ON {table}(chunk_hash)"
        ).format(index=self._hash_index_identifier, table=self._table_identifier)
        alter_columns = [
            sql.SQL("ALTER TABLE {table} ADD COLUMN IF NOT EXISTS local_chunk_id INTEGER").format(
                table=self._table_identifier
            ),
            sql.SQL(
                "ALTER TABLE {table} ADD COLUMN IF NOT EXISTS char_count INTEGER NOT NULL DEFAULT 0"
            ).format(table=self._table_identifier),
            sql.SQL(
                "ALTER TABLE {table} ADD COLUMN IF NOT EXISTS token_count INTEGER NOT NULL DEFAULT 0"
            ).format(table=self._table_identifier),
            sql.SQL(
                "ALTER TABLE {table} ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()"
            ).format(table=self._table_identifier),
            sql.SQL(
                "ALTER TABLE {table} ADD COLUMN IF NOT EXISTS source_folder TEXT NOT NULL DEFAULT ''"
            ).format(table=self._table_identifier),
            sql.SQL("ALTER TABLE {table} ADD COLUMN IF NOT EXISTS file_name TEXT NOT NULL DEFAULT ''").format(
                table=self._table_identifier
            ),
            sql.SQL(
                "ALTER TABLE {table} ADD COLUMN IF NOT EXISTS sentence_count INTEGER NOT NULL DEFAULT 0"
            ).format(table=self._table_identifier),
            sql.SQL(
                "ALTER TABLE {table} ADD COLUMN IF NOT EXISTS avg_tokens_per_sentence DOUBLE PRECISION NOT NULL DEFAULT 0"
            ).format(table=self._table_identifier),
            sql.SQL(
                "ALTER TABLE {table} ADD COLUMN IF NOT EXISTS chunk_hash TEXT NOT NULL DEFAULT ''"
            ).format(table=self._table_identifier),
        ]
        with psycopg.connect(self.dsn, autocommit=True) as conn:
            with conn.cursor() as cur:
                cur.execute(create_table)
                cur.execute(create_index)
                cur.execute(create_hash_index)
                for statement in alter_columns:
                    cur.execute(statement)

    def replace_all(self, model_name: str, chunks: Sequence[ChunkRecord], embeddings: np.ndarray) -> None:
        psycopg = self.psycopg
        sql = self.sql
        Jsonb = self.Jsonb
        truncate_sql = sql.SQL("TRUNCATE {table}").format(table=self._table_identifier)
        insert_sql = sql.SQL(
            """
            INSERT INTO {table} (
                model_name,
                source,
                chunk_id,
                local_chunk_id,
                char_count,
                token_count,
                source_folder,
                file_name,
                sentence_count,
                avg_tokens_per_sentence,
                chunk_hash,
                content,
                embedding
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """
        ).format(table=self._table_identifier)
        payload = []
        for chunk, embedding in zip(chunks, embeddings, strict=True):
            vector = embedding.astype(float).tolist()
            char_count = chunk.char_count if chunk.char_count is not None else len(chunk.text)
            token_count = chunk.token_count if chunk.token_count is not None else len(chunk.text.split())
            source_folder = chunk.source_folder or ""
            file_name = chunk.file_name or ""
            sentence_count = chunk.sentence_count if chunk.sentence_count is not None else 1
            avg_tokens = chunk.avg_tokens_per_sentence if chunk.avg_tokens_per_sentence is not None else float(token_count)
            chunk_hash = chunk.chunk_hash or hashlib.sha256(chunk.text.encode("utf-8")).hexdigest()[:24]
            payload.append(
                (
                    model_name,
                    chunk.source,
                    chunk.chunk_id,
                    chunk.local_chunk_id,
                    char_count,
                    token_count,
                    source_folder,
                    file_name,
                    sentence_count,
                    avg_tokens,
                    chunk_hash,
                    chunk.text,
                    Jsonb(vector),
                )
            )
        with psycopg.connect(self.dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(truncate_sql)
                cur.executemany(insert_sql, payload)
                conn.commit()
        LOGGER.info("Synced %d chunks to Supabase table '%s'", len(payload), self.table_name)

    def load_all(self, model_name: str) -> tuple[list[ChunkRecord], np.ndarray] | None:
        """Load all chunks and embeddings from Supabase."""
        psycopg = self.psycopg
        sql_mod = self.sql
        query = sql_mod.SQL(
            "SELECT source, chunk_id, content, embedding, "
            "local_chunk_id, char_count, token_count, source_folder, "
            "file_name, sentence_count, avg_tokens_per_sentence, chunk_hash "
            "FROM {table} WHERE model_name = %s ORDER BY chunk_id"
        ).format(table=self._table_identifier)
        try:
            with psycopg.connect(self.dsn) as conn:
                with conn.cursor() as cur:
                    cur.execute(query, (model_name,))
                    rows = cur.fetchall()
        except Exception as err:
            LOGGER.error("Failed to load from Supabase: %s", err)
            return None
        if not rows:
            LOGGER.warning("[RAG] Supabase table '%s' returned 0 rows for model '%s'", self.table_name, model_name)
            return None
        chunks: list[ChunkRecord] = []
        embeddings_list: list[list[float]] = []
        for row in rows:
            (source, chunk_id, content, embedding_json,
             local_chunk_id, char_count, token_count, source_folder,
             file_name, sentence_count, avg_tokens, chunk_hash) = row
            chunks.append(ChunkRecord(
                source=source,
                chunk_id=chunk_id,
                text=content,
                local_chunk_id=local_chunk_id,
                char_count=char_count,
                token_count=token_count,
                source_folder=source_folder or "",
                file_name=file_name or "",
                sentence_count=sentence_count,
                avg_tokens_per_sentence=avg_tokens,
                chunk_hash=chunk_hash or "",
            ))
            if isinstance(embedding_json, list) and len(embedding_json) > 0:
                embeddings_list.append(embedding_json)
            else:
                embeddings_list.append([])  # placeholder
        if not embeddings_list:
            return None
        # Build numpy array — handle ragged rows gracefully
        valid_dims = [len(e) for e in embeddings_list if len(e) > 0]
        if not valid_dims:
            LOGGER.error("[RAG] All embeddings from Supabase are empty.")
            return None
        dim = valid_dims[0]
        fixed = [e if len(e) == dim else [0.0] * dim for e in embeddings_list]
        emb_array = np.array(fixed, dtype=np.float32)
        LOGGER.info("[RAG] Loaded %d chunks (dim=%d) from Supabase table '%s'", len(chunks), dim, self.table_name)
        return chunks, emb_array


class GroqResponder:
    def __init__(self) -> None:
        self.enabled = False
        self.client = None
        api_key = os.getenv("GROQ_API_KEY")
        if not api_key:
            LOGGER.info("GROQ_API_KEY not set. Falling back to retrieval-only responses.")
            return
        try:
            from groq import Groq
        except ImportError:  # pragma: no cover - optional dependency
            LOGGER.warning("groq package is not installed. Run 'pip install groq'.")
            return
        self.client = Groq(api_key=api_key)
        self.enabled = True

    def generate(self, question: str, contexts: Sequence[dict], model: str = DEFAULT_GROQ_MODEL) -> str | None:
        if not self.enabled or not self.client:
            return None
        if not contexts:
            return None
        context_lines = []
        for ctx in contexts:
            payload = {
                "rank": ctx["rank"],
                "score": round(ctx["score"], 3),
                "source": ctx["source"],
                "excerpt": ctx["text"],
            }
            context_lines.append(json.dumps(payload, ensure_ascii=False))
        prompt = (
            "You are a Sanskrit research assistant. Answer the question using ONLY the provided context. "
            "Cite the source and chunk id when relevant."
            f"\n\nContext:\n{os.linesep.join(context_lines)}\n\nQuestion: {question}\n"
        )
        try:
            response = self.client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "Answer queries about Sanskrit texts using supplied excerpts only."},
                    {"role": "user", "content": prompt},
                ],
                temperature=0.2,
            )
        except Exception as err:  # pragma: no cover - runtime safety
            LOGGER.error("Groq inference failed: %s", err)
            return None
        if not response or not response.choices:
            return None
        return response.choices[0].message.content


class SanskritRAGPipeline:
    def __init__(
        self,
        data_dir: Path,
        artifacts_dir: Path,
        chunk_size: int = 800,
        chunk_overlap: int = 200,
        model_name: str = DEFAULT_MODEL,
    ) -> None:
        self.data_dir = data_dir
        self.artifacts_dir = artifacts_dir
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap
        self.model_name = model_name
        self.model: SentenceTransformer | None = None
        self.chunker = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            separators=["\n\n", "\n", "।", "|", " "],
        )
        self.chunks: List[ChunkRecord] = []
        self.embeddings: np.ndarray | None = None
        self.faiss_index: faiss.Index | None = None
        self.bm25: BM25Okapi | None = None
        self.bm25_corpus: List[List[str]] = []
        self.responder = GroqResponder()
        self.supabase_store = SupabaseStore.from_env()
        if self.supabase_store:
            LOGGER.info("Supabase synchronization enabled for table '%s'", self.supabase_store.table_name)
        self.faiss_path = self.artifacts_dir / "faiss.index"
        self.metadata_path = self.artifacts_dir / "chunks.json"
        self.embeddings_path = self.artifacts_dir / "embeddings.npy"
        self.bm25_path = self.artifacts_dir / "bm25.pkl"
        self.artifacts_dir.mkdir(parents=True, exist_ok=True)
        self._next_chunk_id = 0

    def prepare(self, force_rebuild: bool = False) -> None:
        # ── ALWAYS try Supabase first (never rely on local cache) ─────────
        if not force_rebuild and self.supabase_store:
            LOGGER.info("[RAG] Fetching chunks from Supabase table '%s'...", self.supabase_store.table_name)
            try:
                result = self.supabase_store.load_all(self.model_name)
            except Exception as err:
                LOGGER.error("[RAG] Supabase load_all failed: %s", err)
                result = None

            if result and len(result[0]) > 0:
                self.chunks, raw_embeddings = result
                LOGGER.info("[RAG] Supabase returned %d chunks. Building FAISS+BM25 index...", len(self.chunks))
                # Re-encode if embeddings from Supabase are bad
                if raw_embeddings.ndim < 2 or raw_embeddings.shape[1] == 0:
                    LOGGER.warning("[RAG] Embeddings from Supabase have bad shape; re-encoding.")
                    model = self._ensure_model()
                    texts = [c.text for c in self.chunks]
                    raw_embeddings = model.encode(
                        texts, batch_size=32, convert_to_numpy=True,
                        show_progress_bar=True, normalize_embeddings=True,
                    ).astype(np.float32)
                self.embeddings = raw_embeddings
                self.faiss_index = self._build_faiss(self.embeddings)
                texts = [c.text for c in self.chunks]
                self.bm25_corpus = [self._tokenize(t) for t in texts]
                self.bm25 = BM25Okapi(self.bm25_corpus)
                self._persist_artifacts()  # cache locally as side-effect
                LOGGER.info("[RAG] ✓ Ready with %d Supabase chunks.", len(self.chunks))
                return
            else:
                LOGGER.warning("[RAG] Supabase returned no/empty chunks for model '%s'.", self.model_name)

        # ── Fallback: rebuild from local .txt files (only if no Supabase data) ──
        LOGGER.info("[RAG] Building index from local files at %s", self.data_dir)
        self._build_artifacts()

    def retrieve(self, query: str, top_k: int = 5, alpha: float = 0.65) -> List[dict]:
        if not query.strip():
            raise ValueError("Query must not be empty")
        if self.faiss_index is None or self.bm25 is None:
            self.prepare()
        assert self.faiss_index is not None
        assert self.embeddings is not None
        assert self.bm25 is not None
        assert self.chunks
        model = self._ensure_model()
        query_vec = model.encode([query], normalize_embeddings=True)
        similarity_scores, indices = self.faiss_index.search(query_vec, top_k)
        vector_scores: Dict[int, float] = {}
        for score, idx in zip(similarity_scores[0], indices[0]):
            if idx == -1:
                continue
            vector_scores[int(idx)] = float(score)
        keyword_scores: Dict[int, float] = {}
        tokens = self._tokenize(query)
        bm_scores = self.bm25.get_scores(tokens)
        top_keyword_indices = np.argsort(bm_scores)[::-1][:top_k]
        for idx in top_keyword_indices:
            score = float(bm_scores[idx])
            if score <= 0:
                continue
            keyword_scores[int(idx)] = score
        combined = self._blend_scores(vector_scores, keyword_scores, alpha)
        ranked = sorted(combined.items(), key=lambda item: item[1], reverse=True)[:top_k]
        contexts: List[dict] = []
        for rank, (idx, score) in enumerate(ranked, start=1):
            chunk = self.chunks[idx]
            contexts.append(
                {
                    "rank": rank,
                    "score": round(score, 4),
                    "source": chunk.source,
                    "chunk_id": chunk.chunk_id,
                    "local_chunk_id": chunk.local_chunk_id,
                    "char_count": chunk.char_count,
                    "token_count": chunk.token_count,
                    "source_folder": chunk.source_folder,
                    "file_name": chunk.file_name,
                    "sentence_count": chunk.sentence_count,
                    "avg_tokens_per_sentence": chunk.avg_tokens_per_sentence,
                    "chunk_hash": chunk.chunk_hash,
                    "text": chunk.text,
                }
            )
        return contexts

    def answer(self, question: str, top_k: int = 5, alpha: float = 0.65) -> dict:
        contexts = self.retrieve(question, top_k=top_k, alpha=alpha)
        generated = self.responder.generate(question, contexts)
        if not generated:
            generated = self._fallback_response(question, contexts)
        return {"answer": generated, "contexts": contexts}

    def _fallback_response(self, question: str, contexts: Sequence[dict]) -> str:
        if not contexts:
            return "No matching Sanskrit passages were found."
        lines = [
            "No Groq API key configured. Returning retrieved passages instead.",
            f"Question: {question}",
        ]
        for ctx in contexts:
            lines.append(
                f"[{ctx['rank']}] score={ctx['score']} source={ctx['source']} chunk={ctx['chunk_id']}\n{ctx['text']}"
            )
        return "\n\n".join(lines)

    def _build_artifacts(self) -> None:
        self._next_chunk_id = 0
        documents = list(self._iter_documents())
        if not documents:
            raise RuntimeError("No .txt files with Sanskrit content were found.")
        self.chunks = documents
        texts = [doc.text for doc in documents]
        model = self._ensure_model()
        embeddings = model.encode(
            texts,
            batch_size=32,
            convert_to_numpy=True,
            show_progress_bar=True,
            normalize_embeddings=True,
        ).astype(np.float32)
        self.embeddings = embeddings
        self.faiss_index = self._build_faiss(embeddings)
        self.bm25_corpus = [self._tokenize(text) for text in texts]
        self.bm25 = BM25Okapi(self.bm25_corpus)
        self._persist_artifacts()
        self._sync_supabase()

    def _build_faiss(self, embeddings: np.ndarray) -> faiss.Index:
        dim = embeddings.shape[1]
        index = faiss.IndexFlatIP(dim)
        index.add(embeddings)
        return index

    def _iter_documents(self) -> Iterable[ChunkRecord]:
        chunked_files = 0
        for txt_path in sorted(self.data_dir.rglob("*.txt")):
            raw = txt_path.read_text(encoding="utf-8", errors="ignore")
            filtered = self._filter_sanskrit(raw)
            if not filtered:
                continue
            chunks = self.chunker.split_text(filtered)
            if not chunks:
                continue
            chunked_files += 1
            relative = txt_path.relative_to(self.data_dir)
            for idx, chunk in enumerate(chunks):
                cleaned = chunk.strip()
                if len(cleaned) < 40:
                    continue
                token_count = len(self._tokenize(cleaned))
                sentence_count = self._estimate_sentence_count(cleaned)
                avg_tokens = token_count / sentence_count if sentence_count else float(token_count)
                parts = relative.parts
                source_folder = parts[0] if len(parts) > 1 else ""
                file_name = relative.name
                chunk_hash = hashlib.sha256(cleaned.encode("utf-8")).hexdigest()[:32]
                yield ChunkRecord(
                    source=str(relative).replace("\\", "/"),
                    chunk_id=self._allocate_chunk_id(),
                    text=cleaned,
                    local_chunk_id=idx,
                    char_count=len(cleaned),
                    token_count=token_count,
                    source_folder=source_folder,
                    file_name=file_name,
                    sentence_count=sentence_count,
                    avg_tokens_per_sentence=avg_tokens,
                    chunk_hash=chunk_hash,
                )
        LOGGER.info("Chunked %d files", chunked_files)

    def _allocate_chunk_id(self) -> int:
        chunk_id = self._next_chunk_id
        self._next_chunk_id += 1
        return chunk_id

    def _filter_sanskrit(self, text: str) -> str:
        matches = SANSKRIT_PATTERN.findall(text)
        if not matches:
            return ""
        collapsed = " ".join(matches)
        return re.sub(r"\s+", " ", collapsed).strip()

    def _tokenize(self, text: str) -> List[str]:
        return [token for token in re.split(r"\s+", text) if token]

    def _estimate_sentence_count(self, text: str) -> int:
        sentences = [segment.strip() for segment in re.split(r"[।\.|!?]+", text) if segment.strip()]
        return max(1, len(sentences))

    def _blend_scores(
        self,
        vector_scores: Dict[int, float],
        keyword_scores: Dict[int, float],
        alpha: float,
    ) -> Dict[int, float]:
        def scale(scores: Dict[int, float]) -> Dict[int, float]:
            if not scores:
                return {}
            values = list(scores.values())
            max_v, min_v = max(values), min(values)
            if max_v == min_v:
                return {idx: 1.0 for idx in scores}
            return {idx: (val - min_v) / (max_v - min_v) for idx, val in scores.items()}

        vector_scaled = scale(vector_scores)
        keyword_scaled = scale(keyword_scores)
        indices = set(vector_scaled) | set(keyword_scaled)
        combined: Dict[int, float] = {}
        for idx in indices:
            combined[idx] = alpha * vector_scaled.get(idx, 0.0) + (1 - alpha) * keyword_scaled.get(idx, 0.0)
        if not combined:
            combined = vector_scaled or keyword_scaled
        return combined

    def _persist_artifacts(self) -> None:
        self.artifacts_dir.mkdir(parents=True, exist_ok=True)
        assert self.faiss_index is not None
        faiss.write_index(self.faiss_index, str(self.faiss_path))
        if self.embeddings is not None:
            np.save(self.embeddings_path, self.embeddings)
        with self.metadata_path.open("w", encoding="utf-8") as fh:
            json.dump([asdict(chunk) for chunk in self.chunks], fh, ensure_ascii=False, indent=2)
        if self.bm25 is not None:
            with self.bm25_path.open("wb") as fh:
                pickle.dump({"bm25": self.bm25, "corpus": self.bm25_corpus}, fh)
        LOGGER.info("Saved FAISS + BM25 artifacts to %s", self.artifacts_dir)

    def _load_artifacts(self) -> None:
        if not self._artifacts_exist():
            raise FileNotFoundError("Artifacts not found. Run rebuild first.")
        self.faiss_index = faiss.read_index(str(self.faiss_path))
        self.embeddings = np.load(self.embeddings_path)
        with self.metadata_path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        self.chunks = [ChunkRecord(**record) for record in data]
        with self.bm25_path.open("rb") as fh:
            payload = pickle.load(fh)
        self.bm25 = payload["bm25"]
        self.bm25_corpus = payload["corpus"]

    def _artifacts_exist(self) -> bool:
        return (
            self.faiss_path.exists()
            and self.metadata_path.exists()
            and self.embeddings_path.exists()
            and self.bm25_path.exists()
        )

    def _sync_supabase(self) -> None:
        if not self.supabase_store or self.embeddings is None:
            return
        try:
            self.supabase_store.replace_all(self.model_name, self.chunks, self.embeddings)
        except Exception as err:  # pragma: no cover - runtime safety
            LOGGER.error("Failed to sync Supabase: %s", err)

    def _ensure_model(self) -> SentenceTransformer:
        if self.model is None:
            self.model = SentenceTransformer(self.model_name)
        return self.model


def get_pipeline(data_dir: Path | None = None, artifacts_dir: Path | None = None) -> SanskritRAGPipeline:
    base_dir = Path(__file__).resolve().parent
    data = data_dir or (base_dir.parent / "OCR-Images-Annotation")
    artifacts = artifacts_dir or (base_dir / "artifacts")
    pipeline = SanskritRAGPipeline(data_dir=data, artifacts_dir=artifacts)
    if pipeline._artifacts_exist():  # pylint: disable=protected-access
        pipeline.prepare(force_rebuild=False)
    return pipeline