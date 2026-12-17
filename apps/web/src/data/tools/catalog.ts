// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { INSTALL, TRAIL_CHECK, TRAIL_FEE_EXAMPLE, TRAIL_PAYER_LOOKUP, TRAIL_PAYER_STEP } from "../product";
import { TOOL_NAV_ITEMS, type ToolNavItem } from "../tool-nav";
import {
  COLOR_PAIR_PRESETS,
  THEME_CONTRAST_PRESETS,
  apcaContrastLc,
  formatLc,
  parseSwatch,
  wcagContrastRatio,
  evaluateThemeContrast,
  formatWcagRatio,
  generateContrastNodeTest,
} from "../../lib/theme-contrast";

import { AGENT_RATE_MODELS, TRAIL_BENCHMARKS, rateTierLabel, ratesFor, type AgentRateModel } from "./rates";
export { AGENT_RATE_MODELS, type AgentRateModel } from "./rates";

export interface CostPreset {
  readonly id: string;
  readonly outputTokensPerTurn: number;
  readonly cacheHitPct: number;
  readonly turnsPerDay: number;
  readonly activeDaysPerMonth: number;
  readonly contextTokensPerTurn: number;
  readonly label: string;
  readonly summary: string;
  readonly cacheSeedSharePct: number;
}

export const COST_PRESETS: readonly CostPreset[] = [
  {
    id: "light-daily",
    label: "Solo feature dev (60 turns/day)",
    summary: "One primary terminal session across 20 workdays with warm prompt caches.",
    activeDaysPerMonth: 20,
    turnsPerDay: 60,
    contextTokensPerTurn: 95_000,
    outputTokensPerTurn: 3_500,
    cacheHitPct: 95,
    cacheSeedSharePct: 3,
  },
  {
    id: "full-time-agentic",
    label: "Heavy single-agent (180 turns/day)",
    summary: "Continuous iterative refactoring and test loops across 22 workdays (96% cached).",
    activeDaysPerMonth: 22,
    turnsPerDay: 180,
    contextTokensPerTurn: 110_000,
    outputTokensPerTurn: 4_500,
    cacheHitPct: 96,
    cacheSeedSharePct: 2,
  },
  {
    id: "parallel-worktrees",
    label: "Parallel 4-pane worktrees (420 turns/day)",
    summary: "Four concurrent worktree panes in Rex or Ghostty across 24 active days (97% cached).",
    activeDaysPerMonth: 24,
    turnsPerDay: 420,
    contextTokensPerTurn: 135_000,
    outputTokensPerTurn: 5_000,
    cacheHitPct: 97,
    cacheSeedSharePct: 2,
  },
];

export interface AgentCostInput {
  readonly turnsPerDay: number;
  readonly modelId: string;
  readonly activeDaysPerMonth: number;
  readonly cacheHitPct: number;
  readonly outputTokensPerTurn: number;
  readonly cacheSeedSharePct: number;
  readonly contextTokensPerTurn: number;
}

export interface AgentCostEstimate {
  readonly cacheWriteShare: number;
  readonly blendedTurnFuel: number;
  readonly blendedTurnUsd: number;
  readonly monthlyApiUncachedUsd: number;
  readonly totalMonthlyTurns: number;
  readonly seedTurnUsd: number;
  readonly isLongContext: boolean;
  readonly model: AgentRateModel;
  readonly monthlyCacheSavingsUsd: number;
  readonly coldTurnUsd: number;
  readonly monthlyFuel: number;
  readonly warmTurnUsd: number;
  readonly monthlyApiCachedUsd: number;
  readonly totalOutputTokensM: number;
  readonly totalInputTokensM: number;
}

export function computeAgentCostEstimate(input: AgentCostInput): AgentCostEstimate {
  const model =
    AGENT_RATE_MODELS.find((m) => m.id === input.modelId) ?? AGENT_RATE_MODELS[0]!;
  const days = Math.max(1, Math.min(31, Math.round(input.activeDaysPerMonth)));
  const turnsPerDay = Math.max(1, Math.min(2000, Math.round(input.turnsPerDay)));
  const ctxTokens = Math.max(1_000, Math.min(1_000_000, Math.round(input.contextTokensPerTurn)));
  const outTokens = Math.max(100, Math.min(128_000, Math.round(input.outputTokensPerTurn)));
  const hitShare = Math.max(0, Math.min(0.995, input.cacheHitPct / 100));
  const rates = ratesFor(model, ctxTokens);
  const maxSeed = rates.cacheWritePerM === null ? 0 : Math.max(0, 1 - hitShare);
  const seedShare =
    Math.max(0, Math.min(maxSeed, input.cacheSeedSharePct / 100));
  const freshShare = Math.max(0, 1 - hitShare - seedShare);

  const isLongContext = rates !== model;
  const freshRate = rates.freshInputPerM;
  const readRate = rates.cacheReadPerM;
  const writeRate = rates.cacheWritePerM ?? freshRate;
  const outRate = rates.outputPerM;

  const ctxM = ctxTokens / 1_000_000;
  const outM = outTokens / 1_000_000;

  const warmTurnUsd = ctxM * readRate + outM * outRate;
  const coldTurnUsd = ctxM * freshRate + outM * outRate;
  const seedTurnUsd = ctxM * writeRate + outM * outRate;

  const blendedInputPerM =
    hitShare * readRate + seedShare * writeRate + freshShare * freshRate;
  const blendedTurnUsd = ctxM * blendedInputPerM + outM * outRate;
  const blendedTurnFuel = blendedTurnUsd * 100;

  const totalMonthlyTurns = days * turnsPerDay;
  const totalInputTokensM = totalMonthlyTurns * ctxM;
  const totalOutputTokensM = totalMonthlyTurns * outM;

  const monthlyApiCachedUsd = totalMonthlyTurns * blendedTurnUsd;
  const monthlyApiUncachedUsd = totalMonthlyTurns * coldTurnUsd;
  const monthlyCacheSavingsUsd = monthlyApiUncachedUsd - monthlyApiCachedUsd;
  const monthlyFuel = monthlyApiCachedUsd * 100;

  return {
    model,
    isLongContext,
    cacheWriteShare: seedShare,
    totalMonthlyTurns,
    totalInputTokensM,
    totalOutputTokensM,
    warmTurnUsd,
    coldTurnUsd,
    seedTurnUsd,
    blendedTurnUsd,
    blendedTurnFuel,
    monthlyApiCachedUsd,
    monthlyApiUncachedUsd,
    monthlyCacheSavingsUsd,
    monthlyFuel,
  };
}

export interface McpServerProfile {
  readonly id: string;
  readonly name: string;
  readonly toolCount: number;
  /** Tokens for the full set of definitions before the schema percentage applies. */
  readonly mcpSchemaTokens: number;
  /** Average verbose JSON response payload overhead per active tool call */
  readonly avgMcpResultTokensPerTurn: number;
  readonly cliAlternativeName: string;
  /** Frontmatter tokens in SKILL.md discovery list on idle turns */
  readonly skillFrontmatterTokens: number;
  /** Average compact CLI stdout tokens per turn */
  readonly avgCliOutputTokensPerTurn: number;
}

export const MCP_SERVER_PROFILES: readonly McpServerProfile[] = [
  {
    id: "browser-mcp",
    name: "Browser controls",
    toolCount: 24,
    mcpSchemaTokens: 5_200,
    avgMcpResultTokensPerTurn: 3_400,
    cliAlternativeName: "vapor-browser CLI + SKILL.md",
    skillFrontmatterTokens: 65,
    avgCliOutputTokensPerTurn: 620,
  },
  {
    id: "github-mcp",
    name: "Source control and reviews",
    toolCount: 36,
    mcpSchemaTokens: 8_900,
    avgMcpResultTokensPerTurn: 1_800,
    cliAlternativeName: "gh CLI + git + SKILL.md",
    skillFrontmatterTokens: 55,
    avgCliOutputTokensPerTurn: 410,
  },
  {
    id: "database-mcp",
    name: "Database queries",
    toolCount: 18,
    mcpSchemaTokens: 4_100,
    avgMcpResultTokensPerTurn: 1_500,
    cliAlternativeName: "psql / wrangler d1 / sqlite3 CLI skill",
    skillFrontmatterTokens: 58,
    avgCliOutputTokensPerTurn: 380,
  },
  {
    id: "observability-mcp",
    name: "Error reports",
    toolCount: 22,
    mcpSchemaTokens: 5_400,
    avgMcpResultTokensPerTurn: 2_100,
    cliAlternativeName: "Scoped log query CLI skill",
    skillFrontmatterTokens: 60,
    avgCliOutputTokensPerTurn: 450,
  },
  {
    id: "issue-tracker-mcp",
    name: "Issue tracking",
    toolCount: 28,
    mcpSchemaTokens: 6_600,
    avgMcpResultTokensPerTurn: 1_600,
    cliAlternativeName: "linear / curl REST CLI skill",
    skillFrontmatterTokens: 62,
    avgCliOutputTokensPerTurn: 360,
  },
];

export interface McpEstimatorInput {
  readonly schemaPct?: number;
  readonly modelId: string;
  readonly toolUseTurnRatioPct: number;
  readonly turnsPerDay: number;
  readonly activeDaysPerMonth: number;
  readonly enabledServerIds: readonly string[];
  readonly cacheHitPct: number;
}

export interface McpEstimatorResult {
  readonly mcpMonthlyUsd: number;
  readonly totalMcpTools: number;
  readonly enabledServers: readonly McpServerProfile[];
  readonly cliMonthlyTokensM: number;
  readonly mcpFixedSchemaTokensPerTurn: number;
  readonly contextPctOf200kWindow: number;
  readonly cliFixedFrontmatterTokensPerTurn: number;
  readonly cliMonthlyUsd: number;
  readonly differenceUsd: number;
  readonly mcpMonthlyTokensM: number;
}

export function computeMcpVsCliEstimate(input: McpEstimatorInput): McpEstimatorResult {
  const model =
    AGENT_RATE_MODELS.find((m) => m.id === input.modelId) ?? AGENT_RATE_MODELS[0]!;
  const enabledSet = new Set(input.enabledServerIds);
  const enabledServers = MCP_SERVER_PROFILES.filter((s) => enabledSet.has(s.id));
  const turns =
    Math.max(1, Math.round(input.turnsPerDay)) *
    Math.max(1, Math.round(input.activeDaysPerMonth));
  const activeRatio = Math.max(0, Math.min(1, input.toolUseTurnRatioPct / 100));
  const hitShare = Math.max(0, Math.min(0.995, input.cacheHitPct / 100));
  const blendedInputPerM =
    hitShare * model.cacheReadPerM + (1 - hitShare) * model.freshInputPerM;

  const totalMcpTools = enabledServers.reduce((acc, s) => acc + s.toolCount, 0);
  const schemaFraction = Math.max(0, Math.min(100, input.schemaPct ?? 100)) / 100;
  const mcpFixedSchemaTokensPerTurn = Math.round(schemaFraction * enabledServers.reduce(
    (acc, s) => acc + s.mcpSchemaTokens,
    0,
  ));
  const cliFixedFrontmatterTokensPerTurn = enabledServers.reduce(
    (acc, s) => acc + s.skillFrontmatterTokens,
    0,
  );

  // One tool per active turn, with a uniform mix across selected categories.
  const count = enabledServers.length;
  const mcpDynamicPerTurn = count === 0 ? 0 : activeRatio *
    enabledServers.reduce((acc, s) => acc + s.avgMcpResultTokensPerTurn, 0) / count;
  const cliDynamicPerTurn = count === 0 ? 0 : activeRatio *
    (850 + enabledServers.reduce((acc, s) => acc + s.avgCliOutputTokensPerTurn, 0) / count);

  const mcpTokensPerTurn = mcpFixedSchemaTokensPerTurn + mcpDynamicPerTurn;
  const cliTokensPerTurn = cliFixedFrontmatterTokensPerTurn + cliDynamicPerTurn;

  const mcpMonthlyTokensM = (turns * mcpTokensPerTurn) / 1_000_000;
  const cliMonthlyTokensM = (turns * cliTokensPerTurn) / 1_000_000;
  const mcpMonthlyUsd = mcpMonthlyTokensM * blendedInputPerM;
  const cliMonthlyUsd = cliMonthlyTokensM * blendedInputPerM;
  const differenceUsd = mcpMonthlyUsd - cliMonthlyUsd;
  const contextPctOf200kWindow = (mcpFixedSchemaTokensPerTurn / 200_000) * 100;

  return {
    enabledServers,
    totalMcpTools,
    mcpFixedSchemaTokensPerTurn,
    cliFixedFrontmatterTokensPerTurn,
    contextPctOf200kWindow,
    mcpMonthlyTokensM,
    cliMonthlyTokensM,
    mcpMonthlyUsd,
    cliMonthlyUsd,
    differenceUsd,
  };
}

export interface AgentsMdPreset {
  readonly id: string;
  readonly label: string;
  readonly content: string;
}

