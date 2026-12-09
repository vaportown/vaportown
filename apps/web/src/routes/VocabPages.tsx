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
  type VocabTerm,
} from "@vaportown/contracts";
import {
  computeRaCoverageMatrix,
  renderVocabSkillMarkdown,
} from "@vaportown/domain";
import { useToast } from "@vaportown/ui";
import "@vaportown/ui/primitives.css";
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

function VocabNotFound({ slug }: { readonly slug: string }) {
  return (
    <section className="panel t-paper">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Vapor Engineering Vocabulary</div>
        <h1 className="docs-title" style={{ marginTop: 12 }}>
          No vocabulary entry matches &ldquo;{slug}&rdquo;
        </h1>
        <p className="docs-desc">
          Browse the full design engineering vocabulary index, side-by-side disambiguations, or visual defects.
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
  const uiBackedCount = useMemo(
    () => VOCAB_TERMS.filter((t) => Boolean(t.uiComponent)).length,
    [],
  );

  return (
    <>
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            / <span>Vocabulary</span>
          </nav>
          <div>
            <h1 className="vv-hero-title">
              Design engineering vocabulary for humans and coding agents
            </h1>
            <p className="vv-hero-sub">
              Exact names for UI components, layout geometry, motion physics, surface craft, and
              visual defects. Every entry renders a live @vaportown/ui specimen, a copy-paste prompt
              for Claude Code, Codex, and Antigravity, and deterministic ra visual lint rules.
            </p>
          </div>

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
                  <span>({count})</span>
                </button>
              );
            })}
          </div>

          <div className="vv-stat-row">
            <div className="vv-stat">
              <div className="vv-stat-val">{VOCAB_TERMS.length}</div>
              <div className="vv-stat-label">Canonical terms</div>
            </div>
            <div className="vv-stat">
              <div className="vv-stat-val">{VOCAB_COMPARISONS.length}</div>
              <div className="vv-stat-label">X vs. Y disambiguations</div>
            </div>
            <div className="vv-stat">
              <div className="vv-stat-val">{uiBackedCount}</div>
              <div className="vv-stat-label">Live @vaportown/ui primitives</div>
            </div>
            <div className="vv-stat">
              <div className="vv-stat-val">{enforcedCount}</div>
              <div className="vv-stat-label">Enforced ra lint findings</div>
            </div>
          </div>

          <div className="cta-row" style={{ marginTop: 18 }}>
            <Link to="/vocab/$" params={{ _splat: "skill" }} className="btn btn-primary">
              Install Agent Skill (SKILL.md)
            </Link>
            <a href="/vocab.md" className="btn">
              Raw /vocab.md
            </a>
            <a href="/vocab/llms.txt" className="btn">
              /vocab/llms.txt
            </a>
            <Link to="/ra" className="btn">
              ra Visual Linter
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            {discipline === "design" ? "Design Engineering Reference" : "Software Engineering Track"}
          </div>
          <div className="section-head">
            <h2 className="section-title">
              {discipline === "design"
                ? "Browse terms by pillar, alias, or ra finding"
                : "Software engineering vocabulary (extensible track)"}
            </h2>
          </div>

          {discipline === "software" ? (
            <div className="vv-box" style={{ marginTop: 16 }}>
              <h3 style={{ margin: "0 0 8px" }}>Ready for software engineering modules</h3>
              <p className="vv-card-summary">
                The /vocab schema, DefinedTermSet JSON-LD generator, Markdown twin compiler, and
                llms.txt pipeline support multiple disciplines natively. Software Engineering
                pillars (Concurrency, Distributed Systems, Verification, Architecture, and
                Performance) plug directly into this index without changing routes or tooling.
              </p>
              <div className="vv-pill-row">
                {disciplinePillars.map((p) => (
                  <span key={p.id} className="vv-tag">
                    {p.label}
                  </span>
                ))}
              </div>
              <div className="cta-row" style={{ marginTop: 14 }}>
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
              <div className="vv-controls">
                <input
                  type="search"
                  className="vv-search"
                  aria-label="Filter vocabulary terms"
                  placeholder="Search terms, aliases (e.g. pill tabs, min-width: 0), or ra findings (e.g. cut-off, contrast)..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <span className="vv-tag">
                  Showing {filteredTerms.length} of {disciplineTerms.length}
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
                  <p style={{ margin: "0 0 10px" }}>
                    No vocabulary terms match &ldquo;{query}&rdquo;.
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
                        <div className="vv-card-head">
                          <h3 className="vv-card-title">{term.term}</h3>
                          <span className="vv-tag">{pillarLabel(term.pillar)}</span>
                        </div>
                        <p className="vv-card-summary">{term.summary}</p>
                        <div className="vv-card-meta">
                          {term.uiComponent ? (
                            <span className="vv-tag">@vaportown/ui · {term.uiComponent}</span>
                          ) : null}
                          {primaryRa ? (
                            <span className={statusBadgeClass(primaryRa.status)}>
                              ra:{primaryRa.finding}
                            </span>
                          ) : null}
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
            <h2 className="section-title">Side-by-side comparisons ({VOCAB_COMPARISONS.length})</h2>
            <p className="vv-section-sub">
              Resolve the component and layout pairs people and coding agents confuse most often.
            </p>
          </div>
          <div className="vv-grid">
            {VOCAB_COMPARISONS.map((cmp) => (
              <Link key={cmp.slug} to={vocabComparisonPath(cmp.slug)} className="vv-card">
                <div className="vv-card-head">
                  <h3 className="vv-card-title">{cmp.title}</h3>
                  <span className="vv-tag">X vs. Y</span>
                </div>
                <p className="vv-card-summary">{cmp.decisionRule}</p>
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
            <p className="vv-section-sub">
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
  const diagramSrc = `/vocab/og/${term.slug}.svg`;

  return (
    <>
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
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
          <div>
            <h1 className="vv-hero-title">{term.term}</h1>
            <p className="vv-hero-sub">{term.summary}</p>
          </div>
          <div className="vv-pill-row">
            <span className="vv-tag vv-tag-dark">{pillarLabel(term.pillar)}</span>
            {term.uiComponent ? (
              <span className="vv-tag vv-tag-dark">@vaportown/ui · {term.uiComponent}</span>
            ) : null}
            {term.aka.map((alias) => (
              <span key={alias} className="vv-tag vv-tag-dark">
                aka: {alias}
              </span>
            ))}
          </div>
          <div className="cta-row" style={{ marginTop: 16 }}>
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
            <h2 className="section-title">Live component specimen: Fixed vs. Broken</h2>
            <p className="vv-section-sub">
              Toggle between the passing @vaportown/ui implementation and the broken state to
              inspect the exact geometry defect and ra finding.
            </p>
          </div>
          <VocabSpecimenLab term={term} initialBroken={initialBroken} />
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Agent Prompt Grammar</div>
          <div className="section-head">
            <h2 className="section-title">How to communicate {term.term} to a coding agent</h2>
          </div>
          <div className="vv-prompt-grid">
            <div className="vv-prompt-box">
              <div className="vv-prompt-label">Avoid vague prompt</div>
              <p className="vv-prompt-quote">&ldquo;{term.agentPrompts.vague}&rdquo;</p>
            </div>
            <div className="vv-prompt-box vv-prompt-box-precise">
              <div className="vv-prompt-label" style={{ color: "var(--accent)" }}>
                Use exact design engineering prompt
              </div>
              <p className="vv-prompt-quote">&ldquo;{term.agentPrompts.precise}&rdquo;</p>
              <div className="vv-prompt-actions">
                <code style={{ fontSize: 12, color: "var(--ink-light-muted)" }}>
                  {term.agentPrompts.verifyCmd}
                </code>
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
            <div className="vv-box">
              <h3 style={{ margin: 0 }}>When to use</h3>
              <ul className="vv-list">
                {term.whenToUse.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="vv-box">
              <h3 style={{ margin: 0 }}>When not to use</h3>
              <ul className="vv-list">
                {term.whenNotToUse.map((item) => (
                  <li key={item}>{item}</li>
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
          </div>
          <div className="vv-anatomy-grid">
            {term.anatomy.map((part, idx) => (
              <div key={part.id} className="vv-anatomy-part">
                <div className="vv-anatomy-idx">
                  {String(idx + 1).padStart(2, "0")} · {part.id}
                </div>
                <div className="vv-anatomy-name">{part.label}</div>
                <p className="vv-anatomy-role">{part.role}</p>
              </div>
            ))}
          </div>

          <div className="vv-table-wrap" style={{ marginTop: 18 }}>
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
                    <td>{rule.defectLabel}</td>
                    <td>{rule.expectedSignal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="vv-two-col" style={{ marginTop: 18 }}>
            <div className="vv-box">
              <h3 style={{ margin: "0 0 8px" }}>Foundation tokens and CSS</h3>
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
            <div className="vv-box">
              <h3 style={{ margin: "0 0 8px" }}>Often confused with</h3>
              <ul className="vv-list" style={{ marginTop: 0 }}>
                {term.confusedWith.map((rel) => {
                  const target = getVocabTermBySlug(rel.slug);
                  return (
                    <li key={rel.slug}>
                      <Link
                        to={target ? vocabTermPath(target) : `/vocab/${rel.slug}`}
                        className="sl-link"
                      >
                        {target?.term ?? rel.slug}
                      </Link>
                      : {rel.difference}
                    </li>
                  );
                })}
              </ul>
              {relatedComparisons.length > 0 ? (
                <div className="vv-pill-row" style={{ marginTop: 10 }}>
                  {relatedComparisons.map((cmp) => (
                    <Link
                      key={cmp.slug}
                      to={vocabComparisonPath(cmp.slug)}
                      className="vv-filter-btn"
                      style={{ textDecoration: "none" }}
                    >
                      Compare: {cmp.title}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <figure className="vv-diagram-figure">
            <img
              src={diagramSrc}
              alt={`${term.term} anatomy and prompt reference card`}
              width={1200}
              height={630}
              loading="lazy"
            />
          </figure>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Questions and Answers</div>
          <div className="section-head">
            <h2 className="section-title">Common questions about {term.term}</h2>
          </div>
          <div className="vv-two-col">
            {term.faq.map((item) => (
              <div key={item.q} className="vv-box">
                <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>{item.q}</h3>
                <p className="vv-card-summary" style={{ color: "var(--ink-dark)" }}>
                  {item.a}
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
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            /{" "}
            <Link to="/vocab" className="sl-link">
              Vocabulary
            </Link>{" "}
            / <span>Compare</span> / <span>{cmp.title}</span>
          </nav>
          <div>
            <h1 className="vv-hero-title">{cmp.title}</h1>
            <p className="vv-hero-sub">{cmp.summary}</p>
          </div>
          <div className="vv-box" style={{ background: "var(--black)", borderColor: "rgba(47,163,107,0.45)", color: "var(--ink-light)", marginTop: 14 }}>
            <div className="vv-prompt-label" style={{ color: "var(--ok)" }}>
              Decision rule
            </div>
            <p className="vv-prompt-quote" style={{ marginTop: 6 }}>
              {cmp.decisionRule}
            </p>
          </div>
          <div className="cta-row" style={{ marginTop: 16 }}>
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
          </div>
          <div className="vv-table-wrap">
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
                    <td>{row.left}</td>
                    <td>{row.right}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {leftTerm && rightTerm ? (
            <div className="vv-two-col" style={{ marginTop: 22 }}>
              <div>
                <h3 style={{ margin: "0 0 8px" }}>
                  Live specimen: <Link to={vocabTermPath(leftTerm)} className="sl-link">{leftTerm.term}</Link>
                </h3>
                <VocabSpecimenLab term={leftTerm} compact />
              </div>
              <div>
                <h3 style={{ margin: "0 0 8px" }}>
                  Live specimen: <Link to={vocabTermPath(rightTerm)} className="sl-link">{rightTerm.term}</Link>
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
            <h2 className="section-title">How to specify the right choice to a coding agent</h2>
          </div>
          <div className="vv-prompt-grid">
            <div className="vv-prompt-box">
              <div className="vv-prompt-label">Avoid vague prompt</div>
              <p className="vv-prompt-quote">&ldquo;{cmp.agentPrompt.vague}&rdquo;</p>
            </div>
            <div className="vv-prompt-box vv-prompt-box-precise">
              <div className="vv-prompt-label" style={{ color: "var(--accent)" }}>
                Use exact prompt
              </div>
              <p className="vv-prompt-quote">&ldquo;{cmp.agentPrompt.precise}&rdquo;</p>
              <div className="vv-prompt-actions">
                <code style={{ fontSize: 12, color: "var(--ink-light-muted)" }}>
                  {cmp.agentPrompt.verifyCmd}
                </code>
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

          <div className="vv-two-col" style={{ marginTop: 18 }}>
            {cmp.faq.map((item) => (
              <div key={item.q} className="vv-box">
                <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>{item.q}</h3>
                <p className="vv-card-summary" style={{ color: "var(--ink-dark)" }}>
                  {item.a}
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
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            /{" "}
            <Link to="/vocab" className="sl-link">
              Vocabulary
            </Link>{" "}
            / <span>Agent Skill</span>
          </nav>
          <div>
            <h1 className="vv-hero-title">Installable Design Engineering Vocabulary Skill</h1>
            <p className="vv-hero-sub">
              Drop SKILL.md into Claude Code, Codex CLI, Antigravity, or Cursor so your agent uses
              exact UI terminology, @vaportown/ui primitives, and ra visual lint verification.
            </p>
          </div>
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
