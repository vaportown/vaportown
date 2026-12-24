// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "./HarnessText";
import { OPENCODE_GUIDE } from "../data/doc-nav";
import { HOME, OPENCODE, REPOS } from "../data/product";
import { HomeInstall } from "./HomeInstall";
import { TerminalCapture } from "./TerminalFrame";
import { useLayoutEffect, useRef } from "react";
import { followStory } from "./follow-story.mjs";

// Both builds read the same checked-in terminal captures. No runtime input enters this markup.
declare const __VAPOR_PREVIEW__: typeof import("../../preview/story.mjs").preview;

function RexPreview() {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (root.current) return followStory(root.current);
  }, []);
  return (
    <section className="rex-preview" aria-labelledby="preview-heading">
      <div className="rex-page">
        <div className="rex-label">{HOME.preview.label}</div>
        <h1 id="preview-heading">{harnessText(HOME.title)}</h1>
        <div className="rex-intro">
          <p>{HOME.preview.summary}</p>
          <div className="rex-options">
            <a href={HOME.preview.url}>{HOME.preview.action} <span aria-hidden="true">↗</span></a>
            <a href="#stable">Get stable downloads <span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <div ref={root} className="story">
          <style dangerouslySetInnerHTML={{ __html: __VAPOR_PREVIEW__.css }} />
          {__VAPOR_PREVIEW__.steps.map((step) => (
            <section key={step.view} className="step" id={`rex-${step.view}`}>
              <div className="caption">
                <h2>{step.title}</h2>
                <p dangerouslySetInnerHTML={{ __html: step.caption }} />
              </div>
              <TerminalCapture step={step} />
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HomeContent({ interactive = false }: { readonly interactive?: boolean }) {
  return (
    <>
      <RexPreview />
      <section className="panel t-dark hero-panel" id="stable">
        <div className="panel-inner">
          <div className="hero-grid home-grid">
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Vapor for Mac and CLI</div>
              <h2 className="hero-claim">{HOME.preview.stable}</h2>
              <p className="hero-sub">{harnessText(HOME.summary)}</p>
            </div>
            <div className="hero-term-col">
              <HomeInstall interactive={interactive} />
            </div>
            <div className="hero-claim-col">
              <div className="cta-row">
                <a href="/download" className="btn" data-type="reading">All downloads →</a>
                <a href="/harness" className="home-text-action" data-type="reading">Explore the CLI →</a>
              </div>
              <p className="ps-note home-platforms">{HOME.terms}</p>
            </div>
          </div>
          <nav className="tour-links" aria-label="Resources">
            <a className="sl-link" href="/docs/getting-started">Getting started</a>
            <a className="sl-link" href="/docs/missions">Missions</a>
            <a className="sl-link" href="/forum">Forum</a>
            <a className="sl-link" href="/harness#forges">Pull requests</a>
            <a className="sl-link" href="/browser">Vapor Browser</a>
            <a className="sl-link" href={OPENCODE_GUIDE.path}>{OPENCODE.title}</a>
            <a className="sl-link" href="/pricing">Pricing</a>
            <a className="sl-link" href={REPOS.vapor}>Source on GitHub · FSL-1.1-MIT</a>
          </nav>
          <nav className="tour-links" aria-label="Explore Vapor">
            <a className="sl-link" href="/workflows">Workflows</a>
            <a className="sl-link" href="/compare">Compare tools</a>
            <a className="sl-link" href="/models">Compare models</a>
            <a className="sl-link" href="/directory">Site directory</a>
          </nav>
        </div>
      </section>
    </>
  );
}
