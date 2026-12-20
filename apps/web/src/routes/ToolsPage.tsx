// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { useRef, useState } from "react";
import { ToolHeader, ToolQuestions, ToolReadout } from "../components/tools/ToolWorkspace";
import { TOOL_GROUPS, filterTools, type ToolGroup } from "../data/tools/directory";
import { isSiteOrigin } from "../lib/tool-origin";
import { TRAIL_FEE_EXAMPLE, TRAIL_PAYER_LOOKUP, TRAIL_PAYER_STEP } from "../data/product";
import { TRAIL_BENCHMARKS, rateTierLabel, ratesFor } from "../data/tools/rates";
import { Link, useRouterState } from "@tanstack/react-router";
import { calculatorModel, calculatorSelection } from "../data/aicharts";
import { useBenchmarkActions } from "../lib/use-benchmark-actions";
import { harnessOption } from "../lib/harness-names";
import { SearchSelect } from "@vaportown/ui/SearchSelect";
import { CodeBlock } from "../components/CodeBlock";
import { withInlineCode } from "../components/InlineCode";
import { NerdGlyph } from "../components/NerdGlyph";
import { ThemeContrastCheckerBody } from "../components/tools/ThemeContrastChecker";
import {
  AGENT_RATE_MODELS,
  AGENTS_MD_PRESETS,
  AI_CRAWLER_AGENTS,
  CRAWLER_SOURCES,
  COMPACTION_STRATEGIES,
  COST_PRESETS,
  MCP_SERVER_PROFILES,
  PLAN_FEE_NOTE,
  PQC_ALGORITHM_SPECS,
  DISPATCH_RULES,
  DISPATCH_EXAMPLE,
  SANDBOX_CAPABILITIES,
  SANDBOX_DEFAULTS,
  SUBSCRIPTION_POOL_DEFAULTS,
  SUBSCRIPTION_POOL_PORTFOLIOS,
  SUPERVISED_CLAUDE_COMMAND,
  THINKING_EFFORT_LEVELS,
  TOOL_DIRECTORY_LEAD,
  TOOL_DIRECTORY_TITLE,
  TOOL_PAGES,
  CODEX_SAMPLE_JSONL,
  TRANSCRIPT_GUIDES,
  TRANSCRIPT_SAMPLE_JSONL,
  type TranscriptFormat,
  auditAgentsMarkdown,
  auditRobotsTxtForAiSearch,
  buildAgentSandboxPolicy,
  buildAiCrawlerPolicy,
  buildPqcReadinessPlan,
  buildWorkstationBootstrap,
  computeAgentCostEstimate,
  computeMcpVsCliEstimate,
  computeSubscriptionPoolEstimate,
  getToolBySlug,
  scrubTranscriptToMarkdown,
  simulateContextCompaction,
  simulateRoutingConfig,
  type BootstrapPlatform,
  type CompactionStrategyId,
  type DataHorizon,
  type FieldEncoding,
  type HarnessId,
  type PqcStackProfile,
  type ThinkingEffortId,
  type ToolPageSpec,
} from "../data/tools/catalog";
import "../styles/tools.css";
import "../styles/tool-workspace.css";

