// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { NerdGlyph } from "@vaportown/ui";
import { Link } from "@tanstack/react-router";
import { COMPARE_NAV_ITEMS } from "../data/compare-nav";
import { CompareTable } from "../components/CompareTable";
import { COMPARISON_GROUPS } from "../data/compare-groups";

export function ComparePage() {
  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Coding tools</div>
          <div className="section-head">
            <h1 className="section-title">
              Where Vapor fits in your coding agent stack
            </h1>
            <p className="section-lead">
              Choose a tool for the part of a code review that slows you down.
              Each table compares one decision and links to the tool’s own instructions.
            </p>
          </div>
          <nav className="cta-row" aria-label="Compare by task">
            {COMPARISON_GROUPS.map(({ id, label }) => (
              <a key={id} className="btn" href={`#${id}`}>{label}</a>
            ))}
            <a className="btn" href="#deep-dives">All comparisons</a>
          </nav>
        </div>
      </section>

      {COMPARISON_GROUPS.map((group, index) => (
        <section className={index % 2 ? "panel t-light" : "panel t-paper"} id={group.id} key={group.id}>
          <div className="panel-inner">
            <div className="eyebrow-quiet">{group.label}</div>
            <div className="section-head">
              <h2 className="section-title">{group.title}</h2>
              <p className="section-lead">{group.scope}</p>
            </div>
            <CompareTable {...group} />
            <div className="cta-row" style={{ marginTop: 18 }}>
              <a href={group.article[0]} className="sl-link">{group.article[1]} →</a>
              {group.id === "trail" && (
                <Link to="/tools/$slug" params={{ slug: "agent-cost-calculator" }} className="sl-link">
                  Open the cost calculator →
                </Link>
              )}
            </div>
          </div>
        </section>
      ))}

      <section className="panel t-light" id="deep-dives">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Head-to-head guides</div>
          <div className="section-head">
            <h2 className="section-title">
              Compare tools for a specific task
            </h2>
            <p className="section-lead">
              Pick a pair of coding clients, compare ways to test a browser, or
              follow a requirement from a specification into code.
            </p>
          </div>
          <div className="cols-3">
            {COMPARE_NAV_ITEMS.map((item) => (
              <article className="col-card" key={item.slug}>
                <div className="eyebrow-quiet" style={{ marginBottom: 6 }}>
                  {item.category}
                </div>
                <h3>{item.navLabel}</h3>
                <p style={{ marginBottom: 14 }}>{item.description}</p>
                <Link
                  to="/compare/$slug"
                  params={{ slug: item.slug }}
                  className="sl-link"
                >
                  <span>Read comparison →</span>
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="panel t-dark" id="browsers">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Agent browsers</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">
              Compare Vapor Browser with Chrome agent setups
            </h2>
            <p className="section-lead">
              See how shared WebKit profiles compare with attaching agents to
              your personal Chrome session, opening Chrome remote-debugging
              ports, or managing per-agent Chromium directories.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/browser" hash="compare" className="btn btn-primary">
              <span>Compare Vapor Browser</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/download" className="btn">
              <span>Download Vapor</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
