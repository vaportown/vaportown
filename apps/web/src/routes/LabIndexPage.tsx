import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";
import { LabNav } from "../components/lab/LabNav";
import {
  VaporBrowserIcon,
  VaporCanonicalTile,
} from "../components/studio/ProductIcons";
import { CARRIED_FORWARD_ICON_REFS } from "../lib/studio-icons";
import "../styles/lab.css";

function LeonidaSunsetPreview() {
  return (
    <svg
      viewBox="0 0 560 172"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Leonida sunset ocean, 3D cumulus clouds, and turquoise sandbar preview"
    >
      <defs>
        <linearGradient id="leo-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b2b52" />
          <stop offset="48%" stopColor="#8b4d68" />
          <stop offset="82%" stopColor="#e88a54" />
          <stop offset="100%" stopColor="#ffd78c" />
        </linearGradient>
        <linearGradient id="leo-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d99362" />
          <stop offset="18%" stopColor="#26546a" />
          <stop offset="58%" stopColor="#11767d" />
          <stop offset="100%" stopColor="#1c9e96" />
        </linearGradient>
        <linearGradient id="leo-glint" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff4d2" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#ffaa5c" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="560" height="78" fill="url(#leo-sky)" />
      {/* Sculpted 3D-style sunset cumulus puffs */}
      <g opacity="0.88">
        <ellipse cx="145" cy="48" rx="68" ry="18" fill="#5e3a54" />
        <ellipse cx="132" cy="43" rx="46" ry="15" fill="#f2a26b" />
        <ellipse cx="418" cy="44" rx="76" ry="20" fill="#52334c" />
        <ellipse cx="404" cy="39" rx="52" ry="16" fill="#f6b274" />
        <ellipse cx="290" cy="56" rx="44" ry="11" fill="#ffd99a" opacity="0.65" />
      </g>
      <circle cx="280" cy="68" r="10" fill="#fff7dd" opacity="0.95" />
      <rect y="78" width="560" height="94" fill="url(#leo-sea)" />
      <polygon points="246,78 314,78 370,172 190,172" fill="url(#leo-glint)" opacity="0.52" />
      {[88, 97, 108, 121, 136, 152, 165].map((y, idx) => (
        <path
          key={y}
          d={`M 0 ${y} Q 140 ${y - 2 - idx * 0.4} 280 ${y + 1.5} T 560 ${y}`}
          fill="none"
          stroke={idx % 2 === 0 ? "#ffd99e" : "#56d4c8"}
          strokeWidth={1 + idx * 0.32}
          opacity={0.72 - idx * 0.06}
        />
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
                  <LeonidaSunsetPreview />
                </div>

                <div className="studio-meta" style={{ marginTop: 14 }}>
                  <span>/lab/ripple</span>
                  <span className="studio-tag" data-tone="preview">
                    Research
                  </span>
                </div>
                <h2>Leonida Hyperreal Ocean &amp; 3D Cloud Engine</h2>
                <p>
                  Real-time Hillaire (2020) Rayleigh-Mie-Ozone sky LUTs, 7 true
                  3D raymarched volumetric cloud formations reflected onto
                  3-cascade Radix-4 FFT waves, spatially-varying 2D bathymetry
                  &amp; sand-coupled water optics, and midnight bioluminescence.
                </p>
                <div className="lab-tag-row">
                  <span className="lab-tag-chip">3D volumetric clouds</span>
                  <span className="lab-tag-chip">2D bathymetry texture</span>
                  <span className="lab-tag-chip">Bioluminescent bay</span>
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
