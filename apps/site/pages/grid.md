---
path: /grid
title: Vapor Grid, a build queue for Cargo and Swift on Mac
description: Queue builds across terminals on your Mac. Vapor Grid can send Cargo and Swift checks to a trusted second Mac over SSH when yours is busy.
example: grid
---
# Vapor Grid

Run tests on a second Mac when yours is busy. Vapor Grid queues builds across terminals and sends eligible Cargo and Swift checks to a Mac you trust over SSH.

In this example, a local build is using the available memory budget. Grid runs the tests on the other Mac and returns the output to your terminal.

[Install Grid](#install) [Set up a second Mac](/docs/grid#remote)

## Where does a build run? {#placement}

Grid checks the local queue, CPU load, and memory compression before starting a job. It runs the entire command on one machine. You can use it from a shell or a coding agent without running Vapor.

- **This Mac has room.** Grid starts the command here. Builds that share an output folder and profile take turns.
- **This Mac is busy.** For a project you approved, Grid can use one remote slot. The worker checks capacity and compares tool versions before accepting a temporary copy of selected source files.
- **Neither Mac has room.** Grid waits. If the deadline passes, it reports that the command never started and exits 75.

## Install on an Apple silicon Mac {#install}

[Ask your agent](/docs/grid#ask-your-agent) to try Grid locally, or follow the steps below.

You need Git and Homebrew Python 3.12 or later. The launcher uses `/opt/homebrew/bin/python3`. Clone the [MIT-licensed source](https://github.com/vaportown/vapor-grid) into a new directory.

```sh
git clone --depth 1 https://github.com/vaportown/vapor-grid.git "$HOME/.local/share/vapor-grid"
```

Link the command into your personal bin directory. If that name is taken, inspect the link before changing it.

```sh
mkdir -p "$HOME/.local/bin" &&
  ln -s "$HOME/.local/share/vapor-grid/grid.py" "$HOME/.local/bin/vapor-grid"
```

Add that directory to this shell and check the configuration.

```sh
export PATH="$HOME/.local/bin:$PATH"
vapor-grid hosts
```

```text
local   This Mac
Remote checks are off.
```

[Try a local queue in two terminals](/docs/grid#local) before connecting a second Mac.

## Which checks can leave this Mac? {#checks}

Grid can send Cargo check, Clippy, Cargo test, and Swift test to an approved host. For an ordinary build, the output stays local. Choose `--verify-only` only when you can discard the build products.

Grid sends selected tracked files with uncommitted changes. Run this in a Rust checkout to inspect the paths without sending anything.

```sh
vapor-grid files cargo
```

Review the contents too. Code runs with the remote user’s permissions. [Choose a trusted checkout and host](/docs/grid#remote) before enabling remote checks.

If you already keep the right revision on another machine and want every run there, run the command in an SSH session. Use Grid when the local queue should decide where a check runs.

## What does Shepherd do? {#shepherd}

[Vapor Shepherd](/docs#shepherd) can check disk space before a build. In a Vapor source build, it can also find unfinished work after you close a pane. Grid schedules commands you submit to its queue. A Shepherd check alone sends no builds to another computer.

[Read the Grid guide](/docs/grid) or [explore the Vapor documentation](/docs).
