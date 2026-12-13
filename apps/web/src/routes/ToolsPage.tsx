// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { TRAIL_FEE_EXAMPLE } from "../data/product";
import { TRAIL_BENCHMARKS, rateTierLabel } from "../data/tools/rates";
import { Link } from "@tanstack/react-router";
import { CodeBlock } from "../components/CodeBlock";
import { NerdGlyph } from "../components/NerdGlyph";
import { ThemeContrastCheckerBody } from "../components/tools/ThemeContrastChecker";
import {
  AGENT_RATE_MODELS,
  AGENTS_MD_PRESETS,
  AI_CRAWLER_AGENTS,
  COMPACTION_STRATEGIES,
  COST_PRESETS,
  MCP_SERVER_PROFILES,
  PQC_ALGORITHM_SPECS,
  ROUTING_TASK_LANES,
  SANDBOX_CAPABILITIES,
  SUBSCRIPTION_POOL_PORTFOLIOS,
  THINKING_EFFORT_LEVELS,
  TOOL_PAGES,
  TRANSCRIPT_SAMPLE_JSONL,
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
  type HarnessId,
  type LaneAssignment,
  type PqcStackProfile,
  type ThinkingEffortId,
  type ToolPageSpec,
} from "../data/tools/catalog";
import "../styles/tools.css";

