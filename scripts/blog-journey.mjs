// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import guides from "../apps/web/src/data/tool-guides.json" with { type: "json" };
import { openInteractivePage, checkOutline, assertNoOverflow, assertSyntaxHighlighting, assertDenseTable, assertReadableOverlay } from "./navigation-assertions.mjs";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to a fresh build served on a loopback origin.");
const origin = new URL(base).origin;
const output = process.env.VLINT_WALK_DIR;
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));

const fieldReport = "/blog/subscription-yield-measured-locally";

async function inspectVerificationDiagrams(page) {
  const diagrams = page.locator(".md-diagram svg");
  await diagrams.first().waitFor();
  assert.equal(await diagrams.count(), 3);
  for (const name of ["simulation-replay", "model-checking", "lean-ranking"]) {
    const path = "/diagrams/verification/" + name + ".svg";
    const image = page.locator(`a[href="${path}"] svg`);
    assert.ok(await image.getAttribute("aria-label"));
    const drawing = image.locator("use");
    assert.equal(await drawing.getAttribute("href"), path + "#drawing");
    await page.waitForFunction(src => {
      const node = document.querySelector(`a[href="${src}"] use`);
      return node && node.getBBox().width > 0;
    }, path);
  }
}

async function inspectApprovalCommands(page) {
  const command = page.locator(".code-frame pre code").filter({ hasText: "vapor health --session ID --json" });
  await command.waitFor();
  assert.equal(await command.textContent(), "vapor trail session-waits --session ID\nvapor health --session ID --json");
  const flags = await command.locator(".shell-option").evaluateAll(nodes => nodes.map(node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return [node.textContent, range.getBoundingClientRect().height <= parseFloat(getComputedStyle(node).lineHeight) + 1];
  }));
  assert.deepEqual(flags, [["--session", true], ["--session", true], ["--json", true]]);
}

async function inspectArchive(page) {
  const search = page.getByRole("searchbox", { name: "Search essays" });
  const posts = page.locator(".vb-index-list h2 a");
  const total = await posts.count();
  const lead = page.locator(".essay-lead");
  if (await posts.first().getAttribute("href") === fieldReport) {
    const readings = await lead.locator(".essay-track").evaluateAll(tracks => tracks.map(track =>
      Math.round(100 * track.firstElementChild.getBoundingClientRect().width / track.getBoundingClientRect().width)));
    assert.deepEqual(readings, [51, 100]);
    assert.equal(await lead.getByRole("link", { name: "Read essay" }).getAttribute("href"), fieldReport);
  }
  assert.ok(await search.evaluate(async input => {
    await document.fonts.ready;
    const ctx = document.createElement("canvas").getContext("2d");
    const style = getComputedStyle(input);
    ctx.font = style.font;
    return input.clientWidth >= ctx.measureText(input.placeholder).width + 1.25 * parseFloat(style.fontSize);
  }), "Leave room for the search hint and the browser’s clear button.");
  await search.fill("zzz[no matches]");
  assert.equal(await posts.count(), 0);
  await page.getByRole("button", { name: "Clear search" }).click();
  assert.equal(await posts.count(), total);
  assert.ok(await search.evaluate(el => document.activeElement === el));
  await search.pressSequentially("Claude Ultra   FABLE");
  const match = page.locator(`.vb-index-list h2 a[href="${fieldReport}"]`);
  await match.click();
  await page.locator(".essay-post").waitFor();
  await page.goBack();
  await search.waitFor();
  assert.equal(await search.inputValue(), "Claude Ultra   FABLE");
  const matches = await posts.count();
  assert.ok(matches > 0 && matches < total);

  // Two visits to the archive can have different filters at the same URL.
  const expectQuery = async (value, count) => {
    await page.waitForFunction(query => document.querySelector(".essay-filter input")?.value === query, value);
    assert.equal(await posts.count(), count);
  };
  await page.locator('footer a[href="/blog"]').click();
  await expectQuery("", total);
  await search.fill("zzz[no matches]");
  await page.goBack();
  await expectQuery("Claude Ultra   FABLE", matches);
  await page.goForward();
  await expectQuery("zzz[no matches]", 0);
  await search.fill("");
  assert.equal(await posts.count(), total);
}

