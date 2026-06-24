import { useEffect } from "react";
import { Link } from "wouter";

export default function LandingPage() {
  useEffect(() => {
    document.title = "संस्कृत Restore — AI Manuscript Restoration";
  }, []);

  const featureCards: Array<{ title: string; body: string }> = [
    {
      title: "Manuscript Image Enhancement",
      body:
        "Re-light brittle palm leaves with layered restoration that reveals hidden ink and texture.",
    },
    {
      title: "Sanskrit OCR Extraction",
      body:
        "Decode Devanagari and Grantha scripts with contextual OCR trained on sacred forms.",
    },
    {
      title: "Context-Aware Reconstruction",
      body:
        "Reweave lost verses using semantic embeddings and cross-manuscript lineage.",
    },
    {
      title: "Translation & Insights",
      body:
        "Deliver scholarly translations, interpretive notes, and lineage summaries.",
    },
    {
      title: "Audio & Speech Generation",
      body: "Transform restored verses into guided recitation with sacred cadence.",
    },
    {
      title: "Video Generation",
      body:
        "Craft cinematic restorations and narrated heritage reels for outreach and education.",
    },
  ];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&family=Cinzel+Decorative:wght@400;700&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Noto+Serif+Devanagari:wght@400;600&family=Marcellus&display=swap');

        :root {
          --saffron: #C46A2D;
          --gold: #D4AF37;
          --beige: #E6D3B3;
          --brown: #5C3A21;
          --maroon: #4B1E1E;
          --copper: #8C6239;
          --ivory: #F8F1E4;
          --black: #121212;
          --amber: #F5B353;
        }

        .lp2-root {
          font-family: 'EB Garamond', serif;
          color: var(--ivory);
          min-height: 100vh;
          background: radial-gradient(circle at 20% 10%, rgba(196,106,45,0.25), transparent 45%),
            radial-gradient(circle at 75% 20%, rgba(212,175,55,0.2), transparent 50%),
            linear-gradient(180deg, #160b08 0%, #140a08 35%, #120909 100%);
          position: relative;
          overflow-x: hidden;
        }

        .lp2-bg {
          position: fixed;
          inset: 0;
          z-index: 0;
          pointer-events: none;
        }

        .lp2-bg::before {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(120deg, rgba(92,58,33,0.4), transparent 60%),
            radial-gradient(circle at 60% 30%, rgba(212,175,55,0.08), transparent 50%),
            radial-gradient(circle at 30% 70%, rgba(140,98,57,0.15), transparent 50%);
        }

        .lp2-pillars {
          position: absolute;
          inset: 0;
          background-image: linear-gradient(90deg, rgba(18,18,18,0.85) 0%, transparent 30%, transparent 70%, rgba(18,18,18,0.85) 100%),
            repeating-linear-gradient(90deg, rgba(255,255,255,0.04) 0 2px, transparent 2px 110px);
          opacity: 0.35;
          filter: blur(0.2px);
        }

        .lp2-particles {
          position: absolute;
          inset: 0;
          background-image: radial-gradient(rgba(255,210,160,0.25) 1px, transparent 1px);
          background-size: 120px 120px;
          animation: drift 18s linear infinite;
          opacity: 0.5;
        }

        .lp2-incense {
          position: absolute;
          inset: -20% 0 0;
          background: radial-gradient(circle at 40% 30%, rgba(255,255,255,0.08), transparent 60%),
            radial-gradient(circle at 70% 60%, rgba(255,255,255,0.05), transparent 60%);
          filter: blur(30px);
          animation: breathe 16s ease-in-out infinite;
        }

        .lp2-script {
          position: absolute;
          inset: 0;
          color: rgba(248,241,228,0.07);
          font-family: 'Noto Serif Devanagari', serif;
          font-size: 20px;
          letter-spacing: 0.18em;
          line-height: 2.2;
          opacity: 0.6;
          mix-blend-mode: screen;
          padding: 120px 14vw;
        }

        .lp2-script::before {
          content: "ॐ नमः शिवाय • विद्या ददाति विनयम् • सर्वे भवन्तु सुखिनः • ज्ञानं परमं बलम् • सत्यं शिवं सुन्दरम्";
          display: block;
        }

        .lp2-nav {
          position: sticky;
          top: 0;
          z-index: 5;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 22px 6vw;
          background: linear-gradient(180deg, rgba(18,18,18,0.92) 0%, rgba(18,18,18,0.65) 100%);
          backdrop-filter: blur(12px);
          border-bottom: 1px solid rgba(212,175,55,0.2);
        }

        .lp2-brand {
          display: flex;
          align-items: center;
          gap: 14px;
          cursor: pointer;
        }

        .lp2-seal {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          border: 1px solid rgba(212,175,55,0.6);
          display: grid;
          place-items: center;
          color: var(--gold);
          font-family: 'Cinzel Decorative', serif;
          font-size: 16px;
          box-shadow: 0 0 18px rgba(212,175,55,0.25);
        }

        .lp2-brand-title {
          display: flex;
          flex-direction: column;
        }

        .lp2-brand-title span:first-child {
          font-family: 'Noto Serif Devanagari', serif;
          font-size: 14px;
          color: var(--gold);
        }

        .lp2-brand-title span:last-child {
          font-family: 'Cinzel', serif;
          text-transform: uppercase;
          letter-spacing: 0.32em;
          font-size: 11px;
          color: var(--ivory);
        }

        .lp2-nav-actions {
          display: flex;
          align-items: center;
          gap: 14px;
        }

        .lp2-nav-link {
          font-family: 'Cinzel', serif;
          text-transform: uppercase;
          letter-spacing: 0.24em;
          font-size: 11px;
          color: rgba(248,241,228,0.8);
          background: none;
          border: none;
          cursor: pointer;
        }

        .lp2-nav-cta {
          font-family: 'Cinzel', serif;
          text-transform: uppercase;
          letter-spacing: 0.2em;
          font-size: 11px;
          color: #0f0a07;
          background: linear-gradient(120deg, #D4AF37, #C46A2D);
          border: none;
          padding: 12px 20px;
          border-radius: 999px;
          cursor: pointer;
          box-shadow: 0 0 26px rgba(212,175,55,0.35);
        }

        .lp2-hero {
          position: relative;
          z-index: 1;
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
          gap: 48px;
          padding: 110px 6vw 80px;
          align-items: center;
        }

        .lp2-hero-copy {
          max-width: 580px;
          animation: fadeUp 1s ease forwards;
        }

        .lp2-kicker {
          font-family: 'Marcellus', serif;
          letter-spacing: 0.4em;
          text-transform: uppercase;
          font-size: 12px;
          color: rgba(212,175,55,0.75);
          margin-bottom: 18px;
        }

        .lp2-title {
          font-family: 'Cinzel Decorative', serif;
          font-size: clamp(36px, 4.8vw, 68px);
          line-height: 1.05;
          margin-bottom: 22px;
          text-shadow: 0 20px 60px rgba(0,0,0,0.55);
        }

        .lp2-title span {
          display: block;
          font-family: 'Noto Serif Devanagari', serif;
          font-size: clamp(20px, 2.3vw, 28px);
          color: rgba(248,241,228,0.75);
          margin-top: 12px;
          letter-spacing: 0.1em;
        }

        .lp2-subtitle {
          font-size: 17px;
          line-height: 1.8;
          color: rgba(248,241,228,0.78);
          margin-bottom: 30px;
        }

        .lp2-cta-row {
          display: flex;
          flex-wrap: wrap;
          gap: 16px;
        }

        .lp2-cta {
          font-family: 'Cinzel', serif;
          text-transform: uppercase;
          letter-spacing: 0.22em;
          font-size: 11px;
          color: #0d0907;
          background: linear-gradient(120deg, #D4AF37, #C46A2D);
          border: none;
          padding: 16px 28px;
          border-radius: 999px;
          cursor: pointer;
          box-shadow: 0 18px 40px rgba(212,175,55,0.3);
        }

        .lp2-cta.secondary {
          color: var(--ivory);
          background: transparent;
          border: 1px solid rgba(212,175,55,0.4);
          box-shadow: none;
        }

        .lp2-hero-visual {
          position: relative;
          padding: 20px;
          border-radius: 24px;
          background: linear-gradient(150deg, rgba(248,241,228,0.08), rgba(212,175,55,0.05));
          border: 1px solid rgba(212,175,55,0.18);
          backdrop-filter: blur(16px);
          min-height: 420px;
          overflow: hidden;
          box-shadow: 0 30px 80px rgba(0,0,0,0.45);
        }

        .lp2-visual-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 16px;
        }

        .lp2-visual-card {
          background: rgba(18,18,18,0.75);
          border: 1px solid rgba(212,175,55,0.2);
          padding: 18px;
          border-radius: 16px;
          min-height: 150px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .lp2-visual-card h4 {
          font-family: 'Cinzel', serif;
          font-size: 12px;
          letter-spacing: 0.24em;
          text-transform: uppercase;
          color: rgba(212,175,55,0.8);
        }

        .lp2-visual-card p {
          color: rgba(248,241,228,0.7);
          font-size: 14px;
          line-height: 1.6;
        }

        .lp2-transform {
          grid-column: span 2;
          background: linear-gradient(120deg, rgba(92,58,33,0.4), rgba(18,18,18,0.6));
          position: relative;
          overflow: hidden;
        }

        .lp2-transform::before {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(90deg, rgba(248,241,228,0.05), rgba(212,175,55,0.25), rgba(248,241,228,0.05));
          animation: shimmer 4s ease-in-out infinite;
          opacity: 0.7;
        }

        .lp2-transform span {
          position: relative;
          z-index: 1;
          font-family: 'Noto Serif Devanagari', serif;
          font-size: 20px;
          color: rgba(248,241,228,0.85);
        }

        .lp2-section {
          position: relative;
          z-index: 1;
          padding: 80px 6vw;
        }

        .lp2-section-title {
          font-family: 'Cinzel Decorative', serif;
          font-size: clamp(26px, 3.5vw, 42px);
          margin-bottom: 18px;
        }

        .lp2-section-sub {
          color: rgba(248,241,228,0.7);
          max-width: 680px;
          line-height: 1.7;
        }

        .lp2-feature-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 22px;
          margin-top: 40px;
        }

        .lp2-feature-card {
          background: rgba(18,18,18,0.7);
          border: 1px solid rgba(212,175,55,0.16);
          border-radius: 18px;
          padding: 28px;
          min-height: 190px;
          box-shadow: inset 0 0 30px rgba(212,175,55,0.05);
          transition: transform 0.3s, border-color 0.3s;
        }

        .lp2-feature-card:hover {
          transform: translateY(-6px);
          border-color: rgba(212,175,55,0.4);
        }

        .lp2-feature-card h4 {
          font-family: 'Cinzel', serif;
          letter-spacing: 0.16em;
          text-transform: uppercase;
          font-size: 12px;
          color: rgba(212,175,55,0.9);
          margin-bottom: 12px;
        }

        .lp2-dashboard {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
          gap: 20px;
          margin-top: 36px;
        }

        .lp2-dashboard-card {
          background: rgba(18,18,18,0.6);
          border-radius: 18px;
          border: 1px solid rgba(248,241,228,0.08);
          padding: 24px;
          min-height: 160px;
          box-shadow: 0 24px 50px rgba(0,0,0,0.4);
        }

        .lp2-dashboard-card h5 {
          font-family: 'Cinzel', serif;
          letter-spacing: 0.2em;
          text-transform: uppercase;
          font-size: 11px;
          color: rgba(248,241,228,0.7);
          margin-bottom: 14px;
        }

        .lp2-footer {
          padding: 50px 6vw 70px;
          text-align: center;
          color: rgba(248,241,228,0.6);
        }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(24px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          50% { transform: translateX(0%); }
          100% { transform: translateX(100%); }
        }

        @keyframes drift {
          from { background-position: 0 0; }
          to { background-position: 120px 240px; }
        }

        @keyframes breathe {
          0%, 100% { opacity: 0.4; }
          50% { opacity: 0.75; }
        }

        @media (max-width: 768px) {
          .lp2-nav { padding: 18px 6vw; }
          .lp2-hero { padding-top: 90px; }
          .lp2-nav-actions { display: none; }
        }
      `}</style>

      <div className="lp2-root">
        <div className="lp2-bg">
          <div className="lp2-pillars" />
          <div className="lp2-particles" />
          <div className="lp2-incense" />
          <div className="lp2-script" />
        </div>

        <nav className="lp2-nav">
          <div
            className="lp2-brand"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <div className="lp2-seal">ॐ</div>
            <div className="lp2-brand-title">
              <span>संस्कृत Restore</span>
              <span>Manuscript Sanctum</span>
            </div>
          </div>
          <div className="lp2-nav-actions">
            <Link className="lp2-nav-link" href="/knowledge-graphs">
              Knowledge Graphs
            </Link>
            <Link className="lp2-nav-cta" href="/app">
              Enter Studio
            </Link>
          </div>
        </nav>

        <section className="lp2-hero">
          <div className="lp2-hero-copy">
            <h1 className="lp2-title">
              Reviving the Lost Wisdom of Ancient Sanskrit Manuscripts
              <span>शाश्वतम् ज्ञानम् • परम ज्योति</span>
            </h1>
            <p className="lp2-subtitle">
              A sacred AI atelier for restoration, OCR, reconstruction, translation, and
              preservation. Step into a living manuscript library where heritage meets
              advanced intelligence.
            </p>
            <div className="lp2-cta-row">
              <Link className="lp2-cta" href="/app">
                Open Restoration Studio
              </Link>
              <Link className="lp2-cta secondary" href="/knowledge-graphs">
                Explore Living Knowledge
              </Link>
            </div>
          </div>

          <div className="lp2-hero-visual">
            <div className="lp2-visual-grid">
              <div className="lp2-visual-card">
                <h4>Sacred Intake</h4>
                <p>Place weathered palm leaves on the digital altar for delicate enhancement.</p>
              </div>
              <div className="lp2-visual-card">
                <h4>Scholarly AI</h4>
                <p>Contextual models rebuild missing verses with lineage awareness.</p>
              </div>
              <div className="lp2-visual-card lp2-transform">
                <h4>Manuscript Reawakening</h4>
                <p>From ash-darkened fragments to luminous, preserved scripture.</p>
                <span>अक्षराणि पुनर्जीवितानि</span>
              </div>
            </div>
          </div>
        </section>

        <section className="lp2-section">
          <h2 className="lp2-section-title">A Sixfold Restoration Ritual</h2>
          <p className="lp2-section-sub">
            Each restoration passes through a ceremonial flow of enhancement, scholarly
            reconstruction, and interpretive illumination.
          </p>
          <div className="lp2-feature-grid">
            {featureCards.map((feature) => (
              <div className="lp2-feature-card" key={feature.title}>
                <h4>{feature.title}</h4>
                <p>{feature.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lp2-section">
          <h2 className="lp2-section-title">Restoration Command Deck</h2>
          <p className="lp2-section-sub">
            A ceremonial dashboard where scholars orchestrate every stage of manuscript
            revival, from upload to insight and auditory recitation.
          </p>
          <div className="lp2-dashboard">
            <div className="lp2-dashboard-card">
              <h5>Upload Sanctum</h5>
              <p>Place scanned manuscripts on a ritual tray with guided enhancement cues.</p>
            </div>
            <div className="lp2-dashboard-card">
              <h5>Workflow Timeline</h5>
              <p>Track each ceremonial stage with glowing progress and healing indicators.</p>
            </div>
            <div className="lp2-dashboard-card">
              <h5>Before / After</h5>
              <p>Witness restoration as faded ink blooms into clarity under warm lamplight.</p>
            </div>
          </div>
        </section>

        <footer className="lp2-footer">
          <div>Guardians of heritage, guided by luminous intelligence.</div>
        </footer>
      </div>
    </>
  );
}
