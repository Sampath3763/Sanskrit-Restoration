"""Command-line entry point for the Sanskrit RAG pipeline."""
from __future__ import annotations

import argparse
from pathlib import Path

from rag_pipeline import SanskritRAGPipeline


def parse_args() -> argparse.Namespace:
    base_dir = Path(__file__).resolve().parent
    default_data = base_dir.parent / "OCR-Images-Annotation"
    parser = argparse.ArgumentParser(description="Rebuild or query the Sanskrit RAG index")
    parser.add_argument("--data-dir", type=Path, default=default_data, help="Directory containing Sanskrit .txt files")
    parser.add_argument("--artifacts-dir", type=Path, default=base_dir / "artifacts", help="Where to persist FAISS/BM25 files")
    parser.add_argument("--chunk-size", type=int, default=800, help="Character chunk size for RecursiveCharacterTextSplitter")
    parser.add_argument("--chunk-overlap", type=int, default=200, help="Chunk overlap for splitter")
    parser.add_argument("--model-name", type=str, default="intfloat/multilingual-e5-base", help="SentenceTransformer model")
    parser.add_argument("--rebuild", action="store_true", help="Force a rebuild from raw .txt files")
    parser.add_argument("--question", type=str, default="", help="Optional question to ask immediately")
    parser.add_argument("--top-k", type=int, default=5, help="Number of passages to retrieve")
    parser.add_argument("--alpha", type=float, default=0.65, help="Blend ratio between FAISS (alpha) and BM25 (1-alpha)")
    return parser.parse_args()


def interactive_loop(pipeline: SanskritRAGPipeline, top_k: int, alpha: float) -> None:
    try:
        while True:
            question = input("Enter a Sanskrit question (or 'exit'): ").strip()
            if not question or question.lower() in {"exit", "quit"}:
                break
            response = pipeline.answer(question, top_k=top_k, alpha=alpha)
            print("\n" + response["answer"] + "\n")
    except KeyboardInterrupt:
        print("\nExiting...")


def main() -> None:
    args = parse_args()
    pipeline = SanskritRAGPipeline(
        data_dir=args.data_dir,
        artifacts_dir=args.artifacts_dir,
        chunk_size=args.chunk_size,
        chunk_overlap=args.chunk_overlap,
        model_name=args.model_name,
    )
    pipeline.prepare(force_rebuild=args.rebuild)
    if args.question:
        print(pipeline.answer(args.question, top_k=args.top_k, alpha=args.alpha)["answer"])
        return
    interactive_loop(pipeline, top_k=args.top_k, alpha=args.alpha)


if __name__ == "__main__":
    main()