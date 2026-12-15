// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { inspectPage } from "@vaportown/vlint";

// The initial article and its interactive version share headings and links.
// Wait for that article to leave before measuring controls or counting cards.
export async function openInteractivePage(page, url) {
  const response = await page.goto(url);
  await page.locator("main[data-prerendered-route]").waitFor({ state: "detached" });
  return response;
}

// This runs in the browser. Measure every visible text node, including text whose
// ink is indistinguishable from its background; painted-delta checks can miss it.
export function overlayTextProblems(root) {
  const rgba = value => {
    const parts = value.match(/[\d.]+/g)?.map(Number);
    if (!parts || parts.length < 3) throw new Error(`Unsupported CSS color: ${value}`);
    // Chromium serializes color-mix(in srgb, ...) channels on a 0 to 1 scale.
    const scale = value.startsWith("color(srgb ") ? 255 : 1;
    return [parts[0] * scale, parts[1] * scale, parts[2] * scale, parts[3] ?? 1];
  };
  const over = (ink, paper) => [
    ...ink.slice(0, 3).map((value, index) => value * ink[3] + paper[index] * (1 - ink[3])),
    1,
  ];
  const luminance = color => color.slice(0, 3).map(value => {
    const unit = value / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const problems = [];
  let checked = 0;
  let minimum = 21;

  function inspect(element, text, bounds, pseudo) {
    if (!text.trim() || element.closest('[aria-hidden="true"], .ui-sr-only, script, style')) return;
    let visible = { left: Math.max(0, bounds.left), top: Math.max(0, bounds.top),
      right: Math.min(innerWidth, bounds.right), bottom: Math.min(innerHeight, bounds.bottom) };
    const ancestry = [];
    for (let parent = element; parent; parent = parent.parentElement) {
      ancestry.unshift(parent);
      const style = getComputedStyle(parent);
      if (style.display === "none" || style.visibility !== "visible" || Number(style.opacity) === 0) return;
      if (/(auto|scroll|hidden|clip)/.test(`${style.overflowX} ${style.overflowY}`)) {
        const clip = parent.getBoundingClientRect();
        visible = { left: Math.max(visible.left, clip.left), top: Math.max(visible.top, clip.top),
          right: Math.min(visible.right, clip.right), bottom: Math.min(visible.bottom, clip.bottom) };
      }
    }
    if (visible.right - visible.left < 2 || visible.bottom - visible.top < 2) return;
    let background = [255, 255, 255, 1];
    let opacity = 1;
    for (const parent of ancestry) {
      const style = getComputedStyle(parent);
      opacity *= Number(style.opacity);
      const color = rgba(style.backgroundColor);
      background = over([color[0], color[1], color[2], color[3] * opacity], background);
    }
    const style = getComputedStyle(element, pseudo);
    const color = rgba(style.color);
    const foreground = over([color[0], color[1], color[2], color[3] * opacity], background);
    const a = luminance(foreground);
    const b = luminance(background);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large = parseFloat(style.fontSize) >= 24 ||
      (parseFloat(style.fontSize) >= 18.66 && parseInt(style.fontWeight, 10) >= 700);
    const needs = large ? 3 : 4.5;
    checked += 1;
    minimum = Math.min(minimum, ratio);
    if (ratio + 0.01 < needs) problems.push({ text: text.trim(), ratio: +ratio.toFixed(2), needs,
      foreground: foreground.slice(0, 3), background: background.slice(0, 3) });
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const bounds of range.getClientRects()) inspect(parent, node.textContent ?? "", bounds);
  }
  for (const input of root.querySelectorAll("input, textarea")) {
    inspect(input, input.value || input.placeholder || "", input.getBoundingClientRect(),
      input.value ? undefined : "::placeholder");
  }
  return { checked, minimum: +minimum.toFixed(2), problems };
}

export async function assertReadableOverlay(locator) {
  const result = await locator.evaluate(overlayTextProblems);
  assert.ok(result.checked > 0, "Overlay has no visible text to verify.");
  assert.deepEqual(result.problems, [], "Visible overlay text fails WCAG AA contrast.");
  return result;
}

export async function assertVerticalAlignment(page, scope = null) {
  await page.evaluate(() => document.fonts.ready);
  const inspection = await page.evaluate(inspectPage, {
    scope,
    touch: false,
    tapTarget: 24,
    scroll: false,
    scripts: false,
  });
  const offCenter = inspection.findings.filter(finding => finding.kind === "off-center");
  if (offCenter.length) assert.fail(offCenter.map(finding => finding.message).join("\n"));
  return offCenter;
}

// A jump must clear the site header even if collapsing the list shifts the target.
export async function checkOutline(page, at = 1) {
  const outline = page.getByRole("navigation", { name: "On this page" });
  const toggle = outline.getByRole("button", { name: "On this page" });
  const compact = await toggle.isVisible();
  assert.equal(await outline.getByRole("link").first().isVisible(), !compact);
  if (compact) {
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    await toggle.press("Enter");
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    await page.keyboard.press("Tab");
    const first = outline.getByRole("link").first();
    assert.ok(await first.evaluate(el => el === document.activeElement), "Tab skipped the first outline link.");
    await page.keyboard.press("Escape");
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    assert.ok(await toggle.evaluate(el => document.activeElement === el));
    await toggle.click();
  }
  const section = outline.getByRole("link").nth(at);
  const fragment = await section.getAttribute("href");
  await section.press("Enter");
  await page.waitForURL(url => url.hash === fragment);
  await page.waitForFunction(hash =>
    document.querySelector(".page-outline a[aria-current=location]")?.hash === hash, fragment);
  if (compact) assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  else await assertViewport(page, section);
  const { top, clamped } = await page.locator(fragment).evaluate(el => ({
    top: el.getBoundingClientRect().top,
    clamped: Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight,
  }));
  const limit = clamped ? page.viewportSize().height - 1 : 120;
  assert.ok(top >= 72 && top <= limit, fragment + " opened " + top + "px from the top");
}

// A page can fit horizontally while a long index pushes its title several screens down.
export async function assertGuide(page, label) {
  await assertSyntaxHighlighting(page, label);
  await assertViewport(page, page.locator(".docs-article h1"));
  const sidebar = page.locator(".docs-sidebar");
  const jump = page.getByRole("link", { name: "All guides", exact: true });
  const stacked = await sidebar.evaluate(node => getComputedStyle(node).position === "static");
  assert.equal(await jump.isVisible(), stacked, label);
  if (stacked) assert.equal(await jump.getAttribute("href"), "#" + await sidebar.getAttribute("id"), label);
}

export async function assertViewport(page, locator) {
  await page.evaluate(() => document.fonts.ready);
  const selector = await locator.evaluate((el, attr) => {
    el.setAttribute(attr, "1");
    return `[${attr}="1"]`;
  }, "data-vlint-viewport-scope");
  try {
    await assertVerticalAlignment(page, selector);
  } finally {
    await locator.evaluate((el, attr) => el.removeAttribute(attr), "data-vlint-viewport-scope").catch(() => {});
  }
  // vlint prints only the start of an assertion. Put the measurement before any details.
  const problems = await locator.evaluate(root => {
    const box = root.getBoundingClientRect();
    const issues = [];
    const name = root.localName + (root.id ? "#" + root.id : "");
    if (!box.width || !box.height || !root.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
      issues.push(`${name} is hidden or has no size.`);
    } else if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) {
      issues.push(`${name} at x=${Math.round(box.x)}, y=${Math.round(box.y)} measures ` +
        `${Math.round(box.width)}×${Math.round(box.height)}px and falls outside the ${innerWidth}×${innerHeight}px viewport.`);
    }
    if (root.scrollWidth > root.clientWidth + 1) {
      const overflowing = Array.from(root.querySelectorAll("*"))
        .filter(element => element.scrollWidth > element.clientWidth + 1)
        .slice(0, 5).map(element => ({
          element: `${element.tagName.toLowerCase()}.${element.className}`,
          text: element.textContent?.trim().slice(0, 120),
          width: element.clientWidth, scrollWidth: element.scrollWidth,
        }));
      issues.push(`${name} overflows by ${root.scrollWidth - root.clientWidth}px. ${JSON.stringify(overflowing)}`);
    }
    const overflow = document.documentElement.scrollWidth - innerWidth;
    if (overflow > 1) issues.push(`Page overflows by ${overflow}px.`);
    return issues;
  });
  if (problems.length) assert.fail(problems.join("\n"));
}

