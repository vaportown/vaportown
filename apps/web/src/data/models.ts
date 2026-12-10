// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { MODEL_NAV_ITEMS, type ModelNavItem } from "./model-nav";

export interface ModelRateRow {
  readonly label: string;
  readonly uncachedInputPerM: string;
  readonly outputPerM: string;
  readonly cacheReadPerM: string;
  readonly cacheWritePerM: string;
  readonly planBenchmark: string;
  readonly contextWindow: string;
}

export interface ModelFaq {
  readonly question: string;
  readonly answer: string;
}

export interface ModelPageSpec extends ModelNavItem {
  readonly verifiedAt: string;
  readonly relatedDocSlug: string;
  readonly relatedToolSlug: string;
  readonly faqs: readonly ModelFaq[];
  readonly trailSnippet: string;
  readonly highlights: readonly string[];
  readonly summary: string;
  readonly rateTable: readonly ModelRateRow[];
  readonly defaultSimulator: {
    readonly inputUsdPerM: number;
    readonly cacheWriteUsdPerM: number;
    readonly cacheReadUsdPerM: number;
    readonly outputUsdPerM: number;
    readonly planFeeUsd: number;
    readonly defaultContextTokens: number;
    readonly defaultOutputTokens: number;
    readonly defaultCacheHitPct: number;
  };
}

interface ModelDetail {
  readonly verifiedAt: string;
  readonly relatedDocSlug: string;
  readonly relatedToolSlug: string;
  readonly faqs: readonly ModelFaq[];
  readonly trailSnippet: string;
  readonly highlights: readonly string[];
  readonly summary: string;
  readonly rateTable: readonly ModelRateRow[];
  readonly defaultSimulator: ModelPageSpec["defaultSimulator"];
}

const VERIFIED_DATE = "2026-12-08";

