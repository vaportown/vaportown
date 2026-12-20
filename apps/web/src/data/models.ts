// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { AGENT_RATE_MODELS, type AgentRateModel } from "./tools/rates";
import { TRAIL_CHECK, TRAIL_MONTH, HANDOFF_SUMMARY } from "./product";
import { MODEL_DOWNLOADS, MODEL_GUIDES, MODEL_NAV_ITEMS, PRICING_VERIFIED_DATE, SUBSCRIPTION_GUIDES, guideForPricing, subscriptionGuideForPricing, type ModelNavItem } from "./model-nav";
import {
  CODING_MODELS,
  COMPARISON_SNAPSHOT_DATE,
  COMPARISON_SOURCES,
  gradeHistory, priceCoverage,
  HARNESS_SETUP_GUIDES,
  MODEL_DECISION_PATTERNS,
  MODELS_INDEX_LEAD,
  MODELS_INDEX_TITLE,
  computeCostFrontier,
  computeWarmTurnUsd,
  formatApiPerM,
  formatPct,
  formatShortUsd,
  formatWarmTurnUsd,
} from "./model-comparison";

export interface ModelRateRow {
  readonly label: string;
  readonly uncachedInputPerM: string;
  readonly outputPerM: string;
  readonly cacheReadPerM: string;
  readonly cacheWritePerM: string;
  readonly planBenchmark: string;
  readonly contextWindow: string;
}

export const MODEL_RATE_COLUMNS = [
  ["label", "Plan or model"],
  ["contextWindow", "Fee or conditions"],
  ["uncachedInputPerM", "Fresh input"],
  ["cacheWritePerM", "Cache write"],
  ["cacheReadPerM", "Cache read"],
  ["outputPerM", "Output"],
  ["planBenchmark", "Notes"],
] as const satisfies readonly (readonly [keyof ModelRateRow, string])[];

export interface ModelFaq {
  readonly question: string;
  readonly answer: string;
}

export interface ModelPageSpec extends ModelNavItem {
  readonly verifiedAt: string;
  readonly relatedDocSlug: string;
  readonly relatedToolSlug: string;
  readonly faqs: readonly ModelFaq[];
  readonly sources: readonly Source[];
  readonly trailSnippet: string;
  readonly highlights: readonly string[];
  readonly summary: string;
  readonly rateTable: readonly ModelRateRow[];
  readonly defaultSimulator: {
    readonly label: string;
    readonly inputUsdPerM: number;
    readonly cacheWriteUsdPerM: number | null;
    readonly cacheReadUsdPerM: number;
    readonly outputUsdPerM: number;
    readonly planFeeUsd: number;
    readonly defaultContextTokens: number;
    readonly defaultOutputTokens: number;
    readonly defaultCacheHitPct: number;
  };
}

// Tables quote standard text rates in USD per million tokens. The simulator
// uses a row from the same table, with a single rate throughout its range.
export const VERIFIED_DATE = PRICING_VERIFIED_DATE;

export const MODEL_TRAIL_NOTE =
  "The bundled Vapor Trail companion prices supported Claude Code, Codex, and Antigravity records for the current UTC month. Check coverage before comparing totals. Other clients may need their own usage reports.";

type Source = readonly [label: string, href: string];
type ModelDetail = Omit<ModelPageSpec, keyof ModelNavItem | "verifiedAt" | "relatedDocSlug" | "relatedToolSlug" | "trailSnippet">;
type TextRate = Pick<AgentRateModel, "label" | "freshInputPerM" | "cacheWritePerM" | "cacheReadPerM" | "outputPerM">;

