// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { formatLinks, linkReport, outboundLinks, parseLinkOptions, resourcesByClaim } from "../../scripts/content-links.mjs";

const base = "https://vendor.example/cli?os=linux&arch=arm&flag=1";
const other = base.replace("linux", "mac");
const anchor = (url: string, label: string) => '<a href="' + url + '">' + label + '</a>';

it("keeps repeated links in reading order with their rendered text", () => {
  const url = base.replaceAll("&", "&amp;");
  const html = [
    "<nav>" + anchor(url, "Top") + "</nav>",
    anchor(url + "#a", 'One <strong>two</strong> <img alt="三">'),
    anchor(url + "#b", "Next"),
    "<footer>" + anchor(url, "Bottom") + "</footer>",
    "<template>" + anchor(url, "Template") + "</template>",
    "<script>const x = '" + anchor(url, "Script") + "';</script>",
    '<pre>&lt;a href="' + url + '"&gt;Example&lt;/a&gt;</pre>',
  ].join("\n");
  const md = [
    "[One **two** ![三](./logo.svg)][page]", "",
    anchor(url + "#b", "Next"), "",
    "[page]: " + url + "#a", "",
    "~~~md", "[code](" + url + ")", "~~~",
    "`[example](" + url + ")`", "",
    "![no link](" + url + ")",
  ].join("\n");
  for (const [document, text] of [["page.md", md], ["page/index.html", html]]) {
    assert.deepEqual(outboundLinks(document, text), [
      { document, ordinal: 1, url: base + "#a", label: "One two 三" },
      { document, ordinal: 2, url: base + "#b", label: "Next" },
    ]);
  }
});

it("omits internal destinations, examples on loopback, and credentials", () => {
  for (const url of ["/local", "//vendor.example", "mailto:test@example.org", "http://localhost:8000", "http://127.1",
    "https://VAPOR.town./", "https://www.vapor.town", "http://foo.localhost", "https://[::1]", "https://0.0.0.0",
    "http://[::ffff:127.0.0.1]/", "https://[::ffff:7fff:FFFF]", "https://[::ffff:0:0]/",
    "https://agent:demo@vendor.example", "https://vendor.example\tx", "https:////vendor.example"]) {
    assert.deepEqual(outboundLinks("doc.html", anchor(url, "Skip")), []);
    assert.throws(() => parseLinkOptions(["--url", url]), /external/);
  }
  for (const url of ["https://[::ffff:7eff:ffff]", "http://[::ffff:8000:0]/", "https://[2001:db8::1]/"]) {
    assert.equal(outboundLinks("doc.html", anchor(url, "Keep"))[0]?.url, url);
    assert.equal(parseLinkOptions(["--url", url]).url, url);
  }
  for (const args of [["--limit", "0"], ["--limit", "9007199254740992"], ["--wat"], ["--url"],
    ["--route", "x"], ["--route", "/a?x"], ["--route", "//somewhere"], ["--json", "--json"]]) {
    assert.throws(() => parseLinkOptions(args));
  }
  assert.equal(parseLinkOptions(["--limit", "7"]).limit, 7);
});

it("keeps distinct query strings, escapes, and path casing when ignoring a fragment", () => {
  const docs = ["docs/setup.md", "docs/setup/index.html", "blog/one.md", "vlint/index.html"];
  const links = docs.flatMap(d => outboundLinks(d, [
    base, other, base + "#out", base.replace("cli", "CLI"), base.replace("cli", "%63li"),
  ].map(href => anchor(href, "Setup")).join("\n")));
  const graph = [
    { id: "a", direct: [{ url: base + "#in" }], via: [], occurrences: [] },
    { id: "b", direct: [], via: ["a"], occurrences: [{ path: "docs/setup.md.txt" }] },
  ];
  const current = linkReport(links, graph);
  assert.deepEqual([current.total, current.resources, current.groups[0].links.length], [15, 4, 6]);
  const report = linkReport(links, graph, { route: "/docs/setup", url: base + "#diff" });
  assert.deepEqual([report.total, report.matched, report.resources], [4, 4, 1]);
  const [group] = report.groups;
  assert.deepEqual([group.direct, group.inherited], [["a"], ["b"]]);
  assert.deepEqual(group.links.map((l: {ordinal: number, match: string, here: string[]}) => [l.ordinal, l.match, l.here]), [
    [1, "here", ["b"]], [3, "here", ["b"]], [1, "elsewhere", []], [3, "elsewhere", []],
  ]);
  assert.equal(linkReport(links, graph, { all: true, gaps: true }).matched, 18);
  assert.equal(linkReport(links, graph, { route: "/blog/one" }).matched, 5);
  const limited = linkReport(links, graph, { gaps: true, limit: 1 });
  assert.deepEqual([limited.total, limited.matched, limited.resources, limited.groups.length], [15, 13, 4, 1]);
  assert.equal(linkReport(links, graph, { url: base + "0" }).matched, 0);
});

it("matches a backwards walk for each claim, including shared parents", () => {
  fc.assert(fc.property(fc.array(fc.record({
    cited: fc.subarray([base, other, base + "#two"]),
    parents: fc.array(fc.nat({ max: 15 }), { maxLength: 5 }),
    inGuide: fc.boolean(),
  }), { minLength: 1, maxLength: 16 }), inputs => {
    const graph = inputs.map(({ cited, parents, inGuide }, index) => ({
      id: "c" + index, via: [...new Set(parents.filter(p => p < index))].map(p => "c" + p),
      direct: cited.map(url => ({ url })), occurrences: inGuide ? [{ path: "guide.md.txt" }] : [],
    }));
    const links = outboundLinks("guide.md", [base, other].map(url => anchor(url, "Guide")).join("\n"));
    const rows = linkReport(links, graph);
    for (const group of rows.groups) {
      const direct = new Set(graph.filter(row => row.direct.some(s => s.url.split("#")[0] === group.resource)).map(row => row.id));
      const includes = (id: string): boolean => direct.has(id) || graph[Number(id.slice(1))].via.some(includes);
      const reached = graph.filter(row => includes(row.id));
      assert.deepEqual(group.direct, [...direct]);
      assert.deepEqual(group.inherited, reached.filter(row => !direct.has(row.id)).map(row => row.id));
      assert.deepEqual(group.links[0].here, reached.filter(row => row.occurrences.length).map(row => row.id));
    }
  }), { numRuns: 200, seed: 20261213 });
});

it("refuses partial graphs and keeps control characters out of terminal output", () => {
  const row = { id: "a", via: [], direct: [{ url: base }], occurrences: [] };
  for (const graph of [{}, [row, row], [{ ...row, via: ["a"] }], [{ ...row, via: ["missing"] }],
    [{ ...row, direct: [{}] }], [{ ...row, occurrences: [{}] }]]) {
    assert.throws(() => resourcesByClaim(graph));
  }
  const links = outboundLinks("doc.html", anchor(base + "#\u202e", "Hello\u001b[0m\u2028World"));
  const result = linkReport(links, []);
  assert.match(result.groups[0].links[0].label, /\u001b/);
  assert.doesNotMatch(formatLinks(result), /[\u001b\u2028\u202e]/);
});
