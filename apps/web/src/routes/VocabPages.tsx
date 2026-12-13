// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  VOCAB_PILLARS, vocabComparisonMdPath, vocabComparisonPath, vocabTermMdPath, vocabTermPath,
  type VocabFaqItem, type VocabPillarId, type VocabPromptPair, type VocabSource,
} from "@vaportown/contracts";
import {
  VOCAB_INDEX_TITLE, VOCAB_INDEX_LEAD, VOCAB_LOOK_COMMAND, VOCAB_LOOK_NOTE,
  VOCAB_SKILL_TITLE, VOCAB_SKILL_LEAD, VOCAB_SKILL_SETUP, renderVocabSkillMarkdown, vocabExercises, vocabSources,
} from "@vaportown/domain";
import { useToast } from "@vaportown/ui";
import "@vaportown/ui/primitives.css";
import { CodeBlock } from "../components/CodeBlock";
import { VocabCardGlyph } from "../components/vocab/VocabCardGlyph";
import { VocabSpecimenLab } from "../components/vocab/VocabSpecimenLab";
import {
  VOCAB_COMPARISONS, VOCAB_TERMS, getVocabComparisonBySlug, getVocabComparisonsForTerm, getVocabTermBySlug,
} from "../data/vocab";
import "../styles/vocab.css";
import "../components/vocab/example.css";

function VocabNotFound({ slug }: { readonly slug: string }) {
  return (
    <section className="panel t-paper">
      <div className="panel-inner">
        <h1 className="docs-title">No glossary entry for “{slug}”</h1>
        <Link to="/vocab" className="btn btn-primary">Find a term</Link>
      </div>
    </section>
  );
}

function Copy({ text, label }: { readonly text: string; readonly label: string }) {
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ title: `Copied ${label}`, tone: "ok" });
    } catch {
      toast.push({ title: "Select the text to copy it", tone: "warn" });
    }
  }
  return <button type="button" className="btn btn-primary" onClick={() => void copy()}>Copy {label}</button>;
}

const samples = ["popover", "flex-truncation", "optical-alignment"] as const;

function SampleRequest() {
  const [slug, setSlug] = useState<(typeof samples)[number]>("popover");
  const term = getVocabTermBySlug(slug)!;
  return (
    <div className="vv-hero-demo">
      <div className="vv-hero-demo-tabs" role="group" aria-label="Example requests">
        {samples.map((id) => (
          <button key={id} className="vv-hero-demo-tab" type="button" aria-pressed={id === slug} onClick={() => setSlug(id)}>
            {getVocabTermBySlug(id)?.term}
          </button>
        ))}
      </div>
      <div className="vv-hero-demo-stage">
        <div className="vv-hero-demo-glyph"><VocabCardGlyph kind={term.specimenKind} /></div>
        <div className="vv-hero-demo-diff">
          <div className="vv-hero-diff-bad">“{term.agentPrompts.vague}”</div>
          <div className="vv-hero-diff-good">“{term.agentPrompts.precise}”</div>
        </div>
      </div>
      <div className="vv-hero-demo-foot">
        <Link to={vocabTermPath(term)} className="sl-link">Try the example →</Link>
      </div>
    </div>
  );
}

