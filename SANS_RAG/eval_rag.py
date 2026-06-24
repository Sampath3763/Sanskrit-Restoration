"""Quick RAG evaluation script."""
import sys, json
sys.stdout.reconfigure(encoding='utf-8')
from pathlib import Path
from rag_pipeline import SanskritRAGPipeline

pipeline = SanskritRAGPipeline(
    data_dir=Path(r'D:\Sanskrit-Restore\OCR-Images-Annotation'),
    artifacts_dir=Path(r'D:\Sanskrit-Restore\SANS_RAG\artifacts'),
)
pipeline._load_artifacts()

queries = [
    'What are the mantras for Ganesha worship?',
    'Describe the peacock throne',
    'What is pratistha ceremony?',
    'moksha and liberation',
    'Shridhara and protection vow',
]

print('=' * 70)
print('RAG EVALUATION SCORES')
print('=' * 70)

all_scores = []
top1_scores = []

for q in queries:
    results = pipeline.retrieve(q, top_k=5, alpha=0.65)
    scores = [r['score'] for r in results]
    avg = sum(scores)/len(scores) if scores else 0
    top1 = scores[0] if scores else 0
    top1_scores.append(top1)
    all_scores.extend(scores)
    print(f'\nQuery: {q}')
    print(f'  Top-1 Score: {top1:.4f}')
    print(f'  Top-5 Avg:   {avg:.4f}')
    print(f'  Score Range: [{min(scores):.4f} - {max(scores):.4f}]')
    for r in results:
        src = r['source']
        txt_preview = r['text'][:80].replace('\n',' ')
        print(f'    Rank {r["rank"]}: score={r["score"]:.4f}  src={src}')

print(f'\n{"=" * 70}')
print(f'AGGREGATE METRICS ({len(queries)} queries x top-5)')
print(f'{"=" * 70}')
print(f'  Mean Retrieval Score:    {sum(all_scores)/len(all_scores):.4f}')
print(f'  Max Score:               {max(all_scores):.4f}')
print(f'  Min Score:               {min(all_scores):.4f}')
print(f'  Mean Top-1 (MRR proxy): {sum(top1_scores)/len(top1_scores):.4f}')
print(f'  Total chunks in index:   {len(pipeline.chunks)}')
print(f'  Embedding model:         {pipeline.model_name}')
print(f'  Embedding dimensions:    {pipeline.embeddings.shape[1]}')
