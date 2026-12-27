---
path: /grid
title: Vapor Grid, a command queue for macOS, Linux, and Windows
description: Queue commands across terminals on macOS, Linux, and Windows. Save a check by name and let a trusted computer run it over SSH when yours is busy.
example: grid
---
# Vapor Grid

Queue commands across terminals on macOS, Linux, and Windows. When your computer is busy, a trusted computer can run a saved check over SSH.

[Install Grid](#install) [Ask your agent](#ask-your-agent)

Separate install · [Grid guide](/docs/grid)

## Install Grid {#install}

Already have Grid? Run `vapor-grid hosts`. It lists your hosts without connecting.

### Apple silicon Mac

[Homebrew](https://brew.sh) installs Grid and Python.

```sh
brew install vaportown/tap/vapor-grid &&
  vapor-grid hosts
```

### Windows, Linux, or macOS with uv

Use [uv](https://docs.astral.sh/uv/getting-started/installation/) to install Grid from GitHub with Python 3.13. Run these commands in PowerShell or your terminal.

```sh
uv tool install --python 3.13 https://github.com/vaportown/vapor-grid/archive/refs/heads/main.zip
vapor-grid hosts
```

A fresh install lists your computer and says `Remote checks are off.` If your terminal can’t find Grid, [check the uv tools directory](https://docs.astral.sh/uv/concepts/tools/#the-bin-directory).

On macOS or Linux, [install Vapor](/docs#install) to use Grid in a coding session. The `vapor grid` shortcut looks for the same executable on your path. On Windows, use `vapor-grid` directly.

### Ask your agent {#ask-your-agent}

```text prompt
Set up Vapor Grid for local commands on this computer. Check for vapor-grid first. Follow https://vapor.town/grid#install for this OS. On an Apple silicon Mac, use brew install vaportown/tap/vapor-grid. On Windows or Linux, use uv. Ask before installing or replacing anything. Run vapor-grid hosts and show me the result. Leave shell settings, SSH, and remote hosts alone.
```

## Queue a command {#placement}

Run any executable after `--`. In a Node project with a test script, run this command in two terminals. The second test waits for the first to finish because both use the `web` lane.

```sh
vapor-grid run --lane web -- npm test
```

Use the same lane for jobs that write to the same folder. Jobs in different lanes can run together when the computer has room. [Try the queue in two terminals](/docs/grid#local) without a project.

## Run a check on another computer {#checks}

[Save a check](/docs/grid#checks) to run it by name from any folder. Each computer can use its own command and tools.

```sh
vapor-grid check web
```

Grid tries this computer first. When the lane is free and this computer lacks capacity, Grid can ask a host you chose to run the check. Both computers must approve the name and have a clean checkout at the same commit. Grid sends the name and commit over SSH. Files stay where the check runs.

For Cargo and Swift checks between Macs, you can also [send a source copy](/docs/grid#remote) that includes uncommitted edits. Preview the files before you enable transfers.

## What does Shepherd do? {#shepherd}

[Vapor Shepherd](/docs#shepherd) can check disk space before a build. It can also find unfinished work after you close a pane. Grid schedules commands you submit to its queue.

## Use Grid on its own {#standalone}

Both [install options](#install) work without Vapor or a background service. Inspect capacity, hosts, and jobs with the standalone command.

```sh
vapor-grid status
```

For shell wrappers or a source install, see [Vapor Grid on GitHub](https://github.com/vaportown/vapor-grid#install-from-source).