/**
 * Verifies every rendered code block on the current page finished Shiki syntax
 * highlighting cleanly, with no unsupported-language fallbacks, error states,
 * monochrome multi-line code blocks, or raw `<pre>` bypasses.
 */
export async function assertSyntaxHighlighting(page, label = "page") {
  await page.waitForFunction(
    () => document.querySelectorAll('.code-frame[data-highlight-state="loading"]').length === 0,
    undefined,
    { timeout: 10000 },
  );

  const report = await page.evaluate(() => {
    const problems = [];
    const multiColorLangs = new Set([
      "bash", "rust", "toml", "json", "typescript", "tsx", "javascript", "jsx",
      "glsl", "wgsl", "css", "html", "xml", "c", "cpp", "python", "swift",
      "yaml", "sql", "go", "dockerfile", "ini", "makefile",
    ]);

    const frames = Array.from(document.querySelectorAll(".code-frame:not(.term-frame)"));
    for (let i = 0; i < frames.length; i += 1) {
      const frame = frames[i];
      const state = frame.getAttribute("data-highlight-state") ?? "missing";
      const reqLang = frame.getAttribute("data-code-lang") ?? "";
      const resolvedLang = frame.getAttribute("data-code-resolved-lang") ?? "";
      const pre = frame.querySelector("pre.shiki");
      const sample = (pre?.textContent ?? "").trim().slice(0, 72).replace(/\n/g, "\\n");

      if (state === "unsupported" || state === "error" || state === "loading" || state === "missing") {
        problems.push(
          `CodeBlock #${i} (${reqLang || "unknown"}) in invalid highlight state "${state}": "${sample}"`,
        );
        continue;
      }
      if (state === "plain") continue;

      const spans = Array.from(frame.querySelectorAll('pre.shiki span[style*="color"]'));
      if (spans.length === 0) {
        problems.push(
          `CodeBlock #${i} (${reqLang} -> ${resolvedLang}) rendered zero syntax-colored spans: "${sample}"`,
        );
        continue;
      }

      const lines = (pre?.textContent ?? "")
        .split("\n")
        .filter((line) => line.trim().length > 0);
      if (lines.length >= 3 && multiColorLangs.has(resolvedLang)) {
        const distinctColors = new Set(spans.map((span) => getComputedStyle(span).color));
        if (distinctColors.size < 2) {
          problems.push(
            `CodeBlock #${i} (${reqLang} -> ${resolvedLang}) rendered monochrome (${distinctColors.size} color across ${lines.length} lines): "${sample}"`,
          );
        }
      }
    }

    const rawPres = Array.from(document.querySelectorAll("pre")).filter(
      (pre) =>
        !pre.closest(".code-frame") &&
        !pre.classList.contains("term-body") &&
        !pre.classList.contains("sl-code-surface"),
    );
    for (const pre of rawPres) {
      const sample = (pre.textContent ?? "").trim().slice(0, 72).replace(/\n/g, "\\n");
      problems.push(`Raw <pre> outside <CodeBlock> (class="${pre.className}"): "${sample}"`);
    }

    return { frameCount: frames.length, problems };
  });

  assert.deepEqual(
    report.problems,
    [],
    `Syntax highlighting lint failed on ${label}:\n${report.problems.join("\n")}`,
  );
  return report;
}