export const AGENTS_MD_PRESETS: readonly AgentsMdPreset[] = [
  {
    id: "lean-portable",
    label: "Short AGENTS.md",
    content: `# AGENTS.md

## Architecture boundaries
- \`packages/domain/\`: Pure deterministic TypeScript. No I/O or global clocks.
- \`packages/adapters/\`: Runtime D1, R2, and HTTP bindings.
- \`apps/web/\`: React 19 + Vite single-Worker frontend.

## Verification commands
- \`npm run typecheck\`: Strict TypeScript project references
- \`npm run test:unit\`: Domain and adapter unit tests
- \`npm run test:pbt\`: fast-check property-based invariants

## Delivery rules
- Open a focused pull request from an isolated \`git worktree\`.
- Move domain-specific runbooks into \`.agents/skills/<name>/SKILL.md\` instead of expanding this root file.`,
  },
  {
    id: "bloated-monolith",
    label: "Long CLAUDE.md with a local path",
    content: `# CLAUDE.md - Project Rules (Only for Claude)

Always read this entire file carefully on every turn before answering any prompt.
My local repo path is /Users/alex/Desktop/my-startup-monorepo and local Postgres runs on port 5439.
Remember to check .cursorrules too if someone edits in Cursor on another laptop.

## Complete Database Schema Dump
- users(id, email, password_hash, created_at, updated_at, stripe_customer_id, plan_tier, avatar_url, locale, timezone, last_sign_in_at)
- organizations(id, slug, display_name, owner_id, billing_email, seat_limit, sso_provider, saml_metadata_url, created_at, updated_at)
- memberships(id, org_id, user_id, role_name, invited_by, accepted_at, revoked_at, permissions_mask)
- projects(id, org_id, key_prefix, title, description, visibility, archive_state, default_branch, webhook_secret_ref, created_at)
- environments(id, project_id, slug, region_code, cluster_arn, database_pool_url_ref, redis_namespace, created_at)
- invoices(id, org_id, stripe_invoice_id, amount_cents, tax_cents, currency_code, status, pdf_url, period_start, period_end)
- usage_events(id, org_id, project_id, metric_key, quantity, idempotency_key, recorded_at, ingested_at, source_region)
- audit_logs(id, org_id, actor_id, actor_kind, action_name, target_type, target_id, metadata_json, ip_addr, user_agent, created_at)
- webhook_endpoints(id, org_id, target_url, signing_key_id, event_types_csv, disabled_at, failure_streak, created_at)
- webhook_deliveries(id, endpoint_id, event_id, payload_json, response_code, duration_ms, attempt_count, next_retry_at)
- feature_flags(id, key_name, description, default_variant, rules_json, owner_team, rollout_pct, updated_at)
- background_jobs(id, queue_name, payload_json, priority, attempts, max_attempts, locked_by, run_after, finished_at)

## Full Internal REST Route Inventory
- POST /v1/auth/session, DELETE /v1/auth/session, POST /v1/auth/sso/callback, GET /v1/auth/me
- GET /v1/orgs/:orgSlug, PATCH /v1/orgs/:orgSlug, GET /v1/orgs/:orgSlug/members, POST /v1/orgs/:orgSlug/invites
- GET /v1/projects/:projectKey, POST /v1/projects/:projectKey/environments, POST /v1/projects/:projectKey/deploys
- GET /v1/billing/invoices, POST /v1/billing/portal-session, POST /v1/webhooks/stripe-events
- GET /v1/audit-logs, POST /v1/audit-logs/export, GET /v1/feature-flags, PUT /v1/feature-flags/:flagKey

## Full CSS & Component Tutorial
Never use arbitrary hex codes anywhere in stylesheets. Primary buttons must have border-radius 8px, padding 10px 14px, font-weight 600, letter-spacing 0.01em, and transition 120ms ease. Secondary buttons use a 1px neutral border and transparent fill. Page headings use 24px on mobile viewports below 640px, 30px on tablet viewports, and 36px on desktop viewports above 1024px. Dialog modals must trap Tab focus, lock background body scroll, aria-hide sibling landmarks, and restore focus to the invoking trigger button when dismissed via Escape. Toast banners stack in the bottom-right viewport corner with polite live-region announcements and dismiss after 5000 milliseconds unless hovered.

## Quarterly Release & Canary Playbook (Rarely Used)
1. Cut a release candidate branch named release/YYYY-MM-DD from main and post the diff link in the release channel.
2. Run the synthetic staging smoke suite across all fourteen regional microservices and verify zero 5xx spikes over fifteen minutes.
3. Advance production canary weights from 5% to 25% to 50% to 100% across forty-five minutes while watching p99 latency and queue depth.
4. Snapshot database migration checksums and archive human-written release notes into docs/releases/YYYY-MM-DD.md.
5. If error budget burn exceeds 2%, roll traffic back to the prior immutable container digest and open an incident retrospective template.

## Historical Migration Notes (2024-2025)
- Legacy v0 endpoints under /api/legacy/* were deprecated after the multi-tenant org migration and should not be copied into new controllers.
- Old Redux slices under client/legacy-store/ are frozen while screens move to server queries and local URL state.
- The legacy PDF worker expects ISO-8601 UTC timestamps without fractional microseconds.

## General Coding Guidelines
Always write clean, thoughtful, maintainable, well-documented code and never break existing production workflows. Think step by step before modifying shared modules, keep functions cohesive, handle edge cases gracefully, and make sure all tests pass before finishing your work.`,
  },
];

export interface AgentsMdFinding {
  readonly id: string;
  readonly severity: "ok" | "warn" | "action";
  readonly detail: string;
  readonly title: string;
}

export interface AgentsMdAuditInput {
  readonly cacheHitPct: number;
  readonly turnsPerDay: number;
  readonly content: string;
  readonly activeDaysPerMonth: number;
  readonly modelId: string;
}

export interface AgentsMdAuditResult {
  readonly codeBlockCount: number;
  readonly budgetTier: "lean" | "moderate" | "heavy";
  readonly monthlyTokensM: number;
  readonly lineCount: number;
  readonly monthlyUncachedUsd: number;
  readonly wordCount: number;
  readonly monthlyCachedUsd: number;
  readonly charCount: number;
  readonly findings: readonly AgentsMdFinding[];
  readonly headingCount: number;
  readonly estimatedTokens: number;
}

