// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { CLI_HOST_SETUP, CLI_QUICK_SETUP, CLI_VERSION, INSTALL, LOCAL_BIN_PATH, MAC_DMG_URL, MAC_HOST_SETUP, MAC_VERSION } from "../apps/web/src/data/product.ts";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { assertNoOverflow, openInteractivePage } from "./navigation-assertions.mjs";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to the running site’s origin.");
const origin = new URL(base).origin;
const output = process.env.VLINT_WALK_DIR;
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));

async function checkpoint(page, name) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  // A full-page screenshot does not scroll past lazy product shots.
  await page.locator('img[loading="lazy"][src^="/product/"]').evaluateAll(images => Promise.all(images.map(image => {
    image.loading = "eager";
    return image.decode();
  })));
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: join(output, name), fullPage: true });
}

async function roundedMenuBars(page) {
  await page.locator(".sl-desktop > .sl-menubar").first().waitFor({ state: "attached" });
  const bars = await page.locator(".sl-desktop > .sl-menubar").evaluateAll(elements =>
    elements.map(bar => {
      const chrome = getComputedStyle(bar);
      return chrome.borderTopLeftRadius === getComputedStyle(bar.parentElement).borderTopLeftRadius
        && chrome.borderTopRightRadius === chrome.borderTopLeftRadius
        && chrome.clipPath.startsWith("inset(");
    }));
  assert.ok(bars.length && bars.every(Boolean), "Every menu bar must clip its own glass to the desktop radius.");
}

async function macSessionControls(page, section) {
  const tour = page.locator(section);
  await tour.waitFor();
  assert.match(await tour.locator('img[src$="app-tasks.webp"]').getAttribute("alt"), /Codex permission request.+Use terminal/);
  const keys = await tour.locator(".ui-kbd-group:visible").allTextContents();
  const expected = ["⌘O", "⌘K", "⌘N", "⌘↩"];
  if (section === "#tour") expected.push("⌘⇧R");
  for (const shortcut of expected) assert.ok(keys.includes(shortcut), `Missing ${shortcut} on ${section}`);
  assert.ok(!keys.includes("⌘R"), `Retired shortcut on ${section}`);
  const text = (await tour.innerText()).replace(/\s+/g, " ");
  assert.match(text, section === "#tour" ? /⌘\s*N to focus the draft/ : /⌘\s*N to focus the prompt/);
  assert.match(text, /\bAuto\b[^.]*\bUltra off\b/);
  assert.match(text, /several Macs[^.]*choose one[^.]*model or Ultra/);
  if (section === "#tour") {
    const attachment = tour.locator("li").filter({ has: page.getByText("+", { exact: true }) });
    assert.match(await attachment.innerText(), /this Mac.+local paths/s);
    const recovery = tour.locator("li").filter({ hasText: "Check launch" });
    assert.equal(await recovery.getByRole("link").getAttribute("href"), "/docs/mac-app#check-launch");
    const plan = tour.locator("p").filter({ hasText: "Manage plan" });
    assert.equal(await plan.getByRole("link", { name: /Compare plans/ }).getAttribute("href"), "/pricing");
  }
}

async function copyTerminal(page, frame, button = "Copy") {
  const shown = await frame.locator(".term-line code").allTextContents();
  await frame.getByRole("button", { name: button, exact: true }).click();
  const receipt = frame.getByRole("button", { name: "Copied", exact: true });
  await receipt.waitFor();
  assert.equal(await receipt.getAttribute("aria-live"), "polite");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(copied, shown.join("\n"), "Copy only the commands shown in this terminal.");
  return copied;
}

async function checkGuideCopy(page, markdown) {
  const article = page.locator(".docs-article");
  await article.getByRole("button", { name: "Markdown", exact: true }).click();
  const copy = article.getByRole("button", { name: "Copy", exact: true });
  await copy.click();
  await article.getByRole("button", { name: "Copied", exact: true }).waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const published = new URL(markdown.match(/^- Canonical(?: URL)?: (\S+)$/m)[1]).origin;
  assert.equal(copied, markdown.replaceAll(published, "https://vapor.town").trimEnd());
}

async function fits(page) {
  await assertNoOverflow(page, new URL(page.url()).pathname);
  if (page.viewportSize().width === 320) {
    const examples = page.locator(".term-body, .code-frame[data-code-resolved-lang='bash'] pre.shiki, #forges .doc-table-wrap, #commands .doc-table-wrap");
    const clipped = await examples.evaluateAll(nodes => nodes.filter(el =>
      el.scrollWidth > el.clientWidth + 1).map(el => el.closest("section")?.id || el.className));
    assert.deepEqual(clipped, [], "Shell examples and command tables must be readable without panning.");
  }
  const clipped = await page.locator(".sl-cli-caption").evaluateAll(elements =>
    elements.filter(element => {
      const bounds = element.getBoundingClientRect();
      const panel = element.closest("section").getBoundingClientRect();
      return bounds.right > panel.right + 1;
    }).length);
  assert.equal(clipped, 0, "Section captions are clipped by their panel.");
}

