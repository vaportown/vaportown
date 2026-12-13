// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { CodeBlock } from "../components/CodeBlock";
import {
  CUMULUS_LEAD, CUMULUS_PLATFORMS, CUMULUS_TITLE, DEMO_COMMAND, DEMO_LEAD, DEMO_OUTPUT, DEMO_STEPS,
  DEVELOPER_TOOLS, TOOLS_LEAD, TOOLS_TITLE,
} from "../data/developer-tools";
import { CUMULUS_RELEASE, REPOS } from "../data/product";

export function DeveloperPage() {
  return (
    <section className="panel t-paper">
      <link rel="stylesheet" href="/styles/developer-tools.css" precedence="page" />
      <div className="panel-inner">
        <div className="eyebrow-quiet">Developer tools</div>
        <h1 className="hero-claim">{TOOLS_TITLE}</h1>
        <p className="hero-sub">{TOOLS_LEAD}</p>
        {DEVELOPER_TOOLS.map(tool => (
          <article className="dev-row" key={tool.name} id={tool.name.toLowerCase()}>
            <div>
              <div className="eyebrow-quiet">{tool.job}</div>
              <h2 className="section-title">{tool.name}</h2>
              <p className="section-lead">{tool.summary}</p>
              <div className="cta-row">
                <a className="btn" href={tool.href}>Explore {tool.name}</a>
                <a className="sl-link" href={tool.source}>View source</a>
              </div>
            </div>
            <div>
              <CodeBlock code={tool.command} lang="bash" title={tool.setup} />
              <p className="ps-note">{tool.result}</p>
            </div>
          </article>
        ))}
        <p className="ps-note cta-row">
          <a className="sl-link" href="/developers.md">Markdown</a>
          <a className="sl-link" href="/tools">Calculators and utilities</a>
          <a className="sl-link" href="/vocab">Design vocabulary</a>
        </p>
      </div>
    </section>
  );
}

function ChangeExample() {
  const [platforms, setPlatforms] = useState(true);
  return (
    <figure className="dev-example">
      <figcaption>Sample release · platforms.json</figcaption>
      <div className="dev-options" role="group" aria-label="Choose a sample change">
        <button type="button" className="btn" aria-pressed={platforms} onClick={() => setPlatforms(true)}>Remove Linux</button>
        <button type="button" className="btn" aria-pressed={!platforms} onClick={() => setPlatforms(false)}>Edit color</button>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <samp>{platforms ? '- "os": ["macOS", "Linux"]\n+ "os": ["macOS"]' : '- "color": "clay"\n+ "color": "sand"'}</samp>
        <div className="dev-result">
          <strong>{platforms ? "Two passages need review" : "No passages need review"}</strong>
          {platforms ? <samp>{DEMO_OUTPUT}</samp> : (
            <p>The claim watches <code>/os</code>. Changing the color leaves the list of operating systems intact.</p>
          )}
        </div>
      </div>
    </figure>
  );
}

export function CumulusPage() {
  return (
    <>
      <link rel="stylesheet" href="/styles/developer-tools.css" precedence="page" />
      <section className="panel t-dark">
        <div className="panel-inner hero-grid">
          <div className="hero-claim-col">
            <a className="eyebrow-quiet sl-link" href="/developers">Developer tools</a> · Cumulus
            <h1 className="hero-claim">{CUMULUS_TITLE}</h1>
            <p className="hero-sub">{CUMULUS_LEAD}</p>
            <div className="cta-row">
              <a href="#example" className="btn btn-primary">Run the example</a>
              <a href={REPOS.cumulus} className="btn">View on GitHub</a>
            </div>
            <p className="ps-note">{CUMULUS_PLATFORMS} · <a className="sl-link" href={CUMULUS_RELEASE}>Download binaries</a> · <a className="sl-link" href="/cumulus.md">Markdown</a></p>
          </div>
          <div className="hero-term-col"><ChangeExample /></div>
        </div>
      </section>
      <section className="panel t-paper" id="example">
        <div className="panel-inner">
          <div className="dev-row">
            <div>
              <h2 className="section-title">Try a change that affects two guides</h2>
              <p className="section-lead">{DEMO_LEAD}</p>
            </div>
            <CodeBlock title="Install with Homebrew" code={DEMO_COMMAND} lang="bash" />
          </div>
          {DEMO_STEPS.map(step => (
            <div className="dev-row" key={step.filename}>
              <div>
                <h2 className="section-title">{step.title}</h2>
                <p className="section-lead">{step.body}</p>
              </div>
              <div>
                <CodeBlock title={step.filename} code={step.code} lang={step.language} />
                {"files" in step && (
                  <details className="dev-files">
                    <summary>{step.more}</summary>
                    {step.files.map(file => (
                      <CodeBlock key={file.filename} title={file.filename} code={file.code} lang={file.language} />
                    ))}
                  </details>
                )}
              </div>
            </div>
          ))}
          <div className="cta-row">
            <a className="btn" href={REPOS.cumulus + "#readme"}>Read the guide</a>
            <a className="sl-link" href="/blog/documentation-drift">Review a sample release</a>
            <a className="sl-link" href="/developers">All developer tools</a>
          </div>
        </div>
      </section>
    </>
  );
}
