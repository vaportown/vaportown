// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";
import { CodeBlock } from "./CodeBlock";
import { cumulus, vlint, VLINT_SETUP } from "../data/guide-setup";
import { CUMULUS_RELEASE, CUMULUS_VERSION, REPOS, VLINT_VERSION } from "../data/product";

const tools = {
  cumulus: { name: "Cumulus", guide: cumulus, version: CUMULUS_VERSION, title: "Homebrew" },
  vlint: { name: "vlint", guide: vlint, version: VLINT_VERSION, title: "npm" },
};

export function GuideHero({ tool, children }: { tool: keyof typeof tools; children: ReactNode }) {
  const { name, version, guide, title } = tools[tool];
  return (
    <section className="panel t-dark guide-hero" id="start">
      <link rel="stylesheet" href="/styles/developer-tools.css?v=7d73f5a802ba" precedence="page" />
      <div className="panel-inner">
        <div className="hero-grid">
          <div className="hero-claim-col">
            <div className="guide-byline">
              <a href="/developers" className="sl-link">Developer tools</a>
              <span>/</span>
              <strong>{name}</strong>
              <a href={REPOS[tool] + "/releases/tag/v" + version} className="sl-link">v{version}</a>
            </div>
            <h1 className="hero-claim">{guide.title}</h1>
            <p className="hero-sub">{guide.lead}</p>
            <nav className="guide-nav" aria-label={name + " guide"}>
              <a href="#ask-your-agent" className="btn btn-primary">Ask your agent</a>
              <a href="#compare" className="sl-link">Compare</a>
              <a href="#docs" className="sl-link">Docs</a>
            </nav>
            <div className="guide-start guide-code" id="example">
              <h2>Install and try {name}</h2>
              <p>{guide.requirements}</p>
              <CodeBlock title={title} code={guide.command} lang="bash" />
              <div className="guide-links">
                {tool === "cumulus" ? (
                  <>
                    <a href="#install-a-pinned-release">Signed install</a>
                    <a href={CUMULUS_RELEASE}>Download binaries</a>
                  </>
                ) : (
                  <>
                    <a href="#first-look">Read the result</a>
                    {VLINT_SETUP.map(({ id, link }) => <a key={id} href={"#" + id}>{link}</a>)}
                  </>
                )}
                <a href={REPOS[tool]}>GitHub</a>
                <a href={"/" + tool + ".md"}>Markdown</a>
              </div>
            </div>
          </div>
          <div className="hero-term-col">{children}</div>
        </div>
      </div>
    </section>
  );
}
