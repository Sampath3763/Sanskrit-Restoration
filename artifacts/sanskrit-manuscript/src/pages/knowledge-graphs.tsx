import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCcw, Send } from "lucide-react";
import DashboardLayout from "@/components/dashboard-layout";

type ContextItem = {
  rank?: number;
  score?: number;
  source?: string;
  chunk_id?: number;
  token_count?: number;
  text?: string;
};

type QueryPayload = {
  answer?: string;
  contexts?: ContextItem[];
  question?: string;
  query_id?: string;
  created_at?: string;
};

declare global {
  interface Window {
    Chart?: any;
    vis?: any;
  }
}

export default function KnowledgeGraphsPage() {
  const [activeTab, setActiveTab] = useState<"query" | "insights">("query");

  const [apiBase, setApiBase] = useState(() => localStorage.getItem("sansrag.api") || "http://127.0.0.1:8000");
  const [question, setQuestion] = useState("");
  const [topK, setTopK] = useState(6);
  const [alpha, setAlpha] = useState(0.65);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Ready.");
  const [isError, setIsError] = useState(false);
  const [answer, setAnswer] = useState("No answer yet.");
  const [insightsStatus, setInsightsStatus] = useState("Load a query from Query Studio first.");
  const [insightsError, setInsightsError] = useState(false);
  const [libsReady, setLibsReady] = useState(false);

  const [payload, setPayload] = useState<QueryPayload | null>(() => {
    const raw = localStorage.getItem("sansrag.lastPayload");
    if (!raw) return null;
    try {
      return JSON.parse(raw) as QueryPayload;
    } catch {
      return null;
    }
  });

  const contexts = payload?.contexts ?? [];
  const hasContexts = contexts.length > 0;
  const scoreCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const graphRef = useRef<HTMLDivElement | null>(null);
  const scoreChartRef = useRef<any>(null);
  const sourceChartRef = useRef<any>(null);
  const networkRef = useRef<any>(null);

  const metrics = useMemo(() => {
    const chunks = contexts.length;
    const sources = new Set(contexts.map((c) => c.source || "unknown")).size;
    const avgScore =
      chunks > 0
        ? contexts.reduce((acc, c) => acc + (Number(c.score) || 0), 0) / chunks
        : 0;
    const tokens = contexts.reduce(
      (acc, c) => acc + (Number(c.token_count) || estimateTokens(c.text || "")),
      0,
    );

    const sourceCounts: Record<string, number> = {};
    contexts.forEach((c) => {
      const k = c.source || "unknown";
      sourceCounts[k] = (sourceCounts[k] || 0) + 1;
    });

    return { chunks, sources, avgScore, tokens, sourceCounts };
  }, [contexts]);

  const topSource = useMemo(() => {
    const entries = Object.entries(metrics.sourceCounts || {});
    if (!entries.length) return "-";
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0]?.[0] || "-";
  }, [metrics.sourceCounts]);

  const formattedQueryTime = useMemo(() => {
    const raw = payload?.created_at;
    if (!raw) return "-";
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return "-";
    return parsed.toLocaleString();
  }, [payload?.created_at]);

  const setUiStatus = (text: string, error = false) => {
    setStatus(text);
    setIsError(error);
  };

  const setInsightsUiStatus = (text: string, error = false) => {
    setInsightsStatus(text);
    setInsightsError(error);
  };

  const askAssistant = async () => {
    const q = question.trim();
    if (!q) {
      setUiStatus("Enter a question first.", true);
      return;
    }

    const base = apiBase.trim().replace(/\/$/, "");
    localStorage.setItem("sansrag.api", base);

    setBusy(true);
    setUiStatus("Querying backend...");

    try {
      const res = await fetch(`${base}/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          top_k: topK,
          alpha,
        }),
      });

      if (!res.ok) {
        throw new Error(await res.text());
      }

      const data = (await res.json()) as QueryPayload;
      const queryId = `q-${Date.now()}`;
      const enriched: QueryPayload = {
        ...data,
        question: q,
        query_id: queryId,
        created_at: new Date().toISOString(),
      };

      setAnswer(enriched.answer || "No answer returned.");
      setPayload(enriched);
      localStorage.setItem("sansrag.lastPayload", JSON.stringify(enriched));
      localStorage.setItem("sansrag.lastQuestion", q);
      localStorage.setItem("sansrag.lastQueryId", queryId);
      localStorage.setItem(`sansrag.payload.${queryId}`, JSON.stringify(enriched));

      setUiStatus("Answer received. Open Insights tab for graph summary.");
      setInsightsUiStatus(`Loaded payload for query id: ${queryId}`);
      setActiveTab("insights");
    } catch {
      setUiStatus(
        "Backend is not reachable. UI is still available; start RAG API to fetch live answers.",
        true,
      );
    } finally {
      setBusy(false);
    }
  };

  const rebuild = async () => {
    const base = apiBase.trim().replace(/\/$/, "");
    localStorage.setItem("sansrag.api", base);

    setBusy(true);
    setUiStatus("Rebuilding index...");

    try {
      const res = await fetch(`${base}/rebuild`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const out = (await res.json()) as { chunks?: number };
      setUiStatus(`Rebuild complete. Chunks: ${out.chunks ?? "unknown"}`);
    } catch {
      setUiStatus("Rebuild failed. Ensure RAG API is running on the configured URL.", true);
    } finally {
      setBusy(false);
    }
  };

  const loadLatest = () => {
    const raw = localStorage.getItem("sansrag.lastPayload");
    if (!raw) {
      setUiStatus("No saved query payload found yet.", true);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as QueryPayload;
      setPayload(parsed);
      setAnswer(parsed.answer || "No answer returned.");
      setUiStatus("Loaded latest saved query payload.");
      const loadedId = parsed.query_id || localStorage.getItem("sansrag.lastQueryId") || "latest";
      setInsightsUiStatus(`Loaded payload for query id: ${loadedId}`);
    } catch {
      setUiStatus("Saved payload is invalid JSON.", true);
      setInsightsUiStatus("Failed to parse saved payload.", true);
    }
  };

  const downloadPayload = () => {
    if (!payload) {
      setInsightsUiStatus("No payload loaded.", true);
      return;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rag_payload.json";
    a.click();
    URL.revokeObjectURL(url);
    setInsightsUiStatus("Payload downloaded.");
  };

  useEffect(() => {
    if (activeTab !== "insights") return;

    let cancelled = false;

    const ensure = async () => {
      try {
        await Promise.all([
          loadScript("https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"),
          loadScript("https://unpkg.com/vis-network/standalone/umd/vis-network.min.js"),
        ]);
        if (!cancelled) setLibsReady(true);
      } catch {
        if (!cancelled) setInsightsUiStatus("Failed to load chart/graph libraries.", true);
      }
    };

    void ensure();
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "insights" || !libsReady || !window.Chart || !window.vis) return;
    if (!scoreCanvasRef.current || !sourceCanvasRef.current || !graphRef.current) return;

    const labels = contexts.map((c) => `#${c.rank}`);
    const values = contexts.map((c) => Number(c.score) || 0);

    const sourceCounts: Record<string, number> = {};
    contexts.forEach((c) => {
      const s = c.source || "unknown";
      sourceCounts[s] = (sourceCounts[s] || 0) + 1;
    });

    if (scoreChartRef.current) scoreChartRef.current.destroy();
    scoreChartRef.current = new window.Chart(scoreCanvasRef.current, {
      type: "bar",
      data: {
        labels,
        datasets: [{ label: "Score", data: values, backgroundColor: "rgba(42, 79, 143, 0.78)", borderRadius: 8 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: true } },
      },
    });

    if (sourceChartRef.current) sourceChartRef.current.destroy();
    sourceChartRef.current = new window.Chart(sourceCanvasRef.current, {
      type: "doughnut",
      data: {
        labels: Object.keys(sourceCounts),
        datasets: [{
          data: Object.values(sourceCounts),
          backgroundColor: ["#c95f1c", "#2d7451", "#2d4e8f", "#7a6523", "#86503e", "#506e3b"],
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 10 } } },
      },
    });

    const questionLabel = payload?.question || localStorage.getItem("sansrag.lastQuestion") || "Query";
    const nodes = [{
      id: "q",
      label: trimText(questionLabel, 34),
      title: questionLabel,
      shape: "ellipse",
      color: { background: "#c95f1c", border: "#a84f18" },
      font: { color: "#ffffff", face: "Manrope" },
    }];
    const edges: any[] = [];
    const seen = new Set(["q"]);
    const termCounts: Record<string, number> = {};

    contexts.forEach((ctx, i) => {
      const source = ctx.source || "unknown";
      const sid = `s:${source}`;
      if (!seen.has(sid)) {
        seen.add(sid);
        nodes.push({
          id: sid,
          label: trimText(source, 23),
          title: source,
          shape: "box",
          color: { background: "#d6e7cf", border: "#90a881" },
        } as any);
      }
      edges.push({ from: "q", to: sid, width: 1 + Number(ctx.score || 0), color: { color: "rgba(45,116,81,0.46)" } });

      const cid = `c:${i}:${ctx.chunk_id}`;
      nodes.push({
        id: cid,
        label: `#${ctx.chunk_id}`,
        title: trimText(ctx.text || "", 150),
        shape: "dot",
        size: 10 + Math.max(2, Number(ctx.score || 0) * 8),
        color: { background: "#8ca8d8", border: "#425c86" },
      } as any);
      edges.push({ from: sid, to: cid, color: { color: "rgba(42,79,143,0.45)" } });

      extractTerms(ctx.text || "").forEach((t) => {
        termCounts[t] = (termCounts[t] || 0) + 1;
      });
    });

    Object.entries(termCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .forEach(([term, count]) => {
        const id = `t:${term}`;
        nodes.push({
          id,
          label: term,
          shape: "diamond",
          size: 10 + count * 1.6,
          color: { background: "#f5d596", border: "#b58330" },
          font: { face: "Noto Sans Devanagari" },
        } as any);
        edges.push({ from: "q", to: id, dashes: true, color: { color: "rgba(181,131,48,0.56)" } });
      });

    if (networkRef.current) networkRef.current.destroy();
    networkRef.current = new window.vis.Network(
      graphRef.current,
      {
        nodes: new window.vis.DataSet(nodes),
        edges: new window.vis.DataSet(edges),
      },
      {
        physics: { stabilization: { iterations: 180 } },
        interaction: { hover: true },
        edges: { smooth: true },
      },
    );

    return () => {
      if (scoreChartRef.current) {
        scoreChartRef.current.destroy();
        scoreChartRef.current = null;
      }
      if (sourceChartRef.current) {
        sourceChartRef.current.destroy();
        sourceChartRef.current = null;
      }
      if (networkRef.current) {
        networkRef.current.destroy();
        networkRef.current = null;
      }
    };
  }, [activeTab, contexts, libsReady, payload]);

  return (
    <DashboardLayout activeSection="knowledge">
      <div className="kgx-root kgx-embedded">
        <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Noto+Sans+Devanagari:wght@500;700&display=swap');
        .kgx-root {
          min-height: auto;
          color: hsl(var(--foreground));
          background: transparent;
          padding: 0;
          position: relative;
          overflow-x: hidden;
        }
        .kgx-root::before { content: none; }
        .kgx-shell { position: relative; z-index: 1; max-width: 1200px; margin: 0 auto; display: grid; gap: 20px; }
        .kgx-embedded .kgx-shell { max-width: 100%; }
        .kgx-top { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; }
        .kgx-title { font-family: 'Cinzel', serif; font-size: clamp(28px, 4vw, 46px); letter-spacing: 0.08em; text-transform: uppercase; color: hsl(var(--foreground)); }
        .kgx-sub { font-family: 'EB Garamond', serif; color: hsl(var(--muted-foreground)); max-width: 520px; font-size: 16px; }
        .kgx-panel { background: rgba(12, 10, 8, 0.6); border: 1px solid rgba(212,175,55,0.2); border-radius: 20px; padding: 18px; box-shadow: 0 20px 50px rgba(0,0,0,0.35); backdrop-filter: blur(8px); }
        .kgx-nav { display: flex; gap: 10px; flex-wrap: wrap; }
        .kgx-btn { border: 1px solid rgba(212,175,55,0.25); background: rgba(12,10,8,0.7); color: hsl(var(--foreground)); padding: 10px 14px; border-radius: 12px; font-family: 'Cinzel', serif; letter-spacing: 0.18em; text-transform: uppercase; font-size: 11px; cursor: pointer; transition: all 0.2s ease; }
        .kgx-btn.primary { background: linear-gradient(120deg, #E6C35A, #C97C3A); color: #160d08; border: none; }
        .kgx-btn.active { border-color: rgba(212,175,55,0.7); box-shadow: inset 0 0 18px rgba(212,175,55,0.2); background: rgba(212,175,55,0.08); }
        .kgx-status { border: 1px solid rgba(212,175,55,0.3); background: rgba(12,10,8,0.55); padding: 10px 14px; border-radius: 12px; font-size: 13px; color: hsl(var(--foreground)); }
        .kgx-status.err { border-color: rgba(180,70,70,0.5); color: #f3c0c0; }
        .kgx-grid { display: grid; gap: 18px; grid-template-columns: repeat(12, 1fr); }
        .kgx-col-7 { grid-column: span 7; }
        .kgx-col-5 { grid-column: span 5; }
        .kgx-card-title { font-family: 'Cinzel', serif; letter-spacing: 0.2em; text-transform: uppercase; font-size: 12px; color: rgba(212,175,55,0.9); margin-bottom: 12px; }
        .kgx-input, .kgx-textarea { width: 100%; border-radius: 12px; border: 1px solid rgba(212,175,55,0.2); background: rgba(8,8,8,0.6); color: hsl(var(--foreground)); padding: 10px 12px; outline: none; }
        .kgx-textarea { min-height: 180px; line-height: 1.7; font-size: 16px; }
        .kgx-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
        .kgx-answer { max-height: 480px; overflow: auto; white-space: pre-wrap; line-height: 1.7; color: hsl(var(--foreground)); font-size: 16px; }
        .kgx-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
        .kgx-metric { background: rgba(10,10,10,0.6); border: 1px solid rgba(212,175,55,0.12); border-radius: 12px; padding: 10px; }
        .kgx-metric span { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.18em; color: hsl(var(--muted-foreground)); }
        .kgx-metric strong { font-size: 20px; }
        .kgx-graph { height: 420px; border-radius: 14px; border: 1px solid rgba(212,175,55,0.2); background: rgba(16,16,16,0.5); }
        .kgx-chart { height: 260px; }
        .kgx-ctx { max-height: 420px; overflow: auto; display: grid; gap: 10px; }
        .kgx-ctx-item { border: 1px solid rgba(212,175,55,0.15); border-radius: 12px; padding: 12px; background: rgba(10,10,10,0.6); }
        .kgx-ctx-head { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: hsl(var(--muted-foreground)); margin-bottom: 8px; }
        .kgx-ctx-text { font-family: 'Noto Sans Devanagari', sans-serif; font-size: 15px; line-height: 1.6; color: hsl(var(--foreground)); }
        @media (max-width: 1100px) {
          .kgx-grid { grid-template-columns: repeat(6, 1fr); }
          .kgx-col-7, .kgx-col-5 { grid-column: span 6; }
          .kgx-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>

      <div className="kgx-shell">
        <header className="kgx-top">
          <div>
            <div className="kgx-title">Knowledge Graphs Studio</div>
            <div className="kgx-sub">
              A sacred observatory for tracing manuscript lineage, retrieval paths, and
              interpretive context.
            </div>
          </div>
          <div className="kgx-nav">
            <button className={`kgx-btn ${activeTab === "query" ? "active" : ""}`} onClick={() => setActiveTab("query")}>Query Studio</button>
            <button className={`kgx-btn ${activeTab === "insights" ? "active" : ""}`} onClick={() => setActiveTab("insights")}>Insights Studio</button>
          </div>
        </header>

        <section className="kgx-panel">
          <div className="kgx-grid">
            <div className="kgx-col-7">
              <div className="kgx-card-title">RAG API Base URL</div>
              <input
                value={apiBase}
                onChange={(e) => setApiBase(e.target.value)}
                className="kgx-input"
                placeholder="http://127.0.0.1:8000"
              />
            </div>
            <div className="kgx-col-5" style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
                <button className="kgx-btn" onClick={loadLatest}>
                <RefreshCcw className="h-4 w-4" />
                Load Latest
              </button>
              <button className="kgx-btn" onClick={rebuild} disabled={busy}>
                Rebuild Index
              </button>
            </div>
          </div>
        </section>

        <div className={`kgx-status ${isError ? "err" : ""}`}>{status}</div>

        {activeTab === "query" ? (
          <section className="kgx-grid">
            <article className="kgx-panel kgx-col-7">
              <div className="kgx-card-title">Query Studio</div>
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                className="kgx-textarea"
                placeholder="Ask your Sanskrit manuscript question..."
              />
              <div style={{ marginTop: 12 }}>
                  <label className="mb-1 block text-sm">Top-K (Number of results)</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={topK}
                    onChange={(e) => setTopK(Number(e.target.value) || 6)}
                    className="kgx-input"
                    style={{ maxWidth: 180 }}
                  />
              </div>
              <div className="kgx-actions">
                <button className="kgx-btn primary" onClick={askAssistant} disabled={busy}>
                  <Send className="h-4 w-4" />
                  Ask Assistant
                </button>
                <button className="kgx-btn" onClick={() => setActiveTab("insights")}>Open Insights</button>
              </div>
            </article>

            <article className="kgx-panel kgx-col-5">
              <div className="kgx-card-title">Latest Answer</div>
              <div className="kgx-answer">{answer}</div>
              <div className="kgx-card-title" style={{ marginTop: 16 }}>Retrieval Snapshot</div>
              <div className="kgx-metrics">
                <div className="kgx-metric"><span>Chunks</span><strong>{metrics.chunks}</strong></div>
                <div className="kgx-metric"><span>Sources</span><strong>{metrics.sources}</strong></div>
                <div className="kgx-metric"><span>Avg Score</span><strong>{metrics.avgScore.toFixed(2)}</strong></div>
                <div className="kgx-metric"><span>Tokens</span><strong>{metrics.tokens}</strong></div>
              </div>
            </article>

            <article className="kgx-panel kgx-col-12">
              <div className="kgx-card-title">Retrieved Context (Preview)</div>
              <div className="kgx-ctx">
                {!hasContexts ? (
                  <div className="kgx-ctx-item">No contexts available yet.</div>
                ) : (
                  contexts.map((c, idx) => (
                    <article key={`${c.chunk_id ?? idx}-${idx}`} className="kgx-ctx-item">
                      <div className="kgx-ctx-head">
                        <span>Rank {c.rank} score {Number(c.score || 0).toFixed(3)}</span>
                        <span>{c.source || "unknown"} #{c.chunk_id}</span>
                      </div>
                      <p className="kgx-ctx-text">{c.text || ""}</p>
                    </article>
                  ))
                )}
              </div>
            </article>
          </section>
        ) : (
          <section className="kgx-panel">
            <div className="kgx-card-title">Insights Studio</div>
            <div className={`kgx-status ${insightsError ? "err" : ""}`}>{insightsStatus}</div>
            <div className="kgx-status">Current Query: {payload?.question || localStorage.getItem("sansrag.lastQuestion") || "-"}</div>
            <div className="kgx-actions" style={{ marginTop: 12 }}>
              <button className="kgx-btn" onClick={loadLatest}>Reload from Last Query</button>
              <button className="kgx-btn" onClick={downloadPayload}>Download Payload</button>
            </div>

            <div className="kgx-panel" style={{ marginTop: 16 }}>
              <div className="kgx-card-title">Query Summary</div>
              <div className="kgx-metrics">
                <div className="kgx-metric"><span>Query</span><strong>{(payload?.question || localStorage.getItem("sansrag.lastQuestion") || "-").slice(0, 40)}</strong></div>
                <div className="kgx-metric"><span>Top Source</span><strong>{topSource}</strong></div>
                <div className="kgx-metric"><span>Asked At</span><strong>{formattedQueryTime}</strong></div>
                <div className="kgx-metric"><span>Contexts</span><strong>{metrics.chunks}</strong></div>
              </div>
            </div>

            <div className="kgx-metrics" style={{ marginTop: 16 }}>
              <div className="kgx-metric"><span>Chunks</span><strong>{metrics.chunks}</strong></div>
              <div className="kgx-metric"><span>Sources</span><strong>{metrics.sources}</strong></div>
              <div className="kgx-metric"><span>Avg Score</span><strong>{metrics.avgScore.toFixed(2)}</strong></div>
              <div className="kgx-metric"><span>Tokens</span><strong>{metrics.tokens}</strong></div>
            </div>

            <div className="kgx-grid" style={{ marginTop: 18 }}>
              <article className="kgx-col-7">
                <div className="kgx-card-title">Query Knowledge Graph</div>
                <div ref={graphRef} className="kgx-graph" />
              </article>
              <article className="kgx-col-5">
                <div className="kgx-card-title">Retrieved Context</div>
                <div className="kgx-ctx">
                  {contexts.length === 0 ? (
                    <div className="kgx-ctx-item">No contexts available.</div>
                  ) : (
                    contexts.map((c, idx) => (
                      <article key={`${c.chunk_id ?? idx}-${idx}`} className="kgx-ctx-item">
                        <div className="kgx-ctx-head">
                          <span>Rank {c.rank} score {Number(c.score || 0).toFixed(3)}</span>
                          <span>{c.source || "unknown"} #{c.chunk_id}</span>
                        </div>
                        <p className="kgx-ctx-text">{c.text || ""}</p>
                      </article>
                    ))
                  )}
                </div>
              </article>
            </div>

            <div className="kgx-grid" style={{ marginTop: 18 }}>
              <article className="kgx-col-7">
                <div className="kgx-card-title">Score Distribution</div>
                <div className="kgx-chart"><canvas ref={scoreCanvasRef} /></div>
              </article>
              <article className="kgx-col-5">
                <div className="kgx-card-title">Source Contribution</div>
                <div className="kgx-chart"><canvas ref={sourceCanvasRef} /></div>
              </article>
            </div>
          </section>
        )}
      </div>
      </div>
    </DashboardLayout>
  );
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (existing.getAttribute("data-loaded") === "1") {
        resolve();
      } else {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
      }
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.setAttribute("data-loaded", "1");
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(script);
  });
}

function extractTerms(text: string) {
  const devanagari = (text.match(/[\u0900-\u097F]{3,}/g) || []).map((t) => t.trim());
  const latin = (text.toLowerCase().match(/[a-z]{4,}/g) || []).map((t) => t.trim());
  return devanagari.concat(latin).slice(0, 20);
}

function trimText(text: string, n: number) {
  if (!text) return "";
  return text.length > n ? `${text.slice(0, n - 1)}...` : text;
}

function estimateTokens(text: string) {
  const compact = text.trim();
  if (!compact) return 0;
  return Math.max(1, Math.round(compact.length / 4));
}
