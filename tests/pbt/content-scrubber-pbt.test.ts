// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { marked } from "marked";
import {
  getToolBySlug,
  renderToolMarkdown,
  scrubTranscriptToMarkdown as scrub,
  TRANSCRIPT_SAMPLE_JSONL,
} from "../../apps/web/src/data/tools/catalog";

function line(usage: unknown, content = "Sample excerpt"): string {
  return JSON.stringify({ message: { content, usage } });
}

function totals(result: ReturnType<typeof scrub>) {
  return [result.freshInputTokens, result.cacheReadTokens, result.cacheWriteTokens, result.outputTokens];
}

it("separates cache writes and reads whether the provider includes them in input or reports them alongside it", () => {
  const counts = fc.integer({ min: 0, max: 1_000_000 });
  fc.assert(fc.property(counts, counts, counts, counts, (fresh, read, write, output) => {
    const input = fresh + read + write;
    const details = { cached_tokens: read, cache_write_tokens: write };
    const cases = [
      { input_tokens: input, input_tokens_details: details, output_tokens: output },
      { prompt_tokens: input, prompt_tokens_details: details, completion_tokens: output },
      { input_tokens: input, cached_input_tokens: read, cache_write_input_tokens: write, output_tokens: output },
      { input_tokens: fresh, cache_read_input_tokens: read, cache_creation_input_tokens: write, output_tokens: output },
    ];
    for (const usage of cases) {
      const result = scrub(line(usage));
      assert.deepEqual(totals(result), [fresh, read, write, output]);
      assert.equal(result.skippedUsage, 0);
      assert.equal(result.partialUsage, 0);
    }
    const flat = JSON.stringify({ usage: { input_tokens: fresh + read, cached_tokens: read, output_tokens: output } });
    assert.deepEqual(totals(scrub(flat)), [fresh, read, 0, output]);
    assert.deepEqual(totals(scrub(cases.map((u) => line(u)).join("\n"))),
      [fresh, read, write, output].map((n) => n * cases.length));
  }));
});

it("distinguishes partial and absent usage from a reported zero", () => {
  const detail = { input_tokens: 2400, input_tokens_details: { cached_tokens: 1600, cache_write_tokens: 400 } };
  const result = scrub([line(detail), line({ output_tokens: 16 }), line({ input_tokens: 0, output_tokens: 0 }), "note"].join("\n"));
  assert.deepEqual(totals(result), [400, 1600, 400, 16]);
  assert.equal(result.turnCount, 4);
  assert.equal(result.partialUsage, 2);
  assert.equal(result.skippedUsage, 0);
  assert.equal(result.usageRecords, 3);
  assert.equal(scrub("note").usageRecords, 0);
  assert.equal(scrub(line({ input_tokens: 0, output_tokens: 0 })).usageRecords, 1);
  assert.deepEqual(scrub(line({ output_tokens: 16 })).usageLines, ["Output · 16"]);
  assert.deepEqual(scrub(line({ input_tokens: 0, output_tokens: 0 })).usageLines, ["Fresh input · 0", "Output · 0"]);
  assert.deepEqual(scrub("note").usageLines, []);
});

it("shows the same reported token counts in the sample and Markdown download", () => {
  const sample = scrub(TRANSCRIPT_SAMPLE_JSONL);
  assert.deepEqual(totals(sample), [1840, 96400, 4200, 1420]);
  const input = sample.freshInputTokens + sample.cacheReadTokens + sample.cacheWriteTokens;
  const tool = getToolBySlug("agent-transcript-markdown-scrubber")!;
  const markdown = renderToolMarkdown(tool, "https://vapor.town");
  assert.ok(markdown.includes(sample.markdown));
  for (const n of [...totals(sample), input]) {
    assert.ok(tool.faqs.some(({ answer }) => answer.includes(n.toLocaleString("en-US"))));
  }
});

