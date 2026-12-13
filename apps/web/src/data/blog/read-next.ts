// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as posts from "./manifest";
import type { BlogNavItem } from "./manifest";

function reading(from: BlogNavItem, article: BlogNavItem, href: string, title: string, description: string) {
  return [from.slug, { article, href, title, description }] as const;
}

// A next action and a related explanation, independent of publication order.
const links = new Map([
  reading(posts.SUBSCRIPTION_YIELDS_ARTICLE, posts.PRICING_ARTICLE,
    "/tools/agent-cost-calculator", "Price your own workload",
    "Vary the input, output, and cache counts for one request."),
  reading(posts.ABOVE_ARTICLE, posts.REX_ARTICLE,
    "/compare", "Compare coding tools by the job they do",
    "Start with the part you want to keep when an agent stops."),
  reading(posts.PLATFORMS_ARTICLE, posts.MULTI_FORGE_PR_SHEPHERD_ARTICLE,
    "/download", "Find a build for your host",
    "Check the operating system and processor before installing."),
  reading(posts.SPECS_ARTICLE, posts.CUMULUS_ARTICLE,
    "/compare/aws-kiro-spec-driven-ide-vs-vapor", "Follow one requirement through Kiro and vapor-spec",
    "Compare Kiro’s acceptance examples with a rule another client can look up."),
  reading(posts.TRACES_ARTICLE, posts.VAPOR_TRAIL_ARTICLE,
    "/tools/agent-transcript-markdown-scrubber", "Inspect a sample transcript",
    "Preview what a colleague would see in a Markdown export."),
  reading(posts.SCORE_ARTICLE, posts.AUDIO_ARTICLE,
    "/music/docs", "Write another section of a score",
    "Look up the syntax for parts, patterns, and song form."),
  reading(posts.AUDIO_ARTICLE, posts.ELECTRONIC_MUSIC_SYNTHESIS_ARTICLE,
    "/music/tap-tempo", "Tap the beat",
    "Measure the interval between taps and try the tempo in a track."),
  reading(posts.CUMULUS_ARTICLE, posts.SPECS_ARTICLE,
    "/cumulus", "Try the release change in Cumulus",
    "Compare the changed setting with each passage it affects."),
  reading(posts.PRICING_ARTICLE, posts.TRACES_ARTICLE,
    "/tools/agent-cost-calculator", "Price your own workload",
    "Vary the input, output, and cache counts for one request."),
  reading(posts.CLAUDE_CODE_SKILLS_ARTICLE, posts.BROWSER_ARTICLE,
    "/templates/best-claude-code-skills-and-mcp-servers", "Adapt a pull request review skill",
    "Choose which checks to run and what the agent should report."),
  reading(posts.MULTI_FORGE_PR_SHEPHERD_ARTICLE, posts.ALWAYS_ARTICLE,
    "/compare/forgejo-vs-gitea", "Compare Forgejo and Gitea",
    "Plan a trial before moving a repository and its reviews."),
  reading(posts.DARK_MODE_CONTRAST_ARTICLE, posts.VISUAL_LINTING_ARTICLE,
    "/tools/theme-contrast-checker", "Test a pair of color tokens",
    "Compare both themes and download a test for the stylesheet."),
  reading(posts.WORKTREE_RUST_DISK_SPACE_ARTICLE, posts.CLAUDE_CODE_SKILLS_ARTICLE,
    "/docs/git-worktrees-for-coding-agents", "Give each agent a separate worktree",
    "Identify the branch and working directory before you start a second session."),
  reading(posts.POST_QUANTUM_READINESS_ARTICLE, posts.VERIFICATION_ARTICLE,
    "/tools/post-quantum-readiness-calculator", "Calculate the size of a migration",
    "Compare the bytes in key shares, device records, and signatures."),
  reading(posts.VAPOR_TRAIL_ARTICLE, posts.PRICING_ARTICLE,
    "/docs/coding-agent-pricing-and-quotas", "Read a subscription limit",
    "Separate the provider’s reset window from the price of a request."),
  reading(posts.VERIFICATION_ARTICLE, posts.SPECS_ARTICLE,
    "/developers", "Pick a check for a pull request",
    "Match a behavior, a published claim, or a visible defect to a tool."),
  reading(posts.REX_ARTICLE, posts.PLATFORMS_ARTICLE,
    "/docs/in-place-rotation", "Follow a change of subscription",
    "Check when the next process can use a native resume and when it needs a handoff."),
  reading(posts.BROWSER_ARTICLE, posts.WORKTREE_RUST_DISK_SPACE_ARTICLE,
    "/templates/playwright-and-vapor-browser-testing", "Adapt a browser test for your project",
    "Give the agent a test page, a visitor, and a result to verify."),
  reading(posts.ALWAYS_ARTICLE, posts.ABOVE_ARTICLE,
    "/docs/missions", "Schedule a Mission",
    "Set a fuel allowance and choose when the agent should ask a question."),
  reading(posts.VISUAL_LINTING_ARTICLE, posts.DARK_MODE_CONTRAST_ARTICLE,
    "/vlint/docs/quickstart", "Inspect your first page with vlint",
    "Check the rendered page and find the element behind a warning."),
  reading(posts.REALTIME_OCEAN_SIMULATION_ARTICLE, posts.DARK_MODE_CONTRAST_ARTICLE,
    "/", "See the ocean on the Vapor homepage",
    "Compare the light in the sky with its reflection on the water."),
  reading(posts.ELECTRONIC_MUSIC_SYNTHESIS_ARTICLE, posts.SCORE_ARTICLE,
    "/music/synth", "Play a score in Vapor Music",
    "Listen to a part, edit the score, and save the result as audio."),
]);

export function readNext(slug: string) {
  const link = links.get(slug);
  if (!link) throw new Error(`Missing next step for article ${slug}`);
  return link;
}
