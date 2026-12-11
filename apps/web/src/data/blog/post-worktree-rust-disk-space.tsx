// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Fragment } from "react";
import { MarkdownView } from "../../components/MarkdownView";
import {
  MarginNote,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
} from "../../components/blog/TuftePrimitives";
import type { BlogPostDocument } from "./types";

const opening = `Running parallel Claude Code, Codex, and Cursor sessions in Git worktrees turns a 2 TB Mac into a full disk in 48 hours. On our main development Mac, overnight agent builds pushed free space down to 268 GiB while 565 GiB sat inside temporary worktree directories alone. Reclaiming the drive and installing structural guardrails brought free space back to 1,064 GiB (1.14 TB).

Most guides on Claude Code worktrees stop once \`git worktree add\` succeeds. They skip what happens when six parallel agents compile the same Rust workspace, Swift package, and Xcode iOS target at the same time. Git shares commit history across worktrees, while every untracked build directory multiplies on disk.

You cannot solve that with one tool. Sharing \`CARGO_TARGET_DIR\` deadlocks concurrent agents on Cargo file locks. Enabling \`sccache\` globally breaks sandboxed agents with \`Operation not permitted\`, and \`sccache\` saves CPU time rather than disk space on its own. Stopping accumulation permanently takes three layers: lean Cargo profiles with a sandbox-safe \`sccache\` wrapper, an hourly \`lsof\`-gated \`launchd\` janitor, and a scheduled Vapor Mission for judgment and verified archival.`;

const takeawayTitle = "Three layers that keep parallel agent machines above 1 TB free";
const takeaways = [
  "Layer 1 (Build config): Strip dependency debuginfo in ~/.cargo/config.toml and route rustc through a 40-line C wrapper that uses a launchd sccache daemon when reachable and falls back to rustc inside strict sandboxes.",
  "Layer 2 (Hourly janitor): Reap idle worktree target/, .build/, and Xcode intermediate folders with a zero-LLM launchd script gated by pre- and post-staging lsof checks.",
  "Layer 3 (Vapor Mission): Schedule a 2 to 3x per week Vapor Mission on spare quota to monitor Layer 1 and Layer 2 health, catch new bloat patterns, and archive dormant models and datasets with SHA-256 verification.",
];

