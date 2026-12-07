import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";
import { DEFAULT_WATER_LAB_PARAMS } from "@vaportown/mockups/water-physics";
import { synthesizeWaterSvg } from "@vaportown/mockups/water-svg-synth";
import { LabNav } from "../components/lab/LabNav";
import {
  VaporBrowserIcon,
  VaporCanonicalTile,
} from "../components/studio/ProductIcons";
import { CARRIED_FORWARD_ICON_REFS } from "../lib/studio-icons";
import "../styles/lab.css";

export function LabIndexPage() {
  const rippleThumb = useMemo(
    () =>
      synthesizeWaterSvg(DEFAULT_WATER_LAB_PARAMS, "hybrid-vector", 1.8, {
        width: 560,
        height: 220,
        uid: "labidx",
        smil: true,
      }),
    [],
  );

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
              material studies, physical ocean shaders, and hyper-performant 2D
              SVG synthesis before promoting work to public product surfaces.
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
                <div
                  className="lab-exp-preview lab-exp-preview-svg"
                  aria-label="Animated 2D SVG water ripple synthesis preview"
                  dangerouslySetInnerHTML={{ __html: rippleThumb.svgMarkup }}
                />

                <div className="studio-meta" style={{ marginTop: 14 }}>
                  <span>/lab/ripple</span>
                  <span className="studio-tag" data-tone="preview">
                    Research
                  </span>
                </div>
                <h2>Water Ripple &amp; Surface Optics</h2>
                <p>
                  Exhaustive physical water modeling workbench built on the
                  shared Vapor Town coastal seascape shader foundation. Compare
                  six 3D WebGL wave techniques, six skybox reflections,
                  JONSWAP/TMA/capillary spectra, and live 2D animated SVG
                  distillations side by side.
                </p>
                <div className="lab-tag-row">
                  <span className="lab-tag-chip">6 3D WebGL solvers</span>
                  <span className="lab-tag-chip">6 skybox environments</span>
                  <span className="lab-tag-chip">5 2D SVG distillers</span>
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