export function estimateMarkdownTokens(text: string): number {
  if (!text) return 0;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const codeSymbols = (text.match(/[`{}[\]()<>=/:;|\\_-]/g) ?? []).length;
  const charLowerBound = Math.ceil(text.length / 4.2);
  return Math.max(charLowerBound, Math.ceil(words * 1.32 + codeSymbols * 0.28));
}

export function auditAgentsMarkdown(input: AgentsMdAuditInput): AgentsMdAuditResult {
  const raw = input.content ?? "";
  const model =
    AGENT_RATE_MODELS.find((m) => m.id === input.modelId) ?? AGENT_RATE_MODELS[0]!;
  const charCount = raw.length;
  const lines = raw.length === 0 ? [] : raw.split("\n");
  const lineCount = lines.length;
  const wordCount = raw.trim() ? raw.trim().split(/\s+/).filter(Boolean).length : 0;
  const headingCount = lines.filter((l) => /^#{1,6}\s+\S/.test(l.trim())).length;
  const fenceMatches = raw.match(/```/g) ?? [];
  const codeBlockCount = Math.floor(fenceMatches.length / 2);

  const estimatedTokens = estimateMarkdownTokens(raw);
  const budgetTier: "lean" | "moderate" | "heavy" =
    estimatedTokens <= 800
      ? "lean"
      : estimatedTokens <= 2_200
        ? "moderate"
        : "heavy";

  const totalTurns =
    Math.max(1, Math.round(input.turnsPerDay)) *
    Math.max(1, Math.round(input.activeDaysPerMonth));
  const hitShare = Math.max(0, Math.min(0.995, input.cacheHitPct / 100));
  const blendedPerM =
    hitShare * model.cacheReadPerM + (1 - hitShare) * model.freshInputPerM;

  const monthlyTokensM = (totalTurns * estimatedTokens) / 1_000_000;
  const monthlyCachedUsd = monthlyTokensM * blendedPerM;
  const monthlyUncachedUsd = monthlyTokensM * model.freshInputPerM;
  const findings: AgentsMdFinding[] = [];
  findings.push({
    id: "token-budget",
    severity: budgetTier === "lean" ? "ok" : "warn",
    title: `About ${estimatedTokens.toLocaleString("en-US")} tokens in this draft`,
    detail: budgetTier === "lean"
      ? "Check one fresh session. Can the agent find the test command and the directory it runs in?"
      : "Try moving one occasional procedure into a skill. Compare the two drafts and test whether the agent can find the procedure when it needs it.",
  });

  const hasExecCommands =
    /`(npm|pnpm|yarn|bun|cargo|pytest|python3|go|make|just|gradle|bazel)\s+[^`]+`/.test(
      raw,
    ) || /```(?:sh|bash|zsh)?[\s\S]*?(?:npm|pnpm|cargo|pytest|go test|make)/i.test(raw);
  if (hasExecCommands) {
    findings.push({
      id: "commands",
      severity: "ok",
      title: "Executable verification commands detected",
      detail:
        "Run the detected command yourself in the intended directory. This check recognizes patterns in the text. It does not run the command.",
    });
  } else {
    findings.push({
      id: "commands",
      severity: "action",
      title: "No explicit build or test commands found",
      detail:
        "Replace generic advice ('make sure tests pass') with exact backticked commands such as `npm run typecheck` or `cargo test --workspace`.",
    });
  }

  const hasHardcodedUserPath = /(?:\/Users\/|\/home\/|C:\\Users\\)[A-Za-z0-9._-]+/.test(
    raw,
  );
  const hasTokenPattern =
    /(?:[s]k-[A-Za-z0-9_-]{16,}|[g]hp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})/.test(raw);
  if (hasTokenPattern || hasHardcodedUserPath) {
    findings.push({
      id: "hygiene",
      severity: "action",
      title: hasTokenPattern
        ? "Credential-like token prefix detected"
        : "Machine-specific home directory path detected",
      detail:
        "Committed AGENTS.md and CLAUDE.md files are shared across workstations, CI containers, and subagent transcripts. Use repo-relative paths and environment variables.",
    });
  } else {
    findings.push({
      id: "hygiene",
      severity: "ok",
      title: "No matching private path or key pattern",
      detail:
        "This check covers a few common patterns. Check the content separately before sharing it.",
    });
  }

  const mentionsSingleVendorOnly =
    /\b(?:only for claude|\.cursorrules)\b/i.test(raw) ||
    (/^#\s*CLAUDE\.md\b/im.test(raw) && !/AGENTS\.md/.test(raw));
  if (mentionsSingleVendorOnly) {
    findings.push({
      id: "portability",
      severity: "warn",
      title: "Check how the client loads this file",
      detail:
        "Codex and Antigravity can read AGENTS.md. Claude Code can also load it directly under supported settings. Check /memory before adding an import.",
    });
  } else {
    findings.push({
      id: "portability",
      severity: "ok",
      title: "Check the file in each client",
      detail:
        "The text contains no matching client-specific markers. Ask a new session for the test command and confirm it found the right file.",
    });
  }

  return {
    charCount,
    lineCount,
    wordCount,
    headingCount,
    codeBlockCount,
    estimatedTokens,
    budgetTier,
    monthlyTokensM,
    monthlyCachedUsd,
    monthlyUncachedUsd,
    findings,
  };
}

// Names select a set of clients. No provider has a fixed conversion from quota to turns.
interface PlanExample {
  readonly id: string;
  readonly label: string;
  readonly clients: readonly string[];
  readonly exampleFeeUsd: number;
}

export const SUBSCRIPTION_POOL_PORTFOLIOS: readonly PlanExample[] = [
  { id: "claude-pro-20", label: "Claude Pro", clients: ["Claude Code"], exampleFeeUsd: 20 },
  { id: "claude-max-100", label: "Claude Max", clients: ["Claude Code"], exampleFeeUsd: 100 },
  { id: "claude-max-200", label: "Claude Ultra", clients: ["Claude Code"], exampleFeeUsd: 200 },
  { id: "chatgpt-pro-200", label: "ChatGPT Pro 200", clients: ["Codex"], exampleFeeUsd: 200 },
  { id: "dual-max-100-pool", label: "Two Claude Max subscriptions", clients: ["Claude Code A", "Claude Code B"], exampleFeeUsd: 200 },
  { id: "dual-200-cross-vendor", label: "Claude Ultra + ChatGPT Pro 200", clients: ["Claude Code", "Codex"], exampleFeeUsd: 400 },
  { id: "tri-vendor-flagship", label: "Claude Ultra + ChatGPT Pro 200 + Google AI Ultra 20x", clients: ["Claude Code", "Codex", "Antigravity"], exampleFeeUsd: 600 },
];

export interface SubscriptionPoolInput {
  readonly activeHoursPerDay: number;
  readonly turnsPerPaneHour: number;
  readonly parallelPanes: number;
  readonly availableTurns: readonly number[];
  readonly extraTurns: number;
  readonly monthlyFeeUsd: number;
  readonly centsPerTurn: number;
  readonly daysPerMonth: number;
}

export const SUBSCRIPTION_POOL_DEFAULTS = {
  plan: SUBSCRIPTION_POOL_PORTFOLIOS.find((p) => p.id === "dual-200-cross-vendor")!,
  parallelPanes: 3,
  activeHoursPerDay: 8,
  turnsPerPaneHour: 10,
  daysPerMonth: 22,
  turnsPerSubscription: 60,
  extraTurns: 0,
  centsPerTurn: 1.96,
};

export const PLAN_FEE_NOTE =
  "Starting fees use US monthly web prices from December 13, 2026, rounded to whole dollars. The three subscriptions total $599.99 before rounding.";

const positive = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
const whole = (value: number) => Math.floor(positive(value));

export function computeSubscriptionPoolEstimate(input: SubscriptionPoolInput) {
  const panes = Math.max(1, whole(input.parallelPanes));
  const hours = Math.max(1, Math.min(24, whole(input.activeHoursPerDay)));
  const turnsPerHour = Math.max(1, whole(input.turnsPerPaneHour));
  const days = Math.max(1, Math.min(31, whole(input.daysPerMonth)));
  const peakTurns = panes * Math.min(5, hours) * turnsPerHour;
  const monthlyTurns = panes * hours * turnsPerHour * days;
  const suppliedTurns = input.availableTurns.reduce((sum, n) => sum + whole(n), 0) + whole(input.extraTurns);
  const shortfall = Math.max(0, peakTurns - suppliedTurns);
  const apiValueUsd = monthlyTurns * positive(input.centsPerTurn) / 100;
  const fee = positive(input.monthlyFeeUsd);
  return {
    peakTurns,
    monthlyTurns,
    suppliedTurns,
    shortfall,
    spare: Math.max(0, suppliedTurns - peakTurns),
    // Keep a shortfall of one visible even when a rounded percentage would read 100%.
    coveragePct: Math.floor(Math.min(peakTurns, suppliedTurns) * 100 / peakTurns),
    apiValueUsd,
    valuePerFee: fee > 0 ? apiValueUsd / fee : null,
  };
}

export interface SandboxCapabilityOption {
  readonly claudeAskRules: readonly string[];
  readonly detail: string;
  readonly id: string;
  readonly label: string;
}

export const SANDBOX_CAPABILITIES: readonly SandboxCapabilityOption[] = [
  {
    id: "git-local",
    label: "Inspect the working tree",
    detail: "Ask before git status and git diff with the arguments shown. Review the repository’s Git configuration first.",
    claudeAskRules: ["Bash(git status --short)", "Bash(git diff --stat)"],
  },
  {
    id: "run-tests",
    label: "Run project tests",
    detail: "Test scripts execute project code. Select this only for projects you trust.",
    claudeAskRules: ["Bash(npm test)", "Bash(cargo test)", "Bash(pytest)"],
  },
  {
    id: "loopback-server",
    label: "Start the npm development server",
    detail: "Review the dev script and its bind address. This rule can’t force the server to use loopback.",
    claudeAskRules: ["Bash(npm run dev)"],
  },
  {
    id: "git-push-pr",
    label: "Check pull request results",
    detail: "The GitHub CLI uses the host’s GitHub sign-in and network connection. Ask separately before pushing or merging.",
    claudeAskRules: ["Bash(gh pr checks)"],
  },
  {
    id: "vapor-browser",
    label: "Check the local browser service",
    detail: "Ask before running the health command. Opening tabs and acting on a signed-in site are separate operations.",
    claudeAskRules: ["Bash(vapor-browser health)"],
  },
];

export interface SandboxPolicyInput {
  readonly enabledCapabilityIds: readonly string[];
  readonly useGitWorktree: boolean;
  readonly unattendedMission: boolean;
  readonly codexWorkspaceWrite?: boolean;
}

export const SANDBOX_DEFAULTS = {
  enabledCapabilityIds: ["git-local"],
  useGitWorktree: true,
  unattendedMission: false,
  codexWorkspaceWrite: false,
} as const satisfies SandboxPolicyInput;

export const SUPERVISED_CLAUDE_COMMAND =
  "vapor claude --no-auto-approve --approvals off --permission-mode default";

export interface SandboxPolicyResult {
  readonly riskTier: "low" | "moderate" | "elevated";
  readonly findings: readonly AgentsMdFinding[];
  readonly worktreeSnippet: string;
  readonly denyRuleCount: number;
  readonly codexCommand: string;
  readonly claudeSettingsJson: string;
  readonly allowRuleCount: number;
  readonly askRuleCount: number;
}

export function buildAgentSandboxPolicy(input: SandboxPolicyInput): SandboxPolicyResult {
  const enabled = new Set(input.enabledCapabilityIds);
  const ask = SANDBOX_CAPABILITIES
    .filter((cap) => enabled.has(cap.id))
    .flatMap((cap) => cap.claudeAskRules);
  const deny = [
    "Read(~/.ssh/**)", "Read(~/.aws/**)", "Read(~/.config/gh/**)",
    "Read(./.env)", "Read(./.env.*)", "Read(./**/.env)", "Read(./**/.env.*)",
    "Bash(git push)", "Bash(git push *)", "Bash(gh pr create)", "Bash(gh pr create *)",
    "Bash(gh pr merge)", "Bash(gh pr merge *)",
  ];
  const permissions = { allow: [], ask, deny };
  const runsCode = enabled.has("run-tests") || enabled.has("loopback-server");
  const riskTier = input.unattendedMission
    ? "elevated"
    : runsCode || enabled.has("git-push-pr") || input.codexWorkspaceWrite ? "moderate" : "low";

  const claudeSettingsJson = JSON.stringify({ permissions }, null, 2);
  const codexSandboxFlag = input.codexWorkspaceWrite ? "workspace-write" : "read-only";
  const codexApprovalFlag = input.unattendedMission ? "never" : "on-request";
  const codexCommand = `vapor codex --no-auto-approve --approvals off --sandbox ${codexSandboxFlag} --ask-for-approval ${codexApprovalFlag}`;
  const worktreeSnippet = input.useGitWorktree
    ? "git worktree add -b feat/agent-task ../repo-agent-task HEAD &&\n  cd ../repo-agent-task &&\n  git status --short --branch"
    : "git status --short --branch";
  const findings: AgentsMdFinding[] = [
    {
      id: "skip-permissions-replacement",
      severity: "warn",
      title: "Review the effective Claude Code rules",
      detail: "The draft adds no automatic approvals. Check matching deny rules first. A shell script can read files with its own process permissions. Keep secrets out of the environment.",
    },
    {
      id: "worktree-isolation",
      severity: input.useGitWorktree ? "ok" : "warn",
      title: input.useGitWorktree ? "Separate checkout" : "Shared checkout",
      detail: input.useGitWorktree
        ? "Check the starting commit and choose unused names for the branch and directory. A worktree shares host permissions and Git history."
        : "Check for another writer and save unfinished work before you start.",
    },
    {
      id: "codex-approvals",
      severity: input.unattendedMission || input.codexWorkspaceWrite ? "warn" : "ok",
      title: `Codex starts with ${codexSandboxFlag}`,
      detail: (input.codexWorkspaceWrite
        ? "Tests and development servers often need to write build output. This mode can also allow other writes in the workspace."
        : "Try read-only first. Even a status command may need a cache or network connection.") +
        (input.unattendedMission
          ? " With approvals set to never, a command that needs more access can fail."
          : " With on-request, Codex can ask to go beyond its sandbox."),
    },
  ];

  return {
    riskTier,
    allowRuleCount: permissions.allow.length,
    askRuleCount: ask.length,
    denyRuleCount: deny.length,
    claudeSettingsJson,
    codexCommand,
    worktreeSnippet,
    findings,
  };
}

export type HarnessId = "claude" | "codex" | "agy";

interface DispatchRule {
  readonly id: string;
  readonly tag: string;
  readonly window: string;
  readonly provider: HarnessId;
}

// Keep the literal prompt matchers and their order identical in the file and
// preview. Vapor matches any ASCII-case-insensitive substring, in file
// order. See vapor-core/src/routing_config.rs, RoutingRule::matches.
export const DISPATCH_RULES: readonly DispatchRule[] = [
  { id: "planning", tag: "[plan]", window: "plan", provider: "claude" },
  { id: "implementation", tag: "[implement]", window: "code", provider: "codex" },
  { id: "review", tag: "[review]", window: "review", provider: "claude" },
  { id: "browser_ui", tag: "[browser]", window: "browser", provider: "agy" },
];

export const DISPATCH_EXAMPLE = "[review] Check the CSV import for duplicate keys";

interface RoutingSimInput {
  readonly assignments: Readonly<Record<string, HarnessId>>;
  readonly defaultProvider: HarnessId;
  readonly maxPanes: number;
  readonly prompt: string;
}

export function simulateRoutingConfig(input: RoutingSimInput) {
  const rules = DISPATCH_RULES.map((rule) => ({
    ...rule,
    provider: input.assignments[rule.id] ?? rule.provider,
  }));
  const prompt = input.prompt.replace(/[A-Z]/g, (c) => c.toLowerCase());
  const match = rules.find((rule) => prompt.includes(rule.tag));
  // The CLI accepts "agy" but the routing.toml parser expects "antigravity".
  const name = (id: HarnessId) => id === "agy" ? "antigravity" : id;
  const routingToml = [
    `max_panes_per_window = ${Math.max(1, Math.min(4, whole(input.maxPanes)))}`,
    `default_provider = "${name(input.defaultProvider)}"`,
    ...rules.flatMap((rule) => [
      "",
      "[[rules]]",
      `prompt_contains = ["${rule.tag}"]`,
      `set_window = "${rule.window}"`,
      `set_provider = "${name(rule.provider)}"`,
    ]),
  ].join("\n");
  return {
    routingToml,
    tag: match?.tag ?? null,
    window: match?.window ?? null,
    provider: match?.provider ?? input.defaultProvider,
  };
}

export type BootstrapPlatform = "macos-arm64" | "linux-x64" | "linux-arm64";

export interface WorkstationBootstrapInput {
  readonly platform: BootstrapPlatform;
  readonly harnesses: readonly HarnessId[];
  readonly seatsPerHarness: number;
  readonly includeVaporTrail: boolean;
  readonly includeVaporBrowser: boolean;
}

export interface WorkstationBootstrapResult {
  readonly updateScript: string;
  readonly totalConfiguredSeats: number;
  readonly browserIncluded: boolean;
  readonly installScript: string;
}

export function buildWorkstationBootstrap(
  input: WorkstationBootstrapInput,
): WorkstationBootstrapResult {
  const activeHarnesses: readonly HarnessId[] =
    input.harnesses.length > 0 ? input.harnesses : ["claude"];
  const seats = Math.max(1, Math.min(4, Math.round(input.seatsPerHarness)));
  const isMac = input.platform === "macos-arm64";
  const browserIncluded = isMac && input.includeVaporBrowser;

  const lines: string[] = [
    `# Fresh host: ${input.platform}`,
    "(",
    "set -e",
    "mkdir -p ~/.local/bin",
    'export PATH="$HOME/.local/bin:$PATH"',
    "",
  ];

  if (activeHarnesses.includes("claude")) {
    lines.push(
      "# Install Claude Code, then sign in through the browser.",
      INSTALL.claude,
      "claude auth login",
      "",
    );
  }

  if (activeHarnesses.includes("codex")) {
    lines.push(
      "# Codex needs npm for this install method.",
      "npm install --prefix ~/.local -g @openai/codex",
      "codex login",
      "",
    );
  }

  if (activeHarnesses.includes("agy")) {
    lines.push(
      "# Use one Antigravity login per host. Signing in again replaces it.",
      INSTALL.antigravity,
      "agy login",
      "",
    );
  }

  lines.push(
    "# Install Vapor and the matching Trail companion.",
    INSTALL.cli,
    isMac ? "# Start the user LaunchAgent." : "# Use a Linux host with a systemd user session.",
    "vapor daemon install",
    "vapor daemon status",
    "# Import default profiles after you finish signing in.",
    "vapor harness import",
    "vapor harness status",
  );

  for (const provider of activeHarnesses) {
    if (provider === "agy") continue;
    const variable = provider === "claude" ? "CLAUDE_CONFIG_DIR" : "CODEX_HOME";
    const login = provider === "claude" ? "claude auth login" : "codex login";
    if (seats > 1) lines.push("", `mkdir -p -m 700 ~/.${provider}-seats`);
    for (let n = 2; n <= seats; n++) {
      const dir = `~/.${provider}-seats/seat-${n}`;
      lines.push(
        "",
        `# Use a fresh folder and an authorized ${provider} subscription for seat ${n}.`,
        `mkdir -m 700 ${dir}`,
        `${variable}=${dir} ${login}`,
        `vapor harness add --id ${provider}:seat-${n} --provider ${provider} --label seat-${n} --config-dir ${dir}`,
      );
    }
  }
  if (seats > 1 && activeHarnesses.some((id) => id !== "agy")) {
    lines.push("vapor harness status");
  }

  if (browserIncluded) {
    lines.push(
      "",
      "# Install Vapor Browser without changing your agent instructions.",
      INSTALL.browserWithoutRules,
      "vapor-browser service install",
      "vapor-browser health",
    );
  }

  if (input.includeVaporTrail) {
    lines.push(
      "",
      "# Index local usage metadata with the bundled Vapor Trail.",
      TRAIL_CHECK,
    );
  }

  lines.push(")");

  const updateLines: string[] = [];
  if (activeHarnesses.includes("claude")) updateLines.push("claude update");
  if (activeHarnesses.includes("codex")) {
    updateLines.push("npm install --prefix ~/.local -g @openai/codex@latest");
  }
  if (activeHarnesses.includes("agy")) updateLines.push("agy update");
  updateLines.push("vapor update");

  return {
    totalConfiguredSeats: activeHarnesses.reduce((sum, id) => sum + (id === "agy" ? 1 : seats), 0),
    browserIncluded,
    installScript: lines.join("\n").trimEnd(),
    updateScript: updateLines.join("\n"),
  };
}

export type ThinkingEffortId = "max" | "standard" | "medium" | "high";
export type CompactionStrategyId = "unbounded" | "compact-75pct" | "subagent-forks";

export const THINKING_EFFORT_LEVELS: readonly {
  readonly id: ThinkingEffortId;
  readonly label: string;
  readonly outputMultiplier: number;
}[] = [
  { id: "standard", label: "Baseline (1× output)", outputMultiplier: 1.0 },
  { id: "medium", label: "1.8× the output", outputMultiplier: 1.8 },
  { id: "high", label: "3.2× the output", outputMultiplier: 3.2 },
  { id: "max", label: "5.5× the output", outputMultiplier: 5.5 },
];

export const COMPACTION_STRATEGIES: readonly {
  readonly id: CompactionStrategyId;
  readonly label: string;
  readonly detail: string;
}[] = [
  {
    id: "unbounded",
    label: "Unbounded single thread (no /compact)",
    detail: "Keep prior file reads and test output in the conversation.",
  },
  {
    id: "compact-75pct",
    label: "Compact at 75% of the reference size",
    detail: "In this scenario, each summary replaces the history with 16,000 tokens.",
  },
  {
    id: "subagent-forks",
    label: "Subagent search forks + /compact",
    detail: "Assume searches elsewhere reduce growth in the main session to 42%. The cost of those searches is separate.",
  },
];

export interface ContextCompactionInput {
  readonly thinkingEffort: ThinkingEffortId;
  readonly mcpSchemaTokens: number;
  readonly modelId: string;
  readonly rootAgentsMdTokens: number;
  readonly strategy: CompactionStrategyId;
  readonly sessionTurns: number;
  readonly baseOutputTokens: number;
  readonly turnGrowthTokens: number;
}

export interface ContextCompactionResult {
  readonly peakContextTokens: number;
  readonly model: AgentRateModel;
  readonly turnsOverCliff: number;
  readonly sessionUsd: number;
  readonly unboundedSessionUsd: number;
  readonly savingsPct: number;
  readonly compactCount: number;
  readonly cliffTurnUnbounded: number | null;
}

function simulateSessionPass(
  model: AgentRateModel,
  fixedPreamble: number,
  growthPerTurn: number,
  outputPerTurn: number,
  turns: number,
  strategy: CompactionStrategyId,
): {
  readonly cliffTurn: number | null;
  readonly peakContext: number;
  readonly turnsOverCliff: number;
  readonly compactCount: number;
  readonly totalUsd: number;
} {
  const effectiveGrowth =
    strategy === "subagent-forks" ? Math.round(growthPerTurn * 0.42) : growthPerTurn;
  // Models without a price tier use 200K as a planning reference only.
  const compactTrigger = Math.round((model.tier?.above ?? 200_000) * 0.75);
  let historyTokens = 4_000;
  let peakContext = 0;
  let cliffTurn: number | null = null;
  let turnsOverCliff = 0;
  let compactCount = 0;
  let totalUsd = 0;

  for (let turn = 1; turn <= turns; turn += 1) {
    if (
      strategy !== "unbounded" &&
      fixedPreamble + historyTokens >= compactTrigger
    ) {
      historyTokens = 16_000;
      compactCount += 1;
    }
    const ctx = fixedPreamble + historyTokens;
    if (ctx > peakContext) peakContext = ctx;
    const rates = ratesFor(model, ctx);
    const overCliff = rates !== model;
    if (overCliff) {
      turnsOverCliff += 1;
      if (cliffTurn === null) cliffTurn = turn;
    }
    const readTokens = turn === 1 ? 0 : Math.max(0, ctx - effectiveGrowth);
    const freshTokens = ctx - readTokens;
    const turnInUsd =
      (readTokens / 1_000_000) * rates.cacheReadPerM +
      (freshTokens / 1_000_000) * rates.freshInputPerM;
    const turnOutUsd = (outputPerTurn / 1_000_000) * rates.outputPerM;
    totalUsd += turnInUsd + turnOutUsd;
    historyTokens += effectiveGrowth;
  }

  return { cliffTurn, peakContext, turnsOverCliff, compactCount, totalUsd };
}

export function simulateContextCompaction(
  input: ContextCompactionInput,
): ContextCompactionResult {
  const model =
    AGENT_RATE_MODELS.find((m) => m.id === input.modelId) ?? AGENT_RATE_MODELS[0]!;
  const effort =
    THINKING_EFFORT_LEVELS.find((e) => e.id === input.thinkingEffort) ??
    THINKING_EFFORT_LEVELS[0]!;
  const turns = Math.max(5, Math.min(80, Math.round(input.sessionTurns)));
  const fixedPreamble =
    Math.max(0, Math.round(input.rootAgentsMdTokens)) +
    Math.max(0, Math.round(input.mcpSchemaTokens));
  const growth = Math.max(1_000, Math.round(input.turnGrowthTokens));
  const outTokens = Math.round(
    Math.max(200, input.baseOutputTokens) * effort.outputMultiplier,
  );

  const unbounded = simulateSessionPass(
    model,
    fixedPreamble,
    growth,
    outTokens,
    turns,
    "unbounded",
  );
  const chosen = simulateSessionPass(
    model,
    fixedPreamble,
    growth,
    outTokens,
    turns,
    input.strategy,
  );

  const savingsPct = unbounded.totalUsd > 0
    ? Math.round(100 * (1 - chosen.totalUsd / unbounded.totalUsd))
    : 0;

  return {
    model,
    cliffTurnUnbounded: unbounded.cliffTurn,
    peakContextTokens: chosen.peakContext,
    turnsOverCliff: chosen.turnsOverCliff,
    compactCount: chosen.compactCount,
    sessionUsd: chosen.totalUsd,
    unboundedSessionUsd: unbounded.totalUsd,
    savingsPct,
  };
}

export const TRANSCRIPT_SAMPLE_JSONL = [
  JSON.stringify({
    type: "user",
    message: {
      role: "user",
      content:
        "Debug /Users/alex/work/billing/retry.ts\nAuth: Bearer demo_staging_token_9876543210abcdef",
    },
  }),
  JSON.stringify({
    type: "assistant",
    message: {
      role: "assistant",
      model: "claude-opus-5-5",
      content:
        "Patched ~/work/billing/retry.ts jitter\nand verified unit tests pass.",
      usage: {
        input_tokens: 1840,
        cache_creation_input_tokens: 4200,
        cache_read_input_tokens: 96400,
        output_tokens: 1420,
      },
    },
  }),
].join("\n");

export const TRANSCRIPT_GUIDES = [
  { label: "Claude Code history", url: "https://code.claude.com/docs/en/how-claude-code-works" },
  { label: "Claude Code export", url: "https://code.claude.com/docs/en/commands" },
  { label: "Resume a Codex session", url: "https://developers.openai.com/codex/cli/features/" },
] as const;

export const CODEX_SAMPLE_JSONL = [
  JSON.stringify({
    type: "response_item",
    payload: { type: "message", role: "user", content: [{ type: "input_text", text: "Find /home/alex/shop/retry.ts" }] },
  }),
  JSON.stringify({
    type: "response_item",
    payload: { type: "function_call_output", output: "Private build log" },
  }),
  JSON.stringify({
    type: "response_item",
    payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "The second attempt passed." }] },
  }),
].join("\n");

