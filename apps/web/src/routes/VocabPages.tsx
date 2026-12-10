// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  VOCAB_DISCIPLINES,
  VOCAB_PILLARS,
  vocabComparisonMdPath,
  vocabComparisonPath,
  vocabTermMdPath,
  vocabTermPath,
  type VocabDisciplineId,
  type VocabPillarId,
} from "@vaportown/contracts";
import {
  computeRaCoverageMatrix,
  renderVocabSkillMarkdown,
} from "@vaportown/domain";
import { NerdGlyph, ShortcutText, useToast } from "@vaportown/ui";
import "@vaportown/ui/primitives.css";
import { VocabCardGlyph } from "../components/vocab/VocabCardGlyph";
import { VocabSpecimenLab } from "../components/vocab/VocabSpecimenLab";
import {
  VOCAB_COMPARISONS,
  VOCAB_TERMS,
  getVocabComparisonBySlug,
  getVocabComparisonsForTerm,
  getVocabTermBySlug,
} from "../data/vocab";
import "../styles/vocab.css";

function pillarLabel(id: VocabPillarId): string {
  return VOCAB_PILLARS.find((p) => p.id === id)?.shortLabel ?? id;
}

function statusBadgeClass(status: string): string {
  if (status === "enforced") return "vv-tag vv-tag-ok";
  if (status === "journey-expect") return "vv-tag vv-tag-warn";
  return "vv-tag";
}

const HERO_SPOTLIGHTS = ["drawer", "flex-truncation", "optical-alignment"] as const;

function VocabHeroDemo() {
  const [activeSlug, setActiveSlug] = useState<(typeof HERO_SPOTLIGHTS)[number]>("drawer");
  const term = getVocabTermBySlug(activeSlug) ?? VOCAB_TERMS[0]!;
  const primaryRa = term.raRules[0];

  return (
    <div className="vv-hero-demo">
      <div className="vv-hero-demo-tabs" role="group" aria-label="Sample vocabulary entries">
        {HERO_SPOTLIGHTS.map((slug) => {
          const item = getVocabTermBySlug(slug);
          return (
            <button
              key={slug}
              type="button"
              className="vv-hero-demo-tab"
              aria-pressed={activeSlug === slug}
              onClick={() => setActiveSlug(slug)}
            >
              {item?.term ?? slug}
            </button>
          );
        })}
      </div>
      <div className="vv-hero-demo-stage">
        <div className="vv-hero-demo-glyph">
          <VocabCardGlyph kind={term.specimenKind} />
        </div>
        <div className="vv-hero-demo-diff">
          <div className="vv-hero-diff-bad">&ldquo;{term.agentPrompts.vague}&rdquo;</div>
          <div className="vv-hero-diff-good">&ldquo;{term.agentPrompts.precise}&rdquo;</div>
        </div>
      </div>
      <div className="vv-hero-demo-foot">
        <span>
          ra: <code>{primaryRa?.finding ?? "expect"}</code>
        </span>
        <Link to={vocabTermPath(term)} className="sl-link">
          Inspect specimen →
        </Link>
      </div>
    </div>
  );
}

function VocabNotFound({ slug }: { readonly slug: string }) {
  return (
    <section className="panel t-paper">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Vapor Engineering Vocabulary</div>
        <h1 className="docs-title" style={{ marginTop: 12 }}>
          No vocabulary entry matches &ldquo;{slug}&rdquo;
        </h1>
        <p className="docs-desc">
          Browse the design engineering vocabulary index, side-by-side disambiguations, or visual
          defects.
        </p>
        <div className="cta-row">
          <Link to="/vocab" className="btn btn-primary">
            Back to Vocabulary
          </Link>
          <a href="/vocab/llms.txt" className="btn">
            /vocab/llms.txt
          </a>
        </div>
      </div>
    </section>
  );
}