const MODEL_DETAILS: Record<string, ModelDetail> = {
  "claude-code-pricing-and-token-rates": {
    verifiedAt: VERIFIED_DATE,
    summary:
      "Claude Code runs either against a flat-rate Anthropic coding plan (Pro at $20/mo, Max 5x at $100/mo, or Max 20x at $200/mo) or against pay-as-you-go Anthropic Console, AWS Bedrock, or Google Vertex AI credentials. Because coding sessions re-read a 60K to 180K repository prefix on every turn, prompt-cache hit rates govern 85% to 97% of real token spend.",
    defaultSimulator: {
      inputUsdPerM: 5.0,
      cacheWriteUsdPerM: 6.25,
      cacheReadUsdPerM: 0.5,
      outputUsdPerM: 25.0,
      planFeeUsd: 200,
      defaultContextTokens: 110_000,
      defaultOutputTokens: 1_800,
      defaultCacheHitPct: 95,
    },
    rateTable: [
      {
        label: "Claude Pro ($20/mo)",
        contextWindow: "200K standard",
        uncachedInputPerM: "Included in 5h bar",
        cacheWritePerM: "Included in 5h bar",
        cacheReadPerM: "Included in 5h bar",
        outputPerM: "Included in 5h bar",
        planBenchmark: "Light daily edits; hits 5-hour stop fastest on Opus turns",
      },
      {
        label: "Claude Max 5x ($100/mo)",
        contextWindow: "200K standard",
        uncachedInputPerM: "5x Pro 5h allowance",
        cacheWritePerM: "5x Pro 5h allowance",
        cacheReadPerM: "5x Pro 5h allowance",
        outputPerM: "5x Pro 5h allowance",
        planBenchmark: "Two pooled $100 plans give independent 5h reset timers",
      },
      {
        label: "Claude Max 20x ($200/mo)",
        contextWindow: "200K / 1M beta",
        uncachedInputPerM: "20x Pro 5h allowance",
        cacheWritePerM: "20x Pro 5h allowance",
        cacheReadPerM: "20x Pro 5h allowance",
        outputPerM: "20x Pro 5h allowance",
        planBenchmark: "$2,400 to $11,700/mo equivalent API list value at full use",
      },
      {
        label: "Claude Opus API (<=200K)",
        contextWindow: "200K cliff",
        uncachedInputPerM: "$5.00 / 1M",
        cacheWritePerM: "$6.25 / 1M (5m TTL)",
        cacheReadPerM: "$0.50 / 1M (0.1x)",
        outputPerM: "$25.00 / 1M",
        planBenchmark: "Cold 110K turn ~$0.73; warm 95% cached turn ~$0.12",
      },
      {
        label: "Claude Sonnet API (<=200K)",
        contextWindow: "200K / 1M (>200K 2x)",
        uncachedInputPerM: "$3.00 / 1M",
        cacheWritePerM: "$3.75 / 1M (5m TTL)",
        cacheReadPerM: "$0.30 / 1M (0.1x)",
        outputPerM: "$15.00 / 1M",
        planBenchmark: "Warm 95% cached 110K turn ~$0.07; >200K doubles input rate",
      },
    ],
    highlights: [
      "A warm 110K-token Claude Code turn with a 95% prompt-cache hit costs roughly 10 to 12 cents at API list rates, whereas an uncached cold turn after a >5-minute pause costs 70+ cents.",
      "Crossing 200K input tokens triggers long-context tiered pricing (2x input, 1.5x output) on API keys and drains flat-rate 5-hour percentage bars twice as fast.",
      "Vapor Trail reads ~/.claude/projects/**/*.jsonl locally with zero prompt text stored on disk and prices every turn across all four cache buckets in cents.",
    ],
    trailSnippet: `brew install vaportown/tap/vapor-trail
trail sync
trail status --days 30
trail badge --markdown --days 30 --fee 200`,
    faqs: [
      {
        question: "Is Claude Code cheaper on a $200 Max plan or an Anthropic API key?",
        answer:
          "For sustained daily repository engineering (50+ turns per workday), Claude Max 20x ($200/mo) routinely delivers $1,500 to $8,000+ in equivalent API tokens, representing an 8x to 40x subsidy over pay-per-token API billing. Pay-as-you-go API keys remain cheaper only for sporadic usage below ~1,500 warm turns per month or bursty headless CI pipelines.",
      },
      {
        question: "Why does Claude Code cost spike after a 10-minute coffee break?",
        answer:
          "Anthropic's default ephemeral prompt cache carries a 5-minute TTL. When you resume after 5 minutes of inactivity, the entire 80K to 150K prefix must be re-written at 1.25x base input cost instead of read at 0.1x cache-read cost, making that single turn up to 12x more expensive than an active loop turn.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "coding-agent-pricing-and-quotas",
  },
  "claude-pro-vs-max-5x-20x": {
    verifiedAt: VERIFIED_DATE,
    summary:
      "Anthropic offers three individual tiers that unlock native Claude Code in the terminal: Pro ($20/mo), Max 5x ($100/mo), and Max 20x ($200/mo). Choosing between one $200 Max 20x plan, two pooled $100 Max 5x plans, or a cross-provider $200 Claude + $200 Codex pool depends on whether you hit 5-hour burst stops or 7-day rolling model caps.",
    defaultSimulator: {
      inputUsdPerM: 5.0,
      cacheWriteUsdPerM: 6.25,
      cacheReadUsdPerM: 0.5,
      outputUsdPerM: 25.0,
      planFeeUsd: 100,
      defaultContextTokens: 95_000,
      defaultOutputTokens: 1_500,
      defaultCacheHitPct: 94,
    },
    rateTable: [
      {
        label: "Claude Pro ($20/mo)",
        contextWindow: "1x baseline 5h window",
        uncachedInputPerM: "$20 flat monthly",
        cacheWritePerM: "5-hour rolling bar",
        cacheReadPerM: "7-day rolling cap",
        outputPerM: "Sonnet-first recommended",
        planBenchmark: "Breaks even vs API after ~280 warm Sonnet turns/month",
      },
      {
        label: "Claude Max 5x ($100/mo)",
        contextWindow: "5x Pro 5h window",
        uncachedInputPerM: "$100 flat monthly",
        cacheWritePerM: "5-hour rolling bar",
        cacheReadPerM: "Dedicated Opus sub-cap",
        outputPerM: "Sonnet + Opus daily work",
        planBenchmark: "Breaks even vs API after ~900 warm Opus/Sonnet turns/month",
      },
      {
        label: "Claude Max 20x ($200/mo)",
        contextWindow: "20x Pro 5h window",
        uncachedInputPerM: "$200 flat monthly",
        cacheWritePerM: "4x Max-5x capacity/dollar",
        cacheReadPerM: "Highest Opus weekly ceiling",
        outputPerM: "Full-day multi-worktree loops",
        planBenchmark: "4x the quota of Max 5x for 2x the monthly price",
      },
      {
        label: "Claude Max 20x + ChatGPT Pro ($400 pool)",
        contextWindow: "Cross-provider failover",
        uncachedInputPerM: "$400 combined pool",
        cacheWritePerM: "Independent vendor clouds",
        cacheReadPerM: "Independent 5h & 7d clocks",
        outputPerM: "Zero downtime on 429 or 529",
        planBenchmark: "Vapor swaps stalled Claude panes onto Codex in place",
      },
    ],
    highlights: [
      "Max 20x ($200) delivers 4x the token capacity of Max 5x ($100) for only 2x the price, making one Max 20x superior to two Max 5x plans on raw weekly volume.",
      "Once you already hold one Max 20x ($200), adding a $200 ChatGPT Pro Codex subscription inside Vapor beats buying a second same-vendor plan because it protects against Anthropic 529 brownouts and model-specific weekly caps.",
      "Keep sessions below 160K tokens with /compact and subagent search forks so a single bloated context does not burn an entire 5-hour window in twelve turns.",
    ],
    trailSnippet: `# Compare your actual 30-day API-equivalent spend against $20, $100, and $200 plans
trail sync
trail status --days 30
vapor pool list`,
    faqs: [
      {
        question: "Is Claude Max 20x worth $200/month over Max 5x at $100/month?",
        answer:
          "Yes if you hit the Max 5x 5-hour limit more than twice a week. Because Max 20x provides 20x Pro capacity at $200 (1x capacity per $10) while Max 5x provides 5x capacity at $100 (1x capacity per $20), Max 20x doubles your quota per dollar.",
      },
      {
        question: "What happens when Claude Max hits a 5-hour or weekly quota stop inside Vapor?",
        answer:
          "Vapor detects the limit stop on the terminal pane, writes a compact handoff summary of the active Git worktree state, and rotates the pane live onto your healthiest backup login or cross-provider Codex/Antigravity harness without losing your place.",
      },
    ],
    relatedToolSlug: "subscription-pool-planner",
    relatedDocSlug: "in-place-rotation",
  },
  "claude-opus-and-sonnet-api-pricing": {
    verifiedAt: VERIFIED_DATE,
    summary:
      "Anthropic prices Claude Opus and Claude Sonnet API calls across four distinct token buckets rather than a single blended input number: uncached input, 5-minute or 1-hour cache writes, cache reads (discounted 90% to 0.1x base input), and generated output tokens.",
    defaultSimulator: {
      inputUsdPerM: 3.0,
      cacheWriteUsdPerM: 3.75,
      cacheReadUsdPerM: 0.3,
      outputUsdPerM: 15.0,
      planFeeUsd: 200,
      defaultContextTokens: 120_000,
      defaultOutputTokens: 2_000,
      defaultCacheHitPct: 96,
    },
    rateTable: [
      {
        label: "Claude Sonnet (<=200K context)",
        contextWindow: "Up to 200K input",
        uncachedInputPerM: "$3.00 / 1M",
        cacheWritePerM: "$3.75 / 1M (1.25x)",
        cacheReadPerM: "$0.30 / 1M (0.10x)",
        outputPerM: "$15.00 / 1M",
        planBenchmark: "Workhorse implementation & test-loop model",
      },
      {
        label: "Claude Sonnet (>200K long context)",
        contextWindow: "200K to 1M input",
        uncachedInputPerM: "$6.00 / 1M (2x cliff)",
        cacheWritePerM: "$7.50 / 1M",
        cacheReadPerM: "$0.60 / 1M",
        outputPerM: "$22.50 / 1M (1.5x cliff)",
        planBenchmark: "Compact before 180K to avoid 2x cliff on every turn",
      },
      {
        label: "Claude Opus (<=200K context)",
        contextWindow: "Up to 200K input",
        uncachedInputPerM: "$5.00 / 1M",
        cacheWritePerM: "$6.25 / 1M (1.25x)",
        cacheReadPerM: "$0.50 / 1M (0.10x)",
        outputPerM: "$25.00 / 1M",
        planBenchmark: "Architecture planning, subtle concurrency bugs, diff review",
      },
      {
        label: "Claude Haiku (fast subagents)",
        contextWindow: "Up to 200K input",
        uncachedInputPerM: "$1.00 / 1M",
        cacheWritePerM: "$1.25 / 1M",
        cacheReadPerM: "$0.10 / 1M",
        outputPerM: "$5.00 / 1M",
        planBenchmark: "Read-only file discovery & high-volume subagent fan-out",
      },
    ],
    highlights: [
      "Ignoring the 4-bucket cache split overstates coding-agent API spend by 6x to 9x because 95%+ of input tokens in an active editing session hit cache_read_input_tokens at 0.1x base cost.",
      "Extended thinking tokens bill as output tokens ($15/M on Sonnet, $25/M on Opus), making unbounded thinking budgets the #1 hidden cost driver on warm cached turns.",
      "Keep AGENTS.md and MCP tool schemas lean: 25,000 tokens of unused MCP JSON schemas add extra cache-write and cache-read charges to every turn of every session.",
    ],
    trailSnippet: `# Inspect exact four-bucket token totals from local JSONL logs
trail sync
trail turns --limit 20`,
    faqs: [
      {
        question: "How does Anthropic's 200K context pricing cliff work?",
        answer:
          "When total input tokens on a request (uncached + cache_write + cache_read) exceed 200,000 tokens, the higher >200K rate applies to the entire request, not only the tokens above 200,000. Running /compact around 150K to 170K tokens avoids that step-function jump.",
      },
      {
        question: "Are extended thinking tokens billed as input or output?",
        answer:
          "Extended thinking tokens are generated by the model prior to the visible answer and are billed at the model's output token rate ($15/M on Sonnet, $25/M on Opus).",
      },
    ],
    relatedToolSlug: "context-window-and-compaction-simulator",
    relatedDocSlug: "context-engineering-compaction-and-subagents",
  },
  "claude-team-and-enterprise-coding": {
    verifiedAt: VERIFIED_DATE,
    summary:
      "Engineering organizations adopting Claude Code choose between Claude Team Standard vs. Premium seats, Enterprise agreements with SSO/SCIM and zero-data-retention controls, or metered cloud API billing through AWS Bedrock and Google Vertex AI.",
    defaultSimulator: {
      inputUsdPerM: 5.0,
      cacheWriteUsdPerM: 6.25,
      cacheReadUsdPerM: 0.5,
      outputUsdPerM: 25.0,
      planFeeUsd: 150,
      defaultContextTokens: 115_000,
      defaultOutputTokens: 1_900,
      defaultCacheHitPct: 95,
    },
    rateTable: [
      {
        label: "Claude Team Standard ($25-$30/mo)",
        contextWindow: "Chat & Cowork workspace",
        uncachedInputPerM: "5-seat minimum",
        cacheWritePerM: "Shared workspace projects",
        cacheReadPerM: "Admin billing & SSO",
        outputPerM: "Does not bundle heavy CLI quota",
        planBenchmark: "Product, design, & light web/desktop Claude Cowork",
      },
      {
        label: "Claude Team Premium ($150/mo)",
        contextWindow: "Bundles Claude Code CLI",
        uncachedInputPerM: "Elevated 5h CLI quota",
        cacheWritePerM: "Centralized org billing",
        cacheReadPerM: "No training on org data",
        outputPerM: "Pay-per-token overflow option",
        planBenchmark: "Primary seat tier for full-time software engineers",
      },
      {
        label: "Claude Enterprise (Custom)",
        contextWindow: "Extended context + SCIM",
        uncachedInputPerM: "Custom commit + audit API",
        cacheWritePerM: "SSO, SCIM, role controls",
        cacheReadPerM: "Custom retention policies",
        outputPerM: "Dedicated capacity options",
        planBenchmark: "Regulated enterprises requiring compliance & audit controls",
      },
      {
        label: "Bedrock / Vertex AI Metered API",
        contextWindow: "VPC-isolated IAM billing",
        uncachedInputPerM: "List API or committed discount",
        cacheWritePerM: "1.25x base input",
        cacheReadPerM: "0.10x base input",
        outputPerM: "No 5-hour consumer stop",
        planBenchmark: "Uncapped CI/CD & cloud VPC workloads; 3x-10x pricier for heavy dev",
      },
    ],
    highlights: [
      "Full-time engineers running 80+ daily CLI turns routinely consume $1,200 to $4,000/month at Bedrock or Console API list prices, making $150 Team Premium or $200 Max seats 8x to 20x cheaper per engineer.",
      "Before committing to an annual Enterprise or Bedrock spend floor, ask engineers to run Vapor Trail locally for 14 days so procurement sees real four-bucket token utilization with zero source code leaving laptops.",
      "Corporate networks that block niche .town domains can access every Vapor guide, calculator, and relay endpoint directly at https://vaportown.co.",
    ],
    trailSnippet: `# Measure real workstation API-equivalent spend with zero code or prompt upload
brew install vaportown/tap/vapor-trail
trail sync && trail status --days 14`,
    faqs: [
      {
        question: "Does Claude Team Standard include Claude Code terminal access?",
        answer:
          "Team Standard covers web/desktop Claude and Cowork collaboration, while heavy native Claude Code CLI engineering requires Team Premium seats (or API overflow billing enabled by an organization administrator).",
      },
      {
        question: "How can engineering managers audit whether $150 Premium seats beat Bedrock API keys?",
        answer:
          "Run trail sync && trail status --days 30 on developer workstations. Vapor Trail computes exact API-equivalent dollar spend from local token metadata without storing or transmitting a single byte of prompt text or proprietary code.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "claude-code-auto-mode-and-permission-guardrails",
  },
  "cursor-pro-ultra-and-business-pricing": {
    verifiedAt: VERIFIED_DATE,
    summary:
      "Cursor moved from simple 500-fast-request counters to dollar-denominated monthly model-credit pools across Pro ($20/mo), Pro+ ($60/mo), Ultra ($200/mo), and Teams ($40/user/mo). Understanding how IDE credit pools compare against native CLI subscriptions (Claude Max, ChatGPT Pro, Google AI Ultra) prevents mid-sprint overage bills.",
    defaultSimulator: {
      inputUsdPerM: 3.0,
      cacheWriteUsdPerM: 3.75,
      cacheReadUsdPerM: 0.3,
      outputUsdPerM: 15.0,
      planFeeUsd: 20,
      defaultContextTokens: 85_000,
      defaultOutputTokens: 1_400,
      defaultCacheHitPct: 92,
    },
    rateTable: [
      {
        label: "Cursor Pro ($20/mo)",
        contextWindow: "Tab autocomplete + credit pool",
        uncachedInputPerM: "$20 API credit pool + bonus",
        cacheWritePerM: "Metered at model API rates",
        cacheReadPerM: "Auto-router extends runway",
        outputPerM: "Usage-based overage opt-in",
        planBenchmark: "Best $20 inline Tab & surgical multi-file editor",
      },
      {
        label: "Cursor Pro+ ($60/mo)",
        contextWindow: "Expanded frontier pool",
        uncachedInputPerM: "~3x Pro frontier allowance",
        cacheWritePerM: "Metered at model API rates",
        cacheReadPerM: "Supports Opus, GPT, Gemini",
        outputPerM: "Usage-based overage opt-in",
        planBenchmark: "Mid-tier daily Composer editing without Max-mode marathons",
      },
      {
        label: "Cursor Ultra ($200/mo)",
        contextWindow: "20x Pro frontier pool",
        uncachedInputPerM: "$200 multi-model IDE pool",
        cacheWritePerM: "Priority background agents",
        cacheReadPerM: "All frontier models in 1 UI",
        outputPerM: "Usage-based overage opt-in",
        planBenchmark: "All-in-IDE convenience; lower raw token subsidy than native CLIs",
      },
      {
        label: "Cursor Pro ($20) + Native CLI ($200)",
        contextWindow: "Split IDE + Terminal stack",
        uncachedInputPerM: "$220 combined monthly",
        cacheWritePerM: "Cursor handles Tab & diffs",
        cacheReadPerM: "Claude Max / Codex Pro runs loops",
        outputPerM: "Highest combined token yield",
        planBenchmark: "Dominant setup for high-output multi-worktree engineers",
      },
    ],
    highlights: [
      "Because Cursor must pay upstream model labs for frontier API tokens, first-party native CLI plans (Claude Max 20x, ChatGPT Pro Codex) consistently deliver higher raw token ceilings per $200 than third-party wrappers.",
      "Pairing a $20 Cursor Pro subscription (for instant Tab completions and inline visual diffs) with a $200 native CLI pool in Vapor avoids burning Cursor credits on 100-turn test-and-compile loops.",
      "Background cloud agents in Cursor bill VM and token usage separately from local terminal worktrees.",
    ],
    trailSnippet: `# Run heavy multi-worktree agent loops in Vapor while keeping $20 Cursor for inline diffs
vapor launch claude --worktree feat/auth
vapor launch codex --worktree review/auth`,
    faqs: [
      {
        question: "Why do Cursor Pro credits run out faster in Max context mode?",
        answer:
          "Max mode expands context windows and disables aggressive truncation, pushing frontier Opus or GPT turns past 150K to 200K tokens where each uncached or long-context turn draws dozens of cents to over a dollar from your monthly credit pool.",
      },
      {
        question: "Should I buy Cursor Ultra ($200) or keep Cursor Pro ($20) plus Claude Max ($200)?",
        answer:
          "If your heavy token burn comes from autonomous test, build, and refactor loops, keeping Cursor Pro ($20) for Tab autocomplete while running autonomous loops on a native $200 Claude Max or ChatGPT Pro CLI inside Vapor typically yields significantly more monthly frontier tokens.",
      },
    ],
    relatedToolSlug: "subscription-pool-planner",
    relatedDocSlug: "git-worktrees-for-coding-agents",
  },
  "openai-codex-and-gpt-api-pricing": {
    verifiedAt: VERIFIED_DATE,
    summary:
      "OpenAI powers Codex CLI both through flat-rate ChatGPT subscriptions (Plus at $20/mo, Pro at $200/mo, Team, and Enterprise) and through OpenAI Platform API keys featuring automatic prefix prompt caching (50% to 75%+ cached-input discounts) and 272K to 1M context windows.",
    defaultSimulator: {
      inputUsdPerM: 2.0,
      cacheWriteUsdPerM: 2.0,
      cacheReadUsdPerM: 0.5,
      outputUsdPerM: 8.0,
      planFeeUsd: 200,
      defaultContextTokens: 105_000,
      defaultOutputTokens: 1_600,
      defaultCacheHitPct: 93,
    },
    rateTable: [
      {
        label: "ChatGPT Plus ($20/mo) · Codex CLI",
        contextWindow: "Local Seatbelt / Landlock CLI",
        uncachedInputPerM: "Included in 5h + weekly quota",
        cacheWritePerM: "Automatic server prefix cache",
        cacheReadPerM: "Automatic server prefix cache",
        outputPerM: "Reasoning effort selectable",
        planBenchmark: "Strongest $20 adversarial diff reviewer & second opinion",
      },
      {
        label: "ChatGPT Pro ($200/mo) · Codex CLI",
        contextWindow: "High-ceiling 5h + weekly pool",
        uncachedInputPerM: "$200 flat monthly",
        cacheWritePerM: "Earned quota reset banking",
        cacheReadPerM: "High-reasoning xhigh passes",
        outputPerM: "Cloud & local CLI included",
        planBenchmark: "$3,500 to $4,400+/mo API-equivalent coding value",
      },
      {
        label: "OpenAI Frontier GPT / Codex API",
        contextWindow: "Up to 1M (272K cliff on select)",
        uncachedInputPerM: "$1.75 - $2.50 / 1M",
        cacheWritePerM: "$0 surcharge (auto-cached)",
        cacheReadPerM: "$0.25 - $0.50 / 1M (75%-90% off)",
        outputPerM: "$8.00 - $10.00 / 1M",
        planBenchmark: "Zero cache-write surcharge makes API bursts economical",
      },
      {
        label: "OpenAI Mini / Fast Coding API",
        contextWindow: "Up to 1M tokens",
        uncachedInputPerM: "$0.25 - $0.40 / 1M",
        cacheWritePerM: "$0 surcharge (auto-cached)",
        cacheReadPerM: "$0.025 - $0.10 / 1M",
        outputPerM: "$1.60 - $2.00 / 1M",
        planBenchmark: "High-throughput CI triage & lint/test repair",
      },
    ],
    highlights: [
      "Unlike Anthropic's 1.25x cache-write surcharge, OpenAI charges zero extra fee on cache writes and discounts matching >=1,024-token prefixes automatically.",
      "Codex CLI memberships accrue claimable quota resets; Vapor's local background daemon (vapord) can redeem eligible Codex resets automatically over app-server JSON-RPC.",
      "Vapor Trail parses ~/.codex/sessions/**/*.jsonl locally to price cached_input, uncached_input, and reasoning_output tokens in cents.",
    ],
    trailSnippet: `# Price local Codex CLI JSONL transcripts and inspect cache hit rates
trail sync
trail status --provider openai --days 30`,
    faqs: [
      {
        question: "Does OpenAI charge a cache-write fee for prompt caching?",
        answer:
          "No. OpenAI routes requests with matching >=1,024-token prefixes automatically and applies the cached-input discount (50% to 90% off depending on model family) with zero cache-write premium.",
      },
      {
        question: "How does Codex CLI quota reset claiming work in Vapor?",
        answer:
          "When an OpenAI coding plan banks an eligible quota reset, Vapor for Mac and vapord detect the limit boundary and redeem the banked reset over Codex's local app-server JSON-RPC protocol so active Missions continue without manual clicks.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "reset-claiming",
  },
  "google-gemini-api-and-ai-ultra-pricing": {
    verifiedAt: VERIFIED_DATE,
    summary:
      "Google delivers coding models through Gemini API / Vertex AI (featuring 1M to 2M context windows with a 200K pricing tier boundary) and through Google AI Pro ($20/mo) and Google AI Ultra ($250/mo) plans that power Google Antigravity IDE, agy CLI, and Gemini CLI.",
    defaultSimulator: {
      inputUsdPerM: 1.25,
      cacheWriteUsdPerM: 1.25,
      cacheReadUsdPerM: 0.31,
      outputUsdPerM: 10.0,
      planFeeUsd: 250,
      defaultContextTokens: 140_000,
      defaultOutputTokens: 1_800,
      defaultCacheHitPct: 90,
    },
    rateTable: [
      {
        label: "Gemini Pro API (<=200K prompts)",
        contextWindow: "Up to 200K tokens",
        uncachedInputPerM: "$1.25 / 1M",
        cacheWritePerM: "Implicit + explicit context cache",
        cacheReadPerM: "$0.125 - $0.31 / 1M",
        outputPerM: "$10.00 / 1M (incl. thinking)",
        planBenchmark: "Strong multimodal & repository-wide reasoning value",
      },
      {
        label: "Gemini Pro API (>200K to 1M-2M)",
        contextWindow: "200K to 2M tokens",
        uncachedInputPerM: "$2.50 / 1M (2x tier)",
        cacheWritePerM: "Storage billed per hour if explicit",
        cacheReadPerM: "$0.25 - $0.625 / 1M",
        outputPerM: "$15.00 / 1M",
        planBenchmark: "Whole-monorepo & video/PDF ingestion without chunking",
      },
      {
        label: "Gemini Flash API",
        contextWindow: "Up to 1M tokens",
        uncachedInputPerM: "$0.15 - $0.30 / 1M",
        cacheWritePerM: "Implicit prefix cache",
        cacheReadPerM: "$0.0375 - $0.075 / 1M",
        outputPerM: "$0.60 - $2.50 / 1M",
        planBenchmark: "Sub-second subagent search, grep, and test summarization",
      },
      {
        label: "Google AI Ultra ($250/mo) · Antigravity",
        contextWindow: "20x AI Pro ceiling",
        uncachedInputPerM: "$250 flat monthly",
        cacheWritePerM: "Antigravity IDE + agy CLI",
        cacheReadPerM: "Multi-model subagent pools",
        outputPerM: "3,400 to 10,400+/mo API value",
        planBenchmark: "Third independent cloud pillar in a 3-provider Vapor pool",
      },
    ],
    highlights: [
      "Like Anthropic, Gemini Pro API pricing doubles input rates once a prompt crosses 200,000 tokens ($1.25/M -> $2.50/M), so 1M-token dumps should be reserved for genuinely cross-cutting audits.",
      "Explicit Gemini context caching adds an hourly token-storage charge ($1.00 to $4.50 per 1M tokens/hour), whereas implicit prefix caching carries zero storage fee.",
      "Pooling Google Antigravity (agy) alongside Claude Code and Codex CLI inside Vapor gives you three independent cloud backbones (Google, Anthropic, OpenAI).",
    ],
    trailSnippet: `# Index Antigravity, Claude Code, and Codex transcripts in one local SQLite ledger
trail sync
trail status --days 30`,
    faqs: [
      {
        question: "What is the difference between Gemini implicit caching and explicit context caching?",
        answer:
          "Implicit caching automatically discounts repeated prompt prefixes with zero setup or storage charges. Explicit context caching pins a large corpus for a guaranteed TTL and bills both a discounted per-token read rate and an hourly storage rate per million cached tokens.",
      },
      {
        question: "How does Google AI Ultra ($250/mo) fit into a coding-agent pool?",
        answer:
          "Google AI Ultra supplies high-ceiling Antigravity (`agy`) CLI and IDE quotas on Google's TPU infrastructure, providing an independent failover target when Anthropic or OpenAI hit 5-hour caps or upstream brownouts.",
      },
    ],
    relatedToolSlug: "context-window-and-compaction-simulator",
    relatedDocSlug: "coding-agent-outage-and-cross-vendor-failover",
  },
  "deepseek-coding-models-api-pricing": {
    verifiedAt: VERIFIED_DATE,
    summary:
      "DeepSeek's V3 chat and R1 reasoning APIs pioneered aggressive automatic disk-backed KV prefix caching at sub-dollar per-million input rates, establishing the open-weights cost floor for non-sensitive batch refactoring, OpenCode routing, and synthetic test generation.",
    defaultSimulator: {
      inputUsdPerM: 0.28,
      cacheWriteUsdPerM: 0.28,
      cacheReadUsdPerM: 0.028,
      outputUsdPerM: 1.1,
      planFeeUsd: 20,
      defaultContextTokens: 90_000,
      defaultOutputTokens: 2_200,
      defaultCacheHitPct: 90,
    },
    rateTable: [
      {
        label: "DeepSeek Chat (V3-class API)",
        contextWindow: "128K context",
        uncachedInputPerM: "~$0.27 - $0.28 / 1M",
        cacheWritePerM: "$0 surcharge (64-tok blocks)",
        cacheReadPerM: "~$0.028 - $0.07 / 1M",
        outputPerM: "~$1.10 / 1M",
        planBenchmark: " Warm 90K turn costs under half a cent ($0.005)",
      },
      {
        label: "DeepSeek Reasoner (R1-class API)",
        contextWindow: "128K context",
        uncachedInputPerM: "~$0.55 / 1M",
        cacheWritePerM: "$0 surcharge (auto KV cache)",
        cacheReadPerM: "~$0.14 / 1M",
        outputPerM: "~$2.19 / 1M (incl. CoT)",
        planBenchmark: "Low-cost chain-of-thought math & algorithm verification",
      },
      {
        label: "US/EU Hosted DeepSeek (Fireworks/Together/Bedrock)",
        contextWindow: "128K - 164K · ZDR options",
        uncachedInputPerM: "$0.55 - $1.35 / 1M",
        cacheWritePerM: "Provider-dependent",
        cacheReadPerM: "Provider-dependent",
        outputPerM: "$1.68 - $5.40 / 1M",
        planBenchmark: "Western data residency & zero-retention enterprise SLAs",
      },
    ],
    highlights: [
      "DeepSeek's 64-token block KV cache discounts cache hits up to 90% automatically with zero cache-write surcharge, bringing warm 90K-token turns down to fractions of a cent.",
      "Enterprise teams with strict US/EU data-residency policies run open-weights DeepSeek or Qwen Coder weights via zero-data-retention US/EU hosts or self-hosted vLLM/SGLang rather than direct overseas endpoints.",
      "Even at $0.28/M input, subsidized $200 Claude Max and ChatGPT Pro plans compete favorably when frontier multi-file tool-use accuracy saves 3+ failed retry loops per PR.",
    ],
    trailSnippet: `# Compare subsidized flat-rate harnesses against pay-per-token API economics
trail baseline
trail status --days 30`,
    faqs: [
      {
        question: "How does DeepSeek automatic context caching work?",
        answer:
          "DeepSeek hashes prompt prefixes in 64-token blocks on distributed storage. Whenever a subsequent turn shares a prefix, cached blocks bill at the cache-hit rate automatically without requiring cache_control breakpoints in your request JSON.",
      },
      {
        question: "When should an engineering team pick $200 frontier plans over sub-dollar open-weights APIs?",
        answer:
          "Use subsidized frontier plans (Claude Max, ChatGPT Pro, AI Ultra) for interactive multi-file architecture, subtle state-machine edits, and adversarial PR review where first-pass tool accuracy dominates human time; use low-cost open-weights APIs for high-volume non-sensitive batch jobs and synthetic fixture generation.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "coding-agent-pricing-and-quotas",
  },
};

export const MODEL_PAGES: readonly ModelPageSpec[] = MODEL_NAV_ITEMS.map((nav) => {
  const detail = MODEL_DETAILS[nav.slug];
  if (!detail) {
    throw new Error(`Missing MODEL_DETAILS entry for ${nav.slug}`);
  }
  return {
    ...nav,
    ...detail,
  };
});

const MODEL_BY_SLUG = new Map<string, ModelPageSpec>(
  MODEL_PAGES.map((m) => [m.slug, m]),
);

export function getModelPageBySlug(slug: string): ModelPageSpec | undefined {
  return MODEL_BY_SLUG.get(slug);
}

export function formatModelsIndexMarkdown(origin = "https://vapor.town"): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    "# Coding Model & Subscription Token Economics Directory",
    "",
    "> Four-bucket prompt-cache API pricing, 200K context-cliff thresholds, and $20 to $250 coding subscription break-even analysis powered by Vapor Trail.",
    "",
    `- Canonical URL: ${base}/models`,
    `- Markdown URL: ${base}/models.md`,
    `- Dataset Verified: ${VERIFIED_DATE}`,
    "",
    "---",
    "",
    "## Model & Plan Guides",
    "",
  ];
  for (const page of MODEL_PAGES) {
    lines.push(`### [${page.title}](${base}${page.path})`);
    lines.push(`- **Category:** ${page.category}`);
    lines.push(`- **Raw Markdown:** ${base}${page.mdPath}`);
    lines.push(`- **Summary:** ${page.description}`);
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export function formatModelPageMarkdown(
  page: ModelPageSpec,
  origin = "https://vapor.town",
): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `- **Category:** ${page.category}`,
    `- **Rates verified:** ${page.verifiedAt}`,
    `- **Canonical URL:** ${base}${page.path}`,
    `- **Markdown URL:** ${base}${page.mdPath}`,
    "",
    "---",
    "",
    page.summary,
    "",
    "## Four-Bucket Rate & Plan Comparison",
    "",
    "| Tier / Model | Context Window | Uncached Input | Cache Write | Cache Read | Output | Engineering Benchmark |",
    "| :--- | :--- | :--- | :--- | :--- | :--- | :--- |",
    ...page.rateTable.map(
      (r) =>
        `| **${r.label}** | ${r.contextWindow} | ${r.uncachedInputPerM} | ${r.cacheWritePerM} | ${r.cacheReadPerM} | ${r.outputPerM} | ${r.planBenchmark} |`,
    ),
    "",
    "## Key Cost & Cache Findings",
    "",
    ...page.highlights.map((h) => `- ${h}`),
    "",
    "## Meter Local Usage in Cents with Vapor Trail",
    "",
    "```bash",
    page.trailSnippet,
    "```",
    "",
    "## Frequently Asked Questions",
    "",
    ...page.faqs.flatMap((f) => [`### ${f.question}`, "", f.answer, ""]),
    "## Related Vapor Calculators & Guides",
    "",
    `- [Interactive Calculator](${base}/tools/${page.relatedToolSlug})`,
    `- [Operations Guide](${base}/docs/${page.relatedDocSlug})`,
    `- [All Model Pricing Guides](${base}/models)`,
    "",
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}
