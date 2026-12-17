// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { AgentSetup } from "../components/AgentSetup";
import { spec } from "../data/guide-setup";
import { CodeBlock } from "../components/CodeBlock";
import { REPOS } from "../data/product";
import {
  SPEC_CITE, SPEC_CLONE, SPEC_COMPARISON, SPEC_LEAD, SPEC_LIMIT, SPEC_START, SPEC_SUMMARY,
  SPEC_TAG, SPEC_TEST, SPEC_TITLE, SPEC_TRACE, SPEC_TRAIL, SPEC_TRIALS, TITLE_REVISION, TITLE_SEARCH,
} from "../data/vapor-spec";

// spec[ref spec.describe.only-shipped]
export function VaporSpecPage() {
  return (
    <>
      <link rel="stylesheet" href="/styles/developer-tools.css?v=7d73f5a802ba" precedence="page" />
      <section className="panel t-dark">
        <div className="panel-inner hero-grid">
          <div className="hero-claim-col">
            <a className="eyebrow-quiet sl-link" href="/developers">Developer tools</a> · vapor-spec
            <h1 className="hero-claim">{SPEC_TITLE}</h1>
            <p className="hero-sub">{SPEC_LEAD}</p>
            <div className="cta-row">
              <a className="btn btn-primary" href="#example">Try the example</a>
              <a className="btn" href="#ask-your-agent">Ask your agent</a>
              <a className="sl-link" href={REPOS.spec}>GitHub</a>
            </div>
            <p className="ps-note" data-type="ui">
              {/* watch[tools.spec.summary] */}
              Git and <a className="sl-link" href="/cumulus">Cumulus 0.15 or later</a> · <a className="sl-link" href="/vapor-spec.md">Markdown</a>
            </p>
          </div>
          <figure className="hero-term-col spec-trace">
            {/* watch[tools.spec.title] */}
            <figcaption data-type="ui"><code>{TITLE_REVISION}</code><span>{SPEC_TAG}</span></figcaption>
            <ol data-type="ui">
              {SPEC_TRAIL.map(item => (
                <li key={item.label}>
                  <div>
                    <strong>{item.label}</strong>
                    {/* watch[tools.spec.title] */}
                    <a className="sl-link" href={item.href}>{item.location}</a>
                  </div>
                  <p>{item.text}</p>
                </li>
              ))}
            </ol>
          </figure>
        </div>
      </section>
      <section className="panel t-paper">
        <div className="panel-inner">
          <article id="example" className="dev-row">
            <div>
              <div className="eyebrow-quiet">01 · Requirement</div>
              <h2 className="section-title">Read the rule</h2>
              <p className="section-lead">{SPEC_START}</p>
            </div>
            {/* watch[tools.spec.title] */}
            <CodeBlock title={SPEC_TAG} lang="bash" code={SPEC_CLONE} />
          </article>
          <AgentSetup prompt={spec.prompt} preserveLines>
            Paste this into a coding agent to follow the project’s pinned requirement to its implementation and test.
          </AgentSetup>
          <article className="dev-row">
            <div>
              <div className="eyebrow-quiet">02 · Implementation</div>
              <h2 className="section-title">Find both markers</h2>
              <p className="section-lead">{SPEC_TRACE}</p>
            </div>
            <div>
              <CodeBlock title="Search the Rust crates" lang="bash" code={TITLE_SEARCH} />
              <p className="guide-links" data-type="ui">
                {/* watch[tools.spec.title] */}
                <a className="sl-link" href={SPEC_TRAIL[1].href}>Read the validator</a>
                {/* watch[tools.spec.title] */}
                <a className="sl-link" href={SPEC_TRAIL[2].href}>Read the test</a>
              </p>
            </div>
          </article>
          <article id="citation" className="dev-row">
            <div>
              <div className="eyebrow-quiet">03 · Revision</div>
              <h2 className="section-title">Check a citation</h2>
              <p className="section-lead">{SPEC_CITE}</p>
              <p className="ps-note">{SPEC_SUMMARY}</p>
            </div>
            <div className="spec-trials">
              {SPEC_TRIALS.map(trial => (
                <details key={trial.status} data-example={trial.label} open={trial.status === 1}>
                  <summary>{trial.label}<span>Exit {trial.status}</span></summary>
                  <CodeBlock title="In the Vapor checkout" lang="bash" code={trial.code} />
                  <div className="spec-outcome">
                    <span className="eyebrow-quiet">Output excerpt</span>
                    <samp>{trial.result}</samp>
                    <p>{trial.explanation}</p>
                  </div>
                </details>
              ))}
            </div>
          </article>
          <article className="dev-row">
            <div>
              <div className="eyebrow-quiet">04 · Verification</div>
              <h2 className="section-title">Run the test</h2>
              <p className="section-lead">{SPEC_LIMIT}</p>
            </div>
            {/* watch[tools.spec.title] */}
            <CodeBlock title="Optional · Rust and Cargo" lang="bash" code={SPEC_TEST} />
          </article>
          <div className="cta-row">
            <a href={SPEC_COMPARISON} className="sl-link">Compare spec-driven development tools</a>
            <a href="/developers" className="sl-link">All developer tools</a>
          </div>
        </div>
      </section>
    </>
  );
}
