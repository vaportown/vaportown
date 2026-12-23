# Aurora Silicon urges a GNOME update even on fresh installs

> The Linux beta runs alongside macOS. The updates also change how Macs sleep with a USB drive in use, but some docks still put open files at risk.

- Canonical URL: https://vapor.town/news/aurora-silicon-linux-beta-gnome-update
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-23T02:25:41.364Z (Updated 2026-12-23T08:46:29.855Z)
- Discovery channels: Hacker News
- Reading time: 2 min

---

On Aurora Silicon’s Linux beta, install the GNOME security update even on a fresh Beta 3 installation. This warning excludes KDE, Omarchy, and Minimal installations without GNOME.

[Aurora Silicon on GitHub release](https://github.com/aurora-silicon/aurora-installer/releases/tag/v0.2.0-beta.3) · [Aurora Silicon](https://aurorasilicon.org/blog/aurora-beta) · [How the kernel chooses a sleep mode for USB storage](https://github.com/aurora-silicon/linux/pull/7566)

## When to eject a drive

On most Macs, deep sleep can disconnect USB drives and damage open files. Eject them before sleep until you install the December 23 updates and restart.

Afterward, expect light sleep when deep sleep would disconnect a USB drive in use. Always eject drives on Thunderbolt or USB4 docks before sleep.

On a MacBook Pro with M5 Pro or M5 Max, Aurora advises saving your work, unplugging the Thunderbolt dock, and waiting 10 seconds before closing the lid. One 14-inch M5 Pro restarted during deep sleep. Another didn’t. Aurora hasn’t seen this on M5 Max.

[Aurora Silicon on GitHub release](https://github.com/aurora-silicon/aurora-installer/releases/tag/v0.2.0-beta.3) · [How the kernel chooses a sleep mode for USB storage](https://github.com/aurora-silicon/linux/pull/7566)

## When to use the headphone jack again

Fedora 44 and 45 received the GNOME security update. Fedora users need 45 for the headphone fix.

After installing the fix, restart once, even on fresh installs or if the speakers work again. Until then, avoid the jack. Manually selecting headphones during playback can end a GNOME session.

[Aurora Silicon on GitHub release](https://github.com/aurora-silicon/aurora-installer/releases/tag/v0.2.0-beta.3) · [Why the headphone fix needs a restart](https://github.com/aurora-silicon/alarm-aurora/pull/981)

## Check your Mac before installing

Aurora’s December 23 notes warned against installing Beta 3 on M3 Ultra and M5 Ultra Mac Studios. M5 Ultra kept restarting. Aurora based its M3 Ultra warning on code inspection. You can still choose macOS in startup options.

Aurora also warned against installing on the M6 iMac and M5 Pro Mac mini. It paused KDE installs on M4 MacBook Airs because the Mac can restart as the login screen appears.

You need macOS 27.2 or later. Check the latest release notes and hardware validation board. Back up first.

[Aurora Silicon on GitHub release](https://github.com/aurora-silicon/aurora-installer/releases/tag/v0.2.0-beta.3) · [Aurora Silicon](https://aurorasilicon.org/blog/aurora-beta) · [Hardware tests by Mac model](https://github.com/aurora-silicon/hardware-validation)

## Limits

Aurora tested the sleep change on an M4 MacBook Air and M4 Pro MacBook Pro. M1 and M2 Macs remain untested.

## Primary sources

- [Beta 3 security update and advice on docks and headphones](https://github.com/aurora-silicon/aurora-installer/releases/tag/v0.2.0-beta.3) · Aurora Silicon on GitHub · 2026-12-22
- [Aurora’s public Linux beta for Apple silicon](https://aurorasilicon.org/blog/aurora-beta) · Aurora Silicon · 2026-12-22
- [Hardware tests by Mac model](https://github.com/aurora-silicon/hardware-validation) · Aurora Silicon on GitHub
- [How the kernel chooses a sleep mode for USB storage](https://github.com/aurora-silicon/linux/pull/7566) · Aurora Silicon on GitHub
- [Why the headphone fix needs a restart](https://github.com/aurora-silicon/alarm-aurora/pull/981) · Aurora Silicon on GitHub · 2026-12-23

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=51006486) · Hacker News · 2026-12-22

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-23.
