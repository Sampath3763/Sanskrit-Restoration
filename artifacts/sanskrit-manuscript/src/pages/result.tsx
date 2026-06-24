import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useAppContext } from "../App";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useGenerateAudio } from "@workspace/api-client-react";
import { ArrowLeft, Play, Pause, Languages, Book, Clock, Volume2, Sparkles, AlertCircle, Scan, PanelRightOpen, ChevronDown } from "lucide-react";

export default function Result() {
  const [, setLocation] = useLocation();
  const { result, imageSrc } = useAppContext();
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  
  const generateAudio = useGenerateAudio();

  useEffect(() => {
    if (!result) {
      setLocation("/");
    }
  }, [result, setLocation]);

  const handlePlayTTS = async () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    if (audioUrl && audioRef.current) {
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch {
        // play interrupted, ignore
      }
      return;
    }

    if (!result) return;

    try {
      const res = await generateAudio.mutateAsync({
        data: {
          text: result.translation,
          language: "english"
        }
      });

      if (res.audioUrl) {
        const audio = new Audio();
        audio.src = res.audioUrl;
        audio.onended = () => setIsPlaying(false);
        audioRef.current = audio;

        try {
          await audio.play();
          setAudioUrl(res.audioUrl);
          setIsPlaying(true);
        } catch {
          // play interrupted, ignore
        }
        return;
      }

      const binaryString = window.atob(res.audioBase64);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes.buffer], { type: res.mimeType || "audio/mpeg" });
      const url = URL.createObjectURL(blob);

      const audio = new Audio();
      audio.src = url;
      audio.onended = () => setIsPlaying(false);
      audioRef.current = audio;

      try {
        await audio.play();
        setAudioUrl(url);
        setIsPlaying(true);
      } catch {
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error("Failed to generate audio:", error);
    }
  };


  // Cleanup audio on unmount only
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrl) {
        if (audioUrl.startsWith("blob:")) {
          URL.revokeObjectURL(audioUrl);
        }
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!result) return null;

  // Highlight reconstructed regions in the text
  const renderRestoredText = () => {
    let text = result.restoredText;
    const regions = result.damagedRegions || [];
    
    // Basic approach: replace regions with highlighted versions
    // For a real app, this would need a more sophisticated diff/match
    let elements: React.ReactNode[] = [];
    let currentIdx = 0;
    
    // Sort regions by length descending to match largest first
    const sortedRegions = [...regions].sort((a, b) => b.length - a.length);
    
    let remainingText = text;
    let parts: {text: string, isRestored: boolean}[] = [];
    
    // Extremely simplified highlighter that just looks for exact matches
    // In a real system, the API should return offset/length indices
    if (regions.length === 0) {
      return <span className="font-serif leading-relaxed text-lg text-card-foreground">{text}</span>;
    }

    // Since we don't have perfect indices, let's just highlight any text that matches a damagedRegion
    // Using a simple regex to replace
    const escapeRegExp = (string: string) => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regexPattern = new RegExp(`(${sortedRegions.map(escapeRegExp).join('|')})`, 'g');
    
    const tokens = text.split(regexPattern);
    
    return (
      <div className="font-serif leading-relaxed text-lg text-card-foreground whitespace-pre-wrap">
        {tokens.map((token, i) => {
          const isRestored = sortedRegions.includes(token);
          if (isRestored) {
            return (
              <span key={i} className="text-white bg-amber-600 rounded px-1 border-b border-amber-300 relative group">
                {token}
                <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-background text-foreground text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-lg">
                  Reconstructed
                </span>
              </span>
            );
          }
          return <span key={i}>{token}</span>;
        })}
      </div>
    );
  };

  const renderRestoredDiff = () => {
    const ocrText = result.ocrExtractedText ?? "";
    const restoredText = result.restoredText ?? "";
    if (!ocrText.trim() || !restoredText.trim()) {
      return (
        <span className="font-serif leading-relaxed text-lg text-card-foreground whitespace-pre-wrap">
          {restoredText}
        </span>
      );
    }

    const tokenize = (text: string) => text.split(/\s+/).filter(Boolean);
    const a = tokenize(ocrText);
    const b = tokenize(restoredText);

    const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
      Array.from({ length: b.length + 1 }, () => 0),
    );

    for (let i = a.length - 1; i >= 0; i -= 1) {
      for (let j = b.length - 1; j >= 0; j -= 1) {
        if (a[i] === b[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    const tokens: Array<{ text: string; changed: boolean }> = [];
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        tokens.push({ text: b[j], changed: false });
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        i += 1;
      } else {
        tokens.push({ text: b[j], changed: true });
        j += 1;
      }
    }

    while (j < b.length) {
      tokens.push({ text: b[j], changed: true });
      j += 1;
    }

    return (
      <div className="font-serif leading-relaxed text-lg text-card-foreground whitespace-pre-wrap">
        {tokens.map((token, idx) => (
          <span
            key={`${token.text}-${idx}`}
            className={token.changed ? "text-white bg-amber-600 border-b border-amber-300 rounded px-1" : ""}
          >
            {token.text}{" "}
          </span>
        ))}
      </div>
    );
  };

  const rawOcrText = result.ocrExtractedText ?? "";
  const ocrTrimmed = rawOcrText.trim();
  const ocrIsOnlyAsterisks = ocrTrimmed.length > 0 && /^[*\s]+$/.test(ocrTrimmed);
  const ocrDisplayText = !ocrTrimmed || ocrIsOnlyAsterisks
    ? (result.extractedText ?? "")
    : rawOcrText;

  const processingSteps = [
    {
      label: "Preprocessing (Sanskrit OCR)",
      status: result.preprocessedImageBase64 ? "success" : "pending",
      detail: result.preprocessedImageBase64
        ? "Preprocessed image ready"
        : "No preprocessed image returned",
    },
    {
      label: "OCR Extraction",
      status: result.ocrExtractedText?.trim() ? "success" : "pending",
      detail: result.ocrExtractedText?.trim()
        ? "OCR text extracted"
        : "OCR text missing",
    },
    {
      label: "Reconstruction (Groq)",
      status: result.restoredText?.trim() ? "success" : "pending",
      detail: result.damagedRegions?.length
        ? `${result.damagedRegions.length} restored regions`
        : "No restored regions returned",
    },
    {
      label: "Translation",
      status: result.translation?.trim() ? "success" : "pending",
      detail: result.translation?.trim()
        ? "English translation ready"
        : "Translation missing",
    },
    {
      label: "Historical Insights",
      status: result.insights?.scriptType ? "success" : "pending",
      detail: result.insights?.scriptType
        ? `Script: ${result.insights.scriptType}`
        : "Insights missing",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col py-8 px-4 md:px-8 max-w-7xl mx-auto w-full">
      <header className="flex justify-between items-center mb-8 animate-in fade-in slide-in-from-top-4 duration-700">
        <Button 
          variant="ghost" 
          onClick={() => setLocation("/")}
          className="text-muted-foreground hover:text-foreground font-serif"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Process Another
        </Button>
        <h2 className="text-2xl font-display text-primary">Restoration Results</h2>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" className="font-serif gap-2">
              <PanelRightOpen className="w-4 h-4" />
              Processing Log
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Processing Timeline</SheetTitle>
              <SheetDescription>
                See how preprocessing, OCR, and reconstruction were generated.
              </SheetDescription>
            </SheetHeader>

            <div className="mt-6 space-y-4">
              {processingSteps.map((step) => (
                <div key={step.label} className="border border-border rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-foreground">
                      {step.label}
                    </span>
                    <span
                      className={
                        step.status === "success"
                          ? "text-xs px-2 py-1 rounded-full bg-emerald-100 text-emerald-700"
                          : "text-xs px-2 py-1 rounded-full bg-amber-100 text-amber-700"
                      }
                    >
                      {step.status === "success" ? "Done" : "Pending"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>

            {result.preprocessedImageBase64 && result.preprocessedMimeType && (
              <div className="mt-6">
                <h4 className="text-sm font-semibold text-foreground mb-2">Preprocessed Preview</h4>
                <div className="rounded-lg overflow-hidden border border-border">
                  <img
                    src={`data:${result.preprocessedMimeType};base64,${result.preprocessedImageBase64}`}
                    alt="Preprocessed OCR"
                    className="w-full object-cover"
                  />
                </div>
              </div>
            )}

            {result.preprocessingStages && result.preprocessingStages.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-semibold text-foreground mb-2">Preprocessing Stages</h4>
                <div className="grid grid-cols-2 gap-3">
                  {result.preprocessingStages.map((stage) => (
                    <div key={stage.stage} className="rounded-lg overflow-hidden border border-border">
                      <div className="px-3 py-2 text-xs font-semibold text-muted-foreground bg-muted/60">
                        {stage.stage.replace(/_/g, " ")}
                      </div>
                      <img
                        src={`data:${stage.mimeType};base64,${stage.imageBase64}`}
                        alt={`Preprocessing stage ${stage.stage}`}
                        className="w-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </SheetContent>
        </Sheet>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Image & Insights */}
        <div className="lg:col-span-4 flex flex-col gap-6 animate-in fade-in slide-in-from-left-8 duration-700 delay-150 fill-mode-both">
          
          {imageSrc && (
            <Card className="bg-card overflow-hidden shadow-xl border-primary/20">
              <div className="relative w-full bg-muted/20">
                <img
                  src={imageSrc}
                  alt="Original Manuscript"
                  className="w-full h-auto max-h-[70vh] object-contain sepia-[0.4]"
                />
                <div className="absolute top-3 left-3 bg-background/80 backdrop-blur-md px-3 py-1 text-xs font-serif rounded-sm border border-primary/30 text-primary">
                  Original Source
                </div>
              </div>
            </Card>
          )}



          <Card className="bg-card shadow-xl border-primary/20">
            <CardHeader className="pb-3">
              <CardTitle className="font-display text-primary flex items-center gap-2 text-xl">
                <Sparkles className="w-5 h-5" />
                Historical Insights
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 text-sm">
              <div>
                <h4 className="text-muted-foreground flex items-center gap-2 mb-1 uppercase tracking-wider text-[10px] font-bold">
                  <Languages className="w-3 h-3" /> Script Type
                </h4>
                <p className="font-serif text-card-foreground text-base">{result.insights.scriptType}</p>
              </div>
              
              <Separator className="bg-primary/10" />
              
              <div>
                <h4 className="text-muted-foreground flex items-center gap-2 mb-1 uppercase tracking-wider text-[10px] font-bold">
                  <Clock className="w-3 h-3" /> Estimated Period
                </h4>
                <p className="font-serif text-card-foreground text-base">{result.insights.estimatedPeriod}</p>
                <p className="text-muted-foreground/80 mt-1 italic leading-relaxed text-xs">
                  {result.insights.periodReasoning}
                </p>
              </div>

              <Separator className="bg-primary/10" />

              <div>
                <h4 className="text-muted-foreground flex items-center gap-2 mb-1 uppercase tracking-wider text-[10px] font-bold">
                  <Book className="w-3 h-3" /> Cultural Significance
                </h4>
                <p className="font-serif text-card-foreground leading-relaxed">
                  {result.insights.culturalSignificance}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Texts & Audio */}
        <div className="lg:col-span-8 flex flex-col gap-6 animate-in fade-in slide-in-from-right-8 duration-700 delay-300 fill-mode-both">

          {/* Gemini OCR Extraction */}
          {ocrDisplayText && ocrDisplayText.trim() !== "" && (
            <details className="group bg-card shadow-xl border border-primary/20 rounded-lg overflow-hidden">
              <summary className="list-none cursor-pointer">
                <div className="relative">
                  <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                    <Scan className="w-32 h-32" />
                  </div>
                  <div className="border-b border-primary/10 pb-4 bg-amber-50/50 dark:bg-amber-950/20 px-6 pt-6">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <Scan className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                        <span className="font-display text-amber-700 dark:text-amber-400 text-xl">
                          AI OCR Extraction
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-serif text-amber-700/70 dark:text-amber-400/70">
                        <span className="px-2 py-1 rounded-sm bg-amber-100 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800">
                          Raw OCR
                        </span>
                        <span className="text-amber-700/70 dark:text-amber-400/70">
                          Click to open
                        </span>
                        <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                      </div>
                    </div>
                  </div>
                </div>
              </summary>
              <div className="p-6">
                <p className="font-serif leading-relaxed text-lg text-card-foreground whitespace-pre-wrap">
                  {ocrDisplayText}
                </p>
              </div>
            </details>
          )}

          <Card className="bg-card shadow-xl border-primary/20 overflow-hidden relative"> 
            <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
              <Book className="w-32 h-32" />
            </div>
            <CardHeader className="border-b border-primary/10 pb-4 bg-primary/5">
              <div className="flex justify-between items-center">
                <CardTitle className="font-display text-primary text-xl">Sanskrit Reconstruction</CardTitle>
                <div className="flex items-center gap-2 text-xs font-serif text-muted-foreground">
                  <span className="w-3 h-3 rounded-full bg-primary/20 border border-primary/50 block"></span>
                  Reconstructed sections highlighted
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {renderRestoredText()}
            </CardContent>
          </Card>

          <details className="group bg-card shadow-xl border border-primary/20 rounded-lg overflow-hidden">
            <summary className="list-none cursor-pointer">
              <div className="border-b border-primary/10 pb-4 bg-emerald-50/50 dark:bg-emerald-950/20 px-6 pt-6">
                <div className="flex justify-between items-center">
                  <span className="font-display text-emerald-700 dark:text-emerald-300 text-xl">
                    Reconstruction vs OCR
                  </span>
                  <div className="flex items-center gap-2 text-xs font-serif text-emerald-700/70 dark:text-emerald-400/70">
                    <span className="px-2 py-1 rounded-sm bg-emerald-100 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800">
                      Highlighted = Reconstructed
                    </span>
                    <span className="text-emerald-700/70 dark:text-emerald-400/70">
                      Click to open
                    </span>
                    <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                  </div>
                </div>
              </div>
            </summary>
            <div className="p-6">
              {renderRestoredDiff()}
            </div>
          </details>

          <Card className="bg-card shadow-xl border-primary/20">
            <CardHeader className="border-b border-primary/10 pb-4 bg-primary/5 flex flex-row items-center justify-between">
              <CardTitle className="font-display text-primary text-xl">English Translation</CardTitle>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={handlePlayTTS}
                disabled={generateAudio.isPending}
                className="border-primary/30 hover:bg-primary/10 text-primary transition-all shadow-sm"
              >
                {generateAudio.isPending ? (
                  <Sparkles className="w-4 h-4 mr-2 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4 mr-2" />
                ) : (
                  <Play className="w-4 h-4 mr-2" />
                )}
                {isPlaying ? "Pause Recitation" : "Listen to Translation"}
              </Button>
            </CardHeader>
            <CardContent className="p-6">
              <p className="font-serif leading-relaxed text-lg text-card-foreground whitespace-pre-wrap">
                {result.translation}
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card shadow-xl border-primary/20 overflow-hidden">
            <CardHeader className="border-b border-primary/10 pb-4 bg-primary/5 flex flex-row items-center justify-between">
              <CardTitle className="font-display text-primary text-xl">Manuscript Video</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLocation("/video")}
                className="border-primary/30 hover:bg-primary/10 text-primary transition-all shadow-sm"
              >
                <Play className="w-4 h-4 mr-2" />
                Open Video Studio
              </Button>
            </CardHeader>
            <CardContent className="p-6">
              <p className="text-sm text-muted-foreground font-serif">
                Generate and preview a narrated video on a dedicated page without cluttering the results view.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card/50 border-dashed border-primary/20">
            <CardContent className="p-4 flex items-center gap-4 text-sm text-muted-foreground font-serif">
              <AlertCircle className="w-5 h-5 text-primary/70 flex-shrink-0" />
              <p>
                The reconstructions provided by the AI are probabilistic estimates based on linguistic context, historical corpora, and metrical analysis. They should be reviewed by a domain expert for scholarly publication.
              </p>
            </CardContent>
          </Card>

        </div>

      </div>
    </div>
  );
}
