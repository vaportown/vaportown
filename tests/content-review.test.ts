// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

// Runs after the verified CLI is installed in the static site job.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { jointReview } from "../scripts/content-batch.mjs";
import { readReferenceConfig } from "../scripts/content-binary.mjs";
import { inventory, passages } from "../scripts/content-review.mjs";
import { hasOldLicenseHeader } from "../scripts/verify-public-repo.mjs";

it("rejects stale first-party SPDX headers without changing vendor or product terms", () => {
  const owner = "Copyright 2026 XTE Industries LLC";
  const stale = "SPDX-License-Identifier: FSL-1.1-MIT";
  for (const text of [`// ${owner}\n// ${stale}`, `#!/usr/bin/env python3\n# ${owner}\n# ${stale}`, `/* ${owner}. ${stale} */`]) {
    assert.ok(hasOldLicenseHeader(text));
  }
  assert.ok(!hasOldLicenseHeader(`// ${owner}\n// SPDX-License-Identifier: MIT\nconst browser = 'FSL-1.1-MIT';`));
  assert.ok(!hasOldLicenseHeader(`// Copyright 2026 Example\n// ${stale}`));
});

it("accepts open source Vapor and flags the former license on the home page", () => {
  assert.doesNotThrow(() => passages("index.html", "<p>Vapor is open source.</p>"));
  assert.throws(() => passages("index.html", "<p>Vapor is source available under FSL-1.1-MIT.</p>"), /license/);
  assert.doesNotThrow(() => passages("browser.html", "<p>Vapor Browser uses FSL-1.1-MIT.</p>"));
});

it("keeps the probe in the guide runnable", () => {
  const guide = readFileSync("docs/engineering/content-review.md", "utf8");
  const sample = guide.match(/^npm run --silent content:review -- probe (\S+) --stdin --json <<'JSON'\n(.+)\nJSON$/m);
  assert.ok(sample?.[1] && sample[2]);
  const result = JSON.parse(execFileSync("cumulus", ["probe", sample[1], "--stdin", "--json"], { encoding: "utf8", input: sample[2] }));
  assert.deepEqual(result.affected, ["music.tempo"]);
});

