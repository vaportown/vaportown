# How to catch a rewritten Codex request

Engineering

Changing “verify” to “cancel” leaves the file size unchanged. A test shows how to catch the edit even when the modification time matches too.

Suppose you ask Codex, a coding agent, to check a release budget. Then you cancel the check. A test simulates that correction by replacing one word in the saved request.

```text
verify release budgets
cancel release budgets
```

Both instructions take up 22 bytes. The test edits the file in place and restores its modification time. A program that checks the name, size, and modification time will miss the correction.

To catch the change, read the same bytes again. If the file has grown, stop the comparison where the file used to end.

## How an old instruction survives {#why-velocity-breaks-manual-qa}

Codex saves the conversation on disk. If Codex [hits a usage limit](/blog/rex-and-the-layer-above-the-harness), a second copy of the program can use that file to pick up the work. [Vapor](/), a terminal tool for running coding agents, can start that second copy on another login.

In [the terminal test](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L11665-L11690), Vapor copies the conversation while it says “verify.” The test writes “cancel” to the original file while the second copy of Codex starts. Unless Vapor checks again, the new process will get the wrong job.

Stopping every switch when the file changes would catch this edit. It would also interrupt a switch whenever Claude Code, another agent Vapor runs, adds a title to a conversation.

## Where the comparison should end {#checkpoint}

On macOS and Linux, [Vapor also records `ctime`](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-os/src/private_file.rs#L452-L462), the time the file’s status last changed. Restoring the modification time can change `ctime`. That’s a reason to look again.

Imagine a file grows from 600 bytes to 650. Comparing the last 600 bytes of each version shifts the second sample by 50 bytes. Adding a line at the end would look like a rewrite.

Vapor saves a **digest**, a short value computed from the bytes it read. When the timestamps change, [Vapor compares the same stretch again](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-providers/src/stage.rs#L148-L165). These two conditions control the comparison, with line breaks added.

```rust
    && self.end.is_some()
    && current.digest_end(
        before.byte_len
    ) == self.end
```

The first line checks for a saved digest. Then `before.byte_len` stops the second read at byte 600. If it’s the same file and the digests match, Vapor can inspect the 50 new bytes separately.

To keep the wait short, [Vapor 0.8.7 reads at most 4 MiB](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-providers/src/stage.rs#L62-L104) for each digest, ending at the old file length. A same-length edit earlier in the file can escape this check. In the test, “cancel” falls inside that window. The digest changes, so Vapor discards the copy and can try again.

## Which changes stop a switch? {#tla-model-checking}

A new answer means the original has made progress. Vapor withdraws the pending switch and keeps the original agent in the terminal. A Claude Code title alone lets the switch proceed. The [tests for new rows](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-providers/src/stage.rs#L1471-L1527) also try a partial line. Vapor treats it as a change.

The [formal model of the switch](https://github.com/vaportown/vapor/blob/v0.8.7/specs/InPlaceRotation.tla#L238-L259) can check how Vapor responds to a change. It takes the answer to “Did the conversation advance?” as an input. To find out whether the file reader recognized the edit, the test has to inspect the instruction the next process receives.

## Check which instruction Codex receives {#deterministic-simulation}

In a [Vapor 0.8.7 source checkout](https://github.com/vaportown/vapor/tree/v0.8.7) on macOS or Linux, use stable Rust to run the terminal test. It uses two stand-ins for Codex and needs no subscription. The test runner puts longer cases behind `--ignored`.

```sh
cargo test -p vapor --test e2e_pty_rotation -- \
  --ignored same_size_and_mtime
```

Look for one passing test. A run with zero tests skips the example. The test writes the correction as the second copy starts. It [checks the instruction passed to Codex](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L11842-L11880) against “cancel release budgets.”

In a second test, the original Codex process starts a new reply during the switch.

```sh
cargo test -p vapor --test e2e_pty_rotation -- \
  --ignored original_progress_during_admission
```

That case should also pass. This time [the test requires the original login to stay active](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L11794-L11828) and the second process to receive no instruction.
