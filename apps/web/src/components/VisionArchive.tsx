// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { VisionDataset, VisionDeliveryStatus, VisionLineageEraId, VisionPromptProvider, VisionThemeId } from "@vaportown/contracts";
import { filterVisionPrompts, visionMissionPreface, visionStatus } from "@vaportown/domain";
import { CodeBlock } from "./CodeBlock";

const eras = [
  ["pioneers", "1945–1965"], ["homebrew-and-media", "1972–1994"],
  ["local-first-and-agents", "2019–2025"], ["cities-of-intelligence", "2026"],
] as const;
const clients = [["claude", "Claude"], ["codex", "Codex"], ["antigravity", "Antigravity"]] as const;
const statuses = ["shipped", "specified", "horizon"] as const;

function Filter<T extends string>({ title, all, items, value, set }: {
  title: string; all: string; items: readonly (readonly [T, string])[];
  value: T | null; set: (key: T | null) => void;
}) {
  return (
    <div className="vv-choices" role="group" aria-label={title}>
      <button type="button" aria-pressed={value === null} onClick={() => set(null)}>{all}</button>
      {items.map(([id, label]) => <button type="button" key={id}
        aria-pressed={value === id} onClick={() => set(id)}>{label}</button>)}
    </div>
  );
}

function Shelf({ id, title, count, children }: { id: string; title: string; count: number; children: ReactNode }) {
  return (
    <details id={id} className="vv-shelf" data-example={id}>
      <summary><h3>{title}</h3><span>{count}</span></summary>
      <div className="vv-records">{children}</div>
    </details>
  );
}

type ArchiveProps = { data: VisionDataset; interactive: boolean };

