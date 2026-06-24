import { useLocation } from "wouter";
import { FileText } from "lucide-react";
import { format } from "date-fns";
import { useState } from "react";
import {
  useListManuscripts,
  getListManuscriptsQueryKey,
  type ManuscriptResult,
} from "@workspace/api-client-react";
import DashboardLayout from "@/components/dashboard-layout";
import { useAppContext } from "../App";

export default function VaultPage() {
  const [, setLocation] = useLocation();
  const { setResult, setImageSrc } = useAppContext();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  const historyQuery = useListManuscripts({
    query: { queryKey: getListManuscriptsQueryKey() },
  });
  const history = Array.isArray(historyQuery.data) ? historyQuery.data : [];
  const historyErrorMessage = historyQuery.isError
    ? historyQuery.error instanceof Error
      ? historyQuery.error.message
      : "Unable to load recent restorations."
    : null;

  const handleOpenManuscript = async (id: string) => {
    setSelectedId(id);
    setSelectionError(null);
    try {
      const response = await fetch(`/api/manuscript/${encodeURIComponent(id)}`);
      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new Error(
          errorBody?.message || `Failed to load manuscript ${id}.`,
        );
      }
      const manuscript = (await response.json()) as ManuscriptResult;
      setResult(manuscript);
      setImageSrc(null);
      setLocation("/app");
    } catch (error) {
      setSelectionError(
        error instanceof Error ? error.message : "Unable to load manuscript.",
      );
    } finally {
      setSelectedId(null);
    }
  };

  return (
    <DashboardLayout activeSection="vault">
      <div className="max-w-6xl mx-auto w-full flex flex-col gap-6">
        <header className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-display text-primary">Manuscript Vault</h2>
            <p className="text-muted-foreground text-base">Open any saved restoration to resume analysis.</p>
          </div>
        </header>

        {history.length > 0 && (
          <section className="dash-card dash-history">
            <h3>Recent Restorations</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-border bg-card/10 p-5 shadow-md cursor-pointer hover:shadow-lg transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  onClick={() => handleOpenManuscript(item.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      handleOpenManuscript(item.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-primary" />
                      <span className="font-serif font-semibold text-foreground">
                        {item.scriptType} Script
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground font-mono">
                      {format(new Date(item.processedAt), "MMM d, yyyy")}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {item.contentSummary}
                  </p>
                  <div className="flex items-center justify-between text-xs font-serif italic text-muted-foreground mt-3">
                    <span>{selectedId === item.id ? "Loading restoration..." : `Est. ${item.estimatedPeriod}`}</span>
                    <span className="text-primary">Open</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {!history.length && !historyErrorMessage && (
          <div className="dash-card dash-history text-sm text-muted-foreground">
            No restorations saved yet. Process a manuscript to populate the vault.
          </div>
        )}

        {historyErrorMessage && (
          <div className="dash-card dash-history border border-destructive/20 bg-destructive/10 text-sm text-destructive">
            Unable to load recent restorations: {historyErrorMessage}
          </div>
        )}

        {selectionError && (
          <div className="dash-card dash-history border border-destructive/20 bg-destructive/10 text-sm text-destructive">
            {selectionError}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
