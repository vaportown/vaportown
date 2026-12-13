// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CodeBlock } from "../components/CodeBlock";
import { MODEL_NAV_ITEMS } from "../data/model-nav";
import { VERIFIED_DATE, MODEL_PAGES, getModelPageBySlug, type ModelPageSpec } from "../data/models";
import { applyDocumentMeta } from "../lib/page-meta";
import "../styles/tools.css";

function ModelTurnSimulator({ page }: { readonly page: ModelPageSpec }) {
  const sim = page.defaultSimulator;
  const [contextK, setContextK] = useState(Math.round(sim.defaultContextTokens / 1000));
  const [cacheHitPct, setCacheHitPct] = useState(sim.defaultCacheHitPct);
  const [outputTokens, setOutputTokens] = useState(sim.defaultOutputTokens);
  const [turnsPerDay, setTurnsPerDay] = useState(65);

  const totalInput = contextK * 1000;
  const cachedTokens = Math.round(totalInput * (cacheHitPct / 100));
  const uncachedTokens = totalInput - cachedTokens;

  const coldTurnUsd =
    (totalInput / 1_000_000) * (sim.cacheWriteUsdPerM ?? sim.inputUsdPerM) +
    (outputTokens / 1_000_000) * sim.outputUsdPerM;
  const warmTurnUsd =
    (cachedTokens / 1_000_000) * sim.cacheReadUsdPerM +
    (uncachedTokens / 1_000_000) * sim.inputUsdPerM +
    (outputTokens / 1_000_000) * sim.outputUsdPerM;

  const monthlyTurns = turnsPerDay * 22;
  const coldTurnsMonthly = 22;
  const warmTurnsMonthly = Math.max(0, monthlyTurns - coldTurnsMonthly);
  const monthlyApiUsd =
    coldTurnsMonthly * coldTurnUsd + warmTurnsMonthly * warmTurnUsd;
  const subsidyMultiple = sim.planFeeUsd > 0 ? monthlyApiUsd / sim.planFeeUsd : 0;
  const breakEvenTurns =
    warmTurnUsd > 0 ? Math.ceil(sim.planFeeUsd / warmTurnUsd) : 0;

  return (
    <div className="col-card" style={{ padding: 20, marginTop: 18 }}>
      <div className="eyebrow-quiet" style={{ marginBottom: 8 }}>
        {sim.label} · Example with a ${sim.planFeeUsd} monthly budget
      </div>
      <p style={{ lineHeight: 1.6, marginBottom: 16 }}>
        Assume one new conversation on each of 22 workdays. The first call uses{" "}
        {sim.cacheWriteUsdPerM === null ? "fresh input" : "a cache write for all input"}.
        Later calls use the selected share of cache reads and price the rest as fresh input.
        The example excludes taxes, credits, storage, and tool fees.
      </p>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 16,
          marginBottom: 18,
        }}
      >
        <label style={{ display: "block", fontSize: 13 }}>
          <span style={{ display: "block", fontWeight: 600, marginBottom: 4 }}>
            Active context prefix: {contextK}K tokens
          </span>
          <input
            type="range"
            min={20}
            max={250}
            step={5}
            value={contextK}
            onChange={(e) => setContextK(Number(e.target.value))}
            style={{ width: "100%" }}
          />
        </label>
        <label style={{ display: "block", fontSize: 13 }}>
          <span style={{ display: "block", fontWeight: 600, marginBottom: 4 }}>
            Prompt-cache hit rate: {cacheHitPct}%
          </span>
          <input
            type="range"
            min={0}
            max={99}
            step={1}
            value={cacheHitPct}
            onChange={(e) => setCacheHitPct(Number(e.target.value))}
            style={{ width: "100%" }}
          />
        </label>
        <label style={{ display: "block", fontSize: 13 }}>
          <span style={{ display: "block", fontWeight: 600, marginBottom: 4 }}>
            Output + thinking: {outputTokens.toLocaleString()} tok
          </span>
          <input
            type="range"
            min={400}
            max={8000}
            step={200}
            value={outputTokens}
            onChange={(e) => setOutputTokens(Number(e.target.value))}
            style={{ width: "100%" }}
          />
        </label>
        <label style={{ display: "block", fontSize: 13 }}>
          <span style={{ display: "block", fontWeight: 600, marginBottom: 4 }}>
            Workday volume: {turnsPerDay} turns/day
          </span>
          <input
            type="range"
            min={10}
            max={250}
            step={5}
            value={turnsPerDay}
            onChange={(e) => setTurnsPerDay(Number(e.target.value))}
            style={{ width: "100%" }}
          />
        </label>
      </div>

      <div className="cols-3">
        <div className="col-card">
          <div className="eyebrow-quiet">Follow-up and first call</div>
          <p style={{ fontSize: 20, fontWeight: 700, margin: "6px 0" }}>
            ${warmTurnUsd.toFixed(3)} follow-up · ${coldTurnUsd.toFixed(3)} first
          </p>
          <p style={{ fontSize: 13 }}>
            {cacheHitPct}% read from cache on follow-up calls at ${sim.cacheReadUsdPerM} per million tokens.
          </p>
        </div>
        <div className="col-card">
          <div className="eyebrow-quiet">22-workday API equivalent</div>
          <p style={{ fontSize: 20, fontWeight: 700, margin: "6px 0" }}>
            ${monthlyApiUsd.toFixed(0)} / mo
          </p>
          <p style={{ fontSize: 13 }}>
            {monthlyTurns.toLocaleString()} monthly turns ({subsidyMultiple.toFixed(1)}× the $
            {sim.planFeeUsd} budget).
          </p>
        </div>
        <div className="col-card">
          <div className="eyebrow-quiet">${sim.planFeeUsd}/mo break-even</div>
          <p style={{ fontSize: 20, fontWeight: 700, margin: "6px 0" }}>
            {breakEvenTurns.toLocaleString()} follow-up calls
          </p>
          <p style={{ fontSize: 13 }}>
            Follow-up calls alone would reach the example budget at this count.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ModelsIndexPage() {
  return (
    <>
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            / <span>Model &amp; Plan Pricing</span>
          </nav>
          <div className="section-head">
            <h1 className="section-title">
              Coding model API rates and subscription break-even reference
            </h1>
            <p className="section-lead">
              Compare the monthly fee with the cost of the same work through an API.
              Change the share of cached input to see what a follow-up question costs.
            </p>
          </div>
          <div className="cta-row">
            <Link
              to="/tools/$slug"
              params={{ slug: "agent-cost-calculator" }}
              className="btn btn-primary"
            >
              Open full multi-provider calculator
            </Link>
            <a href="/models.md" className="btn">
              Raw .md
            </a>
            <Link to="/blog/$slug" params={{ slug: "measuring-ai-subscription-subsidies" }} className="btn">
              Read token economics essay
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Pricing reviewed {VERIFIED_DATE} · {MODEL_NAV_ITEMS.length} guides</div>
          <div className="section-head">
            <h2 className="section-title">Model families and coding subscriptions</h2>
            <p className="section-lead">
              Select a model family or subscription tier to simulate warm vs. cold turn costs and inspect exact break-even volume.
            </p>
          </div>
          <div className="cols-3">
            {MODEL_NAV_ITEMS.map((item) => (
              <article className="col-card" key={item.slug}>
                <div className="eyebrow-quiet" style={{ marginBottom: 6 }}>
                  {item.category}
                </div>
                <h3>
                  <Link to="/models/$slug" params={{ slug: item.slug }} className="sl-link">
                    {item.title}
                  </Link>
                </h3>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function ModelDetailPage({ slug }: { readonly slug: string }) {
  const page = getModelPageBySlug(slug);
  useEffect(() => {
    if (!page) {
      document.title = "Model guide not found · Vapor";
      return;
    }
    applyDocumentMeta({
      title: `${page.title} · Vapor`,
      description: page.description,
      canonicalPath: page.path,
      ogImage: `/og/model-${page.slug}.png`,
      ogAlt: `${page.title} token pricing card on Vapor`,
      ogType: "article",
      markdownHref: page.mdPath,
    });
  }, [page]);
  if (!page) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">Model pricing guide not found.</h1>
          <p className="docs-desc">
            Browse all coding model rate tables and subscription break-even calculators.
          </p>
          <Link to="/models" className="btn btn-primary">
            All model pricing guides
          </Link>
        </div>
      </section>
    );
  }

  const idx = MODEL_PAGES.findIndex((m) => m.slug === page.slug);
  const prev = idx > 0 ? MODEL_PAGES[idx - 1] : undefined;
  const next = idx >= 0 && idx < MODEL_PAGES.length - 1 ? MODEL_PAGES[idx + 1] : undefined;

  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            /{" "}
            <Link to="/models" className="sl-link">
              Models
            </Link>{" "}
            / <span>{page.navLabel}</span>
          </nav>
          <div className="section-head">
            <h1 className="section-title">{page.title}</h1>
            <p className="section-lead">{page.description}</p>
          </div>
          <div className="cta-row">
            <Link to="/models" className="btn">
              All model pricing
            </Link>
            <a href={page.mdPath} className="btn">
              Raw .md
            </a>
            <Link
              to="/tools/$slug"
              params={{ slug: page.relatedToolSlug }}
              className="btn btn-primary"
            >
              Interactive calculator
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            {page.category} · Pricing reviewed {page.verifiedAt}
          </div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="section-title">Plan fees and API prices</h2>
          </div>
          <p style={{ maxWidth: "76ch", fontSize: 15, lineHeight: 1.7, marginBottom: 18 }}>
            {page.summary}
          </p>

          <p style={{ marginBottom: 12 }}>
            Text rates in USD per million tokens. Plan fees use the billing period shown.
          </p>
          <ul style={{ marginBottom: 20 }}>
            {page.sources.map(([label, href]) => (
              <li key={href}>
                <a className="sl-link" href={href} style={{ display: "inline-block", paddingBlock: 8 }}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <div style={{ overflowX: "auto", marginBottom: 20 }}>
            <table className="compare-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th>Plan or model</th>
                  <th>Fee or conditions</th>
                  <th>Fresh input</th>
                  <th>Cache write</th>
                  <th>Cache read</th>
                  <th>Output</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {page.rateTable.map((row) => (
                  <tr key={row.label + row.contextWindow}>
                    <td>
                      <strong>{row.label}</strong>
                    </td>
                    <td>{row.contextWindow}</td>
                    <td>{row.uncachedInputPerM}</td>
                    <td>{row.cacheWritePerM}</td>
                    <td>{row.cacheReadPerM}</td>
                    <td>{row.outputPerM}</td>
                    <td>{row.planBenchmark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ModelTurnSimulator page={page} />
        </div>
      </section>

      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Local usage</div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="section-title">How to read the numbers</h2>
          </div>
          <ul style={{ maxWidth: "74ch", lineHeight: 1.7, marginBottom: 18 }}>
            {page.highlights.map((item, i) => (
              <li key={i} style={{ marginBottom: 8 }}>
                {item}
              </li>
            ))}
          </ul>
          <div style={{ maxWidth: "76ch" }}>
            <p style={{ marginBottom: 12 }}>
              The bundled Vapor Trail companion prices supported Claude Code, Codex, and Antigravity
              records for the current UTC month. Check coverage before comparing totals. Other clients
              may need their own usage reports.
            </p>
            <CodeBlock title="trail-audit.sh" lang="bash" code={page.trailSnippet} />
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
                <h3>{faq.question}</h3>
                <p>{faq.answer}</p>
              </article>
            ))}
          </div>
          <div className="cta-row" style={{ marginTop: 24 }}>
            {prev && (
              <Link to="/models/$slug" params={{ slug: prev.slug }} className="btn">
                ← {prev.navLabel}
              </Link>
            )}
            <Link to="/docs/$slug" params={{ slug: page.relatedDocSlug }} className="btn">
              Read documentation guide
            </Link>
            {next && (
              <Link to="/models/$slug" params={{ slug: next.slug }} className="btn">
                {next.navLabel} →
              </Link>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
