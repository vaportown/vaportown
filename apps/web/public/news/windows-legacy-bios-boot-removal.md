# Future Windows releases remove Legacy BIOS boot code

> Windows Insider Preview builds go UEFI-only in January 2027. Generation 1 VMs and Legacy BIOS installs cannot upgrade, while supported releases keep updates.

- Canonical URL: https://vapor.town/news/windows-legacy-bios-boot-removal
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-17T05:18:59.643Z
- Discovery channels: Hacker News
- Reading time: 2 min

---

Starting with January 2027 Insider Preview builds, future Windows 11 and Windows Server releases will require UEFI firmware. Microsoft is removing Legacy BIOS boot components, blocking upgrades and clean installs on Legacy BIOS machines and Generation 1 virtual machines.

[Microsoft Support](https://support.microsoft.com/en-us/servicing/os/windows/docs/2026/12/kb5143468-legacy-bios-boot-support-removal-from-future-windows-releases)

## What stops installing and how to check

Microsoft published the deprecation notice on December 12. Future Windows Setup media stops on Legacy BIOS systems with an error stating that the PC must use UEFI firmware. The cutoff affects Legacy BIOS hardware, Hyper-V and Azure Generation 1 virtual machines, and PXE or imaging templates targeting BIOS boot.

Check a Windows PC in `msinfo32` under BIOS Mode, or run `Get-VM | Select-Object Name, Generation` on a Hyper-V host. On Azure, check VM generation in the portal. Azure upgrades eligible Gen1 VMs to Gen2 through Trusted launch. Take a full backup or create restore points before changing the OS disk so you can recreate the Generation 1 VM if needed. Before upgrading, make sure the Windows OS disk uses GPT and has an EFI system partition. The upgraded VM cannot roll back in place.

[Microsoft Support](https://support.microsoft.com/en-us/servicing/os/windows/docs/2026/12/kb5143468-legacy-bios-boot-support-removal-from-future-windows-releases) · [Microsoft Learn](https://learn.microsoft.com/en-us/azure/virtual-machines/trusted-launch-existing-vm-gen-1)

## Supported versions and Hyper-V hosts keep working

Supported releases are unaffected, including Windows 11 versions 24H2 through 26H2 and Windows Server 2019, 2022, and 2025. They will continue running on Legacy BIOS devices and receiving security and quality updates, including Legacy BIOS boot fixes, under Microsoft’s published lifecycles.

Hyper-V will also keep running Generation 1 virtual machines with supported Windows releases, even on hosts upgraded to a future Windows version. Only the new Windows releases require a Generation 2 UEFI virtual machine.

[Microsoft Support](https://support.microsoft.com/en-us/servicing/os/windows/docs/2026/12/kb5143468-legacy-bios-boot-support-removal-from-future-windows-releases)

## Limits

Microsoft has not announced release dates for the next Windows 11 or Windows Server versions. Its planned additional guidance and tooling for converting Legacy BIOS installations to UEFI are unpublished.

## Primary sources

- [Legacy BIOS boot support removal from future Windows releases](https://support.microsoft.com/en-us/servicing/os/windows/docs/2026/12/kb5143468-legacy-bios-boot-support-removal-from-future-windows-releases) · Microsoft Support · 2026-12-12
- [Upgrade existing Azure Gen1 VMs to Gen2 (Trusted launch)](https://learn.microsoft.com/en-us/azure/virtual-machines/trusted-launch-existing-vm-gen-1) · Microsoft Learn

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50917281) · Hacker News · 2026-12-16

---

Vapor News drafted this brief with Gemini 4 Neon. AI review by an independent Antigravity agent. Primary sources checked on 2026-12-17.