const sections = [
  {
    id: "why-worktrees-multiply-disk",
    label: "Why parallel agent worktrees fill an SSD overnight",
    note: {
      term: "Worktree multiplication",
      anchor: `Git worktrees isolate working files while sharing the object store under \`.git\`. Build tools ignore that sharing because build outputs are untracked. Every Claude Code worktree, Codex worktree, or Cursor worktree that runs \`cargo test\` allocates its own \`target\` directory from scratch, often 10 to 40 GiB per branch. Read our [Git worktrees setup guide](/docs/git-worktrees-for-coding-agents) for branch and port isolation basics.`,
      text: "On APFS, copying a file clones its blocks, while fresh compiler writes allocate brand-new physical blocks in each worktree.",
    },
    body: `During one 24-hour audit of our Apple silicon build machine running parallel Claude Code, Codex, and Antigravity sessions across Rust, Swift, and TypeScript repos, we measured where 1.1 TB of storage had gone.

| Source on disk | Measured size | Cause | Structural fix |
| --- | ---: | --- | --- |
| Temporary Rust and Swift worktree builds | 565 GiB | Parallel agents created per-session worktrees and target folders without teardown | Lean Cargo dev profile, sandbox-safe \`sccache\`, hourly \`lsof\` janitor |
| Idle branch checkouts (Cargo, SwiftPM, Xcode) | 242 GiB | Full DWARF debuginfo on dependencies and per-worktree \`SourcePackages\` clones | Strip dep debuginfo, shared Xcode package cache, 24h to 48h janitor sweep |
| System temp, Clang, and locked \`node_modules\` | 79 GiB | Abandoned webpack bundles, test scratchpads, and lockfile-reproducible installs | Hourly janitor covering temp prefixes and lockfile-backed \`node_modules\` |
| Dormant models, datasets, and old research trees | 310 GiB | Months of unused GGUF/MLX weights, trial runs, and dated worktrees on internal SSD | 2 to 3x/week Vapor Mission archiving to external SSD with SHA-256 and symlinks |

Notice the split. More than 70% of the consumption came from rebuildable compiler output generated in the previous 48 hours. Even after one manual sweep reclaimed 449 GiB, overnight agent runs wrote another 250 GiB before morning. Manual cleanup loses to agent velocity.`,
  },
  {
    id: "why-standard-fixes-fail",
    label: "Why CARGO_TARGET_DIR, cargo clean, and sccache alone fail",
    note: {
      term: "Cargo issue #16804",
      anchor: `Developers hit the same wall once they move past two parallel agents. Cargo tracks this gap in [rust-lang/cargo#16804](https://github.com/rust-lang/cargo/issues/16804): stable Cargo has no lock-free concurrent build cache across worktrees and no automatic target eviction policy.`,
      text: "Cargo keys incremental artifacts by absolute path, so two worktrees at different directories cannot reuse each other's workspace incremental cache even when they share a target folder.",
    },
    body: `Each single-tool fix leaves a failure mode open when multiple coding agents run side by side.

| Approach | Saves disk | Safe for parallel agents | Works in agent sandboxes | Operational limit |
| --- | --- | --- | --- | --- |
| Shared \`CARGO_TARGET_DIR\` | Moderate | No (blocks on Cargo build locks) | Yes | Agents stall waiting on locks and still miss workspace incremental keys |
| Global \`sccache\` alone | No (saves CPU) | Yes | No (\`EPERM\` on socket) | Every worktree still materializes a full \`target\` directory locally |
| Manual \`cargo clean\` or \`cargo sweep\` | Temporary | Risky if run during builds | Yes | Reactive; overnight agent runs outpace manual runs |
| APFS \`clonefile\` warming | High initially | Yes | Yes | Diverging builds still accumulate dead objects without an idle reaper |
| **3-layer Vapor architecture** | **High and sustained** | **Yes (dual \`lsof\` gate)** | **Yes (C fallback wrapper)** | **Pairs small targets, shared CPU cache, hourly reaping, and Mission oversight** |

The biggest misconception in Rust forums is that \`sccache\` solves disk space. It does the opposite first: it adds its own cache directory while Cargo still writes full rlibs and binaries into every worktree's \`target\` directory. What \`sccache\` changes is the economics of deletion. When compiled dependency crates sit in a 30 GiB \`sccache\` store, deleting an idle worktree's 15 GiB \`target\` directory costs seconds on rebuild instead of minutes.`,
  },
  {
    id: "layer-1-cargo-and-sccache",
    label: "Layer 1: shrink target/ and keep sccache working in sandboxes",
    note: {
      term: "Seatbelt EPERM",
      anchor: `Setting \`rustc-wrapper = "/opt/homebrew/bin/sccache"\` globally in \`~/.cargo/config.toml\` breaks sandboxed coding agents immediately. When Claude Code, Codex, or Antigravity runs \`cargo test\` inside macOS Seatbelt (\`sandbox-exec\`) or Linux Bubblewrap, the sandbox denies local sockets and \`sccache\` aborts with \`Operation not permitted (os error 1)\`.`,
      text: "Testing inside a network-disabled macOS sandbox confirmed both default TCP port 4226 and Unix domain sockets return EPERM.",
    },
    body: `Start by cutting the size of every dev build globally in \`~/.cargo/config.toml\`. Keeping line tables for workspace crates preserves file names and line numbers in panic backtraces, while turning off debuginfo for third-party dependencies removes most of the DWARF weight inside \`deps\`.

\`\`\`toml
# ~/.cargo/config.toml
[build]
rustc-wrapper = "/Users/you/.local/share/vapor-disk-janitor/vapor-rustc-wrapper"

[profile.dev]
debug = "line-tables-only"
split-debuginfo = "unpacked"

[profile.dev.package."*"]
debug = false

[cache]
auto-clean-frequency = "7 days"
\`\`\`

Next, run \`sccache\` as a foreground macOS LaunchAgent bound to a fixed Unix socket and capped at 30 GiB. Passing \`SCCACHE_START_SERVER=1\` and \`SCCACHE_NO_DAEMON=1\` without the client \`--start-server\` flag keeps the process under \`launchd\` supervision instead of forking and respawning in a loop.

\`\`\`xml
<!-- ~/Library/LaunchAgents/town.vapor.sccache.plist -->
<dict>
  <key>Label</key><string>town.vapor.sccache</string>
  <key>ProgramArguments</key>
  <array><string>/opt/homebrew/bin/sccache</string></array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>SCCACHE_START_SERVER</key><string>1</string>
    <key>SCCACHE_NO_DAEMON</key><string>1</string>
    <key>SCCACHE_IDLE_TIMEOUT</key><string>0</string>
    <key>SCCACHE_DIR</key><string>/Users/you/Library/Caches/sccache</string>
    <key>SCCACHE_CACHE_SIZE</key><string>30G</string>
    <key>SCCACHE_SERVER_UDS</key><string>/private/tmp/sccache-501.sock</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict>
\`\`\`

To keep sandboxed agents from failing, point \`rustc-wrapper\` at a tiny compiled C binary instead of \`sccache\` directly. The wrapper checks \`connect()\` on the Unix socket in under 0.1 ms. If the daemon is reachable, it executes \`sccache\`. If a sandbox returns \`EPERM\` or the daemon is stopped, it executes \`rustc\` directly with zero delay and exit status preserved.

\`\`\`c
/* Compile with: cc -O2 -Wall -Wextra -o vapor-rustc-wrapper vapor-rustc-wrapper.c */
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>

static int can_reach_sccache(const char *sock_path) {
    if (!sock_path || !sock_path[0] || access("/opt/homebrew/bin/sccache", X_OK) != 0) return 0;
    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0) return 0;
    struct sockaddr_un addr = {0};
    addr.sun_family = AF_UNIX;
    if (strlen(sock_path) >= sizeof(addr.sun_path)) { close(fd); return 0; }
    strncpy(addr.sun_path, sock_path, sizeof(addr.sun_path) - 1);
    int ok = (connect(fd, (struct sockaddr *)&addr, sizeof(addr)) == 0);
    close(fd);
    return ok;
}

int main(int argc, char **argv) {
    if (argc < 2) return 1;
    const char *sock = getenv("SCCACHE_SERVER_UDS");
    if (!sock || !sock[0]) sock = "/private/tmp/sccache-501.sock";
    if (can_reach_sccache(sock)) {
        setenv("SCCACHE_SERVER_UDS", sock, 0);
        char **next = malloc((size_t)(argc + 2) * sizeof(char *));
        if (next) {
            next[0] = "/opt/homebrew/bin/sccache";
            for (int i = 1; i < argc; i++) next[i] = argv[i];
            next[argc] = NULL;
            execv("/opt/homebrew/bin/sccache", next);
        }
    }
    execvp(argv[1], &argv[1]);
    return 127;
}
\`\`\`

In production verification on our Mac, unsandboxed builds logged 1,315 compile requests and 167 Rust cache hits with zero errors during the first hour, while sandboxed builds fell back to \`rustc\` and exited 0 in 0.15 s. For Swift and Xcode worktrees, add \`-clonedSourcePackagesDirPath ~/Library/Caches/vapor-spm-packages\` to your \`xcodebuild\` invocations so worktrees stop cloning 2 to 3 GiB of identical Swift packages per branch.`,
  },
  {
    id: "layer-2-lsof-janitor",
    label: "Layer 2: reap idle build caches hourly without an LLM",
    note: {
      term: "Dual lsof staging",
      anchor: `An hourly cron job that calls \`rm -rf\` directly will eventually delete a \`target\` directory out from under an active agent. Our janitor renames each idle candidate into a staging directory on the same filesystem, runs \`lsof\` a second time against the staging directory, and moves any opened folder back before deleting.`,
      text: "Atomic rename on APFS preserves open file descriptors, so a post-rename lsof scan catches any build that opened a file between the first check and the move.",
    },
    body: `Mechanical cache reaping does not belong in an LLM prompt. It should burn zero tokens, run even when model quotas are exhausted, and enforce deterministic safety rules.

Our background \`launchd\` agent runs every 3600 seconds at \`Nice=10\` and \`LowPriorityIO=true\`. It inspects only verified rebuildable directories: Cargo targets containing \`CACHEDIR.TAG\` or \`debug/deps\`, SwiftPM \`.build\` directories, Xcode intermediate caches inside \`dist/ios-*\` (while preserving \`Build/Products\` app bundles), Next.js \`.next\` caches, and \`node_modules\` directories backed by a sibling lockfile. Primary checkouts stay on a permanent protect list.

Idle windows tighten automatically when free space drops below 500 GiB:

- Temporary agent worktree caches: 3 hours idle normally, 1 hour under pressure.
- Workspace branch build directories and old agent scratchpads: 24 hours idle normally, 12 hours under pressure.
- Non-primary dated checkouts: 48 hours idle normally, 24 hours under pressure.

One subtle performance bug showed up on our first live run. Checking whether a directory is open by scanning every line of \`lsof -Fn\` output per visited folder turned into 300 million string prefix checks and burned 2 minutes of CPU. Precomputing a single set of all ancestor paths from \`lsof\` once reduced every open-handle check to an \`O(1)\` hash lookup in 15 ms.

\`\`\`python
def get_open_ancestors() -> set[str]:
    out = subprocess.check_output(["/usr/sbin/lsof", "-Fn"], text=True, stderr=subprocess.DEVNULL)
    ancestors: set[str] = set()
    for line in out.splitlines():
        if not line.startswith("n/"):
            continue
        p = line[1:].rstrip("/")
        while p and p not in ancestors:
            ancestors.add(p)
            idx = p.rfind("/")
            if idx <= 0:
                break
            p = p[:idx]
    return ancestors
\`\`\`

On its first live run, the janitor reclaimed 49 GB of newly idle overnight targets and locked \`node_modules\` without disturbing any running session.`,
  },
  {
    id: "layer-3-vapor-missions",
    label: "Layer 3: delegate judgment and archival to Vapor Missions",
    note: {
      term: "Vapor Missions",
      anchor: `[Vapor Missions](/app#missions) run recurring, checkpointed agent passes on your local host, using spare subscription quota before a reset window expires. When a pass hits an ambiguous directory or a health failure, the agent escalates to your Mac or iPhone with \`vapor report --problem\` or \`vapor ask\`.`,
      text: "Local Missions and account switching in Vapor are free on macOS and Linux. Vapor Pro ($10/mo) connects paired hosts and iOS devices over Cloud Relay.",
    },
    body: `Deterministic scripts excel at known cache shapes and fail at everything else. They cannot recognize a brand-new 15 GiB model download cache, notice that \`sccache\` hit rates collapsed after a toolchain upgrade, or decide which dormant 30-day research datasets belong on an external SSD.

That is where **Vapor** and **Vapor Missions** close the loop across the whole workflow:

1. **During active work ([Vapor CLI](/harness)):** Vapor pools your Claude Code, Codex, and Antigravity accounts, swaps rate-limited sessions live in the same terminal pane, and hands finished PRs to \`vapor land\` so session worktrees get removed once merged instead of rotting on disk.
2. **Every hour (Layer 2 LaunchAgent):** The deterministic janitor sweeps idle Rust, Swift, Xcode, and Node build artifacts with dual \`lsof\` checks and writes a JSON status file.
3. **Two to three times a week ([Vapor Missions](/app#missions)):** A routine Mission inspects Layer 1 and Layer 2 health, compares top-level directory growth against its last checkpoint, proposes new cache patterns to fold into the janitor, and archives dormant assets (14+ days idle, 2+ GiB, zero open handles) to an external volume with full SHA-256 readback verification and local symlinks.

\`\`\`sh
# Create a 2.5-day (~2.8x/week) disk steward Mission in Vapor
vapor mission create disk-steward \\
  "$(cat ~/.local/share/vapor-disk-janitor/mission-brief-disk-steward.md)" \\
  --title "Mac Disk Steward" \\
  --class routine \\
  --cwd "$HOME" \\
  --every 216000
\`\`\`

If the external archive drive is disconnected, the Mission skips archival and records a quiet checkpoint unless internal free space falls below 500 GiB. Pair it with [Vapor Trail](/blog/measuring-ai-subscription-subsidies) to track session token burn alongside disk growth, and [Vapor Browser](/browser) when agents need isolated WebKit sessions without spawning duplicate Chrome user-data directories.`,
  },
  {
    id: "faq",
    label: "Common questions",
    note: {
      term: "AEO quick reference",
      anchor: `These four questions come up repeatedly in Rust and Claude Code worktree threads. Each answer assumes parallel coding agents running on macOS 14+ or Linux with Cargo 1.88 or newer.`,
      text: "Check your Cargo version with cargo --version before enabling cache.auto-clean-frequency in ~/.cargo/config.toml.",
    },
    body: `### Does \`sccache\` reduce Rust \`target\` directory size across Git worktrees?

No. \`sccache\` caches compiled dependency objects to save CPU time, while Cargo still writes compiled artifacts into each worktree's \`target\` folder. \`sccache\` reduces disk usage indirectly by making aggressive automated deletion of idle \`target\` directories cheap to rebuild.

### Why does \`sccache\` fail with \`Operation not permitted\` in Claude Code or Codex?

Sandboxed coding agents restrict local TCP and Unix domain sockets under macOS Seatbelt or Linux Bubblewrap. When \`RUSTC_WRAPPER\` points directly to \`sccache\`, the kernel blocks its daemon connection and returns \`EPERM\`. Use a 40-line C wrapper that probes the socket first and falls back to \`rustc\` when blocked.

### Is sharing \`CARGO_TARGET_DIR\` safe across parallel Git worktrees?

No for concurrent agents. Cargo acquires an exclusive lock on the build directory, causing parallel Claude Code or Codex runs to stall waiting on locks. Because Cargo keys workspace incremental caches by absolute path, separate worktrees still cannot share workspace incremental artifacts inside one target folder.

### How do I safely clean abandoned Claude Code or Codex worktrees without breaking running builds?

Never run blind \`rm -rf\` sweeps against active workspaces. Check directory modification times, run \`lsof -Fn\` to exclude any directory with open file descriptors, atomically rename candidates into a staging folder on the same filesystem, re-run \`lsof\` against the staging folder, and delete only unreferenced directories. Pair that hourly janitor with a scheduled [Vapor Mission](/app#missions) to catch new bloat sources and archive dormant assets.`,
  },
];

