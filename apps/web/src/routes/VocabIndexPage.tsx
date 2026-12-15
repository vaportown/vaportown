// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState, type RefObject } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { vocabComparisonPath, vocabTermPath } from "@vaportown/contracts";
import { VOCAB_INDEX_LEAD, VOCAB_INDEX_TITLE } from "@vaportown/domain";
import { NerdGlyph, SegmentedControl, Tabs } from "@vaportown/ui";
import "@vaportown/ui/primitives.css";
import { getVocabTermBySlug } from "../data/vocab";
import { readVocabFilters, searchVocab, vocabSections, type VocabEntry } from "../lib/vocab-search";
import { VocabCardGlyph } from "../components/vocab/VocabCardGlyph";
import "../styles/vocab.css";

const samples = [
  ["popover", "Dates"], ["flex-truncation", "File name"], ["optical-alignment", "Play icon"],
] as const;

function ExampleRequests() {
  return (
    <details className="vv-samples">
      <summary>Example requests</summary>
      <Tabs ariaLabel="Example requests" items={samples.map(([id, label]) => {
        const term = getVocabTermBySlug(id)!;
        return {
          id, label,
          content: (
            <div className="vv-demo">
              <VocabCardGlyph term={term} />
              <div>
                <p className="vv-demo-draft">“{term.agentPrompts.vague}”</p>
                <p>“{term.agentPrompts.precise}”</p>
                <Link to={vocabTermPath(term)} className="sl-link">Try the example</Link>
              </div>
              {id === "popover" && (
                <p>{VOCAB_INDEX_LEAD} <Link className="sl-link" to={vocabComparisonPath("popover-vs-tooltip")}>Popover vs. tooltip</Link></p>
              )}
            </div>
          ),
        };
      })} />
    </details>
  );
}

// Match the history entry so a fresh visit to the same URL still starts at the top.
let previousResult: { key: string; href: string } | undefined;