async function inspectWeeklyMeter(page, image) {
  await openInteractivePage(page, origin + fieldReport);
  await page.locator(".vb-prose").waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.locator(".vb-prose p").first().evaluate(node =>
    node.getBoundingClientRect().top < innerHeight - 75), "The article opening is below the first screen");
  await checkOutline(page);
  const meter = page.locator("#weekly-meter");
  await meter.waitFor();
  const feedback = meter.getByRole("status");
  const values = () => feedback.locator("dd").allTextContents();
  const observed = ["$19.75", "$1,975.24", "$8,465.31", "42.3×"];
  assert.deepEqual(await values(), observed);
  assert.match(await feedback.innerText(), /23.81/);
  if (output) {
    // A sticky header otherwise covers controls in a capture taller than the viewport.
    const box = await meter.boundingBox();
    assert.ok(box);
    const offset = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: join(output, image), fullPage: true, animations: "disabled",
      clip: { ...box, x: box.x + offset.x, y: box.y + offset.y }, scale: "css" });
  }
  await meter.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
  await assertReadableOverlay(meter);
  await meter.evaluate(el => el.scrollIntoView({ block: "end", behavior: "instant" }));
  await assertReadableOverlay(meter);
  const cost = meter.getByLabel("API total ($)");
  const end = meter.getByLabel("End (%)");
  await end.fill("8.48");
  await cost.fill("124.44");
  assert.equal((await values())[2], "$6,348.98");
  await meter.getByRole("checkbox").check();
  assert.deepEqual(await values(), []);
  assert.match(await feedback.innerText(), /same weekly window/);
  await meter.getByRole("button", { name: "Claude Fable" }).click();
  assert.deepEqual(await values(), ["$5.14", "$514.00", "$2,202.86", "11.0×"]);
  await end.fill("0");
  assert.deepEqual(await values(), []);
  assert.equal(await end.getAttribute("aria-invalid"), "true");
  await end.fill("100");
  await cost.fill("");
  assert.deepEqual(await values(), []);
  await cost.fill("0");
  assert.equal((await values())[2], "$0.00");
  await end.fill("0.01");
  await cost.fill("135.76");
  assert.equal((await values())[2], "$5,818,285.71");
  assert.ok(await feedback.locator("dd").evaluateAll(entries =>
    entries.every(d => d.scrollWidth <= d.clientWidth + 1 &&
      d.offsetHeight < parseFloat(getComputedStyle(d).lineHeight) * 1.5)), "A projected price split across lines");
  await assertNoOverflow(page, "long weekly estimate");
  await meter.getByRole("button", { name: "Google Dec 12–13" }).click();
  assert.deepEqual(await values(), observed);
  await assertNoOverflow(page, "weekly meter " + image);
}

async function checkpoint(page, name, continuation) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  // Chromium can repeat the top of a tall article after row 16,384. Split
  // long articles in document coordinates and keep the second half in the map.
  const { width, height } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  const files = continuation ? [name, continuation] : [name];
  const rows = Math.ceil(height / files.length);
  assert.ok(rows < 16_384, `Split ${name} into shorter captures (${rows} rows).`);
  for (const [index, file] of files.entries()) {
    const y = index * rows;
    const clip = { x: 0, y, width, height: Math.min(rows, height - y) };
    const image = await page.screenshot({ path: join(output, file), fullPage: true, clip, scale: "css" });
    assert.equal(image.readUInt32BE(20), clip.height, `Unexpected PNG height for ${file}.`);
  }
}

