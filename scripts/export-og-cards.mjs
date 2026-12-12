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
import { existsSync, mkdirSync } from "node:fs";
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
import { pickOgSceneId } from "../apps/web/src/lib/og-scenes.ts";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
  renderVaporIcon,
} from "../apps/web/src/lib/vapor-icon.ts";

const outDir = resolve(import.meta.dirname, "../apps/web/public/og");
const backdropDir = resolve(import.meta.dirname, "og-backdrops");
mkdirSync(outDir, { recursive: true });

/**
 * Bespoke flagship cards rendered directly by Remotion (`vapor-content` render:og)
 * with matching 1:1 looping og:video MP4s. Skip overwriting unless explicitly requested.
 */
const BESPOKE_REMOTION_CARDS = new Set([
  "vapor-default.png",
  "vapor-cli.png",
  "vapor-app.png",
  "vapor-browser.png",
  "vapor-studio.png",
  "vapor-compare.png",
  "vapor-blog.png",
  "vapor-buildlog.png",
  "vapor-music.png",
  "vapor-tools.png",
  "vapor-models.png",
  "vapor-templates.png",
  "vapor-directory.png",
  "blog-realtime-ocean-simulation.png",
  "blog-electronic-music-synthesis.png",
]);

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

function buildCardOverlaySvg({ eyebrow, title, subtitle, pathLabel, footerRight }, transparentBg) {
  const titleLines = wrapLines(title, 34).slice(0, 3);
  const allSubLines = wrapLines(subtitle, 64);
  const subLines = allSubLines.slice(0, 3);
  if (allSubLines.length > 3 && subLines[2]) {
    subLines[2] = `${subLines[2].replace(/[.,;:\s]+$/, "")}...`;
  }
  const titleStartY = 252;
  const subStartY = titleStartY + titleLines.length * 56 + 22;
  const pillW = Math.min(720, Math.max(150, Math.ceil(pathLabel.length * 10.1 + 40)));
  const eyebrowW = Math.min(540, Math.max(140, Math.ceil(eyebrow.length * 9.5 + 34)));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  ${transparentBg ? "" : '<rect width="1200" height="630" fill="#141414" />'}
  <g transform="translate(56 44) scale(0.46)">
    ${markInner}
  </g>
  <text x="116" y="75" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="24" font-weight="700" fill="#f7f7f4" letter-spacing="3.2">VAPOR</text>

  <rect x="${1144 - pillW}" y="46" width="${pillW}" height="38" rx="19" fill="rgba(10, 14, 24, 0.48)" stroke="rgba(242, 242, 240, 0.18)" stroke-width="1" />
  <text x="${1144 - pillW / 2}" y="70" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="16" font-weight="700" fill="#f5f5f2">${esc(pathLabel)}</text>

  <rect x="56" y="162" width="${eyebrowW}" height="34" rx="17" fill="rgba(10, 14, 24, 0.46)" stroke="rgba(242, 242, 240, 0.18)" stroke-width="1" />
  <text x="73" y="184" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="15" font-weight="700" fill="#f2f2f0">${esc(eyebrow)}</text>

  ${titleLines
    .map(
      (line, idx) =>
        `<text x="56" y="${titleStartY + idx * 56}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="45" font-weight="700" fill="#f8f8f5">${esc(line)}</text>`,
    )
    .join("\n  ")}

  ${subLines
    .map(
      (line, idx) =>
        `<text x="56" y="${subStartY + idx * 31}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="20" fill="rgba(245, 245, 242, 0.88)">${esc(line)}</text>`,
    )
    .join("\n  ")}

  <text x="56" y="584" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="17" fill="rgba(242, 242, 240, 0.86)">Claude Code · Codex · Antigravity</text>
  <text x="1144" y="584" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="17" font-weight="700" fill="#f5f5f2">${esc(footerRight)}</text>
</svg>`;
}

const CARDS = [
  {
    file: "vapor-default.png",
    eyebrow: "Mac, iOS, Linux CLI, & WebKit browser",
    title: "Run your swarm. Open-source. Local-first. Malleable.",
    subtitle:
      "Pool Claude Code, Codex, and Antigravity in local SQLite, pace standing Missions in Fuel, and reshape views live.",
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
    file: "vapor-cumulus.png",
    eyebrow: "Cumulus · Documentation drift",
    title: "Find stale documentation in your Git diff",
    subtitle: "Trace a change in a source file or a JSON field to the passages that need review.",
    pathLabel: "vapor.town/cumulus",
    footerRight: "Python 3.11+ · Git",
  },
  {
    file: "vapor-developers.png",
    eyebrow: "Developer tools",
    title: "Choose a check for your pull request",
    subtitle: "Find stale docs with Cumulus, trace requirements with vapor-spec, and test rendered web pages with vlint.",
    pathLabel: "vapor.town/developers",
    footerRight: "Cumulus · vapor-spec · vlint",
  },
  {
    file: "vapor-vlint.png",
    eyebrow: "vlint · Visual linter",
    title: "Visual linting for web UI without baseline screenshots",
    subtitle:
      "Measure rendered CSS layout, uneven gutters, full-bleed edge slivers, hit targets, and painted WCAG contrast in Chromium.",
    pathLabel: "vapor.town/vlint",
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
    file: "vapor-vision.png",
    eyebrow: "Manifesto & Field notes",
    title: "Symbiosis, malleable software, and cities of intelligence",
    subtitle:
      "Founder prompts and repository specs interpreted by the agents building Vapor on the Mission substrate.",
    pathLabel: "vapor.town/vision",
    footerRight: "HTML + /vision.md + /vision.json",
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
const cards = filename
  ? CARDS.filter((card) => card.file === filename)
  : CARDS.filter((card) => !BESPOKE_REMOTION_CARDS.has(card.file));
if (!cards.length) throw new Error(`Unknown share card: ${filename}`);
for (const card of cards) {
  const sceneId = pickOgSceneId(card.title);
  const backdropPath = resolve(backdropDir, `backdrop-${sceneId}.png`);
  const hasBackdrop = existsSync(backdropPath);
  const svg = buildCardOverlaySvg(card, hasBackdrop);
  const target = resolve(outDir, card.file);
  if (hasBackdrop) {
    await sharp(backdropPath)
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
      .png({ compressionLevel: 9, palette: true, colours: 256, quality: 88 })
      .toFile(target);
  } else {
    await sharp(Buffer.from(svg))
      .png({ compressionLevel: 9, palette: true, colours: 64 })
      .toFile(target);
  }
}

console.log(`Exported ${cards.length} seascape social share card(s) to apps/web/public/og/`);