export interface TranscriptScrubResult {
  readonly omittedRecords: number;
  readonly usageRecords: number;
  readonly partialUsage: number;
  readonly skippedUsage: number;
  readonly usageSummary: string;
  readonly usageLines: readonly string[];
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  readonly outputTokens: number;
  readonly redactedPaths: number;
  readonly turnCount: number;
  readonly markdown: string;
  readonly redactedCredentials: number;
  readonly freshInputTokens: number;
}

function redactSensitiveText(raw: string): {
  readonly cleaned: string;
  readonly credentialHits: number;
  readonly pathHits: number;
} {
  let credentialHits = 0;
  let pathHits = 0;
  const credRe =
    /\b(?:Bearer\s+[A-Za-z0-9_.-]{14,}|[s]k-[A-Za-z0-9_-]{14,}|[g]hp_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16})\b/g;
  const pathRe = /(?:\/Users\/|\/home\/|C:\\Users\\)[A-Za-z0-9._-]+/g;

  const step1 = raw.replace(credRe, () => {
    credentialHits += 1;
    return "[REDACTED_CREDENTIAL]";
  });
  const cleaned = step1.replace(pathRe, () => {
    pathHits += 1;
    return "~";
  });
  return { cleaned, credentialHits, pathHits };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function tokenCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

const tokenLabels = {
  fresh: "Fresh input",
  reads: "Cache reads",
  writes: "Cache writes",
  output: "Output",
};
type TokenField = keyof typeof tokenLabels;
const tokenFields = Object.keys(tokenLabels) as TokenField[];

// OpenAI includes reads and writes in the input count. Anthropic reports
// them alongside fresh input. Mixed layouts would count some tokens twice.
function transcriptUsage(value: unknown) {
  if (!isObject(value)) return;
  const prompt = "prompt_tokens" in value || "prompt_tokens_details" in value;
  if (prompt && ("input_tokens" in value || "input_tokens_details" in value)) return;
  if ("output_tokens" in value && "completion_tokens" in value) return;
  const input = prompt ? value.prompt_tokens : value.input_tokens;
  const output = "completion_tokens" in value ? value.completion_tokens : value.output_tokens;
  const details = prompt ? value.prompt_tokens_details : value.input_tokens_details;
  const flat = "cached_tokens" in value || "cache_write_tokens" in value;
  const codex = "cached_input_tokens" in value || "cache_write_input_tokens" in value;
  const separate = "cache_read_input_tokens" in value || "cache_creation_input_tokens" in value;
  if ([details !== undefined, flat, codex, separate].filter(Boolean).length > 1 || (prompt && separate)) return;
  if (details !== undefined &&
      (!isObject(details) || !("cached_tokens" in details || "cache_write_tokens" in details))) return;
  const source = details ?? value;
  const read = separate ? value.cache_read_input_tokens : codex ? value.cached_input_tokens : source.cached_tokens;
  const write = separate ? value.cache_creation_input_tokens : codex ? value.cache_write_input_tokens : source.cache_write_tokens;
  if ([input, output, read, write].every((v) => v === undefined)) return;
  if (input === undefined && !separate && (read !== undefined || write !== undefined)) return;
  if ((input !== undefined && !tokenCount(input)) || (output !== undefined && !tokenCount(output)) ||
      (read !== undefined && !tokenCount(read)) || (write !== undefined && !tokenCount(write))) return;
  const fresh = separate || input === undefined ? input : input - (read ?? 0) - (write ?? 0);
  if (fresh !== undefined && fresh < 0) return;
  return { fresh, reads: read, writes: write, output };
}

export type TranscriptFormat = "jsonl" | "text";

// A rollout can include the working directory, setup instructions, and tool output.
// Never use the original line as a substitute for an unrecognized message.
function isSetupRecord(row: Record<string, unknown>): boolean {
  if (row.isMeta || row.isCompactSummary || row.isSynthetic) return true;
  const origin = isObject(row.origin) ? row.origin.kind : row.origin;
  return [origin, row.turnOrigin].some(value => value != null && value !== "human" && value !== "user");
}

function transcriptMessage(row: Record<string, unknown>): Record<string, unknown> | undefined {
  const codex = row.type === "response_item";
  if (codex && row.message !== undefined) return;
  const nested = row.message !== undefined;
  const item = codex ? row.payload : nested ? row.message : row;
  if (!isObject(item) || isSetupRecord(row) || isSetupRecord(item)) return;
  if (codex && (item.type !== "message" || (item.role !== "user" && item.role !== "assistant"))) return;

  // Claude Code can give the speaker twice. Reject unrelated or conflicting
  // labels on either envelope. A nested message can also be unlabeled.
  const speakers = [row.role, item.role];
  for (const type of codex ? [] : [row.type, item.type]) {
    if (type !== undefined && type !== "message") speakers.push(type);
  }
  const declared = speakers.filter(value => value !== undefined);
  if (!declared.length && !nested) return;
  const role = declared[0] ?? "turn";
  if (declared.some(value => (value !== "user" && value !== "assistant") || value !== role)) return;
  if (Array.isArray(item.content) && item.content.some(part => isObject(part) && part.type === "tool_result")) return;
  return { role, content: item.content, model: item.model };
}

const SETUP_PREFIX = /^(?:# AGENTS\.md instructions|<(?:instructions|user_instructions|developer_instructions|environment_context|environment_details|turn_aborted|system-reminder|command-name|subagent_notification)>|<local-command-)/i;

function transcriptText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.flatMap((part) => {
    if (!isObject(part) || typeof part.text !== "string") return [];
    switch (part.type) {
      case undefined:
      case "text":
      case "input_text":
      case "output_text":
        return [part.text];
      default:
        return [];
    }
  }).join("\n");
}

