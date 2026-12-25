// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense, useState } from "react";
import { LabNav } from "../components/lab/LabNav";
import { StageErrorBoundary, lazyWithRetry } from "../lib/resilient-lazy";
import {
  VaporBrowserIcon,
  VaporCanonicalTile,
} from "../components/studio/ProductIcons";
import {
  CARRIED_FORWARD_ICON_REFS,
  VAPOR_ICON_STYLES,
  type CandidateLetter,
} from "../lib/studio-icons";
import "../styles/lab.css";
import "../styles/studio.css";

const LazyVaporIconLab = lazyWithRetry(
  () =>
    import("../components/VaporIconLab").then((m) => ({
      default: m.VaporIconLab,
    })),
  "VaporIconLab",
);

export function LabIconsPage() {
  const [activeStyleSlug, setActiveStyleSlug] = useState<string>("obsidian-wisp");
  const [activeCandidate, setActiveCandidate] = useState<CandidateLetter>("a");
  const [dockBackdrop, setDockBackdrop] = useState<"dark" | "light">("dark");
  const [showArchive, setShowArchive] = useState<boolean>(false);

  const activeStyle =
    VAPOR_ICON_STYLES.find((s) => s.slug === activeStyleSlug) ?? null;
  const activeCandidateObj =
    activeStyle?.candidates.find((c) => c.id === activeCandidate) ??
    activeStyle?.candidates[0] ??
    null;

  return (
    <>
      <LabNav active="icons" />

      {/* 1. Native App Icons (Actual shipping apps only: Vapor + Vapor Browser) */}
      <section className="panel t-dark hero-panel" id="apps">
        <div className="panel-inner">
          <div style={{ marginTop: 8, paddingBottom: 20, maxWidth: "78ch" }}>
            <div className="eyebrow-quiet">/lab/icons · Native App Icons</div>
            <h1 className="hero-claim">
              App iconography for Vapor &amp; Vapor Browser
            </h1>
            <p className="hero-sub">
              Icons are scoped strictly to standalone apps: the main Vapor app
              (Obsidian Wisp) and Vapor Browser (monochrome white-on-black
              horizon, flat black sky, zero gradients).
            </p>
          </div>

          <div className="studio-grid">
            {/* Vapor Main App */}
            <article className="studio-card studio-icon-card">
              <div className="studio-icon-card-top">
                <div className="studio-squircle studio-squircle-lg">
                  {activeCandidateObj ? (
                    <img
                      src={activeCandidateObj.src}
                      alt={`${activeStyle?.name} candidate ${activeCandidateObj.id}`}
                      width={156}
                      height={156}
                      loading="eager"
                      decoding="async"
                    />
                  ) : (
                    <VaporCanonicalTile size={156} />
                  )}
                </div>
                <div className="studio-icon-sizes" aria-hidden="true">
                  <div className="studio-squircle studio-squircle-sm">
                    {activeCandidateObj ? (
                      <img
                        src={activeCandidateObj.src}
                        alt=""
                        width={48}
                        height={48}
                      />
                    ) : (
                      <VaporCanonicalTile size={48} />
                    )}
                  </div>
                  <div className="studio-squircle studio-squircle-xs">
                    {activeCandidateObj ? (
                      <img
                        src={activeCandidateObj.src}
                        alt=""
                        width={26}
                        height={26}
                      />
                    ) : (
                      <VaporCanonicalTile size={26} />
                    )}
                  </div>
                </div>
              </div>
              <div>
                <div className="studio-meta">
                  <span>Vapor.app · macOS &amp; iOS</span>
                  <span className="studio-tag" data-tone="live">
                    {activeStyle
                      ? `${activeStyle.name} ${activeCandidate.toUpperCase()}`
                      : "Obsidian Wisp"}
                  </span>
                </div>
                <h3>Vapor (Canonical Obsidian Wisp)</h3>
                <p>
                  Canonical Fresnel Clothoid three-wisp Euler spiral centered on
                  matte obsidian. Select a carried-forward reference below to
                  preview alternate finishes in this slot.
                </p>
              </div>
              {activeStyleSlug !== "obsidian-wisp" && (
                <div className="cta-row">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setActiveStyleSlug("obsidian-wisp")}
                  >
                    Reset to Obsidian Wisp
                  </button>
                </div>
              )}
            </article>

            {/* Vapor Browser App */}
            <article className="studio-card studio-icon-card">
              <div className="studio-icon-card-top">
                <div className="studio-squircle studio-squircle-lg">
                  <VaporBrowserIcon size={156} />
                </div>
                <div className="studio-icon-sizes" aria-hidden="true">
                  <div className="studio-squircle studio-squircle-sm">
                    <VaporBrowserIcon size={48} />
                  </div>
                  <div className="studio-squircle studio-squircle-xs">
                    <VaporBrowserIcon size={26} />
                  </div>
                </div>
              </div>
              <div>
                <div className="studio-meta">
                  <span>Vapor Browser.app · macOS</span>
                  <span className="studio-tag" data-tone="live">
                    White on black
                  </span>
                </div>
                <h3>Vapor Browser (Monochrome Horizon)</h3>
                <p>
                  Flat pure-black sky with zero gradients, monochrome starfield
                  and comet streak, pitch-black curved globe, crisp white
                  horizon border, and the canonical white Vapor spiral rising
                  cleanly out of the rim.
                </p>
              </div>
            </article>
          </div>

          {/* Live macOS Dock pairing strip */}
          <div className="lab-dock-tray">
            <div>
              <div className="studio-meta" style={{ justifyContent: "flex-start" }}>
                <span>Dock pairing check</span>
              </div>
              <p className="ps-note" style={{ marginTop: 6 }}>
                Inspect optical weight and silhouette parity side by side at
                56px macOS Dock scale on dark and light wallpapers.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <div className="lab-dock-surface" data-backdrop={dockBackdrop}>
                <div className="studio-squircle" style={{ width: 56, height: 56 }}>
                  {activeCandidateObj ? (
                    <img
                      src={activeCandidateObj.src}
                      alt="Vapor dock preview"
                      width={56}
                      height={56}
                    />
                  ) : (
                    <VaporCanonicalTile size={56} />
                  )}
                </div>
                <div className="studio-squircle" style={{ width: 56, height: 56 }}>
                  <VaporBrowserIcon size={56} />
                </div>
              </div>
              <div className="ripple-chip-group">
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={dockBackdrop === "dark" ? "true" : undefined}
                  onClick={() => setDockBackdrop("dark")}
                >
                  Dark dock
                </button>
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={dockBackdrop === "light" ? "true" : undefined}
                  onClick={() => setDockBackdrop("light")}
                >
                  Light dock
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Carried-Forward Reference Finishes */}
      <section className="panel t-paper" id="references">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Reference direction</div>
          <div className="section-head">
            <h2 className="section-title">
              Carried-forward material references
            </h2>
            <p className="section-lead">
              The three selected generated material finishes carried forward for
              future icon-switcher passes. Click any reference to preview it in
              the Vapor app slot and dock pairing bar above.
            </p>
          </div>

          <div className="lab-ref-grid">
            {CARRIED_FORWARD_ICON_REFS.map((ref) => {
              const isSelected =
                activeStyleSlug === ref.slug && activeCandidate === ref.candidate;
              return (
                <button
                  key={`${ref.slug}-${ref.candidate}`}
                  type="button"
                  className="lab-ref-card"
                  data-selected={isSelected ? "true" : undefined}
                  onClick={() => {
                    setActiveStyleSlug(ref.slug);
                    setActiveCandidate(ref.candidate);
                  }}
                >
                  <span className="studio-squircle studio-squircle-cand">
                    <img
                      src={ref.src}
                      alt={`${ref.name}: ${ref.note}`}
                      width={260}
                      height={260}
                      loading="eager"
                      decoding="async"
                    />
                  </span>
                  <div>
                    <div className="studio-meta">
                      <code>
                        {ref.slug}-{ref.candidate}
                      </code>
                      <span className="studio-tag" data-tone="live">
                        Carry forward
                      </span>
                    </div>
                    <h3 style={{ marginTop: 6 }}>{ref.name}</h3>
                    <p style={{ marginTop: 4 }}>{ref.note}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Full Archive Toggle */}
          <div style={{ marginTop: 28 }}>
            <button
              type="button"
              className="btn"
              aria-expanded={showArchive}
              onClick={() => setShowArchive((prev) => !prev)}
            >
              {showArchive
                ? "Hide full 18-candidate study archive"
                : "Show full 18-candidate study archive"}
            </button>
          </div>

          {showArchive && (
            <div className="studio-materials-grid" style={{ marginTop: 20 }}>
              {VAPOR_ICON_STYLES.map((style) => (
                <article key={style.slug} className="studio-material-card">
                  <div className="studio-material-head">
                    <div>
                      <div className="studio-meta">
                        <code>{style.slug}</code>
                        <span>{style.technique}</span>
                      </div>
                      <h3>{style.name}</h3>
                    </div>
                  </div>

                  <div className="studio-abc-row">
                    {style.candidates.map((cand) => {
                      const isSelected =
                        activeStyleSlug === style.slug &&
                        activeCandidate === cand.id;
                      const isKept = CARRIED_FORWARD_ICON_REFS.some(
                        (r) => r.slug === style.slug && r.candidate === cand.id,
                      );
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          className="studio-abc-btn"
                          data-selected={isSelected ? "true" : undefined}
                          aria-label={`Preview ${style.name} candidate ${cand.id}: ${cand.note}`}
                          onClick={() => {
                            setActiveStyleSlug(style.slug);
                            setActiveCandidate(cand.id);
                          }}
                        >
                          <span className="studio-squircle studio-squircle-cand">
                            <img
                              src={cand.src}
                              alt={`${style.name} (${style.slug}-${cand.id}): ${cand.note}`}
                              width={148}
                              height={148}
                              loading="lazy"
                              decoding="async"
                            />
                          </span>
                          <span className="studio-abc-meta">
                            <strong>
                              {cand.id}
                              {isKept ? " · kept" : ""}
                            </strong>
                            <span>{cand.note}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. Interactive Euler Spiral Workbench */}
      <StageErrorBoundary
        name="VaporIconLab"
        fallback={
          <section className="panel t-dark" id="workbench">
            <div className="panel-inner">
              <p className="ps-note">Euler workbench unavailable.</p>
            </div>
          </section>
        }
      >
        <Suspense
          fallback={
            <section className="panel t-dark" id="workbench">
              <div className="panel-inner">
                <p className="ps-note">Loading Euler workbench…</p>
              </div>
            </section>
          }
        >
          <LazyVaporIconLab />
        </Suspense>
      </StageErrorBoundary>
    </>
  );
}
