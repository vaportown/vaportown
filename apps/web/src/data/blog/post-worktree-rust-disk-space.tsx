// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { WORKTREE_RUST_DISK_SPACE_ARTICLE } from "./manifest";

const opening = `Your first Claude Code session builds a Rust project. You start a second session in a Git worktree to try another fix. Both sessions use the same commit, but the second one compiles the dependencies again. After a few more experiments, the disk fills up.

Start in one of the worktrees. These commands list the checkouts and ask Cargo where it puts the build. You’ll need Git, Rust, and Python 3.

\`\`\`sh
git worktree list
cargo metadata --format-version 1 --no-deps | python3 -c '
import json, sys
m = json.load(sys.stdin)
for k in ("workspace_root", "target_directory", "build_directory"):
    if k in m:
        print(k, m[k])
'
\`\`\`

Run the second command in the other checkout. If both paths end in \`target\` but start in different directories, you’ve found two places to measure. If the absolute paths match, count that space once.`;

export const POST_WORKTREE_RUST_DISK_SPACE = essay(WORKTREE_RUST_DISK_SPACE_ARTICLE, "2026-12-13", opening, [
  {
    id: "why-worktrees-multiply-disk",
    label: "What the two checkouts share",
    note: {
      term: "Build directory",
      anchor: "The first number worth comparing is the path to the output. The second is its size.",
      text: "Cargo can put intermediate files in a separate build directory. Older versions may omit build_directory from metadata. Check project and user configuration too.",
    },
    body: `[Git worktrees](https://git-scm.com/docs/git-worktree) share the repository’s object database. Each has its own files, index, and checked-out commit. By default, [Cargo](https://doc.rust-lang.org/cargo/reference/build-cache.html) puts the final artifacts and intermediate files in a directory under the workspace root. Change the root and you get another build directory.

This happens with [Claude Code worktrees](https://code.claude.com/docs/en/worktrees), [Codex worktrees](https://developers.openai.com/codex/app/worktrees/), and ones you make yourself. Try it without either coding client. The following commands create a temporary repository with a dependency-free library and a second checkout at the same commit. Run them in a fresh shell on macOS or Linux with a default Cargo configuration.

\`\`\`sh
lab=$(mktemp -d)
printf 'Lab directory: %s\\n' "$lab"
cd "$lab"
unset CARGO_TARGET_DIR CARGO_BUILD_TARGET_DIR CARGO_BUILD_BUILD_DIR
cargo new --quiet --vcs git --lib ledger
cd ledger
git add Cargo.toml src/lib.rs .gitignore
git -c user.name=Example -c user.email=dev@example.org commit -qm baseline
git worktree add -q --detach ../second HEAD
cargo build --offline
(cd ../second && cargo build --offline)
du -sk target ../second/target
git rev-parse --path-format=absolute --git-common-dir
git -C ../second rev-parse --path-format=absolute --git-common-dir
\`\`\`

On an Apple silicon Mac with Cargo 1.97.1, both builds printed \`Compiling ledger\`. Both Git commands printed the same path to \`ledger/.git\`. The two output directories each occupied 92 KiB according to \`du\`. An identical Git commit saved space in the repository and did nothing to prevent a second build.`,
  },
  {
    id: "why-standard-fixes-fail",
    label: "Find the part worth shrinking",
    note: {
      term: "Allocated space",
      anchor: "The table reports a single run of the four commands on the same machine.",
      text: "du -sk counts allocated blocks in KiB. Compression, shared filesystem blocks, and block sizes can change the result. These observations don’t predict a percentage saving on another project.",
    },
    body: `Stay in \`ledger\` for one more experiment. Keep the source, compiler, and profile the same and vary incremental compilation and debug information. Give each build a fresh directory so old output can’t affect the comparison.

\`\`\`sh
cargo build --offline --target-dir ../base
CARGO_INCREMENTAL=0 cargo build --offline --target-dir ../without-inc
CARGO_PROFILE_DEV_DEBUG=0 cargo build --offline --target-dir ../without-debug
CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0 cargo build --offline --target-dir ../lean
du -sk ../base ../without-inc ../without-debug ../lean
\`\`\`

| Development build | Incremental | Debug information | KiB in this run |
| --- | --- | --- | ---: |
| Default | On | Default | 92 |
| Without incremental output | Off | Default | 56 |
| Without debug information | On | Off | 92 |
| Both off | Off | Off | 52 |

Disabling debug information alone made no difference at this scale. Disabling incremental compilation saved 36 KiB on the first build. If you’re about to edit the same crate twenty times, the compiler may have a good use for those files.

Repeat the experiment on a representative package. Drop \`--offline\` if dependencies are missing. Time a second build after a small source edit. Include \`cargo test\` if the agents run tests. A single library build leaves out test executables, linked binaries, and other targets that can dominate a team’s disk use.`,
  },
  {
    id: "layer-1-cargo-and-sccache",
    label: "Choose what to share",
    note: {
      term: "Parallel builds",
      anchor: "A shared cache and a shared output directory solve different problems.",
      text: "A cache answers whether the compiler can reuse a result. A target directory is where Cargo expects to find the files for a particular build.",
    },
    body: `Suppose the team runs six parallel reviews but only two compile at once. You can keep six independent target directories, reuse one for sequential builds, or keep a small number and assign one to each active builder. A shared target can make a second build wait for Cargo’s directory lock. It also puts every user of that directory in range of a single cleanup.

| Pressure | What to try | What to measure next |
| --- | --- | --- |
| Many one-off checkouts | Turn off incremental compilation for those builds | Time to rerun after one edit |
| Large binaries | Try reduced debug information with [Cargo profiles](https://doc.rust-lang.org/cargo/reference/profiles.html) | Whether a backtrace or debugger shows enough detail |
| Repeated builds, little overlap | Use \`--target-dir\` for a known sequence of builds | Lock waits, rebuilds, and the size of that directory |
| Frequent rebuilds across separate checkouts | Try [sccache](https://github.com/mozilla/sccache/blob/main/docs/Rust.md) | Cache hits, misses, local cache size, and total disk use |
| Lots of inactive branches | Retire finished worktrees with their owners | Which targets belong exclusively to them |

A compiler cache can make it cheaper to rebuild a dependency after removing a worktree. It also uses storage, and Cargo needs files in each target directory. Rust incremental compilation and crates that invoke the system linker limit what sccache can reuse. Compare \`sccache --show-stats\` before and after a build in the same environment the agent uses. A successful build in a different shell doesn’t tell you whether that agent can reach the cache.`,
  },
  {
    id: "layer-2-lsof-janitor",
    label: "Inspect the proposed cleanup",
    note: {
      term: "Ignored files",
      anchor: "Git can report a clean checkout while build output occupies most of its disk space.",
      text: "Ignoring a file keeps it out of the usual Git status display. It says nothing about whether the file is valuable.",
    },
    body: `Return to the directory you measured. Before reclaiming space, check both the worktree and the build configuration.

\`\`\`sh
git status --short
git status --short --ignored=matching
cargo clean --dry-run
\`\`\`

In the lab, the first command showed an untracked \`Cargo.lock\`. The second also listed \`target/\` as ignored. The dry run counted 21 files totaling 54.4 KiB. That’s smaller than \`du\`’s 92 KiB because the commands count different things. A file’s data can take up part of an allocated block.

On an active project, review the ignored files too. They may include local test data you want to keep. Confirm who uses the resolved directories and stop or finish those builds first. An open-file check with \`lsof\` can reveal a running compiler. A quiet moment between compiler invocations can look the same as an idle machine. Require a positive indication that the job has ended.

[Cargo clean](https://doc.rust-lang.org/cargo/commands/cargo-clean.html) without options removes the target directory. Keep the dry run until you’ve confirmed its scope. If the checkout is finished, use the command or client that created the worktree to retire it. Check the separate build path again afterward.`,
  },
  {
    id: "layer-3-vapor-missions",
    label: "Make the next report useful",
    note: {
      term: "Peak use",
      anchor: "A nightly report can miss the busiest minute of a build.",
      text: "Collect the size during a representative parallel run as well as after the jobs end. Distinguish files that disappear at exit from files kept for another build.",
    },
    body: `When a team runs agents overnight, a useful report pairs each resolved directory with its size, active builds, and the worktree or job responsible for it. Group shared directories before adding up the total.

A CI job can do that inventory at the end of each build. If you use [Vapor Missions](/docs/missions), give a pass a read-only assignment to flag the largest change and ask the owner before removing anything. A running agent can open another file between a scan and a cleanup. The build scheduler is better placed to say when a job has finished.`,
  },
  {
    id: "faq",
    label: "Why did the disk fill again?",
    body: `**The next build recreated the same files.** Measure the peak with every expected job running. If that peak exceeds available space, reduce concurrency or the per-build output before shortening retention.

**The worktree disappeared but its files remain.** Check the separate target and build paths, sccache storage, and other profiles. Pruning stale Git worktree records won’t clean a directory Cargo placed elsewhere.

**Both checkouts point at one target.** Look for different compiler versions, features, profiles, and target triples. Sharing the directory doesn’t make artifacts from different builds interchangeable.`,
  },
]);
