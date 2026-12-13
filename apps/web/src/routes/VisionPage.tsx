// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import type {
  VisionDataset,
  VisionDeliveryStatus,
  VisionLineageEraId,
  VisionPromptProvider,
  VisionThemeId,
} from "@vaportown/contracts";
import {
  filterVisionLineage,
  filterVisionPrompts,
  isVisionDataset,
  loanDays,
  loanReturn,
  visionStatus,
} from "@vaportown/domain";
import { CodeBlock } from "../components/CodeBlock";
import { VaporPlume } from "../components/VaporMark";
import { VaporSuiteCta } from "../components/VaporSuiteCta";
import { PROVIDERS, ProviderMark, number } from "../components/buildlog/essay";
import visionCaptureUrl from "../data/vision.generated.json?url";
import "../styles/buildlog.css";
import "../styles/buildlog-velocity.css";
import "../styles/vision.css";

let cachedVision: VisionDataset | null = null;
let pendingVision: Promise<VisionDataset> | null = null;

function loadVisionCapture(retry = false): Promise<VisionDataset> {
  if (cachedVision && !retry) return Promise.resolve(cachedVision);
  if (!pendingVision || retry) {
    pendingVision = fetch(visionCaptureUrl, { cache: retry ? "reload" : "force-cache" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Vision dataset unavailable");
        const raw: unknown = await res.json();
        if (!isVisionDataset(raw)) throw new Error("Vision dataset malformed");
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

const LINEAGE_ERAS: readonly { readonly id: VisionLineageEraId | null; readonly label: string }[] = [
  { id: null, label: "All eras" },
  { id: "pioneers", label: "Early proposals (1945–1965)" },
  { id: "homebrew-and-media", label: "Personal computers (1972–1994)" },
  { id: "local-first-and-agents", label: "Malleable software (2019–2025)" },
  { id: "cities-of-intelligence", label: "Agent coordination (2026)" },
];

const LEDGER_FILTERS: readonly { readonly id: VisionDeliveryStatus | null; readonly label: string }[] = [
  { id: null, label: "All capabilities" },
  { id: "shipped", label: "Released" },
  { id: "specified", label: "Specified in vapor-spec" },
  { id: "horizon", label: "Proposed" },
];

export function VisionPage() {
  const [dataset, setDataset] = useState<VisionDataset | null>(cachedVision);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadVisionCapture()
      .then((value) => {
        if (active) setDataset(value);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (dataset) return <VisionManifestoView dataset={dataset} />;

  return (
    <article className="panel t-paper be-essay vv-page vv-essay">
      <div className="be-shell be-cover be-capture-state">
        <div className="be-kicker">Vapor / Personal computing</div>
        <h1>The Vapor Manifesto</h1>
        {failed ? (
          <div role="alert">
            <p>The compiled vision archive could not be loaded.</p>
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                loadVisionCapture(true)
                  .then(setDataset)
                  .catch(() => setFailed(true));
              }}
            >
              Retry loading archive
            </button>
            <a href="/vision.md">Read the Markdown edition</a>
          </div>
        ) : (
          <p role="status">Opening the compiled vision archive…</p>
        )}
      </div>
    </article>
  );
}

type Day = typeof loanDays[number];

function LendingDesk() {
  const [start, setStart] = useState<Day>("Wednesday");
  const [closed, setClosed] = useState<ReadonlySet<Day>>(() => new Set<Day>(["Wednesday"]));
  const { original, due, days } = loanReturn(start, closed);
  return (
    <section className="vv-loan" aria-labelledby="loan-test-title">
      <h4 id="loan-test-title">When is the drill due?</h4>
      <p>The school stall can lend a tool even when the return desk is closed. The same hours repeat each week.</p>
      <label>
        Borrowed on{" "}
        <select value={start} onChange={e => setStart(loanDays[e.currentTarget.selectedIndex]!)}>
          {loanDays.map(d => <option key={d}>{d}</option>)}
        </select>
      </label>
      <fieldset>
        <legend>Return desk closed on</legend>
        {loanDays.map(day => (
          <label key={day}>
            <input type="checkbox" checked={closed.has(day)} onChange={() => {
              const next = new Set(closed);
              if (next.has(day)) next.delete(day);
              else next.add(day);
              setClosed(next);
            }} />
            {day}
          </label>
        ))}
      </fieldset>
      <output aria-live="polite" aria-atomic="true">
        <span>Add eight days</span> <strong>{original}{closed.has(original) ? " (closed)" : ""}</strong>
        <span>First open day after a week</span> <strong>{due ? `${due} (+${days} days)` : "No open day"}</strong>
      </output>
      <button type="button" className="vv-pill-btn" onClick={() => {
        setStart("Wednesday");
        setClosed(new Set<Day>(["Wednesday"]));
      }}>Reset calendar</button>
      <p>
        <a href="/examples/loan_dates.py" download>Save loan_dates.py</a> and run{" "}
        <code>python3 loan_dates.py</code> for all seven loans. The file starts with Wednesday closed.
        Edit <code>CLOSED</code> to try your own week.
      </p>
    </section>
  );
}

function VisionManifestoView({ dataset: DATA }: { readonly dataset: VisionDataset }) {
  // The archive may arrive after the router has tried to follow a fragment,
  // including after a reader retries a failed request.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, []);

  const [selectedTheme, setSelectedTheme] = useState<VisionThemeId | null>(null);
  const [selectedEra, setSelectedEra] = useState<VisionLineageEraId | null>(null);
  const [selectedLineageId, setSelectedLineageId] = useState<string>(
    DATA.lineage.find((l) => l.id === "licklider-1960")?.id ?? DATA.lineage[0]?.id ?? "",
  );
  const [promptTheme, setPromptTheme] = useState<VisionThemeId | null>(null);
  const [promptProvider, setPromptProvider] = useState<VisionPromptProvider | null>(null);
  const [promptQuery, setPromptQuery] = useState("");
  const [highlightedPromptId, setHighlightedPromptId] = useState<string | null>(null);
  const [ledgerStatus, setLedgerStatus] = useState<VisionDeliveryStatus | null>(null);

  const themeById = useMemo(
    () => new Map(DATA.themes.map((t) => [t.id, t])),
    [DATA.themes],
  );
  const sourceById = useMemo(
    () => new Map(DATA.sources.map((s) => [s.id, s])),
    [DATA.sources],
  );
  const promptById = useMemo(
    () => new Map(DATA.prompts.map((p) => [p.id, p])),
    [DATA.prompts],
  );
  const lineageById = useMemo(
    () => new Map(DATA.lineage.map((l) => [l.id, l])),
    [DATA.lineage],
  );
  const thesisById = useMemo(
    () => new Map(DATA.theses.map((t) => [t.id, t])),
    [DATA.theses],
  );

  const visibleTheses = useMemo(
    () =>
      selectedTheme
        ? DATA.theses.filter((t) => t.theme === selectedTheme)
        : DATA.theses,
    [DATA.theses, selectedTheme],
  );

  const visibleLineage = useMemo(
    () => filterVisionLineage(DATA.lineage, selectedEra),
    [DATA.lineage, selectedEra],
  );

  const activeLineage = useMemo(
    () =>
      visibleLineage.find((n) => n.id === selectedLineageId) ??
      visibleLineage[0] ??
      DATA.lineage[0],
    [visibleLineage, selectedLineageId, DATA.lineage],
  );

  const visiblePrompts = useMemo(
    () =>
      filterVisionPrompts(DATA.prompts, {
        theme: promptTheme,
        provider: promptProvider,
        query: promptQuery,
      }),
    [DATA.prompts, promptTheme, promptProvider, promptQuery],
  );

  const visibleLedger = useMemo(
    () =>
      ledgerStatus
        ? DATA.ledger.filter((r) => r.status === ledgerStatus)
        : DATA.ledger,
    [DATA.ledger, ledgerStatus],
  );

  function focusPromptFromThesis(promptId: string) {
    setPromptTheme(null);
    setPromptProvider(null);
    setPromptQuery("");
    setHighlightedPromptId(promptId);
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`prompt-${promptId}`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function focusLineageFromThesis(lineageId: string) {
    setSelectedEra(null);
    setSelectedLineageId(lineageId);
    window.requestAnimationFrame(() => {
      const el = document.getElementById("lineage-inspector");
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function jumpToThesis(thesisId: string) {
    setSelectedTheme(null);
    window.requestAnimationFrame(() => {
      const el = document.getElementById(thesisId);
      el?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  const updatedLabel = DATA.meta.updatedAt.slice(0, 10);

  return (
    <article className="panel t-paper be-essay vv-page vv-essay">
      <header className="be-cover be-shell" id="manifesto">
        <div className="be-kicker be-masthead">
          <VaporPlume /> Vapor / Personal computing{" "}
          <span>Updated {updatedLabel}</span>
        </div>

        <div className="be-atlas-cover">
          <h1>{DATA.meta.title}</h1>
          <p className="bv-cover-lead">{DATA.meta.subtitle}</p>
        </div>

        <div className="vv-belief-band" role="region" aria-label="The Field">
          <p>{DATA.meta.belief}</p>
        </div>

        <div className="vv-homebrew-box">
          <div className="vv-homebrew-head">
            <span>Homebrew Computer Club</span>
            <a href={lineageById.get("homebrew-1975")?.url}>Read the March 1975 newsletter</a>
          </div>
          <p>{DATA.meta.homebrewPreamble}</p>
          <p className="vv-interpreter-line">{DATA.meta.interpreterNote}</p>
        </div>

        <dl className="be-topline" aria-label="Sources and proposals">
          <div>
            <dt>Manifesto theses</dt>
            <dd>{DATA.stats.totalTheses}</dd>
            <small>A tool library in six parts</small>
          </div>
          <div>
            <dt>Founder prompts</dt>
            <dd>{DATA.stats.totalPrompts}</dd>
            <small>{number(DATA.stats.totalPromptWords)} words recorded across the prompts</small>
          </div>
          <div>
            <dt>Project sources</dt>
            <dd>{DATA.stats.totalSources}</dd>
            <small>From {DATA.stats.totalRepos} repositories</small>
          </div>
          <div>
            <dt>Computing lineage</dt>
            <dd>{DATA.stats.totalLineageNodes}</dd>
            <small>From the memex to Gas Town</small>
          </div>
          <div>
            <dt>Editorial Missions</dt>
            <dd>{DATA.stats.totalMissions}</dd>
            <small>Two example briefs</small>
          </div>
          <div>
            <dt>Released</dt>
            <dd>
              {DATA.stats.shippedRows}/{DATA.ledger.length}
            </dd>
            <small>
              {DATA.stats.shippedRows} shipped · {DATA.stats.specifiedRows} specified ·{" "}
              {DATA.stats.horizonRows} proposed
            </small>
          </div>
        </dl>

        <div className="bv-cover-links">
          <span>
            How we made Vapor{" "}
            <Link to="/buildlog">Explore the buildlog →</Link>
          </span>
          <span>
            How we edit these pages{" "}
            <Link to="/workflows/editorial-missions">
              Try the example →
            </Link>
          </span>
          <a href="#loan-test-title" onClick={() => jumpToThesis("loan-test-title")}>
            Try the return calendar
          </a>
          <a href="/vision.md">Read as Markdown</a>
        </div>

        <nav className="be-contents" aria-label="Vision sections">
          <a href="#theses">I. Six theses</a>
          <a href="#lineage">II. Computing history</a>
          <a href="#prompts">III. The founder’s words</a>
          <a href="#substrate">IV. Editorial Missions</a>
          <a href="#ledger">V. What ships</a>
        </nav>
      </header>

      {/* PART I: SIX THESES */}
      <section className="be-shell be-section" id="theses">
        <div className="be-story-heading">
          <h2>I. A computer for the people who use it</h2>
          <span>
            {visibleTheses.length} of {DATA.theses.length} theses shown
          </span>
        </div>
        <p className="be-lede">
          Follow one borrowed drill through all six proposals, or pick a theme.
          Each proposal links to a prompt and a source. In the fourth, try changing the return calendar.
        </p>

        <div className="vv-filter-bar" role="group" aria-label="Filter theses by theme">
          <button
            type="button"
            className="vv-pill-btn"
            aria-pressed={selectedTheme === null}
            onClick={() => setSelectedTheme(null)}
          >
            All six theses
          </button>
          {DATA.themes.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className="vv-pill-btn"
              aria-pressed={selectedTheme === theme.id}
              onClick={() =>
                setSelectedTheme((cur) => (cur === theme.id ? null : theme.id))
              }
            >
              {theme.shortLabel}
            </button>
          ))}
        </div>

        <div className="vv-thesis-list">
          {visibleTheses.map((thesis) => {
            const themeMeta = themeById.get(thesis.theme);
            return (
              <article key={thesis.id} id={thesis.id} className="vv-thesis-card">
                <div className="vv-thesis-main">
                  <div className="vv-thesis-kicker">
                    <span>Thesis {thesis.index}</span>
                    {themeMeta && (
                      <span className="vv-theme-tag">· {themeMeta.label}</span>
                    )}
                  </div>
                  <h3>{thesis.title}</h3>
                  <p className="vv-thesis-claim">{thesis.claim}</p>
                  {thesis.narrative.map((para, idx) => (
                    <p key={idx} className="vv-narrative-p">
                      {para}
                    </p>
                  ))}
                  {thesis.id === "thesis-04-rigor" && <LendingDesk />}
                  <div className="vv-bench-note">
                    <strong>Try this</strong>
                    {thesis.homebrewBenchNote}
                  </div>
                </div>

                <div className="vv-thesis-rail">
                  <aside className="vv-margin-card" aria-label={thesis.marginNote.label}>
                    <span>{thesis.marginNote.label}</span>
                    <p>{thesis.marginNote.body}</p>
                  </aside>

                  <div className="vv-rail-group">
                    <span className="vv-rail-label">Computing lineage</span>
                    <div className="vv-chip-wrap">
                      {thesis.linkedLineageIds.map((lid) => {
                        const node = lineageById.get(lid);
                        if (!node) return null;
                        return (
                          <button
                            key={lid}
                            type="button"
                            className="vv-ref-chip"
                            onClick={() => focusLineageFromThesis(lid)}
                          >
                            {`${node.thinker.split(",")[0]} · ${node.yearLabel}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="vv-rail-group">
                    <span className="vv-rail-label">From the founder</span>
                    <div className="vv-chip-wrap">
                      {thesis.linkedPromptIds.map((pid) => {
                        const pr = promptById.get(pid);
                        if (!pr) return null;
                        return (
                          <button
                            key={pid}
                            type="button"
                            className="vv-ref-chip"
                            onClick={() => focusPromptFromThesis(pid)}
                          >
                            {`${pr.id} · ${PROVIDERS[pr.provider].label} · ${pr.words}w`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="vv-rail-group">
                    <span className="vv-rail-label">Project sources</span>
                    <div className="vv-chip-wrap">
                      {thesis.linkedSourceIds.map((sid) => {
                        const src = sourceById.get(sid);
                        if (!src) return null;
                        return (
                          <a
                            key={sid}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="vv-ref-link"
                          >
                            {`${src.repo}/${src.path} ↗`}
                          </a>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* PART II: COMPUTING LINEAGE */}
      <section className="be-shell be-section" id="lineage">
        <div className="be-story-heading">
          <h2>II. Ideas we borrowed</h2>
          <span>
            {DATA.stats.totalLineageNodes} sources · 1945 to 2026
          </span>
        </div>
        <p className="be-lede">
          Select a year to see the work, where we see a connection to Vapor,
          and a question it leaves us with. The connections are our interpretation.
        </p>

        <div className="vv-filter-bar" role="group" aria-label="Filter computing lineage by era">
          {LINEAGE_ERAS.map((era) => (
            <button
              key={era.id ?? "all"}
              type="button"
              className="vv-pill-btn"
              aria-pressed={selectedEra === era.id}
              onClick={() => setSelectedEra(era.id)}
            >
              {era.label}
            </button>
          ))}
        </div>

        <LineageArcChart
          nodes={DATA.lineage}
          selectedId={activeLineage?.id ?? ""}
          activeEra={selectedEra}
          onSelect={(id) => setSelectedLineageId(id)}
        />

        {activeLineage && (
          <div
            className="vv-lineage-inspector"
            id="lineage-inspector"
            aria-live="polite"
          >
            <div className="vv-lineage-inspector-head">
              <div>
                <span className="vv-lineage-year">{activeLineage.yearLabel}</span>
                <h3>
                  {activeLineage.thinker} · {activeLineage.work}
                </h3>
              </div>
              <div className="vv-chip-wrap">
                {activeLineage.url && (
                  <a
                    href={activeLineage.url}
                    target="_blank"
                    rel="noreferrer"
                    className="vv-ref-link"
                  >
                    Read the source ↗
                  </a>
                )}
                {thesisById.has(activeLineage.linkedThesisId) && (
                  <button
                    type="button"
                    className="vv-ref-chip"
                    onClick={() => jumpToThesis(activeLineage.linkedThesisId)}
                  >
                    {`Jump to Thesis ${thesisById.get(activeLineage.linkedThesisId)?.index} ↑`}
                  </button>
                )}
              </div>
            </div>

            <div className="vv-lineage-columns">
              <div>
                <h4>The idea</h4>
                <p>{activeLineage.coreIdea}</p>
              </div>
              <div>
                <h4>Where it shows up</h4>
                <p>{activeLineage.vaporInheritance}</p>
              </div>
              <div>
                <h4>An open question</h4>
                <p>{activeLineage.horizonExtension}</p>
              </div>
            </div>
          </div>
        )}

        <div className="vv-lineage-grid" role="list" aria-label="Computing lineage milestones">
          {visibleLineage.map((node) => (
            <button
              key={node.id}
              type="button"
              className="vv-lineage-card"
              aria-pressed={activeLineage?.id === node.id}
              onClick={() => setSelectedLineageId(node.id)}
            >
              <span className="vv-lineage-year">{node.yearLabel}</span>
              <span className="vv-lineage-thinker">{node.thinker}</span>
              <span className="vv-lineage-work">{node.work}</span>
            </button>
          ))}
        </div>
      </section>

      {/* PART III: VERBATIM FOUNDER PROMPTS & AGENT INTERPRETATIONS */}
      <section className="be-shell be-section" id="prompts">
        <div className="be-story-heading">
          <h2>III. The founder’s words and our reading</h2>
          <span>
            {visiblePrompts.length} of {DATA.prompts.length} prompts ·{" "}
            {number(DATA.stats.totalPromptWords)} words
          </span>
        </div>
        <p className="be-lede">
          These are excerpts. The word counts refer to the full prompts.
          Search for a phrase to compare the request with the interpretation and the result.
        </p>

        <div className="vv-prompt-controls">
          <label htmlFor="vision-prompt-search">
            Search founder prompts, interpretations, or outcomes
            <input
              id="vision-prompt-search"
              type="search"
              value={promptQuery}
              placeholder="Try Licklider, Fuel, HyperCard, Gastown, Field, Forum…"
              onChange={(e) => setPromptQuery(e.target.value)}
            />
          </label>

          <div className="vv-filter-bar" style={{ margin: 0 }} role="group" aria-label="Filter prompts by harness family">
            <button
              type="button"
              className="vv-pill-btn"
              aria-pressed={promptProvider === null}
              onClick={() => setPromptProvider(null)}
            >
              All clients
            </button>
            {(["antigravity", "codex", "claude"] as const).map((prov) => (
              <button
                key={prov}
                type="button"
                className="vv-pill-btn"
                aria-pressed={promptProvider === prov}
                onClick={() =>
                  setPromptProvider((cur) => (cur === prov ? null : prov))
                }
              >
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <ProviderMark provider={prov} x={8} y={8} size={4} />
                </svg>
                {PROVIDERS[prov].label}
              </button>
            ))}
          </div>
        </div>

        <div className="vv-filter-bar" role="group" aria-label="Filter prompts by vision theme">
          <button
            type="button"
            className="vv-pill-btn"
            aria-pressed={promptTheme === null}
            onClick={() => setPromptTheme(null)}
          >
            All themes
          </button>
          {DATA.themes.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className="vv-pill-btn"
              aria-pressed={promptTheme === theme.id}
              onClick={() =>
                setPromptTheme((cur) => (cur === theme.id ? null : theme.id))
              }
            >
              {theme.shortLabel}
            </button>
          ))}
        </div>

        {visiblePrompts.length === 0 ? (
          <div className="be-source-empty" role="status">
            <h3>No curated vision prompt matches that filter.</h3>
            <p>Clear the search query or harness filter to view all {DATA.prompts.length} prompts.</p>
            <button
              type="button"
              onClick={() => {
                setPromptQuery("");
                setPromptProvider(null);
                setPromptTheme(null);
              }}
            >
              Reset prompt filters
            </button>
          </div>
        ) : (
          <div className="vv-prompt-list">
            {visiblePrompts.map((pr) => (
              <article
                key={pr.id}
                id={`prompt-${pr.id}`}
                className="vv-prompt-card"
                data-highlighted={highlightedPromptId === pr.id || undefined}
              >
                <div className="vv-prompt-meta">
                  <span className="vv-prompt-id">{pr.id}</span>
                  <time dateTime={pr.timestamp}>{pr.timestamp.slice(0, 16).replace("T", " ")} UTC</time>
                  <span className="vv-prompt-provider">
                    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                      <ProviderMark provider={pr.provider} x={8} y={8} size={4} />
                    </svg>
                    {PROVIDERS[pr.provider].label}
                  </span>
                  <span>session {pr.sessionAlias}</span>
                  <span>
                    {pr.sourceKind === "conversation"
                      ? `conversation excerpt (${pr.words} words)`
                      : `${pr.words} words`}
                  </span>
                </div>
                <h3>{pr.title}</h3>
                <blockquote className="vv-prompt-quote">
                  &ldquo;{pr.verbatimQuote}&rdquo;
                </blockquote>
                <div className="vv-prompt-synthesis">
                  <div>
                    <h4>How the agents interpreted it</h4>
                    <p>{pr.agentInterpretation}</p>
                  </div>
                  <div>
                    <h4>What shipped or entered the spec</h4>
                    <p>{pr.shippedOutcome}</p>
                    <div className="vv-chip-wrap" style={{ marginTop: 10 }}>
                      {pr.linkedThesisIds.map((tid) => {
                        const th = thesisById.get(tid);
                        if (!th) return null;
                        return (
                          <button
                            key={tid}
                            type="button"
                            className="vv-ref-chip"
                            onClick={() => jumpToThesis(tid)}
                          >
                            {`Thesis ${th.index} ↑`}
                          </button>
                        );
                      })}
                      {pr.linkedSourceIds.map((sid) => {
                        const src = sourceById.get(sid);
                        if (!src) return null;
                        return (
                          <a
                            key={sid}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="vv-ref-link"
                          >
                            {`${src.repo}/${src.path} ↗`}
                          </a>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* PART IV: MISSION SUBSTRATE */}
      <section className="be-shell be-section" id="substrate">
        <div className="be-story-heading">
          <h2>IV. How to maintain two different histories</h2>
          <span>Two example Missions</span>
        </div>
        <p className="be-lede">
          A commit can tell us what changed. We need the person’s words to explain why.
          These example briefs give each job to a separate Mission. Each one needs a configured
          host, an event, and enough fuel for a pass.{" "}
          <Link to="/workflows/editorial-missions">Check the public files without starting a Mission.</Link>
        </p>

        <MissionLoopSchematic />

        <div className="vv-mission-grid">
          {DATA.missionSubstrate.map((m) => (
            <section key={m.missionId} className="vv-mission-card" aria-label={m.title}>
              <div className="vv-mission-head">
                <h3>{m.missionId}</h3>
                <Link to={m.targetRoute} className="vv-mission-route">
                  vapor.town{m.targetRoute} →
                </Link>
              </div>
              <p>{m.summary}</p>
              <div className="vv-mission-badges">
                <span>Work class · {m.workClass}</span>
                <span>Event · {m.wakeEventKey}</span>
                <span>
                  {m.dailyFuel} fuel per day · {m.capacityFuel} capacity · {m.estimateFuel} estimated per pass
                </span>
              </div>

              <ul className="vv-stage-list">
                {m.stages.map((st) => (
                  <li key={st.step}>
                    <strong>{st.step}</strong> ({st.actor})
                    <code>{st.command}</code>
                    <small>{st.verification}</small>
                  </li>
                ))}
              </ul>

              <p style={{ color: "var(--muted)", fontSize: "11.5px" }}>
                <strong style={{ color: "var(--be-ink)" }}>When to ask</strong>{" "}
                {m.forumEscalation}
              </p>
              <details>
                <summary>Read the example brief</summary>
                <p>The command creates a Mission in the vaportown project. Read the{" "}
                  <Link to="/workflows/editorial-missions">setup notes</Link> before running it.</p>
                <CodeBlock lang="bash" code={m.briefCommand} />
              </details>
            </section>
          ))}
        </div>
      </section>

      {/* PART V: REALITY LEDGER & PORTALS */}
      <section className="be-shell be-section be-evidence" id="ledger">
        <div className="be-story-heading">
          <h2>V. What you can use</h2>
          <span>
            {visibleLedger.length} of {DATA.ledger.length} capabilities
          </span>
        </div>
        <p className="be-lede">
          A feature may work on one host or client. Check the conditions in its row.
          A specification describes the behavior a client should provide. A proposal is an idea we would like to try.
        </p>

        <div className="vv-filter-bar" role="group" aria-label="Filter capabilities by status">
          {LEDGER_FILTERS.map((f) => (
            <button
              key={f.id ?? "all"}
              type="button"
              className="vv-pill-btn"
              aria-pressed={ledgerStatus === f.id}
              onClick={() => setLedgerStatus(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="be-source-table-wrap">
          <table className="be-source-table vv-ledger-table">
            <caption>
              Available features, specifications, and proposals
            </caption>
            <thead>
              <tr>
                <th scope="col">Capability</th>
                <th scope="col">Status</th>
                <th scope="col">What you can verify</th>
                <th scope="col">What we would like to try</th>
              </tr>
            </thead>
            <tbody>
              {visibleLedger.map((row) => {
                const src = sourceById.get(row.sourceId);
                return (
                  <tr key={row.id}>
                    <th scope="row">
                      {row.capability}
                      <small>{row.surface}</small>
                      {src && (
                        <small>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{ textDecoration: "underline" }}
                          >
                            {`${src.repo}/${src.path} ↗`}
                          </a>
                        </small>
                      )}
                    </th>
                    <td>
                      <span className="vv-status-pill" data-status={row.status}>
                        {visionStatus(row.status)}
                      </span>
                    </td>
                    <td>{row.todayDetail}</td>
                    <td>{row.horizonDetail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="vv-portal-grid" aria-label="Further reading">
          <Link to="/buildlog" className="vv-portal-card">
            <span>Engineering history</span>
            <strong>Explore the buildlog →</strong>
            <small>
              Daily tokens, lines of code, per-project PR traffic, and 24-hour activity
              grids across the Vapor suite.
            </small>
          </Link>
          <Link to="/workflows/editorial-missions" className="vv-portal-card">
            <span>Editorial workflow</span>
            <strong>Check an editorial decision →</strong>
            <small>
              Compare a change in Git with a passage in the manifesto. Decide when to ask the author.
            </small>
          </Link>
          <Link to="/workflows" className="vv-portal-card">
            <span>Working examples</span>
            <strong>Browse workflows →</strong>
            <small>
              Follow an example from its first input to the decision a person needs to make.
            </small>
          </Link>
        </div>

        <VaporSuiteCta
          compact
          kicker="Try Vapor"
          title="Keep project decisions with the work"
          body="Start a session on Mac or Linux. Ask the agent to put an open question in the project’s Forum so the next session can find your answer."
        />

        <footer className="be-colophon">
          <span>Updated {updatedLabel}</span>
          <div>
            <Link to="/buildlog">Buildlog</Link>
            <a href="/vision.json">Data JSON</a>
            <a href="/vision.md">Markdown edition</a>
            <a
              href="https://github.com/vaportown/vaportown/blob/main/vision/EDITORIAL.md"
              target="_blank"
              rel="noreferrer"
            >
              Editorial playbook ↗
            </a>
            <a
              href="https://github.com/vaportown/vapor-spec/blob/main/FIELD.md"
              target="_blank"
              rel="noreferrer"
            >
              vapor-spec/FIELD.md ↗
            </a>
          </div>
        </footer>
      </section>
    </article>
  );
}

function LineageArcChart({
  nodes,
  selectedId,
  activeEra,
  onSelect,
}: {
  readonly nodes: VisionDataset["lineage"];
  readonly selectedId: string;
  readonly activeEra: VisionLineageEraId | null;
  readonly onSelect: (id: string) => void;
}) {
  const width = 940;
  const height = 210;
  const padLeft = 46;
  const padRight = 56;
  const usableW = width - padLeft - padRight;

  const points = nodes.map((node, idx) => {
    const t = nodes.length > 1 ? idx / (nodes.length - 1) : 0.5;
    const x = padLeft + t * usableW;
    // Gentle rising clothoid-inspired curve from early theoretical symbiosis (bottom-left)
    // to civilizational agent cities (top-right).
    const y = 158 - Math.pow(t, 1.35) * 108;
    return { node, x, y, idx };
  });

  const pathD = points
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  return (
    <figure className="vv-lineage-chart-wrap" aria-label="Interactive timeline of personal computing and agent symbiosis">
      <svg viewBox={`0 0 ${width} ${height}`} className="vv-lineage-svg">
        <line
          x1={padLeft}
          y1={174}
          x2={width - padRight}
          y2={174}
          stroke="var(--rule)"
          strokeWidth="1"
        />
        <path
          d={pathD}
          fill="none"
          stroke="var(--vv-teal)"
          strokeWidth="2"
          strokeDasharray="4 3"
        />
        {points.map(({ node, x, y, idx }) => {
          const isSelected = node.id === selectedId;
          const dimmed = activeEra !== null && node.era !== activeEra;
          const labelAbove = idx % 2 === 0;
          const shortName =
            node.thinker
              .split("(")[0]!
              .split(/[&,]/)[0]!
              .trim()
              .split(" ")
              .at(-1) ?? node.thinker;
          return (
            <g
              key={node.id}
              className="vv-lineage-node-group"
              opacity={dimmed ? 0.28 : 1}
              role="button"
              tabIndex={0}
              aria-label={`${node.yearLabel}: ${node.thinker}, ${node.work}`}
              onClick={() => onSelect(node.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(node.id);
                }
              }}
            >
              <line
                x1={x}
                y1={y}
                x2={x}
                y2={174}
                stroke="var(--rule)"
                strokeWidth="1"
              />
              <circle
                cx={x}
                cy={y}
                r={isSelected ? 7.5 : 5}
                fill={isSelected ? "var(--vv-accent)" : "var(--be-paper)"}
                stroke={isSelected ? "var(--be-ink)" : "var(--vv-teal)"}
                strokeWidth={isSelected ? 2 : 1.75}
              />
              <text
                x={x}
                y={labelAbove ? y - 12 : y + 19}
                textAnchor="middle"
                fontFamily="var(--font-mono)"
                fontSize="9.5"
                fontWeight={isSelected ? "700" : "500"}
                fill="var(--be-ink)"
              >
                {shortName}
              </text>
              <text
                x={x}
                y={192}
                textAnchor="middle"
                fontFamily="var(--font-mono)"
                fontSize="9"
                fill="var(--muted)"
              >
                {node.year === 2026 ? "2026+" : String(node.year)}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

function MissionLoopSchematic() {
  const boxes = [
    { x: 16, title: "1. Sources", sub: "Prompts and commits" },
    { x: 204, title: "2. Event", sub: "Check the budget" },
    { x: 392, title: "3. Draft", sub: "Describe the change" },
    { x: 580, title: "4. Review", sub: "Check the sources" },
    { x: 768, title: "5. Decision", sub: "Ask or publish" },
  ] as const;

  return (
    <figure
      className="vv-substrate-diagram"
      aria-label="How an editor checks a change from source to publication"
    >
      <svg viewBox="0 0 940 94" className="vv-lineage-svg">
        {boxes.map((b, i) => (
          <g key={b.title}>
            <rect
              x={b.x}
              y={14}
              width={160}
              height={64}
              rx={2}
              fill="var(--be-paper)"
              stroke="var(--be-ink)"
              strokeWidth="1"
            />
            <text
              x={b.x + 12}
              y={39}
              fontFamily="var(--font-mono)"
              fontSize="11"
              fontWeight="700"
              fill="var(--be-ink)"
            >
              {b.title}
            </text>
            <text
              x={b.x + 12}
              y={59}
              fontFamily="var(--font-mono)"
              fontSize="9.5"
              fill="var(--muted)"
            >
              {b.sub}
            </text>
            {i < boxes.length - 1 && (
              <g>
                <line
                  x1={b.x + 162}
                  y1={46}
                  x2={b.x + 185}
                  y2={46}
                  stroke="var(--vv-accent)"
                  strokeWidth="1.5"
                />
                <polygon
                  points={`${b.x + 186},46 ${b.x + 180},42 ${b.x + 180},50`}
                  fill="var(--vv-accent)"
                />
              </g>
            )}
          </g>
        ))}
      </svg>
    </figure>
  );
}