export function scrubTranscriptToMarkdown(rawInput: string, format: TranscriptFormat = "jsonl"): TranscriptScrubResult {
  const lines = format === "text"
    ? (rawInput.trim() ? [rawInput] : [])
    : rawInput.split(/\r\n?|\n/).map((line) => line.trim()).filter(Boolean);

  let omittedRecords = 0;
  const turnCount = lines.length;
  let usageRecords = 0;
  let partialUsage = 0;
  let skippedUsage = 0;
  let redactedCredentials = 0;
  let redactedPaths = 0;
  const totals: Partial<Record<TokenField, number>> = {};
  const mdTurns: string[] = [];

  for (const line of lines) {
    let role = "text";
    let model = "";
    let body = line;
    if (format === "jsonl") {
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        omittedRecords++;
        continue;
      }
      if (!isObject(parsed)) {
        omittedRecords++;
        continue;
      }
      const msg = transcriptMessage(parsed);
      const reports = [
        parsed.usage,
        isObject(parsed.message) ? parsed.message.usage : undefined,
        parsed.type === "response_item" && isObject(parsed.payload) && parsed.payload.type === "message"
          ? parsed.payload.usage
          : undefined,
      ].filter(value => value !== undefined);
      if (reports.length) {
        const usage = reports.length === 1 ? transcriptUsage(reports[0]) : undefined;
        if (usage && tokenFields.every((key) => tokenCount((totals[key] ?? 0) + (usage[key] ?? 0)))) {
          for (const key of tokenFields) {
            if (usage[key] !== undefined) totals[key] = (totals[key] ?? 0) + usage[key];
          }
          usageRecords++;
          if (usage.fresh === undefined || usage.output === undefined) partialUsage++;
        } else {
          skippedUsage++;
        }
      }
      body = transcriptText(msg?.content);
      if (!msg || !body.trim() || (msg.role !== "assistant" && SETUP_PREFIX.test(body.trimStart()))) {
        omittedRecords++;
        continue;
      }
      role = String(msg.role);
      model = typeof msg.model === "string" ? msg.model : "";
    }

    const entry = redactSensitiveText(body);
    const actor = redactSensitiveText(role);
    const engine = redactSensitiveText(model);
    for (const field of [entry, actor, engine]) {
      redactedCredentials += field.credentialHits;
      redactedPaths += field.pathHits;
    }
    // Keep transcript text literal, including HTML, links, and Markdown fences.
    const label = (value: string) => /^[\w.: -]{1,80}$/.test(value) ? value : "";
    const speaker = label(actor.cleaned) || "record";
    const name = label(engine.cleaned);
    const heading = speaker.charAt(0).toUpperCase() + speaker.slice(1);
    const literal = entry.cleaned.split(/\r\n?|\n/).map((line) => "    " + line).join("\n");
    mdTurns.push(`### ${heading}${name ? " (" + name + ")" : ""}\n\n${literal}`);
  }

  const usageSummary = format === "text"
    ? "Plain text excerpt"
    : usageRecords === 0 && skippedUsage === 0
      ? "No usage counts found"
      : [
          `Usage counts · ${usageRecords} of ${turnCount} ${turnCount === 1 ? "record" : "records"}`,
          ...(partialUsage ? [`${partialUsage} partial`] : []),
          ...(skippedUsage ? [`${skippedUsage} skipped`] : []),
        ].join(" · ");
  const masks = [
    ...(redactedCredentials ? [`${redactedCredentials} credential ${redactedCredentials === 1 ? "match" : "matches"}`] : []),
    ...(redactedPaths ? [`${redactedPaths} home ${redactedPaths === 1 ? "path" : "paths"}`] : []),
  ];
  const usageLines = tokenFields.flatMap((key) =>
    totals[key] === undefined ? [] : [tokenLabels[key] + " · " + totals[key].toLocaleString("en-US")]);
  const headerLines = [
    masks.length ? "- Masked " + masks.join(" and ") : "- No patterns matched",
    "- " + usageSummary,
    ...(omittedRecords ? [`- No excerpt for ${omittedRecords} ${omittedRecords === 1 ? "record" : "records"}`] : []),
    ...usageLines.map((line) => "- " + line),
  ];

  return {
    turnCount,
    omittedRecords,
    usageRecords,
    partialUsage,
    skippedUsage,
    usageSummary,
    usageLines,
    redactedCredentials,
    redactedPaths,
    freshInputTokens: totals.fresh ?? 0,
    cacheReadTokens: totals.reads ?? 0,
    cacheWriteTokens: totals.writes ?? 0,
    outputTokens: totals.output ?? 0,
    markdown: ["## Transcript excerpt", headerLines.join("\n"), ...mdTurns].join("\n\n").trimEnd(),
  };
}

export type AiCrawlerRole = "training" | "search" | "user-agent" | "product";

export interface AiCrawlerAgentSpec {
  readonly role: AiCrawlerRole;
  readonly userAgent: string;
  readonly vendor: string;
  readonly summary: string;
}

export const CRAWLER_SOURCES = [
  ["Anthropic’s crawlers", "https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler"],
  ["OpenAI’s crawlers", "https://developers.openai.com/api/docs/bots"],
  ["Google-Extended", "https://developers.google.com/crawling/docs/google-extended"],
  ["Perplexity’s crawlers", "https://docs.perplexity.ai/docs/resources/perplexity-crawlers"],
  ["Content Signals", "https://contentsignals.org/"],
  ["Publish Markdown alongside HTML", "/docs/llms-txt-guide"],
] as const;

export const AI_CRAWLER_AGENTS: readonly AiCrawlerAgentSpec[] = [
  {
    userAgent: "ClaudeBot",
    vendor: "Anthropic",
    role: "training",
    summary: "Collects material for model development.",
  },
  {
    userAgent: "Claude-SearchBot",
    vendor: "Anthropic",
    role: "search",
    summary: "Finds pages for Claude web search.",
  },
  {
    userAgent: "Claude-User",
    vendor: "Anthropic",
    role: "user-agent",
    summary: "Fetches a page at a Claude user’s request.",
  },
  {
    userAgent: "GPTBot",
    vendor: "OpenAI",
    role: "training",
    summary: "Collects material for model training.",
  },
  {
    userAgent: "OAI-SearchBot",
    vendor: "OpenAI",
    role: "search",
    summary: "Finds pages for ChatGPT search.",
  },
  {
    userAgent: "ChatGPT-User",
    vendor: "OpenAI",
    role: "user-agent",
    summary: "Fetches a page at a user’s request. OpenAI says robots.txt rules may not apply.",
  },
  {
    userAgent: "PerplexityBot",
    vendor: "Perplexity",
    role: "search",
    summary: "Finds pages for Perplexity search.",
  },
  {
    userAgent: "Google-Extended",
    vendor: "Google",
    role: "product",
    summary: "Controls certain uses of crawled pages for training and grounding outside Google Search.",
  },
];

export interface AiCrawlerPolicyInput {
  readonly siteName: string;
  readonly siteSummary: string;
  readonly allowSearchBots: boolean;
  readonly siteOrigin: string;
  readonly docsPaths: readonly string[];
  readonly allowTrainingBots: boolean;
  readonly allowUserFetchBots: boolean;
  readonly allowGoogleExtended: boolean;
  readonly allowModelInput: boolean;
  readonly privateDisallowPaths: readonly string[];
}

export interface AiCrawlerPolicyOutput {
  readonly contentSignalHeader: string;
  readonly robotsTxt: string;
  readonly allowedBotCount: number;
  readonly blockedBotCount: number;
  readonly llmsTxt: string;
}

export function buildAiCrawlerPolicy(input: AiCrawlerPolicyInput): AiCrawlerPolicyOutput {
  const origin = (input.siteOrigin.trim() || "https://example.com").replace(/\/+$/, "");
  const privates = input.privateDisallowPaths.filter((p) => p.trim().startsWith("/"));
  const lines: string[] = [
    "User-agent: *",
    "Allow: /",
    ...privates.map((p) => `Disallow: ${p.trim()}`),
    "",
  ];

  let allowedBotCount = 0;
  let blockedBotCount = 0;

  for (const bot of AI_CRAWLER_AGENTS) {
    const allowed =
      (bot.role === "training" && input.allowTrainingBots) ||
      (bot.role === "search" && input.allowSearchBots) ||
      (bot.role === "user-agent" && input.allowUserFetchBots) ||
      (bot.role === "product" && input.allowGoogleExtended);
    lines.push(`User-agent: ${bot.userAgent}`);
    if (allowed) {
      allowedBotCount += 1;
      lines.push("Allow: /");
      for (const p of privates) {
        lines.push(`Disallow: ${p.trim()}`);
      }
    } else {
      blockedBotCount += 1;
      lines.push("Disallow: /");
    }
    lines.push("");
  }

  lines.push(`Sitemap: ${origin}/sitemap.xml`);

  const contentSignalHeader = `Content-Signal: search=${input.allowSearchBots ? "yes" : "no"}, ai-input=${input.allowModelInput ? "yes" : "no"}, ai-train=${input.allowTrainingBots ? "yes" : "no"}`;

  const docs = input.docsPaths.length > 0 ? input.docsPaths : ["/docs/getting-started.md", "/pricing.md"];
  const llmsLines: string[] = [
    `# ${input.siteName.trim() || "Developer documentation"}`,
    "",
    `> ${input.siteSummary.trim() || "Use these guides to get started."}`,
    "",
    "## Guides",
    "",
    ...docs.map((p) => {
      const clean = p.trim().startsWith("/") ? p.trim() : `/${p.trim()}`;
      return `- [${clean}](${origin}${clean})`;
    }),
  ];

  return {
    robotsTxt: lines.join("\n"),
    contentSignalHeader,
    llmsTxt: llmsLines.join("\n"),
    allowedBotCount,
    blockedBotCount,
  };
}

export interface RobotsAuditResult {
  readonly warnings: readonly string[];
  readonly blockedUserFetches: readonly string[];
  readonly googleExtendedDisallowed: boolean;
  readonly blockedTrainingBots: readonly string[];
  readonly blockedSearchBots: readonly string[];
  readonly patternedSearchBots: readonly string[];
  readonly hasSitemap: boolean;
}

export function auditRobotsTxtForAiSearch(rawRobotsTxt: string): RobotsAuditResult {
  const lines = rawRobotsTxt.split(/\r\n?|\n/).map((l) => l.split("#")[0]?.trim() ?? "");
  type Rules = { allowRoot: boolean; disallowRoot: boolean; pattern: boolean };
  // The audit reports only these names. One rule visits at most one
  // entry per name, even with repeated tokens in a pasted group.
  const names = new Set(["*", ...AI_CRAWLER_AGENTS.map(bot => bot.userAgent.toLowerCase())]);
  const currentAgents = new Set<Rules>();
  const rulesByAgent = new Map<string, Rules>();
  let hasSitemap = false;
  let lastWasUa = false;

  for (const line of lines) {
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    if (key === "sitemap" && val.startsWith("http")) {
      hasSitemap = true;
      continue;
    }
    if (key === "user-agent") {
      if (!lastWasUa) currentAgents.clear();
      lastWasUa = true;
      // RFC 9309 allows a final group with no rules. Register it before
      // reading a rule so it takes precedence over the wildcard group.
      const agent = val.toLowerCase();
      if (!names.has(agent)) continue;
      const rules = rulesByAgent.get(agent) ?? { allowRoot: false, disallowRoot: false, pattern: false };
      rulesByAgent.set(agent, rules);
      currentAgents.add(rules);
      continue;
    }
    if (key !== "allow" && key !== "disallow") continue;
    lastWasUa = false;
    for (const rec of currentAgents) {
      if (val.includes("*") || val.endsWith("$")) rec.pattern = true;
      if (key === "disallow" && val === "/") rec.disallowRoot = true;
      if (key === "allow" && val === "/") rec.allowRoot = true;
    }
  }

  const wildcard = rulesByAgent.get("*");
  const blockedUserFetches: string[] = [];
  let googleExtendedDisallowed = false;
  const blockedSearchBots: string[] = [];
  const patternedSearchBots: string[] = [];
  const blockedTrainingBots: string[] = [];

  for (const bot of AI_CRAWLER_AGENTS) {
    const specific = rulesByAgent.get(bot.userAgent.toLowerCase());
    const effective = specific ?? wildcard;
    if (effective?.pattern) {
      if (bot.role === "search") patternedSearchBots.push(bot.userAgent);
      continue;
    }
    const isBlocked = Boolean(effective && effective.disallowRoot && !effective.allowRoot);
    if (isBlocked) {
      if (bot.role === "training") blockedTrainingBots.push(bot.userAgent);
      else if (bot.role === "search") blockedSearchBots.push(bot.userAgent);
      else if (bot.role === "user-agent") blockedUserFetches.push(bot.userAgent);
      else googleExtendedDisallowed = true;
    }
  }

  const warnings: string[] = [];
  if (patternedSearchBots.length) {
    warnings.push(`The audit skips patterns such as /* and /$. Check the rules for ${patternedSearchBots.join(", ")} against the exact URL.`);
  }
  if (blockedSearchBots.length > 0) {
    warnings.push(
      `Search crawlers with a rule against fetching / include ${blockedSearchBots.join(", ")}. Look for an exception that covers your guide.`,
    );
  }
  if (blockedUserFetches.length) {
    warnings.push(`User requests have a separate rule for ${blockedUserFetches.join(", ")}. Providers handle these requests differently.`);
  }
  if (googleExtendedDisallowed) {
    warnings.push("Google-Extended restricts some uses of crawled content. Google Search indexing has separate controls.");
  }
  if (!hasSitemap) {
    warnings.push("No sitemap URL found. You can add one to help crawlers find public pages.");
  }

  return {
    blockedSearchBots,
    patternedSearchBots,
    blockedUserFetches,
    googleExtendedDisallowed,
    blockedTrainingBots,
    hasSitemap,
    warnings,
  };
}

export interface ToolFaqItem {
  readonly question: string;
  readonly answer: string;
}

export interface ToolPageSpec extends ToolNavItem {
  readonly eyebrow: string;
  readonly lead: string;
  readonly faqs: readonly ToolFaqItem[];
}

const hybrid = { client: 1184 + 32, server: 1088 + 32 };
const ed = { key: 32, signature: 64 };
const ml = { key: 1952, signature: 3309 };

// These numbers describe distinct fields. TLS and X-Wing have different protocols.
export const PQC_ALGORITHM_SPECS = [
  { name: "X25519", standard: "RFC 7748", left: 32, right: 32, notes: "Two public keys" },
  { name: "X25519MLKEM768", standard: "RFC 10024", left: hybrid.client, right: hybrid.server, notes: "Client and server key shares" },
  { name: "X-Wing", standard: "CFRG draft", left: 1216, right: 1120, notes: "Encapsulation key and ciphertext" },
  { name: "Ed25519", standard: "RFC 8032", left: ed.key, right: ed.signature, notes: "Public key and signature" },
  { name: "ML-DSA-65", standard: "FIPS 204", left: ml.key, right: ml.signature, notes: "Public key and signature" },
  { name: "Ed25519 and ML-DSA-65", standard: "Two independent signatures", left: ed.key + ml.key, right: ed.signature + ml.signature, notes: "Sum of keys and sum of signatures" },
] as const;

export type PqcStackProfile = "rust-rustls" | "apple-swift" | "cloudflare-web" | "multi-surface";
export type DataHorizon = "ephemeral" | "multi-year" | "long-lived";
export type FieldEncoding = "binary" | "base64" | "hex";

