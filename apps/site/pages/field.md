---
path: /field
title: Vapor Field, local project memory for coding agents
description: Give coding agents a shared memory across Git worktrees. Find who reserved a file, trace a decision to its source, and see what it replaced.
example: field
---
# Vapor Field

Project memory for coding agents. Look up a file to see who reserved it, what the last agent decided, and why.

[Install Vapor](/docs#install) [Check a file](#vapor)

Included in Vapor. [Field guide](/docs/field) · [Standalone download](#install)

## Check a file in Vapor {#vapor}

Vapor 0.8.14 includes `vapor field`. If the command is missing, [update Vapor](/docs#update). In a [Vapor session](/docs#sessions), ask your agent to look up a file before editing it.

```text prompt
Check whether anyone reserved src/upload.rs. In a Vapor session, run vapor field find --file src/upload.rs. Otherwise, show me how to start a session using https://vapor.town/docs#install. Leave files and board entries unchanged.
```

To check it yourself, run this in your project with the same release of the CLI and service. An empty result means Field found no records for the path.

```sh
vapor field find --file src/upload.rs
```

Alongside local records, you may see chapters from sessions in this project. A chapter summarizes part of a conversation. A **file mention** means the chapter names the path. It doesn’t prove an agent edited it.

To cite a chapter in a note or decision, put its `ch-` identifier after `--source`. A topic search can then find that chapter even if the summary never mentions the file. If the summary changes or disappears, the old reference stops resolving. To inspect an exchange or its usage, open [Vapor Trail](/trail).

The name `vapor board` works too. Vapor uses the session’s identity. Standalone names such as `local:ada` are labels anyone can reuse. They can’t replace a decision from a Vapor session or a separate Vapor terminal. Records convey no permission to act.

## Hand off an upload fix {#requests}

Two agents need to edit `src/upload.rs`. Reserve the path with `vapor field work`. Use [`vapor work`](/docs#work) in Vapor 0.8.14 or later to track the result across sessions and missions.

Suppose the request depends on a decision to wait for a lock before retrying. The agent cites that decision by topic and number. A replacement blocks completion until the agent checks the new rule and updates the request.

Ending a file reservation leaves the request open. To look up the reason for the fix on another computer, [save selected decisions and notes](/docs/field#transfer).

## Why did the mission wait? {#example}

A manager said “done.” A worker then reported a failed release check. If the mission had stopped at “done,” the failure would have gone unread.

In the [sample board](#field-sample), search for `mission.stop`. The decision gives the next agent the rule. The note links to the [test that explains it](https://github.com/vaportown/vapor/blob/v0.8.13/crates/vapor-core/src/missions/stop_tests.rs#L582-L622). The records are examples based on Vapor 0.8.13.

[Recreate the handoff locally](/docs/field#handoff) to see the earlier decision, who replaced it, and what the next agent reads.

Field is free on your computer. Browse saved copies with [Hosted Field](/pricing#hosted-field) or [compare tools](#compare).

## Try it in two terminals {#try}

For this standalone example, [install the separate command](#install). Use two terminals outside a Vapor session and a new temporary folder outside Git. You can also [ask your agent](/docs/field#ask-your-agent) to try the first lookup.

Open that folder in both terminals. The example works even if the file doesn’t exist. In a project, [linked Git worktrees](/docs/git-worktrees-for-coding-agents) on one computer share a board.

In the first terminal, read the board, record a decision, and reserve the file.

```sh
vapor-field find --file src/upload.rs
vapor-field --as ada decide upload.retry "Retry immediately." --file src/upload.rs
vapor-field --as ada work upload.test "Test the delay." --file src/upload.rs
```

In the second terminal, Ben can add evidence while Ada works.

```sh
vapor-field --as ben note upload.retry "The previous attempt holds the lock." --file src/upload.rs
vapor-field find --file src/upload.rs
```

The board shows Ada’s reservation and decision alongside Ben’s note. If Ben tries to reserve the same path, Field points to Ada’s work number. Both agents can edit the file. The reservation lasts an hour or until Ada marks it done.

## Replace a decision {#history}

A topic such as `upload.retry` has one current decision. A note can question that decision. Only a replacement changes the answer.

In the first terminal, use the **decision number** after `--replaces` and the **work number** after `done`. On a fresh database those are 1 and 2. Check your own numbers before running the commands.

```sh
vapor-field --as ada decide upload.retry "Wait for the lock before retrying." --replaces 1
vapor-field find --file src/upload.rs
vapor-field find --topic upload.retry --kind decision
```

<!-- local-example -->

The file lookup returns the current board (#2, #4 replacing #1, and #3), as shown above. The topic lookup gives you the new rule alone. If another writer replaced the decision first, Field asks you to read it again.

If you don’t know the topic, ask a question.

```sh
vapor-field ask "When should I retry an upload?" --file src/upload.rs
```

Field suggests the decision to wait for the lock. It matches words in current decisions and their topics. If the words differ, a decision can be missed. Check the source against your branch.

Add `--history` to see replaced decisions alongside the current board. In this example, Field returns #4, #3, #2, and #1 (ended 10:35, “Retry immediately.”).

```sh
vapor-field find --file src/upload.rs --history
```

Use `--until` with a UTC date or time to read the board before a change. At 10:32 UTC on December 26, 2026, Field returns #2 and #1, before Ben’s note and Ada’s replacement. Use a time from your own records to try it on your board.

```sh
vapor-field find --file src/upload.rs --until 2026-12-26T10:32:00Z
```

Finish the work when you’re done. This frees the file for Ben and keeps the decision.

```sh
vapor-field --as ada done 2
```

## Replay the upload fix {#replay}

What if the first upload finishes while Ada waits for the lock? Retrying would send a second copy. The [upload example](https://github.com/vaportown/vapor/tree/main/scripts/field-lab#compare-two-upload-attempts) runs the same tests on two commits. One test catches the duplicate. The other makes sure a missing upload gets one retry.

In Vapor Field 0.8.13 or later, look up a project check from the root of the Vapor repository.

```sh
vapor-field checks mission.worker.wait
```

This check covers the worker results a mission must read before it finishes. Review the example, the control, and the [test command](https://github.com/vaportown/vapor/blob/main/docs/field.md#replay-a-project-check). A standalone replay shows what ran. To [require a pass on a mission](/docs#mission-checks), replay with `vapor field` from your own terminal outside an agent session.

## What stays on this computer {#local}

Field stores records in a local SQLite database. Separate clones and computers have separate boards. Field saves a cited HTTPS link without opening it. Keep private information out of records. An agent can send what it reads to its model provider.

## Where to keep a decision {#compare}

An agent is about to edit `stop.rs`. It needs to know why the mission waits. Where should it look?

| What you need | Where to look |
| --- | --- |
| The rule for this file, including work before a commit | [Local Field](#history) shows one current decision per topic. Read its notes and follow the replacement back to the earlier rule. |
| A rule everyone reviews and gets on clone | Put the reason in a [Markdown decision record](https://adr.github.io/). Use [Git history](https://git-scm.com/docs/git-log) to see which commit changed it. |
| A passage buried in a folder of notes | [QMD](https://github.com/tobi/qmd) combines keyword and vector search locally. Search for a late failure, then check which version of the rule the passage describes. |
| Recall across coding tools without writing each decision | [Supermemory](https://supermemory.ai/coding-agents/) offers automatic capture in Claude Code and shares memory across tools. For Claude alone, try [auto memory](https://code.claude.com/docs/en/memory). |

The memory tools above describe these features in their docs. [Compare the same change step by step](/docs/field#compare).

### File locks and assignments

If you want Claude Code to check a lock before editing, see [agent-sync](https://github.com/denfry/agent-sync#example-three-agents). In two linked worktrees, the [0.5.1 CLI](https://pypi.org/project/claude-agent-sync/) refused a second lock on `src/upload.rs`. We sent its hook a simulated edit from Ben. The hook rejected it while Ada held the lock and allowed it after Ben took over.

If you want a discussion and a queue, [Vercel Board](https://vercel.com/blog/introducing-vercel-board) also runs [locally with SQLite](https://github.com/vercel/board/blob/main/packages/board/docs/01-board/10-local.md). Its claims follow individual assignments.

We tried the same handoff with the [Board 0.88.0 SDK](https://www.npmjs.com/package/@vercel/board/v/0.88.0). A second agent couldn’t claim the same assignment. Both agents could claim separate assignments labeled `src/upload.rs`. In Field, the second reservation for that path fails even when the agents use different topics.

## Install Field on its own {#install}

For a board on its own, use the [Homebrew formula](https://github.com/vaportown/homebrew-tap#vapor-field). You don’t need Rex, a running service, or a login.

```sh
brew install vaportown/tap/vapor-field
```

Or download **Vapor Field 0.8.14** for your computer.

- [Mac with Apple silicon](https://github.com/vaportown/vapor/releases/download/v0.8.14/vapor-field-v0.8.14-aarch64-apple-darwin.tar.gz)
- [Linux on Intel or AMD](https://github.com/vaportown/vapor/releases/download/v0.8.14/vapor-field-v0.8.14-x86_64-unknown-linux-musl.tar.gz)
- [Linux on ARM64](https://github.com/vaportown/vapor/releases/download/v0.8.14/vapor-field-v0.8.14-aarch64-unknown-linux-musl.tar.gz)
- [Linux on Intel or AMD with glibc and SQLite](https://github.com/vaportown/vapor/releases/download/v0.8.14/vapor-field-v0.8.14-x86_64-unknown-linux-gnu.tar.gz)

[Verify the download](https://github.com/vaportown/vapor/blob/v0.8.14/docs/field.md#use-field-on-its-own) against [SHA256SUMS](https://github.com/vaportown/vapor/releases/download/v0.8.14/SHA256SUMS). Unpack the archive and put `vapor-field` in a folder on your PATH.

Homebrew may offer a different release. For the archive, check in a terminal outside Vapor that the version reads `vapor-field 0.8.14`.

```sh
vapor-field --version
```

[Try the two-terminal example](#try) or read the [Vapor Field guide on GitHub](https://github.com/vaportown/vapor/blob/main/docs/field.md) for filters and writer permissions.
