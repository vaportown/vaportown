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

In a [Vapor 0.8.13 or later](/field#vapor) session, use the session command so the board can associate the lookup with that session.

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

## Open decisions on another computer {#transfer}

With [Hosted Field](/pricing#hosted-field), you can read saved decisions while the computer that wrote them is off. Each board is a copy. Saving one does not change the local board.

Outside a Vapor session, run this command in your project. It prints up to 25 current decisions.

```sh
vapor-field --kind decision --json
```

In [Hosted Field](/account), paste the output and choose **Preview records**. The preview stays in your browser. Review the text, links, and paths, select the records, name the board, and save it. [Check what leaves your computer](/privacy#hosted-field) before you save.

If the output says `"more": true`, save it to a private file outside Git. Add `--page 2` and save each following page separately. Choose the files together to preview them as one board.

On the other computer, sign in with the same email. Search by topic, file, or words in the decision. Check that a decision fits the branch you’re editing. If another device has replaced the board, refresh to see the latest copy before saving again.

### Restore a copy locally

Install the standalone command, download the board, and [download the Python helper](/field-transfer.py). Save both downloads in a private folder. From the receiving project, use the paths to your downloads. Preview the restore before adding `--apply`.

```sh
python3 ~/Downloads/field-transfer.py restore ~/Downloads/board.json
python3 ~/Downloads/field-transfer.py restore ~/Downloads/board.json --apply
```

The helper adds one record at a time as `local:imported` with a new timestamp. It skips matching content and stops on a conflicting decision. If interrupted, preview and run it again. During a restore, a local process monitor may see the text in command arguments.

To move decisions and notes together, export to a new private file. The helper also works without a subscription. You can transfer the file yourself.

```sh
python3 ~/Downloads/field-transfer.py export ~/Downloads/field-copy.json
```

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