export interface PqcReadinessInput {
  readonly stack: PqcStackProfile;
  readonly horizon: DataHorizon;
  readonly hasRemoteTls: boolean;
  readonly hasE2eeBoxes: boolean;
  readonly hasSignedUpdates: boolean;
  readonly hasPasskeys: boolean;
  readonly boxes: number;
  readonly encoding: FieldEncoding;
}

export function buildPqcReadinessPlan(input: PqcReadinessInput) {
  const count = Number.isFinite(input.boxes) ? Math.max(1, Math.min(66, Math.trunc(input.boxes))) : 1;
  const encoded = (size: number) => input.encoding === "hex" ? size * 2
    : input.encoding === "base64" ? 4 * Math.ceil(size / 3) : size;
  const actions: string[] = [];
  if (input.hasRemoteTls || input.hasE2eeBoxes) {
    actions.push(input.horizon === "ephemeral"
      ? "Check how long copies remain in logs and backups before assuming the data expires quickly."
      : input.horizon === "long-lived"
        ? "Identify the longest-lived secrets and who can migrate old readers, including offline recovery clients."
        : "Compare the expected lifetime of the data with the time needed to update every reader.");
  }
  if (input.hasRemoteTls) {
    if (input.stack === "rust-rustls" || input.stack === "multi-surface") {
      actions.push("For Rust, check the configured key exchange groups. Test one peer that supports the hybrid group and another that offers only X25519.");
    }
    if (input.stack === "apple-swift" || input.stack === "multi-surface") {
      actions.push("For an Apple client, record the OS version and negotiated group. A TLS 1.3 minimum leaves several groups available.");
    }
    if (input.stack === "cloudflare-web" || input.stack === "multi-surface") {
      actions.push("For Cloudflare, check the client connection and any separate connection to an origin independently.");
    }
  }
  if (input.hasE2eeBoxes) {
    actions.push("The sample box uses 1,120 bytes of ciphertext, a 32-byte wrapped key, a 16-byte tag, and 12 bytes of framing. Include recovery boxes in the count. Measure the full encoded record separately.");
  }
  if (input.hasSignedUpdates) {
    actions.push("Test readers with both keys configured. Confirm what happens when either signature is missing. Count labels and separators in the final manifest.");
  }
  if (input.hasPasskeys) {
    actions.push("List the passkey algorithms your authenticators and service support. Credential registration and authentication have separate formats from release signing.");
  }
  if (!actions.length) actions.push("Select a connection, record, or credential to see what to check.");
  return {
    actions,
    clientBytes: input.hasRemoteTls ? hybrid.client : 0,
    serverBytes: input.hasRemoteTls ? hybrid.server : 0,
    boxBytes: input.hasE2eeBoxes ? count * encoded(1120 + 32 + 16 + 12) : 0,
    signatureBytes: input.hasSignedUpdates ? encoded(ed.signature) + encoded(ml.signature) : 0,
    addedBytes: input.hasSignedUpdates ? encoded(ml.signature) : 0,
  };
}