export function VisionArchive({ data, interactive }: ArchiveProps) {
  const [era, setEra] = useState<VisionLineageEraId | null>(null);
  const [status, setStatus] = useState<VisionDeliveryStatus | null>(null);
  const [theme, setTheme] = useState<VisionThemeId | null>(null);
  const [provider, setProvider] = useState<VisionPromptProvider | null>(null);
  const [query, setQuery] = useState("");
  // Keep the commands searchable but wait to fetch the shell grammar until
  // the reader opens one of the two examples.
  const [readBrief, setReadBrief] = useState(false);
  const commandLanguage = readBrief ? "bash" : "text";
  const search = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLElement>(null);
  const prompts = filterVisionPrompts(data.prompts, { query, theme, provider });
  const byId = new Map(data.theses.map(t => [t.id, t.title]));
  const sources = new Map(data.sources.map(s => [s.id, s]));

  function clearSearch() {
    setQuery("");
    setTheme(null);
    setProvider(null);
  }
  useEffect(() => {
    const section = root.current!;
    const reveal = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest("#prompts")) clearSearch();
      if (event.target.closest("#lineage")) setEra(null);
      if (event.target.closest("#ledger")) setStatus(null);
    };
    section.addEventListener("vision-reveal", reveal);
    return () => section.removeEventListener("vision-reveal", reveal);
  }, []);

  return (
    <section ref={root} className="vv-archive" aria-labelledby="vv-notes">
      <h2 id="vv-notes">Notes on the essay</h2>
      <Shelf id="ledger" title="What you can use" count={data.ledger.length}>
        {interactive && <Filter title="Filter by availability" all="All capabilities" value={status} set={setStatus}
          items={statuses.map(id => [id, visionStatus(id)] as const)} />}
        {data.ledger.map(row => {
          const src = sources.get(row.sourceId);
          return (
            // Keep each capability, platform, status and evidence in a single
            // passage so the release checks cover the whole claim.
            <div key={row.id}>
              <details id={row.id} data-example={row.id} hidden={status !== null && status !== row.status}>
                <summary>
                  <span className="vv-key">{visionStatus(row.status)}</span>{" "}
                  <span>{row.capability} <small>{row.surface}</small></span>
                </summary>{" "}
                <span className="vv-evidence">
                  <span>{row.todayDetail}</span>{" "}
                  <span><b>What we’d like to try</b> {row.horizonDetail}</span>{" "}
                  {src && <a href={src.url}>{src.title}</a>}
                </span>
              </details>
            </div>
          );
        })}
      </Shelf>
      <Shelf id="lineage" title="Where the ideas came from" count={data.lineage.length}>
        <p>Read the original work alongside our interpretation. Choose a title to see the connection.</p>
        {interactive && <Filter title="Filter reading list by era" all="All years" value={era} set={setEra} items={eras} />}
        <div id="lineage-inspector">
          {data.lineage.map(n => (
            <details key={n.id} id={n.id} data-example={n.id} hidden={era !== null && n.era !== era}>
              <summary><span className="vv-key">{n.yearLabel}</span>{" "}<span>{n.work} <small>{n.thinker}</small></span></summary>
              <div>
                <p>{n.coreIdea}</p>
                <p>{n.vaporInheritance}</p>
                <p>{n.horizonExtension}</p>
                <div className="vv-links">
                  {n.url && <a href={n.url}>Read the source</a>}
                  <a href={"#" + n.linkedThesisId}>{byId.get(n.linkedThesisId)} ↑</a>
                </div>
              </div>
            </details>
          ))}
        </div>
      </Shelf>
      <Shelf id="prompts" title="The founder’s prompts" count={data.prompts.length}>
        <p>These are excerpts. Each word count covers the full prompt. The notes distinguish a request from what happened next.</p>
        {interactive && <>
          <div className="vv-find">
            <input id="vision-prompt-search" type="search" placeholder="Search the prompts and notes"
              aria-label="Search prompts and notes" value={query} ref={search}
              onChange={e => setQuery(e.currentTarget.value)}
              onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); clearSearch(); } }} />
            <span role="status">{prompts.length} of {data.prompts.length}</span>
          </div>
          <Filter title="Filter prompts by client" all="All clients" value={provider} set={setProvider} items={clients} />
          <Filter title="Filter prompts by theme" all="All themes" value={theme} set={setTheme}
            items={data.themes.map(t => [t.id, t.shortLabel] as const)} />
          {(query || theme || provider) && <div className="vv-links">
            {prompts.length === 0 && <p>No prompts match these filters.</p>}
            <button type="button" onClick={() => { clearSearch(); search.current?.focus(); }}>Reset prompt filters</button>
          </div>}
        </>}
        {data.prompts.map(p => (
          <details className="vv-prompt-card" key={p.id} id={"prompt-" + p.id} data-example={p.id} hidden={!prompts.includes(p)}>
            <summary><time className="vv-key" dateTime={p.timestamp}>{p.timestamp.slice(0, 10)}</time>{" "}{p.title}</summary>
            <div>
              <small>{clients.find(([id]) => id === p.provider)?.[1]} · {p.words} words</small>
              <blockquote>{p.verbatimQuote}</blockquote>
              <p><b>Our reading</b> {p.agentInterpretation}</p>
              <p><b>What followed</b> {p.shippedOutcome}</p>
              <div className="vv-links">
                {p.linkedThesisIds.map(id => <a key={id} href={"#" + id}>{byId.get(id)} ↑</a>)}
                {p.linkedSourceIds.map(id => <a key={id} href={sources.get(id)?.url}>{sources.get(id)?.title}</a>)}
              </div>
            </div>
          </details>
        ))}
      </Shelf>
      <Shelf id="substrate" title="Two example Missions" count={data.missionSubstrate.length}>
        <p>{visionMissionPreface}</p>
        <a href="/workflows/editorial-missions">Check the public files without starting a Mission</a>
        {data.missionSubstrate.map(m => (
          <details key={m.missionId} id={m.missionId} data-example={m.missionId}
            onToggle={e => { if (e.currentTarget.open) setReadBrief(true); }}>
            <summary>{m.title}</summary>
            <div>
              <p><a href={m.targetRoute}>{m.missionId}</a> · {m.summary}</p>
              <p>{m.workClass} · {m.wakeEventKey} · {m.dailyFuel} fuel per day · {m.capacityFuel} capacity · {m.estimateFuel} estimated per pass</p>
              {m.stages.map(stage => (
                <section key={stage.step} className="vv-stage-row">
                  <p><strong>{stage.step} ({stage.actor})</strong> {stage.verification}</p>
                  <CodeBlock lang={commandLanguage} code={stage.command} copyable={interactive} preserveSelection />
                </section>
              ))}
              <p><b>When to ask</b> {m.forumEscalation}</p>
              <p>This example needs an unused Mission ID in the vaportown project. Read the{" "}
                <a href="/workflows/editorial-missions">setup notes</a> before running it.</p>
              <CodeBlock lang={commandLanguage} code={m.briefCommand} copyable={interactive} preserveSelection />
            </div>
          </details>
        ))}
      </Shelf>
      <Shelf id="sources" title="Project sources" count={data.sources.length}>
        <p>These are the documents we used. Each revision link opens the copy we read.</p>
        {data.sources.map(source => (
          <div className="vv-source" key={source.id}>
            <h4><a href={source.url}>{source.title}</a></h4>
            <p>{source.summary}</p>
            <small>{source.repo}
              {source.lastSeenSha && <> · <a href={source.url.replace("/blob/main/", "/blob/" + source.lastSeenSha + "/")}>
                {source.lastSeenSha.slice(0, 7)}</a></>}
            </small>
          </div>
        ))}
      </Shelf>
    </section>
  );
}
