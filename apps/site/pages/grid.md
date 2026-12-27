---
path: /grid
title: Vapor Grid, a command queue for macOS, Linux, and Windows
description: Queue commands across terminals on macOS, Linux, and Windows. Save a check by name and let a trusted computer run it over SSH when yours is busy.
example: grid
---
# Vapor Grid

Queue commands across terminals on macOS, Linux, and Windows. When your computer is busy, a trusted computer can run a saved check over SSH.

[Install Grid](#install) [Ask your agent](#ask-your-agent)

Separate install · [Connect a server](/docs/grid#host) · [Grid guide](/docs/grid)

## Install Grid {#install}

On macOS or Linux, [install Vapor](/docs#install) to use `vapor grid` in a coding session. Install Grid separately below. The shortcut calls `vapor-grid` on your path. On Windows, use `vapor-grid` directly.

Grid is a Rust executable. If you have Grid, check `vapor-grid --version`. [Switching from uv or upgrading Homebrew?](/docs/grid#upgrade)

### macOS and Linux

With [Homebrew](https://brew.sh), run this command.

```sh
brew install vaportown/tap/vapor-grid &&
  vapor-grid hosts
```

Without Homebrew, use the [shell installer](https://github.com/vaportown/vapor-grid/blob/main/install.sh) as a regular user on Linux or macOS.

```sh
curl -fsSL https://github.com/vaportown/vapor-grid/releases/latest/download/install.sh | sh
export PATH="$PATH:$HOME/.local/bin"
vapor-grid hosts
```

### Windows x64

Use the [PowerShell installer](https://github.com/vaportown/vapor-grid/blob/main/install.ps1) in a terminal.

```powershell
Invoke-RestMethod https://github.com/vaportown/vapor-grid/releases/latest/download/install.ps1 | Invoke-Expression
vapor-grid hosts
```

Both scripts verify the download against the release checksum. They keep any installed copy and leave your shell profile alone. The path change lasts for this terminal. To use a second terminal, add `.local/bin` under your home folder to your user path or repeat the setup there. A fresh install lists your computer and says `Remote checks are off.`

### Ask your agent {#ask-your-agent}

```text prompt
Set up Vapor Grid for local commands. Check vapor-grid --version first. Follow https://vapor.town/grid#install for my OS. With Homebrew use brew install vaportown/tap/vapor-grid. Ask before installing or replacing anything. Run vapor-grid hosts and show the result. Leave shell settings, SSH, and remote hosts alone.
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

[Set up a Linux server or VPS](/docs/grid#host) with an SSH alias, a dedicated user, and a checkout. Use the same steps on a rented server or a machine you own. After connecting, use `vapor-grid check --remote web` to require that server.

For Cargo and Swift checks between Macs, you can also [send a source copy](/docs/grid#remote) that includes uncommitted edits. Preview the files before you enable transfers.

## What does Shepherd do? {#shepherd}

[Vapor Shepherd](/docs#shepherd) can check disk space before a build. It can also find unfinished work after you close a pane. Grid schedules commands you submit to its queue.

## Use Grid on its own {#standalone}

All [install options](#install) work without Vapor or a background service. Inspect capacity, hosts, and jobs with the standalone command.

```sh
vapor-grid status
```

Download [binaries and checksums](https://github.com/vaportown/vapor-grid/releases/latest) for Intel or Arm Linux, Intel or Apple silicon Macs, and Windows x64. For shell wrappers or a source build, see [Vapor Grid on GitHub](https://github.com/vaportown/vapor-grid).
