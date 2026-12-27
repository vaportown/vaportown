---
path: /docs/git-worktrees-for-coding-agents
title: Git worktrees for parallel coding agents
description: Give Claude Code and Codex separate branches in two terminals. Check what Git isolates, spot an overlap in one file, and keep unfinished work.
styles: .prose pre code { white-space: pre-wrap; overflow-wrap: anywhere; } .prose p code { overflow-wrap: anywhere; }
---
# Git worktrees for coding agents

One agent is fixing a flaky upload. Another is writing its regression test. Give each a separate working folder and branch. Both start from the same commit and can edit files without changing what the other agent sees.

[Git worktrees](https://git-scm.com/docs/git-worktree) give you that separation with one repository. You can follow this example with Git and two terminals. If you prefer to start from a client, see [Claude Code worktrees](https://code.claude.com/docs/en/worktrees) or [Codex worktrees](https://learn.chatgpt.com/docs/environments/git-worktrees).

## Start from the same commit {#start}

In the first terminal, go to the root of a repository with a commit. Inspect the checkout and any linked folders.

```sh
git status --short
git worktree list
git rev-parse --short HEAD
```

If the branches or folders below already exist, use other names throughout. Leave any uncommitted edits in place. The new folders start from the commit at `HEAD` and won’t contain those edits.

```sh
git worktree add -b upload-fix ../upload-fix HEAD
git worktree add -b upload-test ../upload-test HEAD
git worktree list
```

Look for three rows with the same commit. Your folder names, first branch, and commit will differ.

```text
/example/app          a13b041 [main]
/example/upload-fix   a13b041 [upload-fix]
/example/upload-test  a13b041 [upload-test]
```

## Give each agent a folder {#terminals}

In the first terminal, enter the fix branch and check it before starting Claude Code.

```sh
cd ../upload-fix
git branch --show-current
```

In the second terminal, start from the original repository root and enter the test branch before starting Codex.

```sh
cd ../upload-test
git branch --show-current
```

The first terminal should say `upload-fix` and the second `upload-test`. Start each client in its own folder. In [Vapor](/docs#prompt), verify the folder under the prompt before sending it.

Give the first agent a narrow brief such as “Find why the upload retries before the lock clears. Change the retry logic only.” Give the other “Write a failing test for the early retry. Leave the implementation alone.” Decide which agent will run the combined test.

## Catch an overlap before either agent merges {#overlap}

In each terminal, inspect what changed. The first command includes untracked files. The second lists tracked files that differ from the starting commit if you have yet to commit.

```sh
git status --short
git diff --name-only HEAD
```

If both lists include `src/upload.rs`, compare the intended edits. One agent may need to wait or move its test to another file. Separate worktrees can produce a merge conflict. They also share the machine’s ports and any external test database. Give each server its own port and each test run its own disposable data.

To check for overlap before editing, [download Vapor Field](/field#install). The commands below run in terminals outside Vapor. In a [Vapor session](/field#vapor), use `vapor field` without `--as fix`. Your session ID takes the place of `local:fix`.

In the fix folder, reserve the file.

```sh
vapor-field --as fix work upload.retry "Fix the early retry." --file src/upload.rs
```

In the test folder, look up the same path.

```sh
vapor-field find --file src/upload.rs
```

You should see `local:fix` and the expiry time. A second reservation on the file fails. The file remains editable. If you made two independent clones, each has its own board. In the fix folder, finish with `vapor-field --as fix done NUMBER` using the work number it printed.

## Keep the changes you need {#finish}

Once both branches have commits, run these commands from the original checkout to see what each branch changed since it diverged.

```sh
git diff --stat HEAD...upload-fix
git diff --stat HEAD...upload-test
git worktree list
```

Review and test the combined changes before merging. A branch comparison leaves out uncommitted work. Return to each folder and check `git status --short` before you remove a worktree.

Leave both worktrees in place if a client is running or you need any local files, including ignored files. After you’ve saved your work and stopped the clients, run `git worktree remove ../upload-test` from the original checkout to remove the test folder. Git keeps the branch. If Git reports local changes, inspect them in that folder and leave it in place until you know what to keep.

For a manager that starts agents and checks their work over time, [start a mission](/docs#missions).

If a pane closed before the agent committed, [find the files a prune preview misses](/blog/git-worktree-prune-agent-cleanup).