function formatUsd(value: number, decimals = 0, precision = decimals): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: precision,
  })}`;
}

function TokenCountField({
  id, label, count, min, max, setCount,
}: {
  readonly id: string;
  readonly label: string;
  readonly count: number;
  readonly min: number;
  readonly max: number;
  readonly setCount: (value: number) => void;
}) {
  // Keep partial input out of the price calculation until the field holds a valid count.
  const [incomplete, setIncomplete] = useState<string | null>(null);
  const exact = id + "-exact";
  const hint = id + "-limits";
  return (
    <div className="vt-field">
      <div className="vt-field-head">
        <label htmlFor={exact}>{label}</label>
        <input
          className="vt-select vt-token-count"
          type="number"
          inputMode="numeric"
          id={exact}
          required
          min={min}
          max={max}
          step={1}
          value={incomplete ?? count}
          aria-invalid={incomplete !== null}
          aria-describedby={incomplete !== null ? hint : undefined}
          onChange={({ currentTarget: field }) => {
            if (!field.validity.valid) {
              setIncomplete(field.value);
              return;
            }
            setIncomplete(null);
            setCount(field.valueAsNumber);
          }}
          onBlur={() => setIncomplete(null)}
        />
      </div>
      {incomplete !== null && (
        <span className="vt-stat-sub" id={hint} data-type="reading" role="status">
          Enter a whole number from {min.toLocaleString("en-US")} to {max.toLocaleString("en-US")}.
          The estimate uses {count.toLocaleString("en-US")}.
        </span>
      )}
      <input
        id={id}
        className="vt-range"
        type="range"
        aria-label={`Adjust ${label.toLowerCase()}`}
        min={min}
        max={max}
        step={1}
        value={count}
        onChange={(e) => {
          setIncomplete(null);
          setCount(e.currentTarget.valueAsNumber);
        }}
      />
    </div>
  );
}

function AgentCostCalculatorBody({ tool }: { readonly tool: ToolPageSpec }) {
  const search = useRouterState({ select: state => state.location.searchStr });
  const requested = calculatorSelection(search);
  const linked = requested.model && AGENT_RATE_MODELS.find(m => calculatorModel(m.id) === requested.model);
  const recordEdit = useBenchmarkActions(linked ? requested.landing : undefined);
  const defaultPreset = COST_PRESETS[1]!;
  const [presetId, setPresetId] = useState<string>(defaultPreset.id);
  const [modelId, setModelId] = useState<string>(linked?.id ?? "claude-opus-5-5");
  function workloadEdit() {
    if (modelId === linked?.id) recordEdit();
    setPresetId("custom");
  }
  const [activeDays, setActiveDays] = useState<number>(defaultPreset.activeDaysPerMonth);
  const [turnsPerDay, setTurnsPerDay] = useState<number>(defaultPreset.turnsPerDay);
  const [contextTokens, setContextTokens] = useState<number>(
    defaultPreset.contextTokensPerTurn,
  );
  const [outputTokens, setOutputTokens] = useState<number>(
    defaultPreset.outputTokensPerTurn,
  );
  const [cacheHitPct, setCacheHitPct] = useState<number>(defaultPreset.cacheHitPct);

  const [fee, setFee] = useState(200);
  const [writePct, setWritePct] = useState(defaultPreset.cacheSeedSharePct);

  const estimate = computeAgentCostEstimate({
    modelId,
    activeDaysPerMonth: activeDays,
    turnsPerDay,
    contextTokensPerTurn: contextTokens,
    outputTokensPerTurn: outputTokens,
    cacheHitPct,
    cacheSeedSharePct: writePct,
  });

  const selectedRates = ratesFor(estimate.model, contextTokens);

  function applyPreset(id: string) {
    const found = COST_PRESETS.find((p) => p.id === id);
    if (!found) return;
    if (found.id !== presetId && modelId === linked?.id) recordEdit();
    setPresetId(found.id);
    setActiveDays(found.activeDaysPerMonth);
    setTurnsPerDay(found.turnsPerDay);
    setContextTokens(found.contextTokensPerTurn);
    setOutputTokens(found.outputTokensPerTurn);
    setCacheHitPct(found.cacheHitPct);
    setWritePct(found.cacheSeedSharePct);
  }

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label="Monthly API cost">{formatUsd(estimate.monthlyApiCachedUsd, 2)}</ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Workload &amp; model inputs</h2>
              {(requested.invalid || requested.model && !linked) && (
                <p className="vt-stat-sub" role="status">
                  This link has no single supported model. The calculator shows an example. Choose a model below.
                </p>
              )}
              {requested.landing && linked && modelId === linked.id && (
                <p className="vt-stat-sub" data-benchmark-link>
                  <a className="sl-link" href={`https://aicharts.io/models/${requested.model}`} referrerPolicy="no-referrer">
                    {harnessText(linked.label)} on aicharts
                  </a>. Set your own turns per day and cache hit rate. One benchmark attempt can take many turns.
                </p>
              )}
              <div className="vt-preset-row vt-workloads" role="group" aria-label="Workload presets">
                {COST_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="vt-chip"
                    aria-pressed={presetId === preset.id}
                    onClick={() => applyPreset(preset.id)}
                  >
                    {harnessText(preset.label)}
                  </button>
                ))}
              </div>

              <div className="vt-field">
                <div className="vt-field-head">
                  <label htmlFor="calc-model">Model</label>
                  <span className="vt-field-val">{estimate.model.vendor}</span>
                </div>
                <ModelPicker id="calc-model" value={modelId} choose={setModelId} contextTokens={contextTokens} />
                <span className="vt-stat-sub" id="calc-rates">
                  ${selectedRates.freshInputPerM} fresh input / ${selectedRates.outputPerM} output per million tokens at the selected input size.
                </span>
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="calc-turns">
                  <span>Agent turns per active day</span>
                  <span className="vt-field-val">{turnsPerDay} per day</span>
                </label>
                <input
                  id="calc-turns"
                  className="vt-range"
                  type="range"
                  min={10}
                  max={600}
                  step={10}
                  value={turnsPerDay}
                  onChange={(e) => {
                    workloadEdit();
                    setTurnsPerDay(Number(e.target.value));
                  }}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="calc-days">
                  <span>Active coding days per month</span>
                  <span className="vt-field-val">{activeDays} days/mo</span>
                </label>
                <input
                  id="calc-days"
                  className="vt-range"
                  type="range"
                  min={1}
                  max={30}
                  step={1}
                  value={activeDays}
                  onChange={(e) => {
                    workloadEdit();
                    setActiveDays(Number(e.target.value));
                  }}
                />
              </div>

              <TokenCountField
                id="calc-ctx"
                label="Input tokens per turn"
                count={contextTokens}
                min={1_000}
                max={1_000_000}
                setCount={(value) => {
                  workloadEdit();
                  setContextTokens(value);
                }}
              />
              <TokenCountField
                id="calc-out"
                label="Output and reasoning tokens per turn"
                count={outputTokens}
                min={100}
                max={128_000}
                setCount={(value) => {
                  workloadEdit();
                  setOutputTokens(value);
                }}
              />

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="calc-cache">
                  <span>Prompt cache hit rate</span>
                  <span className="vt-field-val">{cacheHitPct}% cache reads</span>
                </label>
                <input
                  id="calc-cache"
                  className="vt-range"
                  type="range"
                  min={0}
                  max={99}
                  step={1}
                  value={cacheHitPct}
                  onChange={(e) => {
                    workloadEdit();
                    setCacheHitPct(Number(e.target.value));
                  }}
                />
              </div>
              {estimate.model.cacheWritePerM !== null && (
                <div className="vt-field">
                  <label className="vt-field-head" htmlFor="calc-writes">
                    <span>Cache writes as a share of input</span>
                    <span className="vt-field-val">{Math.round(estimate.cacheWriteShare * 100)}%</span>
                  </label>
                  <input id="calc-writes" type="range" className="vt-range"
                    min={0} max={100 - cacheHitPct} step={1}
                    value={Math.min(writePct, 100 - cacheHitPct)}
                    onChange={(e) => { workloadEdit(); setWritePct(Number(e.target.value)); }}
                  />
                </div>
              )}
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="calc-fee">
                  <span>Monthly fee to compare</span>
                  <span className="vt-field-val">${fee}</span>
                </label>
                <input id="calc-fee" type="range" className="vt-range"
                  min={5} max={500} step={5} value={fee}
                  onChange={(e) => setFee(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">2 · Estimated API cost</h2>
              <CostComparison rows={[
                {
                  label: `Monthly API estimate (${cacheHitPct}% cached)`,
                  usd: estimate.monthlyApiCachedUsd,
                  note: `${Math.round(estimate.monthlyFuel).toLocaleString("en-US")} Trail fuel · ${estimate.totalMonthlyTurns.toLocaleString("en-US")} turns`,
                  selected: true,
                },
                {
                  label: "Uncached API equivalent",
                  usd: estimate.monthlyApiUncachedUsd,
                  note: Math.abs(estimate.monthlyCacheSavingsUsd) < 0.005 ? "Within half a cent of this mix"
                    : `${formatUsd(Math.abs(estimate.monthlyCacheSavingsUsd), 2)}/mo ${estimate.monthlyCacheSavingsUsd < 0 ? "less" : "more"} without caching`,
                },
                { label: "Monthly fee to compare", usd: fee },
              ]} />
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Per turn at this mix</div>
                  <div id="calc-turn-price" className="vt-stat-num">
                    {formatUsd(estimate.blendedTurnUsd, 3, 6)}
                  </div>
                  <div className="vt-stat-sub">
                    {formatUsd(estimate.warmTurnUsd, 3, 6)} all reads · {formatUsd(estimate.coldTurnUsd, 3, 6)} all fresh
                  </div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Compared with ${fee}/month</div>
                  <div className="vt-stat-num">
                    {(estimate.monthlyApiCachedUsd / fee).toFixed(2)}× fee
                  </div>
                  <div className="vt-stat-sub">At the selected workload</div>
                </div>
              </div>

              <p className="ps-note" style={{ marginTop: 0, marginBottom: 14 }}>
                {estimate.model.tier && (
                  <>
                    {harnessText(estimate.model.label)} uses the {estimate.isLongContext ? "higher" : "base"} rate for this turn.
                    The higher rate applies above {estimate.model.tier.above.toLocaleString("en-US")} input tokens.{" "}
                  </>
                )}
                The estimate counts {(estimate.totalMonthlyTurns * contextTokens).toLocaleString("en-US")} input and{" "}
                {(estimate.totalMonthlyTurns * outputTokens).toLocaleString("en-US")} output tokens per month.
                {estimate.model.cacheWritePerM === null && " The reference lists no write price, so the estimate treats uncached input as fresh."}{" "}
                A plan can run out of quota before you finish this work.{" "}
                <a href="/blog/claude-code-pricing-and-real-session-costs">Check the calculation</a>.
              </p>
              <CodeBlock
                title="Index local sessions and list quota meters with Vapor Trail"
                lang="bash"
                code={TRAIL_PAYER_LOOKUP}
              />
              <p className="ps-note">
                {withInlineCode(TRAIL_PAYER_STEP)}
              </p>
              <p className="ps-note">
                Enter a complete UTC month and the fee you paid in dollars. Compare <code>priced_calls</code> with <code>calls</code> to see how much of the month Trail could price.
              </p>
              <CodeBlock
                title="Compare one month of recorded usage in Vapor Trail"
                lang="bash"
                code={TRAIL_FEE_EXAMPLE}
              />

              <div
                style={{
                  marginTop: 18,
                  paddingTop: 16,
                  borderTop: "1px solid var(--rule, rgba(0,0,0,0.1))",
                }}
              >
                <div className="eyebrow-quiet" style={{ marginBottom: 8 }}>
                  GitHub profile README SVG scorecard
                </div>
                <img
                  src={`/api/trail/badge.svg?spend=${Math.round(estimate.monthlyApiCachedUsd)}&fee=${fee}&cache=${cacheHitPct.toFixed(1)}&window=30d`}
                  alt="Vapor Trail coding agent token economics SVG scorecard"
                  width={520}
                  height={148}
                  style={{ maxWidth: "100%", height: "auto", display: "block", marginBottom: 10 }}
                />
                <p>Paste into your GitHub profile <code>README.md</code> (or generate locally with <code>trail badge --markdown</code>)</p>
                <CodeBlock
                  lang="markdown"
                  code={`[![Vapor Trail coding agent token scorecard](https://vapor.town/api/trail/badge.svg?spend=${Math.round(estimate.monthlyApiCachedUsd)}&fee=${fee}&cache=${cacheHitPct.toFixed(1)}&window=30d)](https://vapor.town/tools/agent-cost-calculator)`}
                />
              </div>
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/docs/$slug"
              params={{ slug: "coding-agent-pricing-and-quotas" }}
            >Pricing &amp; quota guide</Link>
          </nav>
        </div>
      </section>

      <section className="panel t-light" id="subscription-ceilings">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Subscription study · December 3, 2026</div>
          <div className="section-head">
            <h2 className="section-title">
              How the same plan compares across models
            </h2>
            <p className="section-lead">
              The <a href="https://github.com/vaportown/vapor-trail/blob/v0.6.6/data/benchmarks.json">Trail benchmark</a>{" "}
              projects a month at full use of the limits measured in the study.
              Your workload and quota can differ.
            </p>
          </div>
          <div className="doc-table-wrap">
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Model</th>
                  <th>Monthly fee in study</th>
                  <th>Estimated monthly API value</th>
                </tr>
              </thead>
              <tbody>
                {TRAIL_BENCHMARKS.map((row) => (
                  <tr key={row.model}>
                    <td data-label="Plan">{harnessText(row.plan)}</td>
                    <td data-label="Model">{harnessText(row.model)}</td>
                    <td data-label="Monthly fee in study">{formatUsd(row.fee, 0)}</td>
                    <td data-label="Estimated monthly API value">{formatUsd(row.api, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="cache-rates">
        <div className="panel-inner">
          <div className="eyebrow-quiet">models.dev/2026-12-13/standard-text-v1</div>
          <div className="section-head">
            <h2 className="section-title">
              Text API rates per million tokens
            </h2>
            <p className="section-lead">
              These <a href="https://github.com/vaportown/vapor-trail/blob/v0.6.10/data/rates.json">Trail reference rates</a>{" "}
              apply to separate categories of tokens. The calculator treats cache
              writes as fresh input when the snapshot omits a write price.
            </p>
          </div>
          <div className="doc-table-wrap">
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Harness</th>
                  <th>Fresh input</th>
                  <th>Cache read</th>
                  <th>Cache write</th>
                  <th>Output</th>
                  <th>Long-context rule</th>
                </tr>
              </thead>
              <tbody>
                {AGENT_RATE_MODELS.map((m) => (
                  <tr key={m.id}>
                    <td data-label="Model">
                      <code>{m.id}</code>
                    </td>
                    <td data-label="Harness">{harnessText(m.harness)}</td>
                    <td data-label="Fresh input">${m.freshInputPerM.toFixed(2)}</td>
                    <td data-label="Cache read">${m.cacheReadPerM.toFixed(2)}</td>
                    <td data-label="Cache write">{m.cacheWritePerM === null ? "Unlisted" : formatUsd(m.cacheWritePerM, 2)}</td>
                    <td data-label="Output">${m.outputPerM.toFixed(2)}</td>
                    <td data-label="Long-context rule" className="is-prose">
                      {rateTierLabel(m)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ToolQuestions tool={tool} />

          <div className="cta-row" style={{ marginTop: 24 }}>
            <Link to="/download" className="btn btn-primary">
              <span>Pool subscriptions in Vapor</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/blog/$slug"
              params={{ slug: "measuring-ai-subscription-subsidies" }}
              className="btn"
            >
              <span>Read the Vapor Trail market map</span>
            </Link>
            <Link
              to="/compare/$slug"
              params={{ slug: "codex-vs-claude-code" }}
              className="btn"
            >
              <span>{harnessText("Codex CLI vs. Claude Code")}</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function ModelPicker({ id, value, choose, contextTokens, showTier }: {
  readonly id: string;
  readonly value: string;
  readonly choose: (id: string) => void;
  readonly contextTokens?: number;
  readonly showTier?: boolean;
}) {
  const vendors = new Set(AGENT_RATE_MODELS.map(m => m.vendor));
  return (
    <SearchSelect
      renderLabel={harnessOption}
      id={id}
      value={value}
      data-search-placeholder="Find a model or provider"
      onChange={e => choose(e.target.value)}
    >
      {[...vendors].map(vendor => (
        <optgroup key={vendor} label={vendor}>
          {AGENT_RATE_MODELS.filter(m => m.vendor === vendor).map(m => {
            let detail;
            if (contextTokens !== undefined) {
              const rates = ratesFor(m, contextTokens);
              detail = `$${rates.freshInputPerM}/$${rates.outputPerM} per 1M`;
            } else if (showTier) {
              detail = m.tier ? "Tiered" : "One rate";
            }
            return (
              <option key={m.id} value={m.id} data-description={detail}>
                {m.label}
              </option>
            );
          })}
        </optgroup>
      ))}
    </SearchSelect>
  );
}

function CostComparison({ rows }: {
  readonly rows: readonly {
    readonly label: string;
    readonly usd: number;
    readonly note?: string;
    readonly selected?: boolean;
  }[];
}) {
  const peak = Math.max(...rows.map(row => row.usd));
  return (
    <dl className="vt-price-list">
      {rows.map(({ label, usd, note, selected }) => (
        <div key={label} aria-current={selected || undefined}>
          <dt>{label}</dt>
          <dd>{formatUsd(usd, 2)}</dd>
          <dd className="vt-bar" aria-hidden="true">
            <span style={{ width: peak ? `${100 * usd / peak}%` : 0 }} />
          </dd>
          {note && <dd className="vt-stat-sub">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

function McpTokenEstimatorBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [enabledIds, setEnabledIds] = useState<readonly string[]>([
    "browser-mcp",
    "github-mcp",
    "database-mcp",
  ]);
  const [turnsPerDay, setTurnsPerDay] = useState<number>(120);
  const [schemaPct, setSchemaPct] = useState(100);
  const [toolUsePct, setToolUsePct] = useState<number>(35);
  const [modelId, setModelId] = useState<string>("claude-opus-5-5");

  const result = computeMcpVsCliEstimate({
    enabledServerIds: enabledIds,
    turnsPerDay,
    activeDaysPerMonth: 22,
    schemaPct,
    toolUseTurnRatioPct: toolUsePct,
    modelId,
    cacheHitPct: 95,
  });

  function toggleServer(id: string) {
    setEnabledIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label={enabledIds.length && Math.abs(result.differenceUsd) >= 0.005
              ? `${result.differenceUsd > 0 ? "CLI" : "MCP"} saves per month` : "Monthly input"}>
              {!enabledIds.length ? "No groups" : Math.abs(result.differenceUsd) < 0.005
                ? "Within $0.005" : formatUsd(Math.abs(result.differenceUsd), 2)}
            </ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Choose example tool groups</h2>
              <div className="vt-check-list">
                {MCP_SERVER_PROFILES.map((server) => {
                  const checked = enabledIds.includes(server.id);
                  return (
                    <label className="vt-check-row" key={server.id}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleServer(server.id)}
                      />
                      <span>
                        <strong>{server.name}</strong> ({server.toolCount} tools ·{" "}
                        {server.mcpSchemaTokens.toLocaleString("en-US")} schema tokens · {server.avgMcpResultTokensPerTurn} result tokens)
                        <br />
                        <span style={{ color: "var(--ink-dark-muted)" }}>
                          <code>{server.cliAlternativeName}</code> ({server.skillFrontmatterTokens} metadata tokens · {server.avgCliOutputTokensPerTurn} result tokens)
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <label className="vt-field" style={{ marginTop: 18 }}>
                <span className="vt-field-head">
                  Share of schema tokens in each request <strong>{schemaPct}%</strong>
                </span>
                <input className="vt-range" id="mcp-schemas" type="range" min={0} max={100} step={1}
                  value={schemaPct} onChange={(e) => setSchemaPct(Number(e.target.value))} />
              </label>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="mcp-model">
                  <span>Pricing reference model (95% cached)</span>
                </label>
                <ModelPicker id="mcp-model" value={modelId} choose={setModelId} />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="mcp-turns">
                  <span>Requests per day over 22 days</span>
                  <span className="vt-field-val">{turnsPerDay} per day</span>
                </label>
                <input
                  id="mcp-turns"
                  className="vt-range"
                  type="range"
                  min={20}
                  max={500}
                  step={10}
                  value={turnsPerDay}
                  onChange={(e) => setTurnsPerDay(Number(e.target.value))}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="mcp-ratio">
                  <span>Requests calling one tool</span>
                  <span className="vt-field-val">{toolUsePct}%</span>
                </label>
                <input
                  id="mcp-ratio"
                  className="vt-range"
                  type="range"
                  min={5}
                  max={90}
                  step={5}
                  value={toolUsePct}
                  onChange={(e) => setToolUsePct(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">2 · Compare the same month</h2>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">MCP definitions per request</div>
                  <div className="vt-stat-num">
                    {result.mcpFixedSchemaTokensPerTurn.toLocaleString("en-US")} tok
                  </div>
                  <div className="vt-stat-sub">
                    {result.totalMcpTools} tool schemas ·{" "}
                    {result.contextPctOf200kWindow.toFixed(1)}% of 200K window
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Skill metadata per request</div>
                  <div className="vt-stat-num">
                    {result.cliFixedFrontmatterTokensPerTurn.toLocaleString("en-US")} tok
                  </div>
                  <div className="vt-stat-sub" data-type="reading">
                    Add 850 tokens for each invocation in this example
                  </div>
                </div>
              </div>
              <CostComparison rows={[
                { label: "MCP input", usd: result.mcpMonthlyUsd, note: `${result.mcpMonthlyTokensM.toFixed(2)} million tokens` },
                { label: "CLI skill input", usd: result.cliMonthlyUsd, note: `${result.cliMonthlyTokensM.toFixed(2)} million tokens` },
              ]} />
              <p id="mcp-difference">
                {!enabledIds.length ? "Choose at least one group to compare inputs." : Math.abs(result.differenceUsd) < 0.005
                  ? "The two input estimates are within half a cent."
                  : `${result.differenceUsd > 0 ? "The CLI skill" : "MCP"} costs ${formatUsd(Math.abs(result.differenceUsd), 2)} less in this example.`}
              </p>
              <p className="vt-stat-sub" style={{ marginBottom: 16 }}>
                Assume one tool on each active request, with an equal chance of using each selected group.
                Both estimates use base input rates with 95% cache reads. Outputs from the tools become input
                for the model. Model responses, cache writes, and subscription limits are outside this estimate.
              </p>
              <CodeBlock
                title="Inspect the two browser integrations on a Mac"
                lang="bash"
                code={`vapor-browser skill
vapor-browser mcp-config --agent codex`}
              />
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/docs/$slug"
              params={{ slug: "cli-skills-and-mcp-setup" }}
            >CLI skills &amp; MCP setup guide</Link>
          </nav>

          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}

function SubscriptionPoolPlannerBody({ tool }: { readonly tool: ToolPageSpec }) {
  const sample = SUBSCRIPTION_POOL_DEFAULTS;
  const [plan, setPlan] = useState(sample.plan);
  const [panes, setPanes] = useState(sample.parallelPanes);
  const [hours, setHours] = useState(sample.activeHoursPerDay);
  const [pace, setPace] = useState(sample.turnsPerPaneHour);
  const [days, setDays] = useState(sample.daysPerMonth);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [fees, setFees] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState(String(sample.extraTurns));
  const [cost, setCost] = useState(String(sample.centsPerTurn));
  const fee = fees[plan.id] ?? String(plan.exampleFeeUsd);
  const available = plan.clients.map((client) => counts[client] ?? String(sample.turnsPerSubscription));
  const valid = (value: string, integer = false) =>
    value.trim() !== "" && Number(value) >= 0 && Number(value) <= 1_000_000 &&
    (!integer || Number.isInteger(Number(value)));
  const validCounts = [...available, extra].every((v) => valid(v, true));
  const validPrices = valid(fee) && valid(cost);
  const busyHours = Math.min(5, hours);
  const est = computeSubscriptionPoolEstimate({
    parallelPanes: panes, activeHoursPerDay: hours, turnsPerPaneHour: pace, daysPerMonth: days,
    availableTurns: available.map(Number), extraTurns: Number(extra),
    monthlyFeeUsd: Number(fee), centsPerTurn: Number(cost),
  });

  function quantity(id: string, label: string, value: string, set: (v: string) => void, integer = false) {
    return (
      <label className="vt-field" key={id}>
        <span className="vt-field-head"><span>{harnessText(label)}</span></span>
        <input id={id} className="vt-select" type="number" min={0} max={1_000_000}
          step={integer ? 1 : "any"} required aria-invalid={!valid(value, integer)} value={value}
          onChange={(event) => set(event.target.value)} />
      </label>
    );
  }

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label="Busy hours">{validCounts ? `${est.coveragePct}% covered` : "Check counts"}</ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Estimate your busiest hours</h2>
              {([
                ["pool-panes", "Active panes", panes, 12, setPanes],
                ["pool-hours", "Active hours per day", hours, 24, setHours],
                ["pool-turns", "Turns per pane per hour", pace, 60, setPace],
                ["pool-days", "Workdays per month", days, 31, setDays],
              ] as const).map(([id, label, value, max, set]) => (
                <div className="vt-field" key={id}>
                  <label className="vt-field-head" htmlFor={id}>
                    <span>{label}</span><span className="vt-field-val">{value}</span>
                  </label>
                  <input id={id} className="vt-range" type="range" min={1} max={max} value={value}
                    onChange={(e) => set(Number(e.target.value))} />
                </div>
              ))}
              <h2 className="vt-step">2 · Pick an example and enter your own counts</h2>
              <div className="vt-preset-row" role="group" aria-label="Subscription examples">
                {SUBSCRIPTION_POOL_PORTFOLIOS.map((p) => (
                  <button key={p.id} type="button" className="vt-chip" aria-pressed={plan.id === p.id}
                    onClick={() => { setPlan(p); setExtra(String(sample.extraTurns)); }}>
                    {harnessText(p.label)}
                  </button>
                ))}
              </div>
              <p className="vt-stat-sub" style={{ marginBottom: 14 }}>
                Each subscription starts with {sample.turnsPerSubscription} example turns. Replace that number with a count from similar work.
                Count each subscription once. Enter zero if the work needs a different client.
              </p>
              {plan.clients.map((client, i) => quantity("pool-account-" + i,
                `Usable turns on ${client} in ${busyHours} ${busyHours === 1 ? "hour" : "hours"}`,
                available[i]!, (v) => setCounts((old) => ({ ...old, [client]: v })), true))}
              {quantity("pool-extra", "Additional turns from a reset during that time", extra, setExtra, true)}
            </div>
            <div className="vt-card" id="tool-results" tabIndex={-1}>
              <h2 className="vt-step">3 · Check the gap</h2>
              <div aria-live="polite" id="pool-coverage">
                {validCounts ? (
                  <div className="vt-stat-grid">
                    <div className="vt-stat-box">
                      <div className="vt-stat-label">{busyHours}-hour coverage</div>
                      <div className="vt-stat-num">{est.coveragePct}%</div>
                      <div className="vt-bar" aria-hidden="true">
                        <span style={{ width: `${est.coveragePct}%` }} />
                      </div>
                      <div className="vt-stat-sub">{est.suppliedTurns.toLocaleString("en-US")} available
                        {" · "}{est.peakTurns.toLocaleString("en-US")} needed</div>
                    </div>
                    <div className="vt-stat-box">
                      <div className="vt-stat-label">{est.shortfall ? "Turns short" : "Turns to spare"}</div>
                      <div className="vt-stat-num">{(est.shortfall || est.spare).toLocaleString("en-US")}</div>
                      <div className="vt-stat-sub">{panes} × {pace} × {busyHours}
                        {" = "}{est.peakTurns.toLocaleString("en-US")} turns</div>
                    </div>
                  </div>
                ) : <p role="alert">Enter whole turn counts between 0 and 1,000,000.</p>}
              </div>
              <p className="vt-stat-sub" style={{ marginBottom: 18 }}>
                This estimate assumes a steady pace and work you can divide among the selected subscriptions.
                A weekly limit, a longer prompt, or work tied to one client can shrink the available count.
              </p>
              <h2 className="vt-step">4 · Compare a month at that pace</h2>
              <p className="vt-stat-sub" style={{ marginBottom: 14 }}>
                {PLAN_FEE_NOTE} Check current prices for{" "}
                <a href="https://claude.com/pricing">{harnessText("Claude")}</a>,{" "}
                <a href="https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers">ChatGPT Pro</a>, and{" "}
                <a href="https://gemini.google/subscriptions/">Google AI</a>.
              </p>
              {quantity("pool-fee", "Total subscription fees in US dollars", fee,
                (v) => setFees((old) => ({ ...old, [plan.id]: v })))}
              {quantity("pool-cost", "API cost per turn in US cents", cost, setCost)}
              <div aria-live="polite" id="pool-month">
                {validPrices ? (
                  <div className="vt-stat-grid">
                    <div className="vt-stat-box">
                      <div className="vt-stat-label">At API rates</div>
                      <div className="vt-stat-num">{formatUsd(est.apiValueUsd, 2)}</div>
                      <div className="vt-stat-sub">{est.monthlyTurns.toLocaleString("en-US")} turns in {days} {days === 1 ? "day" : "days"}</div>
                    </div>
                    <div className="vt-stat-box">
                      <div className="vt-stat-label">API cost ÷ fees</div>
                      <div className="vt-stat-num">{est.valuePerFee === null ? "N/A" : `${est.valuePerFee.toFixed(2)}×`}</div>
                      <div className="vt-stat-sub">{formatUsd(Number(fee), 2)} monthly fees</div>
                    </div>
                  </div>
                ) : <p role="alert">Enter amounts between 0 and 1,000,000.</p>}
              </div>
              <p className="vt-stat-sub" style={{ marginBottom: 18 }}>
                The monthly estimate prices all planned turns, including any that would have to wait.
                The <a href="/blog/agent-tracing-tools">retry example</a> costs {sample.centsPerTurn} cents a turn.
                Use your own average and bill to compare costs.
              </p>
              <CodeBlock
                title="Pool logins in Vapor"
                lang="bash"
                code={`vapor harness import
vapor harness status
vapor claude`}
              />
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/compare/$slug"
              params={{ slug: "claude-max-vs-chatgpt-pro-vs-google-ai-ultra" }}
            >Max vs. Pro vs. Ultra</Link>
          </nav>

          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}

function SandboxPolicyBuilderBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [enabledIds, setEnabledIds] = useState<readonly string[]>(SANDBOX_DEFAULTS.enabledCapabilityIds);
  const [useWorktree, setUseWorktree] = useState<boolean>(SANDBOX_DEFAULTS.useGitWorktree);
  const [unattended, setUnattended] = useState<boolean>(SANDBOX_DEFAULTS.unattendedMission);
  const [workspaceWrite, setWorkspaceWrite] = useState<boolean>(SANDBOX_DEFAULTS.codexWorkspaceWrite);

  const policy = buildAgentSandboxPolicy({
    enabledCapabilityIds: enabledIds,
    useGitWorktree: useWorktree,
    unattendedMission: unattended,
    codexWorkspaceWrite: workspaceWrite,
  });

  function toggleCap(id: string) {
    setEnabledIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label="Example risk">{policy.riskTier}</ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">{harnessText("1 · Ask before running these Claude Code commands")}</h2>
              <div className="vt-check-list">
                {SANDBOX_CAPABILITIES.map((cap) => (
                  <label className="vt-check-row" key={cap.id}>
                    <input
                      type="checkbox"
                      checked={enabledIds.includes(cap.id)}
                      onChange={() => toggleCap(cap.id)}
                    />
                    <span>
                      <strong>{cap.label}</strong>
                      <br />
                      <span style={{ color: "var(--ink-dark-muted)" }} data-type="reading">
                        {cap.detail}
                      </span>
                    </span>
                  </label>
                ))}
              </div>

              <h2 className="vt-step">{harnessText("2 · Choose a checkout and Codex settings")}</h2>
              <div className="vt-check-list">
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={useWorktree}
                    onChange={(e) => setUseWorktree(e.target.checked)}
                  />
                  <span>
                    <strong>Prepare a separate Git worktree</strong>
                  </span>
                </label>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={workspaceWrite}
                    onChange={(e) => setWorkspaceWrite(e.target.checked)}
                  />
                  <span>
                    <strong>{harnessText("Allow Codex to write in the workspace")}</strong>
                  </span>
                </label>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={unattended}
                    onChange={(e) => setUnattended(e.target.checked)}
                  />
                  <span>
                    <strong>{harnessText("Run Codex without approval requests")}</strong>
                  </span>
                </label>
              </div>
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">3 · Review the two examples</h2>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Example risk estimate</div>
                  <div className="vt-stat-num">{policy.riskTier}</div>
                  <div className="vt-stat-sub">
                    {policy.allowRuleCount} allow · {policy.askRuleCount} ask · {policy.denyRuleCount} deny
                  </div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Checkout</div>
                  <div className="vt-stat-num">
                    {useWorktree ? "worktree" : "shared"}
                  </div>
                  <div className="vt-stat-sub">
                    {harnessText(unattended ? "Codex cannot request more access" : "Codex can request more access")}
                  </div>
                </div>
              </div>

              <ul className="vt-diag-list" aria-label="Sandbox diagnostics">
                {policy.findings.map((f) => (
                  <li className="vt-diag-item" key={f.id}>
                    <span className="vt-diag-badge" data-type="ui">
                      {f.severity === "ok"
                        ? "Pass"
                        : f.severity === "warn"
                          ? "Advisory"
                          : "Action"}
                    </span>
                    <strong>{harnessText(f.title)}</strong>
                    <div style={{ marginTop: 4, color: "var(--ink-dark-muted)" }}>
                      {harnessText(f.detail)}
                    </div>
                  </li>
                ))}
              </ul>

              <CodeBlock
                title="Check the branch before continuing"
                lang="bash"
                code={policy.worktreeSnippet}
              />
              <p className="vt-stat-sub" style={{ marginBlock: 14 }}>
                {harnessText("Choose one client. For Claude Code, review the")} <a href="https://code.claude.com/docs/en/permissions">permission rules</a> before merging them into your settings in the intended checkout.
              </p>
              <CodeBlock title="Claude Code · .claude/settings.json" lang="json" code={policy.claudeSettingsJson} />
              <CodeBlock title="Claude Code · supervised session" lang="bash" code={SUPERVISED_CLAUDE_COMMAND} />
              <p className="vt-stat-sub" style={{ marginBlock: 14 }}>
                {harnessText("For Codex, review the")} <a href="https://developers.openai.com/codex/cli/reference/">sandbox and approval settings</a>. {harnessText("They apply independently of Claude Code rules.")}
              </p>
              <CodeBlock title="Codex · launch command" lang="bash" code={policy.codexCommand} />
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/docs/$slug"
              params={{ slug: "coding-agent-sandboxing-and-permissions" }}
            >Sandboxing guide</Link>
          </nav>

          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}

const HARNESS_OPTIONS: readonly { readonly id: HarnessId; readonly label: string }[] = [
  { id: "claude", label: "Claude Code (claude)" },
  { id: "codex", label: "OpenAI Codex CLI (codex)" },
  { id: "agy", label: "Google Antigravity (agy)" },
];

function RoutingTomlSimulatorBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [assignments, setAssignments] = useState<Readonly<Record<string, HarnessId>>>({});
  const [prompt, setPrompt] = useState(DISPATCH_EXAMPLE);
  const [defaultProvider, setDefaultProvider] = useState<HarnessId>("claude");
  const [maxPanes, setMaxPanes] = useState(4);
  const sim = simulateRoutingConfig({ assignments, prompt, defaultProvider, maxPanes });

  function selector(id: string, label: string, provider: HarnessId, set: (id: HarnessId) => void) {
    return (
      <div className="vt-field" key={id}>
        <label htmlFor={id} className="vt-field-head">{label}</label>
        <SearchSelect renderLabel={harnessOption} id={id} className="vt-select" value={provider}
          onChange={(e) => set(e.target.value as HarnessId)}>
          {HARNESS_OPTIONS.map((h) => <option value={h.id} key={h.id}>{h.label}</option>)}
        </SearchSelect>
      </div>
    );
  }

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label={sim.tag ? `${sim.window} window` : "Default client"}>
              {sim.provider}
            </ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Choose a client for each tag</h2>
              {DISPATCH_RULES.map((rule) => selector(
                `route-${rule.id}-primary`, `${rule.tag} opens in the ${rule.window} window`,
                assignments[rule.id] ?? rule.provider,
                (id) => setAssignments((prior) => ({ ...prior, [rule.id]: id })),
              ))}
              {selector("route-default", "Default client", defaultProvider, setDefaultProvider)}
              <label className="vt-field">
                <span className="vt-field-head">Maximum panes per window <strong>{maxPanes}</strong></span>
                <input type="range" id="route-panes" className="vt-range" min={1} max={4}
                  value={maxPanes} onChange={(e) => setMaxPanes(Number(e.target.value))} />
              </label>
              <label className="vt-field">
                <span className="vt-field-head">Sample dispatch prompt</span>
                <textarea data-type="code" className="vt-select" id="route-prompt" rows={3} value={prompt}
                  onChange={(e) => setPrompt(e.target.value)} />
              </label>
              <div className="vt-tag-options" role="group" aria-label="Add a tag to the prompt">
                {DISPATCH_RULES.map(({ tag }) => (
                  <button type="button" key={tag} className="vt-chip"
                    disabled={prompt.toLowerCase().includes(tag)}
                    onClick={() => setPrompt(text => text ? `${text} ${tag}` : tag)}>
                    {tag}
                  </button>
                ))}
              </div>
              <p className="vt-stat-sub">
                Try adding [plan] after [review]. Rules run in the order shown.
                The first match wins, regardless of where the tag appears.
              </p>
            </div>
            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">2 · Preview a dispatch</h2>
              <p id="route-result">
                {sim.tag ? `${sim.tag} selects the ${sim.window} window.` : "No tag matched. Vapor chooses a window by topic."}
                {" "}Client preference is {harnessText(HARNESS_OPTIONS.find((h) => h.id === sim.provider)?.label ?? "")}.
              </p>
              <p className="vt-stat-sub" style={{ marginBottom: 16 }}>
                This preview assumes a dispatch without a provider flag or plugin overrides.
                An explicit <code>--provider</code> wins over a rule or plugin.
                Check which clients are eligible for the project before using these rules.
              </p>
              <p className="vt-stat-sub" style={{ marginBottom: 16 }}>
                Merge the example into the host’s file, keeping any higher priority rules first.
                <a href="/docs/rex-task-dispatch#programmable-routing"> Check the active policy</a> before the next dispatch.
              </p>
              <CodeBlock
                title="~/.config/vapor/routing.toml"
                lang="toml"
                code={sim.routingToml}
              />
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/compare/$slug"
              params={{ slug: "local-subscription-routing-vs-api-gateways" }}
            >Local routing vs. API gateways</Link>
          </nav>

          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}

export function ToolsIndexPage() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<ToolGroup>("All");
  const search = useRef<HTMLInputElement>(null);
  const first = useRef<HTMLAnchorElement>(null);
  const matches = filterTools(TOOL_PAGES, group, query);

  function clearSearch() {
    setQuery("");
    search.current?.focus();
  }

  return (
    <section className="panel t-paper vt-directory">
      <div className="panel-inner">
        <div className="vt-directory-heading vt-utilities">
          <h1>{TOOL_DIRECTORY_TITLE}</h1>
          <a href="/tools.md">Markdown</a>
        </div>
        <p className="vt-intro">{TOOL_DIRECTORY_LEAD}</p>
        <div className="vt-find" role="search" aria-label="Tools">
          <div className="vt-search">
            <NerdGlyph name="search" size="sm" />
            <input
              type="search"
              ref={search}
              aria-label="Search tools"
              aria-controls="tool-directory"
              placeholder="Find a tool"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Escape") clearSearch();
                if (e.key === "Enter" && query.trim()) first.current?.click();
              }}
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={clearSearch}>
                <NerdGlyph name="close" size="sm" />
              </button>
            )}
          </div>
          <div className="vt-groups" role="group" aria-label="Filter tools by category">
            {TOOL_GROUPS.map(option => (
              <button
                key={option}
                type="button"
                aria-pressed={group === option}
                aria-controls="tool-directory"
                onClick={() => setGroup(option)}
              >
                {option}
              </button>
            ))}
          </div>
          <span className="vt-count-tools" role="status">
            {matches.length} {matches.length === 1 ? "tool" : "tools"}
          </span>
        </div>
        <div id="tool-directory">
          {matches.map((tool, index) => (
            <article key={tool.slug}>
              <h2>
                <Link
                  className="vt-tool-link"
                  ref={index === 0 ? first : undefined}
                  to="/tools/$slug"
                  params={{ slug: tool.slug }}
                >
                  {harnessText(tool.navLabel)}
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
              </h2>
              <p>{harnessText(tool.description)}</p>
              <a className="vt-tool-md" href={tool.mdPath} aria-label={tool.navLabel + " Markdown"}>
                .md
              </a>
            </article>
          ))}
          {!matches.length && (
            <div className="vt-nothing">
              <h2>No matching tools</h2>
              <button type="button" className="btn" onClick={() => {
                setGroup("All");
                clearSearch();
              }}>
                Show all tools
              </button>
            </div>
          )}
        </div>
        <nav className="vt-further" aria-label="Related pages">
          <Link to="/compare">Stack comparisons</Link>
          <Link to="/buildlog">32-hour Buildlog receipts</Link>
        </nav>
      </div>
    </section>
  );
}

export function ToolDetailPage({ slug }: { readonly slug: string }) {
  const tool = getToolBySlug(slug);
  const [revision, setRevision] = useState(0);
  const model = useRouterState({ select: state => slug === "agent-cost-calculator"
    ? calculatorSelection(state.location.searchStr).model : undefined });
  if (!tool) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">Tool not found.</h1>
          <p className="docs-desc">
            Choose a tool from the directory.
          </p>
          <Link to="/tools" className="btn btn-primary">
            Browse all tools
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="vt-tool-page">
      <ToolHeader key={slug} tool={tool} onReset={() => setRevision(n => n + 1)} />
      <ToolBody key={slug + revision + (model ?? "")} tool={tool} />
    </div>
  );
}

function ToolBody({ tool }: { readonly tool: ToolPageSpec }) {
  if (tool.slug === "agent-cost-calculator") {
    return <AgentCostCalculatorBody tool={tool} />;
  }
  if (tool.slug === "agents-md-token-auditor") {
    return <AgentsMdAuditorBody tool={tool} />;
  }
  if (tool.slug === "subscription-pool-planner") {
    return <SubscriptionPoolPlannerBody tool={tool} />;
  }
  if (tool.slug === "agent-sandbox-policy-builder") {
    return <SandboxPolicyBuilderBody tool={tool} />;
  }
  if (tool.slug === "routing-toml-simulator") {
    return <RoutingTomlSimulatorBody tool={tool} />;
  }
  if (tool.slug === "coding-agent-workstation-bootstrap") {
    return <WorkstationBootstrapBody tool={tool} />;
  }
  if (tool.slug === "context-window-and-compaction-simulator") {
    return <ContextCompactionSimulatorBody tool={tool} />;
  }
  if (tool.slug === "agent-transcript-markdown-scrubber") {
    return <TranscriptScrubberBody tool={tool} />;
  }
  if (tool.slug === "llms-txt-and-ai-crawler-validator") {
    return <AiCrawlerValidatorBody tool={tool} />;
  }
  if (tool.slug === "post-quantum-readiness-calculator") {
    return <PostQuantumReadinessBody tool={tool} />;
  }
  if (tool.slug === "theme-contrast-checker") {
    return <ThemeContrastCheckerBody tool={tool} />;
  }
  return <McpTokenEstimatorBody tool={tool} />;
}

function AgentsMdAuditorBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [presetId, setPresetId] = useState<string>(AGENTS_MD_PRESETS[0]!.id);
  const [draft, setDraft] = useState<string | null>(null);
  const [content, setContent] = useState<string>(AGENTS_MD_PRESETS[0]!.content);
  const [turnsPerDay, setTurnsPerDay] = useState<number>(180);
  const [modelId, setModelId] = useState<string>("claude-opus-5-5");

  const audit = auditAgentsMarkdown({
    content,
    turnsPerDay,
    activeDaysPerMonth: 22,
    modelId,
    cacheHitPct: 95,
  });

  function selectPreset(id: string) {
    const found = AGENTS_MD_PRESETS.find((p) => p.id === id);
    if (!found) return;
    if (presetId === "custom") setDraft(content);
    setPresetId(found.id);
    setContent(found.content);
  }

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label="Tokens per turn">{audit.estimatedTokens.toLocaleString("en-US")}</ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Paste or select an instruction file (local browser-only)</h2>
              <div className="vt-preset-row" role="group" aria-label="Sample instruction files">
                {AGENTS_MD_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="vt-chip"
                    aria-pressed={presetId === p.id}
                    onClick={() => selectPreset(p.id)}
                  >
                    {harnessText(p.label)}
                  </button>
                ))}
                {draft !== null && presetId !== "custom" && (
                  <button type="button" className="vt-chip" onClick={() => {
                    setContent(draft);
                    setDraft(null);
                    setPresetId("custom");
                  }}>Restore my draft</button>
                )}
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="agents-md-input">
                  <span>Markdown source (CLAUDE.md or AGENTS.md)</span>
                  <span className="vt-field-val">
                    {audit.lineCount} lines · {audit.wordCount} words
                  </span>
                </label>
                <textarea data-type="code"
                  id="agents-md-input"
                  className="vt-textarea"
                  value={content}
                  spellCheck={false}
                  onChange={(e) => {
                    setPresetId("custom");
                    setContent(e.target.value);
                  }}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="auditor-model">
                  <span>Reference pricing model (95% cached, 22 days/mo)</span>
                </label>
                <ModelPicker id="auditor-model" value={modelId} choose={setModelId} />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="auditor-turns">
                  <span>Agent turns per active day (including subagents)</span>
                  <span className="vt-field-val">{turnsPerDay} per day</span>
                </label>
                <input
                  id="auditor-turns"
                  className="vt-range"
                  type="range"
                  min={20}
                  max={600}
                  step={10}
                  value={turnsPerDay}
                  onChange={(e) => setTurnsPerDay(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">2 · Token footprint &amp; cross-harness diagnostics</h2>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Estimated tokens / turn</div>
                  <div className="vt-stat-num">
                    {audit.estimatedTokens.toLocaleString("en-US")} tok
                  </div>
                  <div className="vt-stat-sub">
                    Tier: {audit.budgetTier} · {audit.headingCount} headings ·{" "}
                    {audit.codeBlockCount} code blocks
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Monthly preamble volume</div>
                  <div className="vt-stat-num">
                    {audit.monthlyTokensM.toFixed(2)}M tok
                  </div>
                  <div className="vt-stat-sub">
                    {formatUsd(audit.monthlyCachedUsd, 2)} warm ·{" "}
                    {formatUsd(audit.monthlyUncachedUsd, 2)} uncached
                  </div>
                </div>
              </div>

              <ul className="vt-diag-list" aria-label="Portability findings">
                {audit.findings.map((f) => (
                  <li className="vt-diag-item" key={f.id}>
                    <span className="vt-diag-badge" data-type="ui">
                      {f.severity === "ok"
                        ? "Pass"
                        : f.severity === "warn"
                          ? "Advisory"
                          : "Action"}
                    </span>
                    <strong>{harnessText(f.title)}</strong>
                    <div style={{ marginTop: 4, color: "var(--ink-dark-muted)" }}>
                      {harnessText(f.detail)}
                    </div>
                  </li>
                ))}
              </ul>

              <p className="vt-stat-sub">
                This scenario includes the file on each turn. Actual context and caching depend on the client.
                {" "}<a href="/docs/portable-agents-md-and-claude-md">Check the loaded files</a> before adding an import.
                If you need one, preserve the rules in CLAUDE.md and add this line next to AGENTS.md.
              </p>
              <CodeBlock title="Optional line inside CLAUDE.md" lang="markdown" code="@AGENTS.md" />
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/docs/$slug"
              params={{ slug: "portable-agents-md-and-claude-md" }}
            >AGENTS.md &amp; CLAUDE.md guide</Link>
          </nav>

          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}

const BOOTSTRAP_PLATFORMS: readonly {
  readonly id: BootstrapPlatform;
  readonly label: string;
}[] = [
  { id: "macos-arm64", label: "macOS 14+ (Apple silicon)" },
  { id: "linux-x64", label: "Linux x86_64" },
  { id: "linux-arm64", label: "Linux ARM64" },
];

function WorkstationBootstrapBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [platform, setPlatform] = useState<BootstrapPlatform>("macos-arm64");
  const [harnesses, setHarnesses] = useState<readonly HarnessId[]>([
    "claude",
    "codex",
    "agy",
  ]);
  const [seats, setSeats] = useState<number>(2);
  const [includeBrowser, setIncludeBrowser] = useState<boolean>(true);
  const [includeTrail, setIncludeTrail] = useState<boolean>(true);

  const boot = buildWorkstationBootstrap({
    platform,
    harnesses,
    seatsPerHarness: seats,
    includeVaporBrowser: includeBrowser,
    includeVaporTrail: includeTrail,
  });

  function toggleHarness(id: HarnessId) {
    setHarnesses((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  }

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label="Planned sign-ins">{boot.totalConfiguredSeats}</ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Choose a platform and clients</h2>
              <div
                className="vt-preset-row"
                role="group"
                aria-label="Workstation OS"
              >
                {BOOTSTRAP_PLATFORMS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="vt-chip"
                    aria-pressed={platform === p.id}
                    onClick={() => setPlatform(p.id)}
                  >
                    {harnessText(p.label)}
                  </button>
                ))}
              </div>

              <div className="vt-check-list">
                {HARNESS_OPTIONS.map((h) => (
                  <label className="vt-check-row" key={h.id}>
                    <input
                      type="checkbox"
                      checked={harnesses.includes(h.id)}
                      disabled={harnesses.length === 1 && harnesses[0] === h.id}
                      onChange={() => toggleHarness(h.id)}
                    />
                    <span>
                      <strong>{harnessText(h.label)}</strong>
                    </span>
                  </label>
                ))}
              </div>

              {harnesses.length === 1 && (
                <p role="status" className="vt-stat-sub">Select another client before removing the last one.</p>
              )}

              {harnesses.some((id) => id !== "agy") && (
                <div className="vt-field" style={{ marginTop: 16 }}>
                  <label className="vt-field-head" htmlFor="boot-seats">
                    <span>{harnessText("Sign-ins per client for Claude Code and Codex")}</span>
                    <span className="vt-field-val">{seats}</span>
                  </label>
                  <input
                    id="boot-seats"
                    className="vt-range"
                    type="range"
                    min={1}
                    max={4}
                    step={1}
                    value={seats}
                    onChange={(e) => setSeats(Number(e.target.value))}
                  />
                </div>
              )}
              {harnesses.includes("agy") && (
                <p className="ps-note">{harnessText("Antigravity keeps one login per host. Signing in again replaces it.")}</p>
              )}

              <div className="vt-check-list" style={{ marginTop: 12 }}>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={boot.browserIncluded}
                    disabled={platform !== "macos-arm64"}
                    onChange={(e) => setIncludeBrowser(e.target.checked)}
                  />
                  <span>
                    <strong>Install Vapor Browser and its service (macOS)</strong>
                  </span>
                </label>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={includeTrail}
                    onChange={(e) => setIncludeTrail(e.target.checked)}
                  />
                  <span>
                    <strong>Index local usage with Vapor Trail</strong>
                  </span>
                </label>
              </div>
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">2 · Review and run the script</h2>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Planned sign-ins</div>
                  <div className="vt-stat-num">
                    {boot.totalConfiguredSeats}
                  </div>
                  <div className="vt-stat-sub">
                    {harnesses.length} {harnesses.length === 1 ? "client" : "clients"}
                  </div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Vapor CLI folder</div>
                  <div className="vt-stat-num">~/.local/bin</div>
                  <div className="vt-stat-sub">
                    User directory
                  </div>
                </div>
              </div>

              <p className="ps-note">
                Save the script as <code>setup.sh</code> on the new host. Review the installers.
                {harnesses.includes("codex") && harnessText(" Install npm before you set up Codex.")}
                {seats > 1 && harnesses.some(id => id !== "agy") && " The script stops if a folder for an extra sign-in exists."}
              </p>
              <p className="ps-note">
                Run <code>sh setup.sh</code> and finish each sign-in when prompted. If a step fails, check what succeeded before retrying.
                Keep <code>~/.local/bin</code> on your <code>PATH</code> in new terminals.
              </p>
              <CodeBlock
                title="Workstation setup script"
                lang="bash"
                code={boot.installScript}
              />

              <div style={{ marginTop: 14 }}>
                <CodeBlock
                  title="Update Vapor and your clients"
                  lang="bash"
                  code={boot.updateScript}
                />
              </div>
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/docs/$slug"
              params={{
                slug: "install-and-update-claude-code-codex-and-antigravity",
              }}
            >Installation and updates</Link>
          </nav>

          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}

function ContextCompactionSimulatorBody({
  tool,
}: {
  readonly tool: ToolPageSpec;
}) {
  const [modelId, setModelId] = useState<string>("claude-opus-5-5");
  const [agentsMdTokens, setAgentsMdTokens] = useState<number>(800);
  const [mcpTokens, setMcpTokens] = useState<number>(12_000);
  const [turnGrowth, setTurnGrowth] = useState<number>(9_000);
  const [thinking, setThinking] = useState<ThinkingEffortId>("high");
  const [strategy, setStrategy] =
    useState<CompactionStrategyId>("subagent-forks");
  const [sessionTurns, setSessionTurns] = useState<number>(30);

  const plans = COMPACTION_STRATEGIES.map(option => ({
    ...option,
    result: simulateContextCompaction({
      modelId,
      rootAgentsMdTokens: agentsMdTokens,
      mcpSchemaTokens: mcpTokens,
      turnGrowthTokens: turnGrowth,
      baseOutputTokens: 2_200,
      thinkingEffort: thinking,
      strategy: option.id,
      sessionTurns,
    }),
  }));
  const selected = plans.find(plan => plan.id === strategy)!;
  const sim = selected.result;

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label="Session API cost">{formatUsd(sim.sessionUsd, 2)}</ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Configure context growth, thinking effort, &amp; compaction</h2>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ctx-model">
                  <span>Model and context pricing</span>
                </label>
                <ModelPicker id="ctx-model" value={modelId} choose={setModelId} showTier />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ctx-thinking">
                  <span>Assumed output per request</span>
                </label>
                <SearchSelect
                  id="ctx-thinking"
                  className="vt-select"
                  value={thinking}
                  onChange={(e) =>
                    setThinking(e.target.value as ThinkingEffortId)
                  }
                >
                  {THINKING_EFFORT_LEVELS.map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>
                      {lvl.label}
                    </option>
                  ))}
                </SearchSelect>
                <p className="ps-note">Try a longer answer or more reasoning tokens. These multipliers are examples. Clients report different amounts of reasoning for the same setting.</p>
              </div>

              <div
                className="vt-preset-row"
                role="group"
                aria-label="Compaction strategy"
                style={{ marginTop: 12 }}
              >
                {COMPACTION_STRATEGIES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="vt-chip"
                    aria-pressed={strategy === s.id}
                    onClick={() => setStrategy(s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <p className="vt-stat-sub">{selected.detail}</p>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ctx-mcp">
                  <span>Fixed AGENTS.md + MCP schema preamble</span>
                  <span className="vt-field-val">
                    {(agentsMdTokens + mcpTokens).toLocaleString("en-US")} tok
                  </span>
                </label>
                <input
                  id="ctx-mcp"
                  className="vt-range"
                  type="range"
                  min={0}
                  max={36_000}
                  step={1_500}
                  value={mcpTokens}
                  onChange={(e) => {
                    setAgentsMdTokens(800);
                    setMcpTokens(Number(e.target.value));
                  }}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ctx-growth">
                  <span>File read + tool stdout added per turn</span>
                  <span className="vt-field-val">
                    {turnGrowth.toLocaleString("en-US")} tok/turn
                  </span>
                </label>
                <input
                  id="ctx-growth"
                  className="vt-range"
                  type="range"
                  min={3_000}
                  max={24_000}
                  step={1_000}
                  value={turnGrowth}
                  onChange={(e) => setTurnGrowth(Number(e.target.value))}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ctx-turns">
                  <span>Turns in coding session</span>
                  <span className="vt-field-val">{sessionTurns} turns</span>
                </label>
                <input
                  id="ctx-turns"
                  className="vt-range"
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={sessionTurns}
                  onChange={(e) => setSessionTurns(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">2 · Context size and estimated session cost</h2>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Session API cost</div>
                  <div className="vt-stat-num">
                    {formatUsd(sim.sessionUsd, 2)}
                  </div>
                  <div className="vt-stat-sub">
                    {formatUsd(sim.unboundedSessionUsd, 2)} in one growing thread
                    {sim.savingsPct !== 0 && ` (${Math.abs(sim.savingsPct)}% ${sim.savingsPct > 0 ? "lower" : "higher"} here)`}
                  </div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Peak context</div>
                  <div className="vt-stat-num">
                    {Math.round(sim.peakContextTokens / 1000)}K tok
                  </div>
                  <div className="vt-stat-sub">
                    {sim.model.tier ? `${sim.turnsOverCliff} turns at the higher price` : "One price tier in this snapshot"}
                  </div>
                </div>
              </div>

              <CostComparison rows={plans.map(plan => ({
                label: plan.label,
                usd: plan.result.sessionUsd,
                note: `${plan.result.compactCount} ${plan.result.compactCount === 1 ? "summary" : "summaries"} · ${plan.result.peakContextTokens.toLocaleString("en-US")} tokens at peak`,
                selected: plan.id === strategy,
              }))} />
              <ul className="vt-diag-list" aria-label="Compaction diagnostics">
                <li className="vt-diag-item">
                  <span className="vt-diag-badge" data-type="ui">
                    Price tier
                  </span>
                  <strong>
                    {sim.cliffTurnUnbounded === null
                      ? "The simulation uses the same rates throughout."
                      : `Without compaction, prices change on turn ${sim.cliffTurnUnbounded}.`}
                  </strong>
                </li>
              </ul>

              <p className="ps-note">
                Each turn after the first reuses the earlier input at the cache read rate,
                except for the new context. The estimate excludes separate searches
                and the cost of writing summaries. Your provider may cache less.
              </p>
              <CodeBlock
                title="In Claude Code, say what the summary should preserve"
                lang="text"
                code="/compact Keep the branch name, remaining work, and failing test commands."
              />
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/docs/$slug"
              params={{ slug: "context-engineering-compaction-and-subagents" }}
            >Context &amp; compaction guide</Link>
          </nav>

          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}

function TranscriptScrubberBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [format, setFormat] = useState<TranscriptFormat>("jsonl");
  const [entries, setEntries] = useState({
    jsonl: TRANSCRIPT_SAMPLE_JSONL,
    text: "Check /Users/alex/shop/retry.ts\nThe second attempt passed.",
  });
  const rawInput = entries[format];
  const setRawInput = (input: string) => setEntries({ ...entries, [format]: input });
  const scrubbed = scrubTranscriptToMarkdown(rawInput, format);

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label={scrubbed.omittedRecords ? `${scrubbed.omittedRecords} omitted` : "Transcript"}>
              {scrubbed.turnCount} {scrubbed.turnCount === 1 ? "record" : "records"}
            </ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Choose the format of your excerpt</h2>
              <div className="vt-preset-row" role="group" aria-label="Excerpt format">
                <button type="button" className="vt-chip" aria-pressed={format === "jsonl"} onClick={() => setFormat("jsonl")}>
                  JSONL
                </button>
                <button type="button" className="vt-chip" aria-pressed={format === "text"} onClick={() => setFormat("text")}>
                  Plain text
                </button>
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="jsonl-input">
                  <span>{format === "jsonl" ? "One JSON record per line" : "Text from a conversation"}</span>
                  {format === "jsonl" && (
                    <span className="vt-field-val">
                      {scrubbed.turnCount} {scrubbed.turnCount === 1 ? "record" : "records"}
                    </span>
                  )}
                </label>
                <textarea data-type="code"
                  id="jsonl-input"
                  className="vt-textarea"
                  value={rawInput}
                  spellCheck={false}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  onChange={(e) => setRawInput(e.target.value)}
                />
              </div>
              <div className="vt-preset-row" style={{ marginBottom: 0 }}>
                {format === "jsonl" && (
                  <>
                    <button type="button" className="vt-chip" onClick={() => setRawInput(TRANSCRIPT_SAMPLE_JSONL)}>
                      {harnessText("Claude Code sample")}
                    </button>
                    <button type="button" className="vt-chip" onClick={() => setRawInput(CODEX_SAMPLE_JSONL)}>
                      {harnessText("Codex sample")}
                    </button>
                  </>
                )}
                <button type="button" className="vt-chip" onClick={() => setEntries({ jsonl: "", text: "" })}>
                  Clear both inputs
                </button>
              </div>
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">2 · Check the remaining text</h2>
              {scrubbed.omittedRecords > 0 && (
                <p role="status">
                  {scrubbed.omittedRecords} {scrubbed.omittedRecords === 1 ? "record has" : "records have"} no supported
                  message text. Check the input for tool results or incomplete JSON.
                </p>
              )}

              {scrubbed.turnCount > 0 ? (
                <CodeBlock
                  title="Markdown"
                  lang="text"
                  className="vt-transcript-preview"
                  lineNumbers={false}
                  code={scrubbed.markdown}
                />
              ) : (
                <p>Paste a short excerpt to preview the Markdown here.</p>
              )}
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link to="/blog/$slug" params={{ slug: "agent-tracing-tools" }}>Compare tracing tools</Link>
            {TRANSCRIPT_GUIDES.map(({ label, url }) => (
              <a key={url} href={url}><span>{harnessText(label)}</span></a>
            ))}
          </nav>
          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}

function AiCrawlerValidatorBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [siteOrigin, setSiteOrigin] = useState<string>("https://vapor.town");
  const [siteName, setSiteName] = useState<string>("Vapor");
  const [siteSummary, setSiteSummary] = useState<string>(
    "Run coding agents on macOS and Linux.",
  );
  const [allowSearchBots, setAllowSearchBots] = useState<boolean>(true);
  const [allowUserFetchBots, setAllowUserFetchBots] = useState<boolean>(true);
  const [allowTrainingBots, setAllowTrainingBots] = useState<boolean>(false);
  const [allowGoogleExtended, setAllowGoogleExtended] = useState(false);
  const [allowModelInput, setAllowModelInput] = useState(true);
  const [pastedRobots, setPastedRobots] = useState<string>(
    "User-agent: *\nDisallow: /api/\n\nUser-agent: ClaudeBot\nDisallow: /\n\nSitemap: https://vapor.town/sitemap.xml",
  );

  const validOrigin = isSiteOrigin(siteOrigin);
  const policy = buildAiCrawlerPolicy({
    siteOrigin,
    siteName,
    siteSummary,
    allowTrainingBots,
    allowSearchBots,
    allowUserFetchBots,
    allowGoogleExtended,
    allowModelInput,
    privateDisallowPaths: ["/api/", "/auth/"],
    docsPaths: ["/docs/getting-started.md", "/models.md", "/templates.md"],
  });

  const audit = auditRobotsTxtForAiSearch(pastedRobots);

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label="Crawler rules">
              {validOrigin ? `${policy.allowedBotCount} of ${AI_CRAWLER_AGENTS.length} allow` : "Check origin"}
            </ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Draft rules for public pages</h2>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ai-origin">
                  <span>Canonical site origin</span>
                </label>
                <input
                  id="ai-origin"
                  type="url"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  aria-invalid={!validOrigin}
                  aria-describedby={validOrigin ? undefined : "origin-help"}
                  className="vt-select"
                  value={siteOrigin}
                  onChange={(e) => setSiteOrigin(e.target.value)}
                />
                {!validOrigin && (
                  <span className="vt-stat-sub" role="status" id="origin-help" data-type="reading">
                    Enter an HTTP or HTTPS origin like https://example.com without a path, query or sign-in details.
                  </span>
                )}
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ai-name">
                  <span>Project or docs title</span>
                </label>
                <input
                  id="ai-name"
                  type="text"
                  className="vt-select"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                />
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ai-summary">
                  <span>One-sentence llms.txt summary</span>
                </label>
                <input
                  id="ai-summary"
                  type="text"
                  className="vt-select"
                  value={siteSummary}
                  onChange={(e) => setSiteSummary(e.target.value)}
                />
              </div>

              <label className="vt-check-row" style={{ marginTop: 8 }}>
                <input
                  type="checkbox"
                  checked={allowSearchBots}
                  onChange={(e) => setAllowSearchBots(e.target.checked)}
                />
                <span>
                  <strong>Allow search crawlers</strong> (Claude-SearchBot,
                  OAI-SearchBot, PerplexityBot)
                </span>
              </label>
              <label className="vt-check-row" style={{ marginTop: 8 }}>
                <input
                  type="checkbox"
                  checked={allowUserFetchBots}
                  onChange={(e) => setAllowUserFetchBots(e.target.checked)}
                />
                <span>
                  <strong>Allow requests from readers</strong>{" "}
                  (Claude-User, ChatGPT-User)
                </span>
              </label>
              <label className="vt-check-row" style={{ marginTop: 8 }}>
                <input
                  type="checkbox"
                  checked={allowTrainingBots}
                  onChange={(e) => setAllowTrainingBots(e.target.checked)}
                />
                <span>
                  <strong>Allow training crawlers</strong> (ClaudeBot, GPTBot)
                </span>
              </label>
              <label className="vt-check-row" style={{ marginTop: 8 }}>
                <input
                  type="checkbox"
                  checked={allowGoogleExtended}
                  onChange={(e) => setAllowGoogleExtended(e.target.checked)}
                />
                <span>
                  <strong>Allow Google-Extended</strong> (certain training and grounding uses outside Search)
                </span>
              </label>
              <label className="vt-check-row" style={{ marginTop: 8 }}>
                <input
                  type="checkbox"
                  checked={allowModelInput}
                  onChange={(e) => setAllowModelInput(e.target.checked)}
                />
                <span>
                  <strong>Allow content as model input</strong> (ai-input in the sample header)
                </span>
              </label>

              <div className="vt-field" style={{ marginTop: 14 }}>
                <label className="vt-field-head" htmlFor="robots-audit-input">
                  <span>Check a file for search crawler rules</span>
                  <span className="vt-field-val">
                    {audit.patternedSearchBots.length
                      ? "Pattern rules need review"
                      : `Literal / exclusions · ${audit.blockedSearchBots.length}`}
                  </span>
                </label>
                <textarea data-type="code"
                  id="robots-audit-input"
                  className="vt-textarea"
                  value={pastedRobots}
                  spellCheck={false}
                  onChange={(e) => setPastedRobots(e.target.value)}
                />
              </div>
              {audit.warnings.length > 0 ? (
                <ul
                  style={{
                    marginTop: 8,
                    paddingLeft: 18,
                    fontSize: 13,
                    lineHeight: 1.55,
                    color: "var(--ink-dark-muted)",
                  }}
                >
                  {audit.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">2 · Sample files</h2>
              <p style={{ marginBottom: 14 }}>
                Replace the example paths and sitemap with your own before publishing.
                The rules describe crawler preferences. Require authentication for private pages.
              </p>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Rules for /</div>
                  <div className="vt-stat-num">
                    {policy.allowedBotCount} allow · {policy.blockedBotCount} disallow
                  </div>
                  <div className="vt-stat-sub">
                    {AI_CRAWLER_AGENTS.length} named groups in robots.txt
                  </div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Sample response header</div>
                  <div className="vt-stat-num" style={{ fontSize: 14 }}>
                    {policy.contentSignalHeader}
                  </div>
                  <div className="vt-stat-sub" data-type="reading">Content-Signal describes how your content may be used.</div>
                </div>
              </div>

              {validOrigin ? (
                <>
                  <CodeBlock
                    title="robots.txt"
                    lang="text"
                    code={policy.robotsTxt}
                  />
                  <div style={{ marginTop: 14 }}>
                    <CodeBlock title="llms.txt" lang="markdown" code={policy.llmsTxt} />
                  </div>
                </>
              ) : (
                <p><a href="#ai-origin">Correct the site origin</a> to generate both files.</p>
              )}
              <h2>Check the provider’s rules</h2>
              <ul>
                {CRAWLER_SOURCES.map(([label, href]) => (
                  <li key={href}><a href={href}>{label}</a></li>
                ))}
              </ul>
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <a href="/llms.txt">Inspect live /llms.txt</a>
          </nav>

          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}

function PostQuantumReadinessBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [stack, setStack] = useState<PqcStackProfile>("multi-surface");
  const [horizon, setHorizon] = useState<DataHorizon>("multi-year");
  const [hasRemoteTls, setHasRemoteTls] = useState<boolean>(true);
  const [hasE2eeBoxes, setHasE2eeBoxes] = useState<boolean>(true);
  const [hasSignedUpdates, setHasSignedUpdates] = useState<boolean>(true);
  const [hasPasskeys, setHasPasskeys] = useState<boolean>(true);

  const [boxes, setBoxes] = useState(4);
  const [encoding, setEncoding] = useState<FieldEncoding>("base64");
  const bytes = (size: number) => size ? `${size.toLocaleString("en-US")} B` : "–";
  const plan = buildPqcReadinessPlan({
    boxes,
    encoding,
    stack,
    horizon,
    hasRemoteTls,
    hasE2eeBoxes,
    hasSignedUpdates,
    hasPasskeys,
  });

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <div className="vt-tool-grid">
            <ToolReadout label={hasE2eeBoxes ? "Sample boxes" : hasSignedUpdates ? "Two signatures" : "Client key share"}>
              {bytes(plan.boxBytes || plan.signatureBytes || plan.clientBytes)}
            </ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Choose the systems and fields to inspect</h2>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="pqc-stack">
                  <span>Primary runtime stack</span>
                </label>
                <SearchSelect
                  id="pqc-stack"
                  className="vt-select"
                  value={stack}
                  onChange={(e) => setStack(e.target.value as PqcStackProfile)}
                >
                  <option value="multi-surface">Rust, Apple, and Cloudflare</option>
                  <option value="rust-rustls">Rust CLI / daemon (rustls)</option>
                  <option value="apple-swift">macOS / iOS native (Swift + CryptoKit)</option>
                  <option value="cloudflare-web">Cloudflare Workers / Web API</option>
                </SearchSelect>
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="pqc-horizon">
                  <span>How long must the data stay private?</span>
                </label>
                <SearchSelect
                  id="pqc-horizon"
                  className="vt-select"
                  value={horizon}
                  onChange={(e) => setHorizon(e.target.value as DataHorizon)}
                >
                  <option value="long-lived">More than ten years</option>
                  <option value="multi-year">One to ten years</option>
                  <option value="ephemeral">Less than one year</option>
                </SearchSelect>
              </div>
              <div className="vt-check-list" style={{ marginTop: 14 }}>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={hasRemoteTls}
                    onChange={(e) => setHasRemoteTls(e.target.checked)}
                  />
                  <span>
                    <strong>Remote TLS 1.3 connections</strong> (API, relay, sync)
                  </span>
                </label>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={hasE2eeBoxes}
                    onChange={(e) => setHasE2eeBoxes(e.target.checked)}
                  />
                  <span>
                    <strong>Encrypted device keys</strong> (sealed boxes &amp; device keys)
                  </span>
                </label>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={hasSignedUpdates}
                    onChange={(e) => setHasSignedUpdates(e.target.checked)}
                  />
                  <span>
                    <strong>Signed releases, manifests, or plugins</strong> (Ed25519 + ML-DSA-65)
                  </span>
                </label>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={hasPasskeys}
                    onChange={(e) => setHasPasskeys(e.target.checked)}
                  />
                  <span>
                    <strong>WebAuthn and FIDO2 passkeys</strong>
                  </span>
                </label>
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="pqc-boxes">Number of boxes, including recovery · {boxes}</label>
                <input id="pqc-boxes" className="vt-range" type="range" min={1} max={66} value={boxes} disabled={!hasE2eeBoxes}
                  onChange={(event) => setBoxes(event.target.valueAsNumber)} />
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="pqc-encoding">Box and signature encoding</label>
                <SearchSelect id="pqc-encoding" className="vt-select" value={encoding} disabled={!hasE2eeBoxes && !hasSignedUpdates}
                  onChange={(event) => setEncoding(event.target.value as FieldEncoding)}>
                  <option value="binary">Binary</option>
                  <option value="base64">Base64 with padding</option>
                  <option value="hex">Hexadecimal</option>
                </SearchSelect>
              </div>
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1} aria-live="polite">
              <h2 className="vt-step">2 · Size of the selected fields</h2>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Client key share</div>
                  <div className="vt-stat-num">{bytes(plan.clientBytes)}</div>
                  <div className="vt-stat-sub">X25519MLKEM768 in TLS 1.3</div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Server key share</div>
                  <div className="vt-stat-num">{bytes(plan.serverBytes)}</div>
                  <div className="vt-stat-sub">Binary, regardless of application encoding</div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">All sample boxes</div>
                  <div className="vt-stat-num">{bytes(plan.boxBytes)}</div>
                  <div className="vt-stat-sub" data-type="reading">Each box contains 1,180 bytes before encoding.</div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Two signatures</div>
                  <div className="vt-stat-num">{bytes(plan.signatureBytes)}</div>
                  <div className="vt-stat-sub">{hasSignedUpdates ? `ML-DSA-65 adds ${bytes(plan.addedBytes)} to Ed25519.` : "Signing is off."}</div>
                </div>
              </div>

              <ul
                style={{
                  marginTop: 14,
                  paddingLeft: 18,
                  fontSize: 13,
                  lineHeight: 1.65,
                  color: "var(--ink-dark)",
                }}
              >
                {plan.actions.map((act) => (
                  <li key={act} style={{ marginBottom: 6 }}>
                    {act}
                  </li>
                ))}
              </ul>

              <p className="vt-stat-sub">
                Each application field is encoded separately. Count protocol headers and record metadata separately.
                A dash means the field is outside the selection.
              </p>
            </div>
          </div>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/docs/$slug"
              params={{ slug: "post-quantum-security" }}
            >What Vapor verifies</Link>
            <Link
              to="/blog/$slug"
              params={{ slug: "post-quantum-readiness" }}
            >Architecture essay</Link>
          </nav>
        </div>
      </section>

      <section className="panel t-paper" id="wire-matrix">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Reference</div>
          <div className="section-head">
            <h2 className="section-title">Binary field sizes before encoding</h2>
            <p className="section-lead">
              Compare the key shares in <a href="https://www.rfc-editor.org/rfc/rfc10024.html">RFC 10024</a>{" "}
              with the <a href="https://datatracker.ietf.org/doc/draft-connolly-cfrg-xwing-kem/">X-Wing draft</a>.
              See <a href="https://www.rfc-editor.org/rfc/rfc8032.html">RFC 8032</a> and{" "}
              <a href="https://www.rfc-editor.org/rfc/rfc9964.html">RFC 9964</a> for signature sizes.
            </p>
          </div>
          <div className="doc-table-wrap">
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Algorithm</th>
                  <th>Reference</th>
                  <th>First field</th>
                  <th>Second field</th>
                  <th>What the two numbers measure</th>
                </tr>
              </thead>
              <tbody>
                {PQC_ALGORITHM_SPECS.map((spec) => (
                  <tr key={spec.name}>
                    <td data-label="Algorithm">
                      <strong>{spec.name}</strong>
                    </td>
                    <td data-label="Reference">{spec.standard}</td>
                    <td data-label="First field">{bytes(spec.left)}</td>
                    <td data-label="Second field">{bytes(spec.right)}</td>
                    <td data-label="What the two numbers measure" className="is-prose">{spec.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ToolQuestions tool={tool} />
        </div>
      </section>
    </>
  );
}
