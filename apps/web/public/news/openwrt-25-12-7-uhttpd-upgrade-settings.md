# OpenWrt 25.12.7 fixes a web server flaw reachable on the LAN

> Some routers will lose their settings on the way to the fixed version. The firmware doing the upgrade determines whether you need to restore a backup.

- Canonical URL: https://vapor.town/news/openwrt-25-12-7-uhttpd-upgrade-settings
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-23T02:25:41.364Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

OpenWrt’s default firewall blocks internet access to the router’s web server. Anyone who can reach it from the local network could still trigger a critical flaw without signing in. OpenWrt 25.12.7 fixes it.

[OpenWrt on GitHub report](https://github.com/openwrt/uhttpd/security/advisories/GHSA-788h-w5m4-j5xv) · [OpenWrt on GitHub release](https://github.com/openwrt/openwrt/releases/tag/v25.12.7)

## When the upgrade loses settings

On `bcm53xx` routers with NAND flash running 24.10 through 25.12.5, back up your configuration before upgrading and restore it afterward. Version 25.12.6 fixed the problem, but the firmware already on the router does the flashing.

Check the device notes before you upgrade. The Meraki MX60 needs a boot setting changed first. On a Freescale P2020RDB running 25.12.5 or earlier, the configuration can’t migrate. Upgrade without keeping any settings.

[OpenWrt on GitHub release](https://github.com/openwrt/openwrt/releases/tag/v25.12.7) · [OpenWrt on GitHub repository](https://github.com/openwrt/openwrt/commit/67b18c1eccd9092555468f3e87d32a4ad9c5d911)

## Which installations need the fix

The flaw affects older versions of `uhttpd-mod-ubus`, which connects the web server to the system bus that LuCI uses. The reporter demonstrated that a visitor could run commands as root on one build of OpenWrt 25.12.6.

OpenWrt recommends installing the firmware upgrade and all available package updates. Version 25.12 is the only stable series the project supports.

[OpenWrt on GitHub report](https://github.com/openwrt/uhttpd/security/advisories/GHSA-788h-w5m4-j5xv) · [OpenWrt on GitHub release](https://github.com/openwrt/openwrt/releases/tag/v25.12.7) · [OpenWrt](https://lists.openwrt.org/pipermail/openwrt-announce/2026-December/000091.html)

## Limits

OpenWrt 24.10 reached end of life in September 2026. OpenWrt doesn’t support a direct upgrade from 23.05 or earlier to 25.12.

## Primary sources

- [Affected uhttpd versions and network access](https://github.com/openwrt/uhttpd/security/advisories/GHSA-788h-w5m4-j5xv) · OpenWrt on GitHub · 2026-12-13
- [OpenWrt 25.12.7 fixes and device upgrade instructions](https://github.com/openwrt/openwrt/releases/tag/v25.12.7) · OpenWrt on GitHub · 2026-12-21
- [Fix for lost settings on bcm53xx NAND devices](https://github.com/openwrt/openwrt/commit/67b18c1eccd9092555468f3e87d32a4ad9c5d911) · OpenWrt on GitHub
- [Which stable releases receive security fixes](https://lists.openwrt.org/pipermail/openwrt-announce/2026-December/000091.html) · OpenWrt · 2026-12-08

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=51006467) · Hacker News · 2026-12-22

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-23.
