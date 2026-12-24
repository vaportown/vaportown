// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "./HarnessText";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { followStory } from "./follow-story.mjs";
import { NerdGlyph } from "@vaportown/ui";
import { OPENCODE_GUIDE } from "../data/doc-nav";
import { BROWSER, HOME, OPENCODE, REPOS } from "../data/product";
import { TOUR } from "../data/tour";
import { HomeInstall } from "./HomeInstall";

// Both builds read the same checked-in terminal captures. No runtime input enters this markup.
declare const __VAPOR_PREVIEW_HTML__: string;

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
        <div ref={root} className="story" dangerouslySetInnerHTML={{ __html: __VAPOR_PREVIEW_HTML__ }} />
      </div>
    </section>
  );
}

interface HomeSlots {
  readonly overview?: ReactNode;
  readonly tour?: ReactNode;
  readonly browser?: ReactNode;
}

// Headings, download links, and the reading order are the same before the
// scripts arrive. A screenshot and a short transcript stand in for each demo.
export function HomeContent({ overview, tour, browser }: HomeSlots) {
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
              <HomeInstall interactive={Boolean(overview)} />
            </div>
            <div className="hero-claim-col">
              <div className="cta-row">
                <a href="#menu" className="btn" data-type="reading">See how it works <NerdGlyph name="chevronDown" size="sm" /></a>
                <a href="/harness" className="home-text-action" data-type="reading">
                  Explore the CLI <NerdGlyph name="arrowRight" size="sm" />
                </a>
              </div>
              <p className="ps-note home-platforms">{HOME.terms}</p>
            </div>
          </div>
          {overview && <div className="home-demo">{overview}</div>}
        </div>
      </section>

      <section className="panel t-paper" id="menu" aria-labelledby="tour-title">
        <div className="panel-inner">
          <div id="limits" className="eyebrow-quiet">Mac, terminal, and iPhone</div>
          <div className="section-head">
            <h2 id="tour-title" className="section-title">{TOUR.title}</h2>
            <p className="section-lead">“{TOUR.prompt}”</p>
          </div>
          {tour ?? (
            <>
              <img className="ps-panel ps-settings" width="876" height="588" src="/product/tour/desktop-draft.webp"
                alt="A request to fix the mobile checkout button in the Mac app." loading="lazy" />
              <h3>Mac app and menu bar</h3><p>{TOUR.dispatch}</p><p>{TOUR.sessions}</p>
              <h3>Terminal</h3><p>{TOUR.terminal}</p><p>{TOUR.rotation}</p><p>{TOUR.retry}</p>
              <h3>iPhone</h3><p>{TOUR.phone}</p><p>{TOUR.answer}</p>
            </>
          )}
          <nav className="tour-links" aria-label="App guides">
            <a className="sl-link" href="/app">Vapor for Mac →</a>
            <a className="sl-link" href="/harness">Vapor CLI →</a>
            <a className="sl-link" href="/app#ios">Vapor for iPhone →</a>
            <a className="sl-link" href={OPENCODE_GUIDE.path}>{OPENCODE.title} →</a>
          </nav>
        </div>
      </section>

      <section className="panel t-dark" id="browser">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor Browser</div>
          <div className="section-head">
            <h2 className="section-title">{BROWSER.title}</h2>
            <p className="section-lead">{harnessText(BROWSER.summary)}</p>
          </div>
          {browser ?? <><p>{TOUR.browserDemo}</p><p>{TOUR.browserPhone}</p><p>{TOUR.sharedTab}</p></>}
          <div className="cta-row">
            <a className="btn" href="/browser">Explore Vapor Browser <NerdGlyph name="arrowRight" size="sm" /></a>
          </div>
        </div>
      </section>

      <section className="panel t-light" id="price">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Plans</div>
          <div className="section-head">
            <h2 className="section-title">Start for free on your computer</h2>
            <p className="section-lead">
              Use the Mac app, CLI, and Vapor Browser with your own subscriptions.
              Vapor Pro connects your computers and lets you pair an iPhone with the iOS test build.
            </p>
          </div>
          <div className="cta-row">
            <a className="btn btn-primary" href="/download">Download Vapor <NerdGlyph name="arrowRight" size="sm" /></a>
            <a href="/pricing" className="sl-link">See pricing →</a>
            <a href={REPOS.vapor} className="sl-link">Source on GitHub · FSL-1.1-MIT</a>
          </div>
          <p className="ps-note home-platforms">{HOME.planned}</p>
        </div>
      </section>

      <section className="panel t-paper" id="pieces">
        <div className="panel-inner">
          <div className="eyebrow-quiet">More ways to work</div>
          <div className="cols-3">
            <article className="col-card" id="mission-introduction">
              <h3>Check again after a release</h3>
              <p>Give a Mission a reason to return, like a new release that might affect checkout.</p>
              <a className="sl-link" href="/docs/missions">Read the Missions guide →</a>
            </article>
            <article className="col-card" id="field">
              <h3>Keep a decision</h3>
              <p>Save your answer in Forum so the next session knows where the Pay button belongs.</p>
              <a className="sl-link" href="/forum">See a project discussion →</a>
            </article>
            <article className="col-card" id="pr-shepherd">
              <h3>Follow a pull request</h3>
              <p>Ask Vapor to watch the fix and let you know when it merges or a check fails.</p>
              <a className="sl-link" href="/harness#forges">See how it works in the CLI →</a>
            </article>
          </div>
          <nav className="tour-links" aria-label="Resources">
            <a className="sl-link" href="/docs/getting-started">Getting started</a>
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
