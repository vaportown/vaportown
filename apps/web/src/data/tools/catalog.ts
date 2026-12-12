// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { TOOL_NAV_ITEMS, type ToolNavItem } from "../tool-nav";
import {
  THEME_CONTRAST_PRESETS,
  evaluateThemeContrast,
  generateContrastNodeTest,
} from "../../lib/theme-contrast";

export interface AgentRateModel {
  readonly id: string;
  readonly label: string;
  readonly vendor: "Anthropic" | "OpenAI" | "Google";
  readonly harness: string;
  /** USD per 1M fresh input tokens below longContextThresholdTokens */
  readonly freshInputPerM: number;
  /** USD per 1M cache-read input tokens */
  readonly cacheReadPerM: number;
  /** USD per 1M 5-minute cache-write tokens */
  readonly cacheWritePerM: number;
  /** USD per 1M output tokens */
  readonly outputPerM: number;
  /** Single-request input threshold above which input & cache rates double */
  readonly longContextThresholdTokens: number;
  readonly longContextMultiplier: number;
}

export interface SubscriptionPlanTier {
  readonly id: string;
  readonly planName: string;
  readonly vendor: "Anthropic" | "OpenAI" | "Google";
  readonly monthlyFeeUsd: number;
  readonly harnesses: string;
  /** Published or measured monthly API-equivalent ceiling in USD at standard rates */
  readonly estimatedMonthlyApiCeilingUsd: number;
  readonly quotaStructure: string;
}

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

/**
 * Reference model rates aligned with Vapor Trail v0.2.0
 * (`models.dev/2026-12-06/standard-text-v1`).
 */
export const AGENT_RATE_MODELS: readonly AgentRateModel[] = [
  {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5 (Claude Code deep reasoning)",
    vendor: "Anthropic",
    harness: "Claude Code",
    freshInputPerM: 4.0,
    cacheReadPerM: 0.4,
    cacheWritePerM: 5.0,
    outputPerM: 20.0,
    longContextThresholdTokens: 200_000,
    longContextMultiplier: 2.0,
  },
  {
    id: "claude-fable-5-2",
    label: "Claude Fable 5.2 (Claude Code high-throughput)",
    vendor: "Anthropic",
    harness: "Claude Code",
    freshInputPerM: 8.0,
    cacheReadPerM: 0.8,
    cacheWritePerM: 10.0,
    outputPerM: 40.0,
    longContextThresholdTokens: 200_000,
    longContextMultiplier: 2.0,
  },
  {
    id: "gpt-6.2-sol",
    label: "GPT-6.2 Sol (Codex CLI daily driver)",
    vendor: "OpenAI",
    harness: "Codex CLI",
    freshInputPerM: 2.0,
    cacheReadPerM: 0.2,
    cacheWritePerM: 2.5,
    outputPerM: 10.0,
    longContextThresholdTokens: 272_000,
    longContextMultiplier: 2.0,
  },
  {
    id: "gpt-6.2-astra",
    label: "GPT-6.2 Astra (Codex CLI heavy architecture)",
    vendor: "OpenAI",
    harness: "Codex CLI",
    freshInputPerM: 8.0,
    cacheReadPerM: 0.8,
    cacheWritePerM: 10.0,
    outputPerM: 40.0,
    longContextThresholdTokens: 272_000,
    longContextMultiplier: 2.0,
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon (Antigravity & Gemini CLI fast)",
    vendor: "Google",
    harness: "Antigravity / Gemini CLI",
    freshInputPerM: 1.5,
    cacheReadPerM: 0.15,
    cacheWritePerM: 1.875,
    outputPerM: 8.0,
    longContextThresholdTokens: 200_000,
    longContextMultiplier: 2.0,
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon (Antigravity frontier reasoning)",
    vendor: "Google",
    harness: "Antigravity / Gemini CLI",
    freshInputPerM: 4.5,
    cacheReadPerM: 0.45,
    cacheWritePerM: 5.625,
    outputPerM: 22.0,
    longContextThresholdTokens: 200_000,
    longContextMultiplier: 2.0,
  },
];

export const SUBSCRIPTION_PLAN_TIERS: readonly SubscriptionPlanTier[] = [
  {
    id: "claude-pro-20",
    planName: "Claude Pro",
    vendor: "Anthropic",
    monthlyFeeUsd: 20,
    harnesses: "Claude Code + Claude web/desktop",
    estimatedMonthlyApiCeilingUsd: 240,
    quotaStructure: "Rolling 5-hour window + weekly cap shared with web chat",
  },
  {
    id: "claude-max-100",
    planName: "Claude Max (5x)",
    vendor: "Anthropic",
    monthlyFeeUsd: 100,
    harnesses: "Claude Code + Claude web/desktop",
    estimatedMonthlyApiCeilingUsd: 2_900,
    quotaStructure: "5x Pro 5-hour window + separate model-weighted weekly cap",
  },
  {
    id: "claude-ultra-200",
    planName: "Claude Max (20x) / Ultra",
    vendor: "Anthropic",
    monthlyFeeUsd: 200,
    harnesses: "Claude Code + Claude web/desktop",
    estimatedMonthlyApiCeilingUsd: 11_726,
    quotaStructure: "$11,726 Opus 5.5 ceiling ($2,460 on Fable 5.2 0.50 weekly cap)",
  },
  {
    id: "chatgpt-plus-20",
    planName: "ChatGPT Plus",
    vendor: "OpenAI",
    monthlyFeeUsd: 20,
    harnesses: "Codex CLI + ChatGPT web/mobile",
    estimatedMonthlyApiCeilingUsd: 260,
    quotaStructure: "Shared 5-hour and weekly meter across web, mobile, and Codex CLI",
  },
  {
    id: "chatgpt-pro-200",
    planName: "ChatGPT Pro 200",
    vendor: "OpenAI",
    monthlyFeeUsd: 200,
    harnesses: "Codex CLI + Codex app + ChatGPT",
    estimatedMonthlyApiCeilingUsd: 4_484,
    quotaStructure: "$4,484 Sol ceiling ($3,538 Astra); supports banked reset claims",
  },
  {
    id: "google-ai-pro-20",
    planName: "Google AI Pro",
    vendor: "Google",
    monthlyFeeUsd: 20,
    harnesses: "Antigravity + Gemini CLI",
    estimatedMonthlyApiCeilingUsd: 310,
    quotaStructure: "Per-model rolling request and token allowance",
  },
  {
    id: "google-ai-ultra-200",
    planName: "Google AI Ultra 20x",
    vendor: "Google",
    monthlyFeeUsd: 200,
    harnesses: "Antigravity + Gemini CLI",
    estimatedMonthlyApiCeilingUsd: 10_436,
    quotaStructure: "$10,436 Neon ceiling ($3,477 Carbon); separate effort buckets",
  },
];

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
  readonly blendedTurnFuel: number;
  readonly recommendedSinglePlan: SubscriptionPlanTier;
  readonly blendedTurnUsd: number;
  readonly monthlyApiUncachedUsd: number;
  readonly totalMonthlyTurns: number;
  readonly seedTurnUsd: number;
  readonly rateMultiplier: number;
  readonly realizedMultipleOn200Plan: number;
  readonly isLongContext: boolean;
  readonly model: AgentRateModel;
  readonly monthlyCacheSavingsUsd: number;
  readonly coldTurnUsd: number;
  readonly monthlyFuel: number;
  readonly estimatedSubscriptionsNeeded: number;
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
  const maxSeed = Math.max(0, 1 - hitShare);
  const seedShare =
    hitShare === 0
      ? 0
      : Math.max(0, Math.min(maxSeed, input.cacheSeedSharePct / 100));
  const freshShare = Math.max(0, 1 - hitShare - seedShare);

  const isLongContext = ctxTokens > model.longContextThresholdTokens;
  const rateMultiplier = isLongContext ? model.longContextMultiplier : 1.0;

  const freshRate = model.freshInputPerM * rateMultiplier;
  const readRate = model.cacheReadPerM * rateMultiplier;
  const writeRate = model.cacheWritePerM * rateMultiplier;
  const outRate = model.outputPerM;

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
  const monthlyCacheSavingsUsd = Math.max(0, monthlyApiUncachedUsd - monthlyApiCachedUsd);
  const monthlyFuel = monthlyApiCachedUsd * 100;

  const vendorPlans = SUBSCRIPTION_PLAN_TIERS.filter((p) => p.vendor === model.vendor);
  const fittingPlan =
    vendorPlans.find((p) => p.estimatedMonthlyApiCeilingUsd >= monthlyApiCachedUsd) ??
    vendorPlans[vendorPlans.length - 1]!;
  const flagship200 =
    vendorPlans.find((p) => p.monthlyFeeUsd === 200) ?? fittingPlan;

  const perPlanEffectiveCeiling =
    model.id === "claude-fable-5-2"
      ? 2_460
      : model.id === "gpt-6.2-astra"
        ? 3_538
        : model.id === "gemini-4-carbon"
          ? 3_477
          : flagship200.estimatedMonthlyApiCeilingUsd;

  const estimatedSubscriptionsNeeded = Math.max(
    1,
    Math.ceil(monthlyApiCachedUsd / Math.max(1, perPlanEffectiveCeiling)),
  );
  const realizedMultipleOn200Plan =
    Math.min(monthlyApiCachedUsd, perPlanEffectiveCeiling) / 200;

  return {
    model,
    isLongContext,
    rateMultiplier,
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
    recommendedSinglePlan: fittingPlan,
    estimatedSubscriptionsNeeded,
    realizedMultipleOn200Plan,
  };
}

export interface McpServerProfile {
  readonly id: string;
  readonly name: string;
  readonly toolCount: number;
  /** Tokens injected into system/tool definitions on every turn when active via raw MCP */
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
    name: "Browser automation MCP (Playwright / Chrome DevTools MCP)",
    toolCount: 24,
    mcpSchemaTokens: 5_200,
    avgMcpResultTokensPerTurn: 3_400,
    cliAlternativeName: "vapor-browser CLI + SKILL.md",
    skillFrontmatterTokens: 65,
    avgCliOutputTokensPerTurn: 620,
  },
  {
    id: "github-mcp",
    name: "Source control & PR MCP (GitHub / GitLab full toolset)",
    toolCount: 36,
    mcpSchemaTokens: 8_900,
    avgMcpResultTokensPerTurn: 1_800,
    cliAlternativeName: "gh CLI + git + SKILL.md",
    skillFrontmatterTokens: 55,
    avgCliOutputTokensPerTurn: 410,
  },
  {
    id: "database-mcp",
    name: "Database & SQL schema MCP (Postgres / Supabase / D1)",
    toolCount: 18,
    mcpSchemaTokens: 4_100,
    avgMcpResultTokensPerTurn: 1_500,
    cliAlternativeName: "psql / wrangler d1 / sqlite3 CLI skill",
    skillFrontmatterTokens: 58,
    avgCliOutputTokensPerTurn: 380,
  },
  {
    id: "observability-mcp",
    name: "Observability & error tracking MCP (Sentry / Grafana / Datadog)",
    toolCount: 22,
    mcpSchemaTokens: 5_400,
    avgMcpResultTokensPerTurn: 2_100,
    cliAlternativeName: "Scoped log query CLI skill",
    skillFrontmatterTokens: 60,
    avgCliOutputTokensPerTurn: 450,
  },
  {
    id: "issue-tracker-mcp",
    name: "Issue tracker & docs MCP (Linear / Notion / Slack)",
    toolCount: 28,
    mcpSchemaTokens: 6_600,
    avgMcpResultTokensPerTurn: 1_600,
    cliAlternativeName: "linear / curl REST CLI skill",
    skillFrontmatterTokens: 62,
    avgCliOutputTokensPerTurn: 360,
  },
];

