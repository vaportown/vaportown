# How Vapor catches a rewritten Codex request

Engineering

A test replaces “verify” with “cancel” while Codex switches logins. Vapor detects the edit even though the file size and modification time match.

A developer asks Codex to verify release budgets. Codex [hits a usage limit](/blog/rex-and-the-layer-above-the-harness). While Vapor prepares a second login, the developer changes the request. The replacement must see the correction before it starts work.

In [Vapor’s terminal test](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L11665-L11690), the two instructions take up exactly the same space.

```text
verify release budgets
cancel release budgets
```

The test writes the second instruction into the same file and restores its modification time. A program that checks only the file name, size, and modification time will send the wrong instruction.

## Why check the conversation twice? {#why-velocity-breaks-manual-qa}

Codex records a conversation in a file. Vapor reads it to prepare the next process. Starting that process takes time, and the original one can keep writing.

The simplest rule would be to abandon the switch whenever the file changes. But Claude Code, which also runs under Vapor, can append a title while it waits. If a title counted as a reply, the user could be stuck at a limit while a second subscription sat idle.

Vapor asks two questions in order. Did the client append to the old conversation or change what was already there? If it appended, do the new rows represent another turn?

## Read up to the old end {#checkpoint}

Restoring a file’s modification time doesn’t restore every timestamp. On macOS and Linux, [Vapor also records `ctime`](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-os/src/private_file.rs#L452-L462), the time the file’s metadata changed. That gives Vapor a reason to look again. It needs to know whether the words changed.

Imagine the file grew from 600 bytes to 650. Comparing the last 600 bytes of each file would shift the second sample by 50 bytes. Even an ordinary append would look like an edit.

Instead, Vapor saves a digest, a value computed from the original bytes. When the timestamps change, [Vapor compares the same stretch again](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-providers/src/stage.rs#L148-L165). Here are the two conditions that check the digest, with line breaks added.

```rust
    && self.end.is_some()
    && current.digest_end(
        before.byte_len
    ) == self.end
```

The first condition checks that Vapor captured a digest. In the second, `before.byte_len` tells Vapor to stop at byte 600. If the file identity and digest match, Vapor can inspect the 50 new bytes separately.

There’s a cost to doing that while someone waits at a terminal. [Vapor 0.8.7 reads at most 4 MiB](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-providers/src/stage.rs#L62-L104) ending at the old length for each digest. A same-length edit earlier in a long transcript can escape this check. The test changes the recent request, inside that window. The digest differs, so Vapor discards the prepared copy.

## Which changes stop a switch? {#tla-model-checking}

A new answer means the original has made progress. Vapor withdraws the pending switch and keeps the original client in the pane. For Claude Code, an added title alone can leave the switch free to proceed. The [tests for new rows](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-providers/src/stage.rs#L1471-L1527) also try a partial line. Vapor treats it as a change.

The [switch model](https://github.com/vaportown/vapor/blob/v0.8.7/specs/InPlaceRotation.tla#L238-L259) starts with the answer to that question. It can check what happens when the conversation advances. It can’t tell whether a file reader recognized the edit from “verify” to “cancel.”

A rewrite invalidates the prepared copy even if Codex is waiting at the same limit. Vapor can try again with the revised request. A test that stops once a replacement starts would pass with either instruction.

## Run the test with two clients {#deterministic-simulation}

In a [Vapor 0.8.7 source checkout](https://github.com/vaportown/vapor/tree/v0.8.7) on macOS or Linux, use stable Rust to run the terminal test. It uses two stand-ins for Codex and needs no subscription. The test runner puts longer cases behind `--ignored`.

```sh
cargo test -p vapor --test e2e_pty_rotation -- \
  --ignored same_size_and_mtime
```

Look for one passing test. A run with zero tests skips the example. The test writes the correction when Vapor first starts the replacement. It [checks the request in the handoff](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L11842-L11880) against “cancel release budgets.”

For a different outcome, let the first Codex start a new turn during the switch.

```sh
cargo test -p vapor --test e2e_pty_rotation -- \
  --ignored original_progress_during_admission
```

That case should also pass. This time [the test requires the original login to stay active](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L11794-L11828) and the replacement to receive no handoff.