async function assertDesktopMarginNotes(page, label) {
  const report = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll(".vb-prose-row"));
    const notes = Array.from(document.querySelectorAll(".vb-margin-note"));
    if (notes.length < 5) {
      return { ok: false, reason: `Expected >= 5 margin notes, found ${notes.length}` };
    }
    for (const row of rows) {
      const main = row.querySelector(".vb-prose-row-main");
      const note = row.querySelector(".vb-margin-note");
      if (!main || !note) continue;
      const mr = main.getBoundingClientRect();
      const nr = note.getBoundingClientRect();
      if (nr.left < mr.right + 12) {
        return {
          ok: false,
          reason: `Margin note ${note.id} did not sit in right rail (note.left=${nr.left}, main.right=${mr.right})`,
        };
      }
    }
    const prose = document.querySelector(".vb-prose");
    if (prose) {
      const proseLeft = prose.getBoundingClientRect().left;
      for (const child of Array.from(prose.children)) {
        if (child.classList.contains("vb-margin-note")) continue;
        const cr = child.getBoundingClientRect();
        if (cr.width > 0 && cr.left > proseLeft + 80) {
          return {
            ok: false,
            reason: `Non-note element <${child.tagName.toLowerCase()} class="${child.className}"> auto-placed into right rail (left=${cr.left}, proseLeft=${proseLeft})`,
          };
        }
      }
    }
    for (let i = 1; i < notes.length; i += 1) {
      const prev = notes[i - 1].getBoundingClientRect();
      const curr = notes[i].getBoundingClientRect();
      if (curr.top < prev.bottom - 1) {
        return {
          ok: false,
          reason: `Vertical overlap between ${notes[i - 1].id} (bottom=${prev.bottom}) and ${notes[i].id} (top=${curr.top})`,
        };
      }
    }
    return { ok: true, count: notes.length };
  });
  assert.ok(report.ok, `${label} desktop margin-note check failed: ${report.reason}`);
}

async function assertMobileMarginNotes(page, label) {
  const report = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll(".vb-prose-row"));
    if (rows.length < 5) {
      return { ok: false, reason: `Expected >= 5 prose-note rows, found ${rows.length}` };
    }
    for (const row of rows) {
      const main = row.querySelector(".vb-prose-row-main");
      const note = row.querySelector(".vb-margin-note");
      if (!main || !note) continue;
      const mr = main.getBoundingClientRect();
      const nr = note.getBoundingClientRect();
      if (nr.top < mr.bottom - 2) {
        return {
          ok: false,
          reason: `Mobile margin note ${note.id} did not stack below paragraph (note.top=${nr.top}, main.bottom=${mr.bottom})`,
        };
      }
      if (nr.right > window.innerWidth + 1) {
        return {
          ok: false,
          reason: `Mobile margin note ${note.id} overflowed viewport (right=${nr.right}, width=${window.innerWidth})`,
        };
      }
    }
    return { ok: true };
  });
  assert.ok(report.ok, `${label} mobile margin-note check failed: ${report.reason}`);
}

