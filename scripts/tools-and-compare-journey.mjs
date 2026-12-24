// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { HOME } from "../apps/web/src/data/product.ts";
import { openBrowser } from "@vaportown/vlint";
import browserArchive from "../apps/web/src/data/browser-archive.json" with { type: "json" };
import { openInteractivePage, assertNoOverflow, assertReadableOverlay } from "./navigation-assertions.mjs";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to a fresh build served on a loopback origin.");
const origin = new URL(base).origin;
const output = process.env.VLINT_WALK_DIR;
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));

async function checkWorkstationPlatforms(page) {
  const linuxBtn = page.getByRole("button", { name: "Linux x86_64", exact: true });
  const bootstrap = page.locator('.vt-card[aria-live="polite"]');
  assert.match(await bootstrap.innerText(), /vapor-browser service install/);
  assert.match(await bootstrap.innerText(), /vapor trail --version/);
  const browserInstall = page.getByRole("checkbox", { name: /Install Vapor Browser and its service/ });
  assert.match(await bootstrap.innerText(), /# Fresh host: macos-arm64/);
  assert.match(await bootstrap.innerText(), /Start the user LaunchAgent/);
  assert.ok(await browserInstall.isChecked());
  await browserInstall.uncheck();
  assert.doesNotMatch(await bootstrap.innerText(), /vapor-browser/);
  await browserInstall.check();
  assert.match(await bootstrap.innerText(), /vapor-browser service install/);
  const arm = page.getByRole("button", { name: "Linux ARM64", exact: true });
  for (const [button, platform] of [[arm, "linux-arm64"], [linuxBtn, "linux-x64"]]) {
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    const script = await bootstrap.innerText();
    assert.ok(script.includes("# Fresh host: " + platform));
    assert.match(script, /Linux host with a systemd user session/);
    assert.doesNotMatch(script, /LaunchAgent|vapor-browser/);
    assert.ok(await browserInstall.isDisabled());
    assert.ok(!(await browserInstall.isChecked()));
  }
  return bootstrap;
}

async function chooseOption(page, id, option) {
  await page.locator(`button[data-select-for="${id}"]`).click();
  await page.getByRole("dialog").getByRole("option", { name: option }).click();
}

async function checkTokenPrices(page) {
  await chooseOption(page, "calc-model", "GPT-6.2 Sol");
  const exact = page.locator('#calc-ctx-exact');
  const inputRange = page.locator('#calc-ctx');
  assert.equal(await exact.count(), 1, 'allow one-token changes at the Sol price boundary');
  const perTurn = page.locator('#calc-turn-price');
  await page.locator('#calc-cache').fill("0");
  await page.locator('#calc-writes').fill("0");
  await page.locator('#calc-out-exact').fill("1000");
  assert.equal(await page.locator('#calc-out').inputValue(), '1000');
  await exact.fill("272000");
  assert.equal(await inputRange.inputValue(), "272000");
  assert.equal(await perTurn.innerText(), "$0.554");
  await exact.press('ArrowUp');
  assert.equal(await exact.inputValue(), "272001");
  assert.equal(await inputRange.inputValue(), "272001");
  assert.equal(await perTurn.innerText(), "$1.103004");
  assert.match(await page.locator("#calc-rates").innerText(), /\$4 fresh input \/ \$15 output/);
  const picker = page.locator('button[data-select-for="calc-model"]');
  await picker.click();
  const menu = page.getByRole("dialog");
  assert.match(await menu.getByRole("option", { selected: true }).innerText(), /\$4\/\$15/);
  await page.keyboard.press("Escape");
  await inputRange.press("ArrowLeft");
  assert.equal(await exact.inputValue(), "272000");
  assert.equal(await perTurn.innerText(), "$0.554");
  await inputRange.press("ArrowRight");
  for (const invalid of ["", "1.5", "1000001"]) {
    await exact.fill(invalid);
    assert.equal(await exact.getAttribute("aria-invalid"), "true");
    assert.equal(await perTurn.innerText(), "$1.103004");
    await exact.blur();
    assert.equal(await exact.inputValue(), "272001");
  }
  await chooseOption(page, "calc-model", "GPT-6.2 Astra");
  assert.equal(await perTurn.innerText(), "$4.412016");
  await chooseOption(page, "calc-model", "Claude Opus 5.5");
  assert.equal(await perTurn.innerText(), "$1.108004");
}

async function checkpoint(page, name) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: join(output, name), fullPage: true });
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
      if (url.pathname === "/api/trail/badge.svg" || url.pathname === "/api/agents-md/badge.svg") {
        return route.continue();
      }
      return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
    }
    return route.continue();
  });

  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));

  // The Worker answers a direct visit with the site 404. A stale link
  // followed inside the app takes the router's section-specific path.
  async function checkMissing(path) {
    const response = await page.goto(origin + path);
    assert.equal(response.status(), 404, path);
    await page.getByRole("heading", { level: 1, name: "404 Page not found", exact: true }).waitFor();
    await page.getByRole("link", { name: "Vapor home", exact: true }).click();
    await page.locator("main:not([data-prerendered-route])")
      .getByRole("heading", { level: 1, name: HOME.title }).waitFor();
    await page.evaluate((path) => {
      history.pushState({}, "", path);
      dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    }, path);
  }

  // 1. Open /tools index and launch the interactive agent cost calculator.
  await openInteractivePage(page, `${origin}/tools`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Tools for coding agents",
    })
    .waitFor();
  await assertNoOverflow(page, "/tools desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "01-tools-index.png");

  await page.getByRole("link", { name: "Agent cost & quota calculator", exact: true }).click();
  await page.waitForURL("**/tools/agent-cost-calculator");
  await page
    .getByRole("heading", {
      level: 1,
      name: "Coding agent pricing and subscription cost calculator",
    })
    .waitFor();

  const parallelBtn = page.getByRole("button", {
    name: /Parallel 4-pane worktrees/,
  });
  await parallelBtn.click();
  assert.equal(await parallelBtn.getAttribute("aria-pressed"), "true");
  await chooseOption(page, "calc-model", "GPT-6.2 Sol");
  assert.match(
    await page.locator('.vt-card[aria-live="polite"]').innerText(),
    /Trail fuel/,
  );
  await assertNoOverflow(page, "/tools/agent-cost-calculator desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "02-cost-calculator.png");

  // Reproduce the pricing article, including cache writes and the monthly fee.
  await chooseOption(page, "calc-model", "Claude Opus 5.5");
  for (const [field, value] of Object.entries({ ctx: 100000, out: 1000, cache: 90, writes: 5, fee: 100 })) {
    await page.locator("#calc-" + field).fill(String(value));
  }
  const example = await page.locator('.vt-card[aria-live="polite"]').innerText();
  assert.match(example, /\$0\.083/);
  assert.match(example, /\$0\.420 all fresh/);
  assert.match(example, /Compared with \$100\/month/i);

  await checkTokenPrices(page);

  // 2. Open MCP vs. CLI token estimator and toggle server checkboxes.
  await openInteractivePage(page, `${origin}/tools/mcp-vs-cli-token-estimator`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "MCP server vs. CLI skill token cost calculator",
    })
    .waitFor();
  const firstCheckbox = page.locator('.vt-check-row input[type="checkbox"]').first();
  const beforeChecked = await firstCheckbox.isChecked();
  await firstCheckbox.click();
  assert.equal(await firstCheckbox.isChecked(), !beforeChecked);
  const delta = page.locator("#mcp-difference");
  assert.match(await delta.innerText(), /CLI skill costs/);
  await page.locator("#mcp-schemas").press("Home");
  await page.locator("#mcp-ratio").press("Home");
  assert.match(await delta.innerText(), /MCP costs/);
  await assertNoOverflow(page, "/tools/mcp-vs-cli-token-estimator desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "03-mcp-estimator.png");

  // Changing application encoding affects the envelope, while the TLS key stays binary.
  await openInteractivePage(page, `${origin}/tools/post-quantum-readiness-calculator`);
  const sampleBoxes = page.locator(".vt-stat-box").filter({ hasText: "All sample boxes" }).locator(".vt-stat-num");
  const keyShare = page.locator(".vt-stat-box").filter({ hasText: "Client key share" }).locator(".vt-stat-num");
  await page.locator("#pqc-boxes").press("Home");
  assert.equal(await sampleBoxes.innerText(), "1,576 B");
  await chooseOption(page, "pqc-encoding", "Binary");
  assert.equal(await sampleBoxes.innerText(), "1,180 B");
  await chooseOption(page, "pqc-encoding", "Hexadecimal");
  await page.locator("#pqc-boxes").press("End");
  assert.equal(await sampleBoxes.innerText(), "155,760 B");
  assert.equal(await keyShare.innerText(), "1,216 B");
  await assertNoOverflow(page, "/tools/post-quantum-readiness-calculator desktop");

  // 2b. Open CLAUDE.md and AGENTS.md token auditor and switch sample presets.
  await openInteractivePage(page, `${origin}/tools/agents-md-token-auditor`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "CLAUDE.md and AGENTS.md token and portability auditor",
    })
    .waitFor();
  const bloatedBtn = page.getByRole("button", {
    name: /Long CLAUDE\.md with a local path/,
  });
  await bloatedBtn.click();
  assert.equal(await bloatedBtn.getAttribute("aria-pressed"), "true");
  assert.match(
    await page.locator('.vt-card[aria-live="polite"]').innerText(),
    /Machine-specific home directory path detected/,
  );
  await assertNoOverflow(page, "/tools/agents-md-token-auditor desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "03b-agents-md-auditor.png");

  // 2c. Exercise Wave 3 interactive tools (pool planner, sandbox builder, routing.toml simulator).
  await openInteractivePage(page, `${origin}/tools/subscription-pool-planner`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Claude Max, ChatGPT Pro, and AI Ultra subscription pool planner",
    })
    .waitFor();
  const coverage = page.locator("#pool-coverage");
  const monthly = page.locator("#pool-month");
  assert.match(await coverage.innerText(), /80%/);
  assert.match(await monthly.innerText(), /\$103\.49/);
  const triBtn = page.getByRole("button", {
    name: /Claude Ultra \+ ChatGPT Pro 200 \+ Google AI Ultra 20x/,
  });
  await triBtn.click();
  assert.equal(await triBtn.getAttribute("aria-pressed"), "true");
  assert.match(await coverage.innerText(), /100%/);
  await page.locator("#pool-account-2").fill("29");
  assert.match(await coverage.innerText(), /99%/);
  await page.locator("#pool-extra").fill("1");
  assert.match(await coverage.innerText(), /100%/);
  await page.locator("#pool-fee").fill("0");
  assert.match(await monthly.innerText(), /N\/A/);
  await page.locator("#pool-cost").fill("");
  assert.match(await monthly.innerText(), /Enter amounts/);
  await page.locator("#pool-cost").fill("10");
  assert.match(await monthly.innerText(), /\$528\.00/);
  await page.locator("#pool-fee").fill("600");
  await assertNoOverflow(page, "/tools/subscription-pool-planner desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "03c-pool-planner.png");

  await openInteractivePage(page, `${origin}/tools/agent-sandbox-policy-builder`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Claude Code and Codex sandbox and permission policy builder",
    })
    .waitFor();
  const rules = page.locator('.vt-card[aria-live="polite"]');
  const tests = page.getByRole("checkbox", { name: /Run project tests/ });
  const writes = page.getByRole("checkbox", { name: /Allow Codex to write in the workspace/ });
  assert.match(await rules.innerText(), /0 allow · 2 ask · 13 deny/);
  assert.match(await rules.innerText(), /--sandbox read-only --ask-for-approval on-request/);
  await tests.check();
  assert.match(await rules.innerText(), /0 allow · 5 ask · 13 deny/);
  assert.match(await rules.innerText(), /Bash\(npm test\)/);
  assert.match(await rules.innerText(), /--sandbox read-only/);
  await writes.check();
  assert.match(await rules.innerText(), /--sandbox workspace-write --ask-for-approval on-request/);
  await tests.uncheck();
  assert.doesNotMatch(await rules.innerText(), /Bash\(npm test\)/);
  assert.match(await rules.innerText(), /--sandbox workspace-write/);
  await writes.uncheck();
  assert.match(await rules.innerText(), /--sandbox read-only/);
  await assertNoOverflow(page, "/tools/agent-sandbox-policy-builder desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "03d-sandbox-builder.png");

  await openInteractivePage(page, `${origin}/tools/routing-toml-simulator`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Multi-agent task router and routing.toml generator",
    })
    .waitFor();
  await chooseOption(page, "route-planning-primary", "Google Antigravity");
  assert.match(
    await page.locator('.vt-card[aria-live="polite"]').innerText(),
    /set_provider = "antigravity"/,
  );
  const result = page.locator("#route-result");
  assert.match(await page.locator("#route-result + p").innerText(), /An explicit --provider wins over a rule or plugin\./);
  assert.match(await result.innerText(), /\[review\] selects the review window/);
  await page.locator("#route-prompt").fill("[review] Then [PLAN] a fix");
  assert.match(await result.innerText(), /\[plan\] selects the plan window.*Antigravity/);
  await page.locator("#route-prompt").fill("A plan without brackets");
  await chooseOption(page, "route-default", "OpenAI Codex CLI");
  assert.match(await result.innerText(), /No tag matched.*Codex/);
  await page.locator("#route-prompt").fill("[plan] Sort orders by time");
  await assertNoOverflow(page, "/tools/routing-toml-simulator desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "03e-routing-simulator.png");

  // 2d. Exercise Wave 4 interactive tools (workstation bootstrap, compaction simulator, JSONL scrubber).
  await openInteractivePage(page, `${origin}/tools/coding-agent-workstation-bootstrap`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Setup script for Claude Code, Codex CLI, and Antigravity",
    })
    .waitFor();
  const bootstrap = await checkWorkstationPlatforms(page);
  const indexUsage = page.getByRole("checkbox", { name: "Index local usage with Vapor Trail" });
  const signIns = bootstrap.locator(".vt-stat-box").filter({ hasText: "Planned sign-ins" }).locator(".vt-stat-num");
  assert.equal(await signIns.innerText(), "5");
  const claude = page.getByRole("checkbox", { name: "Claude Code (claude)" });
  const codex = page.getByRole("checkbox", { name: "OpenAI Codex CLI (codex)" });
  await claude.uncheck();
  assert.match(await bootstrap.innerText(), /Install npm before/);
  await codex.uncheck();
  assert.doesNotMatch(await bootstrap.innerText(), /Install npm before|unused folder/);
  assert.equal(await signIns.innerText(), "1");
  assert.equal(await page.locator("#boot-seats").count(), 0);
  assert.ok(await page.getByRole("checkbox", { name: "Google Antigravity (agy)" }).isDisabled());
  await claude.check();
  await codex.check();
  assert.equal(await signIns.innerText(), "5");
  await bootstrap.getByText(/Fresh host: linux-x64/).first().waitFor();
  assert.doesNotMatch(await bootstrap.innerText(), /vapor-browser/);
  const setup = bootstrap.locator("figure").filter({ hasText: "Workstation setup script" });
  const copyScript = setup.getByRole("button", { name: "Copy", exact: true });
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: (text) => new Promise(resolve => { window.setupCopy = { text, resolve }; }) },
    });
  });
  await indexUsage.uncheck();
  await bootstrap.getByText(/vapor trail sync/).first().waitFor({ state: "hidden" });
  assert.doesNotMatch(await bootstrap.innerText(), /vapor trail sync/);
  await copyScript.click();
  const copied = await page.evaluate(() => window.setupCopy.text);
  assert.doesNotMatch(copied, /vapor trail sync/);
  assert.match(copied, /vapor daemon install/);
  await indexUsage.check();
  await bootstrap.getByText(/vapor trail sync/).first().waitFor();
  assert.match(await bootstrap.innerText(), /vapor trail sync/);
  // A completion for the shorter script cannot mark the longer one copied.
  await page.evaluate(async () => {
    window.setupCopy.resolve();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    delete window.setupCopy;
    delete navigator.clipboard;
  });
  assert.equal(await setup.getByRole("button").innerText(), "Copy");
  await assertNoOverflow(page, "/tools/coding-agent-workstation-bootstrap desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "03f-workstation-bootstrap.png");

  await openInteractivePage(page, `${origin}/tools/context-window-and-compaction-simulator`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Context window cliff, extended thinking, and compaction simulator",
    })
    .waitFor();
  await assertNoOverflow(page, "/tools/context-window-and-compaction-simulator desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "03g-compaction-simulator.png");

  await openInteractivePage(page, `${origin}/tools/agent-transcript-markdown-scrubber`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Claude Code and Codex transcript scrubber",
    })
    .waitFor();
  assert.match(
    await page.locator('.vt-card[aria-live="polite"]').innerText(),
    /\[REDACTED_CREDENTIAL\]/,
  );
  await assertNoOverflow(page, "/tools/agent-transcript-markdown-scrubber desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "03h-transcript-scrubber.png");
  const transcript = page.locator("#jsonl-input");
  const counts = page.locator('.vt-card[aria-live="polite"]');
  const entry = (usage) => JSON.stringify({ role: "assistant", content: "Example", usage });
  await transcript.fill([
    entry({ input_tokens: 2400, input_tokens_details: { cached_tokens: 1600, cache_write_tokens: 400 }, output_tokens: 7 }),
    entry({ input_tokens: 14, cache_read_input_tokens: 2, cache_creation_input_tokens: 8 }),
    entry({ input_tokens: 2, cached_input_tokens: 3 }),
  ].join("\n"));
  const totals = await counts.innerText();
  assert.match(totals, /Fresh input · 414/);
  assert.match(totals, /Cache reads · 1,602/);
  assert.match(totals, /Cache writes · 408/);
  assert.match(totals, /Output · 7\b/);
  assert.match(totals, /Usage counts · 2 of 3 records · 1 partial · 1 skipped/);
  await transcript.fill(entry({ input_tokens: 0, output_tokens: 0 }));
  assert.match(await counts.innerText(), /Fresh input · 0/);
  assert.doesNotMatch(await counts.innerText(), /Cache reads ·|Cache writes ·/);
  await page.getByRole("button", { name: "Codex sample" }).click();
  assert.match(await counts.innerText(), /1 record has no supported message text/);
  assert.match(await counts.innerText(), /The second attempt passed/);
  assert.doesNotMatch(await counts.innerText(), /Private build log|\/home\/alex/);
  await transcript.fill([
    { role: "tool", content: "private-tool-result" },
    { type: "message", role: "developer", content: "private-setup" },
    { type: "user", isMeta: true, message: { content: "private-context" } },
    { role: "assistant", content: "An answer" },
  ].map(item => JSON.stringify(item)).join("\n"));
  assert.match(await counts.innerText(), /An answer/);
  assert.match(await counts.innerText(), /No excerpt for 3 records/);
  assert.doesNotMatch(await counts.innerText(), /private-tool-result|private-setup|private-context/);
  await page.getByRole("button", { name: "Plain text" }).click();
  await transcript.fill("An excerpt from /home/alex/work");
  assert.match(await counts.innerText(), /An excerpt from ~\/work/);
  await page.getByRole("button", { name: "JSONL" }).click();
  assert.doesNotMatch(await counts.innerText(), /An excerpt from/);
  await page.getByRole("button", { name: "Clear both inputs" }).click();
  assert.equal(await transcript.inputValue(), "");
  await page.getByRole("button", { name: "Plain text" }).click();
  assert.equal(await transcript.inputValue(), "");
  assert.doesNotMatch(await counts.innerText(), /An excerpt from/);

  await openInteractivePage(page, `${origin}/tools/llms-txt-and-ai-crawler-validator`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "llms.txt, ClaudeBot, and AI crawler robots.txt builder",
    })
    .waitFor();
  assert.match(
    await page.locator('.vt-card[aria-live="polite"]').innerText(),
    /Claude-SearchBot/,
  );
  const file = page.locator("#robots-audit-input");
  for (const group of ["User-agent: *\nDisallow: /*", "User-agent: OAI-SearchBot\nDisallow: /$"]) {
    await file.fill(group);
    await page.getByText("Pattern rules need review", { exact: true }).waitFor();
  }
  await file.fill("User-agent: *\nDisallow: /\nUser-agent: OAI-SearchBot\n");
  await page.getByText("Literal / exclusions · 2", { exact: true }).waitFor();
  await file.fill("User-agent: ChatGPT-User\nDisallow: /");
  await page.getByText("Literal / exclusions · 0", { exact: true }).waitFor();
  await file.fill("User-agent: OAI-SearchBot\nDisallow: /");
  await page.getByText("Literal / exclusions · 1", { exact: true }).waitFor();
  await page.getByRole("checkbox", { name: /Allow Google-Extended/ }).check();
  await page.getByRole("checkbox", { name: /Allow content as model input/ }).uncheck();
  const policy = await page.locator('.vt-card[aria-live="polite"]').innerText();
  assert.match(policy, /Google-Extended\s+Allow: \//);
  assert.match(policy, /GPTBot\s+Disallow: \//);
  assert.match(policy, /ai-input=no/);
  await assertNoOverflow(page, "/tools/llms-txt-and-ai-crawler-validator desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "03i-crawler-guidance.png");

  async function checkColorPair(size) {
    await openInteractivePage(page, origin + "/tools/theme-contrast-checker");
    const pair = page.getByRole("region", { name: "Check two colors" });
    const status = pair.getByRole("status");
    const ordinary = status.locator("dl div").filter({ hasText: /^AA normal text/ });
    const text = pair.getByLabel("Text", { exact: true });
    const bg = pair.getByLabel("Background", { exact: true });
    await pair.waitFor();
    assert.match(await status.innerText(), /4\.55:1/);
    assert.match(await ordinary.innerText(), /Pass/);
    await pair.getByRole("button", { name: "One step lighter" }).click();
    assert.match(await status.innerText(), /4\.499:1/);
    assert.match(await ordinary.innerText(), /Fail/);
    await assertNoOverflow(page, "Contrast checker " + size);
    if (output) {
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      const clip = await pair.boundingBox();
      assert.ok(clip);
      await page.screenshot({ path: join(output, "contrast-" + size + ".png"), fullPage: true, clip });
    }
    await text.fill(" #888 ");
    await bg.fill("000");
    assert.match(await status.innerText(), /5\.92:1[\s\S]*-38\.6 Lc/);
    await pair.getByRole("button", { name: "Swap colors" }).click();
    assert.match(await status.innerText(), /5\.92:1[\s\S]*\+41\.0 Lc/);
    await bg.fill("#dddddd88");
    assert.equal(await bg.getAttribute("aria-invalid"), "true");
    assert.match(await status.innerText(), /background color/);
    assert.doesNotMatch(await status.innerText(), /5\.92:1|Pass/);
    await assertNoOverflow(page, "Contrast checker recovery " + size);
    await pair.getByLabel("Pick a background color").fill("#ffffff");
    assert.equal(await bg.inputValue(), "#ffffff");
    assert.match(await status.innerText(), /21\.00:1/);
    assert.equal(await status.getByText("Pass", { exact: true }).count(), 4);
    await text.fill("fff");
    assert.match(await status.innerText(), /1\.00:1/);
    assert.equal(await status.getByText("Fail", { exact: true }).count(), 4);
    assert.equal(await page.locator("#tc-wcag-floor").inputValue(), "aa");
    const matrix = page.locator("#contrast-matrix tbody");
    assert.equal(await matrix.getByRole("row").count(), 1);
    assert.match(await matrix.innerText(), /Fail \(APCA\)/);
    await page.getByRole("button", { name: "All pairs (110)" }).click();
    assert.equal(await matrix.getByRole("row").count(), 110);
    await page.getByRole("button", { name: /Catppuccin 13%/ }).click();
    assert.match(await matrix.innerText(), /4\.44:1/);
    await page.locator(".vt-node-test summary").click();
    assert.match(await page.locator(".vt-node-test pre").innerText(), /--vb-teal-ink/);
    await page.locator("#tc-css-input").fill(":root { --ink: #000; --paper: #fff; }");
    await page.getByRole("button", { name: "Infer pairs from CSS" }).click();
    assert.equal(await matrix.getByRole("row").count(), 2);
    assert.match(await matrix.innerText(), /21\.00:1/);
    await page.locator("#tc-css-input").fill(":root { --ink: unknown; --paper: #fff; }");
    assert.match(await matrix.innerText(), /Unavailable/);
    assert.doesNotMatch(await matrix.innerText(), /1\.00:1/);
    await page.getByRole("button", { name: "Five Vapor palettes in two modes" }).click();
    await assertNoOverflow(page, "Theme checker " + size);
  }
  await checkColorPair("desktop");

  // 3. Unknown tool recovery path (/tools/no-such-tool -> Browse all tools -> /tools).
  await checkMissing("/tools/no-such-tool");
  await page.getByRole("heading", { level: 1, name: "Tool not found.", exact: true }).waitFor();
  await page.getByRole("link", { name: "Browse all tools", exact: true }).click();
  await page.waitForURL(`${origin}/tools`);

  // 4. Dedicated head-to-head comparison route & unknown comparison recovery.
  await openInteractivePage(page, `${origin}/compare`);
  await page
    .getByRole("link", { name: "Codex CLI vs. Claude Code", exact: true })
    .click();
  await page.waitForURL("**/compare/codex-vs-claude-code");
  await page
    .getByRole("heading", {
      level: 1,
      name: "Codex CLI vs. Claude Code on the same repository",
    })
    .waitFor();
  await assertNoOverflow(page, "/compare/codex-vs-claude-code desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "04-compare-codex-claude.png");

  await checkMissing("/compare/no-such-comparison");
  await page
    .getByRole("heading", { level: 1, name: "Comparison not found.", exact: true })
    .waitFor();
  await page.getByRole("link", { name: "Browse all comparisons", exact: true }).click();
  await page.waitForURL(`${origin}/compare`);

  // 5. Verify raw Markdown mirrors for tools, comparisons, and new workflow guides.
  for (const [mdPath, ...markers] of [
    ["/tools/theme-contrast-checker.md", "# Color contrast checker for WCAG 2.2 and APCA", "4.499:1 | Fail", "node --test theme-contrast.test.mjs"],
    ["/tools.md", "# Tools for coding agents", "Estimate token costs and quota use."],
    ["/tools/agent-cost-calculator.md", "# Coding agent pricing and subscription cost calculator"],
    ["/tools/agents-md-token-auditor.md", "# CLAUDE.md and AGENTS.md token and portability auditor"],
    ["/tools/subscription-pool-planner.md", "# Claude Max, ChatGPT Pro, and AI Ultra subscription pool planner"],
    ["/tools/agent-sandbox-policy-builder.md", "# Claude Code and Codex sandbox and permission policy builder"],
    ["/tools/routing-toml-simulator.md", "# Multi-agent task router and routing.toml generator"],
    ["/tools/coding-agent-workstation-bootstrap.md", "# Setup script for Claude Code, Codex CLI, and Antigravity"],
    ["/tools/context-window-and-compaction-simulator.md", "# Context window cliff, extended thinking, and compaction simulator"],
    ["/tools/agent-transcript-markdown-scrubber.md", "# Claude Code and Codex transcript scrubber"],
    ["/compare/claude-agent-teams-and-cowork-vs-vapor.md", "# Claude Code agent teams vs. Cowork and Vapor Missions"],
    ["/compare/agentic-coding-vs-vibe-coding-platforms.md", "# Agentic coding vs. vibe coding in an app builder"],
    ["/docs/install-and-update-claude-code-codex-and-antigravity.md", "# Installing and updating Claude Code, Codex CLI, and Antigravity"],
    ["/docs/mac-mini-always-on-coding-agent-host.md", "# Running an always-on Mac mini coding agent host with Vapor",
      "vapor trail --version\nvapor trail sync\nvapor trail status"],
    ["/docs/coding-agent-outage-and-cross-vendor-failover.md", "# Recover work when a coding agent stops responding"],
    ["/compare/codex-vs-claude-code.md", "# Codex CLI vs. Claude Code on the same repository"],
    ["/compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra.md", "# Claude Max vs. ChatGPT Pro vs. Google AI Ultra for coding"],
    ["/compare/vapor-browser-vs-agent-browser-and-browser-use.md", "# Vapor Browser vs. Vercel agent-browser, Browser Use, and Stagehand"],
    ["/docs/coding-agent-sandboxing-and-permissions.md", "# Permissions and sandboxes for Claude Code, Codex, and Antigravity"],
    ["/docs/authenticated-browser-workflows-and-human-handoff.md", "# Hand a signed-in browser tab to a person and get it back"],
    ["/compare/vapor-music-vs-strudel-and-sonic-pi.md", "# Vapor Music vs. Strudel, Sonic Pi, and browser synths"],
    ["/compare/user-journey-verification-vs-visual-regression.md", "# User journey testing vs. visual regression testing"],
    ["/docs/git-worktrees-for-coding-agents.md", "# Run two coding agents in separate Git worktrees"],
    ["/docs/portable-agents-md-and-claude-md.md", "# Sharing AGENTS.md across Claude Code, Codex, and Antigravity"],
    ["/docs/quota-errors-and-limit-troubleshooting.md", "# Troubleshoot a Claude Code, Codex, or Antigravity limit"],
    ["/docs/remote-and-mobile-coding-agents.md", "# How to return to a coding agent from another device"],
    ["/compare/openclaw-vs-hermes-agent-vs-vapor.md", "# OpenClaw vs. Nous Hermes Agent vs. Vapor Missions"],
    ["/compare/codex-vs-cursor.md", "# Codex CLI vs. Cursor for delegating a repository change"],
    ["/docs/mac-mini-always-on-coding-agent-host.md", "# Running an always-on Mac mini coding agent host with Vapor"],
    ["/forum/claude-code-429-rate-limit-and-5-hour-window-recovery.md", "# If Claude Code stops with a 429, what happens to my edits?"],
    ["/music/midi-editor.md", "# Edit a score and export a MIDI file"],
    ["/music/circle-of-fifths.md", "# Hear neighboring keys on the circle of fifths"],
    ["/tools/llms-txt-and-ai-crawler-validator.md", "# llms.txt, ClaudeBot, and AI crawler robots.txt builder"],
    ["/models.md", "# Coding models for Claude Code, Codex, and Antigravity"],
    ["/models/claude-code-pricing-and-token-rates.md", "# Claude Code pricing, subscription tiers, and API token rates"],
    ["/templates.md", "# AGENTS.md, CLAUDE.md, and SKILL.md templates"],
    ["/templates/typescript-nextjs-and-react.md", "# TypeScript, React, and Next.js AGENTS.md and SKILL.md template"],
    ["/directory.md", "# Vapor site directory"],
  ]) {
    const res = await page.request.get(`${origin}${mdPath}`);
    assert.equal(res.status(), 200, `Expected 200 on ${mdPath}`);
    const body = await res.text();
    for (const marker of markers) assert.ok(body.includes(marker), `Missing ${marker} in ${mdPath}`);
  }

  // 5b. Open /forum troubleshooting thread and recover from unknown thread slug.
  await openInteractivePage(page, `${origin}/forum`);
  await page
    .getByRole("link", {
      name: "If Claude Code stops with a 429, what happens to my edits?",
    })
    .click();
  await page.waitForURL(
    "**/forum/claude-code-429-rate-limit-and-5-hour-window-recovery",
  );
  await page
    .getByRole("heading", {
      level: 1,
      name: "If Claude Code stops with a 429, what happens to my edits?",
    })
    .waitFor();
  await assertNoOverflow(page, "/forum/:slug desktop");
  await assertReadableOverlay(page.locator("main"));
  await checkpoint(page, "04b-forum-thread.png");

  await checkMissing("/forum/no-such-thread");
  await page
    .getByRole("heading", { level: 1, name: "Forum thread not found." })
    .waitFor();
  await page.getByRole("link", { name: "Back to Vapor Forum" }).click();
  await page.waitForURL("**/forum");

  // 5c. Open /models, /templates, and /directory plus unknown-slug recovery paths.
  await openInteractivePage(page, `${origin}/models`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Coding models for Claude Code, Codex, and Antigravity",
    })
    .waitFor();
  const agents = page.getByRole("group", { name: "Filter by coding agent" });
  await agents.getByRole("button", { name: /^Codex/ }).click();
  await page.getByRole("radio", { name: "Warm turn" }).click();
  assert.equal(await page.locator("#rankings tbody tr").count(), 4);
  assert.match(await page.locator(".vt-x-axis").innerText(), /warm turn/);
  await agents.getByRole("button", { name: /^All/ }).click();
  await page.getByRole("radio", { name: "Per attempt" }).click();
  assert.equal(await page.locator("#rankings tbody tr").count(), 12);
  assert.match(await page.locator(".vt-x-axis").innerText(), /per attempt/);
  await assertNoOverflow(page, "/models desktop");
  await openInteractivePage(page, `${origin}/models/claude-code-pricing-and-token-rates`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Claude Code pricing, subscription tiers, and API token rates",
    })
    .waitFor();
  await page.locator('a[href="https://claude.com/pricing"]').first().waitFor();
  const pricingExample = await page.locator("main").innerText();
  assert.ok(pricingExample.includes(
    "The bundled Vapor Trail companion prices supported Claude Code, Codex, and Antigravity records for the current UTC month.",
  ), "Keep word boundaries around the inline client names.");
  assert.ok(pricingExample.includes("$0.078 follow-up") && pricingExample.includes("$0.520 first"));
  await assertNoOverflow(page, "/models/:slug desktop");
  await checkpoint(page, "04c-model-rates.png");
  const cacheRate = page.getByRole("slider", { name: /Prompt-cache hit rate/ });
  assert.equal(await cacheRate.inputValue(), "90");
  await cacheRate.press("Home");
  assert.equal(await cacheRate.inputValue(), "0");
  assert.ok((await page.locator("main").innerText()).includes("$0.420 follow-up · $0.520 first"));
  await checkMissing("/models/no-such-model");
  await page
    .getByRole("heading", { level: 1, name: "Model pricing guide not found." })
    .waitFor();
  await page.getByRole("link", { name: "All model pricing guides" }).click();
  await page.waitForURL("**/models");

  await openInteractivePage(page, `${origin}/templates`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "AGENTS.md, CLAUDE.md, and SKILL.md templates",
    })
    .waitFor();
  await assertNoOverflow(page, "/templates desktop");
  await openInteractivePage(page, `${origin}/templates/typescript-nextjs-and-react`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "TypeScript, React, and Next.js AGENTS.md and SKILL.md template",
    })
    .waitFor();
  await assertNoOverflow(page, "/templates/:slug desktop");
  await checkpoint(page, "04d-template.png");
  await checkMissing("/templates/no-such-template");
  await page
    .getByRole("heading", { level: 1, name: "Template not found." })
    .waitFor();
  await page.getByRole("link", { name: "All templates" }).click();
  await page.waitForURL("**/templates");

  await openInteractivePage(page, `${origin}/directory`);
  await page
    .getByRole("heading", {
      level: 1,
      name: "Vapor site directory",
    })
    .waitFor();
  await assertNoOverflow(page, "/directory desktop");
  await checkpoint(page, "04e-directory.png");

  await openInteractivePage(page, origin + "/privacy#local-history");
  const disclosure = page.locator("section#local-history");
  await disclosure.locator('a[href="/docs/coding-agent-pricing-and-quotas#trail-privacy"]').waitFor();
  assert.doesNotMatch(await disclosure.innerText(), /\]\(\/docs\//);

  // 6. 320px narrow phone check across tools, comparisons, and new guides.
  await page.setViewportSize({ width: 320, height: 760 });
  await checkColorPair("phone");
  const payerGuides = new Set([
    "/compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra",
    "/docs/coding-agent-pricing-and-quotas",
    "/docs/quota-errors-and-limit-troubleshooting",
    "/tools/agent-cost-calculator",
    "/blog/measuring-ai-subscription-subsidies",
    "/blog/claude-code-pricing-and-real-session-costs",
  ]);
  for (const route of [
    "/tools",
    ...payerGuides,
    "/tools/mcp-vs-cli-token-estimator",
    "/tools/post-quantum-readiness-calculator",
    "/tools/agents-md-token-auditor",
    "/tools/subscription-pool-planner",
    "/tools/agent-sandbox-policy-builder",
    "/tools/coding-agent-workstation-bootstrap",
    "/tools/context-window-and-compaction-simulator",
    "/tools/agent-transcript-markdown-scrubber",
    "/compare/claude-agent-teams-and-cowork-vs-vapor",
    "/docs/install-and-update-claude-code-codex-and-antigravity",
    "/docs/coding-agent-outage-and-cross-vendor-failover",
    "/tools/routing-toml-simulator",
    "/compare/codex-vs-claude-code",
    "/compare/antigravity-vs-claude-code",
    "/compare/local-subscription-routing-vs-api-gateways",
    "/docs/coding-agent-sandboxing-and-permissions",
    "/docs/authenticated-browser-workflows-and-human-handoff",
    "/docs/vapor-browser",
    "/docs/mac-mini-always-on-coding-agent-host",
    "/compare/vapor-browser-vs-playwright-mcp",
    "/compare/vapor-browser-vs-agent-browser-and-browser-use",
    "/compare/vapor-music-vs-strudel-and-sonic-pi",
    "/compare/user-journey-verification-vs-visual-regression",
    "/docs/git-worktrees-for-coding-agents",
    "/docs/portable-agents-md-and-claude-md",
    "/compare/openclaw-vs-hermes-agent-vs-vapor",
    "/forum/claude-code-429-rate-limit-and-5-hour-window-recovery",
    "/tools/llms-txt-and-ai-crawler-validator",
    "/models",
    "/models/claude-code-pricing-and-token-rates",
    "/templates",
    "/templates/typescript-nextjs-and-react",
    "/directory",
  ]) {
    await openInteractivePage(page, `${origin}${route}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    const overflow = await page.locator("main .code-frame pre.shiki").evaluateAll(blocks =>
      blocks.filter(block => block.scrollWidth > block.clientWidth + 1).map(block => block.textContent.slice(0, 60)));
    assert.deepEqual(overflow, [], `${route} examples should fit on a phone`);
    if (payerGuides.has(route)) {
      const step = page.locator("main p").filter({ hasText: "Find your subscription in" });
      assert.doesNotMatch(await step.innerText(), /`/, route);
      const fields = await step.locator("code").allTextContents();
      assert.deepEqual(fields.slice(0, 2), ["meters", "work-claude"], route);
      assert.equal(fields.length, 3, route);
    }
    // spec[impl ui.journey.evidence]
    if (route === "/docs/quota-errors-and-limit-troubleshooting") {
      for (const command of ["agy usage", "vapor daemon status"]) {
        const link = page.locator("main a").filter({ hasText: command });
        assert.doesNotMatch(await link.innerText(), /`/, command);
        assert.deepEqual(await link.locator("code").allTextContents(), [command]);
      }
    }
    if (route === "/tools/coding-agent-workstation-bootstrap") {
      await checkWorkstationPlatforms(page);
      const setup = page.locator("figure").filter({ hasText: "Workstation setup script" });
      for (const flag of ["-fsSL", "-g"]) {
        assert.ok(await setup.locator(".shell-option").evaluateAll((nodes, flag) => {
          const matches = nodes.filter(el => el.textContent === flag);
          return matches.length > 0 && matches.every(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getClientRects().length === 1 && range.getBoundingClientRect().width > 0;
          });
        }, flag), flag);
      }
      const faq = page.locator("#faq");
      for (const question of await faq.locator("summary").all()) await question.click();
      assert.doesNotMatch(await faq.innerText(), /`/);
      assert.ok((await faq.locator("code").allTextContents()).includes("npm install --prefix ~/.local -g @openai/codex"));
      await checkpoint(page, "04f-workstation-phone.png");
    }
    if (route === "/tools/agent-transcript-markdown-scrubber") {
      const preview = page.locator(".vt-transcript-preview pre");
      await preview.waitFor();
      assert.ok(await preview.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await page.getByRole("button", { name: "Plain text" }).click();
      const longPath = "folder/" + "a".repeat(120) + "/test.ts";
      await page.locator("#jsonl-input").fill(longPath);
      assert.ok((await preview.textContent()).includes(longPath));
      assert.ok(await preview.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    }
    if (route.startsWith("/compare/vapor-browser-")) {
      const mb = (browserArchive.unpackedBytes / 1_000_000).toFixed(1);
      await page.getByText(`Vapor Browser ${browserArchive.version}, ${mb} MB unpacked`, { exact: false }).first().waitFor();
    }
    if (route === "/docs/vapor-browser") {
      await page.getByText("handoff request, handoff status", { exact: false }).first().waitFor();
    }
    if (route === "/docs/mac-mini-always-on-coding-agent-host") {
      const host = await page.locator("main").innerText();
      assert.match(host, /--with-vapor --start-new-host/);
      assert.match(host, /vapor trail status/);
      assert.doesNotMatch(host, /vapor-trail|Trail v?\d+\.\d+/);
    }
    await assertNoOverflow(page, `${route} 320px phone`);
  }
  await openInteractivePage(page, `${origin}/tools/agent-cost-calculator`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await checkTokenPrices(page);
  await assertNoOverflow(page, "Exact token controls at 320px");
  await checkpoint(page, "05-calculator-phone.png");

  assert.deepEqual(errors, [], "Uncaught page errors on /tools or /compare/:slug.");
  console.log(
    "Interactive tools, dedicated comparisons, Markdown twins, unknown-slug recovery, and 320px phone layouts passed.",
  );
} finally {
  await owned.close();
}
