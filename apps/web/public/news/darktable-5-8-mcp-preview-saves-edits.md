# A darktable 5.8.0 MCP preview can save edits to your catalog

> The release notes describe a disposable copy. In the shipped code, an agent can change an existing photo’s edit history while requesting a preview.

- Canonical URL: https://vapor.town/news/darktable-5-8-mcp-preview-saves-edits
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-22T04:24:54.296Z
- Discovery channels: Hacker News
- Reading time: 2 min

---

In darktable 5.8.0, an agent that requests a preview with edits can save them to the photo’s history in your catalog. To let an agent inspect an existing catalog without applying edits, start `darktable-mcp` with `--read-only` before `--core`.

[darktable on GitHub documentation](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/README.md) · [How the server saves a stack before rendering, lines 1231 to 1338](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/dt_bridge.c) · [Command-line options and default catalog, lines 62 to 99](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/main.c)

## Which previews change the catalog

The release notes describe a temporary duplicate. The developers replaced that design before release. With an existing image ID, both `render` and `image_stats` save an edit list called a `stack` to the image’s history. The edits can also reach its XMP sidecar file.

If the agent combines a stack with `history_end`, darktable discards later edits from the history. For a file outside the catalog, passing its path instead creates a temporary entry. The server refuses a path that already belongs to the catalog.

[darktable on GitHub documentation](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/README.md) · [How the server saves a stack before rendering, lines 1231 to 1338](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/dt_bridge.c) · [darktable](https://darktable.org/2026/12/darktable-5.8.0-released) · [Why renders stopped using a temporary duplicate](https://github.com/darktable-org/darktable/pull/22196) · [How history_end interacts with a stack, lines 47 to 101](https://github.com/darktable-org/darktable/blob/release-5.8.0/data/mcp_tools.json)

## How to choose a catalog

By default the server uses an in-memory image library. Either `--library` or `--configdir` removes that default. A configuration directory alone can select an existing catalog.

Close the darktable desktop app before sharing its catalog with the server. If you’re upgrading from 5.6 or earlier, back up the library and configuration first. Your previous version can’t use the upgraded files.

[darktable on GitHub documentation](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/README.md) · [Command-line options and default catalog, lines 62 to 99](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/main.c) · [darktable](https://darktable.org/2026/12/darktable-5.8.0-released)

## What ships in the download for Macs with Apple silicon

Vapor News verified the official `darktable-5.8.0-arm64.dmg` against the published checksum and inspected its file list. It includes `darktable-cli` and `mcp_tools.json` but lacks the `darktable-mcp` executable.

[darktable on GitHub release](https://github.com/darktable-org/darktable/releases/tag/release-5.8.0) · [Executables copied into the macOS app, line 228](https://github.com/darktable-org/darktable/blob/release-5.8.0/packaging/macosx/3_make_hb_darktable_package.sh) · [darktable issue tracker](https://github.com/darktable-org/darktable/issues/23573)

## Limits

The `--read-only` flag limits catalog edits. An agent can still write exported image files.

## Primary sources

- [MCP server options, image IDs, and edit history](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/README.md) · darktable on GitHub
- [How the server saves a stack before rendering, lines 1231 to 1338](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/dt_bridge.c) · darktable on GitHub
- [Command-line options and default catalog, lines 62 to 99](https://github.com/darktable-org/darktable/blob/release-5.8.0/src/mcp/main.c) · darktable on GitHub
- [darktable 5.8.0 release notes](https://darktable.org/2026/12/darktable-5.8.0-released) · darktable · 2026-12-21
- [Why renders stopped using a temporary duplicate](https://github.com/darktable-org/darktable/pull/22196) · darktable on GitHub
- [How history_end interacts with a stack, lines 47 to 101](https://github.com/darktable-org/darktable/blob/release-5.8.0/data/mcp_tools.json) · darktable on GitHub
- [Official disk image and checksum](https://github.com/darktable-org/darktable/releases/tag/release-5.8.0) · darktable on GitHub · 2026-12-21
- [Executables copied into the macOS app, line 228](https://github.com/darktable-org/darktable/blob/release-5.8.0/packaging/macosx/3_make_hb_darktable_package.sh) · darktable on GitHub
- [Missing executable in the Apple silicon package](https://github.com/darktable-org/darktable/issues/23573) · darktable issue tracker

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50991037) · Hacker News · 2026-12-21

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-22.