try {
  const context = await owned.browser.newContext({
    viewport: { width: 1440, height: 1000 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  await context.route("**/*", route => {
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
  page.on("pageerror", error => errors.push(error.message));
  await openInteractivePage(page, origin);
  await page.getByRole("heading", { level: 1, name: "Run your swarm." }).waitFor();
  await page.locator("#limits").getByText(/up to 20 recent messages/).waitFor();
  await page.locator("#limits").getByText(/replacement is ready before stopping/).waitFor();
  const demo = page.locator(".ps-coastal-demo");
  await demo.getByRole("button", { name: "Sign in", exact: true }).click();
  await demo.getByRole("img", { name: /iPhone notification asking you to sign in/ }).waitFor();
  await fits(page);
  await checkpoint(page, "00-home.png");
  const onePrompt = "A Mission is a unit of work with one or more sessions.";
  const forum = "Forum is the discussion view in your Field.";
  for (const [section, copy] of [["#mission-introduction", onePrompt], ["#field", forum]]) {
    assert.ok((await page.locator(section).innerText()).includes(copy));
  }
  await macSessionControls(page, "#menu");
  const installer = page.getByRole("tabpanel", { name: "Mac app + CLI" });
  assert.match(await installer.innerText(), /Download Vapor for Mac/i);
  assert.match(await installer.innerText(), /Install in Terminal/);
  assert.match(await installer.innerText(), /In the welcome window, choose Find on this Mac if you have no logins yet/);
  assert.doesNotMatch(await installer.innerText(), /vapor daemon install/);
  await page.getByRole("tab", { name: "CLI only", exact: true }).click();
  const cliPanel = page.getByRole("tabpanel", { name: "CLI only" });
  const cliSetup = await cliPanel.innerText();
  const quickCopy = await copyTerminal(page, cliPanel.locator("figure"));
  assert.doesNotMatch(quickCopy, /^\s*#/m);
  assert.equal(quickCopy, CLI_QUICK_SETUP);
  assert.match(quickCopy, /vapor daemon install &&\nvapor daemon status &&\n  vapor harness import &&\n  vapor harness status$/);
  await cliPanel.locator('a[href="/docs/getting-started#start-service"]').waitFor();
  assert.equal(await cliPanel.locator(".term-prompt").count(), 1);
  assert.match(cliSetup, /https:\/\/vapor\.town\/install\.sh/);
  assert.match(cliSetup, /macOS or Linux with a systemd user session/);
  assert.ok(cliSetup.includes('export PATH="$HOME/.local/bin:$PATH"'));
  assert.ok(cliSetup.indexOf("export PATH") < cliSetup.indexOf("vapor daemon install"));
  assert.match(cliSetup, /vapor daemon install/);
  assert.match(cliSetup, /vapor harness import/);
  assert.doesNotMatch(cliSetup, /nohup|--with-vapor/);
  await page.getByRole("tab", { name: "Cargo", exact: true }).click();
  const cargo = page.getByRole("tabpanel", { name: "Cargo" });
  assert.match(await cargo.locator("figcaption").innerText(), /CLI without Trail/i);
  assert.equal(await copyTerminal(page, cargo.locator("figure")), INSTALL.cargo);
  // Search offers installation only. Leave service startup and import to
  // the separate new-host action, even after the visitor tried its tab.
  await page.getByRole("button", { name: "Open command palette", exact: true }).click();
  await page.getByRole("combobox", { name: "Search commands" }).fill("Copy Vapor install command");
  await page.getByRole("option", { name: /Copy Vapor install command/ }).click();
  await page.getByRole("dialog", { name: "Command Palette" }).waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()),
    `${INSTALL.cliShort} &&\n${LOCAL_BIN_PATH} &&\nvapor --version`);

  await cargo.locator('a[href="/docs/getting-started#start-service"]').waitFor();
  assert.equal(await page.locator("#field code").innerText(), "vapor search Lantern");
  const staticHome = await (await context.request.get(origin)).text();
  const markdownHome = await (await context.request.get(new URL("/index.md", origin).href)).text();
  for (const copy of [onePrompt, forum, "vapor search Lantern", "Start the service and import your sign-ins"]) {
    assert.ok(staticHome.includes(copy));
    assert.ok(markdownHome.includes(copy));
  }
  const markdownForum = await (await context.request.get(new URL("/forum.md", origin).href)).text();
  assert.ok(markdownForum.includes(forum));
  assert.match(markdownForum, /published examples/);
  assert.match(markdownForum, /`vapor search Lantern`/);
  const discussion = page.locator("#field").getByRole("link", { name: "See a project discussion" });
  assert.equal(await discussion.getAttribute("href"), "/forum");
  await discussion.press("Enter");
  await page.waitForURL("**/forum");
  // Client-side navigation can update the URL before swapping the page.
  const forumHeading = page.getByRole("heading", { level: 1, name: "Keep project decisions where agents can find them" });
  await forumHeading.waitFor();
  const forumIntro = page.locator("section", { has: forumHeading }).locator(".hero-sub");
  assert.ok((await forumIntro.innerText()).replace(/\s+/g, " ").includes(forum));
  await page.getByRole("link", { name: "Troubleshooting examples" }).press("Enter");
  assert.match(await page.locator("#published-threads").innerText(), /published examples.*on your host/s);
  await openInteractivePage(page, origin);
  await page.locator("#mission-introduction").waitFor();

  // Follow the owner’s reason to return, then wait for the allowance.
  await page.getByRole("link", { name: "Walk through a Mission" }).press("Enter");
  await page.waitForURL("**/app#missions");
  const mission = page.getByRole("region", { name: "Mission example" });
  const missionHeading = name => mission.getByRole("heading", { name, exact: true });
  const missionAction = name => mission.getByRole("button", { name });
  const missionCheckpoint = async (file) => {
    if (output) await mission.screenshot({ path: join(output, file), animations: "disabled" });
  };
  await missionHeading("Waiting for the musician").waitFor();
  assert.equal(await page.locator("#missions").count(), 1);
  const enteredMission = p => p.waitForFunction(() => {
    const heading = document.getElementById("mission-intro")?.getBoundingClientRect();
    return document.activeElement?.id === "missions" && heading && heading.top >= 0 && heading.top < innerHeight;
  });
  await enteredMission(page);
  await page.keyboard.press("Tab");
  assert.equal(await missionAction("Answer with Lantern").evaluate(button => document.activeElement === button), true);
  await missionCheckpoint("00-mission-question.png");
  await page.keyboard.press("Enter");
  await missionHeading("Answer received. Waiting for fuel.").waitFor();
  assert.match(await mission.innerText(), /300 fuel short/);
  assert.equal(await missionAction("Advance 36 hours").evaluate(button => document.activeElement === button), true);
  await missionCheckpoint("00-mission-fuel.png");
  await page.keyboard.press("Space");
  await missionHeading("Back at work on the guide").waitFor();
  assert.match(await mission.innerText(), /200 available, then 200 reserved/);
  await missionCheckpoint("00-mission-resume.png");
  await page.keyboard.press("Enter");
  await missionHeading("Waiting for the musician").waitFor();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert.equal(await missionAction("Grant 300 fuel").evaluate(button => document.activeElement === button), true);
  await page.keyboard.press("Space");
  await missionHeading("Back at work with a fuel grant").waitFor();
  assert.match(await mission.innerText(), /Monday · 09:00/);
  assert.match(await mission.innerText(), /musician’s choice of Lantern/);
  assert.match(await mission.innerText(), /−100 \+ 300 granted − 200 reserved/);
  assert.equal(await missionAction("Replay the example").evaluate(button => document.activeElement === button), true);
  await missionCheckpoint("00-mission-grant.png");
  await page.keyboard.press("Tab");
  assert.equal(await page.getByRole("link", { name: "Read the Missions guide" }).evaluate(link => document.activeElement === link), true);
  await page.keyboard.press("Enter");
  await page.waitForURL("**/docs/missions");
  await page.getByRole("heading", { name: "Running a Mission", exact: true }).waitFor();
  await page.getByRole("heading", { name: /^Set the pace with fuel/ }).waitFor();
  const hostDownload = page.getByRole("link", { name: `Download Vapor ${CLI_VERSION} for Apple silicon or Linux` });
  await hostDownload.waitFor();
  assert.equal(await hostDownload.getAttribute("href"), `https://github.com/vaportown/vapor/releases/tag/v${CLI_VERSION}`);
  const guide = await context.request.get(origin + "/docs/missions.md");
  assert.equal(guide.status(), 200);
  assert.match(guide.headers()["content-type"], /^text\/markdown; charset=utf-8/i);
  const markdown = await guide.text();
  const visible = (await page.locator("main").innerText()).replace(/\s+/g, " ");
  for (const text of [markdown, visible]) {
    assert.ok(text.includes(onePrompt));
    assert.ok(text.includes(forum));
    assert.ok(text.includes("A Workflow is a reusable procedure a Mission can follow."));
    assert.ok(text.includes("A session is one conversation with a harness."));
    assert.ok(text.includes("portable record of that conversation"));
    assert.match(text, /vapor mission setup/);
    assert.ok(text.includes(`/v${CLI_VERSION}/scripts/install.sh) &&`));
    assert.ok(text.includes(`| VAPOR_VERSION=v${CLI_VERSION} sh`));
    assert.ok(text.includes("Keep as project decision"));
  }
  await checkGuideCopy(page, markdown);
  await page.goBack();
  await page.waitForURL("**/app#missions");
  await enteredMission(page);
  const direct = await context.newPage();
  try {
    await direct.goto(origin + "/app#missions");
    await enteredMission(direct);
  } finally {
    await direct.close();
  }
  await openInteractivePage(page, origin);

  // The CLI page: any terminal, accounts, two machines.
  await page.getByRole("link", { name: "Explore the CLI", exact: true }).first().click();
  await page.waitForURL("**/harness");
  await page.getByRole("heading", { level: 1, name: "Keep working in the same terminal pane" }).waitFor();
  await page.locator("#limits").getByText(/up to 20 recent messages/).waitFor();
  await page.locator("#limits").getByText(/replacement is ready before stopping/).waitFor();
  const reference = page.locator("#commands");
  for (const region of ["table", ".diagram-stage svg"]) {
    assert.equal(await reference.locator(region).getByText("vapor sessions", { exact: true }).count(), 1, region);
  }
  assert.doesNotMatch(await page.locator("#commands").innerText(), /vapor tasks|vapor sessions rename/);
  const start = page.getByRole("tab", { name: "Start an agent", exact: true });
  const startPanel = page.getByRole("tabpanel", { name: "Start an agent" });
  const installerCopy = await copyTerminal(page, startPanel.locator("figure").first());
  assert.equal(installerCopy, CLI_HOST_SETUP);
  assert.equal(installerCopy.replace(INSTALL.cli, INSTALL.cliShort), quickCopy);
  assert.equal(await startPanel.locator("figure").first().locator(".term-prompt").count(), 1);
  assert.doesNotMatch(installerCopy, /vapor (claude|codex|agy)\b/);
  assert.equal(await copyTerminal(page, startPanel.locator("figure").last()),
    "vapor claude --no-auto-approve --approvals off --permission-mode default");
  assert.match(await page.locator("#commands").innerText(), /vapor dispatch --provider codex "[^"\n]+"/);
  const watch = await page.locator("#forges").innerText();
  assert.match(watch, /after pushing.+Vapor session.+vapor land --no-merge/is);
  assert.match(watch, /vapor land --merge <url>/);
  assert.match(watch, /authorize a merge\. Without a target/);
  assert.match(watch, /one local watch\. Check how your forge/);
  const pre = await page.request.get(new URL("/harness", base).href);
  assert.ok(pre.ok());
  const watchMarkup = await pre.text();
  assert.match(watchMarkup, /vapor land --merge &lt;url&gt;/);
  for (const version of [watch, watchMarkup]) {
    assert.match(version, /pull request on the current branch/);
    assert.match(version, /share one local watch/);
    assert.match(version, /allow_failure counts as passing/);
  }
  await start.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("tab", { name: "Your sign-ins", exact: true }).getAttribute("aria-selected"), "true");
  assert.match(await page.getByRole("tabpanel").innerText(), /vapor harness status/);
  assert.doesNotMatch(await page.getByRole("tabpanel").innerText(), /claim-reset|\bhold\b/);
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("tab", { name: "Two machines", exact: true }).getAttribute("aria-selected"), "true");
  const commands = page.getByRole("tabpanel", { name: "Two machines" });
  const tunnel = commands.locator("figure").first();
  assert.equal(await commands.locator("figure").count(), 2);
  assert.match(await commands.innerText(), /this machine.+online.+other host/s);
  await commands.locator('a[href="/docs/pool-and-rex#two-machines"]').waitFor();
  // Keep the same control focused through a denial, retry, and a second denial.
  const retry = tunnel.getByRole("button", { name: "Retry copy" });
  async function denyCopy() {
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { async writeText() {
          delete navigator.clipboard;
          throw new DOMException("Clipboard denied", "NotAllowedError");
        } },
      });
    });
    await page.keyboard.press("Enter");
    await retry.waitFor();
    assert.ok(await retry.evaluate(button => document.activeElement === button));
    assert.equal(await retry.getAttribute("data-copied"), null);
    assert.match(await retry.getAttribute("title"), /Select the text or try again/);
  }
  await tunnel.getByRole("button", { name: "Copy", exact: true }).focus();
  await denyCopy();
  const ssh = "ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:17845:127.0.0.1:7845 user@primary-host";
  assert.equal(await copyTerminal(page, tunnel, "Retry copy"), ssh);
  assert.equal(await tunnel.locator(".code-copy").getAttribute("title"), null);
  const denied = page.getByRole("region", { name: "Notifications" }).locator(".ui-toast").filter({ hasText: "Copy failed" });
  assert.equal(await denied.count(), 0, "A successful retry must remove the failure without manual dismissal.");
  await denyCopy();
  await denyCopy();
  assert.equal(await copyTerminal(page, commands.locator("figure").last()),
    "VAPOR_DAEMON_URL=http://127.0.0.1:17845 vapor harness status");
  assert.ok(await retry.isVisible(), "Copying a different command leaves this retry available.");
  assert.equal(await denied.count(), 0, "Repeated failures stay with their command.");
  assert.equal(await copyTerminal(page, tunnel, "Retry copy"), ssh);
  assert.equal(await page.getByText("Commands copied", { exact: true }).count(), 0,
    "A completed copy stays with its example and leaves the next page unobstructed.");
  await fits(page);
  await roundedMenuBars(page);
  await checkpoint(page, "01-cli.png");

  // The App page: real Mac + iOS screenshots, routing rules, a routing plugin.
  await page.getByRole("link", { name: "Explore the app", exact: true }).first().click();
  await page.waitForURL("**/app");
  await page.getByRole("heading", { level: 1, name: "Run coding agents from the Mac menu bar" }).waitFor();
  await roundedMenuBars(page);
  await macSessionControls(page, "#tour");
  const tourText = await page.locator("#tour").innerText();
  assert.match(tourText, /type a few words from the prompt\.\s+Use the Up and Down arrows to select a session\./);
  assert.match(tourText, /Workspace.+Session history.+Logins.+Find on this Mac.+Add login/s);
  assert.match(tourText, /Tools.+General.+Manage plan/s);
  assert.match(tourText, /Antigravity keeps one login per Mac/);
  assert.match(tourText, /to focus the draft.+Recent prompts.+local paths/s);
  assert.doesNotMatch(tourText, /paperclip|⌘N to start/i);
  await page.locator('#tour a[href="/docs/mac-app#recent-prompts"]').waitFor();
  await page.locator('#tour a[href="/docs/mac-app#choose-a-mac"]').waitFor();
  const phoneTour = await page.locator("#ios").innerText();
  assert.match(phoneTour, /Sessions.+Needs you.+Forum.+Logins/s);
  assert.doesNotMatch(phoneTour, /Tasks tab|under Blocked|\bPool\b/);
  assert.match(await page.locator('#ios img[src$="ios-pool.webp"]').getAttribute("alt"), /66% left.+42% left/);
  assert.match(await page.locator("#install").innerText(), /Start Service.+Install in Terminal/);
  assert.match(await page.getByRole("tabpanel").innerText(), /vapor sessions\b/);
  const shots = await page.locator("img.ps-panel").evaluateAll(images => Promise.all(images.map(async image => {
    image.loading = "eager";
    await image.decode();
    return {
      src: image.getAttribute("src"),
      alt: image.alt.trim(),
      declared: [Number(image.getAttribute("width")), Number(image.getAttribute("height"))],
      source: [image.naturalWidth, image.naturalHeight],
    };
  })));
  assert.equal(new Set(shots.map(shot => shot.src)).size, 9, "Show all nine Mac screens.");
  for (const { src, alt, declared, source } of shots) {
    assert.ok(alt, `Describe the screen in ${src}.`);
    if (src.endsWith("/app-first-run.webp")) assert.match(alt, /Find on this Mac or Add login/);
    if (src.endsWith("/app-account-menu.webp")) assert.match(alt, /Pause routing, and Remove login/);
    if (src.endsWith("/app-dispatch.webp")) assert.match(alt, /webhook draft above two working sessions and two Claude logins/);
    if (src.endsWith("/app-window.webp")) assert.match(alt, /four sessions.+permission/);
    if (src.endsWith("/app-accounts.webp")) assert.match(alt, /Claude personal has 0% left/);
    assert.deepEqual(source, declared.map(n => n * 2), `Match the native 2× capture in ${src}.`);
  }
  assert.ok(await page.locator("img.ps-phone-img").count() >= 3, "The App page must showcase both the hero and tour iOS screens.");
  await page.getByRole("tab", { name: "routing.toml", exact: true }).click();
  assert.match(await page.getByRole("tabpanel").innerText(), /network = \["WS", "backoff", "socket"\]/);
  await page.getByRole("tabpanel").getByRole("button", { name: "Copy", exact: true }).click();
  const rules = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(rules, /\[\[rules\]\]\nproject = "api"/);
  assert.match(rules, /set_provider = "codex"/);
  assert.ok(!rules.includes("$"), "Copied config includes a shell prompt.");
  await page.getByRole("tab", { name: "A routing plugin", exact: true }).click();
  await page.getByRole("tabpanel").getByRole("button", { name: "Copy", exact: true }).click();
  const plugin = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(plugin, /import \{ readFileSync \} from "node:fs"/);
  assert.match(plugin, /JSON.stringify\(\{ window_label, provider: "codex" \}\)/);
  await fits(page);
  await checkpoint(page, "02-mac-app.png");

  const macSetup = await copyTerminal(page, page.locator("#install .term-frame"));
  const macScript = `https://raw.githubusercontent.com/vaportown/vapor-mac/v${MAC_VERSION}/scripts/install.sh`;
  assert.equal(macSetup, MAC_HOST_SETUP);
  assert.doesNotMatch(macSetup, /^\s*open\s/m);
  const openNote = page.locator("#install").getByText(/Applications in Finder/);
  assert.ok(await openNote.isVisible());
  assert.ok(macSetup.includes(`installer=$(curl -fsSL ${macScript}) &&`));
  assert.ok(macSetup.includes(`--version ${MAC_VERSION} --with-vapor --start-new-host`));
  const appMarkdown = await context.request.get(origin + "/app.md");
  assert.equal(appMarkdown.status(), 200);
  const appGuide = await appMarkdown.text();
  assert.ok(appGuide.includes(await openNote.innerText()));
  assert.ok(appGuide.includes("\n" + macSetup + "\n"), "The copy button and Mac guide must give the same setup commands.");

  await page.getByRole("link", { name: "Read dispatch guide", exact: true }).click();
  await page.waitForURL("**/docs/rex-task-dispatch");
  await page.getByRole("heading", { name: /^Routing rules and capability hooks/ }).waitFor();
  const launch = await page.locator("main").innerText();
  assert.match(launch, /--request-id/);
  assert.match(launch, /--check-receipt/);
  assert.equal(launch.split('--cwd "$HOME/src/api"').length - 1, 2, "Start and lookup name the same checkout");
  assert.match(launch, /first column of vapor sessions/);
  assert.match(launch, /state field beside id/);
  assert.match(launch, /launching[^.]+failed/);
  assert.match(launch, /Without a receipt, the outcome is unknown/);
  assert.match(await page.locator("main").innerText(), /vapor sessions\b/);
  assert.doesNotMatch(await page.locator("main").innerText(), /vapor tasks|vapor sessions rename/);

  // A callout in the live app must keep the same action as the reading view.
  await openInteractivePage(page, origin + "/docs/mac-app#recent-prompts");
  const prompts = page.locator("#recent-prompts.doc-section");
  await prompts.waitFor();
  assert.doesNotMatch(await prompts.innerText(), /\*\*|\]\(\//);
  assert.ok((await prompts.locator("strong").allTextContents()).includes("Use a copy"));
  const lookup = prompts.locator(".doc-callout a");
  assert.equal(await lookup.getAttribute("href"), "/docs/mac-app#check-launch");
  assert.equal(await lookup.evaluate(link => getComputedStyle(link).textDecorationLine), "underline");
  await lookup.click();
  await page.waitForURL("**/docs/mac-app#check-launch");
  await page.locator("#check-launch.doc-section").waitFor();

  // Recovery: an unknown address leads back to the index.
  const missing = await page.goto(`${origin}/no-such-coordinate`);
  assert.equal(missing.status(), 404);
  await page.getByRole("heading", { name: "404 Page not found", exact: true, level: 1 }).waitFor();
  await checkpoint(page, "03-recovery.png");
  await page.getByRole("link", { name: "Vapor home", exact: true }).click();
  await page.waitForURL(`${origin}/`);
  await page.getByRole("heading", { level: 1, name: "Run your swarm." }).waitFor();

  // The browser page and the comparison page.
  await openInteractivePage(page, `${origin}/browser`);
  await page.getByRole("heading", { level: 1, name: "Share a staging sign-in across coding agents" }).waitFor();
  const browserSetup = await page.locator("#install").innerText();
  assert.match(browserSetup, /--no-agent-rules.+export PATH=.+service install.+vapor-browser health/s);
  assert.doesNotMatch(browserSetup, /login work https:\/\/.+example/);
  const browserTabs = page.getByRole("tablist", { name: "Vapor Browser examples" });
  const browserSteps = [
    ["Open a tab", /^vapor-browser open https:\/\/console\.example\.com --profile work$/],
    ["Inspect", /^vapor-browser snapshot TAB_ID$/],
    ["Sign in", /^vapor-browser show TAB_ID --wait --message "[^"\n]+"$/],
  ];
  for (const [label, expected] of browserSteps) {
    await browserTabs.getByRole("tab", { name: label, exact: true }).click();
    const panel = page.getByRole("tabpanel", { name: label, exact: true });
    const command = await copyTerminal(page, panel.locator("figure"));
    assert.match(command, expected);
    assert.doesNotMatch(command, /[\n;&|]|tab_\d+|@e\d+|--epoch \d+/);
    if (label === "Sign in") assert.match(await panel.innerText(), /done.+snapshot/s);
  }
  await page.locator('#teach a[href="/docs/vapor-browser#workflows"]').waitFor();
  await browserTabs.getByRole("tab", { name: "Open a tab", exact: true }).click();
  const example = page.getByRole("region", { name: "Browser sign-in example" });
  const clickHandoff = (name) => example.getByRole("button", { name, exact: true }).click();
  await clickHandoff("Continue");
  await example.getByRole("heading", { name: "Two-step verification" }).waitFor();
  await clickHandoff("Cancel");
  await example.getByRole("heading", { name: "Handoff cancelled" }).waitFor();
  assert.match(await example.innerText(), /window is hidden/);
  await clickHandoff("Retry handoff");
  await example.getByRole("heading", { name: "Sign in to Fernhill" }).waitFor();
  await clickHandoff("Continue");
  await clickHandoff("Verify code");
  await example.getByRole("cell", { name: /web #184/ }).waitFor();
  await clickHandoff("Return to agent");
  assert.match(await example.getByRole("status").innerText(), /Control returned/);
  await example.getByRole("heading", { name: "Deployments" }).waitFor();
  await clickHandoff("Hide");
  await clickHandoff("Replay example");
  await example.getByRole("heading", { name: "Sign in to Fernhill" }).waitFor();
  const handoff = page.locator("#how .ps-win img").first();
  await handoff.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const image = document.querySelector("#how .ps-win img");
    return image && image.complete && image.naturalWidth === 2080;
  });
  await fits(page);
  await checkpoint(page, "04-browser.png");
  const workflow = page.getByRole("region", { name: "Workflow recording example" });
  const workflowCheckpoint = async (file) => {
    if (!output) return;
    await workflow.evaluate(el => scrollTo({top: scrollY + el.getBoundingClientRect().top - 90, behavior: "instant"}));
    await workflow.screenshot({ path: join(output, file), animations: "disabled", style: ".ui-sticky-header-rail { visibility: hidden }" });
  };
  const action = (name) => workflow.getByRole("button", { name, exact: true });
  await action("Start teaching").click();
  await action("Production").click();
  await action("Cancel").click();
  assert.match(await workflow.getByRole("status").innerText(), /discarded/);
  assert.equal(await workflow.locator(".wf-trace li").count(), 0);
  await action("Start teaching").click();
  await action("Staging").click();
  await action("Deployment #184").click();
  assert.equal(await workflow.locator(".wf-checks li").count(), 4);
  await action("Return to agent").click();
  assert.deepEqual(await workflow.locator(".wf-trace li b").allTextContents(), ["Staging", "Deployment #184"]);
  await workflowCheckpoint("04-workflow-saved.png");
  await action("Replay workflow").click();
  for (const target of ["Staging", "Deployment #184"]) {
    assert.equal(await action(target).isEnabled(), false);
    await action("Approve once").click();
    assert.equal(await action("Return to agent").isEnabled(), false);
    assert.equal(await action(target).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press("Enter");
    assert.equal(await action("Return to agent").evaluate(el => el === document.activeElement), true);
    await page.keyboard.press("Enter");
  }
  assert.match(await workflow.getByRole("status").innerText(), /2 verified actions/);
  await openInteractivePage(page, `${origin}/studio`);
  await page.getByRole("heading", { level: 1, name: "Choose a Vapor tool for your work" }).waitFor();
  await fits(page);
  const trail = page.locator("#trail");
  assert.equal(await trail.getByRole("link", { name: "Follow one exchange" }).getAttribute("href"), "/blog/measuring-ai-subscription-subsidies");
  assert.equal(await trail.getByRole("link", { name: "Get Vapor Trail" }).getAttribute("href"), "https://github.com/vaportown/vapor-trail");
  assert.equal(await page.locator(".studio-family-strip .studio-family-item").count(), 2, "Studio app strip shows only native apps (Vapor and Vapor Browser)");
  assert.equal(await page.locator(".studio-family-strip svg[aria-label*='Vapor Browser'] linearGradient, .studio-family-strip svg[aria-label*='Vapor Browser'] radialGradient").count(), 0, "Vapor Browser icon uses solid black sky with no gradients");
  await checkpoint(page, "studio-family.png");
  const studioForum = page.locator("#forum");
  assert.ok((await studioForum.innerText()).includes(forum));
  assert.equal(await studioForum.getByRole("link").count(), 1);
  await studioForum.getByRole("link", { name: "See a project discussion" }).click();
  await page.waitForURL("**/forum");
  await page.getByRole("heading", { level: 1, name: "Keep project decisions where agents can find them" }).waitFor();
  await page.getByRole("link", { name: "How to open Forum" }).click();
  const openForum = page.locator("#open-forum");
  await openForum.getByRole("heading", { name: "Open the project’s Forum" }).waitFor();
  assert.match((await openForum.innerText()).replace(/\s+/g, " "), /Run vapor tui and press 3\b/);
  assert.deepEqual(await openForum.locator(".section-lead strong").allInnerTexts(),
    ["Your answer", "Keep as project decision", "Answer"]);
  assert.equal(await openForum.getByText("vapor search Lantern", { exact: true }).count(), 1);
  assert.match(await openForum.innerText(), /A host accepts one active claim per work item/);
  assert.match(await openForum.innerText(), /only the issuing host can change a timed claim/i);
  assert.match(await openForum.innerText(), /receipt can flag the overlap/);
  assert.ok((await openForum.getByRole("link", { name: `Vapor for Mac ${MAC_VERSION}` }).getAttribute("href"))?.endsWith(`/releases/tag/v${MAC_VERSION}`));
  await checkpoint(page, "studio-open-forum.png");
  await fits(page);
  await openInteractivePage(page, `${origin}/compare`);
  await page.getByRole("heading", { level: 1, name: "Where Vapor fits in your coding agent stack" }).waitFor();
  await page.getByRole("link", { name: "Compare Vapor Browser", exact: true }).click();
  await page.waitForURL("**/browser#compare");
  await fits(page);

  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await openInteractivePage(page, `${origin}/developers`);
    await page.locator(".sl-footer-links a[href='/developers']").waitFor({ state: "attached" });
    await page.locator(".dev-row a[href='/cumulus']").waitFor();
    assert.equal((await page.locator("#vapor-spec pre").innerText()).trim(), "cumulus spec show session.title.generated");
    await fits(page);
    await checkpoint(page, `developers-${width}.png`);
    await page.locator("#vapor-spec a[href='/vapor-spec']").click();
    await page.waitForURL("**/vapor-spec");
    await page.locator("main:not([data-prerendered-route]) .spec-trace").waitFor();
    await fits(page);
    await checkpoint(page, `vapor-spec-${width}.png`);
    await page.getByRole("link", { name: "Try the example", exact: true }).click();
    await page.waitForURL("**/vapor-spec#example");
    assert.match(await page.locator("#example pre").innerText(), /cumulus spec show session\.title\.generated/);
    const examples = page.locator("#citation details");
    assert.equal(await examples.count(), 2);
    assert.match(await examples.first().locator("samp").innerText(), /citation.md:1/);
    await examples.last().locator("summary").click();
    await examples.last().locator("samp").waitFor({ state: "visible" });
    assert.equal((await examples.last().locator("samp").innerText()).trim(), "passed");
    assert.match(await examples.last().locator("pre").innerText(), /session\.title\.generated\+2/);
    await fits(page);
    await checkpoint(page, `vapor-spec-repair-${width}.png`);
    const repair = examples.last();
    const copy = repair.getByRole("button", { name: "Copy", exact: true });
    await copy.click();
    await repair.getByRole("button", { name: "Copied", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), (await repair.locator("pre").textContent()).trim());
    await page.getByRole("link", { name: "All developer tools", exact: true }).click();
    await page.waitForURL("**/developers");
    await page.locator(".dev-row a[href='/cumulus']").waitFor();
    await page.locator(".dev-row a[href='/cumulus']").click();
    await page.locator(".sl-footer-wrap").waitFor({ state: "attached" });
    const release = await page.getByRole("link", { name: "Download binaries" }).getAttribute("href");
    assert.match(release, /^https:\/\/github\.com\/vaportown\/cumulus\/releases\/tag\/v\d+\.\d+\.\d+$/);
    assert.ok((await page.locator("#example pre").first().textContent()).includes("brew install vaportown/tap/cumulus\ncumulus demo"));
    const result = page.locator(".dev-result");
    await result.getByText(/README.md:2/).waitFor();
    await fits(page);
    await checkpoint(page, `cumulus-${width}.png`);
    const field = page.locator("#preview-field");
    await result.getByRole("link", { name: "Try the field edit" }).click();
    await field.getByRole("heading", { name: "Change one JSON field" }).waitFor();
    const copyProbe = async (frame, expected) => {
      assert.equal((await frame.locator("pre").textContent()).trim(), expected);
      await frame.getByRole("button", { name: "Copy", exact: true }).click();
      await frame.getByRole("button", { name: "Copied", exact: true }).waitFor();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
    };
    await copyProbe(field.locator("figure").first(), `cumulus probe platforms.json --pointer /os --value '["macOS"]'`);
    assert.match(await field.innerText(), /source\s+cli\.platforms/);
    await field.locator("summary").click();
    await field.locator("details pre").waitFor();
    await copyProbe(field.locator("details figure"), `cumulus probe platforms.json --pointer /color --value '"sand"'`);
    await fits(page);
    await field.scrollIntoViewIfNeeded();
    await checkpoint(page, `field-${width}.png`);
    await page.getByRole("button", { name: "Edit color" }).click();
    await result.getByText("/os", { exact: true }).waitFor();
    assert.equal(await result.getByRole("link", { name: "Compare the two fields" }).getAttribute("href"), "#preview-field");
    await fits(page);
    const restrict = page.getByRole("button", { name: "Limit the download" });
    await restrict.click();
    assert.equal(await restrict.getAttribute("aria-pressed"), "true");
    assert.match(await result.innerText(), /document\s+cli\.platforms/);
    await result.getByRole("link", { name: "Try this edit" }).click();
    const preview = page.locator("#preview-edit");
    await preview.getByRole("heading", { name: "Try an edit before you save" }).waitFor();
    assert.match(await preview.locator("pre").first().textContent(), /--after 'Download the Linux build on x86-64 only\.'/);
    await preview.locator("summary").click();
    await preview.locator("details pre").waitFor();
    assert.match(await preview.locator("details pre").textContent(), /--after '# Download'/);
    await fits(page);
    await page.getByRole("button", { name: "Vendor notice" }).click();
    await result.getByText("One release affects two claims").waitFor();
    assert.match(await result.innerText(), /guide\.download\s+occurrences=1\s+via release\.targets/);
    await fits(page);
    await result.getByRole("link", { name: "Trace the dependency" }).click();
    const notice = page.locator("#vendor-notice");
    const noticeOutput = notice.locator('.code-frame[data-code-resolved-lang="text"]');
    const command = notice.locator('.code-frame[data-code-resolved-lang="bash"]').first();
    const [before, after] = await Promise.all([command.boundingBox(), noticeOutput.boundingBox()]);
    assert.ok(before && after && after.y - before.y - before.height >= 12, "Separate the command from the output");
    assert.ok(await noticeOutput.locator("pre").evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Wrap the vendor output");
    const bundle = notice.getByRole("link", { name: "Download the vendor example (ZIP)" });
    assert.equal(await bundle.getAttribute("href"), "/examples/vendor-notice.zip");
    assert.ok(await bundle.evaluate((el) => el.getBoundingClientRect().height >= 44));
    const plan = notice.locator("details").filter({ hasText: "Find affected claims with the registry alone" });
    await plan.locator("summary").click();
    await plan.locator("pre").waitFor();
    assert.match(await plan.innerText(), /passages=unscanned/);
    assert.match(await plan.innerText(), /cumulus references https:\/\/example\.org\/downloads --registry-only/);
    await fits(page);
    await plan.locator("summary").click();
    const config = notice.locator("details").filter({ hasText: "See how the claims connect" });
    await config.locator("summary").click();
    await config.locator("pre").waitFor();
    assert.match(await notice.innerText(), /https:\/\/example\.org\/downloads#linux/);
    await fits(page);
    await page.getByRole("button", { name: "Split a paragraph" }).click();
    await result.getByText("The marker stays. The download step loses its claim.").waitFor();
    const gap = "install.md:6  4 words without a claim  cli.platforms at install.md:4";
    assert.equal(await result.locator("samp").textContent(), gap);
    await fits(page);
    await result.getByRole("link", { name: "Compare the two folders" }).click();
    await page.waitForURL("**/cumulus#lost-coverage");
    const split = page.locator("#lost-coverage");
    await split.getByRole("heading", { name: "Catch a paragraph split" }).waitFor();
    await copyProbe(split.locator("figure").first(), "cumulus coverage --against ../documentation-drift");
    assert.equal((await split.locator("pre").nth(1).textContent()).trim(), gap);
    await split.locator("summary").click();
    await split.locator("details pre").waitFor();
    await copyProbe(split.locator("details figure"), "# Install\n\n<!-- claim[cli.platforms] -->\nChoose your platform.\n\nDownload the Linux build.");
    await fits(page);
    if (output) await split.screenshot({ path: join(output, "split-" + width + ".png") });
    const changeHeading = page.getByRole("button", { name: "Change a heading" });
    await changeHeading.click();
    assert.equal(await changeHeading.getAttribute("aria-pressed"), "true");
    await result.getByText("All four tests pass. The heading makes a new promise.").waitFor();
    const headingResult = "candidate  install.md  cli.platforms  added 1  previous []  current [1]";
    assert.equal(await result.locator("samp").textContent(), headingResult);
    await fits(page);
    await result.getByRole("link", { name: "Test the heading" }).click();
    await page.waitForURL("**/cumulus#unmarked-heading");
    const unmarked = page.locator("#unmarked-heading");
    await unmarked.getByRole("heading", { name: "Find a promise in a heading" }).waitFor();
    await copyProbe(unmarked.locator("figure").first(), "cumulus coverage --against ../documentation-drift --candidates");
    assert.equal((await unmarked.locator("pre").nth(1).textContent()).trim(), headingResult);
    await unmarked.locator("summary").click();
    await unmarked.getByText(/unexpected cli\.platforms/).waitFor();
    await copyProbe(unmarked.locator("details figure").first(), "<!-- watch[cli.platforms] -->\n# Install on Linux\n\n<!-- claim[cli.platforms] -->\nDownload the Linux build.");
    const retitle = (await unmarked.locator("details pre").last().textContent()).trim();
    assert.deepEqual(JSON.parse(retitle), {
      kind: "document", path: "install.md", before: "# Install on Linux", after: "# Install on Windows", expect: ["cli.platforms"],
    });
    await copyProbe(unmarked.locator("details figure").last(), retitle);
    await fits(page);
    if (output) await unmarked.screenshot({ path: join(output, "heading-" + width + ".png") });
    await page.getByRole("button", { name: "Remove a marker" }).click();
    await result.getByText("install.md:3  Download the Linux build.", { exact: true }).waitFor();
    await result.getByText("missed cli.platforms", { exact: true }).waitFor();
    await result.getByRole("link", { name: "Test the download sentence" }).waitFor();
    const files = page.getByRole("link", { name: "Download the example (ZIP)", exact: true });
    assert.equal(await files.getAttribute("href"), "/examples/documentation-drift.zip");
    for (const link of [files, page.getByRole("link", { name: "Run the four tests" })]) {
      assert.ok(await link.evaluate((el) => el.getBoundingClientRect().height >= 44));
    }
    await fits(page);
    const moved = page.locator("#file-move");
    await copyProbe(moved.locator("figure").first(), "cumulus coverage --since origin/main --fail-on-loss --fail-on-exclusion");
    assert.equal((await moved.locator("pre").last().textContent()).trim(), "identical file outside the registry  install.txt  from install.md");
    assert.equal(await page.getByRole("link", { name: "Trace a requirement to its test" }).getAttribute("href"), "/vapor-spec");
    const exercise = page.getByRole("link", { name: "Export reviewed passages" });
    assert.equal(await exercise.getAttribute("href"), "#reviewed-passages");
    assert.ok(await exercise.evaluate((el) => el.getBoundingClientRect().height >= 44));
    await exercise.click();
    await page.waitForURL("**/cumulus#reviewed-passages");
    const firstExport = page.locator("#reviewed-passages");
    await firstExport.getByRole("heading", { name: "Try exporting before review" }).waitFor();
    assert.ok((await firstExport.innerText()).includes("Open the documentation-drift folder that contains cumulus.json."));
    const strict = "cumulus chunks cli.platforms --require-reviews --jsonl";
    await copyProbe(firstExport.locator("figure"), "cumulus test\n" + strict);
    const step = (name) => page.locator(".dev-row").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await copyProbe(step("Inspect the decision").locator("figure"), "cat review.next.json");
    const publish = step("Export both passages");
    await copyProbe(publish.locator("figure"), "mv review.next.json cumulus.reviews.json\n" + strict);
    assert.match(await publish.innerText(), /Wait for exit 0/);
    await fits(page);
    if (output) await publish.screenshot({ path: join(output, "export-" + width + ".png") });
    await copyProbe(step("Add a detail the list cannot prove").locator("figure"), "cumulus test\n" + strict);
    assert.match(await step("Find the passage that changed").innerText(), /Only the README key changes/);
    await page.getByRole("button", { name: "Remove Linux" }).click();
    const sample = page.locator("details.dev-files").filter({ hasText: "View install.md and platforms.json" });
    await sample.locator("summary").click();
    await sample.locator("pre").last().waitFor();
    assert.match(await sample.innerText(), /Download the Linux build/);
    assert.match(await sample.innerText(), /"color": "clay"/);
    await page.getByRole("link", { name: "See the pull request report" }).click();
    await page.waitForURL("**/cumulus#review-changes");
    const report = page.locator("#review-changes");
    await copyProbe(report.locator("figure").first(), "cumulus affected --since origin/main --by-source");
    assert.match(await report.innerText(), /occurrences=2/);
    await report.locator("summary").click();
    await copyProbe(report.locator("details figure"), "cumulus affected --since origin/main --changes-only");
    const policy = step("Decide when to block a merge");
    await copyProbe(policy.locator("figure").first(), "cumulus check");
    assert.equal(await policy.locator("details pre").isVisible(), false);
    await policy.locator("summary").click();
    await copyProbe(policy.locator("details figure"), "cumulus check --since origin/main --summary");
    const timing = page.locator("#measure-review-time");
    await copyProbe(timing.locator("figure").first(), "cumulus metrics enable\ncumulus check\ncumulus metrics sample --minutes 3 --corrections 0\ncumulus metrics sample --minutes 5 --corrections 1\ncumulus metrics");
    await timing.locator("summary").click();
    await copyProbe(timing.locator("details figure"), "cumulus metrics --days 7 --json");
    assert.match(await timing.innerText(), /cumulus metrics clear/);
    await fits(page);
    await copyProbe(step("Review a batch").locator("figure").first(), "cumulus prepare cli.platforms > decisions.json");
    const decisions = page.locator("details.dev-files").filter({ hasText: "After filling in the decisions" });
    await decisions.locator("summary").click();
    await decisions.locator("pre").waitFor();
    assert.match(await decisions.innerText(), /cumulus record-batch < decisions.json > review.next.json/);
    await fits(page);
    await result.getByText(/install.md:4/).waitFor();
    await openInteractivePage(page, `${origin}/ra/docs/what-it-finds?ref=test`);
    await page.waitForURL("**/vlint/docs/findings?ref=test");
    await page.getByText(/sticky-gap/).first().waitFor();
    await fits(page);
  }

  // Check the scaled diagram against Chromium rendering the downloadable receipt.
  await page.setViewportSize({ width: 320, height: 760 });
  await openInteractivePage(page, `${origin}/vlint`);
  const demoReceipt = page.locator("#receipt");
  const amount = demoReceipt.locator("output");
  const receipt = await context.newPage();
  const exampleFile = await page.request.get(`${origin}/examples/receipt.html.txt`);
  assert.equal(exampleFile.status(), 200);
  const markup = await exampleFile.text();
  const sample = `${origin}/examples/receipt/`;
  const served = await receipt.goto(sample);
  assert.equal(served.status(), 200);
  assert.match(served.headers()["content-type"], /^text\/html\b/);
  assert.equal(await served.text(), markup);
  const compareReceipt = async (width) => {
    await receipt.setViewportSize({ width, height: 640 });
    const actual = await receipt.locator(".receipt").evaluate((box) => {
      const rect = box.getBoundingClientRect();
      return [rect.x, rect.width, rect.right, document.documentElement.scrollWidth - innerWidth];
    });
    const [start, box, end, delta] = actual;
    const result = await amount.innerText();
    assert.ok(result.includes(`${start} + ${box} = ${end}px`), result);
    if (delta > 1) assert.ok(result.includes(`reports ${delta}px`), result);
    else if (delta === 1) assert.ok(result.includes("overflows by 1px"), result);
    else assert.ok(result.includes(`${width - end}px on the right`), result);
    await fits(page);
  };
  for (const width of [320, 355, 356, 372, 390]) {
    await demoReceipt.getByRole("button", { name: width + "px", exact: true }).click();
    await compareReceipt(width);
  }
  await demoReceipt.getByRole("slider").press("Home");
  await compareReceipt(320);
  const captureReceipt = async (name) => {
    if (!output) return;
    const controls = demoReceipt.locator(".vt-tool-grid");
    await controls.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await controls.screenshot({ path: join(output, name) });
  };
  await captureReceipt("receipt-320.png");
  await demoReceipt.getByRole("checkbox").check();
  await receipt.goto(`${sample}#fit`);
  await compareReceipt(320);
  await captureReceipt("receipt-fit-320.png");
  await demoReceipt.getByRole("slider").press("End");
  await compareReceipt(390);
  await receipt.close();
  const options = page.locator("#compare .md-table-wrap");
  assert.equal(await options.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
  await demoReceipt.getByRole("link").click();
  await page.waitForURL("**/vlint/docs/quickstart");
  const quickstart = await context.request.get(origin + "/vlint/docs/quickstart.md");
  assert.ok(quickstart.ok());
  await checkGuideCopy(page, await quickstart.text());
  const raw = page.locator(".docs-article pre").first();
  await raw.waitFor();
  assert.ok((await raw.textContent()).includes("npx vlint check fitted"));
  await fits(page);
  await page.getByRole("button", { name: "Formatted", exact: true }).click();
  await page.locator("#what-prints").waitFor();
  assert.ok((await page.locator(".docs-article").innerText()).includes("npx vlint check fitted"));
  await fits(page);

  // Phone.
  await page.setViewportSize({ width: 320, height: 760 });
  for (const [path, heading] of [
    ["/", "Run your swarm."],
    ["/harness", "Keep working in the same terminal pane"],
    ["/docs/in-place-rotation", "What happens at a 5-hour or weekly limit"],
    ["/app", "Run coding agents from the Mac menu bar"],
    ["/studio", "Choose a Vapor tool for your work"],
    ["/forum", "Keep project decisions where agents can find them"],
    ["/browser", "Share a staging sign-in across coding agents"],
    ["/compare", "Where Vapor fits in your coding agent stack"],
    ["/download", "Install Vapor and import your sign-ins"],
  ]) {
    await openInteractivePage(page, `${origin}${path}`);
    await page.getByRole("heading", { level: 1, name: heading }).waitFor();
    await fits(page);
    if (path === "/") await macSessionControls(page, "#menu");
    if (path === "/app") await macSessionControls(page, "#tour");
    if (path === "/download") {
      const mac = page.locator("article#mac");
      const diskImage = mac.getByRole("link", { name: "Download Vapor for Mac (.dmg)", exact: true });
      assert.equal(await diskImage.getAttribute("href"), MAC_DMG_URL);
      assert.equal(await mac.getByRole("link", { name: "Logins" }).getAttribute("href"), "/docs/mac-app#accounts");
      assert.match(await mac.innerText(), /drag Vapor.app to Applications/);
      assert.match(await mac.innerText(), /choose Install in Terminal if the service is missing/);
      assert.equal(await mac.locator("pre").textContent(), MAC_HOST_SETUP);
      const choices = page.getByRole("navigation", { name: "Choose a platform or download" });
      for (const [name, id] of [
        ["Mac app", "mac"], ["Linux or Mac CLI", "cli"], ["Windows", "windows"],
        ["iPhone", "iphone"], ["Browser", "browser"], ["Trail", "trail"],
      ]) {
        const link = choices.getByRole("link", { name, exact: true });
        assert.equal(await link.getAttribute("href"), `#${id}`);
        await link.click();
        await page.waitForURL(`**/download#${id}`);
        await page.locator(`article#${id} h3`).waitFor();
        await fits(page);
      }
      assert.match(await page.locator("article#cargo").innerText(), /Cargo skips Vapor Trail/);
      assert.equal(await page.locator("article#cargo pre").textContent(), INSTALL.cargo);
      const check = page.locator("article#cli .install-copy").filter({ hasText: "vapor daemon start" });
      assert.match(await check.innerText(), /HTTP \/v1\/health.*unreachable.*vapor daemon start/s);
      const commands = page.locator("article#cli .code-frame");
      assert.equal(await commands.count(), 5);
      // An example can fit its box while Copy forces the last letter of pool.json
      // onto a new line. Follow the text across syntax highlighting spans.
      await page.evaluate(() => document.fonts.ready);
      const split = await commands.locator("pre code").evaluateAll(snippets => {
        const range = document.createRange();
        return snippets.filter(snippet => {
          const walker = document.createTreeWalker(snippet, NodeFilter.SHOW_TEXT);
          let top;
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (let i = 0; i < node.length; i++) {
              if (/\s/.test(node.data[i])) {
                top = undefined;
                continue;
              }
              range.setStart(node, i);
              range.setEnd(node, i + 1);
              const y = range.getBoundingClientRect().top;
              if (top !== undefined && Math.abs(top - y) > 2) return true;
              top = y;
            }
          }
          return false;
        }).map(snippet => snippet.textContent);
      });
      assert.deepEqual(split, [], "Wrap the CLI commands at spaces.");
      const clipboard = [];
      for (const frame of await commands.all()) {
        await frame.getByRole("button", { name: "Copy", exact: true }).click();
        await frame.getByRole("button", { name: "Copied", exact: true }).waitFor();
        const copied = await page.evaluate(() => navigator.clipboard.readText());
        assert.equal(copied, await frame.locator("pre").textContent());
        clipboard.push(copied);
      }
      assert.equal(clipboard[0], `${INSTALL.cliShort} &&\n${LOCAL_BIN_PATH} &&\nvapor --version`);
      assert.deepEqual(clipboard.slice(1), [
        "vapor daemon status",
        "vapor daemon install",
        "~/.local/bin/vapord --state ~/.config/vapor/pool.json",
        "vapor daemon status &&\n  vapor harness import &&\n  vapor harness status",
      ]);
      await page.locator('#cli a[href="/docs/getting-started#install"]').waitFor();
      assert.match(await page.locator("#trail").innerText(), /vapor trail status/);
      const windows = page.locator("#windows");
      assert.match(await windows.innerText(), /no native Windows installer/);
      assert.equal(await windows.getByRole("button").count(), 0);
      await page.locator('#iphone a[href="/docs/cloud-relay#link"]').waitFor();
      await checkpoint(page, "download-320.png");
      await windows.locator('a[href="/blog/cross-platform-rust#evidence"]').click();
      await page.waitForURL("**/blog/cross-platform-rust#evidence");
      const evidence = page.locator("main:not([data-prerendered-route]) #evidence");
      await evidence.waitFor();
      assert.ok(await evidence.evaluate(async target => {
        // A pending scroll can move the heading after its first visible frame.
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const rect = target.getBoundingClientRect();
        const header = document.querySelector(".ui-sticky-header").getBoundingClientRect();
        return rect.top >= header.bottom && rect.bottom <= innerHeight;
      }), "The Windows link must leave the evidence heading visible below the header.");
      await fits(page);
    }
    if (path === "/forum") {
      await page.getByRole("link", { name: "How to open Forum", exact: true }).click();
      await page.waitForURL("**/forum#open-forum");
      assert.match(await page.locator("#open-forum").innerText(), /vapor search Lantern/);
      await fits(page);
    }
    if (path === "/docs/in-place-rotation") {
      const guide = page.locator("main");
      await guide.getByText(/The native Codex log stays with Codex/).waitFor();
      assert.match(await guide.innerText(), /up to 20 recent messages/);
      assert.match(await guide.innerText(), /source transcript’s path/);
      assert.match(await guide.innerText(), /skips lines over 2 MiB/);
      assert.match(await guide.innerText(), /separate copy of the log intact/);
      assert.match(await guide.innerText(), /no messages/);
      assert.match(await guide.innerText(), /development\.current\.switches\.failure\.percent/);
      assert.match(await guide.innerText(), /left in the editor/);
      const handoff = guide.locator(".doc-table-wrap").first();
      assert.equal(await handoff.evaluate(el => el.scrollWidth - el.clientWidth), 0);
      assert.equal(await handoff.locator("td").first().getAttribute("data-label"), "Source and destination");
      assert.doesNotMatch(await guide.innerText(), /last 20 turns|copy of the full transcript|standard Markdown/i);
      const index = page.getByRole("complementary", { name: "Documentation navigation" });
      const start = index.getByRole("link", { name: "Getting started", exact: true });
      const title = page.locator(".docs-article h1");
      const formatted = page.getByRole("button", { name: "Formatted", exact: true });
      // The index stays mounted when a reader chooses the current guide again.
      for (const visit of ["another guide", "the same guide"]) {
        await page.getByRole("link", { name: "All guides", exact: true }).click();
        await page.keyboard.press("Tab");
        assert.ok(await start.evaluate(el => el === document.activeElement));
        await page.keyboard.press("Enter");
        await page.waitForURL("**/docs/getting-started");
        await title.filter({ hasText: "Getting started" }).waitFor();
        assert.ok(await title.evaluate(el => {
          const rect = el.getBoundingClientRect();
          return el === document.activeElement && rect.top >= 0 && rect.bottom <= innerHeight;
        }), `Choosing ${visit} must move focus to the visible title.`);
        await page.keyboard.press("Tab");
        assert.ok(await formatted.evaluate(el => el === document.activeElement));
      }
      const next = page.locator(".docs-article .pager-card-next");
      const destination = await next.getAttribute("href");
      await next.press("Enter");
      await page.waitForURL(url => url.pathname === destination);
      assert.ok(await title.evaluate(el => el === document.activeElement));
      await page.keyboard.press("Tab");
      assert.ok(await formatted.evaluate(el => el === document.activeElement));
      await page.goBack();
      await page.goBack();
      assert.ok(await index.evaluate(el => el === document.activeElement));
      await page.keyboard.press("Tab");
      assert.ok(await start.evaluate(el => el === document.activeElement));
    }
    if (path === "/harness") {
      await page.getByRole("tab", { name: "Two machines", exact: true }).click();
      await fits(page);
      await start.click();
      const landing = await page.locator("#forges").innerText();
      assert.match(landing, /--no-merge/);
      assert.match(landing, /--merge/);
      assert.match(landing, /Bitbucket Cloud and CodeCommit/);
      assert.match(landing, /SRHT_TOKEN or SOURCEHUT_TOKEN/);
      assert.match(landing, /GITLAB_TOKEN or GL_TOKEN/);
      assert.match(landing, /AZURE_DEVOPS_EXT_PAT or AZDO_PAT/);
      assert.doesNotMatch(landing, /hut CLI|BITBUCKET_APP_PASSWORD/);
      const setup = page.getByRole("article").filter({
        has: page.getByRole("heading", { name: "Several machines", exact: true }),
      });
      assert.ok(await setup.evaluate(element => element.getBoundingClientRect().width >= 240), "Setup text is squeezed into a narrow column.");
      await checkpoint(page, "05-cli-phone.png");
    }
    if (path === "/app") {
      await missionAction("Answer with Lantern").click();
      await missionHeading("Answer received. Waiting for fuel.").waitFor();
      await fits(page);
      if (output) {
        const headerBottom = await page.locator(".ui-sticky-header").evaluate(el => el.getBoundingClientRect().bottom);
        const log = mission.locator(".mission-log");
        await log.evaluate((el, inset) => scrollTo({ top: scrollY + el.getBoundingClientRect().top - inset - 6, behavior: "instant" }), headerBottom);
        for (const name of ["Advance 36 hours", "Grant 300 fuel"]) {
          assert.ok(await missionAction(name).evaluate(el => {
            const rect = el.getBoundingClientRect();
            return rect.top >= 0 && rect.bottom <= innerHeight;
          }), `The phone checkpoint must show the ${name} action.`);
        }
        await page.screenshot({ path: join(output, "06-mission-phone.png"), animations: "disabled" });
      }
      await missionAction("Advance 36 hours").click();
      await missionHeading("Back at work on the guide").waitFor();
      await missionAction("Replay the example").click();
      await missionAction("Answer with Lantern").click();
      await missionAction("Grant 300 fuel").click();
      await missionHeading("Back at work with a fuel grant").waitFor();
      await fits(page);
      assert.match(await mission.innerText(), /−100 \+ 300 granted − 200 reserved/);
      await page.getByRole("tab", { name: "A routing plugin", exact: true }).click();
      await fits(page);
      await checkpoint(page, "06-mac-app-phone.png");
    }
    if (path === "/") {
      await demo.getByRole("button", { name: "Dispatch", exact: true }).click();
      await fits(page);
      await checkpoint(page, "07-home-phone.png");
    }
    if (path === "/browser") {
      const config = page.locator("td code").filter({ hasText: "mcp-config --agent claude" });
      assert.equal(await config.locator(".shell-option").textContent(), "--agent");
      assert.ok(await config.locator(".shell-option").evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length === 1 && range.getBoundingClientRect().width > 0;
      }));
      for (const [label] of browserSteps) {
        await browserTabs.getByRole("tab", { name: label, exact: true }).click();
        await fits(page);
      }
      await browserTabs.getByRole("tab", { name: "Open a tab", exact: true }).click();
      await clickHandoff("Continue");
      await example.getByRole("heading", { name: "Two-step verification" }).waitFor();
      await fits(page);
      assert.ok(await example.locator(".fh-auth-origin").evaluate(el => {
        const range = document.createRange();
        range.setStart(el.firstChild, 0);
        range.setEnd(el.firstChild, "Authenticator".length);
        return range.getClientRects().length === 1;
      }), "The Authenticator name must fit on one line.");
      if (output) await example.screenshot({ path: join(output, "08-handoff-phone.png"), animations: "disabled", style: ".ui-sticky-header-rail { visibility: hidden }" });
      await checkpoint(page, "08-browser-phone.png");
      await action("Start teaching").click();
      await action("Staging").click();
      await fits(page);
      await workflowCheckpoint("08-workflow-phone.png");
    }
  }
  assert.deepEqual(errors, [], "Uncaught page errors.");
  console.log("Home, CLI, Mac app, browser, compare and download passed on desktop and a 320px phone; Mission question, fuel wait, return, docs and unknown-route recovery passed.");
} finally {
  await owned.close();
}
