// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { SITE, deploymentNews, fingerprint } from "../../scripts/indexnow.mjs";

const hub = SITE + "/news";
const sha = "f".repeat(40);
const production = {
  kind: "vaportown-deploy-receipt", appOrigin: SITE, status: "ok", sourceSha: sha,
  health: { url: SITE + "/api/health", status: 200, service: "vaportown", commitSha: sha,
    authMode: "live", emailBindingReady: true },
};

it("accepts only successful production receipts for the same healthy build and canonical News inventory", () => {
  fc.assert(fc.property(fc.string(), fc.stringMatching(/^[a-z][a-z0-9]{0,32}$/), (copy, slug) => {
    const hash = fingerprint(copy);
    const url = hub + "/" + slug;
    const pages = { [hub]: hash, [url]: hash };
    const news = { archiveSha256: hash, pages };
    const receipt = { ...production, news };
    assert.deepEqual(deploymentNews(receipt), news);
    for (const patch of [
      { kind: "other" }, { appOrigin: SITE + ".invalid" }, { status: "failed" }, { sourceSha: "e".repeat(40) },
      { health: null }, { health: { ...production.health, status: 503 } },
      { health: { ...production.health, authMode: "dev" } }, { health: { ...production.health, emailBindingReady: false } },
      { news: null }, { news: { ...news, archiveSha256: hash.slice(1) } }, { news: { ...news, pages: { [url]: hash } } },
    ]) assert.throws(() => deploymentNews({ ...receipt, ...patch }), /News/);
    for (const foreign of [url + ".md", url + "/other", url + "?query", SITE + ".invalid/news", hub + "/.." + copy]) {
      assert.throws(() => deploymentNews({ ...receipt, news: { ...news, pages: { ...pages, [foreign]: hash } } }), /News/);
    }
    assert.throws(() => deploymentNews({ ...receipt, news: { ...news, pages: { ...pages, [url]: [hash] } } }), /News/);
  }));
});
