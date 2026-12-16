// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import type { VisionDataset } from "@vaportown/contracts";
import { isVisionDataset, visionExamples } from "@vaportown/domain";
import { VisionCalendar } from "../components/VisionCalendar";
import { VisionArchive } from "../components/VisionArchive";
import { meta, theses } from "../data/vision.generated.json";
import visionCaptureUrl from "../data/vision.generated.json?url";

let cachedVision: VisionDataset | null = null;
let pendingVision: Promise<VisionDataset> | null = null;

function loadVisionCapture(retry = false): Promise<VisionDataset> {
  if (cachedVision && !retry) return Promise.resolve(cachedVision);
  if (!pendingVision || retry) {
    pendingVision = fetch(visionCaptureUrl, { cache: retry ? "reload" : "force-cache" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Vision dataset unavailable");
        const raw: unknown = await res.json();
        if (!isVisionDataset(raw) || raw.meta.updatedAt !== meta.updatedAt) throw new Error("Vision dataset malformed");
        cachedVision = raw;
        return raw;
      })
      .catch((err) => {
        pendingVision = null;
        throw err;
      });
  }
  return pendingVision;
}

export function VisionPage() {
  const [dataset, setDataset] = useState(cachedVision);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    loadVisionCapture(attempt > 0).then(
      value => { if (active) setDataset(value); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [attempt]);
  return <VisionReading dataset={dataset} interactive failed={failed}
    retry={() => { setFailed(false); setAttempt(n => n + 1); }} />;
}

type ReadingProps = {
  readonly dataset: VisionDataset | null;
  readonly interactive?: boolean;
  readonly failed?: boolean;
  readonly retry?: () => void;
};

// The first paint and interactive route share the essay. Only the archive
// depends on the separate request for the source records.
export function VisionReading({ dataset, interactive = false, failed, retry }: ReadingProps) {
  const article = useRef<HTMLElement>(null);
  const restoreAnchor = useRef(true);
  useEffect(() => {
    const root = article.current!;
    let frame = 0;
    function follow() {
      if (!location.hash) return;
      const target = document.getElementById(location.hash.slice(1)) ?? root.querySelector<HTMLElement>(".vv-retry");
      if (!target || !root.contains(target)) return;
      if (target.hidden) target.dispatchEvent(new Event("vision-reveal", { bubbles: true }));
      for (let el: HTMLElement | null = target; el && el !== root; el = el.parentElement) {
        if (el instanceof HTMLDetailsElement) el.open = true;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        restoreAnchor.current = false;
        target.scrollIntoView({ block: "start", behavior: "instant" });
        if (target instanceof HTMLDetailsElement) target.querySelector("summary")?.focus({ preventScroll: true });
      });
    }
    // Re-open a citation even on a second visit to the same fragment.
    const repeat = (e: MouseEvent) => {
      const link = e.target instanceof Element && e.target.closest("a");
      if (link && link.hash && link.href === location.href && !e.metaKey && !e.ctrlKey && !e.shiftKey) follow();
    };
    // A late collection of notes must not move a reader who has already
    // scrolled away from the chapter named in the address.
    const hash = document.getElementById(location.hash.slice(1));
    if (restoreAnchor.current || hash?.closest(".vv-archive")) follow();
    window.addEventListener("hashchange", follow);
    root.addEventListener("click", repeat);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", follow);
      root.removeEventListener("click", repeat);
    };
  }, [dataset, failed]);

  return (
    <article ref={article} id="manifesto" className="t-paper vv-page">
      <link rel="stylesheet" href="/styles/vision.css" precedence="page" />
      <div className="vv-book">
        <header className="vv-cover">
          <div className="vv-opening">
            <div className="vv-label">On personal computing</div>
            <h1>{meta.title}</h1>
            <p className="vv-lead">{meta.subtitle}</p>
            <p>{meta.homebrewPreamble}{" "}
              <a className="vv-ref" href="#homebrew-1975">Club newsletter</a>
            </p>
            <p>{meta.belief}</p>
          </div>
          <VisionCalendar interactive={interactive} />
        </header>
        <nav className="vv-nav" aria-label="Manifesto">
          <a href="#theses">The essay</a>
          <a href="#ledger">What ships</a>
          <a href="#lineage">Reading list</a>
          <a href="#prompts">Prompts</a>
          <a href="/vision.md">Markdown</a>
        </nav>
        <div id="theses">
          {theses.map(chapter => {
            const example = visionExamples[chapter.id];
            return (
              <section className="vv-thesis-card" key={chapter.id} id={chapter.id}>
                <div className="vv-prose">
                  <h2>{chapter.title}</h2>
                  <p>{chapter.claim}</p>
                  {chapter.narrative.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
                </div>
                <aside className="vv-margin">
                  <h3>{chapter.marginNote.label}</h3>
                  <p>{chapter.marginNote.body}</p>
                  {example && <a className="vv-more" href={example.href.replace(/^\/vision#/, "#")}>{example.label} <span aria-hidden="true">→</span></a>}
                  {chapter.id === "thesis-04-rigor" && (
                    <p><a href="/examples/loan_dates.py" download>Save loan_dates.py</a> and run <code>python3 loan_dates.py</code> for all seven loans.</p>
                  )}
                  {dataset && <details className="vv-cites" data-example={chapter.id}>
                    <summary>Notes and sources</summary>
                    <p>{chapter.homebrewBenchNote}</p>
                    <ul>
                      {dataset.lineage.filter(n => chapter.linkedLineageIds.includes(n.id)).map(n =>
                        <li key={n.id}><a href={"#" + n.id}>{n.thinker}, {n.yearLabel}</a></li>)}
                      {dataset.prompts.filter(n => chapter.linkedPromptIds.includes(n.id)).map(n =>
                        <li key={n.id}><a href={"#prompt-" + n.id}>Prompt · {n.title}</a></li>)}
                      {dataset.sources.filter(n => chapter.linkedSourceIds.includes(n.id)).map(n =>
                        <li key={n.id}><a href={n.url}>{n.title}</a></li>)}
                    </ul>
                  </details>}
                </aside>
              </section>
            );
          })}
        </div>
        <div className="vv-colophon">
          <p>{meta.interpreterNote}</p>
          <time dateTime={meta.updatedAt}>{meta.updatedAt.slice(0, 10)}</time>
        </div>
        {dataset ? <VisionArchive data={dataset} interactive={interactive} /> : failed ? (
          <div role="alert" className="vv-retry">
            <p>The notes and sources couldn’t load. The essay and calendar are available.</p>
            <button type="button" onClick={() => { restoreAnchor.current = true; retry?.(); }}>Retry loading archive</button>
            <a href="/vision.md">Read the Markdown edition</a>
          </div>
        ) : <p role="status">Loading notes and sources…</p>}
        <nav className="vv-nav" aria-label="More from Vapor">
          <a href="#manifesto">Back to top ↑</a>
          <a href="/buildlog">Buildlog</a>
          <a href="/workflows/editorial-missions">Editorial workflow</a>
          <a href="/vision.json">JSON</a>
          <a href="/vision.md">Markdown</a>
        </nav>
      </div>
    </article>
  );
}
