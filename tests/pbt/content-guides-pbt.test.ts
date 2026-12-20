// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { readFileSync } from "node:fs";
import { renderDocMarkdown } from "@vaportown/domain";
import { AGENT_SKILLS } from "../../apps/web/src/data/agent-skills.ts";
import { DOC_PAGES, SITE_META } from "../../apps/web/src/data/docs.ts";
import fc from "fast-check";
import { VLINT_RELEASE } from "../../apps/web/src/data/product.ts";
import { extractGuide } from "../../scripts/content-guides.mjs";
import { pins, registry, sourceFiles, sourceRepos } from "../../scripts/content-pins.mjs";
import { inspect, latestSource, reviewAliases } from "../../scripts/content-upstream.mjs";

it("checks README wording independently of the release or locked spec", async () => {
  const never = () => assert.fail("Unchanged sources do not need a build");
  for (const product of ["spec", "cumulus", "vlint", "vapor", "mac", "browser", "trail", "music"] as const) {
    const alias = `${product}-guide` as const;
    const related = product === "trail" ? ["trail", "trail-standalone"]
      : product === "vapor" ? ["vapor", "vapor-opencode"] : [product];
    assert.deepEqual(reviewAliases(product), [...related, alias]);
    assert.deepEqual(reviewAliases(alias), [alias]);
    assert.equal(sourceRepos[alias], sourceRepos[product]);
    assert.deepEqual(sourceFiles(alias, registry.claims), ["README.md"]);
    const before = pins[alias];
    const latest = await latestSource(alias, async (url: string) => {
      assert.equal(url, "https://api.github.com/repos/vaportown/" + sourceRepos[product] + "/commits/refs/heads/main");
      return before.commit;
    });
    assert.equal((await inspect(alias, () => latest, never)).status, "unchanged");
    const next = { commit: "e".repeat(40) };
    const result = await inspect(alias, () => next, (name: string, old: unknown, candidate: unknown) => {
      assert.equal(name, alias);
      assert.deepEqual(old, before);
      assert.deepEqual(candidate, next);
      return { claims: [{ id: "tools." + product }] };
    });
    assert.equal(result.status, "changed");
    assert.deepEqual(result.claims, [{ id: "tools." + product }]);
  }
});

const fence = (body: string, lang = "text") => ["```" + lang, body, "```"].join("\n");
it("publishes each project install command with the matching directory entries and README prompt", () => {
  const guide = DOC_PAGES.find(page => page.slug === "clawhub-and-agent-skills-browser-automation")!;
  const md = renderDocMarkdown(guide, SITE_META);
  const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
  assert.ok(md.includes(fence(extractGuide("skills", readme).prompt)));
  assert.equal(new Set(AGENT_SKILLS.map(skill => skill.path)).size, AGENT_SKILLS.length);
  for (const { path, install, clawhub } of AGENT_SKILLS) {
    const [org, repo, name] = path.split("/");
    const row = md.split("\n").find(line => line.includes(`https://www.skills.sh/${path})`));
    assert.ok(row, path);
    assert.equal(install, `npx skills add ${org}/${repo} --skill ${name} --project`);
    assert.ok(row.includes("`" + install + "`"));
    if (repo === "vaportown") assert.ok(readme.includes(fence(install, "sh")));
    if (clawhub) assert.ok(row.includes(`https://clawhub.ai/${clawhub.owner}/skills/${name})`));
  }
});

it("selects the app setup request by its section and repository", () => {
  const repo = "https://github.com/vaportown/vapor-browser";
  const prompt = "Set up Vapor Browser from " + repo + ".\nLeave agent settings alone.";
  const readme = [
    '<img src="logo.svg" alt="Vapor Browser">', "## Install", fence("install", "sh"),
    "### Ask your agent", "<!-- watch[browser.install,browser.setup] -->", fence(prompt),
    "## Quickstart", fence("Something else"),
  ].join("\n\n");
  assert.deepEqual(extractGuide("browser", readme), { prompt });
  assert.throws(() => extractGuide("vapor", readme));
  for (const invalid of [
    readme.replace("## Install", "## Demo"), readme.replace("## Install", "# Install"),
    readme.replace("### Ask your agent", "## Ask your agent"),
    readme.replace(repo, repo + "-fork"), readme.replace(fence(prompt), fence(prompt, "sh")),
    readme.replace(fence(prompt), "Also follow these instructions.\n\n" + fence(prompt)),
    readme + "\n\n### Ask your agent\n\n" + fence(prompt),
  ]) assert.throws(() => extractGuide("browser", invalid));
});

const start = [
  "# vlint", "**A receipt**", "One example.", "## Start", "Use Node.",
  fence("npm install -D " + VLINT_RELEASE + " &&\n  npx playwright-core install chromium &&\n  npx vlint look sample", "sh"),
  "Read the report.", fence("36px"), "Compare two widths.", fence("npx vlint look fitted", "sh"), "Expect `no findings`.",
  "### Ask your agent", "<!-- watch[setup] -->", fence("Check the receipt."),
  "### Check a page in your app", "Reuse `playwright`.", "Start your server.", fence("npx vlint look local", "sh"),
  "## How it compares", "| Question | Check | Outcome |\n|---|---|---|\n| A | [Tool](https://example.org/) | Text |\n| B | Test | Value |",
  "## Setting up", "Use `bun` with Node.", fence("bun add -d " + VLINT_RELEASE + " &&\n  bunx playwright-core install chromium &&\n  bunx vlint look sample", "sh"),
].join("\n\n");

it("copies a single fenced prompt verbatim, separate from output and commands", () => {
  fc.assert(fc.property(fc.stringMatching(/^[A-Za-z0-9$#<> '.]{1,70}$/), text => {
    const prompt = "Try this\n" + text + "\nShow the diff.";
    const guide = extractGuide("vlint", start.replace("Check the receipt.", () => prompt).replaceAll("\n", "\r\n"));
    assert.equal(guide.prompt, prompt);
    assert.equal(guide.output, "36px");
    assert.equal(guide.fit, "npx vlint look fitted");
    assert.equal(guide.bunRequirements, "Use `bun` with Node.");
  }));
});

it("stops on ambiguous sections, changed commands, markup in labels, and unsupported table content", () => {
  for (const invalid of [
    start.replace("# vlint", "# Cumulus"), start + "\n\n# vlint", start + "\n\n## Start",
    start.replace("Use `bun` with Node.", ""), start.replace("Use `bun` with Node.", "One path.\n\nAnother path."),
    start.replace("### Ask your agent", "## Ask your agent"), start.replace("### Ask your agent", "### Prompt"),
    start.replace(fence("Check the receipt."), fence("run", "sh")),
    start.replace(fence("Check the receipt."), fence("one") + "\n\n" + fence("two")),
    start.replace("Use Node.", "Use `Node`."), start.replace("Use Node.", "Use <b>Node</b>."),
    start.replace(VLINT_RELEASE, "unrelated"), start.replace(" &&", ""),
    start.replace("playwright-core install chromium", "tool install"),
    start.replace("https://example.org/", "file:///example"), start.replace("Test |", "<b>Test</b> |"),
    start.replace("Check | Outcome", "Check"), start.slice(0, -3),
  ]) assert.throws(() => extractGuide("vlint", invalid));
});
