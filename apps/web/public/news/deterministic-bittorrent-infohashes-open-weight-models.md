# Why two torrents of the same model can get different IDs

> Pirateface changed how it names the root of a torrent. That alone can give identical model files a different pair of identifiers.

- Canonical URL: https://vapor.town/news/deterministic-bittorrent-infohashes-open-weight-models
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-14T16:33:41.694Z (Updated 2026-12-15)
- Discovery channels: Hacker News
- Reading time: 1 min

---

A model packed from the same repository at the same revision can get different torrent IDs under Pirateface’s 1.0 and 1.1 rules. The change is in the name stored inside the torrent. The model weights can stay identical.

[Pirateface](https://github.com/pirateface/pirateface_cli/blob/main/docs/PACKING_SPEC.md)

## What changed in version 1.1

Version 1.0 used the repository name alone. Version 1.1 adds the first 12 characters of the commit ID and, when present, the repository owner’s name. Anyone trying to reproduce an older torrent’s identifiers needs the older naming rule.

## Which changes affect the IDs

The standard produces a hybrid torrent. Its BitTorrent v1 and v2 hashes both cover the same encoded file description, including the root name. Changing that name changes both IDs. Changing the tracker address affects neither.

## Limits

The new rule applies to repository revisions. A pack made from a local folder without a repository or commit still uses the folder’s own name.

## Primary sources

- [Packing Standard v1.1](https://github.com/pirateface/pirateface_cli/blob/main/docs/PACKING_SPEC.md) · Pirateface

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50876782) · Hacker News

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-15.