function words(text: string) {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

const groups = VOCAB_PILLARS.filter(({ id }) => VOCAB_TERMS.some(({ pillar }) => id === pillar));

export function VocabIndexPage() {
  const [group, setGroup] = useState<VocabPillarId | "all" | "compare">("all");
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const needles = words(query);
  function matches(...values: string[]) {
    const text = words(values.join(" ")).join(" ");
    return needles.every((needle) => text.includes(needle));
  }
  const comparisons = group === "all" || group === "compare" ? VOCAB_COMPARISONS.filter((cmp) =>
    matches(cmp.title, cmp.slug, cmp.primaryKeyword, cmp.summary, cmp.decisionRule),
  ) : [];
  const terms = VOCAB_TERMS.filter((t) =>
    (group === "all" || t.pillar === group) &&
    matches(t.term, t.slug, t.primaryKeyword, t.summary, ...t.aka, ...(t.secondaryKeywords ?? []),
      ...(t.cssPrimitives ?? []), ...t.vlintRules.map((rule) => rule.finding)),
  );
  const count = terms.length + comparisons.length;

  function reset() {
    setQuery("");
    setGroup("all");
    field.current?.focus();
  }

  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner vv-intro">
          <div>
            <div className="eyebrow-quiet">Vapor · Design engineering</div>
            <h1 className="hero-claim">{VOCAB_INDEX_TITLE}</h1>
            <p className="hero-sub">{VOCAB_INDEX_LEAD}</p>
            <div className="cta-row">
              <Link to={vocabComparisonPath("popover-vs-tooltip")} className="btn btn-primary">Popover vs. tooltip</Link>
              <Link to="/vocab/$" params={{ _splat: "skill" }} className="btn">Coding agent skill</Link>
            </div>
            <p className="ps-note">
              <a href="/vocab.md" className="sl-link">Markdown</a> · <a href="/vocab/llms.txt" className="sl-link">Short index</a>
            </p>
          </div>
          <SampleRequest />
        </div>
      </section>
      <section className="panel t-paper" id="find">
        <div className="panel-inner vv-index">
          <h2>Find a term or compare two options</h2>
          <div className="vv-toolbar">
            <div className="vv-search-wrap">
              <input
                type="search" ref={field} aria-label="Search the glossary" className="vv-search"
                placeholder="Try combobox, CLS, or clamp" value={query} onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <span className="vv-count-readout" role="status">{count} {count === 1 ? "entry" : "entries"}</span>
            {(query || group !== "all") && <button type="button" onClick={reset} className="vv-filter-btn">Reset</button>}
          </div>
          <div role="group" className="vv-pill-row" aria-label="Glossary sections">
            <button type="button" className="vv-filter-btn" onClick={() => setGroup("all")} aria-pressed={group === "all"}>All</button>
            <button type="button" className="vv-filter-btn" onClick={() => setGroup("compare")} aria-pressed={group === "compare"}>
              Comparisons
            </button>
            {groups.map(({ id, shortLabel }) => (
              <button key={id} type="button" className="vv-filter-btn" onClick={() => setGroup(id)} aria-pressed={group === id}>
                {shortLabel}
              </button>
            ))}
          </div>
          {count === 0 && <p>No matches. Try another word or reset the filters.</p>}
          {comparisons.length > 0 && (
            <section>
              <h3>Compare two options</h3>
              <div className="vv-entry-list">
                {comparisons.map((item) => <Link to={vocabComparisonPath(item.slug)} key={item.slug}>{item.title}</Link>)}
              </div>
            </section>
          )}
          {groups.map(({ id, label, description }) => {
            const entries = terms.filter(({ pillar }) => pillar === id);
            if (!entries.length) return null;
            return (
              <section key={id}>
                <h3>{label}</h3>
                <p>{description}</p>
                <div className="vv-entry-list">
                  {entries.map((item) => <Link to={vocabTermPath(item)} key={item.slug}>{item.term}</Link>)}
                </div>
              </section>
            );
          })}
        </div>
      </section>
    </>
  );
}

function Opening({ label, title, summary, md, children }: {
  readonly label: string;
  readonly title: string;
  readonly summary: string;
  readonly md: string;
  readonly children?: ReactNode;
}) {
  return (
    <section className="panel t-dark">
      <div className="panel-inner vv-detail-hero">
        <nav aria-label="Breadcrumb" className="eyebrow-quiet">
          <Link to="/vocab" className="sl-link">UI design glossary</Link> / {label}
        </nav>
        <h1 className="vv-term-title">{title}</h1>
        <p className="vv-term-summary">{summary}</p>
        {children}
        <div className="vv-detail-meta">
          <a className="sl-link" href={md}>{md === "/vocab/skill.md" ? "Open SKILL.md" : "Markdown"}</a>
          {md !== "/vocab/skill.md" && (
            <Link to="/vocab/$" params={{ _splat: "skill" }} className="sl-link">Coding agent skill</Link>
          )}
        </div>
      </div>
    </section>
  );
}