export const POST_WORKTREE_RUST_DISK_SPACE: BlogPostDocument = {
  slug: "claude-code-worktree-rust-disk-space",
  title: "Claude Code worktrees and Rust: stopping target/ from eating 1 TB",
  dek: "Parallel Claude Code and Codex worktrees multiply Rust target/ folders past 500 GB overnight. How sccache, an lsof janitor, and Vapor Missions stop the bleed.",
  category: "Systems",
  publishedAt: "2026-12-11",
  readingMinutes: 13,
  indexable: true,
  headings: sections.map(({ id, label }) => ({ id, label })),
  highlights: [
    "Reclaimed 1.1 TB on a 2 TB Mac running parallel Claude Code, Codex, and Antigravity worktrees.",
    "40-line C wrapper keeps sccache hitting outside sandboxes without EPERM failures inside Seatbelt.",
    "Pairs an hourly O(1) lsof-gated launchd janitor with a 2 to 3x/week Vapor Mission steward.",
  ],
  review: {
    author: "Vapor engineering",
    reviewer: "Gemini 4 Neon",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-11",
  },
  markdownBody: [
    opening,
    [`> **${takeawayTitle}**`, ...takeaways.map((item) => `> - ${item}`)].join("\n"),
    ...sections.map(({ label, body, note }) =>
      [
        `## ${label}`,
        ...(note ? [note.anchor, `> **Note (${note.term}):** ${note.text}`] : []),
        body,
      ].join("\n\n"),
    ),
  ].join("\n\n"),
  renderBody: () => (
    <>
      <MarkdownView markdown={opening} />
      <TakeawayCard title={takeawayTitle} items={takeaways} />
      {sections.map(({ id, label, body, note }) => (
        <Fragment key={id}>
          <SectionHeading id={id}>{label}</SectionHeading>
          {note && (
            <ProseWithNote
              note={
                <MarginNote id={`${id}-note`} term={note.term}>
                  {note.text}
                </MarginNote>
              }
            >
              <MarkdownView markdown={note.anchor} />
            </ProseWithNote>
          )}
          <MarkdownView markdown={body} />
        </Fragment>
      ))}
    </>
  ),
};
