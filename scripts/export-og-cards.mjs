#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Deterministically exports 1200x630 Open Graph / Twitter social share PNG cards
 * into `apps/web/public/og/` using Vapor's canonical Euler Spiral mark and
 * Tufte charcoal/paper typography.
 *
 * Run: `node --import tsx scripts/export-og-cards.mjs`
 * To export one card, append its filename, for example `vapor-app.png`.
 */
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { BLOG_NAV_ITEMS } from "../apps/web/src/data/blog/manifest.ts";
import { COMPARE_NAV_ITEMS } from "../apps/web/src/data/compare-nav.ts";
import { FORUM_NAV_ITEMS } from "../apps/web/src/data/forum-nav.ts";
import { MODEL_NAV_ITEMS } from "../apps/web/src/data/model-nav.ts";
import { MAC_SHARE_CARD } from "../apps/web/src/data/route-meta.ts";
import { TEMPLATE_NAV_ITEMS } from "../apps/web/src/data/template-nav.ts";
import { TOOL_NAV_ITEMS } from "../apps/web/src/data/tool-nav.ts";
import { MUSIC_STUDIO_CATALOG } from "../apps/web/src/music-studio-catalog.ts";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
  renderVaporIcon,
} from "../apps/web/src/lib/vapor-icon.ts";

const outDir = resolve(import.meta.dirname, "../apps/web/public/og");
mkdirSync(outDir, { recursive: true });

