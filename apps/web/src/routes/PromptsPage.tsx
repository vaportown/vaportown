// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { archive, buildlogDay, byline, clock, note, period, selectDays, type Excerpt } from "../data/prompt-archive";

function Prompt({ entry }: { entry: Excerpt }) {
  const id = "prompt-" + entry.id;
  return (
    <li id={id} tabIndex={-1}>
      <div className="pa-byline">
        <a href={"#" + id} aria-label={"Link to the " + clock(entry) + " excerpt"}>
          <time dateTime={entry.timestamp}>{clock(entry)}</time>
        </a>
        {byline(entry)}
      </div>
      <blockquote>{entry.quote}</blockquote>
      <a className="pa-commit" href={entry.url}>
        {entry.change} <span aria-hidden="true">↗</span>
      </a>
    </li>
  );
}

export function PromptsPage({ interactive = true }: { interactive?: boolean }) {
  const [search, setSearch] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const selection = selectDays(search);
  const count = selection.reduce((sum, day) => sum + day.excerpts.length, 0);
  const filtering = search.trim().length > 0;

  function clear() {
    setSearch("");
    input.current?.focus();
  }

  useEffect(() => {
    // Back or Forward can restore a permalink hidden by the current filter.
    function reveal() {
      const id = window.location.hash.slice(1);
      if (!/^(prompt-|day-)/.test(id) || document.getElementById(id)) return;
      setSearch("");
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    }
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, []);

  return (
    <article className="t-paper pa-page" id="prompts">
      <link rel="stylesheet" href="/styles/prompts.css" precedence="page" />
      <div className="pa-book">
        <header>
          <div className="pa-bar">
            <a href="/buildlog">← Buildlog</a>
            <span>{period}</span>
          </div>
          <h1>{archive.title}</h1>
          <p>{archive.intro}</p>
        </header>
        <div className="pa-columns">
          <aside>
            {interactive && (
              <div role="search">
                <label htmlFor="prompt-search">Search the prompts</label>
                <input ref={input} id="prompt-search" type="search" value={search}
                  placeholder="Words, dates, agents"
                  onChange={e => setSearch(e.target.value)}
                  onKeyDown={e => { if (e.key === "Escape") clear(); }} />
              </div>
            )}
            <div className="pa-count">
              <span role="status">{count} {count === 1 ? "excerpt" : "excerpts"}</span>
              {search && <button type="button" onClick={clear}>Clear search</button>}
            </div>
            {count > 0 && (
              <nav aria-label="Dates in December">
                {selection.map(day => (
                  <a key={day.iso} href={"#day-" + day.iso}>
                    {day.short}
                    <span aria-hidden="true">{"▏".repeat(day.excerpts.length)}</span>
                    <span>{day.excerpts.length || "–"}</span>
                  </a>
                ))}
              </nav>
            )}
            <div className="pa-notes">
              <p>{note}</p>
              <a href="/prompts.md">Markdown</a>{" · "}<a href="/prompts.json">JSON</a>
            </div>
          </aside>
          <div className="pa-log">
            {!count && <p className="pa-empty">No excerpts match. Try “browser” or clear the search to read all ten days.</p>}
            {selection.map(day => (
              <section key={day.iso} id={"day-" + day.iso} className={day.excerpts.length ? "" : "pa-gap"}>
                <div className="pa-day">
                  <h2><time dateTime={day.iso}>{day.title}</time></h2>
                  <a href={buildlogDay(day.iso)} aria-label={day.title + " in the buildlog"}>
                    {day.excerpts.length ? "Buildlog →" : "Buildlog only →"}
                  </a>
                </div>
                {day.excerpts.length > 0 && (
                  <ol>{day.excerpts.map(entry => <Prompt key={entry.id} entry={entry} />)}</ol>
                )}
              </section>
            ))}
          </div>
        </div>
        <footer className="pa-bar">
          <a href="#prompts">Back to the start ↑</a>
          <a href="/buildlog">Read the buildlog →</a>
        </footer>
      </div>
    </article>
  );
}
