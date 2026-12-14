# Gravity Linux alpha brings Vulkan 1.4 to M4 Macs and MacBook Neo

> A rewritten GPU kernel driver, four-layer Windows translation stack, and Swift installer bring desktop Linux and 1080p gaming to M4 Macs and MacBook Neo.

- Canonical URL: https://vapor.town/news/gravity-linux-m4-macs-vulkan-1-4
- Published: 2026-12-14
- Discovery channels: Hacker News
- Pillar: systems-and-verification
- Reading time: 4 min

---

## Summary

On December 13, 2026, Gravity Linux released its Alpha for M4 Macs and MacBook Neo with Vulkan 1.4 and D3D12. A rewritten GPU kernel driver more than doubles original driver performance. Windows games run via Wine, DXVK, `vkd3d-proton`, FEX, and P3S, reaching 40 to 45 fps in Elden Ring at 1080p on an M4 Mac mini.

## Gravity Linux M4 Alpha and M5 milestones reported on December 13, 2026

| Subsystem or platform | Mechanism or scope | Measured result or boundary | Verification status |
| --- | --- | --- | --- |
| GPU driver and AAA gaming | Vulkan 1.4, D3D12, rewritten GPU kernel driver, Wine, DXVK, `vkd3d-proton`, FEX, and P3S | Over double original driver performance; Elden Ring runs at 40 to 45 fps at 1080p on M4 Mac mini | Core team tested on M4 Mac mini; Skyrim and Terraria tested on 8 GB MacBook Neo |
| Core-tested M4 and Neo hardware | 16in M4 Max MacBook Pro, 13in M4 MacBook Air, M4 Mac mini, and MacBook Neo | 4 models supported without Developer Mode; USB-C display out works across devices | Core team tested; 15in M4 MacBook Air and M4 Pro Mac mini community tested |
| Gated M4 devices and I/O limits | All iMac models, all 14in MacBook Pro models, Thunderbolt 4, HDR, and fingerprint reader | USB and PCIe tunneling limited to base M4; fingerprint reader nonfunctional on M4 Macs and MacBook Neo | Devices not tested by core team are gated behind installer Developer Mode flag |
| Audio and installation stack | `beatdropd` userspace daemon, redesigned kernel audio driver, and Swift GUI and TUI installer | Per-board and per-unit DSP calibration with fail-closed safety; up-front install validation | Shipped in December 13, 2026 Alpha via macOS `curl` install script |
| M5 and M6 roadmap | M5 GPU driver with Vulkan 1.4, raytracing, and mesh shading; M6 reverse engineering | 13in M5 MacBook Air image passes macOS 27.3 beta tests; 1 to 2 weeks estimated for full M5 with hardware | M5 Pro and M5 Max blocked on hardware access; $10,000 funding target listed |

## Translation stack and rewritten GPU driver

Running desktop Linux and Windows games on Apple M4 hardware requires reverse-engineered drivers and a bridge from x86-64 Windows binaries to 16 KB ARM64 Linux. On December 13, 2026, Gravity Linux released an Alpha build for M4 Macs and the 8 GB MacBook Neo with KDE, GNOME, and Sway desktops. Users install from macOS or update an installed system with `dnf` to pull the gaming stack.

Gravity Linux adapts Asahi Linux's M1 and M2 gaming translation stack to M4 and A18 Pro Apple silicon across four layers. Wine maps Windows system calls to Linux, and DXVK plus `vkd3d-proton` translate DirectX and D3D12 to Vulkan 1.4. FEX translates x86-64 instructions to ARM64 while P3S bridges 4 KB and 16 KB pages. Apple disabled several x86 hardware compatibility features on newer silicon, adding translation overhead. Profiling and rewriting the GPU kernel driver more than doubled original driver throughput. That driver sustains 40 to 45 fps in Elden Ring at 1080p on an M4 Mac mini alongside Skyrim and Terraria on the 8 GB MacBook Neo.

```sh
curl -fsSL https://install.gravitylinux.org | sh

# On an installed Gravity Linux system:
dnf update --refresh
dnf install steam
```

## Rebuilt audio stack and Swift installer

