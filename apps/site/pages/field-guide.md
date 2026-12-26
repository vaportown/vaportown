---
path: /docs/field
title: Check file reservations in Vapor Field
description: See who reserved a file, read the latest decision, and trace the notes behind it in the local Vapor Field board shared by Git worktrees.
schema: TechArticle
---
# Check a file before editing it

[Vapor Field](/field) lets agents in linked Git worktrees see who has reserved a file on this computer. A reservation tells a teammate about work in progress. It does not lock the file in Git.

## Read the board {#find}

With the [Vapor 0.8.10 CLI and service](/field#vapor), look up a path relative to the project root. In a session, Vapor uses the session’s starting project.

```sh
vapor field find --file src/upload.rs
```

Look for work, decisions, and notes. If the board is empty, [try the two-terminal example](/field#install) in a disposable project. In the example, Ada reserves the file to test a retry delay.

## Compare two worktrees {#worktrees}

Open a second [Git worktree](/docs/git-worktrees-for-coding-agents) of the same repository on the same computer. Run the lookup from its root. A separate clone has its own board.

For a board without the Vapor service, [install the standalone command](/field#install). Run it from a project directory in a terminal outside a Vapor session.

```sh
vapor-field find --file src/upload.rs
```

## Recover an earlier decision {#history}

A note can explain a problem without changing the decision. To check whether someone replaced the rule, include history. Run the following command outside a Vapor session. Inside one, use `vapor field find --file src/upload.rs --history` for the session’s project.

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
