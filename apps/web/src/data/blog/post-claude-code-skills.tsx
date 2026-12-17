// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { CLAUDE_CODE_SKILLS_ARTICLE } from "./manifest";

const opening = `You want Claude Code to check every release for missing downloads. You also want it to leave the release checklist alone when you ask about a CSS rule.

Put the procedure in \`.claude/skills/release-check/SKILL.md\`. Its description tells the client when to consider the skill. Its body tells the agent what to do when the skill runs. In Claude Code you can request it by name.

\`\`\`text
/release-check
\`\`\`

Here’s a skill you can test with two text files. The release is missing one download. The exercise is to get the right answer on request, then check whether the client chooses the skill on its own.`;

export const POST_CLAUDE_CODE_SKILLS = essay(CLAUDE_CODE_SKILLS_ARTICLE, "2026-12-13", opening, [
  {
    id: "skill-md-anatomy",
    label: "Start with a result you can verify",
    note: {
      term: "Description",
      anchor: "The agent needs to distinguish a missing download from a request to write release notes.",
      text: "Keep the name and description specific enough to make that decision. The Agent Skills format uses a directory with the skill’s name and an uppercase SKILL.md file.",
    },
    body: `In an empty practice repository, create two lists. One is the release plan and one is the inventory after upload. Put one filename on each line.

\`\`\`sh
mkdir -p .claude/skills/release-check/scripts
printf '%s\\n' ledger-macos.zip ledger-linux.tar.gz > expected.txt
printf '%s\\n' ledger-macos.zip > uploaded.txt
\`\`\`

Save the following as \`.claude/skills/release-check/SKILL.md\`. The block between the two lines of three hyphens is YAML frontmatter.

\`\`\`md
---
name: release-check
description: Compare a release plan with uploaded filenames. Use when checking for missing or unexpected release downloads.
---

Read expected.txt and uploaded.txt at the repository root.
If either file is absent, name it and stop.

From the root, run the check.py script in this skill’s scripts folder
with Python 3. Report missing and unexpected names separately.
Leave the lists untouched. Never upload, delete, or publish a file.
\`\`\`

Save this helper as \`.claude/skills/release-check/scripts/check.py\`. Keeping the comparison in a script gives you a way to test it without a model.

\`\`\`python
from pathlib import Path

def names(path):
    lines = Path(path).read_text(encoding="utf-8").splitlines()
    return {line.strip() for line in lines if line.strip()}

plan = names("expected.txt")
sent = names("uploaded.txt")
print("Missing", sorted(plan - sent))
print("Unexpected", sorted(sent - plan))
\`\`\`

Run the script from the repository root.

\`\`\`sh
python3 .claude/skills/release-check/scripts/check.py
\`\`\`

\`\`\`text
Missing ['ledger-linux.tar.gz']
Unexpected []
\`\`\`

The script compares sets, so file order and duplicate rows don’t matter. Two different files with the same name would pass. To check integrity you’d need a digest for each artifact.`,
  },
  {
    id: "progressive-disclosure-vs-claude-md",
    label: "Decide which instructions belong in every conversation",
    note: {
      term: "Project instructions",
      anchor: "Check which project instructions Claude Code loaded with /memory.",
      text: "Claude Code’s support for AGENTS.md depends on its version, settings, and the presence of CLAUDE.md files. Check the active instructions before adding a second copy.",
    },
    body: `A rule such as “Ask the release owner before publishing” applies even when the agent never opens this skill. Keep that rule in the project instructions and enforce publication permissions in the release system. A checklist can guide a model. It can’t restrict the credentials a process has.

The names of the inventory files, the comparison command, and the output format matter only during a release check. Put them in the skill. If a platform has a special naming rule, link a short reference from the step that needs it. Keep a deterministic comparison like the one above in a script.

This pattern is called [progressive disclosure](https://agentskills.io/specification). A client can consider a short description before loading the procedure. Clients differ in which fields they include, when they read files, and how they cache context. To measure a change in token use, compare fresh sessions on the same client and model. Include the cost of reading the skill when the agent uses it.`,
  },
  {
    id: "cross-harness-discovery",
    label: "Check each client’s discovery rules",
    body: `Use the [Agent Skills format](https://agentskills.io/specification) for the shared files. Check the client separately for directory lookup and invocation. Here are project locations relative to a repository root.

| Client | Where to put \`release-check\` | What to verify |
| --- | --- | --- |
| [Claude Code](https://code.claude.com/docs/en/skills) | \`.claude/skills/\` | In a trusted terminal session, type \`/release-check\`. For manual use only, add \`disable-model-invocation: true\` to that client’s frontmatter. |
| [Codex](https://developers.openai.com/codex/skills/) | \`.agents/skills/\` | Select the skill with \`/skills\` or mention \`$release-check\`. Codex supports \`allow_implicit_invocation: false\` under \`policy\` in \`agents/openai.yaml\`. |
| [Antigravity](https://antigravity.google/docs/skills/) | \`.agents/skills/\` | Check that the skill is available in the project. A remote conversation needs the repository copy or a separately available skill. |
| [OpenCode](https://opencode.ai/docs/skills/) | \`.opencode/skills/\` | Check its compatibility directories before installing another copy. It can also discover \`.agents/skills/\` and \`.claude/skills/\`. |

If you support multiple clients, keep one source for the shared logic. For instance, move \`check.py\` to a repository script and reference it by the same root-relative path in each client’s skill. A project with different manual-invocation rules can then keep small, separate headers. Inspect the skill list for duplicate names.

[Claude Code’s memory guide](https://code.claude.com/docs/en/memory) describes a separate choice for project instructions. Under the default setting on versions with AGENTS.md support, the presence of \`CLAUDE.md\` or \`CLAUDE.local.md\` in the search path can change which instructions load. A skill appearing in a menu doesn’t establish that the project rules loaded too.`,
  },
  {
    id: "three-copyable-recipes",
    label: "Three other procedures worth separating",
    body: `Each example below is a complete \`SKILL.md\`. Create a directory named after its \`name\` under your client’s skills folder. Replace project-specific branches, commands, and test data before sharing it. None of these procedures needs permission to publish.`,
    details: [
      {
        id: "pr-preflight",
        label: "Review a proposed change",
        text: `\`\`\`md
---
name: pr-preflight
description: Review changes on a local branch before opening a pull request.
---

Check that origin/main exists and identify the merge base with HEAD.
Run git status --short to find work outside the commit.
Run git diff --check origin/main...HEAD and git diff --stat origin/main...HEAD.
Report whitespace errors and any files the proposed review omits.
Stop before staging, committing, pushing, or opening a pull request.
\`\`\`

The third dot matters. [Git diff](https://git-scm.com/docs/git-diff) compares the merge base with the branch tip. An untracked test won’t appear in that comparison. That’s why the procedure also asks for the working tree status.`,
      },
      {
        id: "visual-lint-vlint",
        label: "Check a page at two widths",
        text: `\`\`\`md
---
name: check-layout
description: Inspect a changed page for overflow and unreadable labels at desktop and phone widths.
---

Use the repository’s installed vlint. Run vlint states.
Identify a state that covers the changed page and both widths.
If none exists, report the missing coverage.
Otherwise run vlint check with that state and the supplied preview URL.
Report the failing selector, viewport, and measured value.
\`\`\`

[Visual linting](/blog/visual-linting-without-screenshots) covers the difference between checking a layout rule and comparing pictures. A desktop pass leaves the mobile menu untested.`,
      },
      {
        id: "visitor-check",
        label: "Open a link as a visitor",
        text: `\`\`\`md
---
name: check-public-link
description: Test what a signed-out visitor can see at a supplied staging link.
---

Confirm the staging origin and the expected public and private fields.
Use vapor-browser open with the supplied URL and --ephemeral.
Inspect the new tab with vapor-browser snapshot.
Report whether the public fields appeared and whether any private fields
were exposed. Omit private values. Close the temporary tab afterward.
\`\`\`

The [browser exercise](/blog/agent-browsers-and-vapor-browser) supplies a case where a signed-in tab gives the same response for three different access policies.`,
      },
    ],
  },
  {
    id: "testing-and-maintaining-skills",
    label: "Test selection separately from execution",
    body: `Start a fresh session for each prompt. Keep a record of whether the client opened the skill, which command ran, and whether either input file changed. The following are acceptance criteria for the example. Automatic selection can vary.

| Prompt or change | Expected behavior |
| --- | --- |
| \`/release-check\` in Claude Code | Read the procedure, run the helper, and name the missing Linux archive. |
| “Which release downloads failed to upload?” | Consider the skill automatically when implicit invocation is enabled. |
| “Write release notes from these commits.” | Leave the inventory alone. |
| Append \`ledger-linux.tar.gz\` to \`uploaded.txt\` and repeat the explicit check | Both lists in the report are empty. |
| Add \`ledger-windows.zip\` to the upload list | Report that one unexpected filename. |
| Leave out \`expected.txt\` | Name the missing input and stop. |

If the explicit command fails, inspect installation and the script’s working directory. If only the second prompt fails, improve the description and try a neighboring request again. A description broad enough to fire on every mention of “release” would fail the third test.`,
  },
  {
    id: "faq",
    label: "When to skip the skill",
    body: `If the job is always “compare these two files,” a script in CI is enough. Use a skill when the agent must decide which release to inspect, gather the files, explain a mismatch, and know when to stop.

If the job needs a service the agent can’t reach, decide how to provide that access first. A tool connection such as MCP can expose the operation. A skill can describe when to use it. Either one can be useful without the other.`,
  },
]);
