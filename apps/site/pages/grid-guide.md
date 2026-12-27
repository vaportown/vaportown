---
path: /docs/grid
title: Queue commands and share checks with Vapor Grid
description: Try the queue in two terminals on macOS, Linux, or Windows. Save a command, use a trusted SSH host, or send a Cargo or Swift source copy between Macs.
schema: TechArticle
---
# Queue commands with Vapor Grid

[Install Grid](/grid#install) on macOS, Linux, or Windows. Grid runs locally until you choose a host. On Windows, use `vapor-grid` in PowerShell. On macOS or Linux, [Vapor](/docs#install) can call the same executable with `vapor grid`.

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

To run `npm test` from any folder, save this example in `.config/vapor-grid/checks.json` under your home folder (`$HOME` in PowerShell). Create the folder if needed. Keep the file outside your project and writable only by you. Add to any checks you have there. Change `cwd` to the folder with your test script.

```json
{
  "web": {
    "cwd": "~/src/web",
    "command": ["npm", "test"],
    "lane": "web",
    "mem": 4
  }
}
```

List the names, then run `web`. Each item in `command` is one argument. If you omit `lane` or `mem`, Grid uses the check name or 2 GB, respectively.

```sh
vapor-grid check
vapor-grid check web
```

## Let a trusted computer run a check {#host}

Use this option for a check that can run in a separate checkout. Grid prefers your computer. It tries the other computer only when the lane is free and this computer lacks capacity. A busy lane waits its turn.

1. Install Grid, Git, and the project’s tools on the other computer. Use a dedicated user and checkout. The command can read that user’s files and write to the checkout.
2. Save a check named `web` there with that computer’s own folder and command. Add `"accept": true` inside `web`. Only approve commands you trust everyone who can sign in as that user to run.
3. Set up an SSH alias such as `builder` and verify the host key. Make sure `vapor-grid` is on the remote user’s path for noninteractive SSH. On Windows, use the OpenSSH client.
4. From your computer, confirm `web` appears as an incoming check. Add `"host": "builder"` inside your local `web` entry.

```sh
ssh builder vapor-grid check
```

Run `vapor-grid check web` again. Both folders must be Git checkout roots at the same commit with no reported changes or untracked files. Grid sends the check name and commit over SSH. Output and the exit code come back. Files, environment variables, and dependencies stay on each computer. Ignored files and tool versions can differ.

Remove `host` or set `VAPOR_GRID_LOCAL=1` to keep a run local. Use `vapor-grid hosts` to see which names this computer accepts and where it can send checks.

## Send a Cargo or Swift source copy between Macs {#remote}

Use this option for a check that needs uncommitted edits. It has its own configuration and file selection rules.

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

The defaults are a 20 GB pool and a 900-second wait. Set `pool_gb` and `max_wait` in `~/.config/vapor-grid/config.json` to change them. These estimates govern when a command starts. They don’t cap its memory use.

For automatic queueing with a source install, follow the [wrapper instructions](https://github.com/vaportown/vapor-grid#share-a-queue). Return to the [Grid overview](/grid) for the placement rules.

## Ask your agent {#ask-your-agent}

```text prompt
Set up Vapor Grid for local commands on this computer. Check for vapor-grid first. Follow https://vapor.town/grid#install for this OS. On an Apple silicon Mac, use brew install vaportown/tap/vapor-grid. On Windows or Linux, use uv. Ask before installing or replacing anything. Run vapor-grid hosts and show me the result. Leave shell settings, SSH, and remote hosts alone. If Node.js is on my path, try the two-terminal example at https://vapor.town/docs/grid#local in a temporary folder. Show me the result. If the queue times out, run vapor-grid status and stop.
```
