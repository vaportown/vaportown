# How to tell when a Codex session changed during a switch

Engineering

A second copy of Codex can start with an outdated request. Compare the same part of the transcript twice to catch an edit that leaves the file size unchanged.

Codex saves your conversation in a file called a **transcript**. If you [hit a usage limit](/blog/rex-and-the-layer-above-the-harness) and switch logins, a second copy of Codex can use that file to pick up where you left off.

Starting the second copy takes time. What if the first one saves a reply in the meantime? You could end up waiting for an answer that’s already on disk.

[Vapor](/), a terminal tool for running coding agents, checks the original transcript again before it switches. To detect a new reply, it could look at the file size. But what if a more important change leaves the size exactly the same?

## Can you trust the file size? {#why-velocity-breaks-manual-qa}

In [a terminal test](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L11665-L11690), Vapor copies a request while it says “verify.” As the second copy of Codex starts, the test replaces the first word in the original file.

```text
verify release budgets
cancel release budgets
```

Both instructions take up 22 bytes. The test also restores the file’s modification time. A program that checks the name, size, and modification time would send Codex the opposite of the latest instruction.

The test forces an edit in place to see whether Vapor catches it. A new reply usually adds a line to the file. The comparison has to work in both cases.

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

To keep the wait short, [Vapor reads at most 4 MiB](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-providers/src/stage.rs#L62-L104) for each digest, ending at the old file length. A same-length edit earlier in the file can escape this check. In the test, “cancel” falls inside that window. The digest changes, so Vapor discards the copy and can try again.

## Which changes stop a switch? {#tla-model-checking}

A new answer means the original has made progress. Vapor withdraws the pending switch and keeps the original agent in the terminal. For Codex, every added line counts as a change. For Claude Code, Vapor can recognize [a line that only sets the title](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-providers/src/stage.rs#L1471-L1527) and let the switch proceed. If the line ends halfway through, Vapor treats it as a change.

A message waiting for the next turn can follow the switch. In [a Claude Code test](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L15627-L15650), the original process queues a notification while the next one starts. The test verifies that the new process receives the message once.

The [formal model of the switch](https://github.com/vaportown/vapor/blob/v0.8.7/specs/InPlaceRotation.tla#L238-L259) can check how Vapor responds to a change. It takes the answer to “Did the conversation advance?” as an input. To find out whether the file reader recognized the edit, the test has to inspect the instruction the next process receives.

## Check which instruction Codex receives {#deterministic-simulation}

In [the Vapor source used for this example](https://github.com/vaportown/vapor/tree/v0.8.7) on macOS or Linux, use stable Rust to run the terminal test. It uses two stand-ins for Codex and needs no subscription. The test runner puts longer cases behind `--ignored`.

```sh
cargo test -p vapor --test e2e_pty_rotation -- \
  --ignored same_size_and_mtime
```

Look for one passing test. A run with zero tests skips the example. The test writes the correction as the second copy starts. It [checks the file Vapor gives Codex](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L11842-L11880) for the corrected request, “cancel release budgets.”

In a second test, the original Codex process starts a new reply during the switch.

```sh
cargo test -p vapor --test e2e_pty_rotation -- \
  --ignored original_progress_during_admission
```

That case should also pass. This time [the test requires the original login to stay active](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L11794-L11828) and the second process to receive no instruction.
