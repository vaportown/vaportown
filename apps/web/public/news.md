# Vapor News

> Primary-source technical briefs across coding agents, harnesses, local models, generative media, and systems engineering.

- Canonical URL: https://vapor.town/news
- JSON feed: https://vapor.town/news.json
- RSS feed: https://vapor.town/news/rss.xml
- Updated: 2026-12-14T17:10:09.069Z
- Coverage: 8 primary-source topic briefs (1 corroborated across multiple channels, 2 exploration selections)

---

Each brief links primary repositories, papers, specifications, and vendor releases surfaced across TBPN episodes, Hacker News, and builder timelines.

## Topic briefs

### [Cross-paper image audit flags 17 top Alzheimer's groups](https://vapor.town/news/alzheimers-cross-paper-image-duplication-audit)

2026-12-14 · Exploration · Hacker News · [Raw Markdown](https://vapor.town/news/alzheimers-cross-paper-image-duplication-audit.md)

On December 10, 2026, Casey Handmer published an automated image audit of Alzheimer's papers that flagged recycled figures in 17 of the top 200 most-cited research groups. Using bulk open-access figures from PubMed Central, the tool matched pixel data across separate papers for under $100 in tokens and a few days on one desktop GPU.

### [Dropbear SSH CVE-2026-146431 leaks ECDSA keys via timing](https://vapor.town/news/cve-2026-146431-dropbear-ssh-ecdsa-timing-leak)

2026-12-14 · Systems and proofs · Hacker News · [Raw Markdown](https://vapor.town/news/cve-2026-146431-dropbear-ssh-ecdsa-timing-leak.md)

Dropbear SSH 2026.95 fixes CVE-2026-146431, a CWE-208 timing vulnerability rated 8.7 by MITRE that affects releases from 2013.62 until 2026.95. Network attackers observe ECDSA signing timing differences in libtomcrypt to extract host or user authentication private keys. For nistp256, extraction takes about 1,500 connections on 32-bit systems and about 1.5 million on 64-bit systems. Builds linked against libtomcrypt from an OS also require a patched libtomcrypt.

### [DeepSeek-V4.1-Flash-1214 adds parallel tools and MIT weights](https://vapor.town/news/deepseek-v4-1-flash-1214)

2026-12-14 · Local models · Hacker News + X feed · [Raw Markdown](https://vapor.town/news/deepseek-v4-1-flash-1214.md)

On December 14, 2026, DeepSeek shipped DeepSeek-V4.1-Flash-1214 across its `deepseek-flash` API and an MIT-licensed Hugging Face repository. The update adds parallel tool calling and autonomous computer use while keeping output length near the October 17, 2026 release. Terminal-Bench 4.1 rises from 39.2 to 61.1 and offline OSWorld V2.1 reaches 83.3, though proprietary peers still lead on science and math.

### [Deterministic BitTorrent infohashes for open-weight models](https://vapor.town/news/deterministic-bittorrent-infohashes-open-weight-models)

2026-12-14 · Local models · Hacker News · [Raw Markdown](https://vapor.town/news/deterministic-bittorrent-infohashes-open-weight-models.md)

The `pirateface_cli` Packing Standard defines a deterministic hybrid BitTorrent format for open-weight model folders. Independent tools generate identical `info` dictionaries with matching v1 SHA-1 and v2 SHA-256 infohashes. It fixes six sorted `info` keys, componentwise UTF-8 path order, BEP 47 padding, 16 KiB BEP 52 merkle blocks, and piece lengths from 256 KiB to 256 MiB.

### [GitHub Sponsors bug holds developer payouts on manual review](https://vapor.town/news/github-sponsors-manual-payout-bug)

2026-12-14 · Exploration · Hacker News · [Raw Markdown](https://vapor.town/news/github-sponsors-manual-payout-bug.md)

On December 14, 2026, Tadhg Lewis documented a GitHub Sponsors defect affecting at least 13 maintainers. Approved accounts stay stuck on manual Stripe Connect payouts without notice, holding funds past GitHub's 60-day remittance window. Payouts resume only after support removes the manual hold. Lewis tracked over A$5,553 in delayed or unpaid funds, including A$750 held for 131 days.

### [Google Antigravity CLI rewrites task logs in full every second](https://vapor.town/news/google-antigravity-cli-task-log-write-amplification)

2026-12-14 · Agents and harnesses · Hacker News · [Raw Markdown](https://vapor.town/news/google-antigravity-cli-task-log-write-amplification.md)

In Google Antigravity CLI 1.5.11 through 1.5.30, `agy` truncates and rewrites active `task-*.log` files roughly once per second during output. On November 18, 2026, a background test runner wrote 287 GB in roughly 3.5 hours for a 25 MB log. Users reproduced the bug on Linux, macOS, and Windows 11. A Linux NVMe block-device trace confirmed those rewrites reach flash.

### [OpenAI GPT-6.3 Astra update and GPT-6 Astra 3D benchmarks](https://vapor.town/news/gpt-6-3-astra-launch)

2026-12-14 · Audio, video, and 3D · TBPN · [Raw Markdown](https://vapor.town/news/gpt-6-3-astra-launch.md)

OpenAI posted the GPT-6.3 Astra update on December 11, 2026 on its GPT-6 Astra announcement page. The model operates desktop apps, browsers, and 3D tools through computer use and an updated Codex harness. OpenAI reports 72.6% on OSWorld 2.0 at roughly 40 minutes per task and 1.9x faster Mind2Web completion for GPT-6 Astra, without separate 6.3 scores.

### [Gravity Linux alpha brings Vulkan 1.4 to M4 Macs and MacBook Neo](https://vapor.town/news/gravity-linux-m4-macs-vulkan-1-4)

2026-12-14 · Systems and proofs · Hacker News · [Raw Markdown](https://vapor.town/news/gravity-linux-m4-macs-vulkan-1-4.md)

On December 13, 2026, Gravity Linux released its Alpha for M4 Macs and MacBook Neo with Vulkan 1.4 and D3D12. A rewritten GPU kernel driver more than doubles original driver performance. Windows games run via Wine, DXVK, `vkd3d-proton`, FEX, and P3S, reaching 40 to 45 fps in Elden Ring at 1080p on an M4 Mac mini.
