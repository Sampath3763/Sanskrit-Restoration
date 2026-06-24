import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import LandingPage from "@/pages/home";
import AppPage from "@/pages/app";
import Result from "@/pages/result";
import VideoPage from "@/pages/video";
import KnowledgeGraphsPage from "@/pages/knowledge-graphs";
import AudioPage from "@/pages/audio";
import VaultPage from "@/pages/vault";
import { createContext, useState, useContext } from "react";
import type { ManuscriptResult } from "@workspace/api-client-react";

const queryClient = new QueryClient();

interface AppContextType {
  result: ManuscriptResult | null;
  setResult: (result: ManuscriptResult | null) => void;
  imageSrc: string | null;
  setImageSrc: (src: string | null) => void;
}

export const AppContext = createContext<AppContextType | null>(null);

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("Missing AppContext");
  return ctx;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/app" component={AppPage} />
      <Route path="/knowledge-graphs" component={KnowledgeGraphsPage} />
      <Route path="/result" component={Result} />
      <Route path="/video" component={VideoPage} />
      <Route path="/audio" component={AudioPage} />
      <Route path="/vault" component={VaultPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [result, setResultState] = useState<ManuscriptResult | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const saved = window.sessionStorage.getItem("manuscriptResult");
      return saved ? (JSON.parse(saved) as ManuscriptResult) : null;
    } catch {
      return null;
    }
  });
  const [imageSrc, setImageSrcState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.sessionStorage.getItem("manuscriptImageSrc");
    } catch {
      return null;
    }
  });

  const setResult = (next: ManuscriptResult | null) => {
    setResultState(next);
    if (typeof window === "undefined") return;
    try {
      if (next) {
        window.sessionStorage.setItem("manuscriptResult", JSON.stringify(next));
      } else {
        window.sessionStorage.removeItem("manuscriptResult");
      }
    } catch {
      // Ignore storage errors (private mode, quota, etc.)
    }
  };

  const setImageSrc = (next: string | null) => {
    setImageSrcState(next);
    if (typeof window === "undefined") return;
    try {
      if (next) {
        window.sessionStorage.setItem("manuscriptImageSrc", next);
      } else {
        window.sessionStorage.removeItem("manuscriptImageSrc");
      }
    } catch {
      // Ignore storage errors (private mode, quota, etc.)
    }
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppContext.Provider value={{ result, setResult, imageSrc, setImageSrc }}>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
        </AppContext.Provider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