// Check actual line fragments. A perfectly contained table can split
// "Monthly", "$2,076", or "99.4%" across two lines in the same cell.
export function tableFailures(tables) {
  const failures = [];
  for (const table of tables) {
    if (!table.offsetWidth) continue;
    const wrap = table.parentElement;
    const headings = [...table.querySelectorAll("thead th")].map(h => h.textContent.trim());
    const reason = (message) => failures.push({ headings, message });
    if (wrap.scrollWidth > wrap.clientWidth + 1) reason("Hidden columns or horizontal overflow");
    const stacked = getComputedStyle(table).display !== "table";
    if (!stacked && table.tHead?.offsetHeight > 102) reason("Column headings exceed five lines");
    for (const cell of table.querySelectorAll("th,td")) {
      if (stacked && cell.closest("thead")) continue;
      if (stacked && cell.matches("td") && (cell.dataset.label !== headings[cell.cellIndex] ||
          getComputedStyle(cell, "::before").content === "none")) {
        reason("Missing label for " + headings[cell.cellIndex]);
        break;
      }
      if (!cell.offsetWidth) continue;
      if (cell.scrollWidth > cell.clientWidth + 1) reason("Overflow in " + headings[cell.cellIndex]);
      const nodes = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      const range = new Range();
      for (let text = nodes.nextNode(); text; text = nodes.nextNode()) {
        if (text.parentElement.closest("code,pre,kbd,svg")) continue;
        range.selectNodeContents(text);
        if (range.getClientRects().length < 2) continue;
        for (const m of text.data.matchAll(/\$?\d[\d,]*(?:\.\d+)?[%×x]?|\p{L}{2,}/gu)) {
          // Long identifiers may break when the whole phone is too narrow.
          if (m[0].length > 24 && !m[0].includes("$")) continue;
          range.setStart(text, m.index);
          range.setEnd(text, m.index + m[0].length);
          const rects = range.getClientRects();
          if (rects.length > 1 && rects[rects.length - 1].top - rects[0].top > 2) {
            reason("Split " + m[0] + " in " + headings[cell.cellIndex]);
            break;
          }
        }
      }
    }
  }
  return failures;
}

