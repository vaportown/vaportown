// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense } from "react";
import { StageErrorBoundary, lazyWithRetry } from "../lib/resilient-lazy";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";
import { LabNav } from "../components/lab/LabNav";
import { SessionMark } from "../components/lab/SessionMark";
import {
  VaporBrowserIcon,
  VaporCanonicalTile,
} from "../components/studio/ProductIcons";
import { CARRIED_FORWARD_ICON_REFS } from "../lib/studio-icons";
import "../styles/lab.css";
import "../styles/studio.css";

const CoastalDemo = lazyWithRetry(
  () => import("@vaportown/mockups/CoastalDemo").then(m => ({ default: m.CoastalDemo })),
  "CoastalDemo",
);

const SessionTour = lazyWithRetry(
  () => import("../components/SessionTour").then(m => ({ default: m.SessionTour })),
  "SessionTour",
);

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
            <article className="lab-exp-card lab-sessions-card">
              <div className="lab-session-sample" aria-hidden="true">
                {["vapor-music-40", "vapor-music-29", "vaportown-279", "vapor-517", "vapor-130", "vapor-219",
                  "vaportown-347", "vaportown-335", "vaportown-222", "vapor-351", "vapor-205", "vapor-354"].map(id =>
                  <SessionMark key={id} id={id} />)}
              </div>
              <div>
                <h2>Session map</h2>
                <p>Explore 94 recorded sessions. Find related work, compare it by time or branch from an earlier chapter.</p>
              </div>
              <Link to="/lab/sessions" className="btn btn-primary">Open Sessions Lab <NerdGlyph name="arrowRight" size="sm" /></Link>
            </article>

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
                  <span className="lab-tag-chip">WebGPU Apple Metal</span>
                  <span className="lab-tag-chip">3D cloud brickmap</span>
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

            {/* Experiment 3: /lab/nanite */}
            <article className="lab-exp-card">
              <div>
                <div className="lab-exp-preview lab-exp-preview-chrome">
                  <svg
                    viewBox="0 0 560 172"
                    preserveAspectRatio="xMidYMid slice"
                    role="img"
                    aria-label="Nanite 4x4x4 64-bit sparse voxel brickmap on WebGPU Apple Metal preview"
                  >
                    <defs>
                      <linearGradient id="nanite-bg" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#09101d" />
                        <stop offset="55%" stopColor="#13253f" />
                        <stop offset="100%" stopColor="#1d3d56" />
                      </linearGradient>
                    </defs>
                    <rect width="560" height="172" fill="url(#nanite-bg)" />
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                      <g key={i} opacity={0.85}>
                        <rect
                          x={44 + i * 62}
                          y={58 + (i % 3) * 14}
                          width={46}
                          height={46}
                          rx={4}
                          fill={i % 2 === 0 ? "#2dd4bf24" : "#38bdf824"}
                          stroke={i % 2 === 0 ? "#2dd4bf" : "#38bdf8"}
                          strokeWidth="1.2"
                        />
                        <rect
                          x={52 + i * 62}
                          y={66 + (i % 3) * 14}
                          width={14}
                          height={14}
                          fill={i % 2 === 0 ? "#2dd4bf" : "#fbbf24"}
                          opacity="0.82"
                        />
                        <rect
                          x={68 + i * 62}
                          y={82 + (i % 3) * 14}
                          width={14}
                          height={14}
                          fill="#60a5fa"
                          opacity="0.72"
                        />
                      </g>
                    ))}
                  </svg>
                </div>

                <div className="studio-meta" style={{ marginTop: 14 }}>
                  <span>/lab/nanite</span>
                  <span className="studio-tag" data-tone="live">
                    WebGPU · Metal
                  </span>
                </div>
                <h2>Nanite 4×4×4 Voxel Brickmap &amp; Visibility Buffer</h2>
                <p>
                  Raw WebGPU WGSL compiled straight to Apple Metal: 1M+ procedural
                  coastal pine-cliff voxels packed into 64-bit 4×4×4 occupancy
                  bitmasks, GPU-driven SSE LOD culling, hierarchical DDA traversal,
                  and a decoupled compute visibility buffer.
                </p>
                <div className="lab-tag-row">
                  <span className="lab-tag-chip">64-bit 4×4×4 bricks</span>
                  <span className="lab-tag-chip">Compute VisBuffer</span>
                  <span className="lab-tag-chip">Metal f16 + subgroups</span>
                </div>
              </div>

              <div className="cta-row">
                <Link to="/lab/nanite" className="btn btn-primary">
                  <span>Open Nanite Lab</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
              </div>
            </article>

            {/* Experiment 4: /lab/town */}
            <article className="lab-exp-card">
              <div>
                <div className="lab-exp-preview lab-exp-preview-chrome">
                  <svg
                    viewBox="0 0 560 172"
                    preserveAspectRatio="xMidYMid slice"
                    role="img"
                    aria-label="Vapor Town procedural 3D coastal settlement preview"
                  >
                    <defs>
                      <linearGradient id="town-sky" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1e2948" />
                        <stop offset="60%" stopColor="#c47d64" />
                        <stop offset="100%" stopColor="#f3c58d" />
                      </linearGradient>
                    </defs>
                    <rect width="560" height="106" fill="url(#town-sky)" />
                    <path d="M0 110 Q140 62 290 92 T560 98 L560 172 L0 172 Z" fill="#1e3c3c" />
                    <rect y="114" width="560" height="58" fill="#184a5e" opacity="0.9" />
                    {[120, 162, 206, 248, 294, 340, 392].map((x, idx) => (
                      <g key={x}>
                        <rect x={x} y={84 - (idx % 3) * 8} width={22} height={24 + (idx % 3) * 8} fill="#e8dcc8" />
                        <polygon
                          points={`${x - 3},${84 - (idx % 3) * 8} ${x + 11},${72 - (idx % 3) * 8} ${x + 25},${84 - (idx % 3) * 8}`}
                          fill="#b4533c"
                        />
                        <rect x={x + 7} y={92 - (idx % 3) * 6} width={7} height={8} fill="#fde68a" />
                      </g>
                    ))}
                  </svg>
                </div>

                <div className="studio-meta" style={{ marginTop: 14 }}>
                  <span>/lab/town</span>
                  <span className="studio-tag" data-tone="preview">
                    Experiment
                  </span>
                </div>
                <h2>Vapor Town · 12-Era Procedural Settlement</h2>
                <p>
                  Full 360-degree procedural coastal settlement without the desk:
                  watch villagers, sailboats, coastal pines, and twelve eras of
                  town construction respond to live local weather and time.
                </p>
                <div className="lab-tag-row">
                  <span className="lab-tag-chip">12 eras</span>
                  <span className="lab-tag-chip">360° town orbit</span>
                  <span className="lab-tag-chip">Live weather</span>
                </div>
              </div>

              <div className="cta-row">
                <Link to="/lab/town" className="btn btn-primary">
                  <span>Open Town Lab</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>
      <section className="panel t-paper" id="menu" aria-labelledby="tour-title">
        <div className="panel-inner">
          <h2 className="section-title" id="tour-title">Session mockups</h2>
          <StageErrorBoundary name="SessionTour" fallback={<p>Session mockups unavailable.</p>}>
            <Suspense fallback={<div data-route-placeholder aria-hidden="true" />}>
              <SessionTour />
            </Suspense>
          </StageErrorBoundary>
        </div>
      </section>
      <section id="coastal-demo" className="panel t-dark" aria-label="Coastal demo">
        <div className="panel-inner">
          <StageErrorBoundary name="CoastalDemo" fallback={<p>Coastal demo unavailable.</p>}>
            <Suspense fallback={<div className="ps-coastal-placeholder" data-route-placeholder aria-hidden="true" />}>
              <CoastalDemo />
            </Suspense>
          </StageErrorBoundary>
        </div>
      </section>
    </>
  );
}
