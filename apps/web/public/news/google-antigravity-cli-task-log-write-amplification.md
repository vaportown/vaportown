# Google Antigravity CLI rewrites task logs in full every second

> GitHub issue #1641 documents 287 GB of disk writes for a 25 MB log in `agy`, with reproductions across Linux, macOS, and Windows 11 through version 1.5.30.

- Canonical URL: https://vapor.town/news/google-antigravity-cli-task-log-write-amplification
- Published: 2026-12-14
- Discovery channels: Hacker News
- Pillar: agents-and-harnesses
- Reading time: 3 min

---

## Summary

In Google Antigravity CLI 1.5.11 through 1.5.30, `agy` truncates and rewrites active `task-*.log` files roughly once per second during output. On November 18, 2026, a background test runner wrote 287 GB in roughly 3.5 hours for a 25 MB log. Users reproduced the bug on Linux, macOS, and Windows 11. A Linux NVMe block-device trace confirmed those rewrites reach flash.

## Measured task log write amplification across platforms in GitHub issue #1641

| Environment and version | Workload and log size | Measured writes | Key observation |
| --- | --- | --- | --- |
| Linux x86_64, agy 1.5.11 (@FaridSafi) | Orphaned test runner; 25 MB log over ~3.5 h | 287 GB (write_bytes); 252 MB in 10 s | File truncated to 0 B and rewritten 7 times in 6 s |
| macOS arm64, agy 1.5.23 (@levinhen) | Normal command; ~9.6 MB stdout over ~70 s | ~446 MB physical (proc_pid_rusage) | ~46x amplification; rate climbed to 11 to 15 MB/s |
| Linux Termux aarch64, agy 1.5.30 (@rendoarsandi) | 200 KB burst plus 40 B over 5 s; ~205 KB log | 2,781,184 B (write_bytes); +1,606,808 B WAL | ~70,000x amplification on 40 B of new output |
| Windows 11 x64, agy.exe 1.5.30 (@Nordsporer) | 512 KB burst plus ~45 B/s for 6 s; 525 KB log | +961.4 KB to +3,109.9 KB per tick; +8,542.1 KB total | Combined file and pipe or IPC WriteTransferCount delta |
| Linux 7.3.8 Btrfs on NVMe, agy 1.5.30 (@3zerevelt) | 4.08 MB log plus 60 B over 22.1 s (zstd 0.75) | 88.9 MiB write_bytes; 69.1 MiB to NVMe | 0 B cancelled_write_bytes; 0.09 MiB/s idle floor |

## How full-file log rewrites happen in the CLI

On November 18, 2026, GitHub user @FaridSafi opened issue #1641 in the Antigravity CLI repository. Background command execution in `agy` 1.5.11 moved a step to an async task after its 5,000 ms wait timeout. The command ran a test runner that redrew its status block every second, even after the model turn ended. Because nothing cancelled the process, `agy` truncated and rewrote `task-107.log` in full about once per second.

Sampling the background task log every 5 ms for 6 s showed the same inode resetting repeatedly. The file fell to 0 bytes and climbed back to 25 MB in 1 MB steps seven times in 6 s. Meanwhile, Linux process I/O `write_bytes` rose 252 MB in 10 s and reached 287 GB over roughly 3.5 hours. Other `agy` processes on that Linux host wrote 0 to 3 GB each over up to three days.

The issue is not limited to orphaned background jobs. On December 4, 2026, @levinhen reproduced the behavior on `agy` 1.5.23 for macOS (arm64) with an ordinary ~70 s command. That command streamed about 9.6 MB of output, yet `proc_pid_rusage` recorded about 446 MB of physical writes. A 60 s silent pause produced no writes, but the next printed line rewrote the entire 5.4 MB log again. When a command finishes, `agy` also writes a second copy of the output into the step archive, storing every command's output twice.

## Cross-platform and NVMe device measurements

On December 13, 2026, four contributors confirmed the bug remained present in `agy` 1.5.30 across Linux, Termux, and Windows 11. On Linux x86_64, @zhaob1n printed a 4.04 MB burst followed by 2 bytes per second for 20 s. Once the log hit 4,080,036 bytes, every 6 bytes of growth over ~2.2 s intervals drove 8,630,272 B to 9,052,160 B of `write_bytes`. Steady-state writes held at 3.9 to 4.1 MB/s instead of the ~2 B/s expected from append-only logging.

