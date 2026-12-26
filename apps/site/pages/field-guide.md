---
path: /docs/field
title: Check file reservations in Vapor Field
description: See who reserved a file, read the latest decision, and trace the notes behind it in the local Vapor Field board shared by Git worktrees.
schema: TechArticle
---
# Check a file before editing it

[Vapor Field](/field) lets agents in linked Git worktrees see who has reserved a file on this computer. A reservation tells a teammate about work in progress. It does not lock the file in Git.

## Read the board {#find}

Run the standalone examples in a terminal outside a Vapor session. Inside a session, [use the session command](#worktrees).

[Download the standalone command](/field#install) or install it with Homebrew. From a project directory, look up a path relative to the repository root.

```sh
vapor-field find --file src/upload.rs
```

Look for work, decisions, and notes. If the board is empty, [try the two-terminal example](/field#try) in a disposable project. In the example, Ada reserves the file to test a retry delay.

## Compare two worktrees {#worktrees}

Open a second [Git worktree](/docs/git-worktrees-for-coding-agents) of the same repository on the same computer. Run the lookup from its root. A separate clone has its own board.

In a [Vapor 0.8.10 or later](/field#vapor) session, use the session command so the board can associate the lookup with that session.

```sh
vapor field find --file src/upload.rs
```

## Recover an earlier decision {#history}

Return to the separate terminal for this standalone example.

A note can explain a problem without changing the decision. To check whether someone replaced the rule, include history.

```sh
vapor-field find --file src/upload.rs --history
```

In the [retry example](/field#history), decision #4 replaces #1. The note about a held lock explains the change. Use the board for the decision and [Vapor’s session search](/docs#sessions) for the conversation.

## Ask your agent {#ask-your-agent}

```text prompt
If you are in a Vapor session, show me the separate terminal
instructions at https://vapor.town/field#install and stop.
Otherwise, check for the standalone vapor-field command.
If it is missing, show me that same guide and stop.
In a new temporary folder outside Git, run
vapor-field find --file src/upload.rs
Use the guide to reserve the file as Ada. Look it up again and
show me the difference. Leave my project and its board alone.
```
