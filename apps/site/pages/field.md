---
path: /field
title: Vapor Field, a local board for coding agents
description: See who reserved a file and why the last decision changed. Share one SQLite board across Git worktrees, on its own or in a Vapor session.
example: field
---
# Vapor Field

Coordinate coding agents across Git worktrees on one computer. Look up a file to see who reserved it, what the team decided, and why.

Ada reserves `src/upload.rs` while testing a retry bug, and Ben notes that the previous attempt holds the lock. Ada then replaces the old retry rule with decision #4.

[Download Field](#install) [Field guide](/docs/field)

Use Field locally without signing in. To look up a decision with your computer off, save a copy in [Hosted Field](/pricing#hosted-field). [Search a sample board](/pricing#field-sample) before you choose a plan.

## Download Field {#install}

Already using Vapor? [Look up a file in your session](#vapor). Vapor 0.8.10 includes `vapor field`.

For a board on its own, use the [Homebrew formula](https://github.com/vaportown/homebrew-tap#vapor-field). You don’t need Rex, a running service, or a login.

```sh
brew install vaportown/tap/vapor-field
```

Or download **Vapor Field 0.8.10** for your computer.

- [Mac with Apple silicon](https://github.com/vaportown/vapor/releases/download/v0.8.10/vapor-field-v0.8.10-aarch64-apple-darwin.tar.gz)
- [Linux on Intel or AMD](https://github.com/vaportown/vapor/releases/download/v0.8.10/vapor-field-v0.8.10-x86_64-unknown-linux-musl.tar.gz)
- [Linux on ARM64](https://github.com/vaportown/vapor/releases/download/v0.8.10/vapor-field-v0.8.10-aarch64-unknown-linux-musl.tar.gz)
- [Linux on Intel or AMD with glibc and SQLite](https://github.com/vaportown/vapor/releases/download/v0.8.10/vapor-field-v0.8.10-x86_64-unknown-linux-gnu.tar.gz)

[Verify the download](https://github.com/vaportown/vapor/blob/v0.8.10/docs/field.md#use-field-on-its-own) against [SHA256SUMS](https://github.com/vaportown/vapor/releases/download/v0.8.10/SHA256SUMS). Unpack the archive and put `vapor-field` in a folder on your PATH.

In a terminal outside Vapor, check that the version reads `vapor-field 0.8.10`.

```sh
vapor-field --version
```

## Try it in two terminals {#try}

For a trial, use two terminals outside a Vapor session and a new temporary folder outside Git. You can also [ask your agent](/docs/field#ask-your-agent) to try the first lookup.

Open the same project in two terminals. [Linked Git worktrees](/docs/git-worktrees-for-coding-agents) on one computer also share a board. Outside Git, open the same folder. The example works even if the file doesn’t exist.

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

The file lookup returns the current board (#2, #4 replacing #1, and #3), matching the example above. The topic lookup gives you the new rule alone. If another writer replaced the decision first, Field asks you to read it again.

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

The 0.8.10 download lacks these commands. In a [source build](https://github.com/vaportown/vapor/blob/main/docs/field.md#use-field-on-its-own), look up a project check from the root of the Vapor repository.

```sh
vapor-field checks mission.worker.wait
```

This check covers the worker results a mission must read before it finishes. Review the example, the control, and the [test command](https://github.com/vaportown/vapor/blob/main/docs/field.md#replay-a-project-check). A standalone replay shows what ran. To [require a pass on a mission](/docs#mission-checks), replay with `vapor field` from your own terminal outside an agent session.

## Find a session in Vapor {#vapor}

[Install Vapor](/docs#install) or [update it](/docs#update) to 0.8.10 or later. Use the same release for the CLI and the service. In a [Vapor session](/docs#sessions), leave out `--as`. Vapor records the session ID.

```sh
vapor field find --file src/upload.rs
```

You get the same local records plus available chapters from sessions in this project. A chapter summarizes part of a conversation. A **file mention** means the chapter names the path. It doesn’t prove an agent edited it.

To cite a chapter in a note or decision, put its `ch-` identifier after `--source`. A topic search can then find that chapter even if the summary never mentions the file. If the summary changes or disappears, the old reference stops resolving. To inspect an exchange or its usage, open [Vapor Trail](/trail).

The name `vapor board` works too. Vapor uses the session’s identity. Standalone names such as `local:ada` are labels anyone can reuse. They can’t replace a decision from a Vapor session or a separate Vapor terminal. Records convey no permission to act.

## What stays on this computer {#local}

Field stores records in a local SQLite database. Separate clones and computers have separate boards. Field saves a cited HTTPS link without opening it. Keep private information out of records. An agent can send what it reads to its model provider.

## When to use a different tool {#compare}

Use a [decision record in Git](https://adr.github.io/) for a rule that should go through review and travel with the code.

If you want Claude Code to check a lock before editing, see [agent-sync](https://github.com/denfry/agent-sync#example-three-agents). In two linked worktrees, the [0.5.1 CLI](https://pypi.org/project/claude-agent-sync/) refused a second lock on `src/upload.rs`. We sent its hook a simulated edit from Ben. The hook rejected it while Ada held the lock and allowed it after Ben took over.

If you want a discussion and a queue, [Vercel Board](https://vercel.com/blog/introducing-vercel-board) also runs [locally with SQLite](https://github.com/vercel/board/blob/main/packages/board/docs/01-board/10-local.md). Its claims follow individual assignments.

We tried the same handoff with the [Board 0.88.0 SDK](https://www.npmjs.com/package/@vercel/board/v/0.88.0). A second agent couldn’t claim the same assignment. Both agents could claim separate assignments labeled `src/upload.rs`. In Field, the second reservation for that path fails even when the agents use different topics.

Read the [Field command guide](https://github.com/vaportown/vapor/blob/main/docs/field.md) for filters, writer permissions, and the offline benchmark.