function formatUsd(value: number, decimals = 0): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function AgentCostCalculatorBody({ tool }: { readonly tool: ToolPageSpec }) {
  const defaultPreset = COST_PRESETS[1]!;
  const [presetId, setPresetId] = useState<string>(defaultPreset.id);
  const [modelId, setModelId] = useState<string>("claude-opus-5-5");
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

  function applyPreset(id: string) {
    const found = COST_PRESETS.find((p) => p.id === id);
    if (!found) return;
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
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/docs/$slug"
              params={{ slug: "coding-agent-pricing-and-quotas" }}
              className="btn"
            >
              <span>Pricing &amp; quota guide</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Workload &amp; model inputs
              </div>
              <div className="vt-preset-row" role="group" aria-label="Workload presets">
                {COST_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="vt-chip"
                    aria-pressed={presetId === preset.id}
                    onClick={() => applyPreset(preset.id)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="calc-model">
                  <span>Model &amp; harness</span>
                  <span className="vt-field-val">{estimate.model.vendor}</span>
                </label>
                <select
                  id="calc-model"
                  className="vt-select"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                >
                  {AGENT_RATE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} (${m.freshInputPerM}/${m.outputPerM} per M)
                    </option>
                  ))}
                </select>
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="calc-turns">
                  <span>Agent turns per active day</span>
                  <span className="vt-field-val">{turnsPerDay} turns/day</span>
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
                    setPresetId("custom");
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
                    setPresetId("custom");
                    setActiveDays(Number(e.target.value));
                  }}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="calc-ctx">
                  <span>Average context window per turn</span>
                  <span className="vt-field-val">
                    {Math.round(contextTokens / 1000)}K tokens
                    {estimate.isLongContext ? " (higher rate)" : ""}
                  </span>
                </label>
                <input
                  id="calc-ctx"
                  className="vt-range"
                  type="range"
                  min={20_000}
                  max={300_000}
                  step={5_000}
                  value={contextTokens}
                  onChange={(e) => {
                    setPresetId("custom");
                    setContextTokens(Number(e.target.value));
                  }}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="calc-out">
                  <span>Average output &amp; reasoning tokens per turn</span>
                  <span className="vt-field-val">
                    {outputTokens.toLocaleString("en-US")} tokens
                  </span>
                </label>
                <input
                  id="calc-out"
                  className="vt-range"
                  type="range"
                  min={500}
                  max={20_000}
                  step={500}
                  value={outputTokens}
                  onChange={(e) => {
                    setPresetId("custom");
                    setOutputTokens(Number(e.target.value));
                  }}
                />
              </div>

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
                    setPresetId("custom");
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
                    onChange={(e) => { setPresetId("custom"); setWritePct(Number(e.target.value)); }}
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

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Estimated API cost
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Monthly API estimate ({cacheHitPct}% cached)</div>
                  <div className="vt-stat-num">
                    {formatUsd(estimate.monthlyApiCachedUsd, 0)}/mo
                  </div>
                  <div className="vt-stat-sub">
                    {Math.round(estimate.monthlyFuel).toLocaleString("en-US")} Trail fuel ·{" "}
                    {estimate.totalMonthlyTurns.toLocaleString("en-US")} turns
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Uncached API equivalent</div>
                  <div className="vt-stat-num">
                    {formatUsd(estimate.monthlyApiUncachedUsd, 0)}/mo
                  </div>
                  <div className="vt-stat-sub">
                    {formatUsd(Math.abs(estimate.monthlyCacheSavingsUsd), 0)}/mo {estimate.monthlyCacheSavingsUsd < 0 ? "less" : "more"} without caching
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Per turn at this mix</div>
                  <div className="vt-stat-num">
                    {formatUsd(estimate.blendedTurnUsd, 3)}
                  </div>
                  <div className="vt-stat-sub">
                    {formatUsd(estimate.warmTurnUsd, 3)} all reads · {formatUsd(estimate.coldTurnUsd, 3)} all fresh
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
                The estimate counts {estimate.totalInputTokensM.toFixed(1)}M input and{" "}
                {estimate.totalOutputTokensM.toFixed(1)}M output tokens per month.
                {estimate.model.cacheWritePerM === null && " The reference lists no write price, so the estimate treats uncached input as fresh."}{" "}
                A plan can run out of quota before you finish this work.{" "}
                <a href="/blog/claude-code-pricing-and-real-session-costs">Check the calculation</a>.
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
                <CodeBlock
                  title="Paste into your GitHub profile README.md (or generate locally with trail badge --markdown)"
                  lang="markdown"
                  code={`[![Vapor Trail coding agent token scorecard](https://vapor.town/api/trail/badge.svg?spend=${Math.round(estimate.monthlyApiCachedUsd)}&fee=${fee}&cache=${cacheHitPct.toFixed(1)}&window=30d)](https://vapor.town/tools/agent-cost-calculator)`}
                />
              </div>
            </div>
          </div>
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
                    <td>{row.plan}</td>
                    <td data-label="Model">{row.model}</td>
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
          <div className="eyebrow-quiet">models.dev/2026-12-06/standard-text-v1</div>
          <div className="section-head">
            <h2 className="section-title">
              Text API rates per million tokens
            </h2>
            <p className="section-lead">
              These <a href="https://github.com/vaportown/vapor-trail/blob/v0.6.6/data/rates.json">Trail reference rates</a>{" "}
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
                    <td>
                      <code>{m.id}</code>
                    </td>
                    <td data-label="Harness">{m.harness}</td>
                    <td data-label="Fresh input">${m.freshInputPerM.toFixed(2)}</td>
                    <td data-label="Cache read">${m.cacheReadPerM.toFixed(2)}</td>
                    <td data-label="Cache write">{m.cacheWritePerM === null ? "Unlisted" : formatUsd(m.cacheWritePerM, 2)}</td>
                    <td data-label="Output">${m.outputPerM.toFixed(2)}</td>
                    <td data-label="Long-context rule">
                      {rateTierLabel(m)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="vt-faq-list" id="faq">
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>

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
              <span>Codex CLI vs. Claude Code</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function McpTokenEstimatorBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [enabledIds, setEnabledIds] = useState<readonly string[]>([
    "browser-mcp",
    "github-mcp",
    "database-mcp",
  ]);
  const [turnsPerDay, setTurnsPerDay] = useState<number>(120);
  const [activeDays, setActiveDays] = useState<number>(22);
  const [toolUsePct, setToolUsePct] = useState<number>(35);
  const [modelId, setModelId] = useState<string>("claude-opus-5-5");

  const result = computeMcpVsCliEstimate({
    enabledServerIds: enabledIds,
    turnsPerDay,
    activeDaysPerMonth: activeDays,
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
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/docs/$slug"
              params={{ slug: "cli-skills-and-mcp-setup" }}
              className="btn"
            >
              <span>CLI skills &amp; MCP setup guide</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Toggle active MCP servers in your session
              </div>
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
                        {server.mcpSchemaTokens.toLocaleString("en-US")} schema
                        tok/turn)
                        <br />
                        <span style={{ color: "var(--ink-dark-muted)" }}>
                          CLI alternative: <code>{server.cliAlternativeName}</code> (
                          {server.skillFrontmatterTokens} idle tok/turn)
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="vt-field" style={{ marginTop: 18 }}>
                <label className="vt-field-head" htmlFor="mcp-model">
                  <span>Pricing reference model (95% cached)</span>
                </label>
                <select
                  id="mcp-model"
                  className="vt-select"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                >
                  {AGENT_RATE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="mcp-turns">
                  <span>Agent turns per active day</span>
                  <span className="vt-field-val">{turnsPerDay} turns/day</span>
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
                  <span>Share of turns invoking external tools</span>
                  <span className="vt-field-val">{toolUsePct}% of turns</span>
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

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Context overhead &amp; monthly token savings
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">MCP preamble on every turn</div>
                  <div className="vt-stat-num">
                    {result.mcpFixedSchemaTokensPerTurn.toLocaleString("en-US")} tok
                  </div>
                  <div className="vt-stat-sub">
                    {result.totalMcpTools} tool schemas ·{" "}
                    {result.contextPctOf200kWindow.toFixed(1)}% of 200K window
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">SKILL.md idle preamble</div>
                  <div className="vt-stat-num">
                    {result.cliFixedFrontmatterTokensPerTurn.toLocaleString("en-US")} tok
                  </div>
                  <div className="vt-stat-sub">
                    Loads full instructions strictly on matching tasks
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Monthly tool token volume</div>
                  <div className="vt-stat-num">
                    {result.reductionMultiple.toFixed(1)}x lower
                  </div>
                  <div className="vt-stat-sub">
                    {result.mcpMonthlyTokensM.toFixed(1)}M (MCP) vs.{" "}
                    {result.cliMonthlyTokensM.toFixed(1)}M (CLI skills)
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Monthly tool-schema tax saved</div>
                  <div className="vt-stat-num">
                    {formatUsd(result.savedMonthlyUsd, 2)}/mo
                  </div>
                  <div className="vt-stat-sub">
                    {result.savedMonthlyTokensM.toFixed(1)}M fewer tokens counted
                    against 5h/weekly quotas
                  </div>
                </div>
              </div>

              <CodeBlock
                title="Sync CLI skills across Claude Code, Codex, and Antigravity"
                lang="bash"
                code={`# Prefer compact CLI + SKILL.md in terminal agents:
vapor-browser setup-agents
vapor-browser open https://staging.example.com --profile work
vapor-browser snapshot tab_1 --selector "main" --max-elements 120

# Or emit scoped MCP config only where an IDE client requires stdio MCP:
vapor-browser mcp-config --agent cursor`}
              />
            </div>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function SubscriptionPoolPlannerBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [portfolioId, setPortfolioId] = useState<string>("dual-200-cross-vendor");
  const [parallelPanes, setParallelPanes] = useState<number>(3);
  const [activeHours, setActiveHours] = useState<number>(8);
  const [turnsPerPaneHour, setTurnsPerPaneHour] = useState<number>(25);
  const [claimResets, setClaimResets] = useState<boolean>(false);

  const est = computeSubscriptionPoolEstimate({
    portfolioId,
    parallelPanes,
    activeHoursPerDay: activeHours,
    turnsPerPaneHour,
    claimBankedResets: claimResets,
  });

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/compare/$slug"
              params={{ slug: "claude-max-vs-chatgpt-pro-vs-google-ai-ultra" }}
              className="btn"
            >
              <span>Max vs. Pro vs. Ultra</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Select a subscription seat or Vapor pool
              </div>
              <div className="vt-preset-row" role="group" aria-label="Subscription portfolios">
                {SUBSCRIPTION_POOL_PORTFOLIOS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="vt-chip"
                    aria-pressed={portfolioId === p.id}
                    onClick={() => setPortfolioId(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="pool-panes">
                  <span>Concurrent active agent panes / worktrees</span>
                  <span className="vt-field-val">{parallelPanes} panes</span>
                </label>
                <input
                  id="pool-panes"
                  className="vt-range"
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={parallelPanes}
                  onChange={(e) => setParallelPanes(Number(e.target.value))}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="pool-hours">
                  <span>Active coding hours per workday (22 days/mo)</span>
                  <span className="vt-field-val">{activeHours} hr/day</span>
                </label>
                <input
                  id="pool-hours"
                  className="vt-range"
                  type="range"
                  min={2}
                  max={14}
                  step={1}
                  value={activeHours}
                  onChange={(e) => setActiveHours(Number(e.target.value))}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="pool-turns">
                  <span>Turns per pane per hour (including tool loops)</span>
                  <span className="vt-field-val">{turnsPerPaneHour} turns/hr</span>
                </label>
                <input
                  id="pool-turns"
                  className="vt-range"
                  type="range"
                  min={10}
                  max={50}
                  step={5}
                  value={turnsPerPaneHour}
                  onChange={(e) => setTurnsPerPaneHour(Number(e.target.value))}
                />
              </div>

              <label className="vt-check-row" style={{ marginTop: 12 }}>
                <input
                  type="checkbox"
                  checked={claimResets}
                  onChange={(e) => setClaimResets(e.target.checked)}
                />
                <span>
                  <strong>Model an extra allowance for eligible Claude plans</strong>
                  <br />
                  <span style={{ color: "var(--ink-dark-muted)" }}>
                    Assume 140 extra turns and $310 of API value per eligible subscription. This choice leaves your subscriptions unchanged.
                  </span>
                </span>
              </label>
            </div>

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Five-hour coverage and monthly cost
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">5-hour burst coverage</div>
                  <div className="vt-stat-num">{est.fiveHourCoveragePct}%</div>
                  <div className="vt-stat-sub">
                    {est.effectiveFiveHourCapacity.toLocaleString("en-US")} cap vs.{" "}
                    {est.peakFiveHourTurnDemand.toLocaleString("en-US")} peak turns
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Estimated API value divided by fee</div>
                  <div className="vt-stat-num">
                    {est.realizedSubsidyMultiple.toFixed(1)}x
                  </div>
                  <div className="vt-stat-sub">
                    {formatUsd(est.portfolio.monthlyFeeUsd)}/mo fee · up to{" "}
                    {formatUsd(est.effectiveMonthlyCeilingUsd)} assumed maximum
                  </div>
                </div>
              </div>

              <ul className="vt-diag-list" aria-label="Portfolio diagnostics">
                <li className="vt-diag-item">
                  <span className="vt-diag-badge">
                    {est.fitsFiveHourBurst ? "Pass" : "Action"}
                  </span>
                  <strong>
                    {est.fitsFiveHourBurst
                      ? "The example covers the busiest five hours"
                      : "The example runs out of turns"}
                  </strong>
                  <div style={{ marginTop: 4, color: "var(--ink-dark-muted)" }}>
                    {est.portfolio.summary}
                  </div>
                </li>
                <li className="vt-diag-item">
                  <span className="vt-diag-badge">
                    {est.portfolio.vendorCount >= 2 ? "Pass" : "Advisory"}
                  </span>
                  <strong>{est.resilienceLabel}</strong>
                  <div style={{ marginTop: 4, color: "var(--ink-dark-muted)" }}>
                    Harnesses: {est.portfolio.harnesses}. Monthly demand:{" "}
                    {est.monthlyTurnDemand.toLocaleString("en-US")} turns (~
                    {formatUsd(est.estimatedMonthlyApiDemandUsd)} estimated API cost).
                  </div>
                </li>
              </ul>

              <CodeBlock
                title="Pool logins in Vapor"
                lang="bash"
                code={`vapor harness import
vapor harness status
vapor claude`}
              />
            </div>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function SandboxPolicyBuilderBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [enabledIds, setEnabledIds] = useState<readonly string[]>([
    "run-tests",
    "git-local",
    "loopback-server",
    "vapor-browser",
  ]);
  const [useWorktree, setUseWorktree] = useState<boolean>(true);
  const [unattended, setUnattended] = useState<boolean>(false);

  const policy = buildAgentSandboxPolicy({
    enabledCapabilityIds: enabledIds,
    useGitWorktree: useWorktree,
    unattendedMission: unattended,
  });

  function toggleCap(id: string) {
    setEnabledIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/docs/$slug"
              params={{ slug: "coding-agent-sandboxing-and-permissions" }}
              className="btn"
            >
              <span>Sandboxing guide</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Select workspace capabilities &amp; isolation boundaries
              </div>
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
                      <span style={{ color: "var(--ink-dark-muted)" }}>
                        {cap.detail}
                      </span>
                    </span>
                  </label>
                ))}
              </div>

              <div className="vt-check-list" style={{ marginTop: 16 }}>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={useWorktree}
                    onChange={(e) => setUseWorktree(e.target.checked)}
                  />
                  <span>
                    <strong>Isolate inside a dedicated git worktree</strong>
                  </span>
                </label>
                <label className="vt-check-row">
                  <input
                    type="checkbox"
                    checked={unattended}
                    onChange={(e) => setUnattended(e.target.checked)}
                  />
                  <span>
                    <strong>Unattended background or overnight Mission</strong>
                  </span>
                </label>
              </div>
            </div>

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Generated .claude/settings.json &amp; Codex sandbox policy
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Exposure profile</div>
                  <div className="vt-stat-num">{policy.riskTier}</div>
                  <div className="vt-stat-sub">
                    {policy.allowRuleCount} allow rules · {policy.denyRuleCount} deny
                    rules
                  </div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Checkout boundary</div>
                  <div className="vt-stat-num">
                    {useWorktree ? "worktree" : "shared"}
                  </div>
                  <div className="vt-stat-sub">
                    {unattended ? "Unattended run" : "Interactive supervision"}
                  </div>
                </div>
              </div>

              <ul className="vt-diag-list" aria-label="Sandbox diagnostics">
                {policy.findings.map((f) => (
                  <li className="vt-diag-item" key={f.id}>
                    <span className="vt-diag-badge">
                      {f.severity === "ok"
                        ? "Pass"
                        : f.severity === "warn"
                          ? "Advisory"
                          : "Action"}
                    </span>
                    <strong>{f.title}</strong>
                    <div style={{ marginTop: 4, color: "var(--ink-dark-muted)" }}>
                      {f.detail}
                    </div>
                  </li>
                ))}
              </ul>

              <CodeBlock
                title=".claude/settings.json"
                lang="json"
                code={policy.claudeSettingsJson}
              />

              <div style={{ marginTop: 14 }}>
                <CodeBlock
                  title="Codex & worktree launch"
                  lang="bash"
                  code={`${policy.worktreeSnippet}\n${policy.codexCommand}`}
                />
              </div>
            </div>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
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
  const [assignments, setAssignments] = useState<
    Readonly<Record<string, LaneAssignment>>
  >(() =>
    Object.fromEntries(
      ROUTING_TASK_LANES.map((l) => [
        l.id,
        { primary: l.defaultPrimary, fallback: l.defaultFallback },
      ]),
    ),
  );
  const [rotatePct, setRotatePct] = useState<number>(88);
  const [crossReview, setCrossReview] = useState<boolean>(true);

  const sim = simulateRoutingConfig({
    assignments,
    rotateAtQuotaPct: rotatePct,
    enforceCrossVendorReview: crossReview,
  });

  function updateLane(laneId: string, field: "primary" | "fallback", value: HarnessId) {
    setAssignments((prev) => {
      const current = prev[laneId] ?? { primary: "claude", fallback: "codex" };
      return {
        ...prev,
        [laneId]: {
          ...current,
          [field]: value,
        },
      };
    });
  }

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/compare/$slug"
              params={{ slug: "local-subscription-routing-vs-api-gateways" }}
              className="btn"
            >
              <span>Local routing vs. API gateways</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Assign primary &amp; fallback harnesses per task lane
              </div>
              {ROUTING_TASK_LANES.map((lane) => {
                const picked = assignments[lane.id] ?? {
                  primary: lane.defaultPrimary,
                  fallback: lane.defaultFallback,
                };
                return (
                  <div className="vt-field" key={lane.id}>
                    <div className="vt-field-head">
                      <span>
                        <strong>{lane.label}</strong>
                      </span>
                      <span className="vt-field-val">{lane.taskSharePct}% share</span>
                    </div>
                    <div className="vt-stat-grid">
                      <div>
                        <label
                          className="vt-stat-label"
                          htmlFor={`route-${lane.id}-primary`}
                        >
                          Primary
                        </label>
                        <select
                          id={`route-${lane.id}-primary`}
                          className="vt-select"
                          value={picked.primary}
                          onChange={(e) =>
                            updateLane(
                              lane.id,
                              "primary",
                              e.target.value as HarnessId,
                            )
                          }
                        >
                          {HARNESS_OPTIONS.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          className="vt-stat-label"
                          htmlFor={`route-${lane.id}-fallback`}
                        >
                          Quota fallback
                        </label>
                        <select
                          id={`route-${lane.id}-fallback`}
                          className="vt-select"
                          value={picked.fallback}
                          onChange={(e) =>
                            updateLane(
                              lane.id,
                              "fallback",
                              e.target.value as HarnessId,
                            )
                          }
                        >
                          {HARNESS_OPTIONS.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="vt-field" style={{ marginTop: 14 }}>
                <label className="vt-field-head" htmlFor="route-rotate-pct">
                  <span>Pre-limit 5-hour quota rotation threshold</span>
                  <span className="vt-field-val">{rotatePct}%</span>
                </label>
                <input
                  id="route-rotate-pct"
                  className="vt-range"
                  type="range"
                  min={65}
                  max={98}
                  step={1}
                  value={rotatePct}
                  onChange={(e) => setRotatePct(Number(e.target.value))}
                />
              </div>

              <label className="vt-check-row" style={{ marginTop: 10 }}>
                <input
                  type="checkbox"
                  checked={crossReview}
                  onChange={(e) => setCrossReview(e.target.checked)}
                />
                <span>
                  <strong>Require distinct vendor for PR review</strong>
                </span>
              </label>
            </div>

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Primary workload split &amp; generated routing.toml
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Primary lane split</div>
                  <div className="vt-stat-num">
                    {sim.shareByHarness.claude}/{sim.shareByHarness.codex}/
                    {sim.shareByHarness.agy}%
                  </div>
                  <div className="vt-stat-sub">Claude / Codex / Antigravity</div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Vendor diversity</div>
                  <div className="vt-stat-num">
                    {sim.activeVendorCount} vendors
                  </div>
                  <div className="vt-stat-sub">
                    {sim.crossVendorReviewActive
                      ? "Cross-model review active"
                      : "Same-vendor review warning"}
                  </div>
                </div>
              </div>

              <CodeBlock
                title="~/.config/vapor/routing.toml"
                lang="toml"
                code={sim.routingToml}
              />
            </div>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function ToolsIndexPage() {
  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Interactive tools · Vapor</div>
          <div className="section-head">
            <h1 className="section-title">
              Calculators for coding agent token costs, quotas, and context
            </h1>
            <p className="section-lead">
              Model real four-bucket cache pricing across Claude Code, Codex CLI,
              and Antigravity, compare sample subscription costs, and
              quantify MCP tool-schema overhead before it burns your 5-hour bar.
            </p>
          </div>
          <div className="cta-row">
            <a href="/tools.md" className="btn">
              <span>Raw .md</span>
            </a>
            <Link to="/compare" className="btn">
              <span>Stack comparisons</span>
            </Link>
            <Link to="/buildlog" className="btn">
              <span>32-hour Buildlog receipts</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Select a calculator</div>
          <div className="vt-hub-grid">
            {TOOL_PAGES.map((tool) => (
              <article className="vt-card" key={tool.slug}>
                <div className="eyebrow-quiet">{tool.category}</div>
                <h2 style={{ fontSize: 22, margin: "10px 0" }}>{tool.title}</h2>
                <p
                  style={{
                    fontSize: 14,
                    lineHeight: 1.65,
                    color: "var(--ink-dark-muted)",
                    marginBottom: 18,
                  }}
                >
                  {tool.description}
                </p>
                <div className="cta-row">
                  <Link
                    to="/tools/$slug"
                    params={{ slug: tool.slug }}
                    className="btn btn-primary"
                  >
                    <span>Open calculator</span>
                    <NerdGlyph name="arrowRight" size="sm" />
                  </Link>
                  <a href={tool.mdPath} className="btn">
                    <span>Raw .md</span>
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function ToolDetailPage({ slug }: { readonly slug: string }) {
  const tool = getToolBySlug(slug);
  if (!tool) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">Tool not found.</h1>
          <p className="docs-desc">
            Choose an interactive engineering calculator from the tools index.
          </p>
          <Link to="/tools" className="btn btn-primary">
            Browse all tools
          </Link>
        </div>
      </section>
    );
  }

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
    setPresetId(found.id);
    setContent(found.content);
  }

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/docs/$slug"
              params={{ slug: "portable-agents-md-and-claude-md" }}
              className="btn"
            >
              <span>AGENTS.md &amp; CLAUDE.md guide</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Paste or select an instruction file (local browser-only)
              </div>
              <div className="vt-preset-row" role="group" aria-label="Sample instruction files">
                {AGENTS_MD_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="vt-chip"
                    aria-pressed={presetId === p.id}
                    onClick={() => selectPreset(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="agents-md-input">
                  <span>Markdown source (CLAUDE.md or AGENTS.md)</span>
                  <span className="vt-field-val">
                    {audit.lineCount} lines · {audit.wordCount} words
                  </span>
                </label>
                <textarea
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
                <select
                  id="auditor-model"
                  className="vt-select"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                >
                  {AGENT_RATE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="auditor-turns">
                  <span>Agent turns per active day (including subagents)</span>
                  <span className="vt-field-val">{turnsPerDay} turns/day</span>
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

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Token footprint &amp; cross-harness diagnostics
              </div>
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
                    <span className="vt-diag-badge">
                      {f.severity === "ok"
                        ? "Pass"
                        : f.severity === "warn"
                          ? "Advisory"
                          : "Action"}
                    </span>
                    <strong>{f.title}</strong>
                    <div style={{ marginTop: 4, color: "var(--ink-dark-muted)" }}>
                      {f.detail}
                    </div>
                  </li>
                ))}
              </ul>

              <CodeBlock
                title="Bridge CLAUDE.md to AGENTS.md"
                lang="bash"
                code={`# 1. Keep canonical rules in AGENTS.md (<= 800 tok)
# 2. Point CLAUDE.md at AGENTS.md:
printf '@AGENTS.md\\n' > CLAUDE.md

# 3. Extract domain playbooks into SKILL.md files:
mkdir -p .agents/skills/db-migrations \\
  .claude/skills/db-migrations`}
              />
            </div>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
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
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/docs/$slug"
              params={{
                slug: "install-and-update-claude-code-codex-and-antigravity",
              }}
              className="btn"
            >
              <span>Install &amp; update guide</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Choose a platform and clients
              </div>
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
                    {p.label}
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
                      <strong>{h.label}</strong>
                    </span>
                  </label>
                ))}
              </div>

              {harnesses.some((id) => id !== "agy") && (
                <div className="vt-field" style={{ marginTop: 16 }}>
                  <label className="vt-field-head" htmlFor="boot-seats">
                    <span>Sign-ins per selected Claude or Codex client</span>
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
                <p className="ps-note">Antigravity keeps one login per host. Signing in again replaces it.</p>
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

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Non-root bootstrap &amp; update commands
              </div>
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
                  <div className="vt-stat-label">CLI install prefix</div>
                  <div className="vt-stat-num">~/.local</div>
                  <div className="vt-stat-sub">
                    User directory
                  </div>
                </div>
              </div>

              <CodeBlock
                title="Workstation setup script"
                lang="bash"
                code={boot.installScript}
              />

              <div style={{ marginTop: 14 }}>
                <CodeBlock
                  title="Update Vapor and selected managed clients"
                  lang="bash"
                  code={boot.updateScript}
                />
              </div>
            </div>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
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

  const sim = simulateContextCompaction({
    modelId,
    rootAgentsMdTokens: agentsMdTokens,
    mcpSchemaTokens: mcpTokens,
    turnGrowthTokens: turnGrowth,
    baseOutputTokens: 2_200,
    thinkingEffort: thinking,
    strategy,
    sessionTurns,
  });

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/docs/$slug"
              params={{ slug: "context-engineering-compaction-and-subagents" }}
              className="btn"
            >
              <span>Context &amp; compaction guide</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Configure context growth, thinking effort, &amp; compaction
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ctx-model">
                  <span>Model and context pricing</span>
                </label>
                <select
                  id="ctx-model"
                  className="vt-select"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                >
                  {AGENT_RATE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} · {m.tier ? "tiered" : "one rate"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ctx-thinking">
                  <span>Extended thinking / reasoning effort</span>
                </label>
                <select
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
                </select>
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

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Context size and estimated session cost
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Session API cost</div>
                  <div className="vt-stat-num">
                    {formatUsd(sim.sessionUsd, 2)}
                  </div>
                  <div className="vt-stat-sub">
                    vs. {formatUsd(sim.unboundedSessionUsd, 2)} unbounded (
                    {sim.savingsPct}% saved)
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

              <ul className="vt-diag-list" aria-label="Compaction diagnostics">
                <li className="vt-diag-item">
                  <span className="vt-diag-badge">
                    {sim.cliffTurnUnbounded === null ? "Pass" : "Advisory"}
                  </span>
                  <strong>
                    {sim.cliffTurnUnbounded === null
                      ? "The simulation uses the same rates throughout."
                      : `Without compaction, prices change on turn ${sim.cliffTurnUnbounded}.`}
                  </strong>
                </li>
              </ul>

              <CodeBlock
                title="Save decisions before compacting"
                lang="bash"
                code={`# Inside Claude Code or Antigravity (~150K tok):
/compact Keep branch plan and failing tests.

# Measure long-context turns with Trail:
vapor trail sync && vapor trail status`}
              />
            </div>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function TranscriptScrubberBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [rawInput, setRawInput] = useState<string>(TRANSCRIPT_SAMPLE_JSONL);
  const scrubbed = scrubTranscriptToMarkdown(rawInput);

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/blog/$slug"
              params={{ slug: "measuring-ai-subscription-subsidies" }}
              className="btn"
            >
              <span>Transcript market map</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Paste JSONL lines (runs 100% in your browser)
              </div>
              <div className="vt-preset-row">
                <button
                  type="button"
                  className="vt-chip"
                  onClick={() => setRawInput(TRANSCRIPT_SAMPLE_JSONL)}
                >
                  Load sample JSONL with token &amp; home path
                </button>
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="jsonl-input">
                  <span>Raw JSONL or transcript excerpt</span>
                  <span className="vt-field-val">
                    {scrubbed.turnCount} turn(s)
                  </span>
                </label>
                <textarea
                  id="jsonl-input"
                  className="vt-textarea"
                  value={rawInput}
                  spellCheck={false}
                  onChange={(e) => setRawInput(e.target.value)}
                />
              </div>
            </div>

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Redaction summary &amp; clean Markdown export
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Redacted items</div>
                  <div className="vt-stat-num">
                    {scrubbed.redactedCredentials + scrubbed.redactedPaths}
                  </div>
                  <div className="vt-stat-sub">
                    {scrubbed.redactedCredentials} credential(s) ·{" "}
                    {scrubbed.redactedPaths} home path(s)
                  </div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Cache read / output</div>
                  <div className="vt-stat-num">
                    {scrubbed.cacheReadTokens.toLocaleString("en-US")} /{" "}
                    {scrubbed.outputTokens.toLocaleString("en-US")}
                  </div>
                  <div className="vt-stat-sub">
                    Fresh input:{" "}
                    {scrubbed.freshInputTokens.toLocaleString("en-US")} tok
                  </div>
                </div>
              </div>

              <CodeBlock
                title="Scrubbed PR Markdown"
                lang="markdown"
                code={scrubbed.markdown}
              />
            </div>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function AiCrawlerValidatorBody({ tool }: { readonly tool: ToolPageSpec }) {
  const [siteOrigin, setSiteOrigin] = useState<string>("https://vapor.town");
  const [siteName, setSiteName] = useState<string>("VAPOR.TOWN");
  const [siteSummary, setSiteSummary] = useState<string>(
    "Developer documentation, interactive calculators, and Markdown twins for coding agents.",
  );
  const [allowSearchBots, setAllowSearchBots] = useState<boolean>(true);
  const [allowUserFetchBots, setAllowUserFetchBots] = useState<boolean>(true);
  const [allowTrainingBots, setAllowTrainingBots] = useState<boolean>(false);
  const [pastedRobots, setPastedRobots] = useState<string>(
    "User-agent: *\nDisallow: /api/\n\nUser-agent: ClaudeBot\nDisallow: /\n\nSitemap: https://vapor.town/sitemap.xml",
  );

  const policy = buildAiCrawlerPolicy({
    siteOrigin,
    siteName,
    siteSummary,
    allowTrainingBots,
    allowSearchBots,
    allowUserFetchBots,
    privateDisallowPaths: ["/api/", "/auth/"],
    docsPaths: ["/docs/getting-started.md", "/models.md", "/templates.md"],
  });

  const audit = auditRobotsTxtForAiSearch(pastedRobots);

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <a href="/llms.txt" className="btn">
              <span>Inspect live /llms.txt</span>
            </a>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Configure AI crawler permissions &amp; audit robots.txt
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="ai-origin">
                  <span>Canonical site origin</span>
                </label>
                <input
                  id="ai-origin"
                  type="text"
                  className="vt-select"
                  value={siteOrigin}
                  onChange={(e) => setSiteOrigin(e.target.value)}
                />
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
                  <strong>Allow AI search citation bots</strong> (Claude-SearchBot,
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
                  <strong>Allow live user-triggered link fetchers</strong>{" "}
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
                  <strong>Allow background model training crawlers</strong>{" "}
                  (ClaudeBot, GPTBot, Google-Extended)
                </span>
              </label>

              <div className="vt-field" style={{ marginTop: 14 }}>
                <label className="vt-field-head" htmlFor="robots-audit-input">
                  <span>Optional: paste existing robots.txt to audit</span>
                  <span className="vt-field-val">
                    {audit.blockedSearchBots.length === 0
                      ? "Search ready"
                      : `${audit.blockedSearchBots.length} search bot(s) blocked`}
                  </span>
                </label>
                <textarea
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

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Generated robots.txt, Content-Signal &amp; llms.txt
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">AI crawler rules</div>
                  <div className="vt-stat-num">
                    {policy.allowedBotCount} allowed / {policy.blockedBotCount}{" "}
                    blocked
                  </div>
                  <div className="vt-stat-sub">
                    Across {AI_CRAWLER_AGENTS.length} Anthropic, OpenAI, Google &amp;
                    Perplexity bots
                  </div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">HTTP header</div>
                  <div className="vt-stat-num" style={{ fontSize: 14 }}>
                    {policy.contentSignalHeader.replace("Content-Signal: ", "")}
                  </div>
                  <div className="vt-stat-sub">Content-Signal directive</div>
                </div>
              </div>

              <CodeBlock
                title="robots.txt"
                lang="text"
                code={`# Response header: ${policy.contentSignalHeader}\n${policy.robotsTxt}`}
              />
              <div style={{ marginTop: 14 }}>
                <CodeBlock title="llms.txt" lang="markdown" code={policy.llmsTxt} />
              </div>
            </div>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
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

  const plan = buildPqcReadinessPlan({
    stack,
    horizon,
    hasRemoteTls,
    hasE2eeBoxes,
    hasSignedUpdates,
    hasPasskeys,
  });

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/docs/$slug"
              params={{ slug: "post-quantum-security" }}
              className="btn"
            >
              <span>Vapor PQC CBOM</span>
            </Link>
            <Link
              to="/blog/$slug"
              params={{ slug: "post-quantum-readiness" }}
              className="btn"
            >
              <span>Architecture essay</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · Describe your stack &amp; cryptographic surfaces
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="pqc-stack">
                  <span>Primary runtime stack</span>
                </label>
                <select
                  id="pqc-stack"
                  className="vt-select"
                  value={stack}
                  onChange={(e) => setStack(e.target.value as PqcStackProfile)}
                >
                  <option value="multi-surface">Multi-surface (Rust + Apple + Cloudflare)</option>
                  <option value="rust-rustls">Rust CLI / daemon (rustls)</option>
                  <option value="apple-swift">macOS / iOS native (Swift + CryptoKit)</option>
                  <option value="cloudflare-web">Cloudflare Workers / Web API</option>
                </select>
              </div>
              <div className="vt-field">
                <label className="vt-field-head" htmlFor="pqc-horizon">
                  <span>Confidentiality shelf life</span>
                </label>
                <select
                  id="pqc-horizon"
                  className="vt-select"
                  value={horizon}
                  onChange={(e) => setHorizon(e.target.value as DataHorizon)}
                >
                  <option value="long-lived">Long-lived (&gt;10 years, high HNDL risk)</option>
                  <option value="multi-year">Multi-year (3–10 years, active HNDL risk)</option>
                  <option value="ephemeral">Ephemeral (&lt;1 year, agility focus)</option>
                </select>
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
                    <strong>Application E2EE key wrapping</strong> (sealed boxes &amp; device keys)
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
                    <strong>WebAuthn / FIDO2 passkeys</strong> (COSE algorithm agility)
                  </span>
                </label>
              </div>
            </div>

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Wire-size budget &amp; prioritized actions
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Top priority</div>
                  <div className="vt-stat-num" style={{ fontSize: 15 }}>
                    {plan.urgencyLabel}
                  </div>
                  <div className="vt-stat-sub">Threat-model triage</div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">TLS 1.3 ClientHello</div>
                  <div className="vt-stat-num">
                    {plan.clientHelloBytes > 0 ? `~${plan.clientHelloBytes} B` : "N/A"}
                  </div>
                  <div className="vt-stat-sub">
                    {plan.tcpPacketsEstimate > 0
                      ? `~${plan.tcpPacketsEstimate} Ethernet frames (X25519MLKEM768)`
                      : "No remote TLS selected"}
                  </div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">E2EE box ceiling</div>
                  <div className="vt-stat-num">
                    {plan.recommendedBoxCapBytes > 0 ? `${plan.recommendedBoxCapBytes} B` : "N/A"}
                  </div>
                  <div className="vt-stat-sub">Fits 1,120 B X-Wing CT + AEAD wrap</div>
                </div>
                <div className="vt-stat-box">
                  <div className="vt-stat-label">ML-DSA-65 sig delta</div>
                  <div className="vt-stat-num">
                    {plan.signatureOverheadBytes > 0 ? `+${plan.signatureOverheadBytes} B` : "N/A"}
                  </div>
                  <div className="vt-stat-sub">Added alongside 64 B Ed25519</div>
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

              <div style={{ marginTop: 14 }}>
                <CodeBlock
                  title="Verify live post-quantum TLS & HSTS"
                  lang="bash"
                  code={plan.verifySnippet}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="wire-matrix">
        <div className="panel-inner">
          <div className="eyebrow-quiet">NIST FIPS 203 &amp; FIPS 204 REFERENCE</div>
          <div className="section-head">
            <h2 className="section-title">
              Classical vs. post-quantum wire-size matrix
            </h2>
            <p className="section-lead">
              Exact byte lengths for public keys, ciphertexts, and signatures across
              TLS 1.3 key exchange, X-Wing E2EE key wrapping, and hybrid Ed25519 +
              ML-DSA-65 release signing.
            </p>
          </div>
          <div className="doc-table-wrap">
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Algorithm</th>
                  <th>Standard</th>
                  <th>Public Key</th>
                  <th>CT / Signature</th>
                  <th>Priority</th>
                </tr>
              </thead>
              <tbody>
                {PQC_ALGORITHM_SPECS.map((spec) => (
                  <tr key={spec.id}>
                    <td>
                      <strong>{spec.name}</strong>
                    </td>
                    <td data-label="Standard">{spec.standard}</td>
                    <td data-label="Public Key">{spec.publicKeyBytes.toLocaleString("en-US")} B</td>
                    <td data-label="CT / Signature">
                      {spec.ciphertextOrSigBytes.toLocaleString("en-US")} B
                    </td>
                    <td data-label="Priority">{spec.hndlPriority}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="vt-faq-list" id="faq" style={{ marginTop: 28 }}>
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
