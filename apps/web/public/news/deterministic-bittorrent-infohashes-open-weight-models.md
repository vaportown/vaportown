# Deterministic BitTorrent infohashes for open-weight models

> The pirateface packing standard fixes BitTorrent v1 and v2 info dictionary choices so independent tools produce identical infohashes for model folders.

- Canonical URL: https://vapor.town/news/deterministic-bittorrent-infohashes-open-weight-models
- Published: 2026-12-14
- Discovery channels: Hacker News
- Pillar: local-and-edge-models
- Reading time: 4 min

---

## Summary

The `pirateface_cli` Packing Standard defines a deterministic hybrid BitTorrent format for open-weight model folders. Independent tools generate identical `info` dictionaries with matching v1 SHA-1 and v2 SHA-256 infohashes. It fixes six sorted `info` keys, componentwise UTF-8 path order, BEP 47 padding, 16 KiB BEP 52 merkle blocks, and piece lengths from 256 KiB to 256 MiB.

## Canonical packing rules defined in `pirateface_cli` (`seed/hybrid.py` at `e1c7dcc`)

| Parameter | Canonical rule | Range or size | Scope |
| --- | --- | --- | --- |
| Info dictionary keys | Sorted UTF-8 keys: `file tree`, `files`, `meta version`, `name`, `piece length`, `pieces` | 6 keys (`meta version` 2) | v1 and v2 infohashes |
| Infohash digests | SHA-1 for v1 `btih` and SHA-256 for v2 `btmh` hashed over `bencode(info)` alone | 40 hex chars (v1), 64 hex chars (v2) | Torrent identity |
| Piece length | Power of two derived from unpadded bytes targeting 2,000 pieces up to 57,000 max | 256 KiB (2^18) to 256 MiB (2^28) | Unpadded payload files |
| BEP 52 merkle roots | Per-file merkle root computed for each non-empty file in `file tree` | 16 KiB (16,384 bytes) blocks | v2 `file tree` entries |
| BEP 47 zero padding | Zero padding aligning every file end to a piece edge in the v1 file list | Active for 2 or more files; None for 1 file | v1 `files` list |

## Why open-weight model swarms split across tools

BitTorrent identifies a swarm by its infohash, computed over the bencoded `info` dictionary. BEP 47 padding and BEP 52 BitTorrent v2 leave multiple layout choices open. Two compliant builders can pick different piece sizes, file orders, or pad names for one model folder. Those differences yield distinct infohashes, isolating peers into separate swarms with lower seeder counts.

The December 14, 2026 Packing Standard in `docs/PACKING_SPEC.md` eliminates that variance by pinning byte-identical `info` output to `seed/hybrid.py` at commit `e1c7dcc`. Every torrent uses a multi-file hybrid layout (`meta version` 2) even for single-file releases, and `info.name` takes the folder or repository basename. Canonical bencoding sorts six required `info` keys lexicographically by raw UTF-8 bytes: `file tree`, `files`, `meta version`, `name`, `piece length`, and `pieces`. Hashing `bencode(info)` produces a 40-character SHA-1 v1 `btih` and a 64-character SHA-256 v2 `btmh` formatted as `urn:btmh:1220<v2>` in magnet URIs.

## Piece sizing, path sorting, and hybrid hashing rules

Piece length depends solely on `total_size`, the sum of unpadded payload file bytes in `src/pirateface/seed/hybrid.py`. The `piece_length` function starts at 256 KiB (2^18) and steps up while piece count exceeds 2,000, pausing at 64 MiB unless pieces exceed 57,000 up to 2^28. Under that schedule, 256 KiB covers up to 500 MiB and 1 MiB spans 1,048,576,001 to 2,097,152,000 bytes. Larger folders use 32 MiB up to 62.5 GiB and 64 MiB up to 3,562.5 GiB.

Relative POSIX paths split into UTF-8 component arrays and sort bytewise per component rather than as joined path strings. Componentwise sorting places `a/b` before `a.txt`, whereas whole-string sorting reverses them because ASCII `0x2E` precedes `0x2F` (`/`). Empty directories are omitted, symlinks are dereferenced into regular files without `attr: l`, and empty folders are rejected. Multi-file sets add BEP 47 zero padding so every file ends on a piece boundary, while each non-empty file gets a 16 KiB BEP 52 merkle root.

## File selection flows and operational trade-offs

Identical hashing requires packing the same file list across three `pirateface_cli` flows. Staged packaging via `package.stage` in `pf submit` and unlisted `pf seed` drops dotfiles, `.git/`, `.pad/`, and paths matching `(^|/)(\.|__pycache__/|id_rsa)|\.(pem|key|incomplete|lock|part)$`. Unstaged packing via `hybrid.files_under` keeps dotfiles and excludes only a top-level `.pad` directory. Work leases (`pf work`) pack the site lease's exact file list.

Using a hybrid v1 and v2 multi-file layout serves both SHA-1 and BitTorrent v2 clients without single-file layout divergence. The trade-off is strict sensitivity to packaging hygiene: mismatched symlink handling, non-basename root names, or mixed dotfile policies alter `bencode(info)` and split the swarm. Operators can install the reference CLI and allocate seeding storage directly.

```sh
uv tool install pirateface
pirateface seed --budget 10GiB
```

## Limits

Conformance is pinned to one Python reference commit (`seed/hybrid.py` at `e1c7dcc`), and any file-list mismatch across staged, unstaged, or lease flows produces a separate infohash. The specification rejects empty folders, dereferences symlinks into regular files, and publishes no cross-client interoperability or throughput benchmarks.

## Common questions

### Do tracker lists or web seeds alter the deterministic v1 or v2 infohashes?

No. Both the 40-character lowercase hex SHA-1 v1 `btih` and 64-character lowercase hex SHA-256 v2 `btmh` hash `bencode(info)` alone. Outer metadata fields such as `announce`, `announce-list`, `piece layers`, and `url-list` leave both infohashes unchanged.

### How does the packing standard format a single-file model release such as one GGUF file?

Single-file releases retain the multi-file hybrid dictionary with `meta version` 2, `files`, and `file tree` instead of a root `length` key. Because BEP 47 zero padding activates only when two or more files are packed, single-file torrents omit padding entries.

### Why does per-component UTF-8 path sorting matter for swarm convergence?

The standard sorts relative POSIX paths by raw UTF-8 bytes per path component rather than as joined strings. Componentwise order places `a/b` before `a.txt` because ASCII `0x2E` precedes `0x2F`, preventing whole-string sorters from changing `bencode(info)` and splitting the swarm.

## Primary sources

- [pirateface_cli/docs/PACKING_SPEC.md at main · pirateface/pirateface_cli · GitHub](https://github.com/pirateface/pirateface_cli/blob/main/docs/PACKING_SPEC.md) · GitHub (2026-12-14, Primary source)
- [Hacker News discussion: Deterministic BitTorrent Infohashes for Open-Weight Models](https://news.ycombinator.com/item?id=50876782) · Hacker News (2026-12-14, Hacker News)

## Related on Vapor

- [Vapor CLI session router](https://vapor.town/harness): Coordinates local developer CLI sessions alongside model packaging and seeding workflows.

---

Vapor engineering drafted this brief with Gemini 4 Neon. AI review by Gemini 4 Carbon. Primary sources checked on 2026-12-14.