it("checks the original registry before a published lookup can discard a URL or version", () => {
  const dir = mkdtempSync(join(tmpdir(), "published-registry-"));
  try {
    const file = join(dir, "cumulus.json");
    const url = '"url":"https://example.org/linux"';
    const config = JSON.stringify({
      version: 1, documents: ["README.md"], claims: { release: {
        statement: "Linux is supported.", review: "Read the list of platforms.",
        sources: [{ path: "targets.json", url: "https://example.org/linux" }],
      } },
    });
    const check = (raw: string) => {
      writeFileSync(file, raw);
      return readReferenceConfig("cumulus", file);
    };
    assert.deepEqual(check(config), JSON.parse(config));
    for (const key of ["url", "\\u0075rl"]) {
      const changed = config.replace(url, `"${key}":"https://example.org/old",${url}`);
      assert.deepEqual(JSON.parse(changed), JSON.parse(config));
      assert.throws(() => check(changed), /duplicate JSON key/);
    }
    for (const invalid of ['"version":2', '"version":null', '"version":1,"unknown":true']) {
      assert.throws(() => check(config.replace('"version":1', invalid)), /cumulus\.json/);
    }
    assert.deepEqual(check(config), JSON.parse(config));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("shares an observation only when both original reviews accept it", () => {
  const source = mkdtempSync(join(tmpdir(), "source-"));
  const pages = mkdtempSync(join(tmpdir(), "pages-"));
  const dirs = [source, pages];
  const submit = (...args: string[]) => {
    const dir = jointReview("cumulus", source, pages, {}, args);
    dirs.push(dir);
    return dir;
  };
  const read = (dir: string, name: string) => readFileSync(join(dir, name), "utf8");
  const write = (dir: string, name: string, text: string) => writeFileSync(join(dir, name), text);
  const next = (dir: string) => submit("record-batch", dir);
  try {
    const claim = { statement: "Local only", review: "Check the scope", maxAgeDays: 90 };
    for (const dir of [source, pages]) {
      write(dir, "cumulus.json", JSON.stringify({
        version: 1, documents: ["guide.md"], claims: { limits: claim, pending: claim },
      }));
      write(dir, "cumulus.reviews.json", "{}");
      write(dir, "guide.md", "<!-- claim[limits] -->\nLocal only" + (dir === pages ? "." : "") +
        "\n\n<!-- claim[pending] -->\nRead the manual.\n");
    }
    const dir = submit("prepare");
    const batch = JSON.parse(read(dir, "decisions.json"));
    assert.deepEqual(Object.keys(batch.decisions), ["limits", "pending"]);
    assert.equal(batch.decisions.limits.assessment, null);
    assert.throws(() => next(dir), /assessment/);
    delete batch.decisions.pending;
    const evidence = 'Local on both pages. Café. "fingerprint": "' + batch.decisions.limits.fingerprint + '"';
    Object.assign(batch.decisions.limits, { assessment: "supported", evidence });
    const raw = JSON.stringify(batch);
    write(dir, "decisions.json", raw.replace('"evidence":', '"evidence":"other","evidence":'));
    assert.throws(() => next(dir), /duplicate JSON key/);
    const invalid = Buffer.from(raw);
    invalid[invalid.indexOf("é")] = 0xff;
    writeFileSync(join(dir, "decisions.json"), invalid);
    assert.throws(() => next(dir), /utf-8/i);
    write(dir, "decisions.json", raw);
    const out = next(dir);
    const a = JSON.parse(read(out, "source.next.json"));
    const b = JSON.parse(read(out, "public.next.json"));
    assert.notEqual(a.limits.fingerprint, b.limits.fingerprint);
    for (const ledger of [a, b]) {
      assert.deepEqual(Object.keys(ledger), ["limits"]);
      assert.equal(ledger.limits.evidence, evidence);
    }

    for (const root of [source, pages]) {
      const original = read(root, "guide.md");
      write(root, "guide.md", original.replace("Local only", "Available everywhere"));
      assert.throws(() => next(dir), /fingerprint|changed/);
      const fresh = submit("prepare");
      const mixed = JSON.parse(read(fresh, "decisions.json"));
      write(fresh, "decisions.json", raw);
      assert.throws(() => next(fresh), /fingerprint|changed/);
      mixed.decisions = { limits: batch.decisions.limits };
      write(fresh, "decisions.json", JSON.stringify(mixed, null, 2));
      assert.throws(() => next(fresh), /fingerprint|changed/);
      write(root, "guide.md", original);
      assert.equal(read(root, "cumulus.reviews.json"), "{}");
      write(root, "cumulus.reviews.json", JSON.stringify(root === pages ? b : a));
      assert.throws(() => next(dir), /stored reviews changed/);
      const updated = submit("prepare");
      const remaining = JSON.parse(read(updated, "decisions.json"));
      write(updated, "decisions.json", raw);
      assert.throws(() => next(updated), /stored reviews changed/);
      assert.deepEqual(Object.keys(remaining.decisions), ["pending"]);
      write(root, "cumulus.reviews.json", "{}");
    }
    const row = batch.decisions.limits;
    const single = raw.replace(row.fingerprint, row.fingerprint.split(":")[0]);
    write(dir, "decisions.json", single);
    assert.throws(() => next(dir), /both fingerprints/);
    write(dir, "decisions.json", raw.replace('"base":', '"b\\u0061se":"duplicate","base":'));
    assert.throws(() => next(dir), /duplicate JSON key/);
    write(dir, "decisions.json", raw);
    const retry = JSON.parse(read(next(dir), "public.next.json"));
    assert.equal(retry.limits.fingerprint, b.limits.fingerprint);
    assert.equal(retry.limits.evidence, evidence);
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
});

it("binds a review to the whole published passage while ignoring unrelated metadata", () => {
  const root = mkdtempSync(join(tmpdir(), "published-reviews-"));
  try {
    const write = (file: string, text: string) => writeFileSync(join(root, file), text);
    write("sitemap.xml", "<urlset><loc>https://vapor.town/</loc></urlset>");
    write("index.html", "<p>Vapor can switch harnesses.</p>");
    write("index.md", "Vapor can switch harnesses.");
    const config = { claims: { rotation: {
      statement: "Switching is conditional", review: "Check readiness",
      mentions: ["can switch harnesses"], maxAgeDays: 180,
    } } };
    let reviews = "{}";
    const scan = (cwd: string) => {
      const run = (...args: string[]) => execFileSync("cumulus", args, { cwd, encoding: "utf8" });
      writeFileSync(join(cwd, "cumulus.reviews.json"), reviews);
      const result = JSON.parse(run("scan", "--json"));
      if (reviews === "{}") reviews = run("record", "rotation", "supported", "--evidence", "Both copies say can switch.");
      return result;
    };
    const verify = () => inventory(root, join(root, "index"), config, scan);
    assert.throws(verify, /first review due/);
    assert.equal(verify().watched, 2);
    write("index.html", "<title>Another heading</title><p>Vapor can switch harnesses.</p>");
    assert.equal(verify().watched, 2);
    write("index.html", "<p>Vapor can switch harnesses every time.</p>");
    assert.throws(verify, /evidence inputs changed/);
    write("index.html", "<p>Vapor can switch harnesses.</p>");
    write("index.md", "Vapor can switch harnesses every time.");
    assert.throws(verify, /evidence inputs changed/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