try {
  const context = await owned.browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  const errors = [];
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) {
      if (url.pathname === "/api/analytics/config") {
        return route.fulfill({ json: { enabled: false } });
      }
      return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
    }
    return route.continue();
  });

  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));

  // 1. Open the blog index and check the published essays.
  await openInteractivePage(page, `${origin}/blog`);
  await page
    .getByRole("heading", { level: 1, name: "How Vapor works" })
    .waitFor();
  assert.equal(await page.title(), "Engineering blog · Vapor");
  assert.ok(
    (await page.locator(".vb-index-card").count()) >= 10,
    "Expected at least ten published essays on /blog.",
  );
  await page.locator(".vs-cta").getByRole("link", { name: /Download Vapor/ }).first().waitFor();
  await assertNoOverflow(page, "/blog desktop");
  await checkpoint(page, "01-blog-index.png");
  await inspectArchive(page);

  // Verify what changes in the example, including cases that defeat the initial reading.
  async function inspect(figure, label, values, explanation) {
    const sample = page.locator("#fig-" + figure);
    const button = sample.getByRole("button", { name: label, exact: true });
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true", label);
    const card = sample.locator(".vb-detail-card");
    assert.deepEqual(await card.locator("dd").allTextContents(), values, label);
    if (explanation) assert.match(await card.innerText(), explanation, label);
  }

  await page
    .getByRole("link", { name: /What coding agent transcripts hide about token costs and quotas/ })
    .first()
    .click();
  await page.waitForURL("**/blog/measuring-ai-subscription-subsidies");
  await page
    .getByRole("heading", {
      level: 1,
      name: /What coding agent transcripts hide about token costs and quotas/,
    })
    .waitFor();
  await inspect("transcript-market-map", "Two readings", ["62%", "3 percentage points"]);
  await inspect("transcript-market-map", "Payer confirmed", ["1", "0"], /You need later observations/);
  await inspect("token-to-fuel-prism", "Half the hits", ["23,000 / 18,000", "10.76 fuel"]);
  await inspect("token-to-fuel-prism", "No hits", ["41,000 / 0", "17.60 fuel"]);
  await inspect("quota-forecast-states", "61 fuel", ["Unknown", "0.89 fuel"]);
  await inspect("quota-forecast-states", "64 fuel", ["No", "1.28 fuel"]);
  await inspect("quota-forecast-states", "60 fuel", ["Yes", "0.11 fuel"]);
  await assertDesktopMarginNotes(page, "Post #4 (Vapor Trail)");
  await assertSyntaxHighlighting(page, "Post #4 (Vapor Trail)");
  await assertNoOverflow(page, "Post #4 desktop");
  await checkpoint(page, "02-post-trail.png");

  // 3. Open Post #1 (Verification & testing), exercise interactive Tufte controls, check provenance & margin rail.
  await openInteractivePage(page, `${origin}/blog/formal-verification-and-testing`);
  await page
    .getByRole("heading", {
      level: 1,
      name: /How we verify agent-written code across five layers/,
    })
    .waitFor();
  await inspectVerificationDiagrams(page);
  await inspect("verification-funnel", "1 then 2 bytes", ["3 replacement characters", "■"]);
  await inspect("verification-funnel", "2 then 1 byte", ["2 replacement characters", "■"]);
  assert.match(
    await page.locator(".vb-provenance-card").innerText(),
    /Vapor engineering used AI to draft this article\. AI editorial review by Codex \(GPT-6\)\. Sources reviewed on \d{4}-\d{2}-\d{2}\./,
  );
  await assertDesktopMarginNotes(page, "Post #1 (Verification)");
  await assertSyntaxHighlighting(page, "Post #1 (Verification)");
  await assertNoOverflow(page, "Post #1 desktop");
  await checkpoint(page, "03-post-verification.png", "03-post-verification-end.png");

  // 4. Open Post #2 (Rex & in-place handoff), exercise decisions, diagrams, and margin notes.
  await openInteractivePage(page, `${origin}/blog/rex-and-the-layer-above-the-harness`);
  await page
    .getByRole("heading", {
      level: 1,
      name: /How Vapor changes subscriptions in one terminal pane/,
    })
    .waitFor();
  const rexMap = page.locator("#fig-ecosystem-map");
  await rexMap.waitFor();
  const rexChips = rexMap.locator(".vb-chip");
  for (const [index, name] of ["Rex", "OpenCode", "T3 Code", "Paseo", "Vapor"].entries()) {
    await rexChips.nth(index).click();
    assert.equal(await rexChips.nth(index).getAttribute("aria-pressed"), "true");
    assert.equal(await rexMap.locator("h4").innerText(), name);
  }
  await page.locator("#fig-hourglass-stack").getByRole("button", { name: "Managed pane" }).click();
  await page.locator("#fig-swap-timeline").getByRole("button", { name: /Recheck/ }).click();
  assert.match(await page.locator("#fig-swap-timeline h4").innerText(), /Check for new work/);
  await page.locator("#fig-ecosystem-map").scrollIntoViewIfNeeded();
  await assertDesktopMarginNotes(page, "Post #2 (Rex & Vapor)");
  await assertSyntaxHighlighting(page, "Post #2 (Rex & Vapor)");
  await assertNoOverflow(page, "Post #2 desktop");
  await checkpoint(page, "04-post-rex.png");

  // 5. Open Post #3 (Agent browsers & vapor-browser), exercise market-map controls & margin rail.
  await openInteractivePage(page, `${origin}/blog/agent-browsers-and-vapor-browser`);
  await page
    .getByRole("heading", {
      level: 1,
      name: /How three coding agents can share a browser sign-in/,
    })
    .waitFor();
  await inspect("agent-browser-market-map", "Public preview", ["Build 42, private notes", "Build 42"], /visitor can see the build number/);
  await inspect("agent-browser-market-map", "Private notes exposed", ["Build 42, private notes", "Build 42, private notes"], /would miss the disclosure/);
  await assertDesktopMarginNotes(page, "Post #3 (Agent Browsers)");
  await assertSyntaxHighlighting(page, "Post #3 (Agent Browsers)");
  await assertNoOverflow(page, "Post #3 desktop");
  await checkpoint(page, "05-post-browsers.png");

  // 5b. Open Post #6 (Visual linting without screenshots), verify margin rail and zero overflow.
  await openInteractivePage(page, `${origin}/blog/visual-linting-without-screenshots`);
  await page
    .getByRole("heading", {
      level: 1,
      name: /Visual linting without screenshot baselines/,
    })
    .waitFor();
  await assertDesktopMarginNotes(page, "Post #6 (Visual linting)");
  await assertSyntaxHighlighting(page, "Post #6 (Visual linting)");
  await assertNoOverflow(page, "Post #6 desktop");

  // Measure the rendered gaps independently of the figure's caption.
  const gaps = page.locator("#fig-gutters");
  const readGaps = () => gaps.evaluate((el) => {
    const box = (suffix) => el.querySelector("[data-gutter-" + suffix + "]");
    const rect = (suffix) => box(suffix).getBoundingClientRect();
    return [
      rect("nav").top - rect("card").bottom,
      rect("aside").top - rect("nav").bottom,
      rect("page").bottom - parseFloat(getComputedStyle(box("page")).borderBottomWidth) - rect("footer").bottom,
    ].map(Math.round);
  });
  assert.deepEqual(await readGaps(), [20, 10, 10]);
  await gaps.getByRole("button", { name: "Article margin" }).click();
  assert.deepEqual(await readGaps(), [10, 10, 10]);
  await gaps.getByRole("button", { name: "Bottom padding" }).click();
  assert.deepEqual(await readGaps(), [10, 10, 0]);

  await openInteractivePage(page, `${origin}/blog/dark-mode-contrast-linting`);
  const contrast = page.locator("#fig-dark-mode-contrast");
  await contrast.getByRole("button", { name: "Light, fixed fill" }).click();
  const fill = () => contrast.locator("svg text").evaluate((text) => getComputedStyle(text).fill);
  const fixed = await fill();
  assert.match(await contrast.locator("h4").innerText(), /Meets/);
  await contrast.getByRole("button", { name: "Dark, fixed fill" }).click();
  assert.equal(await fill(), fixed);
  assert.match(await contrast.locator("h4").innerText(), /Below/);
  await contrast.getByRole("button", { name: "Dark, inherited color" }).click();
  assert.equal(await contrast.locator("svg text").getAttribute("fill"), "currentColor");
  assert.notEqual(await fill(), fixed);
  assert.match(await contrast.locator("h4").innerText(), /Meets/);

  // Check the worktree and Rust storage article.
  await openInteractivePage(page, `${origin}/blog/claude-code-worktree-rust-disk-space`);
  await page
    .getByRole("heading", {
      level: 1,
      name: /Why Rust builds fill the disk in Claude Code worktrees/,
    })
    .waitFor();
  const worktree = page.getByRole("navigation", { name: "Continue reading" });
  await worktree.locator('a[href="/docs/git-worktrees-for-coding-agents"]').waitFor();
  await worktree.locator('a[href="/blog/claude-code-skills-and-skill-md"]').waitFor();
  await assertDesktopMarginNotes(page, "Worktree & Rust disk space");
  await assertSyntaxHighlighting(page, "Worktree & Rust disk space");
  await assertNoOverflow(page, "Worktree & Rust disk space desktop");

  // 5d. Open Multi-forge PR shepherd & /btw messaging essay, verify forge table, margin rail, and zero overflow.
  await openInteractivePage(page, `${origin}/blog/multi-forge-pr-shepherd-and-btw-messaging`);
  await page
    .getByRole("heading", {
      level: 1,
      name: /How Vapor watches code reviews across 10 Git forges/,
    })
    .waitFor();
  const forge = page.getByRole("navigation", { name: "Continue reading" });
  await forge.locator('a[href="/compare/forgejo-vs-gitea"]').waitFor();
  const methods = page.locator("main table").filter({ hasText: "noFastForward" });
  await methods.waitFor();
  assert.equal(await methods.locator("tbody tr").count(), 6);
  assert.match(await methods.innerText(), /fast_forward/);
  const article = await page.locator("main").innerText();
  assert.match(article, /Only --merge can upgrade a watch/);
  assert.match(article, /vapor land --merge <url> --method squash/);
  assert.match(article, /can join the first watch/);
  assert.match(article, /allow_failure: true/);
  assert.match(article, /one page of up to 100 jobs/);
  assert.match(article, /leaves a pull request in the merge queue/);
  await assertDesktopMarginNotes(page, "Multi-forge PR shepherd");
  await assertNoOverflow(page, "Multi-forge PR shepherd desktop");

  // Check both the first-ranked subscription and the tier that the host will accept.
  await openInteractivePage(page, `${origin}/blog/cross-platform-rust#host`);
  const reserve = page.locator("main table").filter({ hasText: "Tier after the fuel check" });
  await reserve.waitFor();
  const results = await reserve.locator("tbody tr").evaluateAll((rows) =>
    rows.map((row) => Array.from(row.cells, (cell) => cell.textContent.trim())),
  );
  assert.deepEqual(results, [["25 fuel (default)", "Standard", "B"], ["10 fuel", "Frontier", "A"]]);
  assert.match(await page.locator("main").innerText(), /B ranks first in both runs/);
  await assertNoOverflow(page, "Cross-platform launch example");

  await inspectWeeklyMeter(page, "weekly-meter.png");
  await assertDenseTable(page);
  const studyResponse = await context.request.get(origin + "/examples/subscription-usage.json");
  assert.ok(studyResponse.ok());
  const study = await studyResponse.json();
  assert.equal(study.google.primary[1].apiUsd, 82.96);
  assert.equal(study.benchmark.rows.length, 6);
  assert.equal(study.claude.fable.overallEnd, 51);

  // 6. Verify machine-readable Markdown twins (/blog/<slug>.md), RSS (/blog/rss.xml), and /llms.txt.
  for (const [slug, expectedHeading] of [
    [
      "measuring-ai-subscription-subsidies",
      "# What coding agent transcripts hide about token costs and quotas",
    ],
    [
      "formal-verification-and-testing",
      "# How we verify agent-written code across five layers",
    ],
    [
      "rex-and-the-layer-above-the-harness",
      "# How Vapor changes subscriptions in one terminal pane",
    ],
    [
      "agent-browsers-and-vapor-browser",
      "# How three coding agents can share a browser sign-in",
    ],
    [
      "visual-linting-without-screenshots",
      "# Visual linting without screenshot baselines in Chromium",
    ],
    [
      "claude-code-worktree-rust-disk-space",
      "# Why Rust builds fill the disk in Claude Code worktrees",
    ],
    [
      "multi-forge-pr-shepherd-and-btw-messaging",
      "# How Vapor watches code reviews across 10 Git forges",
    ],
  ]) {
    const mdRes = await page.request.get(`${origin}/blog/${slug}.md`);
    assert.equal(mdRes.status(), 200);
    assert.match(mdRes.headers()["content-type"] ?? "", /text\/markdown/);
    const mdText = await mdRes.text();
    assert.ok(mdText.includes(expectedHeading), `Missing heading in ${slug}.md`);
    assert.ok(mdText.includes("> **Note ("), `Missing margin-note blockquote in ${slug}.md`);
  }

  const rssRes = await page.request.get(`${origin}/blog/rss.xml`);
  assert.equal(rssRes.status(), 200);
  const rssText = await rssRes.text();
  assert.match(rssText, /<rss version="2\.0"/);
  assert.ok(rssText.includes("measuring-ai-subscription-subsidies"));

  // A feed reader cannot resolve a fragment or site path against the article.
  const reportMd = await page.request.get(origin + fieldReport + ".md");
  assert.equal(reportMd.status(), 200);
  const exported = await reportMd.text();
  const destinations = ["/examples/subscription-usage.json"];
  for (const id of ["claude-ultra-and-fable-cap", "codex-cache-multiplier", "antigravity-dual-buckets"]) {
    assert.equal(await page.locator("#" + id).count(), 1, id);
    destinations.push(fieldReport + "#" + id);
  }
  for (const path of destinations) assert.ok(exported.includes("](" + origin + path + ")"), path);
  for (const feed of ["rss", "feed", "atom"]) {
    const xml = feed === "rss" ? rssText : await (await page.request.get(origin + "/blog/" + feed + ".xml")).text();
    for (const path of destinations) assert.ok(xml.includes('href="https://vapor.town' + path + '"'), feed + path);
    assert.doesNotMatch(xml, /href="[#/]/);
  }

  const llmsRes = await page.request.get(`${origin}/llms.txt`);
  assert.equal(llmsRes.status(), 200);
  const llmsText = await llmsRes.text();
  assert.match(llmsText, /^## Engineering blog$/im);
  assert.ok(llmsText.includes("measuring-ai-subscription-subsidies.md"));

  // Trace the demo from the article to its Markdown twin and product page.
  const drift = "/blog/documentation-drift";
  await openInteractivePage(page, origin + drift);
  await page.locator('.vb-prose p a[href="/cumulus"]').waitFor();
  const commands = await page.locator(".vb-prose pre").allTextContents();
  assert.ok(commands.some(text => text.trim() === guides.cumulus.command), "The article must show the Cumulus guide command.");
  await assertSyntaxHighlighting(page, "Cumulus demo");
  await assertNoOverflow(page, "Cumulus desktop");
  const markdown = await page.request.get(origin + drift + ".md");
  assert.equal(markdown.status(), 200);
  const driftMarkdown = await markdown.text();
  assert.ok(driftMarkdown.includes("<!-- claim[cli.platforms] -->"));
  assert.ok(driftMarkdown.includes(guides.cumulus.command), "The Markdown must show the same Cumulus guide command.");
  assert.ok(rssText.includes(drift));
  assert.ok(llmsText.includes(drift + ".md"));

  const essays = [
    ["above-the-harness", "/docs/in-place-rotation"],
    ["cross-platform-rust", "/download"],
    ["spec-driven-development-tools", "/blog/documentation-drift"],
    ["agent-tracing-tools", "/tools/agent-cost-calculator"],
    ["music-sequencer-in-a-url", "/blog/web-audio-sequencer"],
    ["web-audio-sequencer", "/blog/electronic-music-synthesis"],
  ];
  for (const [slug, link] of essays) {
    const path = `/blog/${slug}`;
    await openInteractivePage(page, origin + path);
    await page.locator(`.vb-prose a[href="${link}"]`).first().waitFor();
    const title = await page.getByRole("heading", { level: 1 }).innerText();
    const response = await page.request.get(origin + path + ".md");
    assert.equal(response.status(), 200);
    const text = await response.text();
    assert.ok(text.includes(`# ${title}`) && text.includes(`](${origin}${link})`), path);
    const next = page.getByRole("navigation", { name: "Continue reading" }).getByRole("link");
    assert.equal(await next.count(), 2);
    for (const card of await next.all()) {
      const href = await card.getAttribute("href");
      assert.ok(href && href !== path);
      assert.ok(text.includes(`](${origin}${href})`), href);
    }
    assert.ok(rssText.includes(path) && llmsText.includes(path + ".md"), path);
    await assertNoOverflow(page, path);
  }

  // A new title must never describe the previous recording or chart.
  const labPath = "/blog/electronic-music-synthesis";
  await openInteractivePage(page, origin + labPath);
  const lab = page.getByRole("region", { name: /score synthesizer/i });
  await lab.getByRole("button", { name: "Synthesize and play" }).click();
  const status = lab.getByRole("status");
  await status.getByText(/Rendered .* in this browser/).waitFor();
  assert.match(await status.evaluate(el => getComputedStyle(el).fontFamily), /IBM Plex Sans/);
  assert.match(await lab.locator('[data-type="code"]').evaluate(el => getComputedStyle(el).fontFamily), /OpenMono Nerd/);
  const hasPixels = () => lab.locator("canvas").evaluate((el) =>
    el.getContext("2d").getImageData(0, 0, el.width, el.height).data.some((v) => v !== 0));
  assert.ok(await hasPixels());
  const next = lab.getByRole("button", { name: "FM Keys & Harp" });
  await next.click();
  assert.equal(await next.getAttribute("aria-pressed"), "true");
  assert.match(await status.innerText(), /FM Keys & Harp/);
  assert.equal(await hasPixels(), false);
  for (const url of [labPath, labPath + ".md", "/blog/realtime-ocean-simulation.md"]) {
    const text = await (await page.request.get(origin + url)).text();
    assert.match(text, /with JavaScript enabled to use the interactive figures/);
  }

  // 7. The Worker serves the shared 404 page for unknown blog slugs.
  const missing = await openInteractivePage(page, `${origin}/blog/no-such-essay`);
  assert.equal(missing?.status(), 404);
  await page.locator(".not-found-heading").waitFor();
  await page.getByRole("link", { name: "Vapor home", exact: true }).click();
  await page.waitForURL(`${origin}/`);
  await page.locator('a[href="/blog"]:visible').first().click();
  await page.waitForURL(`${origin}/blog`);
  await page
    .getByRole("heading", { level: 1, name: "How Vapor works" })
    .waitFor();

  // 8. 320px narrow phone check across the index and selected posts (verifying stacked margin notes & zero overflow).
  await page.setViewportSize({ width: 320, height: 760 });
  await openInteractivePage(page, `${origin}/blog`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await assertNoOverflow(page, "/blog 320px phone");
  await inspectArchive(page);
  await inspectWeeklyMeter(page, "weekly-meter-phone.png");

  await openInteractivePage(page, origin + drift);
  await page.locator('.vb-prose p a[href="/cumulus"]').waitFor();
  await assertNoOverflow(page, "Cumulus 320px phone");

  for (const [slug, link] of essays) {
    await openInteractivePage(page, `${origin}/blog/${slug}`);
    await page.locator(`.vb-prose a[href="${link}"]`).first().waitFor();
    await assertNoOverflow(page, `${slug} 320px phone`);
    if (slug === "agent-tracing-tools") {
      await page.locator('.code-frame[data-highlight-state="ready"]').filter({ hasText: "vapor health --session ID" }).waitFor();
      await inspectApprovalCommands(page);
    }
  }
  for (const path of [
    "/blog/measuring-ai-subscription-subsidies",
    "/blog/multi-forge-pr-shepherd-and-btw-messaging",
    "/blog/formal-verification-and-testing",
    "/blog/rex-and-the-layer-above-the-harness",
    "/blog/agent-browsers-and-vapor-browser",
    "/blog/visual-linting-without-screenshots",
    "/blog/claude-code-worktree-rust-disk-space",
  ]) {
    await openInteractivePage(page, `${origin}${path}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await assertNoOverflow(page, `${path} 320px phone`);
    await assertMobileMarginNotes(page, `${path} 320px phone`);
  }
  await openInteractivePage(page, `${origin}/blog/measuring-ai-subscription-subsidies`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await checkpoint(page, "06-blog-phone.png", "06-blog-phone-end.png");

  // The reading page must fit its parent including every comparison column.
  const reader = await owned.browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 780 } });
  try {
    const article = await reader.newPage();
    await article.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await article.goto(origin + "/blog/formal-verification-and-testing");
    await inspectVerificationDiagrams(article);
    await assertNoOverflow(article, "Verification diagrams without JavaScript");
    await article.goto(origin + fieldReport);
    const report = await article.locator(".reading-page").innerText();
    assert.ok(report.includes("$514") && report.includes("23.81") && report.includes("$6,349"));
    await article.locator('.reading-page a[href="/examples/subscription-usage.json"]').waitFor();
    assert.equal(await article.locator("#weekly-meter").isVisible(), false);
    await assertNoOverflow(article, "weekly meter without JavaScript");
    await article.goto(origin + "/blog/agent-tracing-tools");
    await inspectApprovalCommands(article);
    await article.goto(origin + "/blog/above-the-harness");
    await article.getByRole("heading", { level: 1, name: "Above the harness" }).waitFor();
    await assertNoOverflow(article, "Above the harness without JavaScript");
    const box = await article.locator(".reading-page").boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 320, "The panel clips the article without JavaScript.");
    await article.locator('.reading-page a[href="/docs/in-place-rotation"]').first().click();
    await article.waitForURL("**/docs/in-place-rotation");
    await article.locator(".reading-page pre").first().waitFor({ state: "attached" });
  } finally {
    await reader.close();
  }

  assert.deepEqual(errors, [], "Uncaught page errors on /blog.");
  console.log(
    "Blog index, interactive examples, desktop and 320px layouts, Markdown, RSS, and unknown-slug recovery passed.",
  );
} finally {
  await owned.close();
}
