# Antigravity CLI 1.5.31 fixes repeated log rewrites

> One user reported 287 GB of writes while a log grew to 25 MB. A Mac tester explains why the problem seemed to persist after the update.

- Canonical URL: https://vapor.town/news/google-antigravity-cli-task-log-write-amplification
- Published: 2026-12-14 (Updated 2026-12-15)
- Discovery channels: Hacker News
- Reading time: 1 min

---

Google released Antigravity CLI 1.5.31 on December 15. Long-running background commands now append new output to the log. Older versions could rewrite the entire file every second. If you updated during a session, the running process may still be using the old version.

[Google](https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.31) · [noobjun on GitHub](https://github.com/google-antigravity/antigravity-cli/issues/1641#issuecomment-7723318890)

## Which version is running?

On macOS, a tester saw 1.5.31 when checking the installed version. The updater had replaced the file on disk seconds after the session started. The running process was still on 1.5.30.

When the tester repeated the same experiment in a fresh 1.5.31 session, the log stayed intact. A Linux user also reported that the fix worked.

[noobjun on GitHub](https://github.com/google-antigravity/antigravity-cli/issues/1641#issuecomment-7723318890) · [Antigravity CLI issue tracker](https://github.com/google-antigravity/antigravity-cli/issues/1641)

## What the file did

On November 18, FaridSafi reported that an Antigravity CLI 1.5.11 process on Linux wrote 287 GB in about three and a half hours. A test runner kept redrawing its status after the model finished responding. Sampling the log every five milliseconds, FaridSafi saw it shrink to zero and grow back to 25 MB seven times in six seconds.

A macOS user reported a similar pattern on version 1.5.23 with an ordinary command that finished in about a minute. A Windows user reported it on 1.5.30.

[Antigravity CLI issue tracker](https://github.com/google-antigravity/antigravity-cli/issues/1641)

## How much reached the drive

On December 13, a second Linux tester, 3zerevelt, measured a 1.5.30 task whose log grew by 60 bytes in 22 seconds. The tester recorded 88.9 MiB of writes across the CLI’s Linux control group.

The tester measured 69.1 MiB of writes across the whole drive over that interval, with an idle rate of 0.09 MiB per second. The filesystem used compression. A small log can still mean substantial disk activity.

[Antigravity CLI issue tracker](https://github.com/google-antigravity/antigravity-cli/issues/1641)

## Limits

The first measurement covered the entire process. It can’t tell us exactly how much of the 287 GB came from the log. The follow-up tests describe two users’ machines.

## Primary sources

- [Antigravity CLI 1.5.31 release notes](https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.31) · Google · 2026-12-15
- [A fresh 1.5.31 session on macOS](https://github.com/google-antigravity/antigravity-cli/issues/1641#issuecomment-7723318890) · noobjun on GitHub · 2026-12-15
- [Issue 1641 and follow-up measurements](https://github.com/google-antigravity/antigravity-cli/issues/1641) · Antigravity CLI issue tracker · 2026-11-18

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50888073) · Hacker News

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-15.