export interface McpEstimatorInput {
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
  readonly savedMonthlyUsd: number;
  readonly reductionMultiple: number;
  readonly savedMonthlyTokensM: number;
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
  const mcpFixedSchemaTokensPerTurn = enabledServers.reduce(
    (acc, s) => acc + s.mcpSchemaTokens,
    0,
  );
  const cliFixedFrontmatterTokensPerTurn = enabledServers.reduce(
    (acc, s) => acc + s.skillFrontmatterTokens,
    0,
  );

  const mcpDynamicPerTurn =
    activeRatio *
    enabledServers.reduce((acc, s) => acc + s.avgMcpResultTokensPerTurn, 0);
  // When a CLI skill is invoked, its SKILL.md body (~850 tokens) loads once into active turns alongside compact stdout.
  const cliSkillBodyLoad = enabledServers.length > 0 ? 850 : 0;
  const cliDynamicPerTurn =
    activeRatio *
    (cliSkillBodyLoad +
      enabledServers.reduce((acc, s) => acc + s.avgCliOutputTokensPerTurn, 0));

  const mcpTokensPerTurn = mcpFixedSchemaTokensPerTurn + mcpDynamicPerTurn;
  const cliTokensPerTurn = cliFixedFrontmatterTokensPerTurn + cliDynamicPerTurn;

  const mcpMonthlyTokensM = (turns * mcpTokensPerTurn) / 1_000_000;
  const cliMonthlyTokensM = (turns * cliTokensPerTurn) / 1_000_000;
  const savedMonthlyTokensM = Math.max(0, mcpMonthlyTokensM - cliMonthlyTokensM);
  const reductionMultiple =
    cliMonthlyTokensM > 0 ? mcpMonthlyTokensM / cliMonthlyTokensM : 1;

  const mcpMonthlyUsd = mcpMonthlyTokensM * blendedInputPerM;
  const cliMonthlyUsd = cliMonthlyTokensM * blendedInputPerM;
  const savedMonthlyUsd = Math.max(0, mcpMonthlyUsd - cliMonthlyUsd);
  const contextPctOf200kWindow = (mcpFixedSchemaTokensPerTurn / 200_000) * 100;

