// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import {
  SANDBOX_CAPABILITIES,
  SANDBOX_DEFAULTS,
  SUPERVISED_CLAUDE_COMMAND,
  buildAgentSandboxPolicy,
  getToolBySlug,
  renderToolMarkdown,
} from "../../apps/web/src/data/tools/catalog";

// Keep the expected scope independent of the builder. Treat generated commands as text.
const options = new Map<string, string[]>([
  ["git-local", ["git status --short", "git diff --stat"]],
  ["run-tests", ["npm test", "cargo test", "pytest"]],
  ["loopback-server", ["npm run dev"]],
  ["git-push-pr", ["gh pr checks"]],
  ["vapor-browser", ["vapor-browser health"]],
]);
const ids = [...options.keys()];
const switches = [false, true];
const remote = ["git push", "gh pr create", "gh pr merge"];

it("limits each Claude selection to review requests and keeps sensitive paths and merges denied", () => {
  assert.deepEqual(SANDBOX_CAPABILITIES.map(({ id }) => id).sort(), [...ids].sort());
  for (let mask = 0; mask < 2 ** ids.length; mask++) {
    const selected = ids.filter((_, index) => (mask & (1 << index)) !== 0);
    const input = { enabledCapabilityIds: selected, useGitWorktree: false, unattendedMission: false };
    const policy = buildAgentSandboxPolicy(input);
    const draft = JSON.parse(policy.claudeSettingsJson);
    const { allow, ask, deny } = draft.permissions;
    assert.deepEqual(draft, { permissions: { allow, ask, deny } });
    assert.deepEqual(allow, []);
    assert.deepEqual(ask, selected.flatMap(id => options.get(id)!).map(cmd => `Bash(${cmd})`));
    assert.equal(policy.allowRuleCount, allow.length);
    assert.equal(policy.askRuleCount, ask.length);
    assert.equal(policy.denyRuleCount, deny.length);
    assert.equal(new Set([...ask, ...deny]).size, ask.length + deny.length);
    for (const path of ["~/.ssh/**", "~/.aws/**", "~/.config/gh/**", "./.env", "./.env.*", "./**/.env", "./**/.env.*"]) {
      assert.ok(deny.includes(`Read(${path})`), path);
    }
    for (const command of remote) {
      assert.ok(deny.includes(`Bash(${command})`));
      assert.ok(deny.includes(`Bash(${command} *)`));
    }
    const duplicates = [...selected].reverse().concat(selected, "unknown", "host-secrets", "__proto__");
    assert.deepEqual(buildAgentSandboxPolicy({ ...input, enabledCapabilityIds: duplicates }), policy);
  }
});

it("varies Codex flags independently and never launches a client during worktree setup", () => {
  for (let mask = 0; mask < 2 ** ids.length; mask++) {
    const enabledCapabilityIds = ids.filter((_, index) => (mask & (1 << index)) !== 0);
    const base = { enabledCapabilityIds, useGitWorktree: false, unattendedMission: false };
    const initial = buildAgentSandboxPolicy(base);
    assert.match(initial.codexCommand, /--sandbox read-only\b/);
    for (const useGitWorktree of switches) {
      for (const unattendedMission of switches) {
        for (const codexWorkspaceWrite of switches) {
          const policy = buildAgentSandboxPolicy({ ...base, useGitWorktree, unattendedMission, codexWorkspaceWrite });
          assert.equal(policy.claudeSettingsJson, initial.claudeSettingsJson);
          const scope = codexWorkspaceWrite ? "workspace-write" : "read-only";
          const approvals = unattendedMission ? "never" : "on-request";
          assert.equal(policy.codexCommand, `vapor codex --no-auto-approve --approvals off --sandbox ${scope} --ask-for-approval ${approvals}`);
          if (unattendedMission) assert.equal(policy.riskTier, "elevated");
          if (codexWorkspaceWrite) assert.notEqual(policy.riskTier, "low");
          if (useGitWorktree) {
            assert.match(policy.worktreeSnippet, /^git worktree add -b [\w/-]+ (\.\.\/[\w-]+) HEAD &&\n\s*cd \1 &&\n\s*git status --short --branch$/);
          } else {
            assert.equal(policy.worktreeSnippet, "git status --short --branch");
          }
        }
      }
    }
  }
});

it("publishes one reviewable example with the same settings as the interactive defaults", () => {
  const page = getToolBySlug("agent-sandbox-policy-builder")!;
  const markdown = renderToolMarkdown(page, "https://vapor.town");
  assert.deepEqual(SANDBOX_DEFAULTS, {
    enabledCapabilityIds: ["git-local"],
    useGitWorktree: true,
    unattendedMission: false,
    codexWorkspaceWrite: false,
  });
  const initial = buildAgentSandboxPolicy(SANDBOX_DEFAULTS);
  assert.equal(SUPERVISED_CLAUDE_COMMAND, "vapor claude --no-auto-approve --approvals off --permission-mode default");
  for (const snippet of [initial.claudeSettingsJson, initial.worktreeSnippet, SUPERVISED_CLAUDE_COMMAND, initial.codexCommand]) {
    assert.ok(markdown.includes("\n" + snippet + "\n" + "```"));
  }
  assert.ok(page.description.length >= 110 && page.description.length <= 160);
  assert.doesNotMatch(markdown, /Landlock|hard deny|unrestricted execution|staging\.example\.com/i);
});
