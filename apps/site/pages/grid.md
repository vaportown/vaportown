---
path: /grid
title: Vapor Grid, a build queue for Cargo and Swift on Mac
description: Queue builds across terminals on your Mac. Vapor Grid can send Cargo and Swift checks to a trusted second Mac over SSH when yours is busy.
example: grid
---
# Vapor Grid

Queue builds on your Mac. Send Cargo or Swift checks to a trusted second Mac over SSH when yours is busy.

[Install Grid](#install) [Ask your agent](#ask-your-agent)

Apple silicon · Separate install · [Grid guide](/docs/grid)

## Install Grid on this Mac {#install}

[Homebrew](https://brew.sh) installs Grid and Python. The second command lists your hosts without connecting.

```sh
brew install vaportown/tap/vapor-grid &&
  vapor-grid hosts
```

Already have Grid? Run `vapor-grid hosts` alone. A fresh install shows two lines.

```text
local   This Mac
Remote checks are off.
```

To queue builds in a coding session, [install Vapor](/docs#install). Vapor 0.8.13 uses the same Grid command on your path.

```sh
vapor grid status
```

### Ask your agent {#ask-your-agent}

```text prompt
Set up Vapor Grid for local builds on this Apple silicon Mac. Reuse a working vapor-grid. If it’s missing, ask before running brew install vaportown/tap/vapor-grid. If Homebrew is missing or a file would be replaced, stop and tell me. Run vapor-grid hosts and show me the result. Leave shell settings and SSH alone.
```

[Try the queue in two terminals](/docs/grid#local) before you [connect a second Mac](/docs/grid#remote).

## Where does a build run? {#placement}

Grid checks the local queue, CPU load, and memory compression before starting a job. It runs the entire command on one machine.

- **This Mac has room.** Grid starts the command here. Builds that share an output folder and profile take turns.
- **This Mac is busy.** For a project you approved, Grid can use one remote slot. The worker checks capacity and compares tool versions before accepting a temporary copy of selected source files.
- **Neither Mac has room.** Grid waits. If the deadline passes, it reports that the command never started and exits 75.

## Which checks can leave this Mac? {#checks}

Grid can send Cargo check, Clippy, Cargo test, and Swift test to an approved host. For an ordinary build, the output stays local. Choose `--verify-only` only when you can discard the build products.

Grid sends selected tracked files with uncommitted changes. Run this in a Rust checkout to inspect the paths without sending anything.

```sh
vapor grid files cargo
```

Review the contents too. Code runs with the remote user’s permissions. [Choose a trusted checkout and host](/docs/grid#remote) before enabling remote checks.

If you already keep the right revision on another machine and want every run there, run the command in an SSH session. Use Grid when the local queue should decide where a check runs.

## What does Shepherd do? {#shepherd}

[Vapor Shepherd](/docs#shepherd) can check disk space before a build. It can also find unfinished work after you close a pane. Grid schedules commands you submit to its queue. A Shepherd check alone sends no builds to another computer.

## Use Grid on its own {#standalone}

The same Homebrew install works without Vapor or a background service. If `vapor --help` doesn’t list `grid`, use `vapor-grid` directly.

```sh
vapor-grid status
```

For shell wrappers or a source install, see [Vapor Grid on GitHub](https://github.com/vaportown/vapor-grid#install-from-source).
