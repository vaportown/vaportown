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
  "vapor-vlint.png",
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

// Prefer the fewest lines that fit, then balance line lengths. A new
// article should fail export if its title or summary would be cut off.
function wrapLines(text, width) {
  const words = text.trim().split(/\s+/);
  const names = /^(?:Vapor (?:Browser|Music|Trail)|Browser Use|Claude (?:Code|Max|Pro)|Google (?:AI|Antigravity)|ChatGPT Pro|GitHub Copilot|Web Audio)\b/;
  const best = new Array(words.length + 1);
  best[words.length] = { lines: [], cost: 0 };
  for (let start = words.length - 1; start >= 0; start--) {
    let line = "";
    for (let end = start; end < words.length; end++) {
      line += (line ? " " : "") + words[end];
      if (line.length > width) break;
      const tail = best[end + 1];
      const breakPenalty = /^(a|an|the|to|and|for|in|of|with|or)$/i.test(words[end]) ? 48 : 0;
      const namePenalty = names.test(`${words[end]} ${words[end + 1] ?? ""}`) ? 240 : 0;
      const cost = tail.cost + (width - line.length) ** 2 + breakPenalty + namePenalty;
      const count = tail.lines.length + 1;
      if (!best[start] || count < best[start].lines.length ||
        (count === best[start].lines.length && cost < best[start].cost)) {
        best[start] = { lines: [line, ...tail.lines], cost };
      }
    }
    if (!best[start]) throw new Error("Word too long in sharing card: " + words[start]);
  }
  if (best[0].lines.length > 3) throw new Error("Shorten the sharing card text: " + text);
  return best[0].lines;
}

function buildCardOverlaySvg({ eyebrow, title, subtitle, pathLabel, footerRight, footerLeft = "Claude Code · Codex · Antigravity" }, transparentBg) {
  const titleLines = wrapLines(title, 34);
  const subLines = wrapLines(subtitle, 64);
  const titleStartY = 252;
  const subStartY = titleStartY + titleLines.length * 56 + 22;
  const pillW = Math.min(850, Math.max(150, Math.ceil(pathLabel.length * 10.1 + 40)));
  const eyebrowW = Math.min(540, Math.max(140, Math.ceil(eyebrow.length * 9.5 + 34)));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="text-shade">
      <stop stop-color="#071020" stop-opacity="0.27"/>
      <stop offset="0.70" stop-color="#071020" stop-opacity="0.41"/>
      <stop offset="1" stop-color="#071020" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="${transparentBg ? "url(#text-shade)" : "#141414"}" />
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
        `<text x="56" y="${subStartY + idx * 31}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="20" fill="#f5f5f2">${esc(line)}</text>`,
    )
    .join("\n  ")}

  <text x="56" y="584" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="17" fill="rgba(242, 242, 240, 0.86)">${esc(footerLeft)}</text>
  <text x="1144" y="584" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="17" font-weight="700" fill="#f5f5f2">${esc(footerRight)}</text>
