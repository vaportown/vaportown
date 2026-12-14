// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";

// The signed fixtures come from two different editions of the Music desk.
const local = { path: "/music/v1.ATEAAAAEAAAEJMhyzgAgfgx0AiDeaJkB.yoWSDc52dZLK_QUbVQRQQWyUMT8a7WnWC7CzYXX2Tkk", title: "Local", at: 200 };
const incoming = { path: "/music/v18.EggAAAAEBCsAAAAAAAAABAQrJAQrx_wcAAECASQEK1mJEQAfAAIkBCuz3zMAEQAMJAQrKCJXAAUAAyQEK6IdKAADAws.tNzNfl0s9zcvSxYgKGF1bH4mbxeKv_1CLvXLUhWa1j0", title: "Incoming", at: 400 };

async function library(page) {
  return page.evaluate(async () => {
    const read = request => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await read(indexedDB.open("musicbox-listening-history"));
    try {
      const tables = ["revisions", "pieces"];
      const tx = db.transaction(tables);
      const rows = await Promise.all(tables.map(name => read(tx.objectStore(name).getAll())));
      const scores = list => list.map(({ path, title, at }) => ({
        path: path.replace("/musicbox/", "/music/"), title, at,
      })).sort((a, b) => a.at - b.at);
      const guides = ["blend", "density", "atmosphere", "harmony"].map(id =>
        localStorage.getItem("musicbox.guide." + id));
      return { revisions: scores(rows[0]), pieces: scores(rows[1]), guides };
    } finally {
      db.close();
    }
  });
}

// Use a fresh context. File selection must leave the library alone until confirmation.
export async function verifyMusicTransfer(page, origin) {
  await page.goto(origin + "/music/transfer");
  const file = page.locator("#file");
  const form = page.locator("#confirmation");
  const choose = (revisions, guides) => file.setInputFiles({
    name: "history.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: "vapor-music-listening-history", version: 1, revisions, guides })),
  });
  let previous;
  async function apply(revisions, guides, mode, expected, settings) {
    await choose(revisions, guides);
    await form.waitFor();
    assert.ok(await form.locator('input[name="guides"][value="missing"]').isChecked(), "Default to filling empty guides.");
    if (previous) assert.deepEqual(await library(page), previous);
    if (mode !== "missing") await form.locator('input[value="' + mode + '"]').check();
    await form.getByRole("button").click();
    await page.locator("#open").waitFor();
    previous = { revisions: expected, pieces: expected, guides: settings };
    assert.deepEqual(await library(page), previous, mode);
  }

  const requests = [];
  const block = route => {
    const request = route.request();
    if (request.method() === "GET" && request.url() === origin + "/favicon.svg") return route.fallback();
    requests.push(request.resourceType());
    return route.abort();
  };
  await page.route("**/*", block);
  try {
    await apply([local], { blend: 3, atmosphere: 4 }, "missing", [local], ["3", null, "4", null]);
    await choose([incoming, { ...local, path: local.path.slice(0, -1) + "A" }], { blend: 1 });
    await page.getByRole("status").filter({ hasText: /invalid signature/i }).waitFor();
    assert.equal(await form.isVisible(), false);
    assert.deepEqual(await library(page), previous);

    const later = { ...local, title: "Later", at: 500 };
    const guides = { blend: 1, density: 2 };
    await apply([later, incoming], guides, "missing", [local, incoming], ["3", "2", "4", null]);
    await apply([incoming], guides, "replace", [local, incoming], ["1", "2", "4", null]);
    const earlier = { ...incoming, at: 300 };
    await apply([earlier], { blend: 4, harmony: 2 }, "none", [local, earlier], ["1", "2", "4", null]);
    assert.deepEqual(requests, []);
  } finally {
    await page.unroute("**/*", block);
  }
}
