import { useState, useCallback, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  useProcessManuscript,
  useListManuscripts,
  getListManuscriptsQueryKey,
} from "@workspace/api-client-react";
import { UploadCloud, BookOpen, ChevronDown, Play, Sparkles } from "lucide-react";
import { useAppContext } from "../App";
import DashboardLayout from "@/components/dashboard-layout";

const PROCESSING_STEPS = [
  "Preprocessing manuscript image...",
  "Running OCR extraction...",
  "Analyzing manuscript image...",
  "Reconstructing damaged regions...",
  "Translating to English...",
  "Generating historical insights...",
];

const SUPPORTED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type SupportedMimeType = (typeof SUPPORTED_MIME_TYPES)[number];

const isSupportedMimeType = (value: string): value is SupportedMimeType =>
  SUPPORTED_MIME_TYPES.includes(value as SupportedMimeType);

const getDataUrlMimeType = (dataUrl: string): string | null => {
  const match = /^data:([^;,]+)[;,]/.exec(dataUrl);
  return match?.[1] ?? null;
};

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  return "Failed to process manuscript image.";
};

export default function AppPage() {
  const [, setLocation] = useLocation();
  const { result, setResult, imageSrc, setImageSrc } = useAppContext();

  const [sessionKey, setSessionKey] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [showImages, setShowImages] = useState(false);
  const [showReconstruction, setShowReconstruction] = useState(false);
  const [processingStep, setProcessingStep] = useState(0);
  const [processError, setProcessError] = useState<string | null>(null);

  useEffect(() => {
    if (!preview && imageSrc) {
      setPreview(imageSrc);
    }
  }, [imageSrc, preview]);

  const processMutation = useProcessManuscript();
  const historyQuery = useListManuscripts({
    query: { queryKey: getListManuscriptsQueryKey() },
  });
  const historyErrorMessage = historyQuery.isError
    ? historyQuery.error instanceof Error
      ? historyQuery.error.message
      : "Unable to load recent restorations."
    : null;

  const handleNewSession = () => {
    setResult(null);
    setImageSrc(null);
    setFile(null);
    setPreview(null);
    setShowImages(false);
    setShowReconstruction(false);
    setProcessingStep(0);
    setProcessError(null);
    setDragActive(false);
    processMutation.reset();
    // Force remount by changing key
    setSessionKey((k) => k + 1);
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  }, []);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  }, []);

  const resizeImageIfNeeded = (dataUrl: string, mimeType: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 2048;
        const { width, height } = img;
        if (width <= MAX_DIM && height <= MAX_DIM) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(MAX_DIM / width, MAX_DIM / height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL(mimeType, 0.92));
      };
      img.src = dataUrl;
    });
  };

  const handleFile = (selectedFile: File) => {
    if (!isSupportedMimeType(selectedFile.type)) {
      setProcessError("Please select a JPG, PNG, or WEBP manuscript image.");
      return;
    }
    setProcessError(null);
    setFile(selectedFile);

    const reader = new FileReader();
    reader.onload = (e) => {
      const nextPreview = e.target?.result as string;
      setPreview(nextPreview);
      if (nextPreview) {
        setImageSrc(nextPreview);
      }
    };
    reader.readAsDataURL(selectedFile);
  };

  const handleProcess = async () => {
    if (!preview) {
      setProcessError("Please select a manuscript image before restoring it.");
      return;
    }

    const detectedMimeType = file?.type || getDataUrlMimeType(preview) || "";
    if (!isSupportedMimeType(detectedMimeType)) {
      setProcessError("Please select a JPG, PNG, or WEBP manuscript image.");
      return;
    }

    setProcessError(null);
    setProcessingStep(0);
    const interval = setInterval(() => {
      setProcessingStep((prev) => Math.min(prev + 1, PROCESSING_STEPS.length - 1));
    }, 2000);

    try {
      const resizedDataUrl = await resizeImageIfNeeded(preview, detectedMimeType);
      const base64Data = resizedDataUrl.split(",")[1];
      if (!base64Data) {
        throw new Error("Could not read the selected manuscript image.");
      }

      const result = await processMutation.mutateAsync({
        data: {
          imageBase64: base64Data,
          mimeType: detectedMimeType,
        },
      });

      setResult(result);
      setImageSrc(preview);
    } catch (error) {
      console.error("Failed to process:", error);
      setProcessError(getErrorMessage(error));
    } finally {
      clearInterval(interval);
    }
  };

  const normalizeText = (value?: string) => {
    const trimmed = value?.trim() ?? "";
    if (!trimmed) return "";
    if (/Unable to parse structured response from Groq/i.test(trimmed)) return "";
    return trimmed;
  };

  const normalizeStructuredText = (value?: string) => {
    const trimmed = normalizeText(value);
    if (!trimmed) return "";
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed) as {
          extractedText?: string;
          restoredText?: string;
          translation?: string;
          text?: string;
        } | string;
        if (typeof parsed === "string") return normalizeText(parsed);
        return (
          normalizeText(parsed.extractedText) ||
          normalizeText(parsed.restoredText) ||
          normalizeText(parsed.translation) ||
          normalizeText(parsed.text)
        );
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  };

  const ocrPanelText =
    normalizeText(result?.ocrExtractedText) || normalizeText(result?.extractedText);
  const restoredPanelText = normalizeStructuredText(result?.restoredText);
  const translationPanelText = normalizeText(result?.translation);
  const hasReconstruction = Boolean(restoredPanelText);
  const insightsSummary = result?.insights
    ? `Script: ${result.insights.scriptType ?? "Unknown"} | Period: ${result.insights.estimatedPeriod ?? "Unknown"}`
    : "";
  const preprocessingStages = Array.isArray(result?.preprocessingStages)
    ? result?.preprocessingStages
    : [];
  const stageMap = preprocessingStages.reduce<Record<string, { imageBase64: string; mimeType: string }>>(
    (acc, stage) => {
      acc[stage.stage] = { imageBase64: stage.imageBase64, mimeType: stage.mimeType };
      return acc;
    },
    {},
  );
  const requestedStages = [
    { key: "contrast_sharpened", label: "Contrast + Sharpened" },
    { key: "otsu", label: "Otsu" },
    { key: "adaptive_gaussian", label: "Adaptive Gaussian" },
    { key: "adaptive_mean", label: "Adaptive Mean" },
    { key: "normalized", label: "Normalized" },
  ];
  const featuredImages = [
    preview ? { label: "Input", src: preview } : null,
    ...requestedStages.map((stage) => {
      const match =
        stage.key === "contrast_sharpened"
          ? stageMap.sharpened || stageMap.contrast
          : stageMap[stage.key];
      if (!match) return null;
      return {
        label: stage.label,
        src: `data:${match.mimeType};base64,${match.imageBase64}`,
      };
    }),
  ].filter(Boolean) as Array<{ label: string; src: string }>;
  const hasImageContent = featuredImages.length > 0;
  const hasTextContent = Boolean(
    ocrPanelText ||
      restoredPanelText ||
      translationPanelText ||
      result?.insights,
  );
  const showHighlights = hasImageContent || hasTextContent;

  return (
    <DashboardLayout activeSection="restoration">
      <header className="dash-top relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-[#2b1b0e]/70 via-[#141010]/90 to-[#080607] p-6 shadow-[0_20px_80px_rgba(212,175,55,0.18)]">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-6 bottom-0 h-24 w-24 rounded-full bg-amber-300/10 blur-2xl pointer-events-none" />
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-serif uppercase tracking-[0.2em] text-primary">
            <Sparkles className="h-3 w-3" />
            Restoration Lab
          </div>
          <h1 className="dash-title text-4xl md:text-5xl font-display tracking-tight mt-4">
            Sanskrit Manuscript Restoration System
          </h1>
          <p className="dash-subtitle text-base md:text-lg max-w-3xl">
            A ceremonial command deck for restoring ancient wisdom with AI-guided
            enhancement, reconstruction, and interpretation.
          </p>
        </div>
        <Button
          variant="outline"
          className="relative z-10 border-primary/40 text-primary hover:bg-primary hover:text-primary-foreground"
          onClick={handleNewSession}
        >
          New Session
        </Button>
      </header>

      <div className="dash-grid" key={sessionKey}>
          <section className="dash-card dash-upload">
            <h3>Upload Sanctum</h3>
            {!preview ? (
              <div
                className={`relative flex flex-col items-center justify-center p-12 border-2 border-dashed rounded-2xl transition-all ${
                  dragActive
                    ? "border-primary bg-primary/10"
                    : "border-primary/30 hover:border-primary/60 hover:bg-primary/5"
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleChange}
                />
                <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mb-6 shadow-inner">
                  <UploadCloud className="w-10 h-10 text-primary" />
                </div>
                <h3 className="text-3xl font-serif text-foreground mb-2">Place Manuscript</h3>
                <p className="text-muted-foreground text-center mb-6 text-base">
                  Drag and drop an image of a Sanskrit text, or click to browse.
                  <br />
                  <span className="text-sm opacity-70">Supports JPG, PNG, WEBP</span>
                </p>
                <Button
                  variant="outline"
                  className="border-primary/50 text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                >
                  Select Image
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <div className="relative w-full max-w-md mb-6 rounded-md overflow-hidden border border-primary/30 shadow-xl group bg-muted/20">
                  <img
                    src={preview}
                    alt="Manuscript preview"
                    className="w-full h-auto max-h-[60vh] object-contain sepia-[0.3]"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setFile(null);
                        setPreview(null);
                        setProcessError(null);
                      }}
                      className="backdrop-blur-md bg-background/80"
                    >
                      Remove Image
                    </Button>
                  </div>
                </div>

                {processMutation.isPending ? (
                  <div className="w-full max-w-md space-y-6 animate-in fade-in zoom-in duration-500">
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm font-serif">
                        <span className="text-primary">{PROCESSING_STEPS[processingStep]}</span>
                        <span className="text-muted-foreground">
                          {Math.round(((processingStep + 1) / PROCESSING_STEPS.length) * 100)}%
                        </span>
                      </div>
                      <Progress
                        value={((processingStep + 1) / PROCESSING_STEPS.length) * 100}
                        className="h-1"
                      />
                    </div>
                    <p className="text-center text-xs text-muted-foreground animate-pulse">
                      Consulting the artificial scholars...
                    </p>
                  </div>
                ) : (
                  <Button
                    size="lg"
                    className="w-full max-w-md text-lg h-14 font-serif tracking-wide shadow-[0_0_20px_rgba(212,175,55,0.2)] hover:shadow-[0_0_30px_rgba(212,175,55,0.4)] transition-all"
                    onClick={handleProcess}
                  >
                    <BookOpen className="w-5 h-5 mr-3" />
                    Restore Manuscript
                  </Button>
                )}
                {processError && (
                  <p className="mt-4 w-full max-w-md rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    {processError}
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="dash-card dash-workflow">
            <h3>Restoration Workflow</h3>
            <div className="dash-timeline">
              {PROCESSING_STEPS.map((step, index) => (
                <div
                  key={step}
                  className={`dash-step ${
                    processMutation.isPending && index === processingStep ? "active" : ""
                  }`}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </section>

          {showHighlights && (
            <section className="dash-card" style={{ gridColumn: "1 / -1" }}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3>Restoration Highlights</h3>
                <div className="flex flex-wrap items-center gap-2">
                  {hasReconstruction && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-primary/30 text-primary hover:bg-primary/10"
                      onClick={() => setShowReconstruction((prev) => !prev)}
                    >
                      {showReconstruction ? "Hide AI Reconstruction" : "Show AI Reconstruction"}
                      <ChevronDown className={`ml-2 h-4 w-4 transition-transform ${showReconstruction ? "rotate-180" : ""}`} />
                    </Button>
                  )}
                  {hasImageContent && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-primary/30 text-primary hover:bg-primary/10"
                      onClick={() => setShowImages((prev) => !prev)}
                    >
                      {showImages ? "Hide Images" : "Show Images"}
                      <ChevronDown className={`ml-2 h-4 w-4 transition-transform ${showImages ? "rotate-180" : ""}`} />
                    </Button>
                  )}
                </div>
              </div>
              {/* Images row */}
              {showImages && hasImageContent && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 pt-4">
                  {featuredImages.map((image) => (
                    <div
                      key={image.label}
                      className="rounded-lg overflow-hidden border border-primary/20 bg-black/20 shadow-[0_0_18px_rgba(212,175,55,0.12)]"
                    >
                      <div className="px-3 py-2 text-xs font-serif uppercase tracking-wide text-primary/80 bg-primary/10">
                        {image.label}
                      </div>
                      <img
                        src={image.src}
                        alt={`${image.label} output`}
                        className="w-full h-48 object-contain bg-black/40"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* OCR Sanskrit + Translation side by side */}
              {(ocrPanelText || translationPanelText) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                  {ocrPanelText && (
                    <div className="dash-panel border-primary/20 flex flex-col">
                      <h3>OCR Sanskrit</h3>
                      <p className="text-base md:text-lg text-muted-foreground whitespace-pre-wrap max-h-60 overflow-auto flex-1">
                        {ocrPanelText}
                      </p>
                    </div>
                  )}
                  {translationPanelText && (
                    <div className="dash-panel border-primary/20 flex flex-col">
                      <h3>Translation</h3>
                      <p className="text-base md:text-lg text-muted-foreground whitespace-pre-wrap max-h-60 overflow-auto flex-1">
                        {translationPanelText}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* AI Reconstruction — full width, fully expanded */}
              {showReconstruction && restoredPanelText && (
                <div className="dash-panel border-primary/20 mt-4">
                  <h3>AI Reconstruction</h3>
                  <p className="text-base md:text-lg text-muted-foreground whitespace-pre-wrap">
                    {restoredPanelText}
                  </p>
                </div>
              )}

              {/* Historical Insights — full width below */}
              {result?.insights && (
                <div className="dash-panel border-primary/20 mt-4">
                  <h3>Historical Insights</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-base md:text-lg text-muted-foreground">
                    <div className="space-y-3">
                      <div>
                        <span className="font-serif text-primary/80 block text-xs uppercase tracking-wider mb-1">Script</span>
                        <p>{result.insights.scriptType || "Unknown"}</p>
                      </div>
                      <div>
                        <span className="font-serif text-primary/80 block text-xs uppercase tracking-wider mb-1">Period</span>
                        <p>{result.insights.estimatedPeriod || "Unknown"}</p>
                      </div>
                      {result.insights.periodReasoning && (
                        <div>
                          <span className="font-serif text-primary/80 block text-xs uppercase tracking-wider mb-1">Period Reasoning</span>
                          <p className="whitespace-pre-wrap text-sm">
                            {result.insights.periodReasoning}
                          </p>
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="font-serif text-primary/80 block text-xs uppercase tracking-wider mb-1">Significance</span>
                      <p className="whitespace-pre-wrap">{result.insights.culturalSignificance || "—"}</p>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {historyErrorMessage && (
            <div className="dash-card dash-history border border-destructive/20 bg-destructive/10 text-sm text-destructive">
              Unable to load recent restorations: {historyErrorMessage}
            </div>
          )}

          <section className="dash-card" style={{ gridColumn: "1 / -1" }}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-2xl font-serif text-foreground">Video Vault</h3>
                <p className="text-muted-foreground text-base md:text-lg">
                  Archive narrated restorations, preview reels, and generate cinematic outputs.
                </p>
              </div>
              <Button
                size="lg"
                variant="outline"
                className="border-primary/40 text-primary hover:bg-primary/10"
                onClick={() => setLocation("/video")}
              >
                <Play className="w-5 h-5 mr-2" />
                Open Video Vault
              </Button>
            </div>
          </section>
      </div>
    </DashboardLayout>
  );
}
