// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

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

export function modelsLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = [
    "## Model and subscription pricing",
    "",
    `- [Coding models comparison and setup index](${base}/models.md): Compare 12 current models across Claude Code, Codex, and Antigravity by Terminal-Bench score, spend, and CLI setup.`,
  ];
  for (const item of MODEL_NAV_ITEMS) {
    lines.push(`- [${item.title}](${base}${item.mdPath}): ${item.description}`);
  }
  return `${lines.join("\n")}\n`;
}

export function modelsSitemapPaths(): readonly string[] {
  const paths: string[] = ["/models", "/models.md"];
  for (const item of MODEL_NAV_ITEMS) {
    paths.push(item.path, item.mdPath);
  }
  return paths;
}
