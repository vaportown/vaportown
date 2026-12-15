# A 25 MB Antigravity log and 287 GB of reported writes

> A Linux user saw the same log empty and refill seven times in six seconds. Follow-up tests measured how much data reached the drive.

- Canonical URL: https://vapor.town/news/google-antigravity-cli-task-log-write-amplification
- Published: 2026-12-14 (Updated 2026-12-15)
- Discovery channels: Hacker News
- Reading time: 1 min

---

In a November 18 report, FaridSafi said an Antigravity CLI 1.5.11 process on Linux recorded 287 GB of writes in about three and a half hours. A background test runner was still running. Its log was 25 MB.

[Antigravity CLI issue tracker](https://github.com/google-antigravity/antigravity-cli/issues/1641)

## What the file did

FaridSafi says the test runner kept redrawing its status after the model finished responding. Sampling the log every five milliseconds, the reporter saw it shrink to zero and grow back to 25 MB seven times in six seconds.

A macOS user reported a similar pattern on version 1.5.23 with an ordinary command that finished in about a minute. A Windows user reported it on 1.5.30.

## How much reached the drive

On December 13, a second Linux tester, 3zerevelt, measured a 1.5.30 task whose log grew by 60 bytes in 22 seconds. The tester recorded 88.9 MiB of writes across the CLI’s Linux control group.

The tester measured 69.1 MiB of writes across the whole drive over that interval, with an idle rate of 0.09 MiB per second. The filesystem used compression. A small log can still mean substantial disk activity.

## Limits

The first measurement covered the entire process. It can’t tell us exactly how much of the 287 GB came from the log. The issue was still open on December 15.

## Primary sources

- [Issue 1641 and follow-up measurements](https://github.com/google-antigravity/antigravity-cli/issues/1641) · Antigravity CLI issue tracker · 2026-11-18

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50888073) · Hacker News

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-15.
