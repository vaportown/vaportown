// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../HarnessText";
import { useRef, useState } from "react";
import { NerdGlyph } from "@vaportown/ui";
import { archive, buildlogDay, byline, clock, type Excerpt } from "../../data/prompt-archive";
import {
  dayOf, mapMethod, mapPaper, relatedTo, topicOf, topics, type filterPrompts,
} from "../../data/prompt-map";
import { PromptGrid } from "./PromptGrid";

type MapProps = {
  interactive: boolean;
  results: ReturnType<typeof filterPrompts>;
  current: Excerpt | undefined;
  search: string;
  topicId: string;
  onSearch: (search: string) => void;
  onTopic: (topic: string) => void;
  onPick: (id: string) => void;
};

function Inspector({ entry, interactive, results, onPick }: Pick<MapProps, "interactive" | "results" | "onPick"> & { entry: Excerpt }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const day = dayOf(entry);
  const topic = topicOf(entry);
  const related = relatedTo(entry);

  function follow(id: string) {
    onPick(id);
    // On a phone the related list can be a full screen below the new excerpt.
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    });
  }
  return (
    <div className="pa-detail" data-topic={topic.id}>
      <div aria-live="polite" aria-atomic="true">
        <div className="pa-detail-head">
          <span className="pa-key">{topic.name}</span>
          <a href={"#prompt-" + entry.id}>Permalink</a>
        </div>
        <h2 tabIndex={-1} ref={heading}>{entry.change}</h2>
        <div className="pa-meta">
          <time dateTime={entry.timestamp}>{day.short} · {clock(entry)}</time> · {harnessText(byline(entry))}
        </div>
        <blockquote>{entry.quote}</blockquote>
        <div className="pa-evidence">
          <a href={entry.url}>Commit {entry.url.slice(-40, -33)} ↗</a>
          <a href={buildlogDay(day.iso)}>{day.short} in buildlog ↗</a>
        </div>
      </div>
      <div className="pa-related">
        <h3>Related prompts</h3>
        {related.map(other => {
          const content = <>
            <span className="pa-key" data-topic={topicOf(other).id}>{other.change}</span>
            {results.visible.has(other.id)
              ? <span aria-hidden="true">→</span>
              : <span className="pa-outside">Outside filters ↗</span>}
          </>;
          return interactive
            ? <button key={other.id} type="button" onClick={() => follow(other.id)}>{content}</button>
            : <a key={other.id} href={"#prompt-" + other.id}>{content}</a>;
        })}
      </div>
    </div>
  );
}

export function PromptMap({ interactive, results, current, search, topicId, onSearch, onTopic, onPick }: MapProps) {
  const input = useRef<HTMLInputElement>(null);
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const choices = [{ id: "", name: "All topics", count: results.total },
    ...topics.map(t => ({ id: t.id, name: t.name, count: results.counts.get(t.id) ?? 0 }))];
  const selected = topics.find(t => t.id === topicId);
  const count = results.entries.length;
  const overview = selected ?? (current && topicOf(current));

  function clear() {
    onSearch("");
    input.current?.focus();
  }

  return (
    <section id="prompt-map" aria-label="Prompt map" className="pa-map" tabIndex={-1}>
      <div className="pa-explorer">
        {interactive && <button type="button" className="pa-topic-toggle" aria-expanded={expanded}
          ref={toggle} aria-controls="prompt-topics" onClick={() => setExpanded(!expanded)}>
          <span className="pa-key" data-topic={topicId}>{selected?.name ?? "All topics"} · {count}</span>
          <NerdGlyph name="chevronDown" size="sm" />
        </button>}
        <div className="pa-topics" id="prompt-topics" role="group" aria-label="Topics">
          {choices.map(({ id, name, count }) => {
            const row = <><span className="pa-key" data-topic={id}>{name}</span><span>{count}</span></>;
            return interactive
              ? <button type="button" key={id} aria-pressed={topicId === id}
                  onClick={() => {
                    onTopic(id);
                    if (expanded) {
                      setExpanded(false);
                      toggle.current?.focus();
                    }
                  }}>{row}</button>
              : <div key={id}>{row}</div>;
          })}
        </div>
        <PromptGrid active={current?.id} topicId={topicId} visible={results.visible} interactive={interactive} onPick={onPick}>
          {interactive ? <div role="search" className="pa-search">
            <NerdGlyph name="search" size="sm" />
            <input id="prompt-search" ref={input} type="search" aria-label="Search the prompts"
              placeholder="Search prompts" value={search} onChange={e => onSearch(e.target.value)}
              onKeyDown={e => { if (e.key === "Escape") clear(); }} />
            {search && <button type="button" aria-label="Clear search" onClick={clear}>
              <NerdGlyph name="close" size="sm" />
            </button>}
          </div> : <span data-type="reading">Choose a cell to read the excerpt.</span>}
        </PromptGrid>
        {current
          ? <Inspector entry={current} interactive={interactive} results={results} onPick={onPick} />
          : <div className="pa-empty">
              <h2>No excerpts match</h2>
              <p>Try a different word or date{selected ? " or choose another topic" : ""}.</p>
              <button type="button" className="btn btn-compact" onClick={() => { onTopic(""); clear(); }}>
                Reset filters
              </button>
            </div>}
      </div>
      <div className="pa-caption">
        <span role="status">{count} of {archive.excerpts.length} excerpts</span>
        {overview && <p><strong>{overview.name}.</strong> {overview.summary}</p>}
        <details className="pa-method">
          <summary>How the map works</summary>
          {interactive && <p>Each dash stands for a word at the start of a prompt. Zoom in to read the words and drag to pan.
            Use the arrow keys to move between prompts, + and − to zoom, and 0 to fit the map.
            Following a related prompt outside the filters clears just the filters that hide it.</p>}
          <p>{mapMethod} We used t-SNE to place the points and{" "}
            <a href={mapPaper}>ShuffleSnap</a> to give each point its own cell. The positions approximate similarity.</p>
          <dl>{topics.map(t => <div key={t.id}>
            <dt className="pa-key" data-topic={t.id}>{t.name}</dt><dd data-type="reading">{t.summary}</dd>
          </div>)}</dl>
        </details>
      </div>
    </section>
  );
}