async function assertReadableTables(tables, label) {
  const gaps = await tables.evaluateAll(tableFailures);
  if (gaps.length) assert.fail(gaps.map(gap => `${gap.message} (${label}).`).join("\n"));
}

export async function assertNoOverflow(page, label) {
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, `${label} overflows by ${overflow}px.`);
  // A scrollable wrapper can hide the deciding column without widening the page.
  await assertReadableTables(page.locator("main table.cmp-table"), label);
}

// spec[verify ui.design.site-and-app]
// Neither document width nor contrast catches a selector stacked above the
// wrong column, a covered date, or a model name clipped inside a button.
export async function assertModelComparison(page) {
  await assertNoOverflow(page, "Model comparison");
  const issues = await page.locator("#comparison").evaluate(root => {
    const failures = [];
    const boxes = selector => [...root.querySelectorAll(selector)].map(node => node.getBoundingClientRect());
    const [first, second] = boxes(".vt-model-picker button");
    if (!first || !second || Math.abs(first.y - second.y) > 1 || first.right > second.left ||
      Math.abs(first.height - second.height) > 1 || second.bottom > innerHeight) {
      failures.push("Both selectors must fit side by side in the first screen.");
    }
    for (const node of root.querySelectorAll(".vt-model-picker button > span, .vt-agents button, .vt-values dd")) {
      if (node.scrollWidth > node.clientWidth + 1) failures.push(node.textContent + " is clipped.");
    }
    const header = boxes(".vt-models-meta time, .vt-models-meta nav, .vt-share button");
    for (const a of header) for (const b of header) {
      if (a !== b && a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom) {
        failures.push("The date, links, and share control overlap.");
      }
    }
    const marks = [...root.querySelectorAll(".vt-agents .vt-mark")].map(node => node.style.background);
    if (marks.join() !== "var(--accent),var(--ok),var(--code-ink-on-light)") {
      failures.push("Agent symbols must use the shared palette.");
    }
    for (const target of root.querySelectorAll(".vt-chart-point")) {
      const rect = target.getBoundingClientRect();
      if (rect.width < 24 || rect.height < 24) failures.push("Small chart target.");
    }
    return failures;
  });
  assert.deepEqual(issues, [], "Comparison layout is unusable.");
}

// A wide viewport can contain a narrow table. Keep the reader’s original
// seven headings in this fixture even if the article uses smaller tables.
export async function assertDenseTable(page) {
  await page.evaluate(() => {
    const headings = ["Plan and workload", "Monthly fee", "Measured weekly API value",
      "30-day API equivalent", "Measured multiple", "SemiAnalysis model", "Cache hit rate"];
    const values = ["Claude Ultra (Opus 5.5 + Fable 5.2 mix)", "$200", "$2,076 to $2,124",
      "$8,898 to $9,101", "44.5x to 45.5x", "$11,726 (58.6x, Opus 5.5)", "96.7%"];
    const root = document.createElement("div");
    root.className = "md-prose";
    root.style.cssText = "position: fixed; top: 110vh; left: 0; max-width: none";
    root.innerHTML = '<div class="md-table-wrap"><table class="cmp-table">' +
      '<thead><tr>' + headings.map(h => `<th scope="col">${h}</th>`).join("") + '</tr></thead>' +
      '<tbody><tr>' + values.map((v, i) => `<td data-label="${headings[i]}">${v}</td>`).join("") +
      '</tr></tbody></table></div>';
    document.body.append(root);
    root.id = "dense-table-test";
  });
  const host = page.locator("#dense-table-test");
  try {
    const target = host.locator("table");
    for (const width of [256, 320, 640, 672, 824, 927, 928, 1048]) {
      await host.evaluate((el, px) => { el.style.width = px + "px"; }, width);
      const layout = await target.evaluate(t => ({
        display: getComputedStyle(t).display,
        visible: [...t.querySelectorAll("td")].filter(cell => cell.offsetWidth > 0).length,
      }));
      assert.deepEqual(layout, { display: width < 928 ? "block" : "table", visible: 7 }, "Width " + width);
      await assertReadableTables(target, `Table at ${width}px`);
    }
    // A split word or price can leave the document width unchanged.
    await target.evaluate(t => {
      for (const node of [t.tHead.rows[0].cells[1], t.tBodies[0].rows[0].cells[2]]) {
        const span = document.createElement("span");
        span.style.cssText = "display:block;width:3ch;overflow-wrap:anywhere";
        span.textContent = node.textContent;
        node.replaceChildren(span);
      }
    });
    await assert.rejects(assertReadableTables(target, "Weekly limits"), {
      message: /^Split Monthly in Monthly fee \(Weekly limits\)\..*Split \$2,076 in Measured weekly API value/s,
    });
  } finally {
    await host.evaluate(root => root.remove());
  }
}
