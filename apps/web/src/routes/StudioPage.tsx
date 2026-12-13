// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { NerdGlyph, ShortcutText } from "@vaportown/ui";
import {
  VaporBrowserIcon,
  VaporCanonicalTile,
} from "../components/studio/ProductIcons";
import { STUDIO_LEAD, STUDIO_TITLE, SUITE_ITEMS } from "../data/studio";
import "../styles/studio.css";

const STUDIO_ANCHORS = [
  { href: "#apps", label: "App icons" },
  { href: "#suite", label: "Vapor suite" },
] as const;

export function StudioPage() {
  return (
    <>
      {/* Studio anchor bar */}
      <nav className="panel t-black lab-anchor-bar" aria-label="Studio sections">
        <div className="panel-inner lab-anchor-inner">
          <span className="eyebrow-quiet" style={{ margin: 0 }}>
            Vapor Studio
          </span>
          <div className="lab-anchor-links">
            {STUDIO_ANCHORS.map((item) => (
              <a key={item.href} href={item.href} className="lab-anchor-pill">
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </nav>

      {/* 1. Hero + Native App Icon Strip (actual apps only: Vapor + Vapor Browser) */}
      <section className="panel t-dark hero-panel" id="apps">
        <div className="panel-inner">
          <div style={{ marginTop: 8, paddingBottom: 24, maxWidth: "78ch" }}>
            <div className="eyebrow-quiet">Vapor Studio</div>
            <h1 className="hero-claim">
              {STUDIO_TITLE}
            </h1>
            <p className="hero-sub">
              {STUDIO_LEAD}
            </p>
            <div className="cta-row">
              <a href="#suite" className="btn btn-primary">
                <span>Explore the suite</span>
                <NerdGlyph name="arrowRight" size="sm" />
              </a>
              <Link to="/forum" className="btn">
                <span>Explore Vapor Forum</span>
              </Link>
              <a
                href="/music"
                className="sl-link"
                style={{ alignSelf: "center", marginLeft: 6 }}
              >
                Open Vapor Music →
              </a>
            </div>
          </div>

          {/* Native app icons only (Vapor + Vapor Browser) */}
          <div
            className="studio-family-strip"
            aria-label="Vapor native app icons"
          >
            <Link to="/app" className="studio-family-item" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="studio-squircle studio-squircle-md">
                <VaporCanonicalTile size={112} />
              </div>
              <span className="studio-family-name">Vapor</span>
              <span className="studio-family-sub">Obsidian Wisp · Mac &amp; iOS</span>
            </Link>

            <Link to="/browser" className="studio-family-item" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="studio-squircle studio-squircle-md">
                <VaporBrowserIcon size={112} />
              </div>
              <span className="studio-family-name">Vapor Browser</span>
              <span className="studio-family-sub">Monochrome horizon · macOS</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Full Vapor Suite Overview */}
      <section className="panel t-light" id="suite">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Product suite</div>
          <div className="section-head">
            <h2 className="section-title">
              What each tool does
            </h2>
            <p className="section-lead">
              The agent runs on the host you choose. Use Vapor Pro Cloud Relay to reach a paired host from another device.
            </p>
          </div>

          <div className="studio-grid">
            {SUITE_ITEMS.map((item) => (
              <article key={item.id} id={item.id} className="studio-card">
                <div>
                  <div className="studio-meta">
                    <span><ShortcutText text={item.surface} /></span>
                    <span className="studio-tag" data-tone={item.tone}>
                      {item.status}
                    </span>
                  </div>
                  <h3>{item.name}</h3>
                  <p><ShortcutText text={item.summary} /></p>
                </div>
                {(item.to || item.externalPath || item.repo) && (
                  <div className="cta-row" style={{ marginTop: 4 }}>
                    {item.externalPath && item.cta && (
                      <a href={item.externalPath} className="btn btn-primary">
                        <span>{item.cta}</span>
                        <NerdGlyph name="arrowRight" size="sm" />
                      </a>
                    )}
                    {item.to && item.cta && (
                      <Link to={item.to} className="btn btn-primary">
                        <span>{item.cta}</span>
                        <NerdGlyph name="arrowRight" size="sm" />
                      </Link>
                    )}
                    {item.repo && (
                      <a
                        href={item.repo}
                        target="_blank"
                        rel="noreferrer"
                        className="btn"
                      >
                        <span>{item.repoCta ?? "View source"}</span>
                        <NerdGlyph name="external" size="sm" />
                      </a>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