  return {
    enabledServers,
    totalMcpTools,
    mcpFixedSchemaTokensPerTurn,
    cliFixedFrontmatterTokensPerTurn,
    contextPctOf200kWindow,
    mcpMonthlyTokensM,
    cliMonthlyTokensM,
    savedMonthlyTokensM,
    reductionMultiple,
    mcpMonthlyUsd,
    cliMonthlyUsd,
    savedMonthlyUsd,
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
    label: "Lean portable AGENTS.md (~180 tok)",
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
    label: "Bloated kitchen-sink CLAUDE.md (~1,150 tok)",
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
- The legacy PDF worker still expects ISO-8601 UTC timestamps without fractional microseconds.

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
  readonly extractableSkillTokens: number;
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
  const extractableSkillTokens =
    estimatedTokens > 600 ? Math.round((estimatedTokens - 450) * 0.75) : 0;

  const findings: AgentsMdFinding[] = [];

  if (budgetTier === "lean") {
    findings.push({
      id: "token-budget",
      severity: "ok",
      title: `Lean always-on footprint (${estimatedTokens.toLocaleString("en-US")} tokens/turn)`,
      detail:
        "Stays well below 800 tokens so every turn preserves room for source files, diffs, and test logs.",
    });
  } else if (budgetTier === "moderate") {
    findings.push({
      id: "token-budget",
      severity: "warn",
      title: `Moderate root preamble (${estimatedTokens.toLocaleString("en-US")} tokens/turn)`,
      detail: `Move rare deployment, schema, or UI playbooks into progressive SKILL.md files to save ~${extractableSkillTokens.toLocaleString("en-US")} tokens on unrelated turns.`,
    });
  } else {
    findings.push({
      id: "token-budget",
      severity: "action",
      title: `Heavy root instruction tax (${estimatedTokens.toLocaleString("en-US")} tokens/turn)`,
      detail: `Root instructions load on every turn and every subagent fork. Extract domain runbooks into SKILL.md files to cut ~${extractableSkillTokens.toLocaleString("en-US")} tokens/turn.`,
    });
  }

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
        "Concrete build and test commands let Claude Code, Codex, and Antigravity self-verify before opening a PR.",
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
      title: "Portable paths and clean secret scan",
      detail:
        "No machine-specific home paths or credential prefixes detected.",
    });
  }

  const mentionsSingleVendorOnly =
    /\b(?:only for claude|\.cursorrules)\b/i.test(raw) ||
    (/^#\s*CLAUDE\.md\b/im.test(raw) && !/AGENTS\.md/.test(raw));
  if (mentionsSingleVendorOnly) {
    findings.push({
      id: "portability",
      severity: "warn",
      title: "Single-vendor instruction file risks cross-harness drift",
      detail:
        "Keep canonical rules in AGENTS.md (read natively by Codex CLI and Antigravity) and point CLAUDE.md at @AGENTS.md so parallel agents share one contract.",
    });
  } else {
    findings.push({
      id: "portability",
      severity: "ok",
      title: "Cross-harness AGENTS.md compatible",
      detail:
        "Works uniformly across Codex CLI, Antigravity, and Claude Code (via @AGENTS.md import or symlink).",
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
    extractableSkillTokens,
    findings,
  };
}

export interface SubscriptionPoolPortfolio {
  readonly monthlyFeeUsd: number;
  readonly monthlyApiCeilingUsd: number;
  readonly fiveHourBurstTurns: number;
  readonly summary: string;
  readonly seatCount: number;
  readonly harnesses: string;
  readonly vendorCount: 1 | 2 | 3;
  readonly id: string;
  readonly label: string;
  readonly resetClaimSeats: number;
}

export const SUBSCRIPTION_POOL_PORTFOLIOS: readonly SubscriptionPoolPortfolio[] = [
  {
    id: "claude-pro-20",
    label: "Claude Pro ($20)",
    monthlyFeeUsd: 20,
    seatCount: 1,
    vendorCount: 1,
    harnesses: "Claude Code",
    fiveHourBurstTurns: 45,
    monthlyApiCeilingUsd: 260,
    resetClaimSeats: 0,
    summary: "Entry single-pane tier for light daily prompts and small diffs.",
  },
  {
    id: "claude-max-100",
    label: "Claude Max 5x ($100)",
    monthlyFeeUsd: 100,
    seatCount: 1,
    vendorCount: 1,
    harnesses: "Claude Code",
    fiveHourBurstTurns: 210,
    monthlyApiCeilingUsd: 1_230,
    resetClaimSeats: 1,
    summary: "Steady single-pane Claude Code development across normal workdays.",
  },
  {
    id: "claude-max-200",
    label: "Claude Max 20x ($200)",
    monthlyFeeUsd: 200,
    seatCount: 1,
    vendorCount: 1,
    harnesses: "Claude Code",
    fiveHourBurstTurns: 780,
    monthlyApiCeilingUsd: 4_800,
    resetClaimSeats: 1,
    summary: "High single-seat burst ceiling; shares one weekly Opus sub-cap.",
  },
  {
    id: "chatgpt-pro-200",
    label: "ChatGPT Pro 200 ($200)",
    monthlyFeeUsd: 200,
    seatCount: 1,
    vendorCount: 1,
    harnesses: "Codex CLI",
    fiveHourBurstTurns: 820,
    monthlyApiCeilingUsd: 4_010,
    resetClaimSeats: 0,
    summary: "High-autonomy GPT-6.2 runs inside Seatbelt and Landlock sandboxes.",
  },
  {
    id: "dual-max-100-pool",
    label: "2x Claude Max 5x Pool ($200)",
    monthlyFeeUsd: 200,
    seatCount: 2,
    vendorCount: 1,
    harnesses: "Claude Code (2 accounts)",
    fiveHourBurstTurns: 420,
    monthlyApiCeilingUsd: 2_460,
    resetClaimSeats: 2,
    summary: "Two independent 5-hour windows and two banked resets in Vapor.",
  },
  {
    id: "dual-200-cross-vendor",
    label: "Claude Max 20x + ChatGPT Pro ($400)",
    monthlyFeeUsd: 400,
    seatCount: 2,
    vendorCount: 2,
    harnesses: "Claude Code + Codex CLI",
    fiveHourBurstTurns: 1_600,
    monthlyApiCeilingUsd: 8_810,
    resetClaimSeats: 1,
    summary: "Uncorrelated quota clocks plus cross-model adversarial PR review.",
  },
  {
    id: "tri-vendor-flagship",
    label: "Max 20x + ChatGPT Pro + AI Ultra ($650)",
    monthlyFeeUsd: 650,
    seatCount: 3,
    vendorCount: 3,
    harnesses: "Claude Code + Codex CLI + Antigravity",
    fiveHourBurstTurns: 2_450,
    monthlyApiCeilingUsd: 15_760,
    resetClaimSeats: 1,
    summary: "Full three-vendor pool for parallel worktrees and overnight Missions.",
  },
];

export interface SubscriptionPoolInput {
  readonly activeHoursPerDay: number;
  readonly turnsPerPaneHour: number;
  readonly claimBankedResets: boolean;
  readonly portfolioId: string;
  readonly parallelPanes: number;
}

export interface SubscriptionPoolEstimate {
  readonly peakFiveHourTurnDemand: number;
  readonly realizedSubsidyMultiple: number;
  readonly monthlyTurnDemand: number;
  readonly portfolio: SubscriptionPoolPortfolio;
  readonly estimatedMonthlyApiDemandUsd: number;
  readonly fiveHourCoveragePct: number;
  readonly effectiveMonthlyCeilingUsd: number;
  readonly resilienceLabel: string;
  readonly fitsFiveHourBurst: boolean;
  readonly effectiveFiveHourCapacity: number;
}

export function computeSubscriptionPoolEstimate(
  input: SubscriptionPoolInput,
): SubscriptionPoolEstimate {
  const portfolio =
    SUBSCRIPTION_POOL_PORTFOLIOS.find((p) => p.id === input.portfolioId) ??
    SUBSCRIPTION_POOL_PORTFOLIOS[2]!;
  const panes = Math.max(1, Math.min(12, Math.round(input.parallelPanes)));
  const hours = Math.max(1, Math.min(16, Math.round(input.activeHoursPerDay)));
  const turnsPerHour = Math.max(5, Math.min(60, Math.round(input.turnsPerPaneHour)));

  const burstWindowHours = Math.min(5, hours);
  const peakFiveHourTurnDemand = panes * burstWindowHours * turnsPerHour;
  const monthlyTurnDemand = panes * hours * turnsPerHour * 22;

  const resetTurnBonus = input.claimBankedResets ? portfolio.resetClaimSeats * 140 : 0;
  const resetUsdBonus = input.claimBankedResets ? portfolio.resetClaimSeats * 310 : 0;

  const effectiveFiveHourCapacity = portfolio.fiveHourBurstTurns + resetTurnBonus;
  const fiveHourCoveragePct = Math.round(
    (effectiveFiveHourCapacity / Math.max(1, peakFiveHourTurnDemand)) * 100,
  );
  const estimatedMonthlyApiDemandUsd = monthlyTurnDemand * 0.24;
  const effectiveMonthlyCeilingUsd = portfolio.monthlyApiCeilingUsd + resetUsdBonus;
  const realizedSubsidyMultiple =
    Math.min(estimatedMonthlyApiDemandUsd, effectiveMonthlyCeilingUsd) /
    Math.max(1, portfolio.monthlyFeeUsd);

  const resilienceLabel =
    portfolio.vendorCount === 1
      ? portfolio.seatCount > 1
        ? "Multi-seat single-vendor clock"
        : "Single-seat single-vendor clock"
      : portfolio.vendorCount === 2
        ? "Dual-vendor independent clocks"
        : "Tri-vendor independent clocks";

  return {
    portfolio,
    peakFiveHourTurnDemand,
    monthlyTurnDemand,
    effectiveFiveHourCapacity,
    fiveHourCoveragePct,
    estimatedMonthlyApiDemandUsd,
    effectiveMonthlyCeilingUsd,
    realizedSubsidyMultiple,
    resilienceLabel,
    fitsFiveHourBurst: effectiveFiveHourCapacity >= peakFiveHourTurnDemand,
  };
}

export interface SandboxCapabilityOption {
  readonly claudeAllowRules: readonly string[];
  readonly detail: string;
  readonly id: string;
  readonly label: string;
}

export const SANDBOX_CAPABILITIES: readonly SandboxCapabilityOption[] = [
  {
    id: "run-tests",
    label: "Run workspace typecheck, unit, and PBT suites",
    detail: "Allows npm, pnpm, cargo test, and pytest inside the repository root.",
    claudeAllowRules: [
      "Bash(npm run *)",
      "Bash(pnpm *)",
      "Bash(cargo test*)",
      "Bash(pytest*)",
    ],
  },
  {
    id: "git-local",
    label: "Create local branches, commits, and diffs",
    detail: "Allows local git status, diff, checkout, and commit without remote push.",
    claudeAllowRules: [
      "Bash(git status*)",
      "Bash(git diff*)",
      "Bash(git add *)",
      "Bash(git commit *)",
    ],
  },
  {
    id: "loopback-server",
    label: "Bind 127.0.0.1 loopback servers for local UI verification",
    detail: "Permits local build servers and vlint walk visual journey runners.",
    claudeAllowRules: ["Bash(npx --no-install vlint *)", "Bash(node scripts/*)"],
  },
  {
    id: "git-push-pr",
    label: "Push task branches and open GitHub pull requests",
    detail: "Grants controlled git push and gh pr create or checks commands.",
    claudeAllowRules: [
      "Bash(git push -u origin *)",
      "Bash(gh pr create *)",
      "Bash(gh pr checks *)",
    ],
  },
  {
    id: "vapor-browser",
    label: "Drive authenticated web apps via isolated Vapor Browser",
    detail: "Uses a dedicated WKWebView cookie store instead of personal Chrome.",
    claudeAllowRules: ["Bash(vapor-browser *)"],
  },
  {
    id: "host-secrets",
    label: "Permit reading ~/.ssh, ~/.aws, and .env* credentials (high risk)",
    detail: "Disables secret-path deny rules; avoid during unattended agent sessions.",
    claudeAllowRules: [],
  },
];

export interface SandboxPolicyInput {
  readonly enabledCapabilityIds: readonly string[];
  readonly useGitWorktree: boolean;
  readonly unattendedMission: boolean;
}

export interface SandboxPolicyResult {
  readonly riskTier: "low" | "moderate" | "elevated";
  readonly findings: readonly AgentsMdFinding[];
  readonly worktreeSnippet: string;
  readonly denyRuleCount: number;
  readonly codexCommand: string;
  readonly claudeSettingsJson: string;
  readonly allowRuleCount: number;
}

export function buildAgentSandboxPolicy(input: SandboxPolicyInput): SandboxPolicyResult {
  const enabled = new Set(input.enabledCapabilityIds);
  const allowRules: string[] = ["Read(**)", "Edit(**)"];
  for (const cap of SANDBOX_CAPABILITIES) {
    if (enabled.has(cap.id)) {
      allowRules.push(...cap.claudeAllowRules);
    }
  }

  const denyRules: string[] = [
    "Bash(rm -rf /*)",
    "Bash(sudo *)",
    "Bash(curl * | sh*)",
    "Bash(wget * | sh*)",
  ];
  if (!enabled.has("host-secrets")) {
    denyRules.push(
      "Read(~/.ssh/**)",
      "Read(~/.aws/**)",
      "Read(~/.config/gh/**)",
      "Read(**/.env)",
      "Read(**/.env.*)",
    );
  }
  if (!enabled.has("git-push-pr")) {
    denyRules.push("Bash(git push*)", "Bash(gh pr merge*)");
  }

  const exposesSecrets = enabled.has("host-secrets");
  const missingWorktreeOnMission = input.unattendedMission && !input.useGitWorktree;
  const riskTier: "low" | "moderate" | "elevated" =
    exposesSecrets || missingWorktreeOnMission
      ? "elevated"
      : enabled.has("git-push-pr")
        ? "moderate"
        : "low";

  const claudeSettingsJson = JSON.stringify(
    {
      permissions: {
        allow: allowRules,
        deny: denyRules,
      },
    },
    null,
    2,
  );

  const codexSandboxFlag =
    enabled.size === 0 ? "read-only" : "workspace-write";
  const codexApprovalFlag = input.unattendedMission ? "never" : "on-request";
  const codexCommand = `vapor codex --sandbox ${codexSandboxFlag} \\\n  --ask-for-approval ${codexApprovalFlag}`;

  const worktreeLines: string[] = [];
  if (input.useGitWorktree) {
    worktreeLines.push(
      "git worktree add ../repo-agent-task \\",
      "  -b feat/agent-task origin/main",
      "cd ../repo-agent-task",
    );
  }
  worktreeLines.push("vapor claude");
  if (enabled.has("vapor-browser")) {
    worktreeLines.push(
      "vapor-browser open https://staging.example.com \\",
      "  --profile staging",
    );
  }
  const worktreeSnippet = worktreeLines.join("\n");

  const findings: AgentsMdFinding[] = [
    {
      id: "skip-permissions-replacement",
      severity: exposesSecrets ? "action" : "ok",
      title: exposesSecrets
        ? "Host credential paths exposed to tool reads"
        : "Scoped settings.json replaces bare dangerously-skip-permissions",
      detail: exposesSecrets
        ? "Turn off ~/.ssh, ~/.aws, and .env access before running unattended prompts against external web content or third-party packages."
        : `Grants ${allowRules.length} explicit workspace capabilities while enforcing ${denyRules.length} hard deny rules on credentials and destructive shell pipes.`,
    },
    {
      id: "worktree-isolation",
      severity: input.useGitWorktree ? "ok" : missingWorktreeOnMission ? "action" : "warn",
      title: input.useGitWorktree
        ? "Isolated git worktree protects uncommitted main-tree edits"
        : "Shared working tree risks branch and index collisions",
      detail: input.useGitWorktree
        ? "Each agent runs inside its own checkout directory so builds, git resets, and test artifacts stay isolated."
        : "Run git worktree add before launching unattended Missions or parallel panes.",
    },
    {
      id: "browser-isolation",
      severity: "ok",
      title: enabled.has("vapor-browser")
        ? "Dedicated Vapor Browser WKWebView cookie boundary active"
        : "No ambient browser cookie access granted",
      detail: enabled.has("vapor-browser")
        ? "Keeps staging or SaaS sessions in a named profile separate from personal Chrome and password autofill."
        : "Enable the Vapor Browser capability when an agent needs authenticated UI verification or human 2FA handoff.",
    },
  ];

  return {
    riskTier,
    allowRuleCount: allowRules.length,
    denyRuleCount: denyRules.length,
    claudeSettingsJson,
    codexCommand,
    worktreeSnippet,
    findings,
  };
}

export type HarnessId = "claude" | "codex" | "agy";

export interface RoutingTaskLane {
  readonly id: string;
  readonly label: string;
  readonly defaultPrimary: HarnessId;
  readonly taskSharePct: number;
  readonly defaultFallback: HarnessId;
}

export const ROUTING_TASK_LANES: readonly RoutingTaskLane[] = [
  {
    id: "planning",
    label: "Architecture & long-context planning",
    taskSharePct: 20,
    defaultPrimary: "claude",
    defaultFallback: "agy",
  },
  {
    id: "implementation",
    label: "Multi-file implementation & refactors",
    taskSharePct: 45,
    defaultPrimary: "codex",
    defaultFallback: "claude",
  },
  {
    id: "review",
    label: "Adversarial PR & security review",
    taskSharePct: 20,
    defaultPrimary: "claude",
    defaultFallback: "codex",
  },
  {
    id: "browser_ui",
    label: "UI journeys & browser verification",
    taskSharePct: 15,
    defaultPrimary: "agy",
    defaultFallback: "claude",
  },
];

export interface LaneAssignment {
  readonly primary: HarnessId;
  readonly fallback: HarnessId;
}

export interface RoutingSimInput {
  readonly assignments: Readonly<Record<string, LaneAssignment>>;
  readonly rotateAtQuotaPct: number;
  readonly enforceCrossVendorReview: boolean;
}

export interface RoutingSimResult {
  readonly shareByHarness: Readonly<Record<HarnessId, number>>;
  readonly activeVendorCount: number;
  readonly routingToml: string;
  readonly crossVendorReviewActive: boolean;
}

export function simulateRoutingConfig(input: RoutingSimInput): RoutingSimResult {
  const shares: Record<HarnessId, number> = { claude: 0, codex: 0, agy: 0 };
  const activeVendors = new Set<HarnessId>();

  for (const lane of ROUTING_TASK_LANES) {
    const picked = input.assignments[lane.id] ?? {
      primary: lane.defaultPrimary,
      fallback: lane.defaultFallback,
    };
    shares[picked.primary] += lane.taskSharePct;
    activeVendors.add(picked.primary);
    activeVendors.add(picked.fallback);
  }

  const implPrimary =
    input.assignments.implementation?.primary ??
    ROUTING_TASK_LANES[1]!.defaultPrimary;
  const reviewPrimary =
    input.assignments.review?.primary ?? ROUTING_TASK_LANES[2]!.defaultPrimary;
  const crossVendorReviewActive =
    input.enforceCrossVendorReview || implPrimary !== reviewPrimary;

  const rotatePct = Math.max(60, Math.min(98, Math.round(input.rotateAtQuotaPct)));

  const tomlLines: string[] = [
    "# ~/.config/vapor/routing.toml",
    "# Native CLI routing over official OAuth logins",
    "",
    "[pool]",
    `rotate_at_five_hour_pct = ${rotatePct}`,
    "claim_banked_resets = true",
    "in_place_pane_handoff = true",
    "",
    "[review]",
    `require_distinct_vendor = ${input.enforceCrossVendorReview ? "true" : "false"}`,
    "",
  ];

  for (const lane of ROUTING_TASK_LANES) {
    const picked = input.assignments[lane.id] ?? {
      primary: lane.defaultPrimary,
      fallback: lane.defaultFallback,
    };
    tomlLines.push(
      `[routes.${lane.id}]`,
      `primary = "${picked.primary}"`,
      `fallback = "${picked.fallback}"`,
      "",
    );
  }

  return {
    shareByHarness: shares,
    activeVendorCount: activeVendors.size,
    crossVendorReviewActive,
    routingToml: tomlLines.join("\n").trimEnd(),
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
  const trailTarget = isMac
    ? "aarch64-apple-darwin"
    : input.platform === "linux-arm64"
      ? "aarch64-unknown-linux-musl"
      : "x86_64-unknown-linux-gnu";

  const lines: string[] = [
    `# Target: ${input.platform} · ${seats} seat(s) per harness`,
    "mkdir -p ~/.local/bin",
    "",
  ];

  if (activeHarnesses.includes("claude")) {
    lines.push(
      "# 1. Native Claude Code binary (no sudo npm)",
      "curl -fsSL https://claude.ai/install.sh | bash",
    );
    if (seats > 1) {
      const dirs = Array.from(
        { length: seats },
        (_, idx) => `~/.claude-seats/seat-${idx + 1}`,
      ).join(" ");
      lines.push(`mkdir -p ${dirs}`);
    }
    lines.push("");
  }

  if (activeHarnesses.includes("codex")) {
    lines.push(
      "# 2. OpenAI Codex CLI",
      "npm install --prefix ~/.local -g @openai/codex",
    );
    if (seats > 1) {
      const dirs = Array.from(
        { length: seats },
        (_, idx) => `~/.codex-seats/seat-${idx + 1}`,
      ).join(" ");
      lines.push(`mkdir -p ${dirs}`);
    }
    lines.push("");
  }

  if (activeHarnesses.includes("agy")) {
    lines.push(
      "# 3. Google Antigravity CLI",
      "agy --version || echo 'Install agy CLI'",
      "",
    );
  }

  lines.push(
    "# 4. Vapor CLI & local pool service (v0.7.4)",
    "curl -fsSL \\",
    "  https://raw.githubusercontent.com/vaportown/vapor/v0.7.4/scripts/install.sh \\",
    "  | VAPOR_VERSION=v0.7.4 sh",
    "vapor login import --all",
    "vapor pool status",
  );

  if (browserIncluded) {
    lines.push(
      "",
      "# 5. Vapor Browser WebKit daemon (macOS 14+)",
      "vapor-browser setup-agents --agent all",
    );
  }

  if (input.includeVaporTrail) {
    lines.push(
      "",
      "# 6. Vapor Trail zero-prompt usage ledger (v0.2.0)",
      `target=${trailTarget}`,
      'gh release download v0.2.0 --repo vaportown/vapor-trail --pattern "trail-$target" --pattern SHA256SUMS',
      'gh release verify-asset v0.2.0 "trail-$target" --repo vaportown/vapor-trail',
      'chmod 755 "trail-$target"',
      `"./trail-$target" install --sha256 "$(awk -v f="trail-$target" '$2 == f {print $1}' SHA256SUMS)" --background`,
      "trail sync",
    );
  }

  const updateLines: string[] = [];
  if (activeHarnesses.includes("claude")) updateLines.push("claude update");
  if (activeHarnesses.includes("codex")) {
    updateLines.push("npm install --prefix ~/.local -g @openai/codex@latest");
  }
  updateLines.push("vapor self update || vapor --version");

  return {
    totalConfiguredSeats: activeHarnesses.length * seats,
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
  { id: "standard", label: "Standard (1.0x output)", outputMultiplier: 1.0 },
  { id: "medium", label: "Medium thinking (1.8x output)", outputMultiplier: 1.8 },
  { id: "high", label: "High extended thinking (3.2x output)", outputMultiplier: 3.2 },
  { id: "max", label: "Max deep reasoning (5.5x output)", outputMultiplier: 5.5 },
];

export const COMPACTION_STRATEGIES: readonly {
  readonly id: CompactionStrategyId;
  readonly label: string;
  readonly detail: string;
}[] = [
  {
    id: "unbounded",
    label: "Unbounded single thread (no /compact)",
    detail: "Accumulates every file read and test log until crossing the 2x cliff.",
  },
  {
    id: "compact-75pct",
    label: "Checkpoint /compact at 75% of cliff",
    detail: "Summarizes history down to ~18K tokens before 2x long-context billing fires.",
  },
  {
    id: "subagent-forks",
    label: "Subagent search forks + /compact",
    detail: "Delegates grep and test loops to short-lived forks (0.42x parent growth).",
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
  const compactTrigger = Math.round(model.longContextThresholdTokens * 0.78);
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
    const overCliff = ctx > model.longContextThresholdTokens;
    if (overCliff) {
      turnsOverCliff += 1;
      if (cliffTurn === null) cliffTurn = turn;
    }
    const mult = overCliff ? model.longContextMultiplier : 1.0;
    const readTokens = turn === 1 ? 0 : Math.max(0, ctx - effectiveGrowth);
    const freshTokens = ctx - readTokens;
    const turnInUsd =
      (readTokens / 1_000_000) * model.cacheReadPerM * mult +
      (freshTokens / 1_000_000) * model.freshInputPerM * mult;
    const turnOutUsd = (outputPerTurn / 1_000_000) * model.outputPerM;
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

  const savingsPct =
    unbounded.totalUsd > 0
      ? Math.max(
          0,
          Math.round(
            ((unbounded.totalUsd - chosen.totalUsd) / unbounded.totalUsd) * 100,
          ),
        )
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

export interface TranscriptScrubResult {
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

export function scrubTranscriptToMarkdown(rawInput: string): TranscriptScrubResult {
  const lines = rawInput
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  let turnCount = 0;
  let redactedCredentials = 0;
  let redactedPaths = 0;
  let freshInputTokens = 0;
  let cacheReadTokens = 0;
  let cacheWriteTokens = 0;
  let outputTokens = 0;
  const mdTurns: string[] = [];

  for (const line of lines) {
    let role = "note";
    let model = "";
    let body = line;
    try {
      const parsed = JSON.parse(line) as Record<string, unknown>;
      const msg =
        typeof parsed.message === "object" && parsed.message !== null
          ? (parsed.message as Record<string, unknown>)
          : parsed;
      role = String(msg.role ?? parsed.type ?? "turn");
      model = typeof msg.model === "string" ? msg.model : "";
      if (typeof msg.content === "string") {
        body = msg.content;
      } else if (Array.isArray(msg.content)) {
        body = msg.content
          .map((part) =>
            typeof part === "object" && part !== null && "text" in part
              ? String((part as { text: unknown }).text)
              : "",
          )
          .filter(Boolean)
          .join("\n");
      }
      const usage =
        typeof msg.usage === "object" && msg.usage !== null
          ? (msg.usage as Record<string, unknown>)
          : typeof parsed.usage === "object" && parsed.usage !== null
            ? (parsed.usage as Record<string, unknown>)
            : null;
      if (usage) {
        const rawIn = Number(usage.input_tokens ?? usage.prompt_tokens ?? 0) || 0;
        const cachedNested = Number(usage.cached_tokens ?? 0) || 0;
        const cacheRead =
          (Number(usage.cache_read_input_tokens ?? 0) || 0) + cachedNested;
        const cacheWrite = Number(usage.cache_creation_input_tokens ?? 0) || 0;
        const out =
          Number(usage.output_tokens ?? usage.completion_tokens ?? 0) || 0;
        freshInputTokens += Math.max(0, rawIn - cachedNested);
        cacheReadTokens += cacheRead;
        cacheWriteTokens += cacheWrite;
        outputTokens += out;
      }
    } catch {
      role = "text";
      body = line;
    }

    const { cleaned, credentialHits, pathHits } = redactSensitiveText(body);
    redactedCredentials += credentialHits;
    redactedPaths += pathHits;
    turnCount += 1;
    const headingRole = role.charAt(0).toUpperCase() + role.slice(1);
    const modelSuffix = model ? ` (\`${model}\`)` : "";
    mdTurns.push(`### ${headingRole}${modelSuffix}\n\n${cleaned}`);
  }

  const headerLines = [
    "## Scrubbed Agent Session Summary",
    "",
    `- **Turns:** ${turnCount}\n- **Redacted:** ${redactedCredentials} cred · ${redactedPaths} path(s)\n- **Cache read / out:** ${cacheReadTokens.toLocaleString("en-US")} / ${outputTokens.toLocaleString("en-US")} tok`,
    "",
    ...mdTurns,
  ];

  return {
    turnCount,
    redactedCredentials,
    redactedPaths,
    freshInputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    outputTokens,
    markdown: headerLines.join("\n\n").replace(/\n{3,}/g, "\n\n").trim(),
  };
}

export type AiCrawlerRole = "training" | "search" | "user-agent";

export interface AiCrawlerAgentSpec {
  readonly role: AiCrawlerRole;
  readonly userAgent: string;
  readonly vendor: string;
  readonly summary: string;
}

export const AI_CRAWLER_AGENTS: readonly AiCrawlerAgentSpec[] = [
  {
    userAgent: "ClaudeBot",
    vendor: "Anthropic",
    role: "training",
    summary: "Anthropic background web crawler for foundation model training corpora.",
  },
  {
    userAgent: "Claude-SearchBot",
    vendor: "Anthropic",
    role: "search",
    summary: "Anthropic search indexer powering citations inside Claude web search.",
  },
  {
    userAgent: "Claude-User",
    vendor: "Anthropic",
    role: "user-agent",
    summary: "Live on-demand page fetcher triggered when a Claude user pastes or opens a URL.",
  },
  {
    userAgent: "GPTBot",
    vendor: "OpenAI",
    role: "training",
    summary: "OpenAI background crawler for pretraining datasets (separate from ChatGPT search).",
  },
  {
    userAgent: "OAI-SearchBot",
    vendor: "OpenAI",
    role: "search",
    summary: "OpenAI search crawler indexing pages for cited answers in ChatGPT Search.",
  },
  {
    userAgent: "ChatGPT-User",
    vendor: "OpenAI",
    role: "user-agent",
    summary: "On-demand fetcher used when ChatGPT or Codex browses a live URL for a user.",
  },
  {
    userAgent: "PerplexityBot",
    vendor: "Perplexity",
    role: "search",
    summary: "Perplexity search indexer for real-time answer citations.",
  },
  {
    userAgent: "Google-Extended",
    vendor: "Google",
    role: "training",
    summary: "Google opt-out token controlling Gemini pretraining without dropping Google Search rankings.",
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
      (bot.role === "user-agent" && input.allowUserFetchBots);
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

  const contentSignalHeader = `Content-Signal: search=${input.allowSearchBots ? "yes" : "no"}, ai-input=${input.allowUserFetchBots ? "yes" : "no"}, ai-train=${input.allowTrainingBots ? "yes" : "no"}`;

  const docs = input.docsPaths.length > 0 ? input.docsPaths : ["/docs/getting-started.md", "/pricing.md"];
  const llmsLines: string[] = [
    `# ${input.siteName.trim() || "Developer Documentation"}`,
    "",
    `> ${input.siteSummary.trim() || "Machine-readable documentation and canonical Markdown twins for coding agents and AI search crawlers."}`,
    "",
    "## Canonical Documentation",
    "",
    ...docs.map((p) => {
      const clean = p.trim().startsWith("/") ? p.trim() : `/${p.trim()}`;
      return `- [${clean}](${origin}${clean})`;
    }),
    "",
    "## Full Corpus",
    "",
    `- [Complete Markdown corpus](${origin}/llms-full.txt): Single-file export for local coding harnesses.`,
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
  readonly blockedTrainingBots: readonly string[];
  readonly blockedSearchBots: readonly string[];
  readonly hasSitemap: boolean;
}

export function auditRobotsTxtForAiSearch(rawRobotsTxt: string): RobotsAuditResult {
  const lines = rawRobotsTxt.split(/\r?\n/).map((l) => l.split("#")[0]?.trim() ?? "");
  let currentAgents: string[] = [];
  const rulesByAgent = new Map<string, { allowRoot: boolean; disallowRoot: boolean }>();
  let hasSitemap = false;
  let lastWasUa = false;

  for (const line of lines) {
    if (!line) {
      currentAgents = [];
      lastWasUa = false;
      continue;
    }
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    if (key === "sitemap" && val.startsWith("http")) {
      hasSitemap = true;
      continue;
    }
    if (key === "user-agent") {
      if (!lastWasUa) currentAgents = [];
      currentAgents.push(val.toLowerCase());
      lastWasUa = true;
      continue;
    }
    lastWasUa = false;
    for (const ua of currentAgents) {
      const rec = rulesByAgent.get(ua) ?? { allowRoot: false, disallowRoot: false };
      if (key === "disallow" && val === "/") rec.disallowRoot = true;
      if (key === "allow" && val === "/") rec.allowRoot = true;
      rulesByAgent.set(ua, rec);
    }
  }

  const wildcard = rulesByAgent.get("*");
  const blockedSearchBots: string[] = [];
  const blockedTrainingBots: string[] = [];

  for (const bot of AI_CRAWLER_AGENTS) {
    const specific = rulesByAgent.get(bot.userAgent.toLowerCase());
    const effective = specific ?? wildcard;
    const isBlocked = Boolean(effective && effective.disallowRoot && !effective.allowRoot);
    if (isBlocked) {
      if (bot.role === "training") blockedTrainingBots.push(bot.userAgent);
      else blockedSearchBots.push(bot.userAgent);
    }
  }

  const warnings: string[] = [];
  if (blockedSearchBots.length > 0) {
    warnings.push(
      `Search/citation crawlers blocked (${blockedSearchBots.join(", ")}). Blocking Claude-SearchBot or OAI-SearchBot removes your docs from live AI search citations.`,
    );
  }
  if (!hasSitemap) {
    warnings.push("Missing Sitemap: directive in robots.txt.");
  }

  return {
    blockedSearchBots,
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

export interface PqcAlgorithmSpec {
  readonly id: string;
  readonly name: string;
  readonly standard: string;
  readonly family: "kem" | "signature" | "symmetric";
  readonly publicKeyBytes: number;
  readonly ciphertextOrSigBytes: number;
  readonly pqSecurityLevel: string;
  readonly hndlPriority: "P0: Act now" | "P1: Agile now" | "P2: Safe today";
  readonly notes: string;
}

export const PQC_ALGORITHM_SPECS: readonly PqcAlgorithmSpec[] = [
  {
    id: "x25519",
    name: "X25519 (classical baseline)",
    standard: "RFC 7748",
    family: "kem",
    publicKeyBytes: 32,
    ciphertextOrSigBytes: 32,
    pqSecurityLevel: "Broken by Shor",
    hndlPriority: "P0: Act now",
    notes: "Replace with hybrid X25519MLKEM768 (TLS) or X-Wing (E2EE boxes).",
  },
  {
    id: "x25519mlkem768",
    name: "X25519MLKEM768 (TLS 1.3 hybrid)",
    standard: "FIPS 203 + draft-ietf-tls-ecdhe-mlkem (0x11EC)",
    family: "kem",
    publicKeyBytes: 1216,
    ciphertextOrSigBytes: 1120,
    pqSecurityLevel: "NIST Level 3 (hybrid)",
    hndlPriority: "P0: Act now",
    notes: "ML-KEM-768 share first (1184 B EK / 1088 B CT) || X25519 (32 B); default on Cloudflare, Apple OS 26, and vapor-tls.",
  },
  {
    id: "x-wing",
    name: "X-Wing (application E2EE hybrid)",
    standard: "FIPS 203 + X25519 + SHA3-256 combiner",
    family: "kem",
    publicKeyBytes: 1216,
    ciphertextOrSigBytes: 1120,
    pqSecurityLevel: "NIST Level 3 (hybrid)",
    hndlPriority: "P0: Act now",
    notes: "Native in Apple CryptoKit (macOS/iOS 26) and pure-Rust; sealed 32 B key box needs ~1,180 B (budget >= 2,048 B).",
  },
  {
    id: "ed25519",
    name: "Ed25519 (classical signature)",
    standard: "RFC 8032",
    family: "signature",
    publicKeyBytes: 32,
    ciphertextOrSigBytes: 64,
    pqSecurityLevel: "Broken by Shor",
    hndlPriority: "P1: Agile now",
    notes: "No retroactive HNDL leak, but pair with ML-DSA-65 before long-lived key rings freeze.",
  },
  {
    id: "ml-dsa-65",
    name: "ML-DSA-65 (FIPS 204 signature)",
    standard: "NIST FIPS 204",
    family: "signature",
    publicKeyBytes: 1952,
    ciphertextOrSigBytes: 3309,
    pqSecurityLevel: "NIST Level 3",
    hndlPriority: "P1: Agile now",
    notes: "Primary post-quantum signature standard; verify with explicit domain context.",
  },
  {
    id: "hybrid-ed25519-mldsa65",
    name: "Ed25519 + ML-DSA-65 (hybrid manifest)",
    standard: "RFC 8032 + NIST FIPS 204",
    family: "signature",
    publicKeyBytes: 1984,
    ciphertextOrSigBytes: 3373,
    pqSecurityLevel: "NIST Level 3 (hybrid)",
    hndlPriority: "P1: Agile now",
    notes: "Fail-closed dual verification used by vapor-update and vapor-store.",
  },
  {
    id: "aes-256-gcm",
    name: "AES-256-GCM + HKDF-SHA-256",
    standard: "NIST SP 800-38D / RFC 5869",
    family: "symmetric",
    publicKeyBytes: 32,
    ciphertextOrSigBytes: 28,
    pqSecurityLevel: ">=128-bit PQ (Grover)",
    hndlPriority: "P2: Safe today",
    notes: "Already quantum-resistant for at-rest sealing; do not rewrite.",
  },
];

export type PqcStackProfile = "rust-rustls" | "apple-swift" | "cloudflare-web" | "multi-surface";
export type DataHorizon = "ephemeral" | "multi-year" | "long-lived";

export interface PqcReadinessInput {
  readonly stack: PqcStackProfile;
  readonly horizon: DataHorizon;
  readonly hasRemoteTls: boolean;
  readonly hasE2eeBoxes: boolean;
  readonly hasSignedUpdates: boolean;
  readonly hasPasskeys: boolean;
}

export interface PqcReadinessPlan {
  readonly urgencyLabel: string;
  readonly clientHelloBytes: number;
  readonly tcpPacketsEstimate: number;
  readonly recommendedBoxCapBytes: number;
  readonly signatureOverheadBytes: number;
  readonly actions: readonly string[];
  readonly verifySnippet: string;
}

export function buildPqcReadinessPlan(input: PqcReadinessInput): PqcReadinessPlan {
  const clientHelloBytes = input.hasRemoteTls ? 1580 : 0;
  const tcpPacketsEstimate = input.hasRemoteTls ? 2 : 0;
  const recommendedBoxCapBytes = input.hasE2eeBoxes ? 2048 : 0;
  const signatureOverheadBytes = input.hasSignedUpdates ? 3309 : 0;

  const urgencyLabel =
    (input.hasRemoteTls || input.hasE2eeBoxes) && input.horizon !== "ephemeral"
      ? "P0: Close HNDL key exchange now"
      : input.hasSignedUpdates
        ? "P1: Make signing schemas algorithm-agile now"
        : "P2: Audit CBOM & keep 256-bit symmetric baselines";

  const actions: string[] = [];
  if (input.hasRemoteTls) {
    if (input.stack === "rust-rustls" || input.stack === "multi-surface") {
      actions.push(
        "Rust TLS: rustls with ring alone negotiates classical X25519. Prepend a pure-Rust X25519MLKEM768 SupportedKxGroup (fips203) over ring, or switch to aws-lc-rs with prefer-post-quantum if static binary size budgets allow.",
      );
    }
    if (input.stack === "apple-swift" || input.stack === "multi-surface") {
      actions.push(
        "Apple URLSession / WKWebView: set tlsMinimumSupportedProtocolVersion = .TLSv13 for non-loopback endpoints so macOS 26 / iOS 26 X25519MLKEM768 cannot downgrade to TLS 1.2.",
      );
    }
    if (input.stack === "cloudflare-web" || input.stack === "multi-surface") {
      actions.push(
        "Edge TLS: verify TLS 1.3 + X25519MLKEM768 key agreement on every public origin and emit Strict-Transport-Security: max-age=31536000; includeSubDomains.",
      );
    }
  }
  if (input.hasE2eeBoxes) {
    actions.push(
      "E2EE key boxes: size encapsulation keys for 1,216 B hybrid X-Wing (ML-KEM-768 || X25519) and set sealed box caps >= 2,048 B (hex JSON string limit >= 4,160 chars) before wire formats freeze.",
    );
  }
  if (input.hasSignedUpdates) {
    actions.push(
      "Signed releases & packages: prefix keys and signatures by algorithm (ed25519:, mldsa65:) and enforce fail-closed hybrid verification when both families are pinned (+3,309 B per ML-DSA-65 signature).",
    );
  }
  if (input.hasPasskeys) {
    actions.push(
      "WebAuthn passkeys: persist the explicit COSE algorithm ID (-7 ES256, -8 EdDSA, future PQ COSE codes) alongside every credential so upstream FIDO2 PQC upgrades need no schema migration.",
    );
  }
  actions.push(
    "At-rest symmetric crypto: keep AES-256-GCM, HKDF-SHA-256, HMAC-SHA-256, and SHA-256 untouched; they already hold strong post-quantum security margins.",
  );

  const verifySnippet = [
    "# 1. Check live TLS 1.3 + X25519MLKEM768 negotiation (OpenSSL 3.5+)",
    "openssl s_client -connect vapor.town:443 -servername vapor.town -tls1_3 -groups X25519MLKEM768 </dev/null 2>&1 \\",
    '  | grep -E "Protocol|Peer Temp Key|Server Temp Key"',
    "",
    "# 2. Check HSTS header",
    "curl -fsSI https://vapor.town/ | grep -i strict-transport-security",
  ].join("\n");

  return {
    urgencyLabel,
    clientHelloBytes,
    tcpPacketsEstimate,
    recommendedBoxCapBytes,
    signatureOverheadBytes,
    actions,
    verifySnippet,
  };
}

export const TOOL_PAGES: readonly ToolPageSpec[] = [
  {
    ...TOOL_NAV_ITEMS[0]!,
    eyebrow: "Token economics · Interactive calculator",
    lead: "Model real per-turn and monthly token spend across fresh input, cache reads, cache writes, and output tokens, then compare API billing against $20, $100, and $200 flat-rate coding plans.",
    faqs: [
      {
        question: "How much does Claude Code cost per month on subscriptions versus API keys?",
        answer:
          "Claude Code runs on Claude Pro ($20/month), Claude Max 5x ($100/month), Claude Max 20x / Ultra ($200/month), or Anthropic API billing. At a typical 95% to 97% prompt-cache hit rate, 180 coding turns per workday consume roughly $850 to $1,900/month at API list rates, making a $100 or $200 Max plan 5x to 15x cheaper than raw API keys until a 5-hour or weekly quota cap is reached.",
      },
      {
        question: "Why do two 110,000-token coding turns differ in price by more than 10x?",
        answer:
          "Frontier coding models split input tokens into fresh uncached input, cache writes (1.25x to 2x fresh rate), and cache reads (0.10x fresh rate). A warm 100,000-read plus 10,000-output turn costs $0.11 on GPT-6.2 Sol or $0.22 on Claude Opus 5.5, whereas seeding that same 100,000-token prefix cold costs $0.35 to $1.40.",
      },
      {
        question: "Is Claude Max 20x or ChatGPT Pro 200 worth it for full-time agentic coding?",
        answer:
          "Published full-utilization benchmarks (SemiAnalysis, 2026-12-03, bundled in Vapor Trail) measure monthly API-equivalent ceilings of $2,460 to $11,726 on Claude $200 plans, $3,538 to $4,484 on ChatGPT Pro 200, and $3,477 to $10,436 on Google AI Ultra 20x. Heavy parallel builders often pool two $200 subscriptions in Vapor so sessions rotate in place at 5-hour limits without dropping to pay-as-you-go API overages.",
      },
      {
        question: "How can I measure my actual local Claude Code, Codex, and Antigravity token spend?",
        answer:
          "Install Vapor Trail (vaportown/vapor-trail, MIT, one self-contained binary for macOS and Linux) and run trail sync && trail status. Trail deduplicates subagent forks, prices all four cache buckets in cents against models.dev, and stores zero bytes of prompt text on disk by default.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[1]!,
    eyebrow: "Context engineering · Interactive estimator",
    lead: "Quantify how many context tokens enabled MCP servers consume on every turn before your agent reads a single source file, and compare progressive-disclosure SKILL.md CLI workflows.",
    faqs: [
      {
        question: "Why do multiple MCP servers slow down Claude Code and Codex or burn quota faster?",
        answer:
          "Every active MCP server serializes its full JSON-Schema tool definitions into the model preamble on every turn, whether the agent calls those tools or not. Five common MCP servers (browser, GitHub, Postgres, Sentry, issue tracker) inject roughly 30,200 schema tokens into every request, consuming 15% of a 200,000-token window before long-context 2x pricing triggers.",
      },
      {
        question: "When should I use a SKILL.md CLI skill instead of an MCP server?",
        answer:
          "Prefer SKILL.md CLI skills for stateless or local-daemon developer tools such as git, gh, vapor-browser, database queries, and test runners. The agent carries ~60 tokens of skill metadata per turn and loads the full command reference only when the task matches. Keep MCP servers for IDE clients without shell access or remote OAuth tools that cannot run as a local CLI.",
      },
      {
        question: "How do I scope MCP servers per repository in Codex CLI and Claude Code?",
        answer:
          "Place project-specific MCP definitions in .mcp.json at the repository root for Claude Code, or inside a project-scoped .codex/config.toml under [mcp_servers.<name>] for OpenAI Codex CLI, keeping global ~/.claude.json and ~/.codex/config.toml free of unused tool schemas.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[2]!,
    eyebrow: "Context engineering · Local browser-only auditor",
    lead: "Paste your CLAUDE.md or AGENTS.md file to measure per-turn token tax, detect workstation-specific path leaks or cross-harness drift, and see how much quota you save by extracting specialized runbooks into SKILL.md files. Runs 100% in your browser with zero network upload.",
    faqs: [
      {
        question: "What is the difference between CLAUDE.md and AGENTS.md?",
        answer:
          "CLAUDE.md is Claude Code's native repository memory file, while AGENTS.md is the open cross-harness standard read natively by OpenAI Codex CLI, Google Antigravity, OpenCode, and Cursor. Putting canonical rules in AGENTS.md and placing @AGENTS.md inside CLAUDE.md keeps every coding agent aligned on one file.",
      },
      {
        question: "How large should a root CLAUDE.md or AGENTS.md file be?",
        answer:
          "Aim for 300 to 800 tokens covering repository boundaries, exact typecheck/test commands, and commit or PR conventions. Because root instruction files are prepended to every turn and every subagent fork, database dumps, deployment runbooks, and UI guides belong in on-demand .claude/skills/*/SKILL.md or .agents/skills/*/SKILL.md files.",
      },
      {
        question: "Does this auditor upload my private CLAUDE.md or AGENTS.md text?",
        answer:
          "No. Token estimation and portability checks run inside your browser tab, and the text you paste is never sent anywhere. The site's page-view counts never include it.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[3]!,
    eyebrow: "Token economics · Subscription portfolio planner",
    lead: "Compare a single $20, $100, or $200 coding plan against 2x $100 seat pools and cross-vendor Claude Max + ChatGPT Pro + Google AI Ultra portfolios across 5-hour burst demand, weekly sub-caps, and banked resets.",
    faqs: [
      {
        question: "What is the difference between Claude Pro ($20), Claude Max 5x ($100), and Claude Max 20x ($200) for Claude Code?",
        answer:
          "Claude Pro ($20/month) fits light single-pane sessions, whereas Claude Max 5x ($100/month) and Max 20x ($200/month) scale 5-hour rolling token allowances by roughly 5x and 20x for heavy agentic coding. All single-account tiers still enforce one shared weekly model sub-cap, which is why full-time multi-pane engineers often pool two seats or add ChatGPT Pro in Vapor.",
      },
      {
        question: "Is one $200 Claude Max 20x plan better than two $100 Max 5x plans or adding ChatGPT Pro ($200)?",
        answer:
          "One $200 Max 20x seat delivers roughly double the monthly token volume of two $100 Max 5x seats, while two $100 seats provide two independent weekly clocks and two banked 5-hour resets. Once you spend $400/month, pairing $200 Claude Max 20x with $200 ChatGPT Pro beats two single-vendor seats because Codex CLI and Claude Code run on uncorrelated quota clocks and can adversarially review each other's pull requests.",
      },
      {
        question: "How does Vapor rotate across pooled subscriptions when a 5-hour bar hits 100%?",
        answer:
          "Wrap your harness as vapor claude, vapor codex, or vapor agy. Vapor monitors 5-hour and weekly quota headroom across every imported subscription, claims banked free resets when eligible, and swaps to your next healthy seat or fallback provider inside the same terminal pane without losing repo context.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[4]!,
    eyebrow: "Security & sandboxing · Local policy generator",
    lead: "Select the exact repository capabilities your coding agent needs and generate a scoped Claude Code .claude/settings.json policy, matched Codex CLI Seatbelt or Landlock flags, and an isolated git worktree command instead of running bare --dangerously-skip-permissions.",
    faqs: [
      {
        question: "What does claude --dangerously-skip-permissions do and why is it risky?",
        answer:
          "Passing --dangerously-skip-permissions disables all interactive tool and shell approval prompts in Claude Code. Running it directly in a home directory or primary checkout exposes ~/.ssh, ~/.aws, .env files, and remote git push credentials if untrusted test output, dependencies, or web pages contain prompt-injection payloads.",
      },
      {
        question: "What is the safest alternative to --dangerously-skip-permissions for autonomous coding?",
        answer:
          "Combine three boundaries: run each task in an isolated git worktree, check in a scoped .claude/settings.json with explicit Bash allow prefixes plus hard Read deny rules on ~/.ssh, ~/.aws, and .env*, and pair Codex CLI with OS-enforced --sandbox workspace-write (macOS Seatbelt and Linux Landlock).",
      },
      {
        question: "How do I isolate authenticated browser sessions from prompt injection?",
        answer:
          "Never attach remote debugging or automation extensions to your personal Default Chrome profile. Use Vapor Browser named profiles (--profile staging) so cookies live in a dedicated macOS WKWebsiteDataStore, and handle logins or 2FA manually via vapor-browser show --wait.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[5]!,
    eyebrow: "Multi-agent routing · Interactive routing.toml builder",
    lead: "Assign planning, implementation, adversarial diff review, and UI verification lanes across Claude Code, Codex CLI, and Antigravity, preview workload balance, and export a ready-to-use ~/.config/vapor/routing.toml.",
    faqs: [
      {
        question: "How is Vapor routing different from claude-code-router, LiteLLM, or OpenRouter?",
        answer:
          "API proxy routers intercept ANTHROPIC_BASE_URL and translate requests into pay-per-token API calls, forfeiting your $200 flat-rate subscription subsidy and risking prompt-cache misses or OAuth header mismatches. Vapor orchestrates the official native claude, codex, and agy CLIs directly over their first-party OAuth subscriptions.",
      },
      {
        question: "Why assign implementation and PR review to different coding agent vendors?",
        answer:
          "Models from the same family share blind spots on edge cases they authored. Routing implementation to Codex CLI and adversarial diff review to Claude Code (or vice versa) catches state-machine and boundary regressions before CI runs.",
      },
      {
        question: "Where does routing.toml live on macOS and Linux?",
        answer:
          "Place your global policy at ~/.config/vapor/routing.toml (with optional per-repository overrides in .vapor/routing.toml). Both Vapor.app on macOS and the vapor CLI on macOS and Linux read the same file.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[6]!,
    eyebrow: "Setup & operations · Interactive workstation bootstrapper",
    lead: "Pick your operating system, coding agent harnesses, and seat count per provider to generate a non-root shell install and update script with isolated CLAUDE_CONFIG_DIR and CODEX_HOME directories ready for Vapor pooling.",
    faqs: [
      {
        question: "How do I install Claude Code and Codex CLI without sudo npm EACCES errors?",
        answer:
          "Use Anthropic's native standalone installer (curl -fsSL https://claude.ai/install.sh | bash) so Claude Code updates its own binary under ~/.local/bin, and configure npm with a user-owned prefix (--prefix ~/.local) for @openai/codex so neither CLI touches system root directories.",
      },
      {
        question: "How do I update Claude Code, Codex CLI, and Vapor to the latest release?",
        answer:
          "Run claude update for native Claude Code builds, npm install --prefix ~/.local -g @openai/codex@latest for Codex CLI, and re-run the pinned Vapor release installer or Sparkle check for Updates inside Vapor.app on macOS.",
      },
      {
        question: "How do I sign in to multiple Claude or OpenAI accounts on one workstation?",
        answer:
          "Create separate config directories (for example, ~/.claude-seats/seat-1 and ~/.claude-seats/seat-2 via CLAUDE_CONFIG_DIR, or separate CODEX_HOME folders), sign in once per folder, and run vapor login import --all so Vapor pools them automatically.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[7]!,
    eyebrow: "Context engineering · Cliff & thinking simulator",
    lead: "Simulate how AGENTS.md preambles, MCP schemas, file reads, and extended-thinking effort levels accumulate across a multi-turn coding session, find the exact turn where 200K or 272K 2x long-context pricing fires, and compare /compact checkpoints against subagent forks.",
    faqs: [
      {
        question: "What is the context window size and 2x pricing cliff for Claude Code, Codex, and Antigravity?",
        answer:
          "Claude Opus 5.5 and Fable 5.2 apply a 2x input and cache-read rate multiplier once a single request exceeds 200,000 input tokens. OpenAI GPT-6.2 Astra and Sol apply their 2x cliff above 272,000 input tokens, and Google Gemini 4 Carbon and Ion step up 2x above 200,000 input tokens across their 1M window.",
      },
      {
        question: "Why does extended thinking or max reasoning effort drain 5-hour quota bars faster?",
        answer:
          "Extended thinking bills internal reasoning tokens at the model's full output rate ($12 to $25 per 1M tokens, never the $0.18 to $0.50 cache-read rate). Stepping from standard output to max deep reasoning can multiply per-turn output spend by 3x to 5.5x.",
      },
      {
        question: "Should I run /compact or delegate searches to subagents?",
        answer:
          "Use both. Delegating broad grep, file exploration, and verbose test triage to subagents keeps tens of thousands of transient log tokens out of your parent thread, and running /compact around 140K to 160K tokens prevents crossing the 200K 2x cliff.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[8]!,
    eyebrow: "Transcripts & privacy · Zero-upload browser scrubber",
    lead: "Paste raw Claude Code, Codex CLI, or Antigravity JSONL transcript lines to redact Bearer/API tokens and local /Users home paths, sum four-bucket prompt-cache usage, and export clean Markdown for pull requests or postmortems. Runs 100% locally in your browser.",
    faqs: [
      {
        question: "Where do Claude Code, Codex CLI, and Antigravity store local JSONL transcripts?",
        answer:
          "Claude Code writes per-project JSONL logs under ~/.claude/projects/, OpenAI Codex CLI writes session logs under ~/.codex/sessions/, and Google Antigravity writes conversation logs under ~/.gemini/antigravity-cli/brain/.",
      },
      {
        question: "Does this JSONL transcript scrubber upload any session text to a server?",
        answer:
          "No. Parsing, token summation, and regex redaction execute entirely inside your browser tab's JavaScript runtime with zero network requests. For automated machine-wide indexing with zero prompt text written to disk, run Vapor Trail (vaportown/vapor-trail) locally.",
      },
      {
        question: "Why do raw JSONL files contain sensitive paths and tokens even when .env is gitignored?",
        answer:
          "Tool outputs, stack traces, curl commands, and environment dumps printed to stdout during debugging are recorded verbatim inside local session JSONL files. Always scrub credentials and workstation paths before attaching session excerpts to public issues or PRs.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[9]!,
    eyebrow: "GEO & AI discovery · robots.txt + llms.txt builder",
    lead: "Separate pretraining crawlers (ClaudeBot, GPTBot, Google-Extended) from live citation and retrieval bots (Claude-SearchBot, OAI-SearchBot, PerplexityBot, Claude-User, ChatGPT-User), emit matching HTTP Content-Signal headers and llms.txt indexes, or paste an existing robots.txt to spot accidental AI search blocks.",
    faqs: [
      {
        question: "What is ClaudeBot and should I block it in robots.txt?",
        answer:
          "ClaudeBot is Anthropic's background web crawler used to gather public text for foundation model training, separate from Claude-SearchBot (live search citations) and Claude-User (on-demand link fetching when a user pastes a URL). If you want developer docs cited in Claude answers while opting out of pretraining, disallow ClaudeBot while explicitly allowing Claude-SearchBot and Claude-User.",
      },
      {
        question: "What is the difference between GPTBot, OAI-SearchBot, and ChatGPT-User?",
        answer:
          "OpenAI splits crawling across three distinct user-agents: GPTBot collects pretraining data, OAI-SearchBot indexes public pages for cited links in ChatGPT Search, and ChatGPT-User fetches live URLs during interactive user or Codex sessions. Blocking all three hides your product documentation from developer answers in ChatGPT.",
      },
      {
        question: "How do llms.txt and .md twins reduce token waste for coding agents?",
        answer:
          "Serving a root /llms.txt index alongside clean /docs/<slug>.md twins lets Claude Code, Codex CLI, Antigravity, and AI search fetchers read structured Markdown directly instead of parsing bloated DOM hydration scripts, cutting retrieval payload size by 5x to 10x.",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[10]!,
    eyebrow: "Security & sandboxing · NIST FIPS 203 & 204 calculator",
    lead: "Size your TLS 1.3 ClientHello (X25519MLKEM768), hybrid X-Wing E2EE key boxes, and ML-DSA-65 release signatures before wire formats freeze, and get a stack-specific migration checklist without unnecessary symmetric rewrites.",
    faqs: [
      {
        question: "Do I need to replace AES-256-GCM or SHA-256 for post-quantum readiness?",
        answer:
          "No. Grover's algorithm provides at most a quadratic speedup against symmetric ciphers and hashes, leaving AES-256-GCM with at least 128 bits of post-quantum security. Focus first on asymmetric key exchange (TLS 1.3 and E2EE key wrapping) exposed to harvest-now-decrypt-later collection.",
      },
      {
        question: "Why is X25519MLKEM768 client key_share 1,216 bytes and why does that matter?",
        answer:
          "X25519MLKEM768 (draft-ietf-tls-ecdhe-mlkem, 0x11EC) concatenates a 1,184-byte ML-KEM-768 encapsulation key with a 32-byte X25519 public key (1,216 bytes). Together with extensions, the TLS ClientHello spans ~1,580 bytes (two standard 1,500-byte Ethernet frames), so legacy middleboxes or tiny custom record buffers must handle multi-packet ClientHellos cleanly.",
      },
      {
        question: "Does rustls with the ring crypto provider negotiate post-quantum TLS?",
        answer:
          "No. ring does not implement ML-KEM. To negotiate X25519MLKEM768 in Rust, either switch rustls to aws-lc-rs with prefer-post-quantum or prepend a pure-Rust FIPS 203 ML-KEM-768 SupportedKxGroup alongside ring's X25519 (the approach Vapor uses in vapor-tls to stay inside Linux musl binary size budgets).",
      },
    ],
  },
  {
    ...TOOL_NAV_ITEMS[11]!,
    eyebrow: "Visual linting · WCAG 2.2 + APCA contrast checker",
    lead: "Audit any dark mode color palette written with CSS light-dark() and color-mix(in srgb, ...). Evaluate WCAG 2.1 and 2.2 contrast ratios (4.5:1 normal text, 3:1 large text) alongside APCA W3 0.0.98G-4g contrast, scan dark mode SVG snippets for hardcoded literals, and copy a 2 ms zero-browser node --test CI gate.",
    faqs: [
      {
        question: "What is the minimum WCAG 2.1 and 2.2 contrast ratio for normal text in dark mode?",
        answer:
          "WCAG 2.1 and WCAG 2.2 Success Criterion 1.4.3 require at least 4.5:1 contrast for normal body text and 3:1 for large text (18 pt regular or 14 pt bold) in both light and dark modes, with AAA at 7:1. Because WCAG uses a symmetric luminance formula that over-scores dim dark-mode pairs, pair the 4.5:1 floor with APCA Lc (60 Lc for content text, 45 Lc for large or bold UI).",
      },
      {
        question: "How does APCA contrast compare to WCAG 2.1 and 2.2 in a color palette contrast checker?",
        answer:
          "APCA (Accessible Perceptual Contrast Algorithm, W3 0.0.98G-4g, authored by Andrew Somers for the W3C WCAG 3 working draft) models polarity by scoring dark text on light grounds as positive +Lc and light text on dark grounds as negative -Lc. For #888888 on #000000, WCAG 2.1 and 2.2 report a passing 5.92:1 while APCA reports -38.6 Lc, flagging poor dark-mode legibility.",
      },
      {
        question: "How does this checker complement Playwright accessibility testing and axe-core?",
        answer:
          "DOM-only axe-core rules inside Playwright accessibility testing often mark SVG text fills and layered color-mix() backgrounds as incomplete, and Playwright visual regression testing locks broken dark-mode SVGs into initial baselines. Running this 2 ms zero-browser Node token gate covers every palette and polarity before Chromium boots, while vlint verifies final painted pixels, SVG fills, and layout geometry in Chromium.",
      },
    ],
  },
];

export function getToolBySlug(slug: string): ToolPageSpec | undefined {
  return TOOL_PAGES.find((t) => t.slug === slug);
}

export function renderToolsIndexMarkdown(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  return [
    "# Interactive Agent Calculators and Tools",
    "",
    "> Estimate Claude Code, Codex, and Antigravity token costs across prompt cache tiers, compare $200 plan ceilings, and measure MCP schema overhead.",
    "",
    `- Canonical URL: ${base}/tools`,
    `- Markdown URL: ${base}/tools.md`,
    `- LLM Index: ${base}/llms.txt`,
    "",
    "---",
    "",
    "## Available engineering calculators",
    "",
    ...TOOL_PAGES.map(
      (t) =>
        `### [${t.title}](${base}${t.path})\n\n${t.description}\n\n- Interactive calculator: ${base}${t.path}\n- Raw Markdown reference: ${base}${t.mdPath}\n`,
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
    const sample = computeAgentCostEstimate({
      modelId: "claude-opus-5-5",
      ...COST_PRESETS[1]!,
    });
    header.push(
      "## Reference model cache-tier pricing (USD per 1M tokens)",
      "",
      "Basis: models.dev 2026-12-06 standard-text-v1 snapshot bundled in [Vapor Trail v0.2.0](https://github.com/vaportown/vapor-trail).",
      "",
      "| Model | Harness | Fresh input | Cache read | 5m cache write | Output | Long-context cliff |",
      "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
      ...AGENT_RATE_MODELS.map(
        (m) =>
          `| \`${m.id}\` | ${m.harness} | $${m.freshInputPerM.toFixed(2)} | $${m.cacheReadPerM.toFixed(2)} | $${m.cacheWritePerM.toFixed(2)} | $${m.outputPerM.toFixed(2)} | >${Math.round(m.longContextThresholdTokens / 1000)}K (${m.longContextMultiplier}x) |`,
      ),
      "",
      "## Flat-rate coding subscription tiers vs. API ceilings",
      "",
      "| Plan | Vendor | Monthly fee | Harnesses | Published API ceiling | Quota structure |",
      "| --- | --- | ---: | --- | ---: | --- |",
      ...SUBSCRIPTION_PLAN_TIERS.map(
        (p) =>
          `| **${p.planName}** | ${p.vendor} | $${p.monthlyFeeUsd}/mo | ${p.harnesses} | ~$${p.estimatedMonthlyApiCeilingUsd.toLocaleString("en-US")}/mo | ${p.quotaStructure} |`,
      ),
      "",
      "## Sample calculation: Heavy single-agent workflow (180 turns/day, 96% cache hit rate)",
      "",
      `- **Model:** \`${sample.model.id}\` (${sample.totalMonthlyTurns.toLocaleString("en-US")} turns/month)`,
      `- **Warm cached turn:** $${sample.warmTurnUsd.toFixed(2)} vs. **Cold uncached turn:** $${sample.coldTurnUsd.toFixed(2)}`,
      `- **Monthly API cost (96% cached):** $${sample.monthlyApiCachedUsd.toFixed(0)}/mo ($${sample.monthlyApiUncachedUsd.toFixed(0)}/mo without prompt caching)`,
      `- **Realized value on $200 plan:** ${sample.realizedMultipleOn200Plan.toFixed(1)}x subscription fee`,
      "",
      "## Measure your own machine locally with Vapor Trail",
      "",
      "After a one-time install from the [Vapor Trail v0.2.0 release](https://github.com/vaportown/vapor-trail#install):",
      "",
      "```sh",
      "trail sync",
      "trail status",
      "trail fuel --month 2026-12 --fee 200",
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
      "## Typical MCP tool-schema overhead vs. progressive SKILL.md CLI skills",
      "",
      "| Category | Raw MCP tools | MCP schema tokens / turn | CLI skill alternative | SKILL.md idle tokens / turn |",
      "| --- | ---: | ---: | --- | ---: |",
      ...MCP_SERVER_PROFILES.map(
        (s) =>
          `| ${s.name} | ${s.toolCount} | ${s.mcpSchemaTokens.toLocaleString("en-US")} tok | \`${s.cliAlternativeName}\` | ${s.skillFrontmatterTokens} tok |`,
      ),
      "",
      "## Sample 5-server stack (120 turns/day across 22 workdays)",
      "",
      `- **Fixed MCP schema preamble on every turn:** ${sampleMcp.mcpFixedSchemaTokensPerTurn.toLocaleString("en-US")} tokens (${sampleMcp.contextPctOf200kWindow.toFixed(1)}% of a 200K context window) across ${sampleMcp.totalMcpTools} tool schemas`,
      `- **SKILL.md idle frontmatter preamble:** ${sampleMcp.cliFixedFrontmatterTokensPerTurn} tokens/turn`,
      `- **Monthly tool context volume:** ${sampleMcp.mcpMonthlyTokensM.toFixed(1)}M tokens (MCP) vs. ${sampleMcp.cliMonthlyTokensM.toFixed(1)}M tokens (CLI skills), a **${sampleMcp.reductionMultiple.toFixed(1)}x reduction**`,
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
      "## Recommended root instruction budgets",
      "",
      "| Tier | Token range / turn | Best contents | Move out to `SKILL.md` |",
      "| --- | --- | --- | --- |",
      "| **Lean** | 150 to 800 tok | Architecture boundaries, build/test commands, PR gates | Specialized deploy, SQL, & browser runbooks |",
      "| **Moderate** | 801 to 2,200 tok | Monorepo package map + shared style rules | Full API schemas & historical postmortems |",
      "| **Heavy** | > 2,200 tok | Causes unnecessary prompt tax across parent & subagent forks | Split into `.agents/skills/<topic>/SKILL.md` |",
      "",
      "## Sample comparison (180 turns/day across 22 workdays)",
      "",
      `- **Lean portable AGENTS.md:** ~${leanAudit.estimatedTokens} tokens/turn (${leanAudit.monthlyTokensM.toFixed(2)}M monthly tokens)`,
      `- **Kitchen-sink CLAUDE.md:** ~${bloatedAudit.estimatedTokens} tokens/turn (${bloatedAudit.monthlyTokensM.toFixed(2)}M monthly tokens)`,
      "",
      "## Zero-drift cross-harness bridge",
      "",
      "```sh",
      "# Keep canonical instructions in AGENTS.md (read by Codex CLI & Antigravity)",
      "# Reference it in one line from CLAUDE.md (expanded natively by Claude Code):",
      "printf '@AGENTS.md\\n' > CLAUDE.md",
      "```",
      "",
    );
  } else if (tool.slug === "subscription-pool-planner") {
    header.push(
      "## Coding subscription portfolio matrix",
      "",
      "| Portfolio | Monthly fee | Harnesses | 5-hour burst turns | Monthly API ceiling | Independent vendor clocks |",
      "| --- | ---: | --- | ---: | ---: | ---: |",
      ...SUBSCRIPTION_POOL_PORTFOLIOS.map(
        (p) =>
          `| **${p.label}** | $${p.monthlyFeeUsd}/mo | ${p.harnesses} | ~${p.fiveHourBurstTurns.toLocaleString("en-US")} turns | ~$${p.monthlyApiCeilingUsd.toLocaleString("en-US")}/mo | ${p.vendorCount} |`,
      ),
      "",
    );
  } else if (tool.slug === "agent-sandbox-policy-builder") {
    const samplePolicy = buildAgentSandboxPolicy({
      enabledCapabilityIds: ["run-tests", "git-local", "loopback-server", "vapor-browser"],
      useGitWorktree: true,
      unattendedMission: false,
    });
    header.push(
      "## Recommended scoped `.claude/settings.json` baseline",
      "",
      "```json",
      samplePolicy.claudeSettingsJson,
      "```",
      "",
      "## Matched Codex CLI Seatbelt / Landlock invocation",
      "",
      "```sh",
      samplePolicy.codexCommand,
      "```",
      "",
    );
  } else if (tool.slug === "routing-toml-simulator") {
    const sampleRoute = simulateRoutingConfig({
      assignments: {},
      rotateAtQuotaPct: 88,
      enforceCrossVendorReview: true,
    });
    header.push(
      "## Reference `~/.config/vapor/routing.toml`",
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
      "## Reference macOS Apple silicon multi-account bootstrap",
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
      "## Sample 30-turn Opus 5.5 session (high thinking, 12K MCP schemas)",
      "",
      `- **Unbounded 200K cliff turn:** Turn ${sampleSim.cliffTurnUnbounded ?? "none"} ($${sampleSim.unboundedSessionUsd.toFixed(2)} session cost)`,
      `- **With subagent forks + /compact:** Peak ${sampleSim.peakContextTokens.toLocaleString("en-US")} tokens, $${sampleSim.sessionUsd.toFixed(2)} session cost (${sampleSim.savingsPct}% saved)`,
      "",
    );
  } else if (tool.slug === "agent-transcript-markdown-scrubber") {
    const sampleScrub = scrubTranscriptToMarkdown(TRANSCRIPT_SAMPLE_JSONL);
    header.push(
      "## Sample scrubbed Markdown output",
      "",
      "```markdown",
      sampleScrub.markdown,
      "```",
      "",
    );
  } else if (tool.slug === "llms-txt-and-ai-crawler-validator") {
    const samplePolicy = buildAiCrawlerPolicy({
      siteOrigin: "https://vapor.town",
      siteName: "VAPOR.TOWN",
      siteSummary:
        "Pool AI subscriptions, rotate stalled coding agents in place, and share isolated WebKit sign-ins.",
      allowTrainingBots: true,
      allowSearchBots: true,
      allowUserFetchBots: true,
      privateDisallowPaths: ["/api/", "/auth/"],
      docsPaths: ["/docs/getting-started.md", "/models.md", "/templates.md"],
    });
    header.push(
      "## AI crawler user-agent reference matrix",
      "",
      "| User-Agent | Vendor | Role | Purpose |",
      "| --- | --- | --- | --- |",
      ...AI_CRAWLER_AGENTS.map(
        (b) => `| \`${b.userAgent}\` | ${b.vendor} | ${b.role} | ${b.summary} |`,
      ),
      "",
      "## Sample search-ready `robots.txt` & `Content-Signal` header",
      "",
      "```txt",
      `# HTTP Header: ${samplePolicy.contentSignalHeader}`,
      samplePolicy.robotsTxt,
      "```",
      "",
    );
  } else if (tool.slug === "post-quantum-readiness-calculator") {
    const samplePlan = buildPqcReadinessPlan({
      stack: "multi-surface",
      horizon: "multi-year",
      hasRemoteTls: true,
      hasE2eeBoxes: true,
      hasSignedUpdates: true,
      hasPasskeys: true,
    });
    header.push(
      "## NIST FIPS 203 & 204 wire-size reference",
      "",
      "| Algorithm | Standard | Public Key | Ciphertext / Sig | Priority |",
      "| --- | --- | --- | --- | --- |",
      ...PQC_ALGORITHM_SPECS.map(
        (a) =>
          `| ${a.name} | ${a.standard} | ${a.publicKeyBytes} B | ${a.ciphertextOrSigBytes} B | ${a.hndlPriority} |`,
      ),
      "",
      "## Multi-surface migration checklist",
      "",
      ...samplePlan.actions.map((act) => `- ${act}`),
      "",
    );
  } else if (tool.slug === "theme-contrast-checker") {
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
          `| **${palette}/${polarity}** | ${subset.length} | ${minWcagRow.wcagRatio.toFixed(2)}:1 (${minWcagRow.label}) | ${minApcaRow.apcaLc.toFixed(1)} Lc (${minApcaRow.label}) |`,
        );
      }
    }
    const sampleTest = generateContrastNodeTest({
      palettes: audit.palettes,
      pairs: vaporPreset.pairs.slice(0, 6),
      minWcag: 4.5,
      minApca: 45,
    });
    header.push(
      "## Vapor 5-palette x 2-polarity contrast matrix",
      "",
      "| Theme mode | Evaluated pairs | Tightest WCAG 2.1 ratio | Tightest APCA W3 0.0.98G-4g Lc |",
      "| --- | ---: | --- | --- |",
      ...modeSummaryLines,
      "",
      "## Drop-in zero-browser `node --test` CI gate",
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
