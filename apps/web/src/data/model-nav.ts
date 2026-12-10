// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface ModelNavItem {
  readonly slug: string;
  readonly path: string;
  readonly mdPath: string;
  readonly navLabel: string;
  readonly category: string;
  readonly title: string;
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
    "Compare Claude Code Pro ($20), Max 5x ($100), Max 20x ($200), and four-bucket API prompt-cache rates with interactive turn-cost math.",
  ),
  modelItem(
    "claude-pro-vs-max-5x-20x",
    "Claude Pro vs. Max 5x & 20x",
    "Anthropic",
    "Claude Pro vs. Claude Max 5x ($100) and Max 20x ($200)",
    "Calculate break-even coding turns across Claude Pro ($20), Max 5x ($100), Max 20x ($200), and pooled Vapor memberships across 5-hour limits.",
  ),
  modelItem(
    "claude-opus-and-sonnet-api-pricing",
    "Claude Opus & Sonnet API pricing",
    "Anthropic",
    "Anthropic Claude Opus and Sonnet API pricing and cache rates",
    "Inspect four-bucket API token rates (input, cache write, cache read, output) and 200K context-cliff thresholds for Claude Opus and Sonnet.",
  ),
  modelItem(
    "claude-team-and-enterprise-coding",
    "Claude Team & Enterprise pricing",
    "Anthropic",
    "Claude Team, Enterprise, and Cowork pricing for engineering",
    "Compare Claude Team Standard, Premium Claude Code memberships, Cowork, and Enterprise API spend metered locally in cents with Vapor Trail.",
  ),
  modelItem(
    "cursor-pro-ultra-and-business-pricing",
    "Cursor Pro, Ultra & Business",
    "IDE plans",
    "Cursor pricing: Pro, Pro+, Ultra ($200), and Teams compared",
    "Model Cursor monthly model-credit pools, Max-mode API markups, and background VM fees against native CLI coding plans pooled inside Vapor.",
  ),
  modelItem(
    "openai-codex-and-gpt-api-pricing",
    "OpenAI Codex & GPT API pricing",
    "OpenAI",
    "OpenAI Codex CLI, ChatGPT Pro ($200), and GPT API pricing",
    "Compare ChatGPT Plus ($20) and Pro ($200) Codex CLI allowances against GPT and o-series cached input rates, 1M context tiers, and resets.",
  ),
  modelItem(
    "google-gemini-api-and-ai-ultra-pricing",
    "Google Gemini API & AI Ultra",
    "Google",
    "Google Gemini API pricing, 1M-2M context tiers, and AI Ultra",
    "Compare Gemini Pro and Flash API token rates above and below 200K context against Google AI Pro and AI Ultra ($250) Antigravity quotas.",
  ),
  modelItem(
    "deepseek-coding-models-api-pricing",
    "DeepSeek V3 & R1 API pricing",
    "Open-weights",
    "DeepSeek API pricing, automatic KV cache hits, and coding cost",
    "Inspect DeepSeek chat and reasoning API token rates, automatic prefix-cache discounts, and when open-weights APIs beat or trail $200 plans.",
  ),
];

export function modelsLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = [
    "## Model & Subscription Pricing Reference",
    "",
    `- [Model & Subscription Economics Index](${base}/models.md): Four-bucket cache-tier API pricing, context-cliff thresholds, and $20-$250 subscription break-even analysis.`,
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
