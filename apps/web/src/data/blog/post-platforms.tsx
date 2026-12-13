// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { PLATFORMS_ARTICLE } from "./manifest";

const opening = `Start a Codex session on Linux and check it from a Mac. The Linux host needs to choose a subscription, launch a process, and keep track of it. The Mac needs to show you what happened. Closing the window on the Mac shouldn’t stop the process on Linux.

That division guides Vapor’s cross-platform design. Share decisions that should agree across machines. Keep control of a process on the machine running it. Let each client decide how to present the result.`;

export const POST_PLATFORMS = essay(PLATFORMS_ARTICLE, opening, [
  {
    id: "host",
    label: "Follow a session on its host",
    body: `On a host with Vapor installed, the daemon running, and Codex subscriptions configured, start with the terminal.

\`\`\`sh
vapor harness status
vapor codex
\`\`\`

Suppose one subscription has plenty of room in its five-hour window but little left for the week. A second has room in both. The host has to consider both windows before starting a process. A client that ranked subscriptions by the first bar alone could give you different advice.

Vapor keeps [routing decisions in Rust](https://github.com/vaportown/vapor/tree/v0.7.24/crates/vapor-core). The daemon gathers usage readings and applies the decision. The core can evaluate the same inputs in a test without opening a terminal or signing in to a provider.

For this example, pair the two workstations through [Vapor Pro Cloud Relay](/docs/cloud-relay). After launch, the Linux host watches the process. A paired client can lose its connection and return later. That’s different from the host going to sleep. A phone can display the last state it received while the workstation can’t run another command.`,
  },
  {
    id: "os",
    label: "Give the operating system a specific job",
    body: `Consider a control labeled **Keep awake**. The user wants the machine doing the work to keep running. The operating system decides which requests an application can make.

On Linux the terminal asks the system login service to inhibit idle sleep. On Windows the corresponding code requests system power. A screen can go dark in either case. Neither request keeps a remote computer awake.

Vapor groups these calls behind [host interfaces](https://github.com/vaportown/vapor/tree/v0.7.24/crates/vapor-os/src). If a service is missing or refuses a request, the caller can report that the control is unavailable. A test that flips a switch in memory wouldn’t catch that distinction.

The same split applies to starting the daemon. On macOS, installation registers a LaunchAgent. On Linux, it installs a systemd user service. If that service stops at logout, a session that worked during setup may disappear overnight. Check the host’s [service configuration](https://github.com/vaportown/vapor/blob/v0.7.24/README.md) before leaving it unattended.`,
  },
  {
    id: "clients",
    label: "Share session data with native clients",
    body: `A terminal might show a session in one row. A phone might open a separate screen for the same session. Both need to agree on which conversation you selected and whether it needs a reply.

[Vapor’s app core](https://github.com/vaportown/vapor/tree/v0.7.24/crates/vapor-app-core) prepares data for clients. UniFFI generates bindings so Swift or Kotlin can call Rust functions and receive records and errors in familiar types. The terminal can call Rust directly. Decisions about keyboard shortcuts, touch targets, and window layout stay with the client.

A useful porting test gives a client a sample session, asks it to display the session, and then tries an operation that requires pairing. Getting the expected refusal tells us more than compiling the interface does. It tests how the application handles a decision from the shared code.`,
  },
  {
    id: "evidence",
    label: "Read platform support one feature at a time",
    body: `The [platform inventory](https://github.com/vaportown/vapor-spec/blob/main/platforms.json) separates build results, runtime tests, and releases. Here’s how to interpret four examples alongside the [CLI release files](https://github.com/vaportown/vapor/releases/tag/v0.7.24).

| Target | What you can verify | What to check separately |
| --- | --- | --- |
| Apple silicon Mac and Linux | CLI archives for macOS, x86-64 Linux, and ARM64 Linux | The Mac menu bar app has its own installer and requirements. |
| iPhone and iPad | Apple bindings and an internal TestFlight build | A simulator result alone says nothing about background behavior on a phone. |
| Windows x86-64 | A CLI test listed a sample session through a daemon. Terminal tests ran without an interactive console. | Interactive sessions, service installation, and a public download each need their own evidence. |
| Android | Kotlin called Rust and displayed a sample session in an emulator. | A physical device and a distributed app are separate milestones. |

[Rex](https://www.superlogical.com/rex/docs/installation) has a separate release schedule. Its Linux and Windows servers can host panes for another client. The Windows desktop client requires alpha enrollment, and the Linux desktop client is in development. Running a vendor CLI in your own terminal doesn’t require Rex. Managed dispatch and Mission passes need a working Rex connection on the host. Test pane creation and reattachment before relying on either workflow.

The launcher is a good example of what remains to port. [Rex on Windows](https://www.superlogical.com/rex/docs/windows/installation) installs \`rex.exe\`. The [Vapor CLI release](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/rex_client.rs#L1157-L1181) starts a pane through \`/usr/bin/env\`, and its [executable search](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/rex_client.rs#L1268-L1298) checks for a file named \`rex\`. A native Windows port needs to find the Windows executable and pass the session environment to the process. To test the whole path, create a pane, check which project opens, disconnect the client, and reconnect to the same session.

If you need a machine to run agents today, start with the [host downloads](/download). If you’re porting a client, pick one operation and test it through the client, across the language interface, and against a host that can refuse it.`,
  },
]);
