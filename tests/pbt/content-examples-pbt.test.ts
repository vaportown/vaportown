// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { verifyCitationLabels, verifyCitationLinks, verifySpecComparison, withExampleRepository } from "../../scripts/content-examples.mjs";

it("pairs each guide link with its source even when the same URL appears twice", () => {
  const links = ["/rule", "/validator", "/test"];
  const labels = ["turns-and-summaries.md", "digest.rs:57", "digest.rs:236", "Read the validator", "Read the test"];
  const targets = [...links, links[1], links[2]];
  const web = (i: number, url: string) => `<a href="${url}"><span>${labels[i]}</span></a>`;
  const md = (i: number, url: string) => `[${labels[i]}](${url})`;
  const html = targets.map((url, i) => web(i, url)).join(" ");
  const markdown = links.map((url, i) => md(i, url)).join("\n\n");
  verifyCitationLinks(html + '<a href="/">Home</a>', markdown + "\n\n[Home](/)", links);
  for (const [page, link, urls] of [[html, web, targets], [markdown, md, links]] as const) {
    const verify = (edited: string) => page === html
      ? verifyCitationLinks(edited, markdown, links)
      : verifyCitationLinks(html, edited, links);
    urls.forEach((url, index) => {
      const entry = link(index, url);
      for (const replacement of ["", entry + " " + entry, ...links.filter(u => u !== url).map(u => link(index, u))]) {
        assert.throws(() => verify(page.replace(entry, replacement)));
      }
    });
  }
});

it("requires one visible lookup and guide link in both comparison formats", () => {
  const command = "cumulus spec show trail.identity.one-per-session";
  const label = "Trace the session title rule to a test";
  const url = "https://vapor.town/vapor-spec";
  const block = '<pre><code><span class="line">' + command + "</span></code></pre>";
  const link = '<a href="' + url + '">' + label + "</a>";
  const anchor = "[" + label + "](" + url + ")";
  const md = "```sh\n" + command + "\n```\n\n- " + anchor;
  const html = block + link;
  verifySpecComparison(html + '<a href="/">Home</a>', md + "\n- [Home](/)", command);
  for (const replacement of ["", anchor + "\n- " + anchor, "`" + anchor + "`",
    "<!--\n" + anchor + "\n-->", anchor.replace(url, url + "/wrong")]) {
    assert.throws(() => verifySpecComparison(html, md.replace(anchor, replacement), command));
  }
  for (const replacement of ["", link + link, link.replace(url, url + "/wrong")]) {
    assert.throws(() => verifySpecComparison(block + replacement, md, command));
  }
  for (const attr of ["hidden", 'aria-hidden="true"', 'style="display:none"']) {
    assert.throws(() => verifySpecComparison(html, "<section " + attr + ">\n\n" + md + "\n\n</section>", command));
    assert.throws(() => verifySpecComparison(html, md.replace("- " + anchor,
      "<div " + attr + ">\n\n" + anchor + "\n\n</div>"), command));
    for (const edited of [
      html.replace("<pre>", "<pre " + attr + ">"),
      html.replace("trail.identity", "<span " + attr + ">trail.identity</span>"),
      html.replace("<a ", "<a " + attr + " "),
      html.replace(label, "<span " + attr + ">" + label + "</span>"),
      "<section " + attr + ">" + html + "</section>",
    ]) assert.throws(() => verifySpecComparison(edited, md, command));
  }
  fc.assert(fc.property(fc.boolean(), fc.integer({ min: 0, max: command.length - 1 }), (web, i) => {
    const shorter = command.slice(0, i) + command.slice(i + 1);
    assert.throws(() => verifySpecComparison(web ? html.replace(command, shorter) : html,
      web ? md : md.replace(command, shorter), command));
  }));
});

it("pairs each citation with the exit code shown above its output", () => {
  const html = "<summary>Cite version 1<span>Exit 1</span></summary><summary>Cite version 2<span>Exit 0</span></summary>";
  const markdown = "### Cite version 1\n\nOutput excerpt · exit 1\n\n### Cite version 2\n\nOutput excerpt · exit 0";
  verifyCitationLabels(html, markdown);
  fc.assert(fc.property(fc.boolean(), fc.boolean(), fc.boolean(), fc.nat(999), (web, revision, first, other) => {
    const text = web ? html : markdown;
    const label = revision ? "Cite version " : web ? "Exit " : "Output excerpt · exit ";
    const actual = revision ? (first ? 1 : 2) : (first ? 1 : 0);
    const wrong = other === actual ? actual + 1 : other;
    const changed = text.replace(label + actual, label + wrong);
    assert.notEqual(changed, text);
    assert.throws(() => verifyCitationLabels(web ? changed : html, web ? markdown : changed));
  }));
});

it("keeps the Cumulus sample commit out of a Git hook's caller", (t) => {
  const outer = mkdtempSync(join(tmpdir(), "example-caller-"));
  t.after(() => rmSync(outer, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: devNull };
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: "pipe" }).trim();
  git(outer, "init", "--quiet", "--template=");
  git(outer, "-c", "user.name=Test", "-c", "user.email=test@example.org", "commit", "--allow-empty", "-qm", "Original");
  git(outer, "update-ref", "refs/remotes/origin/main", "HEAD");
  writeFileSync(join(outer, "draft.txt"), "staged");
  git(outer, "add", "draft.txt");
  writeFileSync(join(outer, "draft.txt"), "unfinished");
  const exclude = join(outer, "exclude");
  writeFileSync(exclude, "cumulus.json\n");
  const index = join(outer, ".git/index");
  const refs = git(outer, "show-ref", "--head");
  const before = readFileSync(index);
  const caller = process.env;
  try {
    process.env = {
      ...env, TMPDIR: outer, GIT_DIR: join(outer, ".git"), GIT_INDEX_FILE: index, GIT_WORK_TREE: outer,
      GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.excludesFile", GIT_CONFIG_VALUE_0: exclude,
    };
    const sample = { registry: "{}", readme: "Example", guide: "Install", platforms: "{}" };
    withExampleRepository(sample, (dir: string) => {
      assert.equal(git(dir, "rev-parse", "HEAD"), git(dir, "rev-parse", "refs/remotes/origin/main"));
      assert.deepEqual(git(dir, "ls-tree", "--name-only", "HEAD").split("\n"),
        ["README.md", "cumulus.json", "install.md", "platforms.json"]);
    });
  } finally {
    process.env = caller;
  }
  assert.equal(git(outer, "show-ref", "--head"), refs);
  assert.deepEqual(readFileSync(index), before);
  assert.equal(git(outer, "show", ":draft.txt"), "staged");
  assert.equal(readFileSync(join(outer, "draft.txt"), "utf8"), "unfinished");
});
