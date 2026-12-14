// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { REX_GUIDE } from "../doc-nav";
import { essay } from "./essay";
import { PLATFORMS_ARTICLE } from "./manifest";

const opening = `Start a Claude Code session on Linux and check it from a Mac. The Linux host needs to choose a subscription, launch a process, and keep track of it. The Mac needs to show you what happened. Closing the window on the Mac shouldn’t stop the process on Linux.

That division guides Vapor’s cross-platform design. Share decisions that should agree across machines. Keep control of a process on the machine running it. Let each client decide how to present the result.`;

export const POST_PLATFORMS = essay(PLATFORMS_ARTICLE, "2026-12-13", opening, [
  {
    id: "host",
    label: "Follow a session on its host",
    body: `On Linux, check which subscriptions the local service can see. Then ask Vapor to start Claude Code.

\`\`\`sh
vapor harness status
vapor claude
\`\`\`

For this [Vapor 0.7.27](https://github.com/vaportown/vapor/tree/v0.7.27) example, assume two healthy, idle subscriptions and no scheduled Mission work. Both weekly meters reset in three and a half days.

| Subscription | Five-hour allowance used | Weekly allowance used |
| --- | ---: | ---: |
| A | 90% | 10% |
| B | 20% | 60% |

**Which subscription gets the session?** Vapor picks B. At 90% use of the five-hour allowance, the [ranking function](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/ranking.rs#L63-L154) moves A behind B. Change A’s reading to 89% and Vapor picks A. Both are below the short-term threshold. A has 90% of its weekly allowance left to cover half a week, and B has 40%.

There’s a second decision. The terminal [requests the Frontier tier](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/swap.rs#L722-L753). The host can lower that request to Standard to conserve fuel. Then it [takes the first subscription eligible for the selected tier](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/lease.rs#L451-L502). Once a subscription reaches [80% weekly use](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/ranking.rs#L304-L316), it can take a Standard session but can’t take a new Frontier session.

Set A’s five-hour reading back to 90%. Give B [the readings from the ranking test](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/ranking.rs#L548-L573), 20% for five hours and 80% for the week. **B ranks first in both runs below.** Change only how much fuel the host holds in reserve.

| Reserve | Tier after the fuel check | Subscription selected |
| --- | --- | --- |
| 25 fuel (default) | Standard | B |
| 10 fuel | Frontier | A |

You can work this out from [the fuel estimate](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/fuel_governor.rs#L16-L265). The smaller remaining allowance on each subscription sets its contribution. A has 10% left in the five-hour window and B has 20% left for the week. At 100 fuel per full window that adds up to 30 fuel. With the default reserve plus a 15 fuel margin, the host conserves fuel at 40 or less. Lower the reserve to 10 and that threshold drops to 25. The host can keep Frontier, which rules out B.

A Mac sorting two progress bars would miss that change. The Linux daemon knows the reserve, checks the tier, and records which subscription it chose. The Mac can show that choice without reproducing the host’s policy.

To check the session from the Mac, pair the two workstations through [Vapor Pro Cloud Relay](/docs/cloud-relay). After launch, the Linux host watches the process. A paired client can lose its connection and return later. That’s different from the host going to sleep. A phone can display the last state it received while the workstation can’t run another command.`,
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

Vapor groups these calls behind [host interfaces](https://github.com/vaportown/vapor/tree/v0.7.27/crates/vapor-os/src). If a service is missing or refuses a request, the caller can report that the control is unavailable. A test that flips a switch in memory wouldn’t catch that distinction.

An SSH connection can change the result of a test. Start the daemon over SSH, open another connection to observe it, and close the first one. You’ve proved that it survived one disconnect. What happens when the last login ends?

We tested the last logout using a disposable user on Debian 13 with [Vapor 0.7.27](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/systemd.rs#L93-L104). We installed the daemon as a systemd user service. With lingering off, the test login stayed in the closing state while an idle Rex server ran. Once that session ended, the user manager stopped and the health check failed. We repeated the test with lingering on. The daemon answered after logout with the same process ID it had before.

\`\`\`sh
loginctl show-user "$USER" -p Linger
vapor daemon status
\`\`\`

The first command tells you about the user manager’s lifetime. The second tells you whether the daemon answers at this moment. [Check both on the Linux host](/docs/getting-started#linux-logout). If you started the daemon in the foreground, keep its terminal open. On macOS, a LaunchAgent belongs to a login session.`,
  },
  {
    id: "clients",
    label: "Share session data with native clients",
    body: `A terminal might show a session in one row. A phone might open a separate screen for the same session. Both need to agree on which conversation you selected and whether it needs a reply.

The terminal calls Rust directly. [UniFFI](https://mozilla.github.io/uniffi-rs/latest/) generates code Swift and Kotlin can use to call the same library. Look closely at the [interface](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-app-core/src/bindings.rs#L9-L67). The client can pass a display width to \`sessions\` and get JSON back. The update method below accepts JSON and can return a typed error. Generating the interface catches the wrong argument type. It won’t tell you whether the text contains a list.

Try that distinction with stable Rust in a checkout of [Vapor 0.7.27](https://github.com/vaportown/vapor/tree/v0.7.27). Save this example in \`crates/vapor-app-core/examples/surface_input.rs\`, creating the examples directory if necessary. Passing \`None\` gives it an in-memory store.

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
    body: `The [platform inventory](https://github.com/vaportown/vapor-spec/blob/main/platforms.json) separates build results, runtime tests, and releases. Here’s how to interpret four examples alongside the [CLI release files](https://github.com/vaportown/vapor/releases/tag/v0.7.29).

| Target | What you can verify | What to check separately |
| --- | --- | --- |
| Apple silicon Mac and Linux | CLI archives for macOS, x86-64 Linux, and ARM64 Linux | The Mac menu bar app has its own installer and requirements. |
| iPhone and iPad | Apple bindings and an internal TestFlight build | A simulator result alone says nothing about background behavior on a phone. |
| Windows x86-64 | A CLI test listed a sample session through a daemon. Terminal tests ran without an interactive console. | Interactive sessions, service installation, and a public download each need their own evidence. |
| Android | Kotlin called Rust and displayed a sample session in an emulator. | A physical device and a distributed app are separate milestones. |

[Rex](https://www.superlogical.com/rex/docs/installation) has a separate release schedule. On a Mac, Vapor runs on macOS 14 or later and Rex requires macOS 15 or later. Both [Linux](https://www.superlogical.com/rex/docs/linux/installation) and Windows have a Rex server that can host panes for another client. The Windows desktop client requires alpha enrollment. On Windows, the installer adds the Rex CLI to your path. You start the server separately.

You can run a vendor CLI in your own terminal without Rex. Managed dispatch and Mission passes need a working Rex connection on the host.

**What did the Linux test prove?** On an ARM64 Debian host, Vapor 0.7.27 and Rex 1.0.1 opened a pane with an empty subscription pool. The launch returned an ID. The session then failed because no harness was eligible.

We registered a local stand-in for Codex that printed its working directory and waited. We launched it, opened another shell, and [looked up the launch receipt](${REX_GUIDE.path}#launch-receipt). The session had gone from \`launching\` to \`working\`. Its ID and pane matched the first reply. The process was running in the directory we requested. No extra pane appeared. This tests the handoff between Vapor and Rex without a provider login or a model call.

**What works on Windows?** The [Windows job for Vapor 0.7.29](https://github.com/vaportown/vapor/actions/runs/49186372671/job/151311000402) built \`vapor.exe\` and \`vapord.exe\`. It tested host health, a power request, local app storage, and signed file exchange. The CLI read a [sample session](https://github.com/vaportown/vapor/blob/v0.7.29/crates/vapord/tests/fixtures/qualify_session_reader.rs#L65-L107) from the daemon over HTTP. The test gave the daemon a session to list. It never sent a keystroke to an agent.

The [stable Rex release list](https://blob.superlogical.com/api/releases/rex/stable) included x64 and ARM64 downloads. Both Windows archives for 1.0.1 matched their published SHA-256 digests and contained \`rex.exe\`. Launching a session from Vapor requires a change to the host code.

The [Windows installation instructions](https://www.superlogical.com/rex/docs/windows/installation) explain how to start the server. The [Vapor 0.7.29 daemon](https://github.com/vaportown/vapor/blob/v0.7.29/crates/vapord/src/rex_client.rs#L1249-L1273) starts a pane through \`/usr/bin/env\`, and its [executable search](https://github.com/vaportown/vapor/blob/v0.7.29/crates/vapord/src/rex_client.rs#L1360-L1390) checks for a file named \`rex\`. A native Windows port needs to find the Windows executable and pass the session environment to the process. To test the whole path, create a pane, check which project opens, disconnect the client, and reconnect to the same session.

If you need a machine to run agents today, start with the [host downloads](/download). If you’re porting a client, pick one operation and test it through the client, across the language interface, and against a host that can refuse it.`,
  },
]);