function EntryList({ entries, definitions, field }: {
  readonly entries: readonly VocabEntry[];
  readonly definitions: boolean;
  readonly field: RefObject<HTMLInputElement | null>;
}) {
  const key = useRouterState({ select: (state) => state.location.state.__TSR_key });
  return (
    <div className="vv-entry-list" data-view={definitions ? "definitions" : "visual"}>
      {entries.map((entry) => (
        <Link key={entry.href} to={entry.href} className="vv-result" aria-label={entry.title}
          aria-description={definitions ? entry.summary : undefined}
          onClick={(event) => {
            if (key && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
              previousResult = { key, href: entry.href };
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") field.current?.focus();
          }}
        >
          {!definitions && (
            <span className="vv-preview">
              {entry.examples.map((term) => <VocabCardGlyph key={term.slug} term={term} />)}
            </span>
          )}
          <span className="vv-result-title">{entry.title}</span>
          {definitions && <span className="vv-definition">{entry.summary}</span>}
          <NerdGlyph name="arrowRight" />
        </Link>
      ))}
    </div>
  );
}

export function VocabIndexPage() {
  const field = useRef<HTMLInputElement>(null);
  const sectionButton = useRef<HTMLButtonElement>(null);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const results = useRef<HTMLDivElement>(null);
  const search = useRouterState({ select: (state) => state.location.search });
  const key = useRouterState({ select: (state) => state.location.state.__TSR_key });
  const navigate = useNavigate({ from: "/vocab" });
  const { query, section, definitions } = readVocabFilters(search);
  const matches = searchVocab(query);
  const entries = section ? matches.filter((entry) => entry.section === section) : matches;
  const groups = vocabSections.map((group) => ({
    ...group, entries: matches.filter((entry) => entry.section === group.id),
  }));
  const first = query.trim() && entries[0];

  useEffect(() => {
    if (!previousResult || previousResult.key !== key) return;
    const link = results.current?.querySelector<HTMLAnchorElement>(`a[href="${previousResult.href}"]`);
    if (!link) return;
    previousResult = undefined;
    link.focus({ preventScroll: true });
    const bounds = link.getBoundingClientRect();
    if (bounds.top < 100 || bounds.bottom > window.innerHeight) {
      link.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [key]);

  function filter(filters: Partial<ReturnType<typeof readVocabFilters>>) {
    const next = { query, section, definitions, ...filters };
    if (results.current && results.current.getBoundingClientRect().top < 0) {
      results.current.scrollIntoView({ block: "start", behavior: "instant" });
    }
    void navigate({
      to: "/vocab", replace: true, resetScroll: false, hash: true,
      search: { ...search, q: next.query || undefined, section: next.section, view: next.definitions ? "definitions" : undefined },
    });
  }

  function reset(keepQuery = false) {
    setSectionsOpen(false);
    filter({ query: keepQuery ? query : "", section: undefined });
    field.current?.focus();
  }

  function chooseSection(value?: VocabEntry["section"]) {
    filter({ section: value });
    if (sectionsOpen) {
      setSectionsOpen(false);
      sectionButton.current?.focus({ preventScroll: true });
    }
  }

  return (
    <section className="panel t-paper vv-catalog">
      <div className="panel-inner vv-index">
        <div className="vv-heading">
          <h1>{VOCAB_INDEX_TITLE}</h1>
          <div className="vv-resources">
            <Link to="/vocab/$" params={{ _splat: "skill" }} className="sl-link">Agent skill</Link>
            <a href="/vocab.md" className="sl-link">Markdown</a>
            <a href="/vocab/llms.txt" className="sl-link">Short index</a>
          </div>
        </div>
        <div className="vv-intro">
          <p>Find a UI pattern, compare two options, or diagnose a problem.</p>
          <ExampleRequests />
        </div>
        <div className="vv-toolbar" id="find">
          <div className="vv-search-wrap">
            <NerdGlyph name="search" />
            <input
              type="search" ref={field} aria-label="Search the glossary" className="vv-search"
              placeholder="Search terms or symptoms" value={query}
              aria-describedby={first ? "vv-search-tip" : undefined}
              onChange={(event) => filter({ query: event.target.value })}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  filter({ query: "" });
                } else if (event.key === "Enter" && first) {
                  event.preventDefault();
                  results.current?.querySelector<HTMLAnchorElement>("a")?.click();
                }
              }}
            />
          </div>
          <div className="vv-results-status" data-filtered={!!query || !!section}>
            <span role="status">
              {entries.length} {entries.length === 1 ? "entry" : "entries"}
              {section && <span className="vv-section-name"> in {groups.find((group) => group.id === section)?.shortLabel}</span>}
            </span>
            <button type="button" onClick={() => reset()} disabled={!query && !section} className="btn btn-compact">Reset</button>
          </div>
          <button type="button" ref={sectionButton} className="btn btn-compact vv-section-button"
            aria-expanded={sectionsOpen} aria-controls="vv-sections" onClick={() => setSectionsOpen(!sectionsOpen)}>
            Sections <NerdGlyph size="sm" name={sectionsOpen ? "chevronDown" : "chevronRight"} />
          </button>
          <SegmentedControl size="sm" ariaLabel="Show glossary entries as"
            value={definitions ? "definitions" : "visual"}
            onChange={(value) => filter({ definitions: value === "definitions" })}
            options={[{ value: "visual", label: "Visual" }, { value: "definitions", label: "Definitions" }]}
          />
        </div>
        <div role="group" id="vv-sections" className="vv-filters" data-expanded={sectionsOpen} aria-label="Glossary sections"
          onKeyDown={(event) => {
            if (event.key === "Escape" && sectionsOpen) {
              setSectionsOpen(false);
              sectionButton.current?.focus();
            }
          }}>
          <button type="button" className="btn btn-compact" onClick={() => chooseSection()} aria-pressed={!section}>
            All <span>{matches.length}</span>
          </button>
          {groups.map(({ id, shortLabel, entries: items }) => (
            <button key={id} type="button" className="btn btn-compact" onClick={() => chooseSection(id)} aria-pressed={section === id}>
              {shortLabel} <span>{items.length}</span>
            </button>
          ))}
        </div>
        <div className="vv-results" ref={results}>
          {!entries.length ? (
            <div className="vv-empty">
              {matches.length ? (
                <>
                  <h2>No matches in {groups.find((group) => group.id === section)?.shortLabel}</h2>
                  <button type="button" className="btn btn-primary" onClick={() => reset(true)}>
                    Show {matches.length} {matches.length === 1 ? "match" : "matches"} in all sections
                  </button>
                </>
              ) : <p>No matches. Try a different term, a CSS property, or a symptom like “text cut off”.</p>}
            </div>
          ) : first ? (
            <section>
              <div className="vv-group-heading">
                <h2>Search results</h2>
                <span id="vv-search-tip">Enter opens {first.title}</span>
              </div>
              <EntryList entries={entries} definitions={definitions} field={field} />
            </section>
          ) : groups.map(({ id, label, description, entries: items }) => (
            (!section || section === id) && (
              <section key={id}>
                <div className="vv-group-heading">
                  <h2>{label}</h2>
                  {!section && id !== groups[0]?.id && (
                    <button type="button" className="btn btn-compact" onClick={() => {
                      field.current?.focus({ preventScroll: true });
                      field.current?.closest(".vv-index")?.scrollIntoView({ block: "start", behavior: "instant" });
                    }}>Back to search</button>
                  )}
                </div>
                {section && description && <p>{description}</p>}
                <EntryList entries={items} definitions={definitions} field={field} />
              </section>
            )
          ))}
        </div>
      </div>
    </section>
  );
}
