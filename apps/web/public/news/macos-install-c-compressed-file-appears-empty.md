# A compressed file on macOS can look empty after install -C

> Astral hit the bug while updating a certificate bundle. A second run can hide the problem by replacing the file.

- Canonical URL: https://vapor.town/news/macos-install-c-compressed-file-appears-empty
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-21T00:46:58.586Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

On macOS, `install -C` can leave a file that reads as empty when an uncompressed file matches a destination stored with filesystem compression. If your script only needs to refresh the contents, compare the files first and skip the install when they match.

[William Woodruff](https://blog.yossarian.net/2026/12/20/a-17-year-old-macos-bug) · [Astral on GitHub](https://github.com/astral-sh/github-actions/blob/4a6885c5ac74d805cd9998bd08b31b473601db73/demudhra/action.yml)

## Why the second run can hide the problem

In William Woodruff’s example, both files held 131,072 bytes. After one run, the destination still occupied eight blocks, but its reported size had fallen to zero.

The command skipped the copy but still applied the source file’s flags. The destination lost `UF_COMPRESSED`, the flag macOS uses to read the compressed data. On a second run the files differed, so `install` copied the contents over.

[William Woodruff](https://blog.yossarian.net/2026/12/20/a-17-year-old-macos-bug) · [Apple on GitHub](https://github.com/apple-oss-distributions/file_cmds/blob/659a8a301e2acf0343f8b8673a154a2ca4d07084/install/xinstall.c)

## How Astral checks for changes

Astral’s GitHub Action now runs `cmp -s` before replacing a certificate bundle. It skips the install for exit status 0, installs for 1, and stops on any higher status because the comparison failed.

[William Woodruff](https://blog.yossarian.net/2026/12/20/a-17-year-old-macos-bug) · [Astral on GitHub](https://github.com/astral-sh/github-actions/blob/4a6885c5ac74d805cd9998bd08b31b473601db73/demudhra/action.yml)

## Limits

Skipping `install` also skips changes to ownership and permissions. Check those separately if your script sets them.

## Primary sources

- [Why the compressed file looked empty](https://blog.yossarian.net/2026/12/20/a-17-year-old-macos-bug) · William Woodruff · 2026-12-20
- [How Astral compares certificate bundles before installing them](https://github.com/astral-sh/github-actions/blob/4a6885c5ac74d805cd9998bd08b31b473601db73/demudhra/action.yml) · Astral on GitHub
- [How install applies ownership, permissions, and file flags](https://github.com/apple-oss-distributions/file_cmds/blob/659a8a301e2acf0343f8b8673a154a2ca4d07084/install/xinstall.c) · Apple on GitHub

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50979750) · Hacker News · 2026-12-20

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-21.
