// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { TEMPLATE_PAGES, formatTemplatePageMarkdown } from "../../apps/web/src/data/templates.ts";

test("the hook example blocks its probe, reports invalid JSON, and lets the second Stop finish", () => {
  const template = TEMPLATE_PAGES.find(({ slug }) => slug === "claude-code-hooks-and-guardrails")!;
  const files = new Map(template.files.map(({ filename, content }) => [filename, content]));
  const { hooks } = JSON.parse(files.get(".claude/settings.json")!);
  const command = 'node "$CLAUDE_PROJECT_DIR/.claude/check.mjs"';
  // Compare configuration as data. Never run the shell commands from the page.
  const handler = [{ type: "command", command }];
  assert.deepEqual(hooks, {
    PreToolUse: [{ matcher: "Bash", hooks: handler }],
    PostToolUse: [{ matcher: "Edit|Write", hooks: handler }],
    Stop: [{ hooks: handler }],
  });
  assert.match(template.testCommand!, /for command in 'npm publish' 'npm test'/);
  assert.match(template.testCommand!, /"hook_event_name":"PreToolUse","tool_input":\{"command":"%s"\}/);
  assert.match(template.testCommand!, /node \.claude\/check\.mjs \|\| status=\$\?/);
  const markdown = formatTemplatePageMarkdown(template);
  for (const block of [...files.values(), template.testCommand!]) {
    assert.ok(markdown.includes("\n" + block + "\n" + "```"));
  }

  // Grant the child access to the two files by their physical paths, even when the temporary directory is a symlink.
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "vapor hook "));
  try {
    mkdirSync(join(dir, ".claude"));
    const script = join(dir, ".claude/check.mjs");
    const manifest = join(dir, "package.json");
    writeFileSync(script, files.get(".claude/check.mjs")!);
    // The example program only reads its fixture. Use Node directly without
    // a shell, inherited settings, child processes, or file writes.
    function check(event: string, input: Record<string, unknown>, expected: number) {
      const result = spawnSync(process.execPath, [
        "--permission", "--allow-fs-read=" + script, "--allow-fs-read=" + manifest, script,
      ], {
        cwd: dir, env: {}, timeout: 5000, encoding: "utf8",
        input: JSON.stringify({ hook_event_name: event, ...input }),
      });
      assert.equal(result.status, expected, String(result.error ?? result.stderr));
      assert.equal(result.stdout, "");
      assert.equal(result.stderr.trim().length > 0, expected === 2);
    }

    check("PreToolUse", { tool_input: { command: "npm publish" } }, 2);
    check("PreToolUse", { tool_input: { command: "  npm publish\n" } }, 2);
    check("PreToolUse", { tool_input: { command: "npm test" } }, 0);
    check("PreToolUse", { tool_input: { command: "echo npm publish" } }, 0);
    check("PreToolUse", { tool_input: { command: null } }, 2);
    check("PreToolUse", {}, 2);
    check("PostToolUse", {}, 2);
    check("Stop", { stop_hook_active: false }, 2);
    check("Stop", { stop_hook_active: true }, 0);
    for (const [source, status] of [["{}", 0], ["{", 2]] as const) {
      writeFileSync(manifest, source);
      check("PostToolUse", {}, status);
      check("Stop", { stop_hook_active: false }, status);
      check("Stop", { stop_hook_active: true }, 0);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
