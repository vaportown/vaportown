// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "./HarnessText";
import { useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { NerdGlyph, SegmentedControl } from "@vaportown/ui";
import { useBenchmarkActions } from "../lib/use-benchmark-actions";
import { rateSelection, studyLink, SNAPSHOT } from "../data/aicharts";
import { harnessOption } from "../lib/harness-names";
import { SearchSelect } from "@vaportown/ui/SearchSelect";
import "@vaportown/ui/primitives.css";
import { CodeBlock } from "./CodeBlock";
import { useCodeCopy } from "./CodeCopyButton";
import { ModelCostChart, ModelMark } from "./ModelCostChart";
import { MODEL_DOWNLOADS } from "../data/model-nav";
import {
  hasTrialPrices, priceCoverage, gradeHistory,
  CODING_MODELS, COMPARISON_SOURCES, HARNESS_META, computeCostFrontier, costPerPass,
  computeWarmTurnUsd, filterAndSortModels, formatApiPerM, formatPct, formatShortUsd,
  formatTokenCount, formatWarmTurnUsd, type CodingHarnessId, type CodingModelRecord,
  type ComparisonSortKey, type HarnessFilterId,
} from "../data/model-comparison";
import {
  chooseModel, comparisonNote, comparisonParams, readComparison, type ModelComparison, type ModelPair,
} from "../lib/model-selection";

const harnesses = Object.keys(HARNESS_META) as CodingHarnessId[];
const filters: HarnessFilterId[] = ["all", ...harnesses];

export function ComparisonLink({ comparison }: { comparison: ModelComparison }) {
  const url = new URL("/models", window.location.origin);
  url.search = new URLSearchParams(comparisonParams(comparison)).toString();
  const { copy, copied } = useCodeCopy({ text: url.href, lang: "text" });
  return (
    <>
      <div className="vt-share">
        <button type="button" className="btn btn-compact" onClick={copy} aria-live="polite"
          title="Copy a link with both models, the agent filter and the cost metric">
          <NerdGlyph name={copied ? "check" : "copy"} size="sm" />
          {copied ? "Copied" : copied === false ? "Retry" : "Copy link"}
        </button>
      </div>
      {copied === false && (
        <label className="vt-share-fallback">
          Copy this comparison link
          <input value={url.href} readOnly onFocus={event => event.target.select()} />
        </label>
      )}
    </>
  );
}

interface ModelPickerProps {
  model: CodingModelRecord;
  models: CodingModelRecord[];
  label: string;
  select: (model: CodingModelRecord) => void;
}

function ModelPicker({ model, models, label, select }: ModelPickerProps) {
  return (
    <div className="vt-model-picker">
      <span className="vt-picker-agent">{harnessText(model.harnessLabel)}</span>
      <SearchSelect
        renderLabel={harnessOption}
        value={model.slug}
        aria-label={label}
        data-search-placeholder="Find a model or agent…"
        onChange={event => {
          const choice = models.find(m => m.slug === event.target.value);
          if (choice) select(choice);
        }}
      >
        {harnesses.map(id => {
          const options = models.filter(m => m.harnessId === id);
          const { label: agent, vendor } = HARNESS_META[id];
          return options.length > 0 && (
            <optgroup key={id} label={`${agent} · ${vendor}`}>
              {options.map(m => (
                <option key={m.slug} value={m.slug}
                  data-description={`${formatPct(m.terminalBenchPct)} · ${formatShortUsd(m.costPerAttemptUsd)}/attempt${hasTrialPrices(m) ? "" : " · partial"}`}>
                  {m.name}
                </option>
              ))}
            </optgroup>
          );
        })}
      </SearchSelect>
    </div>
  );
}

function Values({ pair, label, render, emphasis }: {
  pair: ModelPair;
  label: string;
  render: (model: CodingModelRecord) => ReactNode;
  emphasis?: boolean;
}) {
  return (
    <div className={emphasis ? "vt-values is-key" : "vt-values"}>
      <dt>{label}</dt>
      {pair.map(m => <dd key={m.slug}><span className="ui-sr-only">{m.name} </span>{render(m)}</dd>)}
    </div>
  );
}

function ModelDetails({ pair }: { pair: ModelPair }) {
  return (
    <details className="vt-model-details">
      <summary>Token rates and model details</summary>
      <h3>API prices per million tokens</h3>
      <dl>
        <Values pair={pair} label="Fresh input" render={m => formatApiPerM(m.inputUsdPerM)} />
        <Values pair={pair} label="Cached input" render={m => formatApiPerM(m.cacheReadUsdPerM)} />
        <Values pair={pair} label="Output" render={m => formatApiPerM(m.outputUsdPerM)} />
      </dl>
      <h3>Benchmark runs and plans</h3>
      <dl>
        <Values pair={pair} label="Max input" render={m => formatTokenCount(m.maxInputTokens)} />
        <Values pair={pair} label="Output / attempt" render={m => formatTokenCount(m.outputTokensPerAttempt)} />
        <Values pair={pair} label="Passes by grade" render={gradeHistory} />
        <Values pair={pair} label="Mean per pass" render={m => formatShortUsd(costPerPass(m)) + (hasTrialPrices(m) ? "" : "*")} />
        <Values pair={pair} label="CLI version" render={m => m.agentVersion} />
        <Values pair={pair} label="MirrorCode" render={m => m.mirrorCodePct === null ? "No result" : formatPct(m.mirrorCodePct)} />
        <Values pair={pair} label="Released" render={m => <time>{m.releaseDate}</time>} />
      </dl>
      <div className="vt-model-pair">
        {pair.map(m => (
          <div key={m.slug}>
            <strong>{harnessText(m.name)}</strong>
            <p>{harnessText(m.planNote)}</p>
            <Link to="/models/$slug" params={{ slug: m.pricingGuideSlug }} className="sl-link">Pricing guide</Link>
            <a href={m.aichartsUrl} className="sl-link">aicharts</a>
            <a href={m.terminalBenchSourceUrl} className="sl-link">Benchmark run</a>
            <a href={m.gradeUrl} className="sl-link">Grade and trials</a>
          </div>
        ))}
      </div>
    </details>
  );
}

function LaunchCommands({ pair, onCopied }: { pair: ModelPair; onCopied: () => void }) {
  const [mode, setMode] = useState("direct");
  return (
    <section className="vt-launch" aria-label="Launch commands">
      <div className="vt-row">
        <h2>Launch a model</h2>
        <SegmentedControl ariaLabel="Launch method" value={mode} onChange={setMode}
          options={[{ value: "direct", label: "Direct" }, { value: "vapor", label: "With Vapor" }]} />
      </div>
      <div className="vt-model-pair">
        {pair.map(model => {
          const command = mode === "direct" ? model.cliCommand : model.vaporCommand;
          return (
            <div key={model.slug} role="group" aria-label={model.name}>
              <CodeBlock title={model.name} lang="bash" code={command ?? "agy models"} onCopied={command ? onCopied : undefined} />
              {!command && <p>Check your sign-in for the {harnessText(model.name)} ID before launching.</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

const orderColumns = [
  ["score", "Pass rate"],
  ["benchmarkCost", "Per attempt"],
  ["warmTurnCost", "Warm turn"],
] as const;

function Rankings({ comparison, frontier, select }: {
  comparison: ModelComparison;
  frontier: Set<string>;
  select: (model: CodingModelRecord) => void;
}) {
  const { harness, pair, metric } = comparison;
  const frontierLabel = metric === "benchmark" ? "Per attempt frontier" : "Warm turn frontier";
  const [sort, setSort] = useState<ComparisonSortKey>("score");
  const [reverse, setReverse] = useState(false);
  const sorted = filterAndSortModels(harness, sort);
  if (reverse) sorted.reverse();
  return (
    <section id="rankings" className="vt-rankings">
      <div className="vt-row">
        <h2>Model rankings <span>({sorted.length})</span></h2>
        <a href="https://aicharts.io/benchmarks/terminal-bench" className="sl-link">All setups on aicharts</a>
      </div>
      <p>Choose a row to change the first model. Each mean divides the board total by 330 attempts. An asterisk marks missing trial prices.</p>
      <table aria-label="Coding model rankings">
        <thead>
          <tr>
            <th scope="col">Model</th>
            <th scope="col" className="vt-run">Agent and run</th>
            {orderColumns.map(([key, label]) => {
              const descending = (key === "score") !== reverse;
              return (
                <th key={key} scope="col" aria-sort={sort === key ? descending ? "descending" : "ascending" : undefined}>
                  <button type="button" onClick={() => {
                    setReverse(key === sort && !reverse);
                    setSort(key);
                  }}>
                    {label}<span aria-hidden="true">{sort === key ? descending ? "↓" : "↑" : "↕"}</span>
                  </button>
                </th>
              );
            })}
            <th scope="col" className="vt-rates">Input / cache / output per 1M</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(model => {
            const selected = pair.indexOf(model);
            return (
              <tr key={model.slug} data-column={selected === -1 ? undefined : selected}>
                <th scope="row">
                  <button type="button" onClick={() => select(model)} aria-pressed={selected === 0}>
                    <ModelMark harnessId={model.harnessId} />
                    <span>{harnessText(model.name)}</span>
                    {frontier.has(model.slug) && <span className="vt-frontier">{frontierLabel}</span>}
                  </button>
                </th>
                <td className="vt-run">{harnessText(model.harnessLabel)} · v{model.terminalBenchVersion} · {model.terminalBenchEffort}</td>
                <td>
                  <span className="vt-score">
                    <span aria-hidden="true"><i style={{ width: formatPct(model.terminalBenchPct), background: HARNESS_META[model.harnessId].token }} /></span>
                    {formatPct(model.terminalBenchPct)}
                  </span>
                </td>
                <td>{formatShortUsd(model.costPerAttemptUsd)}{!hasTrialPrices(model) && <span title={`${priceCoverage(model)} trial prices visible`}>*</span>}</td>
                <td>{formatWarmTurnUsd(computeWarmTurnUsd(model))}</td>
                <td className="vt-rates">
                  {formatApiPerM(model.inputUsdPerM)} / {formatApiPerM(model.cacheReadUsdPerM)} / {formatApiPerM(model.outputUsdPerM)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="vt-method">
        Each run used the provider’s coding agent on 66 problems. Subscription allowances differ from API charges.
        A warm turn uses 100,000 input tokens with 90% read from cache and 1,000 output tokens.
      </p>
      <div className="vt-sources">
        {MODEL_DOWNLOADS.map(file => <a key={file.path} href={file.path} download className="sl-link">All runs in {file.label}</a>)}
        {COMPARISON_SOURCES.map(([label, href]) => <a href={href} key={href} className="sl-link">{label}</a>)}
      </div>
    </section>
  );
}

export function ModelsComparisonExplorer({ comparison }: { comparison: ModelComparison }) {
  const { harness, metric, pair } = comparison;
  const [first, second] = pair;
  const navigate = useNavigate({ from: "/models" });
  const search = useRouterState({ select: state => state.location.searchStr });
  const { landing, invalid } = rateSelection(search, first.slug, second.slug, metric);
  const onCopied = useBenchmarkActions(landing);
  const warmTurn = <Values pair={pair} label="Warm turn" emphasis render={m => formatWarmTurnUsd(computeWarmTurnUsd(m))} />;
  const inspector = useRef<HTMLElement>(null);
  const models = filterAndSortModels(harness, "score");
  const frontier = computeCostFrontier(models, metric);

  function update(next: ModelComparison, hash: true | string = true) {
    void navigate({
      replace: true, resetScroll: false, hash, hashScrollIntoView: false,
      search: comparisonParams(next),
    });
  }

  function choose(column: 0 | 1, model: CodingModelRecord) {
    update({ ...comparison, pair: chooseModel(pair, column, model) });
  }

  return (
    <div className="vt-models-explorer">
      {invalid && <p role="status" className="vt-method">
        The aicharts link did not match two available models and a warm turn. Choose both models below.
      </p>}
      {landing && <p className="vt-method" data-benchmark-link>
        A warm turn prices 90k cached, 10k fresh, and 1k output tokens. A benchmark attempt can take many turns.{" "}
        <a className="sl-link" referrerPolicy="no-referrer" href={studyLink(first.slug, second.slug)}>
          See these setups on aicharts · {SNAPSHOT}
        </a>
      </p>}
      <div className="vt-row vt-toolbar">
        <div role="group" aria-label="Filter by coding agent" className="vt-agents">
          {filters.map(id => (
            <button type="button" key={id} aria-pressed={harness === id}
              onClick={() => update(readComparison({ ...comparisonParams(comparison), harness: id }))}>
              {id === "all" ? "All" : (
                <><ModelMark harnessId={id} />{HARNESS_META[id].label}</>
              )}
              <span className="vt-count">{id === "all" ? CODING_MODELS.length : CODING_MODELS.filter(m => m.harnessId === id).length}</span>
            </button>
          ))}
        </div>
        <span className="vt-sample">66 problems · {first.terminalBenchTrials} trials per model</span>
      </div>
      <div className="vt-chart-shell">
        <section id="compare-models" className="vt-model-readout" aria-label="Compare two models" ref={inspector}>
          <div className="vt-model-pair">
            <ModelPicker label="First model" model={first} models={models} select={model => choose(0, model)} />
            <ModelPicker label="Second model" model={second} models={models} select={model => choose(1, model)} />
          </div>
          <dl>
            {metric === "warmTurn" && warmTurn}
            <Values pair={pair} label="Pass rate" emphasis render={m => formatPct(m.terminalBenchPct)} />
            <Values pair={pair} label="Per attempt" emphasis render={m => formatShortUsd(m.costPerAttemptUsd) + (hasTrialPrices(m) ? "" : "*")} />
            <Values pair={pair} label="Prices visible" render={priceCoverage} />
            {metric === "benchmark" && warmTurn}
            <Values pair={pair} label="Pass rate 95% CI" render={m => `±${m.terminalBenchCi95} pts`} />
            <Values pair={pair} label="Grade" render={m => m.originalVersion === m.terminalBenchVersion ? m.terminalBenchVersion : `${m.originalVersion} → ${m.terminalBenchVersion}`} />
            <Values pair={pair} label="Effort" render={m => m.terminalBenchEffort} />
          </dl>
          <p role="status" className="vt-model-pair-note">{comparisonNote(comparison)}</p>
          <ModelDetails pair={pair} />
        </section>
        <ModelCostChart
          models={models} pair={pair} metric={metric} frontier={frontier}
          onMetric={metric => update({ ...comparison, metric })}
          onSelect={model => choose(0, model)}
        />
      </div>
      <LaunchCommands pair={pair} onCopied={onCopied} />
      <Rankings comparison={comparison} frontier={new Set(frontier.map(m => m.slug))}
        select={model => {
          update({ ...comparison, pair: chooseModel(pair, 0, model) }, "compare-models");
          inspector.current?.querySelector<HTMLButtonElement>(".ui-select-trigger")?.focus({ preventScroll: true });
          inspector.current?.scrollIntoView({ block: "start" });
        }} />
    </div>
  );
}