Other environments showed matching amplification. On Linux Termux aarch64, @rendoarsandi emitted a 200 KB burst followed by 40 bytes over 5 s. In background mode, `write_bytes` jumped by 2,781,184 B at 543.2 KB/s, roughly 70,000x amplification on the new output. On Windows 11 x64 running `agy.exe` 1.5.30 in `acp` mode, @Nordsporer sent a 512 KB burst plus ~45 B/s ticks. Single-tick `WriteTransferCount` deltas measured 961.4 KB to 961.5 KB on ticks two through four. On tick six, the single-tick delta reached 3,109.9 KB, bringing the cumulative delta to 8,542.1 KB.

Device-level counters confirm the Linux kernel page cache does not absorb these rewrites. On December 13, 2026, @3zerevelt tested `agy` 1.5.30 on Linux 7.3.8 with Btrfs (`compress=zstd:1`) over dm-crypt and NVMe. During a 22.1 s trickle window adding 60 bytes to a 4.08 MB random base64 log, `write_bytes` rose 88.9 MiB. The `cancelled_write_bytes` counter stayed at 0, while NVMe block-device counters recorded 69.1 MiB written to flash over a 0.09 MiB/s idle floor.

## Quadratic write scaling and secondary storage costs

Rewriting a growing log in full turns linear command output into quadratic disk wear. Because each tick writes the entire file, total disk traffic scales with the square of a noisy command's run time. User @levinhen calculated that a dev server logging ~1 KB/s writes roughly 6.5 GB during its first hour. By comparison, two other coding-agent CLIs on the same macOS machine wrote roughly 1x the command output.

Issue #1641 also separates task-log rewrites from a related SQLite WAL amplification bug tracked in issue #1486. In @FaridSafi's November 18, 2026 trace, the 2.2 MB conversation database rewrote four WAL pages per update at ~0.5 MB/s. In @rendoarsandi's 5 s Termux test, the `-wal` delta reached 1,606,808 B alongside 2,781,184 B in total `write_bytes`. A Google AI forum thread had logged 573 GB written for a 38.9 MB file across 237,806 carriage-return updates. That thread suspected SQLite payload rewrites, whereas issue #1641 isolated `task-*.log` as the primary write source.

Contributors on issue #1641 proposed switching task logs to append-only writes and stopping or flagging orphaned background commands after a turn ends. Append-only output would cut trickle-phase I/O down to the byte rate of new stdout. Until a patch lands, noisy test watchers, progress bars, and dev servers in `agy` wear down SSDs, UFS, and eMMC flash.

## Limits

All measurements come from user reports on GitHub issue #1641 for `agy` 1.5.11 through 1.5.30, with no maintainer patch through December 13, 2026. Only one Linux test measured NVMe block-device writes, Windows `WriteTransferCount` mixes file and IPC writes, and the macOS test omitted competing CLI names.

## Common questions

### Does Google Antigravity CLI only trigger task-log write amplification on orphaned background commands?

No. On December 4, 2026, @levinhen reproduced the rewrites in `agy` 1.5.23 on macOS with an ordinary command that exited after ~70 s. Streaming ~9.6 MB of stdout caused ~446 MB of physical writes, or roughly 46x amplification.

### Do the repeated task-log writes stay in OS page cache or reach physical SSD storage?

On Linux, they reach physical storage. On December 13, 2026, @3zerevelt monitored NVMe block-device statistics on Linux 7.3.8 with Btrfs compression enabled and observed `cancelled_write_bytes` stay at 0. Adding 60 bytes to a 4.08 MB log wrote 69.1 MiB to the NVMe drive over 22.1 s.

### How does issue #1641 differ from the SQLite WAL write amplification in issue #1486?

Issue #1486 tracks conversation database WAL rewrites, which added ~0.5 MB/s in @FaridSafi's Linux trace and 1,606,808 B in @rendoarsandi's 5 s Termux test. Issue #1641 isolates full-file rewrites of active `task-*.log` files as the dominant source, reaching 3.9 to 4.1 MB/s on a 4.08 MB log.

## Primary sources

- [A background task's output file is rewritten in full every second while the command runs: 287 GB written in ~3.5 h (Issue #1641)](https://github.com/google-antigravity/antigravity-cli/issues/1641) · GitHub (2026-12-14, Primary source)
- [Hacker News discussion: Google Antigravity CLI: 287 GB written in ~3.5h for a 25 MB background task log](https://news.ycombinator.com/item?id=50888073) · Hacker News (2026-12-14, Hacker News)

## Related on Vapor

- [Vapor CLI session router](https://vapor.town/harness): Covers Vapor's CLI session routing and harness architecture for running terminal coding agents.

---

Vapor engineering drafted this brief with Gemini 4 Neon. AI review by Gemini 4 Carbon. Primary sources checked on 2026-12-14.
