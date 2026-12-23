// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";

// The static text of a page and its interactive version share headings and links.
// Wait for that text to leave before measuring controls or counting cards.
export async function openInteractivePage(page, url) {
  const response = await page.goto(url);
  await page.locator("[data-static]").waitFor({ state: "detached" });
  return response;
}

// Check actual line fragments. A perfectly contained table can split
// "Monthly", "$2,076", or "99.4%" across two lines in the same cell.
function tableFailures(tables) {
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
  await assertReadableTables(page.locator("main table.vn-table"), label);
}