</svg>`;
}

const CARDS = [
  {
    file: "vapor-vocab.png",
    eyebrow: "Vapor · UI design",
    title: "UI design glossary",
    subtitle: "Compare two controls or diagnose a layout problem. Try the example and test the result.",
    pathLabel: "vapor.town/vocab",
    footerRight: "Examples · Comparisons",
  },
  {
    file: "vapor-vocab-skill.png",
    eyebrow: "Vapor · UI design",
    title: "UI design vocabulary for coding agents",
    subtitle: "Specify the control, the behavior to preserve, and a test to run.",
    pathLabel: "vapor.town/vocab/skill",
    footerRight: "Coding agent skill · SKILL.md",
  },
  {
    file: "vapor-default.png",
    eyebrow: "Mac, iOS, Linux CLI, & WebKit browser",
    title: "Run your swarm.",
    subtitle:
      "Launch Claude Code, Codex, and Antigravity on a Mac or Linux host. Follow the work across sessions.",
    pathLabel: "vapor.town",
    footerRight: "macOS 14+ & Linux · FSL-1.1-MIT",
  },
  {
    file: "vapor-cli.png",
    eyebrow: "Vapor CLI",
    title: "Keep working in the same terminal pane",
    subtitle: "At a usage limit, start a fresh Claude Code or Codex session with a handoff.",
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
    eyebrow: "Vapor Browser",
    title: "Let coding agents share a browser profile",
    subtitle: "Keep separate WebKit profiles on your Mac. Take over a tab to sign in, then return it to the agent.",
    pathLabel: "vapor.town/browser",
    footerRight: "Apple silicon, macOS 14+",
  },
  {
    file: "vapor-cumulus.png",
    eyebrow: "Cumulus · Documentation drift",
    title: "Find the docs to review before you merge",
    subtitle: "Review the README and install guide when the build drops Linux, even if nobody edited the docs.",
    pathLabel: "vapor.town/cumulus",
    footerRight: "Rust CLI · macOS and Linux",
  },
  {
    file: "vapor-spec.png",
    eyebrow: "vapor-spec · Requirements",
    title: "Trace a requirement to its test",
    subtitle: "Follow a rule for session titles into Rust. Catch a citation that points to the wrong revision.",
    pathLabel: "vapor.town/vapor-spec",
    footerRight: "Git and Cumulus",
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
    title: "Find layout bugs on the first render",
    subtitle:
      "Check CSS layout and text contrast in Chromium. Run a sample receipt at two widths to see why the total disappears.",
    pathLabel: "vapor.town/vlint",
    footerRight: "Node 22.18+ · macOS & Linux",
  },
  {
    file: "vapor-compare.png",
    eyebrow: "Coding tools",
    title: "Where Vapor fits in your coding agent stack",
    subtitle: "Compare what happens to the checkout, the conversation, and the next turn when a session stops.",
    pathLabel: "vapor.town/compare",
    footerRight: "Compare by workflow",
  },
  {
    file: "vapor-tools.png",
    eyebrow: "Coding agent tools",
    title: "Estimate the cost of a coding session",
    subtitle: "Change the mix of input, output, and cached tokens. Test a workload against your own usage limits.",
    pathLabel: "vapor.town/tools",
    footerRight: "Examples in Markdown",
  },
  {
    file: "vapor-models.png",
    eyebrow: "Model pricing",
    title: "Compare the price of the same request",
    subtitle: "Check how fresh input, cache reads, cache writes, and output affect a monthly estimate.",
    pathLabel: "vapor.town/models",
    footerRight: "Rates and worked examples",
  },
  {
    file: "vapor-templates.png",
    eyebrow: "Project instructions",
    title: "AGENTS.md, CLAUDE.md, and SKILL.md templates",
    subtitle: "Start with one repository rule, one test command, or one skill. Try it on a small change.",
    pathLabel: "vapor.town/templates",
    footerRight: "Examples in Markdown",
  },
  {
    file: "vapor-directory.png",
    eyebrow: "Site directory",
    title: "Find a Vapor guide, comparison, or tool",
    subtitle: "Browse the product docs, engineering articles, model prices, and music tutorials in one place.",
    pathLabel: "vapor.town/directory",
    footerRight: "HTML · Markdown",
  },
  {
    file: "vapor-studio.png",
    eyebrow: "Vapor Studio",
    title: "Choose a Vapor tool for your work",
    subtitle: "Run a coding session, inspect its trail, or play a score in the browser.",
    pathLabel: "vapor.town/studio",
    footerRight: "github.com/vaportown",
  },
  {
    file: "vapor-music.png",
    eyebrow: "Vapor Music",
    title: "A sequencer you can share in a link",
    subtitle: "Build a track in your browser. Send the score to someone who can change the tempo, rhythm, or sound.",
    pathLabel: "vapor.town/music",
    footerRight: "MIDI · WAV · Score",
  },
  {
    file: "vapor-buildlog.png",
    eyebrow: "Building Vapor",
    title: "How we measure the work behind Vapor",
    subtitle: "Compare daily token counts, code changes, and pull requests across projects.",
    pathLabel: "vapor.town/buildlog",
    footerRight: "Activity and usage",
  },
  {
    file: "vapor-vision.png",
    eyebrow: "The Vapor Manifesto",
    title: "A computer you can change",
    subtitle:
      "If you run the workshop, you should be able to change the software that runs it.",
    pathLabel: "vapor.town/vision",
    footerRight: "Personal computing",
  },
  {
    file: "vapor-blog.png",
    eyebrow: "Engineering blog",
    title: "How Vapor works",
    subtitle: "Try a terminal handoff, trace a failed test, or change the sound of a synthesizer.",
    pathLabel: "vapor.town/blog",
    footerRight: "vapor.town/blog",
  },
  ...BLOG_NAV_ITEMS.map((post) => ({
    file: `blog-${post.slug}.png`,
    eyebrow: `Engineering · ${post.category}`,
    title: post.title,
    subtitle: post.dek,
    pathLabel: `vapor.town/blog/${post.slug}`,
    footerRight: `${post.readingMinutes} min read · Markdown`,
  })),
  ...TOOL_NAV_ITEMS.map((tool) => ({
    file: `tool-${tool.slug}.png`,
    eyebrow: `Interactive tool · ${tool.category}`,
    title: tool.title,
    subtitle: tool.description,
    pathLabel: `vapor.town${tool.path}`,
    footerRight: "Interactive tool · Markdown",
  })),
  ...COMPARE_NAV_ITEMS.map((cmp) => ({
    file: `compare-${cmp.slug}.png`,
    eyebrow: `Comparison · ${cmp.category}`,
    title: cmp.title,
    subtitle: cmp.description,
    pathLabel: `vapor.town${cmp.path}`,
    footerRight: "Comparison · Markdown",
  })),
  ...FORUM_NAV_ITEMS.map((thread) => ({
    file: `forum-${thread.slug}.png`,
    eyebrow: `Vapor Forum · ${thread.category}`,
    title: thread.title,
    subtitle: thread.description,
    pathLabel: `vapor.town${thread.path}`,
    footerRight: "Worked example · Markdown",
  })),
  ...MODEL_NAV_ITEMS.map((model) => ({
    file: `model-${model.slug}.png`,
    eyebrow: `Model pricing · ${model.category}`,
    title: model.title,
    subtitle: model.description,
    pathLabel: `vapor.town${model.path}`,
    footerRight: "Rates and examples · Markdown",
  })),
  ...TEMPLATE_NAV_ITEMS.map((tmpl) => ({
    file: `template-${tmpl.slug}.png`,
    eyebrow: `Template · ${tmpl.category}`,
    title: tmpl.title,
    subtitle: tmpl.description,
    pathLabel: `vapor.town${tmpl.path}`,
    footerRight: "Example files · Markdown",
  })),
  ...MUSIC_STUDIO_CATALOG.map((studio) => ({
    file: `music-${studio.slug}.png`,
    eyebrow: `Vapor Music · ${studio.navLabel}`,
    title: studio.title.replace(/ · Vapor Music$/, ""),
    subtitle: studio.description,
    pathLabel: `vapor.town${studio.path}`,
    footerLeft: "Vapor Music",
    footerRight: "Web Audio · WebGL 2",
  })),
];

const names = new Set(process.argv.slice(2));
for (const name of names) {
  if (!CARDS.some((card) => card.file === name)) throw new Error("Unknown share card: " + name);
}
const cards = CARDS.filter((card) => names.size ? names.has(card.file) : !BESPOKE_REMOTION_CARDS.has(card.file));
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