it("omits invalid and ambiguous counters while keeping the excerpt and other records", () => {
  const valid = line({ input_tokens: 25, output_tokens: 4 });
  const invalid = [
    null, [], {}, { tokens: 42 }, { input_tokens: "Infinity" }, { input_tokens: [4] },
    { input_tokens: -1 }, { input_tokens: null }, { input_tokens: 2.25 }, { output_tokens: -1 },
    { input_tokens: 1, cached_tokens: 2 }, { input_tokens: 5, input_tokens_details: null },
    { input_tokens: 5, input_tokens_details: { cached_tokens: 4, cache_write_tokens: 2 } },
    { input_tokens: 5, input_tokens_details: { cached_input_tokens: 3 } },
    { input_tokens: 3, prompt_tokens: 40 }, { output_tokens: 4, completion_tokens: 12 },
    { input_tokens: 12, cached_input_tokens: 2, cache_read_input_tokens: 2 },
    { input_tokens: 7, input_tokens_details: { cached_tokens: 2 }, cached_tokens: 2 },
    { input_tokens: 2 ** 53 }, { input_tokens: Number.MAX_SAFE_INTEGER, output_tokens: 1 },
  ];
  for (const usage of invalid) {
    const result = scrub(valid + "\n" + line(usage, "Keep this turn"));
    assert.deepEqual(totals(result), [25, 0, 0, 4], JSON.stringify(usage));
    assert.equal(result.skippedUsage, 1);
    assert.equal(result.usageRecords, 1);
    assert.match(result.markdown, /Keep this turn/);
  }
  const both = { usage: { input_tokens: 20 }, message: { content: "Two reports", usage: { input_tokens: 21 } } };
  assert.equal(scrub(JSON.stringify(both)).skippedUsage, 1);
});

it("keeps generated transcript text literal, including links and pasted HTML", () => {
  const content = "![Remote](https://example.org/test)\r\n```\n\n<img src='/secret'>\n### Next heading";
  const result = scrub(line({ output_tokens: 3 }, content));
  const html = marked.parse(result.markdown, { async: false });
  assert.doesNotMatch(html, /<img|<a |<h3>Next/);
  assert.match(html, /&lt;img/);
});

it("counts a Codex message once and skips conflicting usage on its envelope", () => {
  const message = {
    type: "response_item",
    payload: {
      type: "message", role: "assistant", content: "Keep this reply",
      usage: { input_tokens: 120, cached_input_tokens: 40, output_tokens: 8 },
    },
  };
  const result = scrub(JSON.stringify(message));
  assert.deepEqual(totals(result), [80, 40, 0, 8]);
  assert.equal(result.usageRecords, 1);
  assert.equal(result.skippedUsage, 0);
  for (const extra of [
    { usage: { input_tokens: 75 } },
    { usage: message.payload.usage },
    { message: { usage: { input_tokens: 75 } } },
  ]) {
    const conflict = scrub(JSON.stringify({ ...message, ...extra }));
    assert.equal(conflict.usageRecords, 0);
    assert.equal(conflict.skippedUsage, 1);
    assert.deepEqual(conflict.usageLines, []);
    if ("usage" in extra) assert.match(conflict.markdown, /Keep this reply/);
  }
  for (const type of ["function_call_output", "event_msg"]) {
    const unrelated = { ...message, payload: { ...message.payload, type } };
    assert.equal(scrub(JSON.stringify(unrelated)).usageRecords, 0);
  }
});

