// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { useRef, useState } from "react";
import { NerdGlyph, SegmentedControl, Tabs } from "@vaportown/ui";
import { SearchSelect } from "@vaportown/ui/SearchSelect";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { CompareTable } from "../components/CompareTable";
import { GuideMarks, toolMark } from "../components/CompareMarks";
import { COMPARE_INDEX_TITLE, COMPARISON_GROUPS, type ComparisonGroup } from "../data/compare-groups";
import { findComparisons } from "../lib/compare-guides";
import "@vaportown/ui/primitives.css";
import "../styles/compare.css";

const viewLabel = "Compare by task";
const orderOptions = [
  { value: "default", label: "Default" },
  { value: "name", label: "A–Z" },
  { value: "topic", label: "By topic" },
];

function GuideList() {
  const search: Record<string, unknown> = useRouterState({ select: state => state.location.search });
  const navigate = useNavigate({ from: "/compare" });
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(typeof search.q === "string" ? search.q : "");
  const order = search.order === "name" || search.order === "topic" ? search.order : "default";
  const { guides, tables } = findComparisons(query, order);
  const count = guides.length + tables.length;

  function change(text: string, sort: string = order) {
    setQuery(text);
    void navigate({
      replace: true, resetScroll: false, hash: true, hashScrollIntoView: false,
      search: { ...(text && { q: text }), ...(sort !== "default" && { order: sort }) },
    });
  }

  function clear() {
    change("");
    field.current?.focus();
  }

  return (
    <>
      <div className="compare-toolbar">
        <div className="compare-search" role="search" aria-label="Comparison guides">
          <NerdGlyph name="search" size="sm" />
          <input ref={field} type="search" value={query} aria-label="Search comparisons"
            placeholder="Find a tool or topic…" autoComplete="off" spellCheck={false}
            onChange={event => change(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Escape" && query) {
                event.preventDefault();
                clear();
              }
            }} />
          {query && (
            <button type="button" aria-label="Clear search" onClick={clear}>
              <NerdGlyph name="close" size="sm" />
            </button>
          )}
        </div>
        <span role="status" className="compare-count">
          {count} {query ? (count === 1 ? "result" : "results") : "guides"}
        </span>
        <SegmentedControl ariaLabel="Sort comparisons" value={order} options={orderOptions}
          onChange={value => change(query, value)} />
      </div>
      {guides.length > 0 && (
        <ul className="compare-results" data-type="ui" aria-label="Head-to-head guides">
          {guides.map(({ item, tools }) => (
            <li key={item.slug}>
              <Link to="/compare/$slug" params={{ slug: item.slug }} aria-label={[item.navLabel, ...tools].join(", ")}>
                <GuideMarks slug={item.slug} />
                <div className="compare-name">
                  <span>{item.category}</span>
                  <h2>{item.navLabel}</h2>
                </div>
                <p>
                  {tools.length > 0 && <strong>{tools.join(", ")}</strong>}
                  {harnessText(item.description)}
                </p>
                <NerdGlyph name="arrowRight" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {tables.length > 0 && (
        <nav className="compare-matches" aria-label="Matching tables">
          {tables.map(({ group, tools }) => (
            <Link key={group.id} to="/compare" hash={group.id} search>
              <strong>{group.label}</strong>
              <span>{harnessText(tools.join(", ") || group.title)}</span>
              <NerdGlyph name="arrowRight" />
            </Link>
          ))}
        </nav>
      )}
      {count === 0 && (
        <div className="compare-empty">
          <p>No comparisons match your search.</p>
          <button type="button" className="btn" onClick={clear}>Show all guides</button>
        </div>
      )}
    </>
  );
}

function GroupTable({ group }: { group: ComparisonGroup }) {
  return (
    <section className="compare-group">
      <h2>{group.title}</h2>
      <p>{harnessText(group.scope)}</p>
      <CompareTable {...group} mark={toolMark} />
      <div className="compare-links">
        <a href={group.article[0]} className="sl-link">{harnessText(group.article[1])} →</a>
        {group.id === "trail" && (
          <Link to="/tools/$slug" params={{ slug: "agent-cost-calculator" }} className="sl-link">
            Open the cost calculator →
          </Link>
        )}
      </div>
    </section>
  );
}

export function ComparePage() {
  const hash = useRouterState({ select: state => state.location.hash });
  const navigate = useNavigate({ from: "/compare" });
  const views = [
    { id: "deep-dives", label: "All guides", keepMounted: true, content: <GuideList /> },
    ...COMPARISON_GROUPS.map(group => ({
      id: group.id, label: group.label, content: <GroupTable group={group} />,
    })),
  ];
  const selected = views.find(view => view.id === hash) ?? views[0]!;
  function show(id: string) {
    void navigate({ search: true, hash: id, replace: true, resetScroll: false, hashScrollIntoView: false });
  }
  return (
    <>
      <section className="panel t-paper compare">
        <div className="panel-inner">
          <header className="compare-header">
            <div className="compare-meta">
              <h1 className="section-title">{COMPARE_INDEX_TITLE}</h1>
              <a href="/compare.md" className="sl-link">Read Markdown</a>
            </div>
            <p>Search for a pair of tools, or choose a table to compare how each tool works and when to use it.</p>
          </header>
          <div className="compare-menu">
            <span>{viewLabel}</span>
            <SearchSelect aria-label={viewLabel} data-search-placeholder="Find a table…"
              value={selected.id} onChange={event => show(event.target.value)}>
              {views.map(view => <option key={view.id} value={view.id}>{view.label}</option>)}
            </SearchSelect>
          </div>
          <Tabs ariaLabel={viewLabel} selectedKey={selected.id} onSelectionChange={show}
            items={views.map(view => ({ ...view, anchorId: view.id }))} />
        </div>
      </section>
      <section className="panel t-light compare compare-browsers" id="browsers">
        <div className="panel-inner">
          <div>
            <h2>Compare Vapor Browser with Chrome agent setups</h2>
            <p>Choose a separate work profile on your Mac or use Chrome when you need its extensions.</p>
          </div>
          <div className="compare-links">
            <Link to="/browser" hash="compare" className="btn btn-primary">
              <span>Compare Vapor Browser</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/download" className="btn">Download Vapor</Link>
          </div>
        </div>
      </section>
    </>
  );
}
