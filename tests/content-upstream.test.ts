// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Runs after the verified CLI is installed in the static site job.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { jointReview } from "../scripts/content-batch.mjs";
import { compare, inspect } from "../scripts/content-upstream.mjs";
import { registry, sourceRepos } from "../scripts/content-pins.mjs";
import { inventory } from "../scripts/content-review.mjs";
import { readReferenceConfig } from "../scripts/content-binary.mjs";
import { inspectBuild } from "../scripts/content-links.mjs";

it("keeps the local probe in the guide and CLI help runnable", () => {
  const guide = readFileSync("docs/engineering/content-review.md", "utf8");
  const sample = guide.match(/^(npm run --silent content:review -- probe (\S+) --stdin --json) <<'JSON'\n(.+)\nJSON$/m);
  assert.ok(sample?.[1] && sample[2] && sample[3]);
  assert.match(sample[2], /^apps\/web\/src\/[\w-]+\/[\w-]+\.tsx?$/);
  assert.ok(readFileSync("scripts/content-review.mjs", "utf8").includes(sample[1]));
  const result = JSON.parse(execFileSync("cumulus", ["probe", sample[2], "--stdin", "--json"], {
    encoding: "utf8", input: sample[3],
  }));
  assert.deepEqual(result.affected, ["mac.install"]);
  assert.deepEqual(result.broken, []);
});

