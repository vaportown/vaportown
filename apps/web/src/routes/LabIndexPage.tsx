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

const SessionTour = lazyWithRetry(
  () => import("../components/SessionTour").then(m => ({ default: m.SessionTour })),
  "SessionTour",
);

export function LabIndexPage() {
  return (
    <>
      <LabNav active="index" />

      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div style={{ marginTop: 8, paddingBottom: 16, maxWidth: "78ch" }}>
            <div className="eyebrow-quiet">/lab · Design workbench</div>
            <h1 className="hero-claim">
              Unlisted experiments for Vapor visual craft
            </h1>
            <p className="hero-sub">
              An internal playground for iterating on native app iconography,
              material studies, session maps, and interactive interface mockups
              before promoting work to public product surfaces.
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
                <h2>App icons &amp; material finishes</h2>
                <p>
                  Iterate on the two native app marks: Vapor (Obsidian Wisp)
                  and Vapor Browser (monochrome white-on-black horizon, no
                  gradient), alongside the three carried-forward material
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
    </>
  );
}
