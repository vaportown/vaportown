// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SNAPSHOT as COMPARISON_SNAPSHOT_DATE } from "./aicharts";

export interface ModelNavItem {
  readonly mdPath: string;
  readonly slug: string;
  readonly path: string;
  readonly title: string;
  readonly navLabel: string;
  readonly category: string;
  readonly description: string;
}

function modelItem(
  slug: string,
  navLabel: string,
  category: string,
  title: string,
  description: string,
): ModelNavItem {
  return {
    slug,
    path: `/models/${slug}`,
    mdPath: `/models/${slug}.md`,
    navLabel,
    category,
    title,
    description,
  };
}

export { COMPARISON_SNAPSHOT_DATE };
export const PRICING_VERIFIED_DATE = "2026-12-12";

export const MODEL_DOWNLOADS = [
  { path: "/models/terminal-bench.csv", label: "CSV", type: "text/csv" },
  { path: "/models/terminal-bench.json", label: "JSON", type: "application/json" },
] as const;

export const MODEL_GUIDES = [
  {
    ...modelItem(
      "best-claude-model-for-coding", "Claude Code models", "Claude Code",
      "Which Claude model is best for coding?",
      "Compare Opus, Sonnet, Fable, and Haiku in Claude Code. See why a cheaper cached request can still cost more per successful trial.",
    ),
    agent: "claude-code", pricing: "claude-code-pricing-and-token-rates",
  },
  {
    ...modelItem(
      "codex-models", "Codex models", "Codex",
      "Which Codex model should you use?",
      "Compare GPT-6.3 Astra with Sol, Terra, and Luna. Check what a higher pass rate buys, how retries change the result, and how to switch in Codex.",
    ),
    agent: "codex", pricing: "openai-codex-and-gpt-api-pricing",
  },
  {
    ...modelItem(
      "gemini-models-for-coding", "Gemini in Antigravity", "Antigravity",
      "Which Gemini model should you use in Antigravity?",
      "Compare Carbon, Hydrogen, Neon, and Argon for coding. Check the effort behind each result and find the model IDs you can use after sign-in.",
    ),
    agent: "antigravity", pricing: "google-gemini-api-and-ai-ultra-pricing",
  },
] as const;

export const MODEL_NAV_ITEMS: readonly ModelNavItem[] = [
  modelItem(
    "claude-code-pricing-and-token-rates",
    "Claude Code pricing & rates",
    "Anthropic",
    "Claude Code pricing, subscription tiers, and API token rates",
    "Compare Claude Pro, Max, and Ultra with Opus and Sonnet API rates. Estimate one call with cached input and use a month of your own sessions.",
  ),
  modelItem(
    "claude-pro-vs-max-5x-20x",
    "Claude Pro, Max, and Ultra",
    "Anthropic",
    "Claude Pro vs. Max vs. Ultra for coding",
    "Compare monthly Claude fees and check whether a five-hour limit or a weekly cap interrupts your work before upgrading your coding plan.",
  ),
  modelItem(
    "claude-opus-and-sonnet-api-pricing",
    "Claude Opus & Sonnet API pricing",
    "Anthropic",
    "Anthropic Claude Opus and Sonnet API pricing and cache rates",
    "Compare the cost of a code review on Claude Opus and Sonnet. Vary input, output, and cache reads, then include the cost of retries.",
  ),
  modelItem(
    "claude-team-and-enterprise-coding",
    "Claude Team & Enterprise pricing",
    "Anthropic",
    "Claude Team and Enterprise costs for engineering",
    "Compare Claude Team Standard and Premium seats, annual commitments, and Enterprise usage charges with API costs for one developer.",
  ),
  modelItem(
    "cursor-pro-ultra-and-business-pricing",
    "Cursor and Grok Build plans",
    "IDE plans",
    "Cursor pricing and Grok Build plans compared",
    "Read a Cursor Pro, Pro+, Ultra, or Teams invoice alongside Grok Build plans. Compare the monthly fee, included usage, and third-party models.",
  ),
  modelItem(
    "openai-codex-and-gpt-api-pricing",
    "OpenAI Codex & GPT API pricing",
    "OpenAI",
    "Codex, ChatGPT Pro, and GPT API pricing",
    "Compare Codex subscriptions and GPT-6.2 API rates. See when input and cache prices double and how cache retention affects the cost.",
  ),
  modelItem(
    "google-gemini-api-and-ai-ultra-pricing",
    "Google Gemini API & AI Ultra",
    "Google",
    "Gemini API pricing and Google AI subscriptions",
    "Compare Google AI plan limits for Antigravity with the API cost of a Gemini 4 Carbon request. Estimate cached input and output separately.",
  ),
  modelItem(
    "deepseek-coding-models-api-pricing",
    "DeepSeek Flash and V4 Pro rates",
    "DeepSeek",
    "DeepSeek API pricing for cache hits, misses, and output",
    "Compare DeepSeek Flash and V4 Pro cache hits, misses, and output prices. Check peak and off-peak rates before estimating a month of coding calls.",
  ),
];

