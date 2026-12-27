# Why git worktree prune leaves unfinished files alone

Vapor Shepherd

An agent’s pane closes before it commits. Use Git to find the unfinished work and Vapor Shepherd to trace it to a session when you’ve lost the folder.

A coding agent leaves a file behind. You run `git worktree prune --dry-run --verbose`. Git prints nothing. Is it safe to delete the folder?

No. [Git keeps a record](https://git-scm.com/docs/git-worktree) of each linked working directory. Pruning removes stale records for worktrees whose directories are gone. The directory you care about is right there on disk, complete with a file that nobody has committed.

## Get an empty result with a file at risk {#prune}

Start with a disposable repository. The first commit contains no files. The second worktree adds one.

```sh
(
  cd "$(mktemp -d)" || exit 1
  git init -q -b main api
  cd api || exit 1
  git -c user.name=Ada -c user.email=ada@example.com commit -q --allow-empty -m start
  git worktree add -q -b fix ../fix
  printf 'keep me\n' > ../fix/test.txt
  git worktree list
  git worktree prune --dry-run --verbose
  git -C ../fix status --short
)
```

The list shows two folders at the same commit. The prune preview has nothing to report. The last command shows the line that matters.

```text
?? test.txt
```

Git has no copy of that file in either branch. A branch comparison would miss it too. If you know the directory, start with `git status` there. Check for ignored files you need and local commits you haven’t pushed before [removing a worktree](/docs/git-worktrees-for-coding-agents#finish).

## Which terminal left it there? {#ownership}

Suppose you have twenty worktrees. You remember closing a pane in [Rex](https://www.superlogical.com/rex) halfway through an agent’s reply. You can’t remember which directory it used.

[Vapor Shepherd](/docs#shepherd) starts from sessions Vapor knows about. Run this in a trusted project with the Vapor service running. The sweep starts no agent and deletes no files.

```sh
vapor shepherd sweep --dir .
```

Here’s a control you can try. Run the sweep from the `fix` folder in the example with a fresh Vapor service that has never seen the repository. We did this with [this release of Vapor](https://github.com/vaportown/vapor/releases/tag/v0.8.14). It found zero sessions and reported zero findings. Git reported `?? test.txt` before and after the sweep.

What changes when a session closes in Rex with unfinished work? In [Vapor’s test for that case](https://github.com/vaportown/vapor/blob/v0.8.14/crates/vapor-core/src/shepherd_sweep.rs#L1297-L1327), Shepherd reports `closed_in_rex_with_work`. The details include untracked files and unpushed commits. You have a place to resume the investigation.

## What if somebody took over? {#shared}

A second agent can open the same directory and write a new file after the first pane closed. Git can tell you the file is there. Its presence says little about which agent wrote it.

In the [adjacent test](https://github.com/vaportown/vapor/blob/v0.8.14/crates/vapor-core/src/shepherd_sweep.rs#L1329-L1346), a live session shares the checkout. Shepherd leaves those changes out of the old sessions’ reports. Ask the live agent what it needs before moving anything.

A quiet sweep can mean someone is already working in the directory. A quiet prune can mean the directory exists. Either way, look inside before you remove it.
