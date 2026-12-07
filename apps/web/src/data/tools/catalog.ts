import { TOOL_NAV_ITEMS, type ToolNavItem } from "../tool-nav";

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
  readonly label: string;
  readonly summary: string;
  readonly activeDaysPerMonth: number;
  readonly turnsPerDay: number;
  readonly contextTokensPerTurn: number;
  readonly outputTokensPerTurn: number;
  readonly cacheHitPct: number;
  readonly cacheSeedSharePct: number;
}

/**
 * Reference model rates aligned with Vapor Trail v0.1.3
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
  readonly modelId: string;
  readonly activeDaysPerMonth: number;
  readonly turnsPerDay: number;
  readonly contextTokensPerTurn: number;
  readonly outputTokensPerTurn: number;
  readonly cacheHitPct: number;
  readonly cacheSeedSharePct: number;
}

export interface AgentCostEstimate {
  readonly model: AgentRateModel;
  readonly isLongContext: boolean;
  readonly rateMultiplier: number;
  readonly totalMonthlyTurns: number;
  readonly totalInputTokensM: number;
  readonly totalOutputTokensM: number;
  readonly warmTurnUsd: number;
  readonly coldTurnUsd: number;
  readonly seedTurnUsd: number;
  readonly blendedTurnUsd: number;
  readonly blendedTurnFuel: number;
  readonly monthlyApiCachedUsd: number;
  readonly monthlyApiUncachedUsd: number;
  readonly monthlyCacheSavingsUsd: number;
  readonly monthlyFuel: number;
  readonly recommendedSinglePlan: SubscriptionPlanTier;
  readonly estimatedSubscriptionsNeeded: number;
  readonly realizedMultipleOn200Plan: number;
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
  readonly enabledServerIds: readonly string[];
  readonly turnsPerDay: number;
  readonly activeDaysPerMonth: number;
  readonly toolUseTurnRatioPct: number;
  readonly modelId: string;
  readonly cacheHitPct: number;
}

export interface McpEstimatorResult {
  readonly enabledServers: readonly McpServerProfile[];
  readonly totalMcpTools: number;
  readonly mcpFixedSchemaTokensPerTurn: number;
  readonly cliFixedFrontmatterTokensPerTurn: number;
  readonly contextPctOf200kWindow: number;
  readonly mcpMonthlyTokensM: number;
  readonly cliMonthlyTokensM: number;
  readonly savedMonthlyTokensM: number;
  readonly reductionMultiple: number;
  readonly mcpMonthlyUsd: number;
  readonly cliMonthlyUsd: number;
  readonly savedMonthlyUsd: number;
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

export interface ToolFaqItem {
  readonly question: string;
  readonly answer: string;
}

export interface ToolPageSpec extends ToolNavItem {
  readonly eyebrow: string;
  readonly lead: string;
  readonly faqs: readonly ToolFaqItem[];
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
          "Install Vapor Trail (vaportown/vapor-trail, MIT, Python 3.9+ standard library only) and run trail sync && trail status. Trail deduplicates subagent forks, prices all four cache buckets in cents against models.dev, and stores zero bytes of prompt text on disk by default.",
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
      "Basis: `models.dev/2026-12-06/standard-text-v1` bundled in [Vapor Trail v0.1.3](https://github.com/vaportown/vapor-trail).",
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
      "```sh",
      "gh release download v0.1.3 --repo vaportown/vapor-trail --pattern vapor-trail.pyz",
      "python3 -I vapor-trail.pyz sync",
      "python3 -I vapor-trail.pyz status",
      "python3 -I vapor-trail.pyz fuel --month 2026-12 --fee 200",
      "```",
      "",
    );
  } else {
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
  }

  header.push(
    "## Frequently asked questions",
    "",
    ...tool.faqs.map((f) => `### ${f.question}\n\n${f.answer}\n`),
  );

  return `${header.join("\n").trimEnd()}\n`;
}
