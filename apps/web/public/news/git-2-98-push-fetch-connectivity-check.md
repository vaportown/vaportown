# Git 2.98 can speed up small pushes if the server opts in

> GitHub already uses the new check. For fetches, you can turn it on in your own repository.

- Canonical URL: https://vapor.town/news/git-2-98-push-fetch-connectivity-check
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-22T04:24:54.296Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

Upgrading Git on your laptop alone won’t turn on Git 2.98’s new check for pushes. The server receiving the push chooses how to check for missing objects. GitHub says it already uses the new automatic mode.

[Git project release](https://github.com/git/git/blob/v2.98.0/Documentation/RelNotes/2.98.0.adoc) · [GitHub](https://github.blog/open-source/git/highlights-from-git-2-98) · [Git project repository](https://github.com/git/git/blob/v2.98.0/t/t5413-connectivity-check.sh)

## How to try it on a fetch

For a fetch, your local Git does the check. With Git 2.98, run `git config set transfer.connectivityCheck auto` in the repository. Git defaults to `full`.

In `auto` mode, Git uses the incremental check for up to 1,000 incoming commits by default. Above that cutoff it uses the full check.

[GitHub](https://github.blog/open-source/git/highlights-from-git-2-98) · [Modes and cutoff for transfer.connectivityCheck](https://github.com/git/git/blob/v2.98.0/Documentation/config/transfer.adoc) · [How to set a repository option](https://github.com/git/git/blob/v2.98.0/Documentation/git-config.adoc) · [Git project repository](https://github.com/git/git/blob/v2.98.0/t/t5413-connectivity-check.sh)

## Where it saves work

The incremental check compares each incoming commit’s directory tree with its parents’ trees. Git can skip unchanged directories, which helps when a small patch touches a large repository. Comparing commits one by one can be slower when many commits arrive at once.

[Git project release](https://github.com/git/git/blob/v2.98.0/Documentation/RelNotes/2.98.0.adoc) · [Modes and cutoff for transfer.connectivityCheck](https://github.com/git/git/blob/v2.98.0/Documentation/config/transfer.adoc)

## Limits

Clones, pushes into an empty repository, and fetches that deepen a shallow clone still use the full check.

## Primary sources

- [Git 2.98.0 release notes](https://github.com/git/git/blob/v2.98.0/Documentation/RelNotes/2.98.0.adoc) · Git project · 2026-12-21
- [How GitHub checks incoming pushes](https://github.blog/open-source/git/highlights-from-git-2-98) · GitHub · 2026-12-21
- [Modes and cutoff for transfer.connectivityCheck](https://github.com/git/git/blob/v2.98.0/Documentation/config/transfer.adoc) · Git project
- [How to set a repository option](https://github.com/git/git/blob/v2.98.0/Documentation/git-config.adoc) · Git project
- [Push and fetch tests in Git 2.98.0, lines 729 to 785](https://github.com/git/git/blob/v2.98.0/t/t5413-connectivity-check.sh) · Git project

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50994523) · Hacker News · 2026-12-21

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-22.