const anthropic: Source = ["Claude plans", "https://claude.com/pricing"];
const claudeApi: Source = ["Claude API prices", "https://platform.claude.com/docs/en/about-claude/pricing"];
const model = (id: string) => {
  const entry = AGENT_RATE_MODELS.find((row) => row.id === id);
  if (!entry) throw new Error("Missing calculator rates for " + id);
  return entry;
};
const opus = model("claude-opus-5-5");
const sonnet: TextRate = {
  label: "Claude Sonnet 5.5", freshInputPerM: 2, cacheReadPerM: 0.10, cacheWritePerM: 2.50, outputPerM: 10,
};
const sol = model("gpt-6.2-sol");
const astra = model("gpt-6.2-astra");
const carbon = model("gemini-4-carbon");
const flash: TextRate = {
  label: "DeepSeek Flash", freshInputPerM: 0.30, cacheReadPerM: 0.006, cacheWritePerM: null, outputPerM: 1.20,
};
const pro: TextRate = {
  label: "DeepSeek V4 Pro", freshInputPerM: 1.32, cacheReadPerM: 0.044, cacheWritePerM: null, outputPerM: 3.96,
};

function plan(label: string, contextWindow: string, planBenchmark: string): ModelRateRow {
  return {
    label, contextWindow, planBenchmark, uncachedInputPerM: "n/a", outputPerM: "n/a",
    cacheReadPerM: "n/a", cacheWritePerM: "n/a",
  };
}

function api(rate: TextRate, contextWindow: string, planBenchmark: string): ModelRateRow {
  const dollars = (v: number) => `$${v.toFixed(v < 0.1 ? 3 : 2)}`;
  return {
    label: rate.label, contextWindow, planBenchmark,
    uncachedInputPerM: dollars(rate.freshInputPerM),
    cacheReadPerM: dollars(rate.cacheReadPerM),
    cacheWritePerM: rate.cacheWritePerM === null ? "Unlisted" : dollars(rate.cacheWritePerM),
    outputPerM: dollars(rate.outputPerM),
  };
}

function simulator(rate: TextRate, planFeeUsd: number) {
  return {
    label: rate.label, planFeeUsd, inputUsdPerM: rate.freshInputPerM,
    cacheWriteUsdPerM: rate.cacheWritePerM, cacheReadUsdPerM: rate.cacheReadPerM,
    outputUsdPerM: rate.outputPerM, defaultContextTokens: 100_000,
    defaultOutputTokens: 1_000, defaultCacheHitPct: 90,
  };
}

const personal = [
  plan("Claude Pro", "$20 monthly", "Check the limit you reach first during a review."),
  plan("Claude Max", "$100 monthly", "Compare both short and weekly usage windows with Pro."),
  plan("Claude Ultra", "$200 monthly", "Check whether the model you need has a separate limit."),
];
const claudeText = [
  api(opus, "Standard text", "Five-minute cache write"),
  api(sonnet, "Standard text", "Five-minute cache write"),
];