it("can plan every release from the source registry alone", () => {
  const dir = mkdtempSync(join(tmpdir(), "registry-only-"));
  try {
    writeFileSync(join(dir, "cumulus.json"), JSON.stringify(registry));
    for (const alias of Object.keys(sourceRepos)) {
      const plan = JSON.parse(execFileSync("cumulus", ["references", "--in", alias, "--registry-only", "--json"], {
        cwd: dir, encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
      }));
      const reached = new Set<string>();
      assert.ok(plan.length > 0, alias);
      for (const { id, direct, via, occurrences } of plan) {
        assert.equal(occurrences, null);
        assert.ok(!reached.has(id));
        assert.ok(direct.length || via.length);
        for (const parent of via) assert.ok(reached.has(parent), parent);
        for (const hit of direct) assert.equal(hit.repository, alias);
        reached.add(id);
      }
      for (const [id, claim] of Object.entries(registry.claims) as [string, {
        sources?: { repository?: string }[], dependsOn?: string[],
      }][]) {
        const expected = claim.sources?.some(s => s.repository === alias) ||
          claim.dependsOn?.some(parent => reached.has(parent));
        assert.equal(reached.has(id), Boolean(expected), alias + " " + id);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("matches the native published lookup in both editions of the crawler tool", async () => {
  const url = "https://developers.openai.com/api/docs/bots";
  const route = "/tools/llms-txt-and-ai-crawler-validator";
  const cli = JSON.parse(execFileSync("cumulus", ["references", url, "--json"], {
    cwd: join(import.meta.dirname, "../apps/web/dist/cumulus"), encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  }));
  const scan = await inspectBuild("cumulus", { route, url: url + "#agent" });
  assert.equal(scan.resources, 1);
  const [group] = scan.groups;
  const ids = (rows: { id: string }[]) => rows.map(row => row.id).sort();
  assert.deepEqual(group.direct.toSorted(), ids(cli.filter((c: { direct: unknown[] }) => c.direct.length)));
  assert.deepEqual(group.inherited.toSorted(), ids(cli.filter((c: { direct: unknown[] }) => !c.direct.length)));
  assert.deepEqual([...new Set(group.links.map((l: { document: string }) => l.document))].sort(),
    [route.slice(1) + ".md", route.slice(1) + "/index.html"]);
  for (const link of group.links) {
    const here = cli.filter((row: { occurrences: { path: string }[] }) =>
      row.occurrences.some(o => o.path === link.document + ".txt"));
    assert.equal(link.match, "here");
    assert.deepEqual(link.here.toSorted(), ids(here));
    assert.ok(link.here.includes("tools.crawler.agents"));
  }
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

it("leaves a guide alone when a new commit changes only unshared text", async () => {
  const alias = "browser-guide";
  const start = [
    "## Install", "### Ask your agent", "```text",
    "Use https://github.com/vaportown/vapor-browser. Check the version.", "```",
  ].join("\n");
  const latest = () => ({ commit: "f".repeat(40) });
  const check = (next: string) => inspect(alias, latest, (name: string, pin: unknown, candidate: unknown) =>
    compare(name, pin, candidate, {
      build: "absent-build",
      open: async (path: string) => {
        const file = join(path, "README.md");
        writeFileSync(file, start);
        return { path, select: async () => { writeFileSync(file, next); } };
      },
    }));
  for (const text of [start, start + "\n\n## Credits\n\nThanks."]) {
    const result = await check(text);
    assert.equal(result.status, "unchanged");
    assert.deepEqual(result.release, latest());
  }
  // A shared edit must reach the full comparison even when no build is available.
  const edit = await check(start.replace("Check the version.", "Install a second copy."));
  assert.equal(edit.status, "unavailable");
  assert.match(edit.error, /npm run build/);
  const broken = await check(start.replace("### Ask your agent", "### Prompt"));
  assert.equal(broken.status, "unavailable");
  assert.match(broken.error, /Ask your agent/);
});

it("keeps version leads for unrelated edits and follows a changed selector to published passages", async () => {
  const root = mkdtempSync(join(tmpdir(), "upstream-replay-"));
  try {
    const write = (file: string, text: string) => writeFileSync(join(root, file), text);
    write("sitemap.xml", "<urlset><loc>https://vapor.town/</loc></urlset>");
    write("index.html", "<p>Run trail.</p><p>Review usage.</p>");
    write("index.md", "Run trail.\n\nVapor Trail 1.2.3 is the example version.\n");
    const git = (...args: string[]) => execFileSync("git", args, {
      cwd: root, encoding: "utf8", stdio: "pipe",
      env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: "1" },
    }).trim();
    git("init", "--quiet", "--template=");
    const release = (tag: string, enabled: boolean, color: number) => {
      // The color edit also moves the enabled line without changing its value.
      write("settings.json", (color ? "\n" : "") + JSON.stringify({ enabled, color }, null, 2));
      git("add", "settings.json");
      git("-c", "user.name=Test", "-c", "user.email=test@example.org", "commit", "-qm", tag);
      return { tag, commit: git("rev-parse", "HEAD") };
    };
    const [color] = fc.sample(fc.integer({ min: 1 }), { seed: 20261212, numRuns: 1 });
    const base = release("v1.2.3", true, 0);
    const control = release("v1.2.4", true, color);
    const changed = release("v1.2.5", false, color);
    git("rm", "-q", "settings.json");
    git("-c", "user.name=Test", "-c", "user.email=test@example.org", "commit", "-qm", "Remove settings");
    const removed = { tag: "v1.2.6", commit: git("rev-parse", "HEAD") };
    const open = async () => {
      const select = ({ commit }: { commit: string }) => git("checkout", "--quiet", "--detach", commit);
      select(base);
      return { path: root, select };
    };
    // Feed the native reader the same bytes the site would read. Invalid
    // aliases or duplicate keys must fail before opening a source checkout.
    const fixture = (name: string, claims: object) => {
      const file = name + ".json";
      write(file, JSON.stringify({ version: 1, documents: ["unbuilt.md"], claims }));
      return join(root, file);
    };
    const config = { claims: {
      flag: { statement: "Enabled", review: "Read settings", mentions: ["Run trail."],
        sources: [{ repository: "trail", path: "settings.json", pointer: "/enabled" }] },
      child: { statement: "Usage", review: "Read the guide", dependsOn: ["flag"], mentions: ["Review usage."] },
    } };
    const options = { registryFile: fixture("base", config.claims), build: root, open, routes: { flag: ["index.md"], child: ["index.html"] } };
    let opens = 0;
    const guard = { ...options, open: async () => { opens++; return open(); } };
    await assert.rejects(compare("trail", base, control, {
      ...guard, build: join(root, "unbuilt"),
    }), /references --in trail --registry-only/);
    write("duplicate.json", '{"version":1,"version":1,"documents":[],"claims":{}}');
    await assert.rejects(compare("trail", base, control, {
      ...guard, registryFile: join(root, "duplicate.json"),
    }), /duplicate JSON key/);
    await assert.rejects(compare("browser-guide", base, control, {
      ...guard, registryFile: join(root, "duplicate.json"),
    }), /duplicate JSON key/);
    await assert.rejects(compare("browser-guide", base, control, guard), /No registered sources for browser-guide/);
    await assert.rejects(compare("vapor", base, control, guard), /No registered sources for vapor/);
    assert.equal(opens, 0);
    const quiet = await compare("trail", base, control, options);
    assert.deepEqual(quiet, { claims: [], versionLeads: [
      { document: "index.md", extractedLine: 3, pinned: true, kind: "mention", scope: "current" },
    ] });
    const impact = await compare("trail", base, changed, options);
    assert.deepEqual(impact.sources, [{
      repository: "trail", path: "settings.json", kind: "pointer", changed: true, uses: { flag: [0] },
    }]);
    const two = { ...config.claims, export: { ...config.claims.flag, sources: [
      { path: "settings.json", repository: "trail", pointer: "/color" },
      { pointer: "/enabled", repository: "trail", path: "settings.json" },
    ] } };
    const joint = await compare("trail", base, changed, {
      ...options, registryFile: fixture("shared", two), routes: { ...options.routes, export: ["index.md"] },
    });
    assert.deepEqual(joint.sources, [
      { ...impact.sources[0], uses: { flag: [0], export: [1] } },
      { ...impact.sources[0], uses: { export: [0] } },
    ]);
    assert.deepEqual(joint.claims.map(c => c.id).sort(), ["child", "export", "flag"]);
    assert.deepEqual(impact.claims.map((c) => [c.id, c.reasons]), [
      ["flag", ["settings.json changed"]], ["child", ["review flag"]],
    ]);
    assert.deepEqual(impact.claims[0].passages, [
      { document: "index.html", extractedLine: 1 }, { document: "index.md", extractedLine: 1 },
    ]);
    assert.deepEqual(impact.claims[1].passages, [{ document: "index.html", extractedLine: 2 }]);
    const debt = {
      ...config.claims,
      due: { ...config.claims.flag, maxAgeDays: 7,
        sources: [{ repository: "trail", path: "settings.json", contains: "enabled" }] },
    };
    const withDebt = {
      ...options, routes: { ...options.routes, due: ["index.html"] }, registryFile: fixture("debt", debt),
    };
    const same = await compare("trail", base, control, withDebt);
    assert.deepEqual(same, { ...quiet, pending: ["due"] });
    const delta = await compare("trail", base, changed, withDebt);
    assert.deepEqual(delta, { ...impact, pending: ["due"] });
    const broken = await compare("trail", base, removed, withDebt);
    assert.deepEqual(broken.claims.map((c) => c.id).sort(), ["child", "due", "flag"]);
    assert.equal(broken.claims.find((c) => c.id === "due")?.status, "failed");
    await assert.rejects(compare("trail", base, control, {
      ...withDebt, registryFile: fixture("missing", {
        ...debt, due: { ...debt.due, sources: [{ repository: "trail", path: "settings.json", contains: "missing" }] },
      }),
    }), /expected text absent/);
    const failed = await compare("trail", base, removed, options);
    assert.equal(failed.claims[0].status, "failed");
    assert.deepEqual(failed.claims.map((c) => c.passages), impact.claims.map((c) => c.passages));

    const url = "https://github.com/vaportown/vapor/blob/v1.2.3/settings.json#L2";
    write("index.md", "Read the [setting](" + url + ").\n");
    const numbered = {
      build: root, open, routes: { flag: ["index.md"] },
      registryFile: fixture("numbered", { flag: {
        ...config.claims.flag, mentions: ["Read the"],
        sources: [{ repository: "vapor", path: "settings.json", line: '"enabled": true,', url }],
      } }),
    };
    const moved = await compare("vapor", base, control, numbered);
    assert.deepEqual(moved.claims, []);
    assert.deepEqual(moved.citations, [{
      id: "flag", url, status: "moved", fragment: "#L3", passages: [{ document: "index.md", extractedLine: 1 }],
      suggestedUrl: "https://github.com/vaportown/vapor/blob/v1.2.4/settings.json#L3",
    }]);
    const edited = await compare("vapor", base, changed, numbered);
    assert.equal(edited.claims[0].status, "failed");
    assert.equal(edited.citations[0].status, "changed");
    assert.ok(!Object.hasOwn(edited.citations[0], "suggestedUrl"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