export const TOOL_PAGES: readonly ToolPageSpec[] = [
  {
    ...TOOL_NAV_ITEMS[0]!,
    eyebrow: "Token economics · Interactive calculator",
    lead: "Estimate the API cost of a coding session. Set the share of input read from cache, written to cache, or sent fresh. Compare the monthly estimate with your own fee.",
    faqs: [
      {
        question: "How do I compare a Claude subscription with the API?",
        answer:
          "Enter your monthly fee and use counts from the same billing period. Include extra usage charges. If you have several models, estimate each separately and add their API costs before comparing the total with the fee.",
      },
      {
        question: "Why can two calls with the same token count have different prices?",
        answer:
          "For Opus 5.5, 100,000 fresh input tokens and 1,000 output tokens cost $0.420 at the rates below. Reading 90% of the input from cache and writing 5% brings that example to $0.083. The remaining 5% is fresh.",
      },
      {
        question: "Can the calculator tell me which subscription will cover my workload?",
        answer:
          "It estimates API cost. A provider can limit a particular model or time window even if that estimate is below your monthly fee. Check the window that interrupted your work before changing plans.",
      },
      {
        question: "How can I measure my actual local Claude Code, Codex, and Antigravity token spend?",
        answer:
          "With the packaged Vapor CLI, run vapor trail sync, then vapor trail status. Trail reports how many metered calls it priced. The default sync leaves out prompt text for new exchanges. Earlier imports can retain it.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[1]!,
    eyebrow: "Context engineering · Interactive estimator",
    lead: "How much input would the same request need with a tool server or a CLI skill? Vary the share of schemas the client sends. The starting values illustrate a workload. They are independent of any particular server or release.",
    faqs: [
      {
        question: "Do all MCP clients send every schema on every request?",
        answer:
          "No. Some clients discover tools on demand. Check what your client sends before counting a server. A cached definition can take up context space while costing less than fresh input.",
      },
      {
        question: "When do deferred tools change the result?",
        answer:
          "Select all five groups and set tool use to 35%. At 0% schema tokens, MCP averages 728 input tokens per request and the CLI skill averages 752.9. They break even at about 25 schema tokens per request. Move the slider to 1% to see the cost difference reverse.",
      },
      {
        question: "When should I use a SKILL.md CLI skill instead of an MCP server?",
        answer:
          "Try a CLI when your client has a shell and you can return the result in a few lines. An MCP server can be a better fit when the client discovers tools on demand or lacks shell access. Compare the same operation both ways.",
      },
      {
        question: "How do I scope MCP servers per repository in Codex CLI and Claude Code?",
        answer:
          "Claude Code supports a project .mcp.json. Codex can load .codex/config.toml from a trusted project. Run claude mcp list or codex mcp list there. Check which definitions reach the model.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[2]!,
    eyebrow: "Context engineering · Local browser-only auditor",
    lead: "Compare the estimated size of two drafts and look for commands, local paths, and client-specific instructions. This calculation runs in your browser. Use a sample without secrets.",
    faqs: [
      {
        question: "What is the difference between CLAUDE.md and AGENTS.md?",
        answer:
          "Check the effective project settings. Codex looks for AGENTS.md and directory overrides. Claude Code can read AGENTS.md directly or import it from CLAUDE.md. Verify loaded files in /memory.",
      },
      {
        question: "How large should a root CLAUDE.md or AGENTS.md file be?",
        answer:
          "Put rules that apply throughout the project at the root. Move release steps or an individual package’s test setup closer to that work. The token count here is an estimate for comparing two drafts.",
      },
      {
        question: "Does this auditor upload my private CLAUDE.md or AGENTS.md text?",
        answer:
          "The auditor checks the text locally in this tab. Keep personal information and credentials out of examples, screenshots, and clipboard history.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[3]!,
    eyebrow: "Subscription planning",
    lead: "How much of your busiest five hours could your subscriptions cover? Enter the turns you expect to use on each subscription. The starting numbers illustrate a workload. Providers measure usage in different ways.",
    faqs: [
      {
        question: "What counts as a turn?",
        answer:
          "Count a request and its response as one turn, including the tool calls it takes to answer. Use the same definition for demand and capacity. Compare work of similar size on the same model.",
      },
      {
        question: "Where do I get an estimate for each subscription?",
        answer:
          "Start with a recent stretch of similar work. Look at completed turns and the change in the provider’s meter. For example, if 10 comparable turns used a quarter of a window, half a window might cover 20. Check the weekly limit too. Enter zero for a subscription you can’t use for this work.",
      },
      {
        question: "How should I count a reset?",
        answer:
          "Only add work a reset could cover before this busy period ends. Leave the extra turns at zero if the timing or eligibility is uncertain. The calculator doesn’t request a reset or contact a provider.",
      },
      {
        question: "Will two subscriptions cover twice as much work?",
        answer:
          "Only if you can split the work across both and each has capacity. A project that needs one specific client might have to wait even while another subscription sits idle.",
      },
      {
        question: "How does Vapor handle a session that reaches a limit?",
        answer:
          "At a supported usage limit, Vapor can switch to another eligible harness in the same pane. It can try a banked Codex reset first. If Gemini hits a limit in Antigravity, Vapor can try one turn on Claude Opus when both windows for the Claude and GPT group have room.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[4]!,
    eyebrow: "Command permissions",
    lead: "Choose which commands Claude Code should ask about. Set the Codex sandbox separately and review its approval policy before starting an agent.",
    faqs: [
      {
        question: "Can I paste the same policy into both clients?",
        answer: "Each client enforces its own settings. The generated Codex configuration selects a read-only sandbox unless you choose workspace writes. Changing a Claude Code rule has no effect on Codex.",
      },
      {
        question: "What happens if I clear a Claude Code option?",
        answer: "Clearing a box removes its review request from this draft. Other rules and your session’s permission mode can affect the outcome. Check the effective rules in /permissions.",
      },
      {
        question: "Does a deny rule keep a credential out of every process?",
        answer: "No. A file rule applies to the matching tool. A test runner, plugin, or shell can have other access. For unfamiliar projects use a disposable environment without valuable credentials.",
      },
      {
        question: "How should I test a new policy?",
        answer: "Start with a trusted sample checkout and a supervised session. Check the active settings, run one intended command, then inspect the output. If the command fails, identify the operation that was refused before broadening the policy.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[5]!,
    eyebrow: "Rex dispatch",
    lead: "Try a prompt and see which client and Rex window the first matching rule selects. Change a provider, then copy the corresponding routing.toml. The preview runs in this browser.",
    faqs: [
      {
        question: "Does a rule apply to a session I open with vapor codex?",
        answer: "These rules apply to vapor dispatch. Starting a client directly in your terminal skips Rex placement. On a dispatch, an explicit --provider wins over a rule or plugin. This preview assumes you left that flag out.",
      },
      {
        question: "Why did my review prompt go to the planning window?",
        answer: "Vapor tests rules in file order. If a prompt contains both [review] and [plan], the planning rule in this file wins, even when [review] appears first in the sentence. Put the higher priority rule first or use a single tag.",
      },
      {
        question: "What if my host ignores the file?",
        answer: "The daemon reads ~/.config/vapor/routing.toml on the host. Check the rule count with GET /v1/routing. An invalid policy falls back to defaults with a warning. A route_dispatch plugin can also change the result.",
      },
      {
        question: "Can I switch plans at 90% usage or require an independent reviewer here?",
        answer: "This file controls dispatch placement. Subscription selection and quota handoffs follow separate rules. Enforce required reviews in your repository settings.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[6]!,
    eyebrow: "Client setup",
    lead: "Generate setup commands for a fresh Mac or a Linux host with a systemd user session. Choose your clients and plan separate sign-ins. Review each step before running it.",
    faqs: [
      {
        question: "How can I avoid npm EACCES errors without using sudo?",
        answer:
          "The script uses Anthropic’s installer for Claude Code. For Codex, it runs `npm install --prefix ~/.local -g @openai/codex`. That puts `codex` in `~/.local/bin`. Keep that directory on your `PATH` when you open another terminal.",
      },
      {
        question: "How do I update Claude Code, Codex CLI, and Vapor to the latest release?",
        answer:
          "Use `claude update` for the native version of Claude Code. For Codex, run `npm install --prefix ~/.local -g @openai/codex@latest` if you installed it with this script. Run `vapor update` to update Vapor and its matching Trail companion.",
      },
      {
        question: "How do I use two Claude or Codex subscriptions on the same machine?",
        answer:
          "Use `vapor harness import` for your default sign-ins. Give the second sign-in its own directory with `CLAUDE_CONFIG_DIR` or `CODEX_HOME`. Sign in there, then register that directory with `vapor harness add` and `--config-dir`. Antigravity keeps one active login per host.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[7]!,
    eyebrow: "Context size and price tiers",
    lead: "Model how instructions, tool schemas, and file reads change the size of a request. Compare a growing conversation with periodic summaries. The estimate covers the main conversation only.",
    faqs: [
      {
        question: "Does crossing 200,000 tokens always change the price?",
        answer:
          "No. In the rate table used here, GPT-6.2 Sol and Astra charge twice the input and cache rates and 1.5 times the output rate above 272,000 input tokens. For the other models, 200,000 is a reference size for planning summaries.",
      },
      {
        question: "Where do the reasoning multipliers come from?",
        answer:
          "They are scenario inputs. Each option multiplies the number of output tokens in the simulation. Actual usage depends on the model and the work you give it.",
      },
      {
        question: "Should I run /compact or delegate searches to subagents?",
        answer:
          "Summarize when old file reads crowd out recent decisions. A separate search can keep a large log out of the parent session. Count the cost of the other session as well before comparing totals.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[8]!,
    eyebrow: "Transcript privacy",
    lead: "The tool masks some credential and home directory patterns. In the sample, the username disappears and the project name stays. Remove sensitive details before pasting an excerpt, then review every line of the Markdown before sharing.",
    faqs: [
      {
        question: "Where is my Claude Code history?",
        answer:
          "By default, Claude Code saves local sessions as JSONL under ~/.claude/projects/. Each line is a JSON record. Copy only the message lines you need. To export the open conversation, use /export with a new filename in Claude Code. Choose Plain text here for an excerpt from that file.",
      },
      {
        question: "How do I find a conversation in Codex?",
        answer:
          "Run codex resume in the project directory and select a saved chat. For a few lines from the screen, choose Plain text. If you have a JSONL excerpt, the Codex sample shows the response_item records that carry user and assistant messages.",
      },
      {
        question: "What does the Markdown leave out?",
        answer:
          "In JSONL mode the tool skips unreadable lines, tool results, and records marked as setup or summaries. It can keep the text of a message and omit an image. Check for instructions labeled as user messages. In Plain text mode the entire excerpt goes into the draft, including any pasted logs, after pattern masking.",
      },
      {
        question: "How do the token counts work?",
        answer:
          "Each nonempty JSONL line counts as one record. The tool looks for usage or message.usage. On a Codex response_item message, it also checks payload.usage. It skips invalid counts and lines with more than one usage report. A count can survive even when the text is omitted. Missing input or output makes a count partial. Repeating a line can count a call twice.",
      },
      {
        question: "How can I check the Claude Code sample?",
        answer:
          "The second record reports 1,840 fresh input tokens, 96,400 cache reads, and 4,200 cache writes. Together they make 102,440 input tokens. The 1,420 output tokens count separately.",
      },
      {
        question: "Does the tool send a transcript to Vapor?",
        answer:
          "The parser works in this tab. It doesn’t submit the excerpt. If a colleague only needs a token count, share that number and leave the conversation on your machine.",
      },
      {
        question: "Which details might survive the filter?",
        answer:
          "Customer data, project names, signed links, and credentials in unfamiliar formats can survive. For example, replacing the home directory in ~/work/customer/orders.ts leaves the customer name in the path. Replace it with a made-up example or omit the line.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[9]!,
    eyebrow: "Search and documentation",
    lead: "A public guide can appear in search even if its publisher declines model training. Set each rule below, then paste a robots.txt file to check for literal rules at the root of the site. The audit reads pasted text only.",
    faqs: [
      {
        question: "Can I allow Claude search and decline model training?",
        answer:
          "To let Claude find public guides in search, allow Claude-SearchBot. To decline collection for training, disallow ClaudeBot. A third agent, Claude-User, fetches pages at a reader’s request. Review all three groups when changing a rule.",
      },
      {
        question: "What changes if I disallow ChatGPT-User?",
        answer:
          "OpenAI says robots.txt rules may not apply to requests initiated by a person. OAI-SearchBot controls automatic crawling for ChatGPT search. GPTBot covers training. A search rule cannot guarantee a citation. Require a sign-in for private pages.",
      },
      {
        question: "Why does Google-Extended have its own switch?",
        answer:
          "It is a product token. Google uses it to control some training and grounding outside Search. Grounding lets a model refer to a page when it answers a question. This setting leaves Google Search indexing and ranking unchanged.",
      },
      {
        question: "What can this audit tell me about a guide under /docs/?",
        answer:
          "It checks literal slash rules in each named group, falling back to the wildcard group. A longer rule such as Allow: /docs/ can change the result for the guide. Check that URL separately, including any pattern rules and redirects.",
      },
      {
        question: "How much smaller is a Markdown guide?",
        answer:
          "Count the bytes in both responses with curl and wc -c. For example, a 24,000-byte HTML response and a 6,000-byte Markdown response differ by 18,000 bytes, or 75% of the HTML size. That measures body bytes before compression. Token counts depend on the text the client keeps and the tokenizer it uses.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[10]!,
    eyebrow: "Cryptography",
    lead: "Count the bytes in a hybrid TLS key share, a set of sample device boxes, or a pair of release signatures. Compare binary fields with padded Base64 and hex.",
    faqs: [
      {
        question: "Does a 1,216-byte key share determine the size of a TLS handshake?",
        answer: "It gives the size of one field. The complete ClientHello also carries other fields and extensions. Packet counts depend on the connection and transport.",
      },
      {
        question: "Why does encoding each box separately matter?",
        answer: "Base64 writes four characters for every three bytes, rounding up for each field. Four separately encoded 1,180-byte boxes use 6,304 characters. Encoding a single combined block of 4,720 bytes uses 6,296.",
      },
      {
        question: "What does the calculator leave out?",
        answer: "It omits labels, separators, certificates, recipient identifiers, and other record fields outside the stated example. It cannot determine which keys a client trusts or what a deployed connection negotiated.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[11]!,
    eyebrow: "Visual linting",
    lead: "Does your button label meet the WCAG contrast minimum? Pick two colors for a preview and a contrast ratio. To check a whole theme, paste your CSS below and export a Node test.",
    faqs: [
      {
        question: "Why does 4.499:1 fall short?",
        answer:
          "WCAG compares the ratio before rounding. On white, #01819b gives about 4.55:1. Change the green channel from 129 to 130 to get #01829b. That gives about 4.499:1. Both colors meet the AA minimum for large text. Only the first meets it for normal text.",
      },
      {
        question: "Which WCAG ratio applies to my text?",
        answer:
          "WCAG 2.1 and 2.2 set AA minimums of 4.5:1 for normal text and 3:1 for large text under criterion 1.4.3, with exceptions such as logotypes. At AAA, criterion 1.4.6 sets the minimums at 7:1 and 4.5:1 respectively. Large means at least 18 points, or 14 points in bold. Compare the unrounded value with the threshold in each theme.",
      },
      {
        question: "Why does the five-palette sample report a failure?",
        answer:
          "In Paper’s dark mode, the rust text on its tint reaches 4.94:1 but scores −44.3 Lc. Its magnitude falls short of the additional 45 Lc target. In the sample CSS, change #f2784b to #f77c50. The pair reaches 5.16:1 and −46.4 Lc. All 110 pairs meet the default targets after that edit.",
      },
      {
        question: "Why do the WCAG and APCA results differ?",
        answer:
          "Swapping the two colors leaves the WCAG ratio unchanged. The APCA score depends on which color is the text. Light text on a dark background gives a negative score. The tool compares the absolute value with the target you select. That extra target is a project choice, separate from WCAG conformance.",
      },
      {
        question: "What should I check in the browser?",
        answer:
          "Inspect the computed fill of an SVG label, the surface behind it, and any opacity or overlay. The calculator reads a subset of CSS variables and color expressions. It can’t reproduce a page’s full cascade, photos, gradients, or stacking order.",
      },
    ],
  },
];

export function getToolBySlug(slug: string): ToolPageSpec | undefined {
  return TOOL_PAGES.find((t) => t.slug === slug);
}

export const TOOL_DIRECTORY_TITLE = "Tools for coding agents";
export const TOOL_DIRECTORY_LEAD =
  "Estimate token costs and quota use. Check project files, routing rules, and color contrast.";

export function renderToolsIndexMarkdown(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  return [
    "# " + TOOL_DIRECTORY_TITLE,
    "",
    "> " + TOOL_DIRECTORY_LEAD,
    "",
    `- Canonical URL: ${base}/tools`,
    `- Markdown URL: ${base}/tools.md`,
    `- LLM Index: ${base}/llms.txt`,
    "",
    "---",
    "",
    "## Choose a tool",
    "",
    ...TOOL_PAGES.map(
      (t) =>
        `### [${t.title}](${base}${t.path})\n\n${t.description}\n\n[Read the Markdown reference](${base}${t.mdPath})\n`,
    ),
  ].join("\n");
}

export function renderToolMarkdown(tool: ToolPageSpec, origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const header = [
    `# ${tool.title}`,
    "",
    `> ${tool.description}`,
    "",
    `- Category: ${tool.category}`,
    `- Canonical URL: ${base}${tool.path}`,
    `- Markdown URL: ${base}${tool.mdPath}`,
    "",
    "---",
    "",
    tool.lead,
    "",
  ];

  if (tool.slug === "agent-cost-calculator") {
    const preset = COST_PRESETS[1]!;
    const sample = computeAgentCostEstimate({
      modelId: "claude-opus-5-5",
      ...preset,
    });
    const writePct = sample.cacheWriteShare * 100;
    const whole = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 0 });
    header.push(
      "## Reference model cache-tier pricing (USD per 1M tokens)",
      "",
      "Use the [Vapor Trail rate table](https://github.com/vaportown/vapor-trail/blob/v0.6.10/data/rates.json) from December 13, 2026. The calculator counts unpriced cache writes as fresh input. Compare with the provider’s current rate before budgeting.",
      "",
      "| Model | Client | Fresh input | Cache read | Cache write | Output | Context pricing |",
      "| --- | --- | ---: | ---: | ---: | ---: | --- |",
      ...AGENT_RATE_MODELS.map(
        (m) =>
          `| \`${m.id}\` | ${m.harness} | $${m.freshInputPerM.toFixed(2)} | $${m.cacheReadPerM.toFixed(2)} | ${m.cacheWritePerM === null ? "Unlisted" : "$" + m.cacheWritePerM.toFixed(2)} | $${m.outputPerM.toFixed(2)} | ${rateTierLabel(m)} |`,
      ),
      "",
      "## Subscription benchmark from December 3, 2026",
      "",
      "The [Trail benchmark](https://github.com/vaportown/vapor-trail/blob/v0.6.6/data/benchmarks.json) projects a month at full utilization for the study’s coding traffic. The same plan gives different estimates for different models. Your usage and quota can differ.",
      "",
      "| Plan | Model | Monthly fee in study | Estimated monthly API value |",
      "| --- | --- | ---: | ---: |",
      ...TRAIL_BENCHMARKS.map(
        (p) => `| ${p.plan} | ${p.model} | $${p.fee} | $${p.api.toLocaleString("en-US")} |`,
      ),
      "",
      "## Sample month with one coding agent",
      "",
      `At ${preset.turnsPerDay} turns per day over ${preset.activeDaysPerMonth} workdays, ${sample.model.label} handles ${whole(sample.totalMonthlyTurns)} turns.`,
      "",
      `Each turn uses ${whole(preset.contextTokensPerTurn)} input tokens and ${whole(preset.outputTokensPerTurn)} output tokens. The model reads ${preset.cacheHitPct}% of the input from cache, writes ${writePct}% to cache, and treats ${100 - preset.cacheHitPct - writePct}% as fresh input.`,
      "",
      `One turn costs $${sample.warmTurnUsd.toFixed(2)} with all input cached or $${sample.coldTurnUsd.toFixed(2)} with all input fresh.`,
      "",
      `The monthly API estimate is **$${whole(sample.monthlyApiCachedUsd)}** with the example cache mix and **$${whole(sample.monthlyApiUncachedUsd)}** without caching.`,
      "",
      "## Measure one month of usage with Vapor Trail",
      "",
      "The [Vapor CLI](/download) includes Vapor Trail. Check how many calls Trail priced and list the quota meters.",
      "",
      "```sh",
      TRAIL_PAYER_LOOKUP,
      "```",
      "",
      TRAIL_PAYER_STEP,
      "",
      "Enter a complete UTC month and the fee you paid in dollars. Compare `priced_calls` with `calls` to see how much of the month Trail could price.",
      "",
      "```sh",
      TRAIL_FEE_EXAMPLE,
      "```",
      "",
    );
  } else if (tool.slug === "mcp-vs-cli-token-estimator") {
    const sampleMcp = computeMcpVsCliEstimate({
      enabledServerIds: MCP_SERVER_PROFILES.map((s) => s.id),
      turnsPerDay: 120,
      activeDaysPerMonth: 22,
      toolUseTurnRatioPct: 35,
      modelId: "claude-opus-5-5",
      cacheHitPct: 95,
    });
    header.push(
      "## Sample inputs for MCP and CLI skills",
      "",
      "The example sends all schemas on every turn. On 35% of turns it uses one tool, with an equal chance of choosing each category. The CLI estimate includes one 850-token skill body on those turns plus the command output.",
      "",
      "With deferred tools, count the definitions your client sends. For example, one 500-token definition sent on 10 of 100 turns contributes 5,000 tokens. Sending it every turn contributes 50,000. Count discovery, instructions, and results separately.",
      "",
      "| Category | Raw MCP tools | MCP schema tokens / turn | CLI example | Skill metadata tokens | MCP result tokens | CLI output tokens |",
      "| --- | ---: | ---: | --- | ---: | ---: | ---: |",
      ...MCP_SERVER_PROFILES.map(
        (s) =>
          `| ${s.name} | ${s.toolCount} | ${s.mcpSchemaTokens.toLocaleString("en-US")} tok | \`${s.cliAlternativeName}\` | ${s.skillFrontmatterTokens} | ${s.avgMcpResultTokensPerTurn} | ${s.avgCliOutputTokensPerTurn} |`,
      ),
      "",
      "## Example with five servers and 120 daily requests over 22 workdays",
      "",
      `- **Upfront schemas per turn:** ${sampleMcp.mcpFixedSchemaTokensPerTurn.toLocaleString("en-US")} tokens (${sampleMcp.contextPctOf200kWindow.toFixed(1)}% of a 200K context window) across ${sampleMcp.totalMcpTools} tool schemas`,
      `- **Skill descriptions:** ${sampleMcp.cliFixedFrontmatterTokensPerTurn} tokens/turn`,
      `- **Monthly tool context volume:** ${sampleMcp.mcpMonthlyTokensM.toFixed(1)}M tokens (MCP) vs. ${sampleMcp.cliMonthlyTokensM.toFixed(1)}M tokens (CLI skills), a difference of ${(sampleMcp.mcpMonthlyTokensM - sampleMcp.cliMonthlyTokensM).toFixed(1)}M tokens`,
      "",
    );
  } else if (tool.slug === "agents-md-token-auditor") {
    const leanAudit = auditAgentsMarkdown({
      content: AGENTS_MD_PRESETS[0]!.content,
      turnsPerDay: 180,
      activeDaysPerMonth: 22,
      modelId: "claude-opus-5-5",
      cacheHitPct: 95,
    });
    const bloatedAudit = auditAgentsMarkdown({
      content: AGENTS_MD_PRESETS[1]!.content,
      turnsPerDay: 180,
      activeDaysPerMonth: 22,
      modelId: "claude-opus-5-5",
      cacheHitPct: 95,
    });
    header.push(
      "## Compare two sample files",
      "",
      "This example estimates size from characters, words, and code symbols. It assumes the client includes the file on each of 180 daily turns for 22 workdays. Check actual usage before projecting costs.",
      "",
      `- Short AGENTS.md example, about ${leanAudit.estimatedTokens} tokens per turn (${leanAudit.monthlyTokensM.toFixed(2)}M per month).`,
      `- Longer CLAUDE.md example, about ${bloatedAudit.estimatedTokens} tokens per turn (${bloatedAudit.monthlyTokensM.toFixed(2)}M per month).`,
      "",
      "## Check which files loaded",
      "",
      `In Claude Code, inspect \`/memory\` before [adding an import](${base}/docs/portable-agents-md-and-claude-md). If the project needs it, add \`@AGENTS.md\` to the CLAUDE.md file next to AGENTS.md, preserving any client-specific rules.`,
      "",
    );
  } else if (tool.slug === "subscription-pool-planner") {
    const { plan, turnsPerSubscription, ...workload } = SUBSCRIPTION_POOL_DEFAULTS;
    const example = computeSubscriptionPoolEstimate({
      ...workload,
      availableTurns: plan.clients.map(() => turnsPerSubscription),
      monthlyFeeUsd: plan.exampleFeeUsd,
    });
    header.push(
      "## Workload example",
      "",
      `The ${plan.label} example uses ${workload.parallelPanes} panes at ${workload.turnsPerPaneHour} turns per hour. They need ${example.peakTurns} turns in five hours. Two subscriptions with ${turnsPerSubscription} usable turns each cover ${example.coveragePct}% of that demand. The remaining ${example.shortfall} turns need to wait or move. These inputs describe a sample workload, independent of any plan limit.`,
      "",
      `At ${workload.activeHoursPerDay} hours a day for ${workload.daysPerMonth} days, the same pace implies ${example.monthlyTurns.toLocaleString("en-US")} turns. At the [sample retry’s](${base}/blog/agent-tracing-tools) ${workload.centsPerTurn} cents per turn, completing all that work at API rates would cost $${example.apiValueUsd.toFixed(2)}. Compare it with your total monthly fee. This calculation assumes every planned turn runs.`,
      "",
      "## Starting fees by subscription",
      "",
      PLAN_FEE_NOTE,
      "",
      "| Example | Monthly fee (USD) |",
      "| --- | ---: |",
      ...SUBSCRIPTION_POOL_PORTFOLIOS.map((p) => `| ${p.label} | $${p.exampleFeeUsd} |`),
      "",
      "Check current prices for [Claude](https://claude.com/pricing), [ChatGPT Pro](https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers), and [Google AI](https://gemini.google/subscriptions/).",
      "",
      "## Try another month",
      "",
      "- Count a subscription once across all its panes. Include only work that could use that subscription.",
      "- Multiply panes by turns per hour and the smaller of five or your active hours. Subtract the usable turns on each subscription and any extra turns available before the period ends.",
      "- For monthly API value, multiply panes by turns per hour, hours per day, workdays, and cents per turn. Divide by 100 to get dollars.",
      "",
    );
  } else if (tool.slug === "agent-sandbox-policy-builder") {
    const samplePolicy = buildAgentSandboxPolicy(SANDBOX_DEFAULTS);
    header.push(
      "## Prepare a worktree if needed",
      "",
      "Confirm the starting commit and choose unused branch and directory names. Stop on error. Check the branch before starting a client.",
      "",
      "```sh",
      samplePolicy.worktreeSnippet,
      "```",
      "",
      "## Review the Claude Code draft",
      "",
      "The default selection asks about two Git commands. Review the [Claude Code permission rules](https://code.claude.com/docs/en/permissions) before merging the draft into `.claude/settings.json` in the intended checkout.",
      "",
      "```json",
      samplePolicy.claudeSettingsJson,
      "```",
      "",
      "For a supervised Claude Code session, run this command in the intended checkout.",
      "",
      "```sh",
      SUPERVISED_CLAUDE_COMMAND,
      "```",
      "",
      "## Start Codex separately",
      "",
      "The [Codex sandbox and approval settings](https://developers.openai.com/codex/cli/reference/) apply independently. This example starts a supervised session in the current checkout.",
      "",
      "```sh",
      samplePolicy.codexCommand,
      "```",
      "",
    );
  } else if (tool.slug === "routing-toml-simulator") {
    const sampleRoute = simulateRoutingConfig({
      assignments: {}, defaultProvider: "claude", maxPanes: 4, prompt: DISPATCH_EXAMPLE,
    });
    header.push(
      "## Try a tagged prompt",
      "",
      `For the prompt “${DISPATCH_EXAMPLE}”, the first matching rule selects the ${sampleRoute.window} window and Claude Code. Add [plan] anywhere and the planning rule wins. [Check the file on the host](${base}/docs/rex-task-dispatch#programmable-routing) after saving.`,
      "",
      "## Example for `~/.config/vapor/routing.toml`",
      "",
      "```toml",
      sampleRoute.routingToml,
      "```",
      "",
    );
  } else if (tool.slug === "coding-agent-workstation-bootstrap") {
    const sampleBoot = buildWorkstationBootstrap({
      platform: "macos-arm64",
      harnesses: ["claude", "codex", "agy"],
      seatsPerHarness: 2,
      includeVaporBrowser: true,
      includeVaporTrail: true,
    });
    header.push(
      "## Two Claude sign-ins, two Codex sign-ins, and one Antigravity login on a Mac",
      "",
      "Start on a new Apple silicon Mac with npm installed. Save the script as `setup.sh`. Review the installers. The script stops if a folder for an extra sign-in exists. Run `sh setup.sh` and finish each sign-in when prompted. If a step fails, check what succeeded before retrying.",
      "",
      "```sh",
      sampleBoot.installScript,
      "```",
      "",
    );
  } else if (tool.slug === "context-window-and-compaction-simulator") {
    const sampleSim = simulateContextCompaction({
      modelId: "claude-opus-5-5",
      rootAgentsMdTokens: 900,
      mcpSchemaTokens: 12_000,
      turnGrowthTokens: 9_500,
      baseOutputTokens: 2_200,
      thinkingEffort: "high",
      strategy: "subagent-forks",
      sessionTurns: 30,
    });
    header.push(
      "## Example with 30 turns of Opus 5.5",
      "",
      "Start with 900 instruction tokens, 12,000 schema tokens, and 4,000 tokens of history. Price 7,040 output tokens per request (3.2 × 2,200). Assume 9,500 tokens of new context per turn, or 42% of that growth with separate searches. The estimate excludes the cost of the searches and of generating summaries.",
      "",
      `- **First higher price tier in an unbounded thread:** ${sampleSim.cliffTurnUnbounded ?? "none"} ($${sampleSim.unboundedSessionUsd.toFixed(2)} session cost)`,
      `- **With separate searches** the main conversation peaks at ${sampleSim.peakContextTokens.toLocaleString("en-US")} tokens. It needs ${sampleSim.compactCount} summaries and costs an estimated $${sampleSim.sessionUsd.toFixed(2)}.`,
      "",
    );
  } else if (tool.slug === "agent-transcript-markdown-scrubber") {
    const sampleScrub = scrubTranscriptToMarkdown(TRANSCRIPT_SAMPLE_JSONL);
    header.push(
      "## Claude Code sample",
      "",
      "```markdown",
      sampleScrub.markdown,
      "```",
      "",
      "## Codex sample",
      "",
      "The middle record is a tool result. Look for the two messages in the draft.",
      "",
      "```text",
      CODEX_SAMPLE_JSONL,
      "```",
      "",
      "```markdown",
      scrubTranscriptToMarkdown(CODEX_SAMPLE_JSONL).markdown,
      "```",
      "",
      "## Find a conversation",
      "",
      ...TRANSCRIPT_GUIDES.map(({ label, url }) => `- [${label}](${url})`),
      `- [Compare tracing tools](${base}/blog/agent-tracing-tools)`,
      "",
    );
  } else if (tool.slug === "llms-txt-and-ai-crawler-validator") {
    const samplePolicy = buildAiCrawlerPolicy({
      siteOrigin: "https://vapor.town",
      siteName: "Vapor",
      siteSummary:
        "Run coding agents on macOS and Linux.",
      allowTrainingBots: false,
      allowGoogleExtended: false,
      allowModelInput: true,
      allowSearchBots: true,
      allowUserFetchBots: true,
      privateDisallowPaths: ["/api/", "/auth/"],
      docsPaths: ["/docs/getting-started.md", "/models.md", "/templates.md"],
    });
    header.push(
      "## What each rule controls",
      "",
      "| Token | Provider | Role | Purpose |",
      "| --- | --- | --- | --- |",
      ...AI_CRAWLER_AGENTS.map(
        (b) => `| \`${b.userAgent}\` | ${b.vendor} | ${b.role} | ${b.summary} |`,
      ),
      "",
      "## Example rules for public documentation",
      "",
      "```txt",
      `# Example response header: ${samplePolicy.contentSignalHeader}`,
      samplePolicy.robotsTxt,
      "```",
      "",
      "## Example llms.txt",
      "",
      "```md",
      samplePolicy.llmsTxt,
      "```",
      "",
      ...CRAWLER_SOURCES.map(([label, url]) => `- [${label}](${url})`),
      "",
    );
  } else if (tool.slug === "post-quantum-readiness-calculator") {
    const samplePlan = buildPqcReadinessPlan({
      boxes: 4,
      encoding: "base64",
      stack: "multi-surface",
      horizon: "multi-year",
      hasRemoteTls: true,
      hasE2eeBoxes: true,
      hasSignedUpdates: true,
      hasPasskeys: true,
    });
    header.push(
      "## Binary field sizes before encoding",
      "",
      "| Algorithm | Reference | First field | Second field | What the two numbers measure |",
      "| --- | --- | --- | --- | --- |",
      ...PQC_ALGORITHM_SPECS.map(
        (a) =>
          `| ${a.name} | ${a.standard} | ${a.left} B | ${a.right} B | ${a.notes} |`,
      ),
      "",
      "For the [implementation and sources](/blog/post-quantum-readiness), see the article on Rust, Swift, and Cloudflare.",
      "",
      "## Four device boxes and two signatures",
      "",
      `Encoding each field separately with padded Base64 gives ${samplePlan.boxBytes} bytes for four sample boxes and ${samplePlan.signatureBytes} bytes for the two signatures. TLS sends binary shares regardless of the application encoding.`,
      "",
      ...samplePlan.actions.map((act) => `- ${act}`),
      "",
    );
  } else if (tool.slug === "theme-contrast-checker") {
    const gray = COLOR_PAIR_PRESETS[2];
    const samples = [...COLOR_PAIR_PRESETS, { text: gray.background, background: gray.text }];
    const vaporPreset = THEME_CONTRAST_PRESETS[0]!;
    const audit = evaluateThemeContrast({
      css: vaporPreset.css,
      pairs: vaporPreset.pairs,
      minWcag: 4.5,
      minApca: 45,
    });
    const modeSummaryLines: string[] = [];
    for (const palette of audit.palettes) {
      for (const polarity of audit.polarities) {
        const subset = audit.rows.filter(
          (r) => r.palette === palette && r.polarity === polarity,
        );
        const minWcagRow = subset.reduce((a, b) => (b.wcagRatio < a.wcagRatio ? b : a));
        const minApcaRow = subset.reduce((a, b) => (b.apcaAbs < a.apcaAbs ? b : a));
        modeSummaryLines.push(
          `| **${palette}/${polarity}** | ${subset.length} | ${formatWcagRatio(minWcagRow.wcagRatio)}:1 (${minWcagRow.label}) | ${minApcaRow.apcaLc.toFixed(1)} Lc (${minApcaRow.label}) |`,
        );
      }
    }
    const sampleTest = generateContrastNodeTest({
      palettes: audit.palettes,
      pairs: vaporPreset.pairs,
      minWcag: 4.5,
      minApca: 45,
    });
    header.push(
      "## Check two colors",
      "",
      "Try these pairs in the [color contrast checker](" + base + tool.path + "). The ratio uses relative luminance. APCA assigns a sign according to which color belongs to the text.",
      "",
      "| Text | Background | WCAG ratio | AA normal text | APCA |",
      "| --- | --- | ---: | --- | ---: |",
      ...samples.map(({ text, background }) => {
        const fg = parseSwatch(text)!;
        const bg = parseSwatch(background)!;
        const ratio = wcagContrastRatio(fg, bg);
        const grade = ratio >= 4.5 ? "Pass" : "Fail";
        return `| ${text} | ${background} | ${formatWcagRatio(ratio)}:1 | ${grade} | ${formatLc(apcaContrastLc(fg, bg))} |`;
      }),
      "",
      "Use [WCAG 2.2 AA](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) for the minimum, or [AAA](https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html) for the higher target of 7:1 for normal text and 4.5:1 for large text. With translucent text or a changing background, inspect the [colors the browser paints](" + base + "/blog/dark-mode-contrast-linting).",
      "",
      "## Example ratios for five palettes in light and dark mode",
      "",
      "| Theme mode | Evaluated pairs | Lowest WCAG 2.2 ratio | APCA score closest to zero |",
      "| --- | ---: | --- | --- |",
      ...modeSummaryLines,
      "",
      "## Repeat this calculation in Node",
      "",
      "Save this sample as `tokens.css` and the program below as `theme-contrast.test.mjs`. Run `node --test theme-contrast.test.mjs` in the same directory. The test stops at the first pair below either selected threshold.",
      "",
      "Expect a failure for `paper/dark`. The rust accent on its tint reaches 4.94:1. Its APCA score of −44.3 Lc falls short of the additional target of 45 in absolute value. Replace `#f2784b` with `#f77c50` in `tokens.css` and run the same test. All 110 pairs should pass.",
      "",
      "```css",
      vaporPreset.css,
      "```",
      "",
      "```js",
      sampleTest,
      "```",
      "",
    );
  }

  header.push(
    "## Frequently asked questions",
    "",
    ...tool.faqs.map((f) => `### ${f.question}\n\n${f.answer}\n`),
  );

  return `${header.join("\n").trimEnd()}\n`;
}