const baseMark = renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS, "og-euler");
const markInner = baseMark.svg
  .replace(/^<svg[^>]*>\n/, "")
  .replace(/\n<\/svg>$/, "")
  .replaceAll('fill="currentColor"', 'fill="#f2f2f0"');

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function wrapLines(text, maxChars) {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildCardSvg({ eyebrow, title, subtitle, pathLabel, footerRight }) {
  const titleLines = wrapLines(title, 34).slice(0, 3);
  const subLines = wrapLines(subtitle, 64).slice(0, 3);
  const titleStartY = 230;
  const subStartY = titleStartY + titleLines.length * 60 + 28;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#141414" />
  <rect x="44" y="44" width="1112" height="542" rx="14" fill="#191918" stroke="#2d2d2a" stroke-width="1.5" />
  <line x1="88" y1="140" x2="1112" y2="140" stroke="#2c2c29" stroke-width="1" />
  <line x1="88" y1="518" x2="1112" y2="518" stroke="#2c2c29" stroke-width="1" />

  <g transform="translate(88 72) scale(0.46)">
    ${markInner}
  </g>
  <text x="148" y="103" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="22" font-weight="700" fill="#f2f2f0" letter-spacing="0.5">VAPOR</text>
  <text x="1112" y="103" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="19" fill="#9e9e98">${esc(pathLabel)}</text>

  <rect x="88" y="168" width="8" height="8" rx="4" fill="#e85d2a" />
  <text x="108" y="178" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="19" font-weight="700" fill="#e85d2a">${esc(eyebrow)}</text>

  ${titleLines
    .map(
      (line, idx) =>
        `<text x="88" y="${titleStartY + idx * 60}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="44" font-weight="700" fill="#f2f2f0">${esc(line)}</text>`,
    )
    .join("\n  ")}

  ${subLines
    .map(
      (line, idx) =>
        `<text x="88" y="${subStartY + idx * 34}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="22" fill="#b7b7b0">${esc(line)}</text>`,
    )
    .join("\n  ")}

  <text x="88" y="556" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="18" fill="#8f8f88">Claude Code · Codex · Antigravity</text>
  <text x="1112" y="556" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="18" font-weight="600" fill="#d4d4ce">${esc(footerRight)}</text>
</svg>`;
}

const CARDS = [
  {
    file: "vapor-default.png",
    eyebrow: "Mac app, Linux CLI, & WebKit browser",
    title: "Keep coding agents running across every subscription",
    subtitle:
      "Pool Claude Code, Codex, and Antigravity logins, swap stalled sessions in the same pane, and share WebKit sign-ins.",
    pathLabel: "vapor.town",
    footerRight: "macOS 14+ & Linux · FSL-1.1-MIT",
  },
  {
    file: "vapor-cli.png",
    eyebrow: "Cross-platform CLI",
    title: "Rotate rate-limited agents live in the same pane",
    subtitle:
      "Wrap claude, codex, or agy in Ghostty, Rex, iTerm2, tmux, or SSH with zero HTTP proxying.",
    pathLabel: "vapor.town/harness",
    footerRight: "macOS & Linux · vapor & vapord",
  },
  {
    file: "vapor-app.png",
    eyebrow: "Vapor for Mac",
    ...MAC_SHARE_CARD,
    pathLabel: "vapor.town/app",
    footerRight: "Apple silicon, macOS 14+",
  },
  {
    file: "vapor-browser.png",
    eyebrow: "Agent browser for Mac",
    title: "Share one web sign-in across every coding agent",
    subtitle:
      "7.3 MB WebKit daemon with UUIDv5 profiles, --epoch DOM checks, and 120 Hz native 2FA handoff windows.",
    pathLabel: "vapor.town/browser",
    footerRight: "Apple silicon, macOS 14+",
  },
  {
    file: "vapor-ra.png",
    eyebrow: "Open-source visual linter · MIT",
    title: "Visual linting for web UI without baseline screenshots",
    subtitle:
      "Measure rendered CSS layout, uneven gutters, full-bleed edge slivers, hit targets, and painted WCAG contrast in Chromium.",
    pathLabel: "vapor.town/ra",
    footerRight: "Node 22.18+ · macOS & Linux",
  },
  {
    file: "vapor-compare.png",
    eyebrow: "Stack comparison",
    title: "Where Vapor fits in your coding agent stack",
    subtitle:
      "Compare account switchers, worktree GUIs, Chrome MCP setups, and transcript tools like Atuin, Letta, and ccusage.",
    pathLabel: "vapor.town/compare",
    footerRight: "Decision matrices & trade-offs",
  },
  {
    file: "vapor-tools.png",
    eyebrow: "Interactive engineering tools",
    title: "Calculators for agent token costs, quotas, and context",
    subtitle:
      "Model four-bucket prompt cache pricing, $200 subscription ceilings, and MCP tool-schema overhead.",
    pathLabel: "vapor.town/tools",
    footerRight: "HTML calculators + Raw .md",
  },
  {
    file: "vapor-models.png",
    eyebrow: "Token economics directory",
    title: "Coding model prompt-cache rates and plan break-even",
    subtitle:
      "Four-bucket input, cache-write, cache-read, and output pricing across Opus, GPT-6.2 Sol, and Gemini 3.1 Pro.",
    pathLabel: "vapor.town/models",
    footerRight: "Interactive simulators + Raw .md",
  },
  {
    file: "vapor-templates.png",
    eyebrow: "Portable instruction blueprints",
    title: "AGENTS.md, CLAUDE.md, and SKILL.md stack templates",
    subtitle:
      "Copy-pasteable repository instructions under 800 tokens, hook guardrails, and on-demand CLI skills.",
    pathLabel: "vapor.town/templates",
    footerRight: "All <800 tokens + curl .md",
  },
  {
    file: "vapor-directory.png",
    eyebrow: "Complete site directory",
    title: "Every Vapor app, calculator, blueprint, and guide",
    subtitle:
      "Flat HTML and Markdown index across product docs, token models, comparisons, Forum Q&A, and Vapor Music.",
    pathLabel: "vapor.town/directory",
    footerRight: "HTML hub + /directory.md",
  },
  {
    file: "vapor-studio.png",
    eyebrow: "Vapor Studio",
    title: "Every app, CLI, and instrument in Vapor",
    subtitle:
      "Vapor for Mac and iOS, Vapor CLI, Vapor Browser, Vapor Trail, Vapor Music, and Vapor Forum.",
    pathLabel: "vapor.town/studio",
    footerRight: "github.com/vaportown",
  },
  {
    file: "vapor-music.png",
    eyebrow: "WebAudio synth & live score desk",
    title: "Browser synth, chord progressions, and music as a URL",
    subtitle:
      "Generate harmonic arrangements on a 3D WebGL 2 piano roll, mix Auto-DJ sets, and export MIDI or WAV.",
    pathLabel: "vapor.town/music",
    footerRight: "WebAudio + WebGL 2 · /music/skill.md",
  },
  {
    file: "vapor-buildlog.png",
    eyebrow: "Multi-repository build chronicle",
    title: "32 hours of multi-agent commits and CI ratchets",
    subtitle:
      "Prompt-to-merge latency, five-layer formal checks, and Vapor Trail token costs across eight repositories.",
    pathLabel: "vapor.town/buildlog",
    footerRight: "Verified receipts & metrics",
  },
  {
    file: "vapor-blog.png",
    eyebrow: "Engineering Blog",
    title: "Systems engineering behind coding agents",
    subtitle:
      "Deep dives on formal verification, live terminal handoffs, isolated agent browsers, and transcript economics.",
    pathLabel: "vapor.town/blog",
    footerRight: "HTML + /blog/<slug>.md + RSS",
  },
  ...BLOG_NAV_ITEMS.map((post) => ({
    file: `blog-${post.slug}.png`,
    eyebrow: `Engineering · ${post.category}`,
    title: post.title,
    subtitle: post.dek,
    pathLabel: `vapor.town/blog/${post.slug}`,
    footerRight: `${post.readingMinutes} min read · Raw .md available`,
  })),
  ...TOOL_NAV_ITEMS.map((tool) => ({
    file: `tool-${tool.slug}.png`,
    eyebrow: `Interactive tool · ${tool.category}`,
    title: tool.title,
    subtitle: tool.description,
    pathLabel: `vapor.town${tool.path}`,
    footerRight: "Interactive calculator · Raw .md",
  })),
  ...COMPARE_NAV_ITEMS.map((cmp) => ({
    file: `compare-${cmp.slug}.png`,
    eyebrow: `Comparison · ${cmp.category}`,
    title: cmp.title,
    subtitle: cmp.description,
    pathLabel: `vapor.town${cmp.path}`,
    footerRight: "Decision matrix · Raw .md",
  })),
  ...FORUM_NAV_ITEMS.map((thread) => ({
    file: `forum-${thread.slug}.png`,
    eyebrow: `Vapor Forum · ${thread.category}`,
    title: thread.title,
    subtitle: thread.description,
    pathLabel: `vapor.town${thread.path}`,
    footerRight: "Verified Q&A · Raw .md",
  })),
  ...MODEL_NAV_ITEMS.map((model) => ({
    file: `model-${model.slug}.png`,
    eyebrow: `Token economics · ${model.category}`,
    title: model.title,
    subtitle: model.description,
    pathLabel: `vapor.town${model.path}`,
    footerRight: "4-bucket cache rates · Raw .md",
  })),
  ...TEMPLATE_NAV_ITEMS.map((tmpl) => ({
    file: `template-${tmpl.slug}.png`,
    eyebrow: `Blueprint · ${tmpl.category}`,
    title: tmpl.title,
    subtitle: tmpl.description,
    pathLabel: `vapor.town${tmpl.path}`,
    footerRight: "Portable <800 tokens · Raw .md",
  })),
  ...MUSIC_STUDIO_CATALOG.map((studio) => ({
    file: `music-${studio.slug}.png`,
    eyebrow: `Vapor Music · ${studio.navLabel}`,
    title: studio.title.replace(/ · Vapor Music$/, ""),
    subtitle: studio.description,
    pathLabel: `vapor.town${studio.path}`,
    footerRight: "WebAudio + WebGL 2 · MIDI & WAV",
  })),
];

const filename = process.argv[2];
const cards = filename ? CARDS.filter((card) => card.file === filename) : CARDS;
if (!cards.length) throw new Error(`Unknown share card: ${filename}`);
for (const card of cards) {
  const svg = buildCardSvg(card);
  const target = resolve(outDir, card.file);
  await sharp(Buffer.from(svg))
    .png({ compressionLevel: 9, palette: true, colours: 64 })
    .toFile(target);
}

console.log(`Exported ${cards.length} social share card(s) to apps/web/public/og/`);
