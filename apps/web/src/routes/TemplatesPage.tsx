// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { CodeBlock } from "../components/CodeBlock";
import { TEMPLATE_NAV_ITEMS } from "../data/template-nav";
import { TEMPLATE_PAGES, getTemplatePageBySlug } from "../data/templates";
import { applyDocumentMeta } from "../lib/page-meta";
import "../styles/tools.css";

export function TemplatesIndexPage() {
  return (
    <>
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            / <span>Project templates</span>
          </nav>
          <div className="section-head">
            <h1 className="section-title">
              AGENTS.md, CLAUDE.md, and SKILL.md templates
            </h1>
            <p className="section-lead">
              Choose a project you recognize. Check the commands and assumptions, then merge the
              relevant lines with your own instructions. Each example includes a way to test it.
            </p>
          </div>
          <div className="cta-row">
            <Link
              to="/tools/$slug"
              params={{ slug: "agents-md-token-auditor" }}
              className="btn btn-primary"
            >
              Audit your own AGENTS.md
            </Link>
            <a href="/templates.md" className="btn">
              Raw .md
            </a>
            <Link
              to="/docs/$slug"
              params={{ slug: "portable-agents-md-and-claude-md" }}
              className="btn"
            >
              Read architecture guide
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            {TEMPLATE_NAV_ITEMS.length} templates · Sizes estimated at four characters per token
          </div>
          <div className="section-head">
            <h2 className="section-title">Choose a language, framework, or workflow</h2>
            <p className="section-lead">
              Every blueprint ships as copy-pasteable files and a raw Markdown endpoint you can fetch with curl.
            </p>
          </div>
          <div className="cols-3">
            {TEMPLATE_PAGES.map((item) => (
              <article className="col-card" key={item.slug}>
                <div className="eyebrow-quiet" style={{ marginBottom: 6 }}>
                  {item.category} · ~{item.estimatedTokens} tokens
                </div>
                <h3>
                  <Link to="/templates/$slug" params={{ slug: item.slug }} className="sl-link">
                    {harnessText(item.title)}
                  </Link>
                </h3>
                <p>{harnessText(item.description)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function TemplateDetailPage({ slug }: { readonly slug: string }) {
  const page = getTemplatePageBySlug(slug);
  useEffect(() => {
    if (!page) {
      document.title = "Template not found · Vapor";
      return;
    }
    applyDocumentMeta({
      title: `${page.title} · Vapor`,
      description: page.description,
      canonicalPath: page.path,
      ogImage: `/og/template-${page.slug}.png`,
      ogAlt: `${page.title} project template on Vapor`,
      ogType: "article",
      markdownHref: page.mdPath,
    });
  }, [page]);
  if (!page) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">Template not found.</h1>
          <p className="docs-desc">
            Browse project instructions, agent skills, and hooks.
          </p>
          <Link to="/templates" className="btn btn-primary">
            All templates
          </Link>
        </div>
      </section>
    );
  }

  const idx = TEMPLATE_PAGES.findIndex((t) => t.slug === page.slug);
  const prev = idx > 0 ? TEMPLATE_PAGES[idx - 1] : undefined;
  const next = idx >= 0 && idx < TEMPLATE_PAGES.length - 1 ? TEMPLATE_PAGES[idx + 1] : undefined;

  const badgeUrl = `/api/agents-md/badge.svg?tokens=${page.estimatedTokens}&stack=${encodeURIComponent(page.navLabel)}`;
  const badgeMarkdown = `[![AGENTS.md: ${page.estimatedTokens} tokens · Portable](https://vapor.town${badgeUrl})](https://vapor.town${page.path})`;

  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            /{" "}
            <Link to="/templates" className="sl-link">
              Templates
            </Link>{" "}
            / <span>{harnessText(page.navLabel)}</span>
          </nav>
          <div className="section-head">
            <h1 className="section-title">{harnessText(page.title)}</h1>
            <p className="section-lead">{harnessText(page.description)}</p>
          </div>
          <div className="cta-row">
            <Link to="/templates" className="btn">
              All templates
            </Link>
            <a href={page.mdPath} className="btn">
              Raw .md
            </a>
            <Link
              to="/tools/$slug"
              params={{ slug: page.relatedToolSlug }}
              className="btn btn-primary"
            >
              Open related tool
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            {page.category} · ~{page.estimatedTokens} tokens · {harnessText(page.clients.join(" · "))}
          </div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="section-title">Files to adapt</h2>
          </div>
          <p style={{ maxWidth: "76ch", fontSize: 15, lineHeight: 1.7, marginBottom: 18 }}>
            {harnessText(page.summary)}
          </p>

          {page.files.map((file) => (
            <div key={file.filename} style={{ maxWidth: "78ch", marginBottom: 20 }}>
              <CodeBlock title={file.filename} lang={file.lang} code={file.content} />
            </div>
          ))}
        </div>
      </section>

      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Reviewed {page.reviewedAt} · Project setup</div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="section-title">What to check</h2>
          </div>
          {page.testCommand && (
            <div style={{ maxWidth: "78ch", marginBottom: 20 }}>
              <CodeBlock title="Test with a sample event" lang="bash" code={page.testCommand} />
            </div>
          )}
          <p style={{ marginBottom: 14 }}>
            <a className="sl-link" href={page.reference.url}>{harnessText(page.reference.title)}</a>
          </p>
          <ul style={{ maxWidth: "74ch", lineHeight: 1.7, marginBottom: 20 }}>
            {page.notes.map((item, i) => (
              <li key={i} style={{ marginBottom: 8 }}>
                {harnessText(item)}
              </li>
            ))}
          </ul>

          <div style={{ maxWidth: "78ch" }}>
            <p style={{ fontSize: 14, marginBottom: 8 }}>
              <strong>Embeddable GitHub README portability badge:</strong>
            </p>
            <div style={{ marginBottom: 10 }}>
              <img
                src={badgeUrl}
                alt={`AGENTS.md portability badge showing ${page.estimatedTokens} tokens`}
                height={28}
                style={{ maxWidth: "100%", height: "auto" }}
              />
            </div>
            <CodeBlock title="README.md" lang="markdown" code={badgeMarkdown} />
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Common questions</div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="section-title">Frequently asked questions</h2>
          </div>
          <div className="cols-2">
            {page.faqs.map((faq) => (
              <article className="col-card" key={faq.question}>
                <h3>{harnessText(faq.question)}</h3>
                <p>{harnessText(faq.answer)}</p>
              </article>
            ))}
          </div>
          <div className="cta-row" style={{ marginTop: 24 }}>
            {prev && (
              <Link to="/templates/$slug" params={{ slug: prev.slug }} className="btn">
                <span>← {harnessText(prev.navLabel)}</span>
              </Link>
            )}
            <Link to="/docs/$slug" params={{ slug: page.relatedDocSlug }} className="btn">
              Read documentation guide
            </Link>
            {next && (
              <Link to="/templates/$slug" params={{ slug: next.slug }} className="btn">
                <span>{harnessText(next.navLabel)} →</span>
              </Link>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
