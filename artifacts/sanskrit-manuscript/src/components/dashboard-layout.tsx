import type { ReactNode } from "react";
import { useState } from "react";
import { useLocation } from "wouter";
import { Sparkles, Layers, ScrollText, AudioWaveform, Film, PanelLeftClose, PanelLeftOpen } from "lucide-react";

const DASH_SECTIONS = {
  restoration: "/app",
  knowledge: "/knowledge-graphs",
  video: "/video",
  audio: "/audio",
  vault: "/vault",
} as const;

type DashSection = keyof typeof DASH_SECTIONS;

type DashboardLayoutProps = {
  activeSection: DashSection;
  children: ReactNode;
};

export default function DashboardLayout({ activeSection, children }: DashboardLayoutProps) {
  const [, setLocation] = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className={`dash-root ${collapsed ? "dash-root--collapsed" : ""}`}>
      <style>{`
        .dash-root {
          min-height: 100vh;
          background: radial-gradient(circle at 20% 20%, rgba(196,106,45,0.25), transparent 45%),
            radial-gradient(circle at 80% 10%, rgba(212,175,55,0.2), transparent 55%),
            linear-gradient(180deg, #160b08 0%, #140a08 45%, #120909 100%);
          color: #F8F1E4;
          position: relative;
        }

        .dash-sidebar {
          position: fixed;
          inset: 0 auto 0 0;
          width: 260px;
          padding: 36px 24px;
          border-right: 1px solid rgba(212,175,55,0.2);
          background: linear-gradient(180deg, rgba(18,18,18,0.92), rgba(18,18,18,0.65));
          backdrop-filter: blur(10px);
          overflow-y: auto;
          z-index: 5;
          transition: width 0.3s cubic-bezier(0.4,0,0.2,1), padding 0.3s cubic-bezier(0.4,0,0.2,1);
        }

        .dash-root--collapsed .dash-sidebar {
          width: 84px;
          padding: 28px 16px;
        }

        .dash-root--collapsed .dash-brand-title,
        .dash-root--collapsed .dash-brand-sub,
        .dash-root--collapsed .dash-nav span {
          opacity: 0;
          width: 0;
          overflow: hidden;
          white-space: nowrap;
          transition: opacity 0.2s ease, width 0.2s ease;
        }

        .dash-brand-title,
        .dash-brand-sub,
        .dash-nav span {
          opacity: 1;
          transition: opacity 0.2s ease 0.1s;
        }

        .dash-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 32px;
          cursor: pointer;
        }

        .dash-brand:hover .dash-brand-seal {
          box-shadow: 0 0 24px rgba(212,175,55,0.5);
          transform: scale(1.05);
        }

        .dash-brand-seal {
          width: 42px;
          height: 42px;
          min-width: 42px;
          border-radius: 50%;
          border: 1px solid rgba(212,175,55,0.5);
          display: grid;
          place-items: center;
          color: #D4AF37;
          font-family: 'Cinzel Decorative', serif;
          font-size: 16px;
          box-shadow: 0 0 16px rgba(212,175,55,0.3);
          transition: box-shadow 0.3s ease, transform 0.3s ease;
        }

        .dash-brand-title {
          font-family: 'Cinzel', serif;
          letter-spacing: 0.2em;
          font-size: 12px;
          text-transform: uppercase;
        }

        .dash-brand-sub {
          font-size: 11px;
          color: rgba(248,241,228,0.6);
          letter-spacing: 0.08em;
          text-transform: uppercase;
          margin-top: 4px;
        }

        .dash-collapse {
          margin-top: 8px;
          margin-bottom: 12px;
          display: flex;
          justify-content: flex-end;
        }

        .dash-root--collapsed .dash-collapse {
          justify-content: center;
        }

        .dash-collapse button {
          background: rgba(12,10,8,0.6);
          border: 1px solid rgba(212,175,55,0.2);
          color: rgba(248,241,228,0.8);
          border-radius: 10px;
          padding: 6px 8px;
          cursor: pointer;
          transition: background 0.2s ease, border-color 0.2s ease;
        }

        .dash-collapse button:hover {
          background: rgba(212,175,55,0.15);
          border-color: rgba(212,175,55,0.4);
        }

        .dash-nav {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .dash-nav button {
          background: transparent;
          border: 1px solid rgba(212,175,55,0.1);
          border-radius: 12px;
          padding: 12px 14px;
          color: rgba(248,241,228,0.8);
          display: flex;
          align-items: center;
          gap: 10px;
          font-family: 'Cinzel', serif;
          font-size: 12px;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          cursor: pointer;
          transition: background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
          white-space: nowrap;
          overflow: hidden;
        }

        .dash-root--collapsed .dash-nav button {
          justify-content: center;
          padding: 12px;
        }

        .dash-nav button:hover {
          background: rgba(212,175,55,0.08);
          border-color: rgba(212,175,55,0.3);
        }

        .dash-nav button.active {
          border-color: rgba(212,175,55,0.6);
          color: #F8F1E4;
          box-shadow: inset 0 0 18px rgba(212,175,55,0.15);
        }

        .dash-main {
          margin-left: 260px;
          padding: 40px 48px 60px;
          min-height: 100vh;
          transition: margin-left 0.3s cubic-bezier(0.4,0,0.2,1);
        }

        .dash-root--collapsed .dash-main {
          margin-left: 84px;
        }

        .dash-top {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 28px;
        }

        .dash-title {
          font-family: 'Cinzel Decorative', serif;
          font-size: clamp(28px, 3.5vw, 44px);
          line-height: 1.1;
        }

        .dash-subtitle {
          color: rgba(248,241,228,0.7);
          max-width: 520px;
          line-height: 1.6;
        }

        .dash-grid {
          display: grid;
          grid-template-columns: repeat(12, 1fr);
          gap: 18px;
        }

        .dash-card {
          background: rgba(18,18,18,0.7);
          border: 1px solid rgba(212,175,55,0.15);
          border-radius: 18px;
          padding: 20px;
          box-shadow: 0 20px 50px rgba(0,0,0,0.35);
        }

        .dash-card h3 {
          font-family: 'Cinzel', serif;
          letter-spacing: 0.2em;
          text-transform: uppercase;
          font-size: 12px;
          color: rgba(212,175,55,0.9);
          margin-bottom: 14px;
        }

        .dash-upload {
          grid-column: span 7;
        }

        .dash-workflow {
          grid-column: span 5;
        }

        .dash-compare {
          grid-column: span 7;
        }

        .dash-panels {
          grid-column: span 5;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .dash-panel {
          background: rgba(12,10,8,0.65);
          border: 1px solid rgba(248,241,228,0.08);
          border-radius: 14px;
          padding: 14px;
        }

        .dash-panel h4 {
          font-family: 'Cinzel', serif;
          font-size: 11px;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          margin-bottom: 8px;
          color: rgba(248,241,228,0.7);
        }

        .dash-slider {
          position: relative;
          height: 220px;
          border-radius: 14px;
          overflow: hidden;
          border: 1px solid rgba(212,175,55,0.2);
          background: linear-gradient(120deg, rgba(92,58,33,0.55), rgba(18,18,18,0.8));
        }

        .dash-slider-before,
        .dash-slider-after {
          position: absolute;
          inset: 0;
          background-size: cover;
          background-position: center;
        }

        .dash-slider-before {
          background-image: linear-gradient(120deg, rgba(92,58,33,0.7), rgba(18,18,18,0.9));
        }

        .dash-slider-after {
          background-image: linear-gradient(120deg, rgba(212,175,55,0.5), rgba(18,18,18,0.6));
          clip-path: inset(0 0 0 var(--reveal));
        }

        .dash-slider-labels {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          padding: 14px;
          font-family: 'Cinzel', serif;
          letter-spacing: 0.18em;
          font-size: 10px;
          text-transform: uppercase;
          color: rgba(248,241,228,0.75);
        }

        .dash-timeline {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .dash-step {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 12px;
          border-radius: 12px;
          border: 1px solid rgba(212,175,55,0.1);
          background: rgba(12,10,8,0.6);
          font-size: 13px;
        }

        .dash-step.active {
          border-color: rgba(212,175,55,0.5);
          box-shadow: inset 0 0 16px rgba(212,175,55,0.15);
        }

        .dash-history {
          grid-column: 1 / -1;
        }

        @media (max-width: 1100px) {
          .dash-sidebar {
            position: relative;
            width: 100%;
            height: auto;
            border-right: none;
            border-bottom: 1px solid rgba(212,175,55,0.2);
          }
          .dash-main {
            margin-left: 0;
            padding: 32px 24px 50px;
          }
          .dash-upload, .dash-workflow, .dash-compare, .dash-panels { grid-column: span 12; }
        }
      `}</style>

      <aside className="dash-sidebar">
        <div className="dash-brand" onClick={() => setLocation("/")}
          role="button" tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setLocation("/");
            }
          }}
        >
          <div className="dash-brand-seal">ॐ</div>
          <div>
            <div className="dash-brand-title">Restoration Studio</div>
            <div className="dash-brand-sub">Return to Landing</div>
          </div>
        </div>
        <div className="dash-collapse">
          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((prev) => !prev)}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>
        <nav className="dash-nav">
          <button
            className={activeSection === "restoration" ? "active" : ""}
            type="button"
            title="Restoration"
            onClick={() => setLocation(DASH_SECTIONS.restoration)}
          >
            <Sparkles className="w-4 h-4" />
            <span>Restoration</span>
          </button>
          <button
            className={activeSection === "knowledge" ? "active" : ""}
            type="button"
            title="Knowledge Graphs"
            onClick={() => setLocation(DASH_SECTIONS.knowledge)}
          >
            <Layers className="w-4 h-4" />
            <span>Knowledge Graphs</span>
          </button>
          <button
            className={activeSection === "video" ? "active" : ""}
            type="button"
            title="Video Studio"
            onClick={() => setLocation(DASH_SECTIONS.video)}
          >
            <Film className="w-4 h-4" />
            <span>Video Studio</span>
          </button>
          <button
            className={activeSection === "vault" ? "active" : ""}
            type="button"
            title="Manuscript Vault"
            onClick={() => setLocation(DASH_SECTIONS.vault)}
          >
            <ScrollText className="w-4 h-4" />
            <span>Manuscript Vault</span>
          </button>
          <button
            className={activeSection === "audio" ? "active" : ""}
            type="button"
            title="Audio Recitation"
            onClick={() => setLocation(DASH_SECTIONS.audio)}
          >
            <AudioWaveform className="w-4 h-4" />
            <span>Audio Recitation</span>
          </button>
        </nav>
      </aside>

      <main className="dash-main">{children}</main>
    </div>
  );
}
