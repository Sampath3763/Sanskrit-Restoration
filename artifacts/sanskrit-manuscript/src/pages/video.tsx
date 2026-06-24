import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Download, Play, Sparkles, Video } from "lucide-react";
import { useGenerateManuscriptVideo } from "@workspace/api-client-react";
import { useAppContext } from "../App";
import DashboardLayout from "@/components/dashboard-layout";

const API_BASE = import.meta.env.VITE_API_BASE_URL?.trim() || "";

async function forceDownload(url: string, filename: string) {
  const fullUrl = url.startsWith("/") ? `${API_BASE}${url}` : url;
  const resp = await fetch(fullUrl);
  if (!resp.ok) throw new Error(`Download failed: ${resp.status}`);
  const blob = await resp.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.style.display = "none";
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  }, 200);
}

export default function VideoPage() {
  const { result } = useAppContext();
  const [storedResult, setStoredResult] = useState<
    | { translation?: string; restoredText?: string; ocrExtractedText?: string; extractedText?: string }
    | null
  >(null);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const generateVideo = useGenerateManuscriptVideo();

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.sessionStorage.getItem("manuscriptResult");
      if (saved) {
        const parsed = JSON.parse(saved) as {
          translation?: string;
          restoredText?: string;
          ocrExtractedText?: string;
          extractedText?: string;
        };
        setStoredResult(parsed);
      }
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const resolveText = (value?: string) => {
    const trimmed = value?.trim() ?? "";
    if (!trimmed) return "";
    if (/Unable to parse structured response from Groq/i.test(trimmed)) return "";
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed) as {
          extractedText?: string;
          restoredText?: string;
          translation?: string;
          text?: string;
        } | string;
        if (typeof parsed === "string") return parsed.trim();
        return (
          parsed.translation?.trim() ||
          parsed.restoredText?.trim() ||
          parsed.extractedText?.trim() ||
          parsed.text?.trim() ||
          ""
        );
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  };

  const translationText =
    resolveText(result?.translation) ||
    resolveText(storedResult?.translation) ||
    resolveText(result?.restoredText) ||
    resolveText(storedResult?.restoredText) ||
    resolveText(result?.ocrExtractedText) ||
    resolveText(storedResult?.ocrExtractedText) ||
    resolveText(result?.extractedText) ||
    resolveText(storedResult?.extractedText) ||
    "";

  const handleGenerateVideo = async () => {
    if (!translationText) {
      setVideoError("Text input is required to generate a video.");
      return;
    }

    setVideoError(null);
    try {
      const res = await generateVideo.mutateAsync({
        data: {
          text: translationText,
          language: "en",
        },
      });

      let url = res.videoUrl;
      if (!url) {
        const binaryString = window.atob(res.videoBase64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes.buffer], { type: res.mimeType || "video/mp4" });
        url = URL.createObjectURL(blob);
      }

      if (videoUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(videoUrl);
      }
      setVideoUrl(url);
      window.setTimeout(() => {
        videoRef.current?.load();
      }, 0);
    } catch (error) {
      setVideoError(error instanceof Error ? error.message : "Video generation failed.");
    }
  };

  useEffect(() => {
    return () => {
      if (videoRef.current) {
        videoRef.current.pause();
      }
      if (videoUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  return (
    <DashboardLayout activeSection="video">
      <div className="max-w-6xl mx-auto w-full flex flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-display text-primary">Manuscript Video</h2>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <Card className="lg:col-span-2 dash-card shadow-xl border-primary/20">
            <CardHeader className="border-b border-primary/10 pb-4 bg-primary/5">
              <CardTitle className="font-display text-primary text-xl flex items-center gap-2">
                <Video className="w-5 h-5" />
                Video Brief
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <p className="text-sm text-foreground/80 font-serif">
                The video is generated from the English translation to create a narrated
                historical storyboard of the manuscript.
              </p>
              <div className="rounded-md border border-primary/20 bg-primary/5 p-4">
                <div className="text-xs uppercase tracking-wide text-foreground/70">English Brief</div>
                {translationText ? (
                  <p className="mt-2 max-h-48 overflow-y-auto text-sm text-foreground/90 font-serif whitespace-pre-wrap">
                    {translationText}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-foreground/60 font-serif">
                    Upload a manuscript to see the English translation.
                  </p>
                )}
              </div>
              <Button
                onClick={handleGenerateVideo}
                disabled={!translationText || generateVideo.isPending}
                className="w-full gap-2 font-serif"
              >
                {generateVideo.isPending ? (
                  <Sparkles className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                Generate Video
              </Button>
              {videoError && (
                <div className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                  {videoError}
                </div>
              )}
              {generateVideo.isPending && (
                <div className="rounded-md border border-primary/20 bg-primary/5 p-4">
                  <div className="flex items-center gap-2 text-sm font-serif text-primary">
                    <Sparkles className="w-4 h-4 animate-spin" />
                    Generating video... this can take a few minutes.
                  </div>
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-primary/10">
                    <div className="h-full w-1/3 animate-pulse rounded-full bg-primary/60" />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-3 dash-card shadow-xl border-primary/20 overflow-hidden">
            <CardHeader className="border-b border-primary/10 pb-4 bg-primary/5">
              <CardTitle className="font-display text-primary text-xl">Preview</CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              {!videoUrl && (
                <div className="rounded-lg border border-dashed border-primary/20 bg-muted/20 p-8 text-center text-sm text-foreground/70 font-serif">
                  Generate a video to preview it here.
                </div>
              )}
              {videoUrl && (
                <div className="space-y-4">
                  <div className="rounded-lg overflow-hidden border border-primary/20 bg-black/10">
                    <video
                      ref={videoRef}
                      controls
                      disablePictureInPicture
                      disableRemotePlayback
                      controlsList="noplaybackrate noremoteplayback"
                      playsInline
                      src={videoUrl}
                      className="w-full max-h-[70vh] object-contain"
                      onLoadedMetadata={() => setVideoError(null)}
                      onError={() => {
                        setVideoError(
                          "The video was generated, but this browser could not load the returned MP4 preview.",
                        );
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        forceDownload(videoUrl, "manuscript-video.mp4")
                          .catch(() => setVideoError("Failed to download video file."));
                      }}
                      className="inline-flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm font-serif text-primary transition-all hover:bg-primary/15 hover:border-primary/50 shadow-sm"
                    >
                      <Download className="w-4 h-4" />
                      Download Video
                    </button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