function RequestAndTest({ prompt, test }: { readonly prompt: VocabPromptPair; readonly test: string }) {
  return (
    <section>
      <h2>Write the request</h2>
      <div className="vv-prompt-grid">
        <div className="vv-prompt-box">
          <div className="vv-prompt-label">First draft</div>
          <p className="vv-prompt-quote">“{prompt.vague}”</p>
        </div>
        <div className="vv-prompt-box vv-prompt-box-precise">
          <div className="vv-prompt-label">With the behavior specified</div>
          <p className="vv-prompt-quote">“{prompt.precise}”</p>
          <div className="vv-prompt-actions"><Copy text={prompt.precise} label="request" /></div>
        </div>
      </div>
      <h2>How to test the requested change</h2>
      <p>{test}</p>
    </section>
  );
}

function ReadingList({ title, links }: { readonly title: string; readonly links: readonly VocabSource[] }) {
  if (!links.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      <ul className="vv-list">
        {links.map(({ title, href }) => <li key={href}><a className="sl-link" href={href}>{title}</a></li>)}
      </ul>
    </section>
  );
}

function Questions({ faq }: { readonly faq: readonly VocabFaqItem[] }) {
  return (
    <div className="vv-two-col">
      {faq.map(({ q, a }) => <section key={q} className="vv-editorial-col"><h2>{q}</h2><p>{a}</p></section>)}
    </div>
  );
}

export function VocabTermPage({ slug }: { readonly slug: string }) {
  const term = getVocabTermBySlug(slug);
  if (!term) return <VocabNotFound slug={slug} />;
  const problem = term.pillar === "defects";
  const initialBroken = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("state") === "broken";
  const comparisons = getVocabComparisonsForTerm(slug);
  return (
    <>
      <Opening title={term.term} summary={term.summary} md={vocabTermMdPath(term)}
        label={groups.find((p) => p.id === term.pillar)?.shortLabel ?? "Design"}>
        {term.aka.length > 0 && <p className="vv-term-summary">Also called {term.aka.join(", ")}.</p>}
        {comparisons.length > 0 && (
          <div className="vv-detail-meta">
            {comparisons.map((item) => (
              <Link key={item.slug} to={vocabComparisonPath(item.slug)} className="sl-link">{item.title} →</Link>
            ))}
          </div>
        )}
      </Opening>
      <article className={term.specimenKind === "defect-page-scroll" ? "panel t-paper vv-panel-overflow" : "panel t-paper"}>
        <div className="panel-inner vv-article">
          <section aria-label="Example">
            <VocabSpecimenLab key={slug} term={term} initialBroken={initialBroken} />
          </section>
          <div className="vv-two-col">
            <section className="vv-editorial-col">
              <h2>{problem ? "Where to look" : "When to use it"}</h2>
              {term.whenToUse.map((item) => <p key={item}>{item}</p>)}
            </section>
            <section className="vv-editorial-col">
              <h2>{problem ? "Other explanations" : "When to choose another approach"}</h2>
              {term.whenNotToUse.map((item) => <p key={item}>{item}</p>)}
            </section>
          </div>
          <section>
            <h2>{problem ? "What to inspect" : "How it works"}</h2>
            <div className="vv-anatomy-grid">
              {term.anatomy.map((part) => (
                <section className="vv-anatomy-part" key={part.id}>
                  <h3 className="vv-anatomy-name">{part.label}</h3>
                  <p className="vv-anatomy-role">{part.role}</p>
                </section>
              ))}
            </div>
            {term.cssPrimitives && term.cssPrimitives.length > 0 && (
              <div className="vv-pill-row">
                {term.cssPrimitives.map((item) => <code className="vv-tag" key={item}>{item}</code>)}
              </div>
            )}
          </section>
          <RequestAndTest prompt={term.agentPrompts} test={term.manualCheck} />
          {term.vlintRules.length > 0 && (
            <section>
              <h2>What vlint can flag</h2>
              {term.vlintRules.map(({ finding, defectLabel, expectedSignal }) => (
                <div key={finding}>
                  <h3>{defectLabel}</h3>
                  <p><code>{finding}</code> · {expectedSignal}</p>
                </div>
              ))}
              <p><a href="/vlint/docs/quickstart" className="sl-link">Set up vlint</a>. {VOCAB_LOOK_NOTE}</p>
              <CodeBlock code={VOCAB_LOOK_COMMAND} lang="bash" />
              <a className="sl-link" href="/vlint/docs/findings">Read the findings →</a>
            </section>
          )}
          {term.confusedWith.length > 0 && (
            <section>
              <h2>Related decisions</h2>
              <ul className="vv-list">
                {term.confusedWith.map((ref) => {
                  const item = getVocabTermBySlug(ref.slug);
                  return item && (
                    <li key={ref.slug}><Link className="sl-link" to={vocabTermPath(item)}>{item.term}</Link>. {ref.difference}</li>
                  );
                })}
              </ul>
            </section>
          )}
          <ReadingList title="Try it" links={vocabExercises(slug)} />
          <Questions faq={term.faq} />
          <ReadingList title="References" links={term.sources} />
        </div>
      </article>
    </>
  );
}

