# Aurora Silicon urges a GNOME update even on fresh installs

> The Linux beta runs alongside macOS. The updates also change how Macs sleep with a USB drive in use, but some docks still put open files at risk.

- Canonical URL: https://vapor.town/news/aurora-silicon-linux-beta-gnome-update
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-23T02:25:41.364Z (Updated 2026-12-23)
- Discovery channels: Hacker News
- Reading time: 2 min

---

If you use GNOME on Aurora Silicon’s Linux beta, install the security update even on a fresh Beta 3 installation. The warning excludes KDE, Omarchy, and Minimal setups without GNOME.

[Aurora Silicon on GitHub release](https://github.com/aurora-silicon/aurora-installer/releases/tag/v0.2.0-beta.3) · [Aurora Silicon](https://aurorasilicon.org/blog/aurora-beta) · [How the kernel chooses a sleep mode for USB storage](https://github.com/aurora-silicon/linux/pull/7566)

## When to eject a drive

On most Macs, deep sleep can disconnect a USB drive and damage open files. Until you install the December 23 updates and restart, eject the drive before your Mac sleeps.

After the updates, the Mac should switch to light sleep if deep sleep would disconnect a USB drive in use. If the drive connects through a Thunderbolt or USB4 dock, eject it before sleep even after the update.

On a MacBook Pro with M5 Pro or M5 Max, Aurora advises saving your work, unplugging the Thunderbolt dock, and waiting 10 seconds before closing the lid. One 14-inch M5 Pro restarted during deep sleep. Another didn’t. Aurora hasn’t seen this on M5 Max.

[Aurora Silicon on GitHub release](https://github.com/aurora-silicon/aurora-installer/releases/tag/v0.2.0-beta.3) · [How the kernel chooses a sleep mode for USB storage](https://github.com/aurora-silicon/linux/pull/7566)

## When to use the headphone jack again

On Fedora 44, upgrade to Fedora 45 for the headphone fix. Both versions received the GNOME security update.

After installing the fix, restart your Mac once, even on a fresh installation or if the speakers already work again. Until then, avoid the headphone jack. Manually switching to it during playback can end a GNOME session.

[Aurora Silicon on GitHub release](https://github.com/aurora-silicon/aurora-installer/releases/tag/v0.2.0-beta.3) · [Why the headphone fix needs a restart](https://github.com/aurora-silicon/alarm-aurora/pull/981)

## Check your Mac before installing

The public beta runs alongside macOS and requires macOS 27.2 or later. Check your exact Mac on Aurora’s hardware validation board and back up before installing. A missing result means nobody has reported a test on that model.

If you already run Aurora, update your packages and restart once. You can keep your existing installation.

[Aurora Silicon on GitHub release](https://github.com/aurora-silicon/aurora-installer/releases/tag/v0.2.0-beta.3) · [Aurora Silicon](https://aurorasilicon.org/blog/aurora-beta) · [Hardware tests by Mac model](https://github.com/aurora-silicon/hardware-validation)

## Limits

Aurora tested the sleep change on an M4 MacBook Air and an M4 Pro MacBook Pro. The team hasn’t verified it on M1 or M2 Macs.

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