export function VocabIndexPage() {
  const [discipline, setDiscipline] = useState<VocabDisciplineId>("design");
  const [pillar, setPillar] = useState<VocabPillarId | "all">("all");
  const [query, setQuery] = useState("");

  const disciplineTerms = useMemo(
    () => VOCAB_TERMS.filter((t) => t.discipline === discipline),
    [discipline],
  );

  const disciplinePillars = useMemo(
    () => VOCAB_PILLARS.filter((p) => p.discipline === discipline),
    [discipline],
  );

  const filteredTerms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return disciplineTerms.filter((t) => {
      if (pillar !== "all" && t.pillar !== pillar) return false;
      if (!q) return true;
      const haystack = [
        t.term,
        t.slug,
        t.summary,
        t.primaryKeyword,
        ...t.aka,
        ...(t.secondaryKeywords ?? []),
        ...t.raRules.map((r) => r.finding),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [disciplineTerms, pillar, query]);

  const coverage = useMemo(() => computeRaCoverageMatrix(VOCAB_TERMS), []);
  const enforcedCount = coverage.filter((c) => c.status === "enforced").length;

  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 4, marginBottom: 4 }}>
            <div className="hero-claim-col">
              <nav aria-label="Breadcrumb" className="eyebrow-quiet">
                <Link to="/" className="sl-link">
                  Vapor
                </Link>{" "}
                / <span>Vocabulary</span>
              </nav>
              <h1 className="hero-claim">
                Design engineering vocabulary for coding agents
              </h1>
              <p className="hero-sub">
                Exact names for UI primitives, layout geometry, motion physics, surface craft, and
                visual defects. Each entry pairs a live @vaportown/ui specimen with copyable agent
                prompts and deterministic ra visual lint rules.
              </p>

              <div className="cta-row">
                <Link
                  to="/vocab/$"
                  params={{ _splat: "skill" }}
                  className="btn btn-primary"
                >
                  <span>Install SKILL.md</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/ra" className="btn">
                  <span>Explore ra linter</span>
                </Link>
              </div>
              <p className="ps-note" style={{ marginTop: 12 }}>
                {VOCAB_TERMS.length} terms · {VOCAB_COMPARISONS.length} comparisons ·{" "}
                {enforcedCount} enforced ra rules ·{" "}
                <a href="/vocab.md" className="sl-link">
                  Markdown
                </a>{" "}
                ·{" "}
                <a href="/vocab/llms.txt" className="sl-link">
                  llms.txt
                </a>
              </p>
            </div>

            <div className="hero-term-col">
              <VocabHeroDemo />
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            {discipline === "design" ? "Visual Specimen Catalog" : "Software Engineering Track"}
          </div>
          <div className="section-head">
            <h2 className="section-title">
              {discipline === "design"
                ? "Browse by pillar, alias, or ra finding"
                : "Software engineering vocabulary track"}
            </h2>
            <p className="section-lead">
              {discipline === "design"
                ? "Every card opens an interactive Fixed-vs-Broken workbench, exact coding-agent prompt grammar, and mapped ra findings."
                : "The /vocab schema, DefinedTermSet JSON-LD, Markdown compiler, and llms.txt index support multiple disciplines without changing routes."}
            </p>
          </div>

          <div style={{ marginBottom: 18 }}>
            <div className="vv-discipline-bar" role="group" aria-label="Vocabulary disciplines">
              {VOCAB_DISCIPLINES.map((d) => {
                const count = VOCAB_TERMS.filter((t) => t.discipline === d.id).length;
                return (
                  <button
                    key={d.id}
                    type="button"
                    className="vv-discipline-btn"
                    aria-pressed={discipline === d.id}
                    onClick={() => {
                      setDiscipline(d.id);
                      setPillar("all");
                    }}
                  >
                    <span>{d.label}</span>
                    <span className="vv-discipline-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {discipline === "software" ? (
            <div className="vv-box">
              <h3 style={{ margin: "0 0 8px" }}>Ready for software engineering modules</h3>
              <p className="vv-compare-rule">
                Concurrency, distributed systems, verification, architecture, and performance terms
                plug directly into this vocabulary index alongside Design Engineering.
              </p>
              <div className="vv-pill-row">
                {disciplinePillars.map((p) => (
                  <span key={p.id} className="vv-tag">
                    {p.label}
                  </span>
                ))}
              </div>
              <div className="cta-row" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setDiscipline("design")}
                >
                  Browse 120 Design Engineering Terms
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="vv-toolbar">
                <div className="vv-search-wrap">
                  <input
                    type="search"
                    className="vv-search"
                    aria-label="Filter vocabulary terms"
                    placeholder="Filter by term, alias (pill tabs, min-width: 0), or ra rule..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <span className="vv-count-readout">
                  {filteredTerms.length} of {disciplineTerms.length} entries
                </span>
              </div>

              <div className="vv-pill-row" role="group" aria-label="Filter by pillar">
                <button
                  type="button"
                  className="vv-filter-btn"
                  aria-pressed={pillar === "all"}
                  onClick={() => setPillar("all")}
                >
                  All ({disciplineTerms.length})
                </button>
                {disciplinePillars.map((p) => {
                  const count = disciplineTerms.filter((t) => t.pillar === p.id).length;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="vv-filter-btn"
                      aria-pressed={pillar === p.id}
                      onClick={() => setPillar(p.id)}
                    >
                      {p.shortLabel} ({count})
                    </button>
                  );
                })}
              </div>

              {filteredTerms.length === 0 ? (
                <div className="vv-box" style={{ marginTop: 18 }}>
                  <p style={{ margin: "0 0 12px" }}>
                    No vocabulary entries match &ldquo;{query}&rdquo;.
                  </p>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setQuery("");
                      setPillar("all");
                    }}
                  >
                    Clear search and filters
                  </button>
                </div>
              ) : (
                <div className="vv-grid">
                  {filteredTerms.map((term) => {
                    const primaryRa = term.raRules[0];
                    return (
                      <Link key={term.slug} to={vocabTermPath(term)} className="vv-card">
                        <div className="vv-card-thumb">
                          <VocabCardGlyph kind={term.specimenKind} />
                        </div>
                        <div className="vv-card-body">
                          <div className="vv-card-head">
                            <h3 className="vv-card-title">{term.term}</h3>
                            <span className="vv-card-pillar">{pillarLabel(term.pillar)}</span>
                          </div>
                          <p className="vv-card-summary">{term.summary}</p>
                          <div className="vv-card-foot">
                            <span>
                              {term.uiComponent ? `@vaportown/ui · ${term.uiComponent}` : term.slug}
                            </span>
                            {primaryRa ? (
                              <span className="vv-ra-pill">
                                <span className="vv-dot" data-status={primaryRa.status} />
                                <span>ra:{primaryRa.finding}</span>
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Disambiguation Matrix</div>
          <div className="section-head">
            <h2 className="section-title">
              Side-by-side comparisons ({VOCAB_COMPARISONS.length})
            </h2>
            <p className="section-lead">
              Resolve the component, positioning, and interaction pairs people and coding agents
              confuse most often.
            </p>
          </div>
          <div className="vv-compare-grid">
            {VOCAB_COMPARISONS.map((cmp) => (
              <Link key={cmp.slug} to={vocabComparisonPath(cmp.slug)} className="vv-compare-row">
                <div className="vv-compare-row-head">
                  <span>{cmp.title}</span>
                  <span aria-hidden="true">→</span>
                </div>
                <p className="vv-compare-rule">{cmp.decisionRule}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Executable Visual QA</div>
          <div className="section-head">
            <h2 className="section-title">ra visual lint coverage matrix</h2>
            <p className="section-lead">
              Every vocabulary entry maps to real ra v0.5.0 findings or tracked roadmap checks so
              documentation, components, and visual linting stay aligned.
            </p>
          </div>
          <div className="vv-table-wrap">
            <table className="vv-table">
              <thead>
                <tr>
                  <th>ra finding</th>
                  <th>Coverage status</th>
                  <th>Mapped terms</th>
                  <th>Sample entries</th>
                </tr>
              </thead>
              <tbody>
                {coverage.map((row) => (
                  <tr key={row.finding}>
                    <td>
                      <code>{row.finding}</code>
                    </td>
                    <td>
                      <span className={statusBadgeClass(row.status)}>{row.status}</span>
                    </td>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>{row.termCount}</td>
                    <td>
                      <div className="vv-table-links">
                        {row.sampleSlugs.map((slug) => {
                          const target = getVocabTermBySlug(slug);
                          return (
                            <Link
                              key={slug}
                              to={target ? vocabTermPath(target) : `/vocab/${slug}`}
                              className="vv-table-link"
                            >
                              {target?.term ?? slug}
                            </Link>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}

export function VocabTermPage({
  slug,
  isDefectRoute = false,
}: {
  readonly slug: string;
  readonly isDefectRoute?: boolean;
}) {
  const term = getVocabTermBySlug(slug);
  const toast = useToast();

  if (!term) {
    return <VocabNotFound slug={slug} />;
  }

  const relatedComparisons = getVocabComparisonsForTerm(term.slug);
  const initialBroken =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("state") === "broken";

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ title: `Copied ${label}`, tone: "ok" });
    } catch {
      toast.push({ title: "Clipboard unavailable", tone: "warn" });
    }
  }

  const mdHref = vocabTermMdPath(term);

  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner vv-detail-hero">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet">
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            /{" "}
            <Link to="/vocab" className="sl-link">
              Vocabulary
            </Link>{" "}
            / <span>{isDefectRoute ? "Defects" : pillarLabel(term.pillar)}</span> /{" "}
            <span>{term.term}</span>
          </nav>

          <h1 className="vv-term-title">{term.term}</h1>
          <p className="vv-term-summary"><ShortcutText text={term.summary} /></p>

          <div className="vv-detail-meta">
            <span>
              <strong>Pillar:</strong> {pillarLabel(term.pillar)}
            </span>
            {term.uiComponent ? (
              <span>
                <strong>Primitive:</strong> @vaportown/ui · {term.uiComponent}
              </span>
            ) : null}
            {term.aka.length > 0 ? (
              <span>
                <strong>Also called:</strong> {term.aka.join(", ")}
              </span>
            ) : null}
          </div>

          <div className="cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void copy(term.agentPrompts.precise, "agent prompt")}
            >
              Copy Agent Prompt
            </button>
            <a href={mdHref} className="btn">
              Raw Markdown (.md)
            </a>
            <Link to="/vocab/$" params={{ _splat: "skill" }} className="btn">
              Get SKILL.md
            </Link>
          </div>
        </div>
      </section>

      <section
        className={
          term.specimenKind === "defect-page-scroll"
            ? "panel t-paper vv-panel-overflow"
            : "panel t-paper"
        }
      >
        <div className="panel-inner">
          <div className="eyebrow-quiet">Interactive Specimen and ra Visual Linter</div>
          <div className="section-head">
            <h2 className="section-title">Live specimen: Fixed vs. Broken</h2>
            <p className="section-lead">
              Compare the passing @vaportown/ui implementation against the broken state, resize the
              viewport, and inspect the exact ra finding.
            </p>
          </div>
          <VocabSpecimenLab term={term} initialBroken={initialBroken} />
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Agent Prompt Grammar</div>
          <div className="section-head">
            <h2 className="section-title">How to ask a coding agent for {term.term}</h2>
            <p className="section-lead">
              Replace vague visual descriptions with exact structural, accessibility, and geometry
              constraints plus a deterministic verification command.
            </p>
          </div>
          <div className="vv-prompt-grid">
            <div className="vv-prompt-box">
              <div className="vv-prompt-label" style={{ color: "var(--err)" }}>
                Avoid vague prompt
              </div>
              <p className="vv-prompt-quote">&ldquo;{term.agentPrompts.vague}&rdquo;</p>
            </div>
            <div className="vv-prompt-box vv-prompt-box-precise">
              <div className="vv-prompt-label" style={{ color: "var(--ok)" }}>
                Use exact design engineering prompt
              </div>
              <p className="vv-prompt-quote">&ldquo;{term.agentPrompts.precise}&rdquo;</p>
              <div className="vv-prompt-actions">
                <code style={{ fontSize: 12 }}>{term.agentPrompts.verifyCmd}</code>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void copy(term.agentPrompts.precise, "exact prompt")}
                >
                  Copy Prompt
                </button>
              </div>
            </div>
          </div>

          <div className="vv-two-col">
            <div className="vv-editorial-col">
              <h3>When to use</h3>
              <ul className="vv-list">
                {term.whenToUse.map((item) => (
                  <li key={item}><ShortcutText text={item} /></li>
                ))}
              </ul>
            </div>
            <div className="vv-editorial-col">
              <h3>When not to use</h3>
              <ul className="vv-list">
                {term.whenNotToUse.map((item) => (
                  <li key={item}><ShortcutText text={item} /></li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Structural Specification</div>
          <div className="section-head">
            <h2 className="section-title">Anatomy and ra visual lint rules</h2>
            <p className="section-lead">
              Named structural parts, foundation tokens, and the deterministic checks ra runs to
              verify rendered geometry and contrast.
            </p>
          </div>
          <div className="vv-anatomy-grid">
            {term.anatomy.map((part, idx) => (
              <div key={part.id} className="vv-anatomy-part">
                <div className="vv-anatomy-idx">
                  {String(idx + 1).padStart(2, "0")} · {part.id}
                </div>
                <div className="vv-anatomy-name">{part.label}</div>
                <p className="vv-anatomy-role"><ShortcutText text={part.role} /></p>
              </div>
            ))}
          </div>

          <div className="vv-table-wrap">
            <table className="vv-table">
              <thead>
                <tr>
                  <th>ra finding</th>
                  <th>Coverage</th>
                  <th>Failure mode</th>
                  <th>Expected ra diagnostic</th>
                </tr>
              </thead>
              <tbody>
                {term.raRules.map((rule) => (
                  <tr key={`${rule.finding}-${rule.defectLabel}`}>
                    <td>
                      <code>{rule.finding}</code>
                    </td>
                    <td>
                      <span className={statusBadgeClass(rule.status)}>{rule.status}</span>
                    </td>
                    <td><ShortcutText text={rule.defectLabel} /></td>
                    <td><ShortcutText text={rule.expectedSignal} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="vv-two-col">
            <div className="vv-editorial-col">
              <h3>Foundation tokens and CSS</h3>
              <div className="vv-pill-row" style={{ marginTop: 0 }}>
                {term.tokensUsed.map((tok) => (
                  <code key={tok} className="vv-tag">
                    {tok}
                  </code>
                ))}
                {(term.cssPrimitives ?? []).map((css) => (
                  <code key={css} className="vv-tag">
                    {css}
                  </code>
                ))}
              </div>
            </div>
            <div className="vv-editorial-col">
              <h3>Often confused with</h3>
              <ul className="vv-list">
                {term.confusedWith.map((rel) => {
                  const target = getVocabTermBySlug(rel.slug);
                  return (
                    <li key={rel.slug}>
                      <Link
                        to={target ? vocabTermPath(target) : `/vocab/${rel.slug}`}
                        className="sl-link"
                      >
                        <strong>{target?.term ?? rel.slug}</strong>
                      </Link>
                      : <ShortcutText text={rel.difference} />
                    </li>
                  );
                })}
              </ul>
              {relatedComparisons.length > 0 ? (
                <div className="vv-compare-links">
                  {relatedComparisons.map((cmp) => (
                    <Link
                      key={cmp.slug}
                      to={vocabComparisonPath(cmp.slug)}
                      className="sl-link vv-compare-link-item"
                    >
                      <span>Compare: {cmp.title} →</span>
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Questions and Answers</div>
          <div className="section-head">
            <h2 className="section-title">Common questions about {term.term}</h2>
            <p className="section-lead">
              Direct operational answers for layout reviews, accessibility audits, and agent
              prompts.
            </p>
          </div>
          <div className="vv-two-col" style={{ marginTop: 0 }}>
            {term.faq.map((item) => (
              <div key={item.q} className="vv-editorial-col">
                <h3>{item.q}</h3>
                <p className="vv-compare-rule" style={{ color: "var(--ink-dark)" }}>
                  <ShortcutText text={item.a} />
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function VocabComparePage({ slug }: { readonly slug: string }) {
  const cmp = getVocabComparisonBySlug(slug);
  const toast = useToast();

  if (!cmp) {
    return <VocabNotFound slug={`compare/${slug}`} />;
  }

  const leftTerm = getVocabTermBySlug(cmp.leftSlug);
  const rightTerm = getVocabTermBySlug(cmp.rightSlug);

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ title: `Copied ${label}`, tone: "ok" });
    } catch {
      toast.push({ title: "Clipboard unavailable", tone: "warn" });
    }
  }

  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner vv-detail-hero">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet">
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            /{" "}
            <Link to="/vocab" className="sl-link">
              Vocabulary
            </Link>{" "}
            / <span>Compare</span> / <span>{cmp.title}</span>
          </nav>

          <h1 className="vv-term-title">{cmp.title}</h1>
          <p className="vv-term-summary"><ShortcutText text={cmp.summary} /></p>

          <div
            className="vv-box"
            style={{
              background: "var(--black)",
              borderColor: "color-mix(in srgb, var(--ok) 45%, transparent)",
              color: "var(--ink-light)",
              maxWidth: "72ch",
            }}
          >
            <div className="vv-prompt-label" style={{ color: "var(--ok)" }}>
              Decision rule
            </div>
            <p className="vv-prompt-quote" style={{ marginTop: 6 }}>
              {cmp.decisionRule}
            </p>
          </div>

          <div className="cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void copy(cmp.agentPrompt.precise, "disambiguation prompt")}
            >
              Copy Agent Prompt
            </button>
            <a href={vocabComparisonMdPath(cmp.slug)} className="btn">
              Raw Markdown (.md)
            </a>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Comparison Matrix</div>
          <div className="section-head">
            <h2 className="section-title">Side-by-side differences</h2>
            <p className="section-lead">
              Compare trigger semantics, keyboard behavior, viewport risks, and ra checks before
              choosing a primitive.
            </p>
          </div>
          <div className="vv-table-wrap" style={{ marginTop: 0 }}>
            <table className="vv-table">
              <thead>
                <tr>
                  <th>Criterion</th>
                  <th>
                    {leftTerm ? (
                      <Link to={vocabTermPath(leftTerm)} className="sl-link">
                        {leftTerm.term}
                      </Link>
                    ) : (
                      cmp.leftSlug
                    )}
                  </th>
                  <th>
                    {rightTerm ? (
                      <Link to={vocabTermPath(rightTerm)} className="sl-link">
                        {rightTerm.term}
                      </Link>
                    ) : (
                      cmp.rightSlug
                    )}
                  </th>
                </tr>
              </thead>
              <tbody>
                {cmp.matrix.map((row) => (
                  <tr key={row.criterion}>
                    <td>
                      <strong>{row.criterion}</strong>
                    </td>
                    <td><ShortcutText text={row.left} /></td>
                    <td><ShortcutText text={row.right} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {leftTerm && rightTerm ? (
            <div className="vv-two-col">
              <div>
                <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>
                  <Link to={vocabTermPath(leftTerm)} className="sl-link">
                    {leftTerm.term}
                  </Link>
                </h3>
                <VocabSpecimenLab term={leftTerm} compact />
              </div>
              <div>
                <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>
                  <Link to={vocabTermPath(rightTerm)} className="sl-link">
                    {rightTerm.term}
                  </Link>
                </h3>
                <VocabSpecimenLab term={rightTerm} compact />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Agent Prompt Grammar</div>
          <div className="section-head">
            <h2 className="section-title">Specify the exact choice to a coding agent</h2>
            <p className="section-lead">
              Anchor the agent on one named primitive and verify the rendered result with ra.
            </p>
          </div>
          <div className="vv-prompt-grid">
            <div className="vv-prompt-box">
              <div className="vv-prompt-label" style={{ color: "var(--err)" }}>
                Avoid vague prompt
              </div>
              <p className="vv-prompt-quote">&ldquo;{cmp.agentPrompt.vague}&rdquo;</p>
            </div>
            <div className="vv-prompt-box vv-prompt-box-precise">
              <div className="vv-prompt-label" style={{ color: "var(--ok)" }}>
                Use exact prompt
              </div>
              <p className="vv-prompt-quote">&ldquo;{cmp.agentPrompt.precise}&rdquo;</p>
              <div className="vv-prompt-actions">
                <code style={{ fontSize: 12 }}>{cmp.agentPrompt.verifyCmd}</code>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void copy(cmp.agentPrompt.precise, "exact prompt")}
                >
                  Copy Prompt
                </button>
              </div>
            </div>
          </div>

          <div className="vv-two-col">
            {cmp.faq.map((item) => (
              <div key={item.q} className="vv-editorial-col">
                <h3>{item.q}</h3>
                <p className="vv-compare-rule" style={{ color: "var(--ink-dark)" }}>
                  <ShortcutText text={item.a} />
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function VocabSkillPage() {
  const toast = useToast();
  const skillText = useMemo(
    () => renderVocabSkillMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, "https://vapor.town"),
    [],
  );

  const installCmd =
    "mkdir -p .claude/skills/vapor-design-vocab && curl -fsSL https://vapor.town/vocab/skill.md -o .claude/skills/vapor-design-vocab/SKILL.md";

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ title: `Copied ${label}`, tone: "ok" });
    } catch {
      toast.push({ title: "Clipboard unavailable", tone: "warn" });
    }
  }

  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner vv-detail-hero">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet">
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            /{" "}
            <Link to="/vocab" className="sl-link">
              Vocabulary
            </Link>{" "}
            / <span>Agent Skill</span>
          </nav>

          <h1 className="vv-term-title">Installable Design Engineering Vocabulary Skill</h1>
          <p className="vv-term-summary">
            Drop SKILL.md into Claude Code, Codex CLI, Antigravity, or Cursor so your agent uses
            exact UI terminology, @vaportown/ui primitives, and ra visual lint verification.
          </p>

          <div className="cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void copy(installCmd, "install command")}
            >
              Copy Install Command
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void copy(skillText, "SKILL.md")}
            >
              Copy Full SKILL.md
            </button>
            <a href="/vocab/skill.md" className="btn">
              Raw /vocab/skill.md
            </a>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">One-line install</div>
          <pre
            style={{
              padding: 16,
              borderRadius: "var(--radius)",
              background: "var(--black)",
              color: "var(--ink-light)",
              overflowX: "auto",
              fontSize: 12.5,
            }}
          >
            <code>{installCmd}</code>
          </pre>

          <div className="eyebrow-quiet" style={{ marginTop: 24 }}>
            SKILL.md preview
          </div>
          <pre
            style={{
              padding: 16,
              borderRadius: "var(--radius)",
              background: "var(--light)",
              color: "var(--ink-dark)",
              border: "1px solid var(--rule-on-light)",
              overflowX: "auto",
              fontSize: 12,
              lineHeight: 1.55,
              maxHeight: 540,
            }}
          >
            <code>{skillText}</code>
          </pre>
        </div>
      </section>
    </>
  );
}

export function VocabRouterView({ splat = "" }: { readonly splat?: string }) {
  const clean = splat.split("/").filter(Boolean).join("/");
  if (!clean) return <VocabIndexPage />;
  if (clean === "skill") return <VocabSkillPage />;
  if (clean.startsWith("compare/")) {
    return <VocabComparePage slug={clean.slice("compare/".length)} />;
  }
  if (clean.startsWith("defects/")) {
    return <VocabTermPage slug={clean.slice("defects/".length)} isDefectRoute />;
  }
  return <VocabTermPage slug={clean} />;
}
