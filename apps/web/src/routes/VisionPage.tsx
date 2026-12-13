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
  { id: "pioneers", label: "Symbiosis & Memex (1945–1965)" },
  { id: "homebrew-and-media", label: "Homebrew & Dynamic Media (1972–1994)" },
  { id: "local-first-and-agents", label: "Local-First & Clay (2019–2025)" },
  { id: "cities-of-intelligence", label: "Cities of Intelligence (2026+)" },
];

const LEDGER_FILTERS: readonly { readonly id: VisionDeliveryStatus | null; readonly label: string }[] = [
  { id: null, label: "All layers" },
  { id: "shipped", label: "Shipped today" },
  { id: "specified", label: "Specified in vapor-spec" },
  { id: "horizon", label: "Civilizational horizon" },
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
        <div className="be-kicker">VAPOR / VISION &amp; MANIFESTO</div>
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
          <VaporPlume /> VAPOR / VISION &amp; MANIFESTO{" "}
          <span>MENLO PARK 1975 → PERSONAL AGENT CITIES 2026 · UPDATED {updatedLabel}</span>
        </div>

        <div className="be-atlas-cover">
          <h1>{DATA.meta.title}</h1>
          <p className="bv-cover-lead">{DATA.meta.subtitle}</p>
        </div>

        <div className="vv-belief-band" role="region" aria-label="Core Vapor belief">
          <p>{DATA.meta.belief}</p>
        </div>

        <div className="vv-homebrew-box">
          <div className="vv-homebrew-head">
            <span>GARAGE BROADSHEET // HOMEBREW COMPUTER CLUB ETHOS</span>
            <span>256 BYTES RAM (1975) → 1 FUEL = $0.01 (2026)</span>
          </div>
          <p>{DATA.meta.homebrewPreamble}</p>
          <p className="vv-interpreter-line">{DATA.meta.interpreterNote}</p>
        </div>

        <dl className="be-topline" aria-label="Vision corpus and architecture readings">
          <div>
            <dt>Manifesto theses</dt>
            <dd>{DATA.stats.totalTheses}</dd>
            <small>Symbiosis to peer-to-peer cities</small>
          </div>
          <div>
            <dt>Founder prompts</dt>
            <dd>{DATA.stats.totalPrompts}</dd>
            <small>{number(DATA.stats.totalPromptWords)} words interpreted</small>
          </div>
          <div>
            <dt>Repo specifications</dt>
            <dd>{DATA.stats.totalSources}</dd>
            <small>Watermarked across {DATA.stats.totalRepos} repos</small>
          </div>
          <div>
            <dt>Computing lineage</dt>
            <dd>{DATA.stats.totalLineageNodes}</dd>
            <small>1945 Memex through 2026+ horizon</small>
          </div>
          <div>
            <dt>Standing Missions</dt>
            <dd>{DATA.stats.totalMissions}</dd>
            <small>/buildlog &amp; /vision on vapord</small>
          </div>
          <div>
            <dt>Reality ledger</dt>
            <dd>
              {DATA.stats.shippedRows}/{DATA.ledger.length}
            </dd>
            <small>
              {DATA.stats.shippedRows} shipped · {DATA.stats.specifiedRows} specified ·{" "}
              {DATA.stats.horizonRows} horizon
            </small>
          </div>
        </dl>

        <div className="bv-cover-links">
          <span>
            Sibling engineering velocity chronicle:{" "}
            <Link to="/buildlog">Read vapor.town/buildlog →</Link>
          </span>
          <span>
            Editorial Mission blueprint:{" "}
            <Link to="/workflows/editorial-missions">
              Open /workflows/editorial-missions →
            </Link>
          </span>
          <a href="/vision.md">Raw Markdown (/vision.md)</a>
        </div>

        <nav className="be-contents" aria-label="Vision sections">
          <a href="#theses">I. Six theses</a>
          <a href="#lineage">II. Computing lineage (1945–2026+)</a>
          <a href="#prompts">III. Founder prompts &amp; agent readings</a>
          <a href="#substrate">IV. Mission substrate</a>
          <a href="#ledger">V. Shipped vs. horizon ledger</a>
        </nav>
      </header>

      {/* PART I: SIX THESES */}
      <section className="be-shell be-section" id="theses">
        <div className="be-story-heading">
          <h2>I. Six theses on personal computing and cities of intelligence</h2>
          <span>
            {visibleTheses.length} of {DATA.theses.length} theses shown
          </span>
        </div>
        <p className="be-lede">
          Interpreted from the founder&rsquo;s prompts and checked against{" "}
          <code>vapor-spec</code>. Select any theme to isolate one thread, or follow a
          prompt or pioneer badge straight to its primary record below.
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
                    <span>THESIS {thesis.index}</span>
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
                  <div className="vv-bench-note">
                    <strong>HOMEBREW BENCH NOTE</strong>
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
                    <span className="vv-rail-label">Founder prompt evidence</span>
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
                    <span className="vv-rail-label">Repository specifications</span>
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
          <h2>II. Computing lineage: from Memex and Menlo Park to superhuman agent cities</h2>
          <span>
            {DATA.stats.totalLineageNodes} milestones · 1945 → 2026+
          </span>
        </div>
        <p className="be-lede">
          Every mechanism in Vapor inherits an unfinished idea from personal computing
          history and carries it into an era where individual agents outthink their
          operators. Select any node on the arc to inspect what ships today and how it
          extends past the human ceiling.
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
                    Primary source ↗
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
                <h4>Original breakthrough</h4>
                <p>{activeLineage.coreIdea}</p>
              </div>
              <div>
                <h4>In Vapor today</h4>
                <p>{activeLineage.vaporInheritance}</p>
              </div>
              <div>
                <h4>Beyond the human ceiling</h4>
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
          <h2>III. Verbatim founder prompts and how the agents interpreted them</h2>
          <span>
            {visiblePrompts.length} of {DATA.prompts.length} prompts ·{" "}
            {number(DATA.stats.totalPromptWords)} words
          </span>
        </div>
        <p className="be-lede">
          Raw transcripts stay private on the host; curated vision prompts enter{" "}
          <code>vision/prompts.json</code> verbatim alongside the structural principles
          and shipped repositories the agents derived from them.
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
              All harnesses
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
          <h2>IV. Constructed on the Vapor Mission substrate</h2>
          <span>2 standing Missions · taste routing · Forum decisions</span>
        </div>
        <p className="be-lede">
          Neither <code>/buildlog</code> nor <code>/vision</code> is a static marketing
          brochure frozen on launch day. Both run as standing Missions on{" "}
          <code>vapord</code>, reserving Fuel in cents, checking every cross-reference
          and prose rule locally, and pausing on a Vapor Forum question whenever a
          decision requires the founder.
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
                <span>class: {m.workClass}</span>
                <span>wake: {m.wakeEventKey}</span>
                <span>
                  pace: {m.dailyFuel}/day · {m.capacityFuel} cap · {m.estimateFuel}/pass Fuel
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
                <strong style={{ color: "var(--be-ink)" }}>Forum rule:</strong>{" "}
                {m.forumEscalation}
              </p>
              <CodeBlock lang="bash" code={m.briefCommand} />
            </section>
          ))}
        </div>
      </section>

      {/* PART V: REALITY LEDGER & PORTALS */}
      <section className="be-shell be-section be-evidence" id="ledger">
        <div className="be-story-heading">
          <h2>V. Reality ledger: what runs today versus the horizon</h2>
          <span>
            {visibleLedger.length} of {DATA.ledger.length} capabilities
          </span>
        </div>
        <p className="be-lede">
          Per <code>spec.describe.only-shipped</code>, Vapor separates running code from
          specified next steps in <code>vapor-spec</code> and long-horizon research so
          ambition never blurs present truth.
        </p>

        <div className="vv-filter-bar" role="group" aria-label="Filter reality ledger by status">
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
              Shipped mechanisms, vapor-spec statements, and civilizational horizon targets
            </caption>
            <thead>
              <tr>
                <th scope="col">Capability</th>
                <th scope="col">Status</th>
                <th scope="col">Shipped or specified state</th>
                <th scope="col">Horizon extension</th>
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
                        {row.status}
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

        <div className="vv-portal-grid" aria-label="Explore sibling Vapor surfaces">
          <Link to="/buildlog" className="vv-portal-card">
            <span>Empirical Evidence</span>
            <strong>Read vapor.town/buildlog →</strong>
            <small>
              Daily tokens, lines of code, per-project PR traffic, and 24-hour activity
              grids across the Vapor suite.
            </small>
          </Link>
          <Link to="/workflows/editorial-missions" className="vv-portal-card">
            <span>Mission Substrate</span>
            <strong>Inspect /workflows/editorial-missions →</strong>
            <small>
              How standing taste-class Missions on vapord synthesize /buildlog and
              /vision under Fuel allowances and Forum gates.
            </small>
          </Link>
          <Link to="/workflows" className="vv-portal-card">
            <span>Personal Agent Programs</span>
            <strong>Browse Workflows →</strong>
            <small>
              Copyable Vapor Mission definitions, diagrams, and verification replays for
              your own workstation.
            </small>
          </Link>
        </div>

        <VaporSuiteCta
          compact
          kicker="Join the Homebrew era of personal intelligence"
          title="Run your own harnesses, Missions, and Field on Mac or Linux"
          body="Install Vapor free on your own hardware: pool Claude Code, Codex, and Antigravity logins, pace standing Missions in Fuel, and share WebKit sign-ins."
        />

        <footer className="be-colophon">
          <span>Updated {updatedLabel} · Maintained by mission/vaportown-vision</span>
          <div>
            <Link to="/buildlog">Velocity buildlog</Link>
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
    { x: 16, title: "1. Raw Signals", sub: "Prompts + git SHAs" },
    { x: 204, title: "2. Event Wake", sub: "vapord reserves Fuel" },
    { x: 392, title: "3. Agent Pass", sub: "Taste-class synthesis" },
    { x: 580, title: "4. Checker Gate", sub: "100% refs + STYLE.md" },
    { x: 768, title: "5. Forum / Edge", sub: "Ask owner or publish" },
  ] as const;

  return (
    <figure
      className="vv-substrate-diagram"
      aria-label="Vapor Mission substrate synthesis pipeline for buildlog and vision"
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