it("exports Codex message text without serializing the rest of a rollout", () => {
  const message = (role: string, content: unknown) => JSON.stringify({
    type: "response_item",
    payload: { type: "message", role, content, id: "internal-tag", hidden: "setup-note" },
  });
  const sample = [
    message("user", [{ type: "input_text", text: "Inspect /home/alex/demo/test.ts" }]),
    message("assistant", [{ type: "output_text", text: "Found the retry" }, { type: "image", text: "image-note" }]),
    message("assistant", "Done"),
    message("developer", "setup-note"),
    JSON.stringify({ type: "response_item", payload: { type: "function_call_output", output: "tool-output" } }),
    JSON.stringify({ type: "session_meta", payload: { cwd: "private-dir" } }),
    JSON.stringify({ type: "event_msg", payload: { type: "user_message", message: "duplicate" } }),
    JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", content: "tool-output" }] } }),
    '{"line": "broken-record"',
  ].join("\n");
  const result = scrub(sample);
  assert.match(result.markdown, /### User\n\n    Inspect ~\/demo\/test.ts/);
  assert.match(result.markdown, /### Assistant\n\n    Found the retry/);
  assert.match(result.markdown, /### Assistant\n\n    Done/);
  assert.doesNotMatch(result.markdown, /internal-tag|setup-note|private-dir|image-note|tool-output|duplicate|broken-record|alex|payload/);
  assert.equal(result.turnCount, 9);
  assert.equal(result.omittedRecords, 6);
  assert.match(result.markdown, /Masked 1 home path/);
  assert.match(result.markdown, /No excerpt for 6 records/);
  assert.doesNotMatch(result.markdown, /0 credential|0 partial|0 skipped/);
  assert.equal(result.redactedPaths, 1);
  assert.equal(result.usageRecords, 0);
});

it("leaves out unsupported JSONL records, even when they contain usage or text-like fields", () => {
  fc.assert(fc.property(fc.jsonValue(), (other) => {
    const row = JSON.stringify({ metadata: other, text: "private-label", usage: { input_tokens: 13, output_tokens: 7 } });
    const result = scrub(row);
    assert.equal(result.omittedRecords, 1);
    assert.equal(result.usageRecords, 1);
    assert.doesNotMatch(result.markdown, /private-label|### /);
  }));
  const result = scrub('null\n[{"content":"arbitrary-row"}]\n"arbitrary-row"\n42');
  assert.equal(result.omittedRecords, 4);
  assert.doesNotMatch(result.markdown, /arbitrary-row|### /);
});

it("keeps a plain text export together and treats JSON in it as quoted text", () => {
  const raw = 'Inspect /Users/alex/demo\r\n\r\n  next step\n{"usage":{"output_tokens":7}}\n![remote](https://example.org/image)';
  const result = scrub(raw, "text");
  assert.equal(result.redactedPaths, 1);
  assert.equal(result.turnCount, 1);
  assert.equal(result.usageRecords, 0);
  assert.equal(result.omittedRecords, 0);
  assert.match(result.markdown, /    Inspect ~\/demo\n    \n      next step/);
  assert.match(result.markdown, /output_tokens/);
  assert.doesNotMatch(marked.parse(result.markdown, { async: false }), /<img|<a /);
  assert.equal(scrub("   ", "text").turnCount, 0);
});

it("keeps unsupported roles out of excerpts even when a line includes a usage count", () => {
  const content = "internal-only";
  const rows = [
    { role: "tool", content },
    { type: "message", role: "developer", content },
    { content },
    { role: "system", message: { content } },
    { type: "user", message: { role: "tool", content } },
    { type: "assistant", message: { type: "function_call_output", content } },
    { type: "assistant", role: "user", content },
    { message: { role: null, content } },
    { message: { role: "developer", content } },
    { message: { type: "tool_result", content } },
    { type: "response_item", role: "system", payload: { type: "message", role: "user", content } },
    { role: "assistant", message: "unknown", content },
  ];
  const input = rows.map(row => JSON.stringify({ ...row, usage: { input_tokens: 1 } }));
  const sample = scrub([...input, line({ output_tokens: 3 }, "short answer")].join("\n"));
  assert.doesNotMatch(sample.markdown, /internal-only|developer|system|function_call/);
  assert.match(sample.markdown, /short answer/);
  assert.equal(sample.omittedRecords, rows.length);
  assert.equal(sample.usageRecords, rows.length + 1);
  assert.equal(sample.freshInputTokens, rows.length);
  assert.equal(sample.outputTokens, 3);
});

it("keeps user and assistant messages in common JSONL envelopes", () => {
  const rows = [
    { type: "user", content: "One" },
    { role: "assistant", content: "Two" },
    { message: { role: "user", content: [{ type: "text", text: "Three" }] } },
    { type: "assistant", message: { type: "message", role: "assistant", content: "Four" } },
  ];
  const sample = scrub(rows.map(row => JSON.stringify(row)).join("\n"));
  assert.equal(sample.omittedRecords, 0);
  assert.match(sample.markdown, /User[\s\S]+One[\s\S]+Assistant[\s\S]+Two[\s\S]+User[\s\S]+Three[\s\S]+Assistant[\s\S]+Four/);
});

it("keeps setup messages, summary flags, and tool results out of the copied conversation", () => {
  const setup = "context-only";
  const user = { role: "user", content: setup };
  const rows = [
    ...["isMeta", "isCompactSummary", "isSynthetic"].map(key => ({ [key]: true, message: user })),
    ...["hook", "tool", "system", "agent", "automation"].map(kind => ({ origin: { kind }, message: user })),
    { turnOrigin: "tool", message: user },
    { type: "user", message: { ...user, isMeta: true } },
    { type: "user", message: { role: "user", content: [{ type: "tool_result", content: "log" }, { type: "text", text: setup }] } },
    ...["<environment_context>", "  # AGENTS.md instructions", "<user_instructions>", "<system-reminder>"].map(marker => ({
      type: "response_item", payload: {
        type: "message", role: "user", content: [{ type: "input_text", text: marker + "\n" + setup }],
      },
    })),
  ];
  const normal = { type: "user", turnOrigin: "human", message: { role: "user", content: "Please review AGENTS.md" } };
  const sample = scrub([...rows, normal].map(row => JSON.stringify(row)).join("\n"));
  assert.doesNotMatch(sample.markdown, /context-only|environment_context|system-reminder/);
  assert.match(sample.markdown, /Please review AGENTS.md/);
  assert.equal(sample.omittedRecords, rows.length);
});
