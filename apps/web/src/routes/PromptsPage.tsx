// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { useEffect, useState } from "react";
import { VaporPlume } from "../components/VaporMark";
import { PromptMap } from "../components/prompts/PromptMap";
import { filterPrompts, promptById, topicOf } from "../data/prompt-map";
import activity from "../data/prompt-activity.generated.json";
import {
  archive, buildlogDay, byline, clock, days, dayTitle, method, note, number, period,
  share, study, totalPrompts, totalWords, type Excerpt,
} from "../data/prompt-archive";

function Prompt({ entry, onPick }: { entry: Excerpt; onPick: ((id: string) => void) | undefined }) {
  const topic = topicOf(entry);
  const id = "prompt-" + entry.id;
  return (
    <li id={id} tabIndex={-1}>
      <div className="pa-byline">
        <a href={"#" + id} aria-label={"Link to the " + clock(entry) + " excerpt"}>
          <time dateTime={entry.timestamp}>{clock(entry)}</time>
        </a>
        <span>{harnessText(byline(entry))}</span>
        {onPick
          ? <a className="pa-key" data-topic={topic.id} href="#prompt-map"
              aria-label={topic.name + ", show on the map, " + entry.change} onClick={() => onPick(entry.id)}>{topic.name} ↑</a>
          : <span className="pa-key" data-topic={topic.id}>{topic.name}</span>}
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
          The study covered <strong>{number(totalPrompts)} prompts</strong> with a median of <strong>{study.median} words</strong>.
          Opening prompts had a median of <strong>{study.opening.median} words</strong>.
          Follow-ups dropped to <strong>{study.followUp.median}</strong>.
          The {longest.prompts} prompts over 250 words contributed <strong>{share(longest.words, totalWords)}</strong> of
          the {number(totalWords)} words in the study.
        </p>
        <p className="pa-meta" data-type="ui">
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
      <details className="pa-method"><summary>How the study counted prompts</summary><p>{harnessText(method)}</p></details>
    </section>
  );
}

export function PromptsPage({ interactive = true }: { interactive?: boolean }) {
  const [search, setSearch] = useState("");
  const [topicId, setTopicId] = useState("");
  const [picked, setPicked] = useState(archive.excerpts[0]!.id);
  const results = filterPrompts(search, topicId);
  const current = results.visible.has(picked) ? promptById.get(picked) : results.entries[0];

  function pick(id: string) {
    if (!results.visible.has(id)) {
      if (topicId && topicOf(promptById.get(id)!).id !== topicId) setTopicId("");
      if (search && !filterPrompts(search, "").visible.has(id)) setSearch("");
    }
    setPicked(id);
  }

  useEffect(() => {
    // A bookmark may refer to a prompt hidden by a later search.
    function reveal() {
      const id = window.location.hash.slice(1);
      if (id === "prompts") {
        setPicked(archive.excerpts[0]!.id);
        return;
      }
      const key = id.startsWith("prompt-") ? id.slice(7) : "";
      if (promptById.has(key)) setPicked(key);
      else if (!days.some(day => id === "day-" + day.iso)) return;
      if (document.getElementById(id)) return;
      setSearch("");
      setTopicId("");
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, []);

  return (
    <article className="panel t-paper pa-page" id="prompts">
      <link rel="stylesheet" href="/styles/prompts.css?v=91e31c8467ad" precedence="page" />
      <div className="panel-inner">
        <header className="pa-cover">
          <div className="pa-mast">
            <span><VaporPlume /> Prompt archive</span>
            <span>{period} · UTC−4</span>
          </div>
          <div className="pa-opening">
            <div>
              <h1>{archive.title}</h1>
              <nav aria-label="Archive links">
                <a href="/buildlog">← Buildlog</a>
                <a href="#excerpts">By day ↓</a>
                <a href="#prompt-lengths" aria-label="Length study ↓"><span>Length </span>study ↓</a>
                {activity.latestPromptAt && <a href="#prompt-activity" aria-label="Recent activity ↓"><span>Recent </span>activity ↓</a>}
              </nav>
            </div>
            <p>Explore {archive.excerpts.length} excerpts by topic. Select a cell to read the prompt, find similar requests, and see the related commit.</p>
          </div>
        </header>
        <PromptMap interactive={interactive} results={results} current={current} search={search}
          topicId={topicId} onSearch={setSearch} onTopic={setTopicId} onPick={pick} />
        <div className="pa-columns" id="excerpts">
          <aside className="pa-controls">
            <h2>By day</h2>
            {interactive && (search || topicId) && <button type="button" onClick={() => { setSearch(""); setTopicId(""); }}>
              Reset filters
            </button>}
            <nav aria-label="Dates in December">
              {results.selection.map(day => (
                <a key={day.iso} href={"#day-" + day.iso} aria-label={day.title + ", " + day.excerpts.length +
                    (day.excerpts.length === 1 ? " excerpt" : " excerpts")}>
                  <span aria-hidden="true">{day.short}</span>
                  <span className="pa-day-count" aria-hidden="true">{day.excerpts.length}</span>
                </a>
              ))}
            </nav>
            <a className="pa-up" href="#prompt-map">Back to map ↑</a>
          </aside>
          <div className="pa-log">
            {!results.entries.length && <p>No days match the current filters.</p>}
            {results.selection.map(day => (
              <section key={day.iso} id={"day-" + day.iso}>
                <header className="pa-day">
                  <div className="pa-day-meta">
                    <time dateTime={day.iso}>{day.title}</time>
                    <a href={buildlogDay(day.iso)} aria-label={day.title + " in the buildlog"}>Buildlog ↗</a>
                  </div>
                  <h2>{day.theme}</h2>
                  <p data-type="ui">{day.prompts} prompts studied · {day.median} median words</p>
                </header>
                <ol data-type="ui">{day.excerpts.map(entry =>
                  <Prompt key={entry.id} entry={entry} onPick={interactive ? pick : undefined} />)}</ol>
              </section>
            ))}
          </div>
        </div>
        {activity.latestPromptAt && (
          <section id="prompt-activity" className="pa-study" aria-labelledby="prompt-activity-title">
            <div className="pa-study-intro">
              <h2 id="prompt-activity-title">Recent prompt activity</h2>
              <p>Daily human-prompt counts from the buildlog after December 13.</p>
              <p className="pa-meta" data-type="ui">Latest recorded prompt{" "}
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
