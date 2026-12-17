// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  VOCAB_PILLARS, vocabComparisonMdPath, vocabComparisonPath, vocabTermMdPath, vocabTermPath,
  type VocabFaqItem, type VocabPromptPair, type VocabSource,
} from "@vaportown/contracts";
import {
  VOCAB_LOOK_COMMAND, VOCAB_LOOK_NOTE,
  VOCAB_SKILL_TITLE, VOCAB_SKILL_LEAD, VOCAB_SKILL_SETUP, renderVocabSkillMarkdown, vocabExercises, vocabSources,
} from "@vaportown/domain";
import "@vaportown/ui/primitives.css";
import { CodeBlock } from "../components/CodeBlock";
import { useCodeCopy } from "../components/CodeCopyButton";
import { applyDocumentMeta } from "../lib/page-meta";
import type { VocabSection } from "../lib/vocab-search";
import { VocabSpecimenLab } from "../components/vocab/VocabSpecimenLab";
import {
  VOCAB_COMPARISONS, VOCAB_TERMS, getVocabComparisonBySlug, getVocabComparisonsForTerm, getVocabTermBySlug,
} from "../data/vocab";
import "../styles/vocab.css";
import "../components/vocab/example.css";

function VocabNotFound({ slug }: { readonly slug: string }) {
  return (
    <section className="panel t-paper vv-detail-body">
      <div className="panel-inner">
        <h1 className="docs-title">No glossary entry for “{slug}”</h1>
        <Link to="/vocab" className="btn btn-primary">Find a term</Link>
      </div>
    </section>
  );
}

function Copy({ text, label }: { readonly text: string; readonly label: "request" | "skill" }) {
  const manual = useRef<HTMLTextAreaElement>(null);
  const { copy, copied } = useCodeCopy({ text, lang: label === "skill" ? "markdown" : "text", onCopyError: selectText });
  function selectText() {
    manual.current?.focus();
    manual.current?.select();
  }
  useEffect(() => {
    if (copied === false) selectText();
  }, [copied]);
  return (
    <>
      <button type="button" className="btn btn-primary" aria-live="polite" onClick={copy}>
        {copied ? "Copied" : "Copy"} {label}
      </button>
      {copied === false && (
        <label className="vv-copy-recovery">
          Select the text and copy it manually.
          <textarea data-type="code" ref={manual} readOnly value={text} rows={4} />
        </label>
      )}
    </>
  );
}

function Opening({ section, label, title, summary, md, children }: {
  readonly section?: VocabSection;
  readonly label?: string;
  readonly title: string;
  readonly summary: string;
  readonly md: string;
  readonly children?: ReactNode;
}) {
  const skill = md === "/vocab/skill.md";
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // A reader following a result should reach the example links before the site menu.
    if (!location.hash && history.state?.__TSR_index > 0 && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [md]);
  useEffect(() => {
    if (skill) return; // The index and skill have entries in ROUTE_PAGE_META.
    const path = md.slice(0, -3);
    const slug = path.slice(path.lastIndexOf("/") + 1);
    const comparison = section === "compare";
    applyDocumentMeta({
      canonicalPath: path, markdownHref: md, ogType: "article",
      title: `${title} · UI design · Vapor`, description: summary,
      ogImage: `/vocab/og/${comparison ? "compare-" : ""}${slug}.png`,
      ogAlt: `${title} and ${comparison ? "how to choose" : "a manual test"}`,
    });
  }, [md, section, skill, summary, title]);

  return (
    <header className="panel t-dark vv-detail-header">
      <div className="panel-inner vv-detail-hero">
        <div className="vv-heading">
          <nav aria-label="Breadcrumb" className="vv-resources">
            <Link to="/vocab" className="sl-link">UI design glossary</Link>
            {label && <span>/ {label}</span>}
            {section && (
              <>
                <span aria-hidden="true">/</span>
                <Link to="/vocab" search={{ section }} className="sl-link">
                  {section === "compare" ? "Comparisons" : VOCAB_PILLARS.find((group) => group.id === section)?.shortLabel}
                </Link>
              </>
            )}
          </nav>
          <div className="vv-resources">
            <a className="sl-link" href={md}>{skill ? "Open SKILL.md" : "Markdown"}</a>
            {!skill && <Link to="/vocab/$" params={{ _splat: "skill" }} className="sl-link">Coding agent skill</Link>}
          </div>
        </div>
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        <p className="vv-term-summary">{summary}</p>
        {children}
      </div>
    </header>
  );
}

function RequestAndTest({ prompt, test }: { readonly prompt: VocabPromptPair; readonly test: string }) {
  return (
    <section id="write-the-request">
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
        {links.map(({ title, href }) => <li key={href}><a className="sl-link" href={href}>{harnessText(title)}</a></li>)}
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
        section={term.pillar}>
        {term.aka.length > 0 && <p className="vv-term-summary">Also called {term.aka.join(", ")}.</p>}
        <nav className="vv-detail-meta" aria-label="On this page and related comparisons">
          <a className="sl-link" href="#example">Try the example</a>
          <a className="sl-link" href="#write-the-request">Request and test</a>
          {comparisons.map((item) => (
            <Link key={item.slug} to={vocabComparisonPath(item.slug)} className="sl-link">{item.title} →</Link>
          ))}
        </nav>
      </Opening>
      <article className={term.specimenKind === "defect-page-scroll" ? "panel t-paper vv-detail-body vv-panel-overflow" : "panel t-paper vv-detail-body"}>
        <div className="panel-inner vv-article">
          <section id="example" aria-label="Example">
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
      <Opening title={cmp.title} summary={cmp.summary} section="compare" md={vocabComparisonMdPath(slug)}>
        <nav className="vv-detail-meta" aria-label="On this page">
          <a href="#try-both-examples" className="sl-link">Try both examples</a>
          <a href="#how-to-choose" className="sl-link">How to choose</a>
          <a href="#write-the-request" className="sl-link">Request and test</a>
        </nav>
      </Opening>
      <article className="panel t-paper vv-detail-body">
        <div className="panel-inner vv-article">
          <section>
            <h2 id="try-both-examples">Try both examples</h2>
            <p>{cmp.tryExamples}</p>
            <div className="vv-two-col">
              {[left, right].map((term) => (
                <section key={term.slug}>
                  <VocabSpecimenLab term={term} comparisonTitle={
                    <h3><Link className="sl-link" to={vocabTermPath(term)}>{term.term} →</Link></h3>
                  } />
                </section>
              ))}
            </div>
          </section>
          <section>
            <h2 id="how-to-choose">How to choose</h2>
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
                      <td data-label={left.term} data-type="reading">{row.left}</td>
                      <td data-label={right.term} data-type="reading">{row.right}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
              <p key={path}><a className="sl-link" href={docs}>{harnessText(name)}</a> · <code>{path}</code></p>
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

export function VocabRouterView({ splat }: { readonly splat: string }) {
  const clean = splat.split("/").filter(Boolean).join("/");
  if (clean === "skill") return <VocabSkillPage />;
  if (clean.startsWith("compare/")) return <VocabComparePage key={clean} slug={clean.slice("compare/".length)} />;
  const slug = clean.replace(/^defects\//, "");
  return <VocabTermPage key={clean} slug={slug} />;
}
