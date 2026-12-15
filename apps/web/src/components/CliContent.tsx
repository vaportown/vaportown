// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";
import { CLI, ROTATION_CHECK, HANDOFF_SUMMARY } from "../data/product";
import { TOUR } from "../data/tour";
import { CLI_FIRST_SESSION, CLI_LAUNCH_NOTE } from "../data/terminal-examples";
import { CliInstall } from "./HomeInstall";
import { ProductSetup } from "./AgentSetup";
import { ProductComparisons } from "./ProductComparisons";
import { ForgeTable } from "./ForgeTable";
import { TerminalFrame } from "./TerminalFrame";

export function CliContent({ tour, forgesOpen }: { readonly tour?: ReactNode; readonly forgesOpen?: boolean }) {
  const interactive = Boolean(tour);
  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="hero-grid home-grid">
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Vapor CLI</div>
              <h1 className="hero-claim">{CLI.title}</h1>
              <p className="hero-sub">{CLI.summary}</p>
              <a className="sl-link" href="#commands">Start your first session ↓</a>
            </div>
            <div className="hero-term-col" id="install">
              <CliInstall interactive={interactive} />
            </div>
          </div>

          <div id="limits">
            {tour ?? <>
              <img className="ps-panel ps-settings" src="/product/tour/kitty-transfer-desktop.webp" width="1040" height="480" loading="lazy"
                alt="The terminal shows one Claude subscription at its limit and another ready to work." />
              <p>{TOUR.terminal}</p><p>{TOUR.rotation}</p><p>{TOUR.retry}</p>
            </>}
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="commands">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">Start your first session</h2>
            <p className="section-lead">{CLI.start}</p>
          </div>
          <div className="cols-3">
            <article className="col-card"><h3>Claude Code</h3><code>vapor claude</code></article>
            <article className="col-card"><h3>Codex</h3><code>vapor codex</code></article>
            <article className="col-card"><h3>Antigravity</h3><code>vapor agy</code></article>
          </div>
          <p className="ps-note">{CLI_LAUNCH_NOTE}</p>
          <ProductSetup path="/harness" interactive={interactive} />
          <details className="product-detail">
            <summary>Answer Claude Code’s permission prompts yourself</summary>
            <TerminalFrame title="Start Claude Code with manual approvals" commands={[CLI_FIRST_SESSION]} interactive={interactive} />
          </details>
        </div>
      </section>

      <section className="panel t-light">
        <div className="panel-inner">
          <h2 className="section-title">When the work pauses</h2>
          <div className="cols-2">
            <article className="col-card" id="resets">
              <h3>At a usage limit</h3>
              <p>{TOUR.rotation}</p>
              <a href="/docs/in-place-rotation" className="sl-link">What carries over →</a>
            </article>
            <article className="col-card">
              <h3>After a temporary error</h3>
              <p>{TOUR.retry}</p>
              <a href="/docs/getting-started#launch-options" className="sl-link">Choose launch settings →</a>
            </article>
          </div>
          <details className="product-detail">
            <summary>How Vapor switches subscriptions</summary>
            <p>{ROTATION_CHECK} {HANDOFF_SUMMARY}</p>
            <a className="sl-link" href="/docs/reset-claiming">When to use a reset →</a>
          </details>
          <details className="product-detail" id="forges" open={forgesOpen}>
            <summary>Follow a pull request</summary>
            <p>Run <code>vapor land --no-merge</code> from your Vapor session to follow checks without authorizing a merge.</p>
            <ForgeTable />
            <TerminalFrame title="Inspect forge support and active watches" copyEventTarget="harness_forges"
              commands={["vapor land --forges", "vapor land --list"]} interactive={interactive} />
            <a className="sl-link" href="/blog/multi-forge-pr-shepherd-and-btw-messaging">Compare merge methods and checks →</a>
          </details>
          <nav className="tour-links" aria-label="More CLI guides">
            <a id="setups" className="sl-link" href="/docs/pool-and-rex#two-machines">Use a second computer</a>
            <a id="extend" className="sl-link" href="/docs/plugins">Build a plugin</a>
            <a className="sl-link" href="/docs/getting-started">Getting started</a>
          </nav>
        </div>
      </section>
      <ProductComparisons path="/harness" />
    </>
  );
}
