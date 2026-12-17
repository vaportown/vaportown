// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { verifyCrawlerExample } from "../../scripts/content-examples.mjs";
import { auditRobotsTxtForAiSearch, buildAiCrawlerPolicy } from "../../apps/web/src/data/tools/catalog.ts";

const site = {
  siteOrigin: " https://docs.example.org/// ",
  siteName: " Example ",
  siteSummary: " Install the package. ",
  docsPaths: ["docs/start.md", "/plans.md"],
  privateDisallowPaths: ["/api/", "/auth/"],
};

it("assigns each crawler its own rules for all 32 combinations of the five controls", () => {
  for (let mask = 0; mask < 32; mask++) {
    const search = Boolean(mask & 1);
    const reader = Boolean(mask & 2);
    const training = Boolean(mask & 4);
    const google = Boolean(mask & 8);
    const input = Boolean(mask & 16);
    const policy = buildAiCrawlerPolicy({
      ...site,
      allowSearchBots: search,
      allowUserFetchBots: reader,
      allowTrainingBots: training,
      allowGoogleExtended: google,
      allowModelInput: input,
    });

    // Match the switches shown to the reader independently of the catalog and its audit parser.
    const expected = new Map([
      ["*", true],
      ["Claude-SearchBot", search], ["OAI-SearchBot", search], ["PerplexityBot", search],
      ["Claude-User", reader], ["ChatGPT-User", reader],
      ["ClaudeBot", training], ["GPTBot", training],
      ["Google-Extended", google],
    ]);
    const blocks = policy.robotsTxt.split("\n\n");
    assert.equal(blocks.pop(), "Sitemap: https://docs.example.org/sitemap.xml");
    assert.equal(blocks.length, expected.size);
    const allowed = [...expected.values()].filter(Boolean).length - 1; // Exclude the wildcard.
    assert.equal(policy.allowedBotCount, allowed);
    assert.equal(policy.blockedBotCount, 8 - allowed);
    for (const block of blocks) {
      const [heading = "", ...rules] = block.split("\n");
      const agent = /^User-agent: (\S+)$/.exec(heading)?.[1];
      assert.ok(agent && expected.has(agent), `Unexpected or duplicate group ${heading} for mask ${mask}`);
      assert.deepEqual(rules.sort(), expected.get(agent)
        ? ["Allow: /", "Disallow: /api/", "Disallow: /auth/"]
        : ["Disallow: /"], `${agent} for mask ${mask}`);
      expected.delete(agent);
    }
    assert.equal(policy.contentSignalHeader,
      `Content-Signal: search=${search ? "yes" : "no"}, ai-input=${input ? "yes" : "no"}, ai-train=${training ? "yes" : "no"}`);
  }
});

