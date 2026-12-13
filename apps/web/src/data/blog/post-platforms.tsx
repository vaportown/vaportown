// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { PLATFORMS_ARTICLE } from "./manifest";

const opening = `Start a Claude Code session on Linux and check it from a Mac. The Linux host needs to choose a subscription, launch a process, and keep track of it. The Mac needs to show you what happened. Closing the window on the Mac shouldn’t stop the process on Linux.

That division guides Vapor’s cross-platform design. Share decisions that should agree across machines. Keep control of a process on the machine running it. Let each client decide how to present the result.`;

export const POST_PLATFORMS = essay(PLATFORMS_ARTICLE, "2026-12-13", opening, [
  {
    id: "host",
    label: "Follow a session on its host",
    body: `On a host with Vapor installed, the daemon running, and two Claude Code subscriptions configured, start with the terminal.

\`\`\`sh
vapor harness status
vapor claude
\`\`\`

Which subscription should get the session? Here’s a case from a [routing test](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapor-core/src/ranking.rs#L538-L563). Both subscriptions are eligible, both have half a week to go, and neither has an active session.

| Subscription | Used in five hours | Used this week | Weekly allowance left |
| --- | ---: | ---: | ---: |
| A | 90% | 10% | 90% |
| B | 20% | 80% | 20% |

**B ranks first.** At 90% use of the five-hour allowance, the [ranking function](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapor-core/src/ranking.rs#L63-L154) moves A behind candidates below that threshold. Change A’s five-hour reading to 89% and it ranks first. With the short-term penalty gone, A has more of its week’s allowance left than the fraction of the week remaining. B has less.

If the Mac independently sorted by remaining weekly allowance, it would recommend A in both cases. The Rust function takes a set of readings and a time, so the host can make the decision once and a test can repeat it without a provider login. The daemon gathers the readings and acts on the result.

For this example, pair the two workstations through [Vapor Pro Cloud Relay](/docs/cloud-relay). After launch, the Linux host watches the process. A paired client can lose its connection and return later. That’s different from the host going to sleep. A phone can display the last state it received while the workstation can’t run another command.`,
  },
  {
    id: "os",
    label: "Which machine should stay awake?",
    note: {
      term: "Host",
      anchor: "The Mac showing the session and the computer running it can have different power settings.",
      text: "Here the Linux host owns the process. The Mac is a client, even if it starts other sessions of its own.",
    },
    body: `Consider a control labeled **Keep awake**. The user wants the machine doing the work to keep running. The operating system decides which requests an application can make.

On Linux the terminal asks the system login service to inhibit idle sleep. On Windows the corresponding code requests system power. A screen can go dark in either case. Neither request keeps a remote computer awake.

Vapor groups these calls behind [host interfaces](https://github.com/vaportown/vapor/tree/v0.7.25/crates/vapor-os/src). If a service is missing or refuses a request, the caller can report that the control is unavailable. A test that flips a switch in memory wouldn’t catch that distinction.

The same split applies to starting the daemon. On macOS, installation registers a LaunchAgent. On Linux, it installs a systemd user service. If that service stops at logout, a session that worked during setup may disappear overnight. Check the host’s [service configuration](https://github.com/vaportown/vapor/blob/v0.7.25/README.md) before leaving it unattended.`,
  },
  {
    id: "clients",
    label: "Share session data with native clients",
    body: `A terminal might show a session in one row. A phone might open a separate screen for the same session. Both need to agree on which conversation you selected and whether it needs a reply.

The terminal calls Rust directly. [UniFFI](https://mozilla.github.io/uniffi-rs/latest/) generates code Swift and Kotlin can use to call the same library. Look closely at the [interface](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapor-app-core/src/bindings.rs#L9-L67). The client can pass a display width to \`sessions\` and get JSON back. The update method below accepts JSON and can return a typed error. Generating the interface catches the wrong argument type. It won’t tell you whether the text contains a list.

Try that distinction with stable Rust in a checkout of [Vapor 0.7.25](https://github.com/vaportown/vapor/tree/v0.7.25). Save this example in \`crates/vapor-app-core/examples/surface_input.rs\`, creating the examples directory if necessary. Passing \`None\` gives it an in-memory store.

\`\`\`rust
use vapor_app_core::bindings::{SurfaceCore, SurfaceError};

fn main() -> Result<(), SurfaceError> {
    let core = SurfaceCore::open("demo".into(), None)?;
    core.update_tasks("[]".into())?;
    assert!(matches!(
        core.update_tasks("{}".into()),
        Err(SurfaceError::Invalid { .. })
    ));
    println!("Accepted the empty list and rejected the object.");
    Ok(())
}
\`\`\`

From the repository root, run both the routing test and the example.

\`\`\`sh
cargo test --locked -p vapor-core --lib five_hour_demotion_dominates_weekly_spare
cargo run --locked -p vapor-app-core --no-default-features --features surface --example surface_input
\`\`\`

The test passes and the program prints \`Accepted the empty list and rejected the object.\` Both inputs are valid JSON. Only the array can represent a list of sessions.

That run exercises the Rust side. The next test for a port sends the same pair through the generated client. Does it show an empty list after the first call, then report a data error after the second? A client that turns every error into an empty list would make a broken update look like a day with no work.`,
  },
  {
    id: "evidence",
    label: "Read platform support one feature at a time",
    body: `The [platform inventory](https://github.com/vaportown/vapor-spec/blob/main/platforms.json) separates build results, runtime tests, and releases. Here’s how to interpret four examples alongside the [CLI release files](https://github.com/vaportown/vapor/releases/tag/v0.7.25).

| Target | What you can verify | What to check separately |
| --- | --- | --- |
| Apple silicon Mac and Linux | CLI archives for macOS, x86-64 Linux, and ARM64 Linux | The Mac menu bar app has its own installer and requirements. |
| iPhone and iPad | Apple bindings and an internal TestFlight build | A simulator result alone says nothing about background behavior on a phone. |
| Windows x86-64 | A CLI test listed a sample session through a daemon. Terminal tests ran without an interactive console. | Interactive sessions, service installation, and a public download each need their own evidence. |
| Android | Kotlin called Rust and displayed a sample session in an emulator. | A physical device and a distributed app are separate milestones. |

[Rex](https://www.superlogical.com/rex/docs/installation) has a separate release schedule. On a Mac, Vapor runs on macOS 14 or later and Rex requires macOS 15 or later. Both [Linux](https://www.superlogical.com/rex/docs/linux/installation) and Windows have a Rex server that can host panes for another client. The Windows desktop client requires alpha enrollment. On Windows, the installer adds the Rex CLI to your path. You start the server separately.

You can run a vendor CLI in your own terminal without Rex. Managed dispatch and Mission passes need a working Rex connection on the host. On Linux you can test that connection with a released Vapor CLI. On Windows, the next test is whether Vapor can launch a process in a Rex pane.

The launcher is a good example of what remains to port. [Rex on Windows](https://www.superlogical.com/rex/docs/windows/installation) installs \`rex.exe\`. The [Vapor CLI release](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapord/src/rex_client.rs#L1249-L1273) starts a pane through \`/usr/bin/env\`, and its [executable search](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapord/src/rex_client.rs#L1360-L1390) checks for a file named \`rex\`. A native Windows port needs to find the Windows executable and pass the session environment to the process. To test the whole path, create a pane, check which project opens, disconnect the client, and reconnect to the same session.

If you need a machine to run agents today, start with the [host downloads](/download). If you’re porting a client, pick one operation and test it through the client, across the language interface, and against a host that can refuse it.`,
  },
]);