export function VocabComparePage({ slug }: { readonly slug: string }) {
  const cmp = getVocabComparisonBySlug(slug);
  const left = cmp && getVocabTermBySlug(cmp.leftSlug);
  const right = cmp && getVocabTermBySlug(cmp.rightSlug);
  if (!cmp || !left || !right) return <VocabNotFound slug={slug} />;
  return (
    <>
      <Opening title={cmp.title} summary={cmp.summary} label="Comparisons" md={vocabComparisonMdPath(slug)} />
      <article className="panel t-paper">
        <div className="panel-inner vv-article">
          <section>
            <h2>How to choose</h2>
            <p>{cmp.decisionRule}</p>
            <div className="vv-table-wrap">
              <table className="vv-table cmp-table" aria-label={cmp.title}>
                <thead>
                  <tr>
                    <th scope="col">Question</th>
                    {[left, right].map((item) => (
                      <th scope="col" key={item.slug}>{item.term}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cmp.matrix.map((row) => (
                    <tr key={row.criterion}>
                      <th scope="row">{row.criterion}</th>
                      <td data-label={left.term}>{row.left}</td>
                      <td data-label={right.term}>{row.right}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h2 id="try-both-examples">Try both examples</h2>
            <p>{cmp.tryExamples}</p>
            <div className="vv-two-col">
              {[left, right].map((term) => (
                <section key={term.slug}>
                  <h3><Link className="sl-link" to={vocabTermPath(term)}>{term.term} →</Link></h3>
                  <VocabSpecimenLab term={term} compact />
                </section>
              ))}
            </div>
          </section>
          <RequestAndTest prompt={cmp.agentPrompt} test={cmp.manualCheck} />
          <Questions faq={cmp.faq} />
          <ReadingList title="References" links={vocabSources(left, right)} />
        </div>
      </article>
    </>
  );
}

export function VocabSkillPage() {
  const skill = renderVocabSkillMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, "https://vapor.town");
  return (
    <>
      <Opening label="Coding agent skill" title={VOCAB_SKILL_TITLE} summary={VOCAB_SKILL_LEAD} md="/vocab/skill.md">
        <div className="cta-row">
          <a href="/vocab/skill.md" download="SKILL.md" className="btn btn-primary">Download SKILL.md</a>
          <Copy text={skill} label="skill" />
        </div>
      </Opening>
      <section className="panel t-paper">
        <div className="panel-inner vv-article">
          <section>
            <h2>Use it in a project</h2>
            <p>Review the file, then save a copy at the path for your project. Both paths start at the repository root.</p>
            {VOCAB_SKILL_SETUP.map(({ name, docs, path }) => (
              <p key={path}><a className="sl-link" href={docs}>{name}</a> · <code>{path}</code></p>
            ))}
            <p>Ask the agent to use <code>vapor-design-vocab</code> to add a date filter. Tell it you need to read the
              results while choosing the range. Check whether you can dismiss the filter without losing the last applied dates.</p>
          </section>
          <section>
            <h2>Read the file</h2>
            <CodeBlock code={skill} lang="markdown" title="SKILL.md" className="vv-skill-preview" />
          </section>
        </div>
      </section>
    </>
  );
}

export function VocabRouterView({ splat = "" }: { readonly splat?: string }) {
  const clean = splat.split("/").filter(Boolean).join("/");
  if (!clean) return <VocabIndexPage />;
  if (clean === "skill") return <VocabSkillPage />;
  if (clean.startsWith("compare/")) return <VocabComparePage key={clean} slug={clean.slice("compare/".length)} />;
  const slug = clean.replace(/^defects\//, "");
  return <VocabTermPage key={clean} slug={slug} />;
}
