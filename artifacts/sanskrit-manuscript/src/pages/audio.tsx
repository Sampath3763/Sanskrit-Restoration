import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Download, Pause, Play, Sparkles, Volume2, Square, Globe } from "lucide-react";
import { useGenerateAudio } from "@workspace/api-client-react";
import { useAppContext } from "../App";
import DashboardLayout from "@/components/dashboard-layout";

const API_BASE = import.meta.env.VITE_API_BASE_URL?.trim() || "";

async function forceDownload(url: string, filename: string) {
  // Resolve relative server URLs to full URL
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
  // Small delay before cleanup to ensure download triggers
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  }, 200);
}

const LANGUAGES = [
  { key: "english", label: "English", flag: "🇬🇧" },
  { key: "hindi", label: "Hindi", flag: "🇮🇳" },
  { key: "telugu", label: "Telugu", flag: "🇮🇳" },
] as const;

type LanguageKey = (typeof LANGUAGES)[number]["key"];

export default function AudioPage() {
  const { result } = useAppContext();
  const [storedResult, setStoredResult] = useState<
    | { translation?: string; restoredText?: string; ocrExtractedText?: string; extractedText?: string }
    | null
  >(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageKey>("english");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const generateAudio = useGenerateAudio();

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

  const handleLanguageChange = (lang: LanguageKey) => {
    if (lang === selectedLanguage) return;
    // Reset audio state when language changes
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (audioUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioUrl(null);
    setIsPlaying(false);
    setAudioError(null);
    setSelectedLanguage(lang);
  };

  const handlePlay = async () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    if (audioUrl && audioRef.current) {
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch (error) {
        setAudioError(error instanceof Error ? error.message : "Audio playback failed.");
      }
      return;
    }

    if (!translationText) {
      setAudioError("Text input is required to generate audio.");
      return;
    }

    setAudioError(null);
    try {
      const res = await generateAudio.mutateAsync({
        data: {
          text: translationText,
          language: selectedLanguage,
        },
      });

      if (res.audioUrl) {
        if (audioUrl?.startsWith("blob:")) {
          URL.revokeObjectURL(audioUrl);
        }

        const audio = new Audio();
        audio.src = res.audioUrl;
        audio.onended = () => setIsPlaying(false);
        audio.onpause = () => setIsPlaying(false);
        audio.onerror = () => {
          setAudioError("The generated audio could not be played by this browser.");
          setIsPlaying(false);
        };
        audioRef.current = audio;

        try {
          await audio.play();
        } catch (error) {
          setAudioError(error instanceof Error ? error.message : "Audio playback failed.");
          return;
        }
        setAudioUrl(res.audioUrl);
        setIsPlaying(true);
        return;
      }

      const binaryString = window.atob(res.audioBase64);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes.buffer], { type: res.mimeType || "audio/mpeg" });
      const url = URL.createObjectURL(blob);

      if (audioUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(audioUrl);
      }

      const audio = new Audio();
      audio.src = url;
      audio.onended = () => setIsPlaying(false);
      audio.onpause = () => setIsPlaying(false);
      audio.onerror = () => {
        setAudioError("The generated audio could not be played by this browser.");
        setIsPlaying(false);
      };
      audioRef.current = audio;

      try {
        await audio.play();
      } catch (error) {
        setAudioError(error instanceof Error ? error.message : "Audio playback failed.");
        return;
      }
      setAudioUrl(url);
      setIsPlaying(true);
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Audio generation failed.");
    }
  };

  const handleStop = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (audioUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  return (
    <DashboardLayout activeSection="audio">
      <div className="max-w-5xl mx-auto w-full flex flex-col gap-6">
        <header className="flex items-center justify-between">
          <h2 className="text-2xl font-display text-primary flex items-center gap-2">
            <Volume2 className="w-5 h-5" />
            Audio Recitation
          </h2>
        </header>

        <Card className="dash-card shadow-xl border-primary/20">
          <CardHeader className="border-b border-primary/10 pb-4 bg-primary/5">
            <CardTitle className="font-display text-primary text-xl">Recitation Control</CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <p className="text-sm text-foreground/80 font-serif">
              Generate sacred audio narration from the latest translation. Select a language below.
            </p>

            {/* Language Selector */}
            <div className="rounded-md border border-primary/10 bg-primary/5 p-4">
              <div className="text-xs uppercase tracking-wide text-foreground/70 mb-3 flex items-center gap-2">
                <Globe className="w-3 h-3" />
                Language
              </div>
              <div className="flex flex-wrap gap-2">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.key}
                    type="button"
                    onClick={() => handleLanguageChange(lang.key)}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-serif transition-all border ${
                      selectedLanguage === lang.key
                        ? "border-primary bg-primary/20 text-primary shadow-[inset_0_0_12px_rgba(212,175,55,0.15)]"
                        : "border-primary/20 text-foreground/70 hover:border-primary/40 hover:bg-primary/5"
                    }`}
                  >
                    <span>{lang.flag}</span>
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-md border border-primary/10 bg-primary/5 p-4">
              <div className="text-xs uppercase tracking-wide text-foreground/70 mb-2">
                Translation Input
              </div>
              <p className="font-serif text-sm text-foreground leading-relaxed line-clamp-6">
                {translationText || "No translation loaded yet."}
              </p>
            </div>
            {audioUrl && (
              <div className="rounded-md border border-primary/10 bg-primary/5 p-4 space-y-3">
                <div className="text-xs uppercase tracking-wide text-foreground/70">Audio Preview</div>
                <audio
                  controls
                  src={audioUrl}
                  className="w-full"
                  onError={() => {
                    setAudioError("The generated audio could not be played by this browser.");
                  }}
                />
                <div className="flex items-center justify-between">
                  <span className="text-xs text-foreground/50 font-serif">
                    Language: {LANGUAGES.find((l) => l.key === selectedLanguage)?.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      forceDownload(audioUrl, `manuscript-audio-${selectedLanguage}.mp3`)
                        .catch(() => setAudioError("Failed to download audio file."));
                    }}
                    className="inline-flex items-center gap-2 rounded-md border border-primary/30 px-3 py-2 text-xs font-serif text-primary transition-all hover:bg-primary/10"
                  >
                    <Download className="w-3 h-3" />
                    Download MP3
                  </button>
                </div>
              </div>
            )}
            {!audioUrl && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Button
                  onClick={handlePlay}
                  disabled={!translationText || generateAudio.isPending}
                  className="w-full gap-2 font-serif"
                >
                  {generateAudio.isPending ? (
                    <Sparkles className="w-4 h-4 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  {isPlaying ? "Pause" : "Generate & Play"}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleStop}
                  disabled={!audioUrl && !isPlaying}
                  className="w-full gap-2 font-serif"
                >
                  <Square className="w-4 h-4" />
                  Stop
                </Button>
              </div>
            )}
            {audioError && (
              <div className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                {audioError}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