The December 13, 2026 release replaces the audio subsystem with `beatdropd`, a userspace daemon built by blackbox reverse engineering the macOS audio stack. Paired with a redesigned kernel audio driver and bootloader updates, `beatdropd` applies per-board and per-unit DSP calibration under a fail-closed speaker safety model.

Installation moves to a new Swift installer with GUI and TUI modes and expanded pre-flight checks. Because the core team owns four machines (16in M4 Max MacBook Pro, 13in M4 MacBook Air, M4 Mac mini, and MacBook Neo), only those four install by default. Community-tested 15in M4 MacBook Air and M4 Pro Mac mini systems, along with untested 14in MacBook Pro and iMac models, sit behind an opt-in Developer Mode toggle.

## Hardware boundaries, upstreaming, and M5 readiness

Supported M4 Macs and the MacBook Neo still carry hardware limits in Alpha. USB-C display output works across devices, whereas Thunderbolt 4 USB and PCIe tunneling work only on base M4 chips. HDR remains unreliable pending a DCP driver refactor, power draw exceeds macOS slightly, and the fingerprint reader is nonfunctional on M4 and MacBook Neo. On the MacBook Neo, 6 GHz Wi-Fi can drop and webcam noise remains elevated.

Gravity Linux reports that M5 reverse engineering is finished, including a Vulkan 1.4 driver with raytracing and mesh shading. A 13in M5 MacBook Air image passes integration tests on a macOS 27.3 beta and awaits public macOS 27.3 release. M5 Pro and M5 Max support remains blocked on hardware access; maintainers estimate 1 to 2 weeks once funded against a $10,000 GitHub Sponsors goal. Beta promotion awaits remaining Linux kernel driver reviews (bootloader review is complete) and additional upstreaming capacity.

## Limits

Core-team testing covers four M4 and MacBook Neo models, gating iMacs, 14in MacBook Pros, and community-tested variants behind Developer Mode. Thunderbolt 4 tunneling works only on base M4, and fingerprint readers do not work on M4 or Neo. HDR and Neo 6 GHz Wi-Fi remain unstable, while Elden Ring frame rates are maintainer-reported without independent benchmarks.

## Common questions

### Which M4 Macs are tested without Developer Mode in the December 13, 2026 Gravity Linux release?

The core team tested four machines: the 16in M4 Max MacBook Pro, 13in M4 MacBook Air, M4 Mac mini, and MacBook Neo. Community testers ran the 15in M4 MacBook Air and M4 Pro Mac mini, while every model outside the core-tested four requires enabling Developer Mode in the installer.

### Why does x86-64 gaming on M4 Linux require four translation layers and face extra overhead?

Running x86-64 Windows games on 16 KB ARM64 Linux combines Wine for Windows APIs with DXVK and `vkd3d-proton` for Vulkan 1.4 translation. FEX translates x86-64 instructions to ARM64, and P3S bridges 4 KB and 16 KB pages. Apple disabled x86 compatibility hardware on newer Apple silicon, compounding per-layer overhead.

### What is blocking Gravity Linux releases for M5 MacBook Air, M5 Pro, and M5 Max systems?

M5 reverse engineering and a Vulkan 1.4 driver with raytracing and mesh shading are complete. A 13in M5 MacBook Air image passes macOS 27.3 beta tests and awaits public macOS 27.3 release. M5 Pro and M5 Max builds remain blocked because no team member owns those machines.

## Primary sources

- [Support for M4 Class Macs with Vulkan 1.4; Significant M5 Progress; Release/Progress Update — Gravity Linux](https://gravitylinux.org/blog/m4-release) · gravitylinux.org (2026-12-14, Primary source)
- [Hacker News discussion: Linux for M4 Macs with Vulkan 1.4; M5 Launch Imminent; Gravity Linux Release](https://news.ycombinator.com/item?id=50880229) · Hacker News (2026-12-14, Hacker News)

## Related on Vapor

- [Cumulus, vapor-spec, and vlint developer tools](https://vapor.town/developers): Explore developer tools and specifications for Cumulus, vapor-spec, and vlint on vapor.town.

---

Vapor engineering drafted this brief with Gemini 4 Neon. AI review by Gemini 4 Carbon. Primary sources checked on 2026-12-14.
