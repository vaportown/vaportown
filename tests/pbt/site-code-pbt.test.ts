// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { parseFragment } from "parse5";
import { code } from "../../apps/site/code.mjs";
import { elements, text } from "../support/html";

it("preserves spaces, blank lines, and literal markup in highlighted examples", () => {
  const languages = fc.constantFrom("sh", "bash", "rust", "json", "toml", "text", "unlisted");
  const chunks = fc.oneof(fc.string(), fc.constantFrom("\u00a0", "\n\n", " --no-deps", "'JSON'", "<em>&amp;</em>"));
  fc.assert(fc.property(languages, fc.array(chunks), (language, pieces) => {
    const sample = "  " + pieces.join("") + "  ";
    const group = parseFragment(code(sample, language));
    const [block] = elements(group, "code");
    assert.equal(text(block!), sample);
    assert.equal(elements(group, "em").length, 0);
    assert.equal(elements(group, "button").length, ["sh", "bash", "toml"].includes(language) ? 1 : 0);
  }));
});

it("leaves an unfamiliar language as literal output without a copy action", () => {
  const fragment = parseFragment(code("vapor --help", 'sh" title="other'));
  const [block] = elements(fragment, "code");
  assert.deepEqual(block!.attrs, [{ name: "class", value: "language-text" }]);
  assert.equal(elements(fragment, "button").length, 0);
});