// One page per provider. Each answers whether a plan covers the reader's work,
// with the measured windows from the subscription study filled in at build time.
export const SUBSCRIPTION_GUIDES = [
  {
    ...modelItem(
      "claude-code-usage-limits-max-and-ultra", "Claude Code usage limits", "Subscription limits",
      "Claude Code usage limits: is Max or Ultra worth it?",
      "A full weekly meter on two $200 Ultra subscriptions covered $514 and $2,076 of Claude Code calls at API prices. See which limit filled first and check yours.",
    ),
    provider: "Claude",
  },
  {
    ...modelItem(
      "codex-usage-limits-chatgpt-pro", "Codex usage limits", "Subscription limits",
      "Codex usage limits: is ChatGPT Pro worth it?",
      "In December, a full weekly Codex meter on ChatGPT Pro covered $1,118 to $2,882 of calls at API prices. Compare Pro 100 with Pro 200 and what the totals omit.",
    ),
    provider: "Codex",
  },
  {
    ...modelItem(
      "antigravity-quota-google-ai-ultra", "Antigravity quota", "Subscription limits",
      "Antigravity quota on Google AI Ultra: what a percentage point costs",
      "Read Antigravity weekly quota by model group. A point cost $3.36 to $20.01 at API prices in our readings, so one short reading can swing a projection.",
    ),
    provider: "Antigravity",
  },
] as const;

export const MODEL_LINKS = [...MODEL_GUIDES, ...MODEL_NAV_ITEMS, ...SUBSCRIPTION_GUIDES];

const PROVIDER_BY_CATEGORY: Record<string, string> = { Anthropic: "Claude", OpenAI: "Codex", Google: "Antigravity" };

/** The measured subscription page for a pricing page's provider, if any. */
export function subscriptionGuideForPricing(slug: string) {
  const category = MODEL_NAV_ITEMS.find(page => page.slug === slug)?.category ?? "";
  return SUBSCRIPTION_GUIDES.find(guide => guide.provider === PROVIDER_BY_CATEGORY[category]);
}

export function guideForPricing(slug: string) {
  const item = MODEL_NAV_ITEMS.find(page => page.slug === slug);
  if (item?.category === "Anthropic") return MODEL_GUIDES.find(guide => guide.agent === "claude-code");
  return MODEL_GUIDES.find(guide => guide.pricing === slug);
}

export function modelsLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = [
    "## Coding models, setup, and pricing",
    "",
    `- [Compare coding models](${base}/models.md) by Terminal-Bench pass rate and cost, then copy the launch command.`,
    `- Download the results and sources in ${MODEL_DOWNLOADS.map(file => `[${file.label}](${base}${file.path})`).join(" or ")}.`,
    `- [Weekly subscription windows (JSON)](${base}/examples/harness-windows.json): Claude Code, Codex, and Antigravity weekly meter readings with the API price of the calls tied to each harness, refreshed by each buildlog run.`,
    `- [December 2026 subscription usage study (JSON)](${base}/examples/subscription-usage.json): Published totals behind the measured subscription pages.`,
  ];
  for (const item of MODEL_LINKS) {
    lines.push(`- [${item.title}](${base}${item.mdPath}): ${item.description}`);
  }
  return `${lines.join("\n")}\n`;
}

export function modelsSitemapPaths(): readonly string[] {
  return ["/models", ...MODEL_LINKS.map(item => item.path)];
}

// The HTML is canonical. Markdown and downloads remain available to readers.
export function modelLastModified(path: string): string | undefined {
  if (path === "/models" || MODEL_GUIDES.some(guide => path === guide.path)) return COMPARISON_SNAPSHOT_DATE;
  if (MODEL_NAV_ITEMS.some(item => path === item.path)) return PRICING_VERIFIED_DATE;
  return undefined;
}
