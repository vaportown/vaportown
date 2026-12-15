// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Read Markdown as data. The build imports the reviewed JSON without Git, the
// network, or sibling repositories. The content job compares it to the pins.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { marked } from "marked";
import { CUMULUS_VERSION, INSTALL, VLINT_RELEASE } from "../apps/web/src/data/product.ts";
import { checkout, guideProducts as names, pins, sourceRepos } from "./content-pins.mjs";

const snapshot = new URL("../apps/web/src/data/tool-guides.json", import.meta.url);

// A renamed heading or second candidate needs a decision. Never silently
// publish whichever command happens to occur first in the document.
function one(matches, name) {
  assert.equal(matches.length, 1, "Expected one " + name + " in the README");
  return matches[0];
}

function inline(tokens) {
  for (const token of tokens) {
    assert.ok(["text", "codespan", "link", "strong", "em", "escape"].includes(token.type), "Unexpected inline " + token.type);
    if (token.type === "link") assert.match(token.href, /^(?:https:\/\/[^\s]+|#[a-z0-9-]+)$/);
    if (token.tokens) inline(token.tokens);
  }
}

function prose(block) {
  assert.equal(block?.type, "paragraph");
  inline(block.tokens);
  return block.raw.trim();
}

// These fields also appear as text nodes and accessible labels.
function plain(block) {
  const text = prose(block);
  assert.ok(block.tokens.every(t => t.type === "text"), "Expected text without Markdown");
  return text;
}

function code(block, lang) {
  assert.equal(block?.type, "code");
  assert.equal(block.lang, lang);
  assert.match(block.raw.trimEnd(), /^\x60{3}\w+\n[\s\S]*\n\x60{3}$/u, "Expected a closed code fence");
  assert.ok(block.text.trim() && !block.text.endsWith("\n") && !block.text.includes("```"), "Expected one nonempty code block");
  return block.text;
}

export function extractGuide(name, source) {
  const blocks = marked.lexer(source).filter(b => b.type !== "space" &&
    !(b.type === "html" && /^<!-- (?:claim|watch)\[[\w., -]+\] -->$/.test(b.raw.trim())));
  function section(title, depth = 2) {
    const heading = one(blocks.filter(b => b.type === "heading" && b.text === title), title);
    assert.equal(heading.depth, depth, title);
    const tail = blocks.slice(blocks.indexOf(heading) + 1);
    const end = tail.findIndex(b => b.type === "heading");
    return end === -1 ? tail : tail.slice(0, end);
  }
  const skills = name === "skills";
  assert.ok(skills || names.includes(name), "Unknown guide");
  const request = section("Ask your agent", 3);
  const prompt = code(one(request.filter(b => b.type === "code"), "agent prompt"), "text");

  // App READMEs can start with artwork. Only the setup request is shared.
  if (!["cumulus", "vlint", "spec"].includes(name)) {
    const position = blocks.indexOf(request[0]);
    const parent = blocks.slice(0, position).findLast(b => b.type === "heading" && b.depth < 3);
    assert.equal(parent?.depth, 2);
    assert.equal(parent.text, skills ? "Install an agent skill" : "Install");
    assert.equal(request.length, 1, "Keep the prompt self-contained");
    const source = skills
      ? "https://vapor.town/docs/clawhub-and-agent-skills-browser-automation.md"
      : "https://github.com/vaportown/" + sourceRepos[name];
    assert.ok(prompt.split(/\s+/).some(word => word === source || word === source + "."), "Name the setup source");
    return { prompt };
  }

  const product = { cumulus: "Cumulus", vlint: "vlint", spec: "vapor-spec" }[name];
  assert.equal(one(blocks.filter(b => b.type === "heading" && b.depth === 1), product), blocks[0]);
  assert.equal(blocks[0].text, product);

  const intro = blocks.slice(1, blocks.findIndex(b => b.type === "heading" && b.depth === 2));
  const tagline = one(intro.filter(b => b.type === "paragraph" && b.tokens.length === 1 && b.tokens[0].type === "strong"), "tagline").tokens[0];
  assert.ok(tagline.tokens.every(t => t.type === "text"), "Use text for the tagline");
  const title = tagline.text;
  if (name === "spec") return { title, prompt };

  const lead = one(intro.filter(b => b.type === "paragraph" && b.tokens[0].type === "text"), "intro");
  assert.ok(lead.tokens.every(t => t.type === "text"), "Use text for the opening");
  const start = section("Start");
  const table = one(section("How it compares").filter(b => b.type === "table"), "comparison");
  assert.equal(table.header.length, 3);
  assert.ok(table.rows.length > 1);
  for (const cell of [...table.header, ...table.rows.flat()]) inline(cell.tokens);
  const guide = {
    title, lead: lead.text, requirements: plain(start[0]),
    command: code(start[1], "sh"), expectation: plain(start[2]), output: code(start[3], "text"),
    result: plain(start[4]), prompt, comparison: table.raw.trim(),
  };
  if (name === "vlint") {
    assert.equal(start.length, 7);
    const bun = section("Setting up");
    const app = section("Check a page in your app", 3);
    assert.equal(bun.length, 2, "Expected Bun prerequisites and one command");
    const alternative = code(bun[1], "sh");
    for (const command of [guide.command, alternative]) {
      const steps = command.split(" &&\n");
      assert.equal(steps.length, 3, "Expected package, browser, and receipt commands");
      assert.ok(steps[0].includes(VLINT_RELEASE), "Check the vlint release");
      assert.ok(steps[1].endsWith("playwright-core install chromium"), "Check the browser install");
      assert.ok(steps[2].includes("vlint look "), "Check the receipt");
    }
    return { ...guide, fit: code(start[5], "sh"), fitted: prose(start[6]), bunRequirements: prose(bun[0]), bun: alternative,
      app: code(one(app.filter(b => b.type === "code"), "local example"), "sh"), reuse: prose(app[0]), local: plain(app[1]) };
  }

  assert.equal(start.length, 6);
  assert.deepEqual(start.filter(b => b.type === "code").map(b => b.lang), ["sh", "text"]);
  assert.ok(guide.command.startsWith(INSTALL.cumulus + " &&\n"), "Check the Homebrew command");
  const signed = section("Install a pinned release");
  assert.equal(signed.length, 3);
  const binary = code(one(signed.filter(b => b.type === "code"), "signed release"), "sh");
  for (const verb of ["download", "verify-asset"]) assert.ok(binary.includes("gh release " + verb + " v" + CUMULUS_VERSION + " "));
  const files = section("Put a change through the checker").filter(b => b.type === "code" && b.lang !== "sh");
  assert.deepEqual(files.map(b => b.lang), ["json", "md", "md", "json"]);
  return { ...guide, binary, before: prose(signed[0]), after: prose(signed[2]),
    platforms: JSON.parse(files[0].text), readme: files[1].text, install: files[2].text, config: JSON.parse(files[3].text) };
}

export function guideData(repos) {
  const guides = {};
  for (const name of names) {
    const readme = join(repos[name + "-guide"], "README.md");
    guides[name] = extractGuide(name, readFileSync(readme, "utf8"));
  }
  guides.skills = extractGuide("skills", readFileSync(new URL("../README.md", import.meta.url), "utf8"));
  return JSON.stringify(guides, null, 2) + "\n";
}

export function verifyGuides(repos) {
  assert.ok(readFileSync(snapshot, "utf8") === guideData(repos),
    "The developer guides differ from the pinned READMEs. Run npm run content:guides and inspect the changes.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = mkdtempSync(join(tmpdir(), "vapor-guides-"));
  try {
    const repos = {};
    for (const name of names) {
      const alias = name + "-guide";
      repos[alias] = (await checkout(dir, alias, pins[alias])).path;
    }
    writeFileSync(snapshot, guideData(repos));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
