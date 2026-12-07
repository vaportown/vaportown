import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";
import { LabNav } from "../components/lab/LabNav";
import {
  VaporBrowserIcon,
  VaporCanonicalTile,
} from "../components/studio/ProductIcons";
import { CARRIED_FORWARD_ICON_REFS } from "../lib/studio-icons";
import "../styles/lab.css";

function ChromeRipplePreview() {
  return (
    <svg
      viewBox="0 0 560 172"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Studio chrome liquid ripple preview"
    >
      <defs>
        <linearGradient id="cr-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#07080c" />
          <stop offset="55%" stopColor="#1c2230" />
          <stop offset="100%" stopColor="#c4ccd8" />
        </linearGradient>
        <linearGradient id="cr-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9aa5b5" />
          <stop offset="22%" stopColor="#262e3d" />
          <stop offset="68%" stopColor="#0d1118" />
          <stop offset="100%" stopColor="#040508" />
        </linearGradient>
        <linearGradient id="cr-glint" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#a8c2e8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="560" height="72" fill="url(#cr-sky)" />
      <rect x="115" y="20" width="330" height="10" rx="5" fill="#f5f8ff" opacity="0.88" />
      <rect y="72" width="560" height="100" fill="url(#cr-sea)" />
      <polygon points="242,72 318,72 378,172 182,172" fill="url(#cr-glint)" opacity="0.34" />
      {[80, 88, 97, 108, 121, 136, 152, 165].map((y, idx) => (
        <path
          key={y}
          d={`M 0 ${y} Q 140 ${y - 2 - idx * 0.4} 280 ${y + 1.5} T 560 ${y}`}
          fill="none"
          stroke={idx % 2 === 0 ? "#eef4ff" : "#566378"}
          strokeWidth={1 + idx * 0.35}
          opacity={0.78 - idx * 0.06}
        />
      ))}
      {[
        [278, 82, 22, 1.2],
        [266, 94, 30, 1.4],
        [292, 106, 26, 1.5],
        [272, 122, 38, 1.8],
        [284, 140, 46, 2.0],
        [274, 158, 32, 2.1],
      ].map(([cx, cy, rx, ry], i) => (
        <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} fill="#ffffff" opacity={0.92 - i * 0.07} />
      ))}
    </svg>
  );
}

export function LabIndexPage() {
  return (
    <>
      <LabNav active="index" />

      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div style={{ marginTop: 8, paddingBottom: 16, maxWidth: "78ch" }}>
            <div className="eyebrow-quiet">/lab · Design &amp; Graphics Workbench</div>
            <h1 className="hero-claim">
              Unlisted experiments for Vapor visual craft
            </h1>
            <p className="hero-sub">
              An internal playground for iterating on native app iconography,
              material studies, GPU FFT ocean shaders, and full-scene HDR
              post-processing before promoting work to public product surfaces.
            </p>
          </div>

          <div className="lab-index-grid">
            {/* Experiment 1: /lab/icons */}
            <article className="lab-exp-card">
              <div>
                <div className="lab-exp-preview" aria-label="Vapor and Vapor Browser app icons">
                  <div className="studio-squircle studio-squircle-md">
                    <VaporCanonicalTile size={112} />
                  </div>
                  <div className="studio-squircle studio-squircle-md">
                    <VaporBrowserIcon size={112} />
                  </div>
                </div>

                <div className="studio-meta" style={{ marginTop: 14 }}>
                  <span>/lab/icons</span>
                  <span className="studio-tag" data-tone="live">
                    Active
                  </span>
                </div>
                <h2>App Icons &amp; Material Finishes</h2>
                <p>
                  Iterate on the two native app marks — Vapor (Obsidian Wisp)
                  and Vapor Browser (monochrome white-on-black horizon, no
                  gradient) — alongside the three carried-forward material
                  references ({CARRIED_FORWARD_ICON_REFS.map((r) => r.name).join(", ")})
                  and the interactive Euler Spiral vector workbench.
                </p>
                <div className="lab-tag-row">
                  <span className="lab-tag-chip">2 native apps</span>
                  <span className="lab-tag-chip">3 reference finishes</span>
                  <span className="lab-tag-chip">Euler Clothoid SVG</span>
                </div>
              </div>

              <div className="cta-row">
                <Link to="/lab/icons" className="btn btn-primary">
                  <span>Open Icons Lab</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
              </div>
            </article>

            {/* Experiment 2: /lab/ripple */}
            <article className="lab-exp-card">
              <div>
                <div className="lab-exp-preview lab-exp-preview-chrome">
                  <ChromeRipplePreview />
                </div>

                <div className="studio-meta" style={{ marginTop: 14 }}>
                  <span>/lab/ripple</span>
                  <span className="studio-tag" data-tone="preview">
                    Research
                  </span>
                </div>
                <h2>Studio Chrome &amp; Ocean Optics Engine</h2>
                <p>
                  Real-time 3-cascade WebGL 2 GPU Stockham FFT ocean engine
                  (Horvath TMA, JONSWAP, Elfouhaily) with radial LOD geometry,
                  LEADR anti-aliased normals, Studio Chrome &amp; atmospheric
                  illumination, precision time scrubbing, and 10 full-scene HDR
                  post-processing shaders including pure white-on-black light
                  ripples.
                </p>
                <div className="lab-tag-row">
                  <span className="lab-tag-chip">3-cascade GPU FFT</span>
                  <span className="lab-tag-chip">10 HDR post shaders</span>
                  <span className="lab-tag-chip">12 studio looks</span>
                </div>
              </div>

              <div className="cta-row">
                <Link to="/lab/ripple" className="btn btn-primary">
                  <span>Open Ripple Lab</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>
    </>
  );
}