const MODEL_DETAILS: Record<string, ModelDetail> = {
  "claude-code-pricing-and-token-rates": {
    summary: "Start with the sign-in used for the session. A subscription covers work within plan limits. An API key can put the same work on a separate bill. Compare those costs over the same period before deciding which one to use.",
    rateTable: [...personal, ...claudeText],
    sources: [anthropic, claudeApi],
    defaultSimulator: simulator(opus, 200),
    highlights: [
      "A 100,000-token Opus prompt costs $0.40 as fresh input, $0.50 as a five-minute write, or $0.02 as a cache read. Add the output separately.",
      "For a mixed call, count each input token once. The agent cost calculator lets you set both the write and read percentages.",
    ],
    faqs: [
      { question: "Is the API estimate the amount Claude charges my subscription?", answer: "No. It prices the recorded calls at reference rates. Check your plan, credits, and extra usage on the invoice." },
      { question: "Why can a review use several calls?", answer: "Reading a file, asking a tool for a diff, and evaluating the result may each send more context to the model." },
    ],
  },
  "claude-pro-vs-max-5x-20x": {
    summary: "When a weekly cap interrupts code review, compare weekly allowances. When you run out during an afternoon debugging session, compare the shorter window. A plan name from an older invoice can refer to different limits.",
    rateTable: [...personal, api(sonnet, "Standard text", "Reference for the example below")],
    sources: [anthropic, claudeApi],
    defaultSimulator: simulator(sonnet, 100),
    highlights: [
      "A move from $20 to $100 costs $80 more per month. List the reviews you had to postpone and check which ones the larger allowance would have covered.",
      "The simulator compares API rates with a $100 fee. It does not translate tokens into an allowance.",
    ],
    faqs: [
      { question: "Which number should I use for a Max 5x or 20x subscription?", answer: "Use the monthly fee and usage windows shown in your billing page. The US plan names in this table are Pro, Max, and Ultra." },
      { question: "Will two open terminals double my allowance?", answer: "Two sessions on the same subscription can draw from the same allowance. Check the usage meter before starting another long run." },
      {
        question: "What happens when Claude Code reaches a limit in Vapor?",
        answer: `Vapor can switch to another eligible harness in the same pane. ${HANDOFF_SUMMARY} Run git status to see which files changed.`,
      },
    ],
  },
  "claude-opus-and-sonnet-api-pricing": {
    summary: "Price one review twice with identical token counts. Then compare the number of calls each model needed to reach a passing test. A lower price per token can disappear when the agent needs more attempts.",
    rateTable: claudeText,
    sources: [claudeApi, ["Prompt caching", "https://platform.claude.com/docs/en/build-with-claude/prompt-caching"]],
    defaultSimulator: simulator(sonnet, 20),
    highlights: [
      "At these rates, 10,000 fresh input tokens and 1,000 output tokens cost $0.030 on Sonnet and $0.060 on Opus.",
      "These rows use five-minute writes. A one-hour write costs $4 per million tokens on Sonnet and $8 on Opus.",
    ],
    faqs: [
      { question: "Does the same file always count as cached?", answer: "The reusable prefix depends on the preceding content and the cache lifetime. A change in an earlier tool definition can affect later files." },
      { question: "What if the agent runs a second model?", answer: "Price its calls separately at that model’s rates, then add them to the cost of the review." },
    ],
  },
  "claude-team-and-enterprise-coding": {
    summary: "A team buying Claude Code needs a seat count and an estimate of extra usage. Start with the people who need access. Separate the monthly cost of the seats from any metered work, tools, and taxes.",
    rateTable: [
      plan("Team Standard", "$25 per seat per month", "$20 per seat per month with annual billing"),
      plan("Team Premium", "$125 per seat per month", "$100 per seat per month with annual billing"),
      plan("Enterprise", "$20 per seat per month", "Annual billing requires at least 20 seats. Add usage at API rates and applicable tax."),
      api(opus, "Standard text", "API comparison for one person"),
    ],
    sources: [anthropic, ["Enterprise billing", "https://support.claude.com/en/articles/9797531-what-is-the-enterprise-plan"], claudeApi],
    defaultSimulator: simulator(opus, 125),
    highlights: [
      "Four monthly Standard seats and one monthly Premium seat cost $225 before extra usage or tax.",
      "For a fair comparison, count a developer’s sessions across machines once. Record missing usage before extrapolating from a sample.",
    ],
    faqs: [
      { question: "Can local logs replace a team invoice?", answer: "No. A local index covers the sessions it can read. Administrative charges, purchases by other people, and contract discounts belong in the billing report." },
      { question: "How should I compare monthly and annual plans?", answer: "Divide the annual commitment by the term in months. Include seats you have to pay for even when nobody uses them." },
    ],
  },
  "cursor-pro-ultra-and-business-pricing": {
    summary: "Match your Cursor invoice to a legacy Grok Build plan. New customers choose a tier of The X Subscription. Compare the monthly fees below, then check included usage and third-party model charges before switching.",
    rateTable: [
      plan("Cursor Pro", "$20 monthly", "Compare Premium at $30 per month."),
      plan("Cursor Pro+", "$60 monthly", "Compare Super at $100 per month."),
      plan("Cursor Ultra", "$200 monthly", "Compare Ultra at $200 per month."),
      plan("Teams Standard", "$40 per seat per month", "Compare a Premium seat at $30 per month."),
      plan("Teams Premium", "$120 per seat per month", "Compare a Super seat at $100 per month."),
      api(sonnet, "Separate API", "Illustrative alternative for the same work"),
    ],
    sources: [
      ["Cursor and Grok Build", "https://grok.com/news/cursor-is-now-grok-build"],
      ["Legacy plans", "https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans"],
      ["Grok Build pricing", "https://docs.grok.com/build/agents-window/models-and-pricing"],
      claudeApi,
    ],
    defaultSimulator: simulator(sonnet, 20),
    highlights: [
      "Separate editor features and included models from third-party model usage. Look up the credit balance and overage terms on the plan you have.",
      "The $20 example estimates Sonnet calls through a separate API. It cannot reproduce editor credits or a team’s pooled usage.",
    ],
    faqs: [
      { question: "Can Vapor use a Cursor subscription?", answer: "Vapor selects sign-ins for Claude Code, Codex, and Antigravity. Check the editor’s own usage page for work you run through Cursor." },
      { question: "How can I compare a local CLI with my editor?", answer: "Use the same repository change. Record the edit, test, and review steps you completed in each. Include editor features that you would keep paying for either way." },
    ],
  },
  "openai-codex-and-gpt-api-pricing": {
    summary: "Check whether Codex used a ChatGPT sign-in or API credentials. A ChatGPT plan sets usage limits. For API requests, model choice, input size, and cache retention can change the cost of the entire call.",
    rateTable: [
      plan("ChatGPT Pro", "Monthly", "Pro 100, 200, and 500 cost $100, $200, and $500 respectively."),
      ...[sol, astra].flatMap((rate) => [
        api(rate, "Up to 272,000 input tokens", "Standard, 30-minute write"),
        api({ ...rate.tier!, label: rate.label }, "Above 272,000", "Full request, 30-minute write"),
      ]),
    ],
    sources: [["ChatGPT Pro tiers", "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers"], ["GPT-6.2 Sol", "https://developers.openai.com/api/docs/models/gpt-6.2-sol"], ["GPT-6.2 Astra", "https://developers.openai.com/api/docs/models/gpt-6.2-astra"]],
    defaultSimulator: simulator(sol, 200),
    highlights: [
      "Above the threshold, input and cache rates double. Output costs 1.5 times the base price. Use the agent cost calculator to compare both tiers.",
      "For a 12-hour cache write on a shorter request, Sol costs $5 per million tokens and Astra costs $20.",
    ],
    faqs: [
      { question: "How do I count cached input?", answer: "When the reported total includes cached input, subtract the cached portion before pricing fresh tokens. Check the provider’s field definitions before combining logs." },
      { question: "Does a quota reset lower API prices?", answer: "A subscription reset affects the allowance for the signed-in plan. A separate API call uses the rates for that request." },
    ],
  },
  "google-gemini-api-and-ai-ultra-pricing": {
    summary: "If an Antigravity session reaches a limit, check the quota for that model. To estimate the cost of moving the same work to the Gemini API, start with the input and output tokens on completed requests.",
    rateTable: [
      plan("Google AI Pro and Ultra", "Regional pricing", "Compare the limits for Antigravity on your plan."),
      api(carbon, "Standard text", "Implicit caching only. Tool fees may apply."),
    ],
    sources: [["Google AI plans", "https://one.google.com/about/google-ai-plans/"], ["Gemini API rates", "https://ai.google.dev/gemini-api/docs/pricing"]],
    defaultSimulator: simulator(carbon, 200),
    highlights: [
      "The example compares Carbon text calls with a hypothetical $200 monthly budget. Substitute the fee on your invoice.",
      "A call with 50,000 fresh input tokens and 2,000 output tokens costs $0.24 before tool fees.",
    ],
    faqs: [
      { question: "Does a long context window imply a price increase?", answer: "A model’s capacity and its price schedule are separate. Check the specific model and billing tier you use." },
      { question: "How should I count a cached prompt?", answer: "Apply the cache read rate to the input tokens Gemini reports as cached. Price the rest as fresh input." },
    ],
  },
  "deepseek-coding-models-api-pricing": {
    summary: "DeepSeek prices cache hits, misses, and output separately. It also publishes peak and off-peak prices. For a build that runs overnight, the time of each request matters as much as the hit rate.",
    rateTable: [flash, pro].flatMap((rate) => [
      api(rate, "Peak", "Use the UTC time of the request."),
      api({ ...rate, freshInputPerM: rate.freshInputPerM / 2, cacheReadPerM: rate.cacheReadPerM / 2, outputPerM: rate.outputPerM / 2 }, "Off-peak", "Half the peak price"),
    ]),
    sources: [["DeepSeek API rates and UTC windows", "https://api-docs.deepseek.com/quick_start/pricing"], ["Context caching", "https://api-docs.deepseek.com/guides/kv_cache"]],
    defaultSimulator: simulator(flash, 20),
    highlights: [
      "Peak hours run from 01:00 to 04:00 and 06:00 to 10:00 UTC on weekdays except Chinese public holidays. The simulator uses peak Flash rates and a $20 budget.",
      "Local Claude Code, Codex, and Antigravity records can help you build a reference workload. For DeepSeek charges, use the API’s own usage report.",
    ],
    faqs: [
      { question: "How much does a cache hit save?", answer: "For one million Flash input tokens at peak rates, the difference between all misses and all hits is $0.294. Output costs the same in either case." },
      { question: "Do hosted copies use this price?", answer: "A different host can set different rates and caching rules. Use the rate card and usage totals from the same service." },
    ],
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
    verifiedAt: VERIFIED_DATE,
    relatedDocSlug: "coding-agent-pricing-and-quotas",
    relatedToolSlug: "agent-cost-calculator",
    trailSnippet: `${TRAIL_CHECK}\n${TRAIL_MONTH}`,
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
  const frontierNames = computeCostFrontier(CODING_MODELS, "benchmark").map((m) => m.name);
  const lines: string[] = [
    `# ${MODELS_INDEX_TITLE}`,
    "",
    `> ${MODELS_INDEX_LEAD}`,
    "",
    `- Canonical URL: ${base}/models`,
    `- Markdown URL: ${base}/models.md`,
    `- Benchmark snapshot: ${COMPARISON_SNAPSHOT_DATE}`,
    `- Pricing reviewed: ${VERIFIED_DATE}`,
    "- Reviewed results: https://aicharts.io/benchmarks/terminal-bench",
    "",
    "---",
    "",
    "## Selected coding setups",
    "",
    "Each row lists a Terminal-Bench 4.1 result (66 problems, 330 attempts) in its provider's coding CLI, its warm follow-up turn cost (100,000 input tokens at 90% cache read plus 1,000 output tokens), standard API rates per million tokens, and the launch flag for its CLI.",
    "",
    `Models on the cost frontier among runs with all trial prices visible, by reported USD per attempt: ${frontierNames.join(", ")}.`,
    "",
    "| Model | Harness | Terminal-Bench | Per attempt (prices visible) | Warm turn | API per 1M (in/cache/out) | CLI model flag |",
    "| :--- | :--- | :--- | :--- | :--- | :--- | :--- |",
    ...CODING_MODELS.map((m) => {
      const apiRates = `${formatApiPerM(m.inputUsdPerM)}/${formatApiPerM(m.cacheReadUsdPerM)}/${formatApiPerM(m.outputUsdPerM)}`;
      const flag = m.cliCommand ? `\`${m.cliCommand}\`` : "Run `agy models`";
      return `| **[${m.name}](${m.aichartsUrl})** | ${m.harnessLabel} | [${formatPct(m.terminalBenchPct)}](${m.gradeUrl}) (${m.terminalBenchEffort}, [${gradeHistory(m)}](${m.terminalBenchSourceUrl})) | ${formatShortUsd(m.costPerAttemptUsd)} (${priceCoverage(m)}) | ${formatWarmTurnUsd(computeWarmTurnUsd(m))} | ${apiRates} | ${flag} |`;
    }),
    "",
    MODEL_DOWNLOADS.map(file => `[All runs in ${file.label}](${base}${file.path})`).join(" · "),
    "",
    "The board total divided by 330 gives the mean per attempt. Missing trial prices prevent independent verification of some totals. The files include successes, original grades, price coverage, and links to individual submissions.",
    "",
    "Sources:",
    "",
    ...COMPARISON_SOURCES.map(([label, href, note]) => `- [${label}](${href}): ${note}`),
    "",
    "## Match the model to your workload and subscription limits",
    "",
    ...MODEL_GUIDES.map(guide => `- [${guide.title}](${base}${guide.path})`),
    "",
    "## What a weekly limit covered, by provider",
    "",
    ...SUBSCRIPTION_GUIDES.map(guide => `- [${guide.title}](${base}${guide.path})`),
    "",
    ...MODEL_DECISION_PATTERNS.flatMap((pattern) => {
      const href = pattern.linkHref.startsWith("/") ? `${base}${pattern.linkHref}` : pattern.linkHref;
      return [`### ${pattern.heading}`, "", `${pattern.summary} [${pattern.linkLabel}](${href}).`, ""];
    }),
    "## Select a model or route across harnesses",
    "",
    ...HARNESS_SETUP_GUIDES.flatMap((guide) => [
      `### ${guide.label}`,
      "",
      guide.prerequisite,
      "",
      guide.summary,
      "",
      "```bash",
      guide.code,
      "```",
      "",
      guide.boundaryNote,
      "",
    ]),
    "## Model and subscription pricing guides",
    "",
  ];
  for (const page of MODEL_PAGES) {
    lines.push(`### [${page.title}](${base}${page.path})`);
    lines.push(`- **Category:** ${page.category}`);
    lines.push(`- **Raw Markdown:** ${base}${page.mdPath}`);
    lines.push(`- **Summary:** ${page.description}`);
    lines.push("");
  }
  lines.push(
    "## Related tools",
    "",
    `- [Interactive agent cost calculator](${base}/tools/agent-cost-calculator)`,
    `- [Measuring AI subscription subsidies](${base}/blog/measuring-ai-subscription-subsidies)`,
    "- [Live benchmark explorer on aicharts](https://aicharts.io/?bench=terminal-bench)",
    "",
  );
  return `${lines.join("\n").trimEnd()}\n`;
}

export function formatModelPageMarkdown(
  page: ModelPageSpec,
  origin = "https://vapor.town",
): string {
  const base = origin.replace(/\/+$/, "");
  const choice = guideForPricing(page.slug);
  const measured = subscriptionGuideForPricing(page.slug);
  const lines: string[] = [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `- **Category:** ${page.category}`,
    `- **Pricing reviewed:** ${page.verifiedAt}`,
    `- **Canonical URL:** ${base}${page.path}`,
    `- **Markdown URL:** ${base}${page.mdPath}`,
    "",
    "---",
    "",
    page.summary,
    "",
    ...(choice ? [`[${choice.title}](${base}${choice.path})`, ""] : []),
    ...(measured ? [`[${measured.title}](${base}${measured.path})`, ""] : []),
    page.sources.map(([label, href]) => `[${label}](${href})`).join(" · "),
    "",
    "## Plan fees and API prices",
    "",
    "Text rates in USD per million tokens. Plan fees use the billing period shown.",
    "",
    `| ${MODEL_RATE_COLUMNS.map(([, label]) => label).join(" | ")} |`,
    `| ${MODEL_RATE_COLUMNS.map(() => ":---").join(" | ")} |`,
    ...page.rateTable.map((row) => {
      const cells = MODEL_RATE_COLUMNS.map(([key]) => key === "label" ? `**${row[key]}**` : row[key]);
      return `| ${cells.join(" | ")} |`;
    }),
    "",
    "## How to read the numbers",
    "",
    ...page.highlights.map((h) => `- ${h}`),
    "",
    "## Check local usage with Vapor Trail",
    "",
    "```bash",
    page.trailSnippet,
    "```",
    "",
    MODEL_TRAIL_NOTE,
    "",
    "## Common questions",
    "",
    ...page.faqs.flatMap((f) => [`### ${f.question}`, "", f.answer, ""]),
    "## Related guides",
    "",
    `- [Interactive Calculator](${base}/tools/${page.relatedToolSlug})`,
    `- [Operations Guide](${base}/docs/${page.relatedDocSlug})`,
    `- [All Model Pricing Guides](${base}/models)`,
    "",
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}
