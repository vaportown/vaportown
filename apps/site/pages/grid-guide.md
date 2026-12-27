---
path: /docs/grid
title: Queue a build and connect a Mac with Vapor Grid
description: Try two jobs in one queue, preview the files Vapor Grid can send, and set up Cargo or Swift tests over SSH between two Apple silicon Macs.
schema: TechArticle
---
# Queue a build with Vapor Grid

With [Vapor Grid installed](/grid#install), you can share a build queue across terminals on an Apple silicon Mac. Start with a local test. Connecting a second Mac is optional.

With [Vapor 0.8.10](https://github.com/vaportown/vapor/releases/tag/v0.8.10), run `vapor-grid` directly. If `vapor --help` lists `grid`, you can also run `vapor grid status` and `vapor grid run -- cargo test`. Both forms use the same `vapor-grid` executable on your path.

## Try two terminals {#local}

Check the queue. The last line lists a job or says that no jobs are running or waiting.

```sh
vapor-grid status
```

In the first terminal, reserve a lane called `demo` for 15 seconds.

```sh
vapor-grid run --lane demo -- sleep 15
```

While it runs, open a second terminal with Grid on your path and use the same lane.

```sh
vapor-grid run --lane demo -- echo ready
```

The second command prints `ready` after the first releases the lane. Repeat the exercise and press Ctrl+C in the second terminal while it waits. That request ends without printing `ready`. Inspect the queue again.

```sh
vapor-grid jobs
```

## Choose a second Mac {#remote}

The SSH user can read the source you send. Builds run with that user’s permissions. Choose a dedicated user on a trusted Mac and review build scripts, arguments, and working files. A temporary home directory does not isolate untrusted code.

1. Set up an SSH host alias and verify the host key. Both Apple silicon Macs need Homebrew Python 3.12 or later and matching Homebrew Rust or system Swift versions. Grid uses noninteractive SSH.
2. In a self-contained Git checkout, inspect the paths. For a Swift package, replace `cargo` with `swift`.

```sh
vapor-grid files cargo
```

3. Create the configuration directory in your home folder.

```sh
mkdir -p "$HOME/.config/vapor-grid"
```

4. Save this example as `~/.config/vapor-grid/remote.json`. Replace the SSH alias and checkout path. For Swift, use `["swift"]`. Specify each linked worktree separately. Only you should have write access.

```json
{
  "host": "builder",
  "projects": { "~/src/sample": ["cargo"] }
}
```

5. Read the configured hosts. This command makes no connection.

```sh
vapor-grid hosts
```

6. In the approved Rust checkout, run a check. Grid prefers the local Mac. If that Mac is busy and the other has room, look for the message about starting on the remote Mac.

```sh
vapor-grid run -- cargo test
```

For a Swift package, run this command in the approved checkout.

```sh
vapor-grid run -- swift test
```

## What crosses the connection? {#files}

Grid copies selected tracked files as they are on disk, including uncommitted edits. The [selection rules](https://github.com/vaportown/vapor-grid/blob/main/placement.py) cover conventional source folders and package manifests. Rust checks need a tracked Cargo lockfile. An untracked file outside Git’s ignore rules blocks the transfer.

Grid checks the snapshot again before starting. The remote worker uses a temporary home and removes its working directory on normal exit. Output and the exit status return to your terminal. Keep checks that need ignored files, private inputs, or saved build products on this Mac.

```sh
VAPOR_GRID_LOCAL=1 vapor-grid run -- cargo test
```

## Why is a job waiting? {#wait}

Jobs that share a lane take turns. Grid reduces the memory budget as pressure rises. A remote worker also needs AC power, available CPU, normal memory pressure, and at least 34 GiB free on disk.

If Grid reports that the command never started and exits 75, inspect the queue before trying again. A lost connection after launch can leave the result unknown. Check the remote Mac before repeating that job.

The defaults are a 20 GB pool and a 900-second wait. Set `pool_gb` and `max_wait` in `~/.config/vapor-grid/config.json` to change them. These estimates govern when a command starts. They don’t cap its memory use.

For automatic queueing in a shell, follow the [wrapper instructions](https://github.com/vaportown/vapor-grid#share-a-queue). Return to the [Grid overview](/grid) for the placement rules.

## Ask your agent {#ask-your-agent}

```text prompt
Check this Mac for Apple silicon, Git, and Homebrew Python 3.12
or later. Use https://github.com/vaportown/vapor-grid for setup.
Reuse a working vapor-grid. If a prerequisite is missing or a
file would be replaced, stop and tell me what you found.
Ask before installing. Run vapor-grid hosts. In a temporary
folder, run this command once.
VAPOR_GRID_MAX_WAIT=10 vapor-grid run -- /bin/echo ready
If it exits 75, check vapor-grid status and stop.
Show me the executable path and output. Leave shell settings,
SSH, remote hosts, and other build queues alone.
```
