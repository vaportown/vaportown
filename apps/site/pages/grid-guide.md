---
path: /docs/grid
title: Queue commands and share checks with Vapor Grid
description: Try the queue in two terminals on macOS, Linux, or Windows. Save a command, use a trusted SSH host, or send a Cargo or Swift source copy between Macs.
schema: TechArticle
---
# Queue commands with Vapor Grid

[Install Grid](/grid#install) on macOS, Linux, or Windows. Grid runs locally until you choose a host. On Windows, use `vapor-grid` in PowerShell. On macOS or Linux, [Vapor](/docs#install) can call the same executable with `vapor grid`.

## Upgrade Grid {#upgrade}

Run `vapor-grid --version`. If you installed Grid with Homebrew, run `brew upgrade vaportown/tap/vapor-grid`. To switch from the Python package, run `uv tool uninstall vapor-grid`, then [install the Rust executable](/grid#install). Keep your settings and queue. Use the optional [Mac wrappers](#remote) for source copies.

## Try two terminals {#local}

With [Node.js](https://nodejs.org/en/download) installed, reserve a lane called `demo` for 15 seconds. This example works in an empty folder.

```sh
vapor-grid run --lane demo -- node -e "setTimeout(() => {}, 15000)"
```

While it runs, open a second terminal and use the same lane.

```sh
vapor-grid run --lane demo -- node -e "console.log('ready')"
```

The second command prints `ready` after the first releases the lane. Repeat the exercise and press Ctrl+C in the second terminal while it waits. That request ends without printing `ready`. Inspect the queue again.

```sh
vapor-grid jobs
```

Use any executable after `--`. For example, reserve 4 GB to run a Python test suite. Replace `python` with `python3` if needed. Jobs in another lane can start if there’s room.

```sh
vapor-grid run --mem 4 --lane api -- python -m unittest discover
```

## Save a check {#checks}

In a Node project with a test script, save the command. You can list and run it from any folder.

```sh
vapor-grid save web -- npm test
vapor-grid check
vapor-grid check web
```

Each check uses its name as the default lane and reserves 2 GB. Add `--mem 1` or `--lane shared` before `--` to change those defaults. To edit or remove a check, open `.config/vapor-grid/checks.json` under your home folder. Keep that file outside the checkout and writable only by you.

## Connect a Linux server or VPS {#host}

For one command on a server, try `ssh builder hostname`. For a repeatable check on the same commit, connect a dedicated checkout. Grid uses SSH on your configured port. It needs no cloud provider API, extra listening port, or daemon.

### Install on the server

Use a trusted server and a dedicated user without root access. Any approved command can read that user’s files and write to the checkout. Anyone who can sign in as that user can request an approved check.

Configure an [OpenSSH alias](https://man.openbsd.org/ssh_config.5#Host) called `builder` with the host, user, and key. Verify the server key from a trusted source on first login. On Windows, use the OpenSSH client. Test a noninteractive login from your computer.

```sh
ssh -o BatchMode=yes builder hostname
```

On Linux x86-64 or Arm64 with curl and SHA-256 tools, Grid can install its own executable. Run this on your computer. It verifies the release checksum and keeps any installed copy. It leaves SSH, shell profiles, repositories, and project dependencies alone.

```sh
vapor-grid setup builder
```

### Approve the check on the server

Install Git, your project’s tools, and dependencies there. Prepare a dedicated checkout at the same commit as your local one. Enter its root on the server and approve the command for that user. In this example the test fits in 1 GB. If Grid is on your path, you can omit `~/.local/bin/`.

```sh
~/.local/bin/vapor-grid allow web --mem 1 -- npm test
```

### Connect from your computer

In your local Git root, run this command. It verifies approval, the Git commit, and capacity without starting the check. Look for `Matched web on builder. No command ran.` You can repeat it for the same settings.

```sh
vapor-grid connect builder web -- npm test
```

To test the server even when this computer is idle, require the remote host. If it refuses, Grid exits without a local retry.

```sh
vapor-grid check --remote web
```

Use `vapor-grid check web` for local preference. Grid can ask the server to run the check when the lane is free and this computer lacks capacity. A busy lane waits. Use `VAPOR_GRID_LOCAL=1` to disable SSH.

Grid sends the check name and commit. Each computer chooses its own command, environment, and dependencies. Both Git roots must have the same commit with no reported changes or untracked files. Update the checkouts yourself. Ignored files and tool versions can differ. Output and the exit code come back. Files stay on the computer that ran the check.

### Diagnose a refusal

Check the SSH user’s noninteractive path, the approved command, and `git status` in both checkouts. For a server with little RAM, check its queue.

```sh
ssh builder .local/bin/vapor-grid status
```

An incoming job must fit the pool and available Linux memory. Grid reads [cgroup v2 limits](https://docs.kernel.org/admin-guide/cgroup-v2.html) under `/sys/fs/cgroup` when present. Choose a reservation that covers the job. Exit 75 means Grid may have declined the job. After an SSH disconnect, inspect the server before retrying.

### Ask your agent {#ask-your-agent}

```text prompt
Help me connect my server to Vapor Grid using https://vapor.town/docs/grid#host. Confirm the SSH alias, dedicated user, project, and check with me. Ask before changing either computer. Stop on an unknown host key or different Git commits. Install Grid, approve the agreed command, and test the connection. Show me the probe result before running any job. Leave SSH settings, credentials, and firewall rules alone.
```

## Send a Cargo or Swift source copy between Macs {#remote}

Use the [Python wrappers for Mac](https://github.com/vaportown/vapor-grid#install-the-mac-wrappers) on both Macs for a check that needs uncommitted edits. These commands use that installation and its separate configuration.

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

## Which files cross between Macs? {#files}

Grid copies selected tracked files as they are on disk, including uncommitted edits. The [selection rules](https://github.com/vaportown/vapor-grid/blob/main/placement.py) cover conventional source folders and package manifests. Rust checks need a tracked Cargo lockfile. An untracked file outside Git’s ignore rules blocks the transfer.

Grid checks the snapshot again before starting. The remote worker uses a temporary home and removes its working directory on normal exit. Output and the exit status return to your terminal. Keep checks that need ignored files, private inputs, or saved build products on this Mac.

```sh
VAPOR_GRID_LOCAL=1 vapor-grid run -- cargo test
```

## Why is a job waiting? {#wait}

Jobs that share a lane take turns. Grid reduces the memory budget as pressure rises. The Mac that receives a source copy also needs AC power, available CPU, normal memory pressure, and at least 34 GiB free on disk.

If Grid reports that the command never started and exits 75, inspect the queue before trying again. A lost connection after launch can leave the result unknown. Check the other computer before repeating that job.

The default wait is 900 seconds. The default pool is 20 GB. Grid lowers it to fit smaller Linux and Windows computers. Set `pool_gb` and `max_wait` in `~/.config/vapor-grid/config.json` to change them. These estimates govern when a command starts. They don’t cap its memory use.

For automatic queueing with a source install, follow the [wrapper instructions](https://github.com/vaportown/vapor-grid#share-a-queue). Return to the [Grid overview](/grid) for the placement rules.