it("keeps the site description and guide URLs separate from the crawler exclusions", () => {
  fc.assert(fc.property(fc.uniqueArray(fc.nat(999), { minLength: 1, maxLength: 6 }), (ids) => {
    const paths = ids.map(id => `/private/${id}/`);
    const title = `Project ${ids[0]}`;
    const summary = `Read guide ${ids.at(-1)}.`;
    const { robotsTxt, llmsTxt } = buildAiCrawlerPolicy({
      ...site,
      siteName: ` ${title} `,
      siteSummary: ` ${summary} `,
      allowSearchBots: true,
      allowUserFetchBots: true,
      allowTrainingBots: true,
      allowGoogleExtended: true,
      allowModelInput: false,
      privateDisallowPaths: ["", "relative", ...paths.map(path => ` ${path} `)],
    });
    const groups = robotsTxt.split("\n\n").slice(0, -1);
    assert.equal(groups.length, 9);
    const rules = ["Allow: /", ...paths.map(path => `Disallow: ${path}`)].sort();
    for (const group of groups) {
      assert.deepEqual(group.split("\n").slice(1).sort(), rules);
    }
    const [name, description, section, ...links] = llmsTxt.split("\n").filter(Boolean);
    assert.equal(name, `# ${title}`);
    assert.equal(description, `> ${summary}`);
    assert.match(section ?? "", /^## \S/);
    assert.deepEqual(links, [
      "- [/docs/start.md](https://docs.example.org/docs/start.md)",
      "- [/plans.md](https://docs.example.org/plans.md)",
    ]);
  }));
});

it("binds every rule to its group in both published editions", () => {
  const sample = buildAiCrawlerPolicy({
    ...site, siteOrigin: "https://vapor.town", allowTrainingBots: false, allowGoogleExtended: false,
    allowModelInput: true, allowSearchBots: true, allowUserFetchBots: true,
  });
  const text = "# Example response header: " + sample.contentSignalHeader + "\n" + sample.robotsTxt;
  const html = (body: string) => "<pre><code>" + body + "</code></pre>";
  const md = (body: string) => "~~~txt\n" + body + "\n~~~";
  verifyCrawlerExample(html(text), md(text));
  verifyCrawlerExample("<p>Example</p>" + html(text), md(text.replaceAll("\n", "\r\n")));
  for (const changed of [
    text.replace("GPTBot\nDisallow: /", "GPTBot\n\nDisallow: /"),
    text.replace("Claude-SearchBot", "ClaudeBot"),
    text.replace("Disallow: /api/", "Allow: /api/"),
    text.replace("ai-train=no", "ai-train=yes"),
    text.replace("Sitemap: https", "Sitemap: http"),
  ]) {
    assert.throws(() => verifyCrawlerExample(html(changed), md(text)), /HTML/);
    assert.throws(() => verifyCrawlerExample(html(text), md(changed)), /Markdown/);
  }
});

it("treats a final named group without rules as an explicit group", () => {
  const audit = auditRobotsTxtForAiSearch([
    "User-agent: *", "Disallow: /", "",
    "User-agent: OAI-SearchBot", "# The final group has no rules.", "User-agent: Claude-User", "",
  ].join("\n"));
  assert.deepEqual(audit.blockedSearchBots, ["Claude-SearchBot", "PerplexityBot"]);
  assert.deepEqual(audit.blockedUserFetches, ["ChatGPT-User"]);
  assert.deepEqual(audit.blockedTrainingBots, ["ClaudeBot", "GPTBot"]);
  assert.ok(audit.googleExtendedDisallowed);
});

it("handles CR, LF, and CRLF while merging repeated groups", () => {
  const newline = fc.constantFrom("\r", "\n", "\r\n");
  const lines = [
    "User-agent: *", "Allow: /", "user-agent: OAI-SearchBot", "Disallow: / # root",
    "User-agent: GPTBot", "Disallow: /", "User-agent: gptbot", "Allow: /", "User-agent: oai-searchbot",
    "Sitemap: https://docs.example.org/sitemap.xml",
  ];
  fc.assert(fc.property(fc.array(newline, { minLength: lines.length, maxLength: lines.length }), ends => {
    const audit = auditRobotsTxtForAiSearch(lines.map((line, i) => line + ends[i]).join(""));
    assert.deepEqual(audit.blockedSearchBots, ["OAI-SearchBot"]);
    assert.deepEqual(audit.blockedTrainingBots, []);
    assert.ok(audit.hasSitemap);
  }), { seed: 9309 });
});

it("keeps unrelated groups separate and folds duplicate crawler names", () => {
  const userAgent = "User-agent: Claude-SearchBot\n";
  const lines = "User-agent: *\nDisallow: /\n" + userAgent.repeat(512)
    + "User-agent: ExampleBot\n" + "Disallow: /private/\n".repeat(512)
    + "User-agent: AnotherBot\nDisallow: /\nUser-agent: OAI-SearchBot\nAllow: /";
  const audit = auditRobotsTxtForAiSearch(lines);
  assert.deepEqual(audit.blockedSearchBots, ["PerplexityBot"]);
  assert.deepEqual(audit.patternedSearchBots, []);
});
