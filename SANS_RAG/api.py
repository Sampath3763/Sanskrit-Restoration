"""FastAPI server exposing the Sanskrit RAG pipeline."""
from __future__ import annotations

from pathlib import Path
from typing import Any, Dict

from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from rag_pipeline import SanskritRAGPipeline

app = FastAPI(title="Sanskrit Sanskritic RAG", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

pipeline: SanskritRAGPipeline | None = None


class QueryRequest(BaseModel):
    question: str = Field(..., description="Sanskrit question or keyword search")
    top_k: int = Field(5, ge=1, le=20)
    alpha: float = Field(0.65, ge=0.0, le=1.0)


class QueryResponse(BaseModel):
    answer: str
    contexts: list[Dict[str, Any]]


class RebuildRequest(BaseModel):
    force: bool = True


@app.on_event("startup")
async def _startup() -> None:
    global pipeline  # noqa: PLW0603 - shared singleton for app lifecycle
    if pipeline is None:
        base_dir = Path(__file__).resolve().parent
        pipeline = SanskritRAGPipeline(
            data_dir=base_dir.parent / "OCR-Images-Annotation",
            artifacts_dir=base_dir / "artifacts",
        )
    pipeline.prepare(force_rebuild=False)


@app.get("/health")
def health() -> Dict[str, Any]:
    assert pipeline is not None
    return {
        "status": "ok",
        "chunks": len(pipeline.chunks),
        "model": pipeline.model_name,
    }


@app.get("/", response_class=HTMLResponse)
def root() -> str:
    """Serve the Sanskrit RAG web UI"""
    return """
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Sanskrit Restore - RAG Knowledge Base</title>
        <style>
            * {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
            }
            body {
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                min-height: 100vh;
                padding: 20px;
            }
            .container {
                max-width: 900px;
                margin: 0 auto;
            }
            header {
                text-align: center;
                color: white;
                margin-bottom: 40px;
            }
            header h1 {
                font-size: 2.5em;
                margin-bottom: 10px;
                text-shadow: 2px 2px 4px rgba(0,0,0,0.3);
            }
            header p {
                font-size: 1.1em;
                opacity: 0.9;
            }
            .card {
                background: white;
                border-radius: 10px;
                box-shadow: 0 10px 40px rgba(0,0,0,0.2);
                padding: 40px;
                margin-bottom: 30px;
            }
            .query-section {
                display: flex;
                gap: 10px;
                margin-bottom: 20px;
            }
            input[type="text"] {
                flex: 1;
                padding: 15px;
                border: 2px solid #e0e0e0;
                border-radius: 5px;
                font-size: 1em;
                transition: border-color 0.3s;
            }
            input[type="text"]:focus {
                outline: none;
                border-color: #667eea;
            }
            button {
                padding: 15px 30px;
                background: #667eea;
                color: white;
                border: none;
                border-radius: 5px;
                font-size: 1em;
                cursor: pointer;
                transition: background 0.3s;
            }
            button:hover {
                background: #764ba2;
            }
            button:disabled {
                background: #ccc;
                cursor: not-allowed;
            }
            .controls {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 15px;
                margin-bottom: 20px;
            }
            .control-group {
                display: flex;
                flex-direction: column;
            }
            label {
                font-weight: bold;
                margin-bottom: 5px;
                color: #333;
            }
            input[type="range"], input[type="number"] {
                padding: 8px;
                border: 1px solid #e0e0e0;
                border-radius: 3px;
            }
            .results {
                margin-top: 30px;
            }
            .answer-box {
                background: #f5f5f5;
                border-left: 4px solid #667eea;
                padding: 20px;
                margin-bottom: 20px;
                border-radius: 3px;
            }
            .answer-box h3 {
                color: #667eea;
                margin-bottom: 10px;
            }
            .contexts {
                margin-top: 20px;
            }
            .context-item {
                background: white;
                border: 1px solid #e0e0e0;
                padding: 15px;
                margin-bottom: 15px;
                border-radius: 5px;
            }
            .context-item h4 {
                color: #764ba2;
                margin-bottom: 8px;
            }
            .context-item .metadata {
                font-size: 0.9em;
                color: #999;
                margin-top: 8px;
            }
            .loading {
                text-align: center;
                color: #667eea;
                display: none;
            }
            .loading.active {
                display: block;
            }
            .error {
                background: #fee;
                border-left: 4px solid #f33;
                padding: 15px;
                margin-bottom: 20px;
                border-radius: 3px;
                color: #c33;
            }
            .stats {
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                gap: 15px;
                margin-bottom: 30px;
            }
            .stat-card {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                padding: 20px;
                border-radius: 5px;
                text-align: center;
            }
            .stat-card .value {
                font-size: 1.8em;
                font-weight: bold;
            }
            .stat-card .label {
                font-size: 0.9em;
                opacity: 0.9;
            }
        </style>
    </head>
    <body>
        <div class="container">
            <header>
                <h1>📚 Sanskrit Restore</h1>
                <p>RAG-powered Sanskrit Knowledge Base Query System</p>
            </header>

            <div class="card">
                <div class="stats" id="statsContainer"></div>

                <div class="query-section">
                    <input 
                        type="text" 
                        id="queryInput" 
                        placeholder="Enter a Sanskrit question or keyword..."
                        autocomplete="off"
                    />
                    <button onclick="submitQuery()" id="submitBtn">Query</button>
                </div>

                <div class="controls">
                    <div class="control-group">
                        <label for="topK">Top Results (k): <span id="topKValue">5</span></label>
                        <input type="range" id="topK" min="1" max="20" value="5" 
                               oninput="document.getElementById('topKValue').textContent = this.value" />
                    </div>
                    <div class="control-group">
                        <label for="alpha">FAISS/BM25 Blend (α): <span id="alphaValue">0.65</span></label>
                        <input type="range" id="alpha" min="0" max="1" step="0.05" value="0.65"
                               oninput="document.getElementById('alphaValue').textContent = this.value" />
                    </div>
                </div>

                <div class="loading" id="loading">
                    <p>🔍 Searching Sanskrit knowledge base...</p>
                </div>

                <div class="error" id="error" style="display: none;"></div>

                <div class="results" id="results" style="display: none;">
                    <div class="answer-box">
                        <h3>Answer</h3>
                        <p id="answerText"></p>
                    </div>

                    <div class="contexts">
                        <h3>Retrieved Contexts</h3>
                        <div id="contextsList"></div>
                    </div>
                </div>
            </div>
        </div>

        <script>
            async function loadStats() {
                try {
                    const response = await fetch('/health');
                    const data = await response.json();
                    
                    const statsHtml = `
                        <div class="stat-card">
                            <div class="value">${data.chunks}</div>
                            <div class="label">Knowledge Chunks</div>
                        </div>
                        <div class="stat-card">
                            <div class="value">${data.model.split('/')[1]}</div>
                            <div class="label">Embedding Model</div>
                        </div>
                        <div class="stat-card">
                            <div class="value">Active</div>
                            <div class="label">Status</div>
                        </div>
                    `;
                    document.getElementById('statsContainer').innerHTML = statsHtml;
                } catch (e) {
                    console.error('Error loading stats:', e);
                }
            }

            async function submitQuery() {
                const query = document.getElementById('queryInput').value.trim();
                if (!query) {
                    alert('Please enter a query');
                    return;
                }

                const topK = parseInt(document.getElementById('topK').value);
                const alpha = parseFloat(document.getElementById('alpha').value);

                document.getElementById('loading').classList.add('active');
                document.getElementById('error').style.display = 'none';
                document.getElementById('results').style.display = 'none';

                try {
                    const response = await fetch('/query', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            question: query,
                            top_k: topK,
                            alpha: alpha
                        })
                    });

                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}`);
                    }

                    const data = await response.json();

                    document.getElementById('answerText').textContent = data.answer;

                    let contextsHtml = '';
                    data.contexts.forEach((ctx, i) => {
                        contextsHtml += `
                            <div class="context-item">
                                <h4>Context ${i + 1}</h4>
                                <p>${ctx.page_content || ctx.content || JSON.stringify(ctx).substring(0, 200)}</p>
                                <div class="metadata">
                                    ${ctx.metadata ? Object.entries(ctx.metadata).map(([k, v]) => 
                                        `<span><strong>${k}:</strong> ${v}</span>`
                                    ).join(' | ') : ''}
                                </div>
                            </div>
                        `;
                    });

                    document.getElementById('contextsList').innerHTML = contextsHtml || '<p>No contexts available</p>';
                    document.getElementById('results').style.display = 'block';
                } catch (error) {
                    document.getElementById('error').style.display = 'block';
                    document.getElementById('error').textContent = `Error: ${error.message}`;
                } finally {
                    document.getElementById('loading').classList.remove('active');
                }
            }

            // Allow Enter key to submit
            document.getElementById('queryInput').addEventListener('keypress', (e) => {
                if (e.key === 'Enter') submitQuery();
            });

            // Load stats on page load
            window.addEventListener('load', loadStats);
        </script>
    </body>
    </html>
    """


@app.post("/query", response_model=QueryResponse)
def query(request: QueryRequest) -> QueryResponse:
    assert pipeline is not None
    if not request.question.strip():
        raise HTTPException(status_code=400, detail="Question must not be empty")
    payload = pipeline.answer(request.question, top_k=request.top_k, alpha=request.alpha)
    return QueryResponse(**payload)


@app.post("/rebuild")
def rebuild(request: RebuildRequest) -> Dict[str, Any]:
    assert pipeline is not None
    pipeline.prepare(force_rebuild=request.force)
    return {"status": "rebuilt", "chunks": len(pipeline.chunks)}


@app.get("/contexts")
def list_contexts(limit: int = 5) -> Dict[str, Any]:
    assert pipeline is not None
    preview = pipeline.chunks[:limit]
    return {
        "count": len(pipeline.chunks),
        "preview": [chunk.__dict__ for chunk in preview],
    }