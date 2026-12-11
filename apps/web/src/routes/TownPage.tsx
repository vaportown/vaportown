// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense } from "react";
import { Link } from "@tanstack/react-router";
import { LabNav } from "../components/lab/LabNav";
import { StageErrorBoundary, lazyWithRetry } from "../lib/resilient-lazy";
import "../styles/lab.css";

const TownStage = lazyWithRetry(
  () => import("@vaportown/mockups").then(({ MockupStage }) => ({ default: MockupStage })),
  "VaporTownStage",
);

export function TownPage() {
  return (
    <>
      <LabNav active="town" />
      <section
        className="panel t-dark"
        style={{ paddingTop: 10, paddingBottom: 14 }}
        aria-label="Vapor Town 3D coastal settlement"
      >
        <div
          className="panel-inner"
          style={{
            maxWidth: 1640,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div>
              <div className="eyebrow-quiet">/lab/town · Live procedural coastal settlement</div>
              <h1 className="hero-claim" style={{ fontSize: "clamp(22px, 2.5vw, 32px)", margin: "4px 0 0" }}>
                Watch Vapor Town build itself across twelve eras
              </h1>
            </div>
          </div>

        <div
          style={{
            position: "relative",
            width: "100%",
            height: "clamp(500px, 76vh, 840px)",
            borderRadius: "var(--radius)",
            overflow: "hidden",
            background: "linear-gradient(180deg, #b88b76 0%, #e6b88e 58%, #c79a74 100%)",
          }}
        >
          <StageErrorBoundary
            name="VaporTownStage"
            fallback={
              <div style={{ display: "grid", placeItems: "center", height: "100%", padding: 32, textAlign: "center" }}>
                <div>
                  <p style={{ margin: "0 0 12px" }}>Unable to initialize the 3D Vapor Town canvas on this device.</p>
                  <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                    Reload page
                  </button>
                </div>
              </div>
            }
          >
            <Suspense
              fallback={
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    background: "linear-gradient(180deg, #b88b76 0%, #e6b88e 58%, #c79a74 100%)",
                  }}
                  aria-hidden="true"
                />
              }
            >
              <TownStage
                variant="hero"
                townOnly
                initialScenarioId="coastal-handoff"
                initialThemeId="tokyo-night"
              />
            </Suspense>
          </StageErrorBoundary>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Link
            to="/vision"
            hash="thesis-07-play"
            className="sl-link"
            style={{ fontSize: 12 }}
          >
            Forty-eight beats from cedar planks to GSV No More Standups · Read Thesis 07 →
          </Link>
        </div>
        </div>
      </section>
    </>
  );
}
