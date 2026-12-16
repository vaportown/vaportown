// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import activity from "../data/prompt-activity.generated.json";
import {
  archive, buildlogDay, byline, clock, days, dayTitle, method, note, number, period,
  selectDays, share, study, totalPrompts, totalWords, type Excerpt,
} from "../data/prompt-archive";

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

function PromptStudy() {
  const longest = study.lengths.at(-1)!;
  return (
    <section id="prompt-lengths" className="pa-study" aria-labelledby="prompt-lengths-title">
      <div className="pa-study-intro">
        <h2 id="prompt-lengths-title">How long were the prompts?</h2>
        <p>
          Opening prompts had a median of <strong>{study.opening.median} words</strong>.
          Follow-ups dropped to <strong>{study.followUp.median}</strong>.
          The {longest.prompts} prompts over 250 words contributed <strong>{share(longest.words, totalWords)}</strong> of
          the {number(totalWords)} words in the study.
        </p>
        <p className="pa-meta">
          {number(study.opening.prompts)} openings · {number(study.followUp.prompts)} follow-ups
        </p>
      </div>
      <table className="pa-distribution">
        <caption>Share of prompts and words, by prompt length</caption>
        <thead><tr><th scope="col">Words</th><th scope="col">Prompts</th><th scope="col">All words</th></tr></thead>
        <tbody>
          {study.lengths.map(row => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td><div className="pa-quantity"><span>{share(row.prompts, totalPrompts)}</span>
                <meter aria-hidden="true" max={100} value={100 * row.prompts / totalPrompts} /></div></td>
              <td><div className="pa-quantity"><span>{share(row.words, totalWords)}</span>
                <meter aria-hidden="true" max={100} value={100 * row.words / totalWords} /></div></td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="pa-method"><summary>How the study counted prompts</summary><p>{method}</p></details>
    </section>
  );
}

export function PromptsPage({ interactive = true }: { interactive?: boolean }) {
  const [search, setSearch] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const selection = selectDays(search);
  const count = selection.reduce((sum, day) => sum + day.excerpts.length, 0);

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
        <header className="pa-cover">
          <div className="pa-bar">
            <a href="/buildlog">← Buildlog</a>
            <span>{period}</span>
          </div>
          <div className="pa-opening">
            <h1>{archive.title}</h1>
            <p>{archive.intro}</p>
          </div>
          <div className="pa-readings">
            <dl className="pa-summary">
              <div><dt>excerpts</dt><dd>{archive.excerpts.length}</dd></div>
              <div><dt>prompts studied</dt><dd>{number(totalPrompts)}</dd></div>
              <div><dt>median words</dt><dd>{study.median}</dd></div>
            </dl>
            <div className="pa-reading-links">
              <a className="pa-study-link" href="#prompt-lengths">Length study ↓</a>
              {activity.latestPromptAt && <a className="pa-study-link" href="#prompt-activity">Recent activity ↓</a>}
            </div>
          </div>
        </header>
        <div className="pa-columns">
          <aside className="pa-controls">
            {interactive && (
              <div role="search">
                <label htmlFor="prompt-search">Search the prompts</label>
                <input ref={input} id="prompt-search" type="search" value={search}
                  placeholder="Words, dates, agents"
                  onChange={e => setSearch(e.target.value)}
                  onKeyDown={e => { if (e.key === "Escape") clear(); }} />
                {search && <div className="pa-count">
                  <span role="status">{count} {count === 1 ? "match" : "matches"}</span>
                  <button type="button" onClick={clear}>Clear search</button>
                </div>}
              </div>
            )}
            {count > 0 && <nav aria-label="Dates in December">
              {selection.map(day => (
                <a key={day.iso} href={"#day-" + day.iso} aria-label={day.title + ", " + day.excerpts.length + " excerpts"}>
                  <span aria-hidden="true">{day.short}</span>
                  <span className="pa-day-count" aria-hidden="true">{day.excerpts.length}</span>
                </a>
              ))}
            </nav>}
          </aside>
          <div className="pa-log">
            {!count && <p className="pa-empty">No excerpts match. Try “browser” or clear the search to read all ten days.</p>}
            {selection.map(day => (
              <section key={day.iso} id={"day-" + day.iso}>
                <header className="pa-day">
                  <div className="pa-day-meta">
                    <time dateTime={day.iso}>{day.title}</time>
                    <a href={buildlogDay(day.iso)} aria-label={day.title + " in the buildlog"}>Buildlog ↗</a>
                  </div>
                  <h2>{day.theme}</h2>
                  <p>{day.prompts} prompts studied · {day.median} median words</p>
                </header>
                <ol>{day.excerpts.map(entry => <Prompt key={entry.id} entry={entry} />)}</ol>
              </section>
            ))}
          </div>
        </div>
        {activity.latestPromptAt && (
          <section id="prompt-activity" className="pa-study" aria-labelledby="prompt-activity-title">
            <div className="pa-study-intro">
              <h2 id="prompt-activity-title">Recent prompt activity</h2>
              <p>Daily human-prompt counts from the buildlog after December 13.</p>
              <p className="pa-meta">Latest recorded prompt{" "}
                <time dateTime={activity.latestPromptAt}>
                  {dayTitle(activity.latestPromptAt.slice(0, 10))} at {activity.latestPromptAt.slice(11, 16)} (UTC−4)
                </time>
              </p>
            </div>
            <table className="pa-distribution pa-activity" aria-labelledby="prompt-activity-title">
              <thead><tr><th scope="col">Day</th><th scope="col">Recorded prompts</th></tr></thead>
              <tbody>
                {activity.days.map(({ date, prompts }) => (
                  <tr key={date}>
                    <td><a href={buildlogDay(date)}>{dayTitle(date)}</a></td>
                    <td>{number(prompts)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        <PromptStudy />
        <footer className="pa-footer">
          <p>{note}</p>
          <div className="pa-bar">
            <div><a href="/prompts.md">Markdown</a>{" · "}<a href="/prompts.json">JSON</a></div>
            <a href="#prompts">Back to the start ↑</a>
          </div>
        </footer>
      </div>
    </article>
  );
}
