# Why Claude Code worktrees duplicate Rust builds

Git worktrees

Two Git worktrees usually mean two copies of a Rust build. Share one output directory and you can run the other agent’s program by mistake.

Running two Claude Code sessions in separate **Git worktrees** gives each agent its own copy of the source files. Git shares the commit history between them. Cargo, Rust’s build tool, normally puts compiled files in a folder called `target` inside each workspace.

Even if both agents build the same commit, each can end up compiling and storing a separate copy of the program.

You can save space by pointing both builds at one folder. The catch is that either agent can overwrite the program the other is about to test.

## Are you storing two builds? {#why-worktrees-multiply-disk}

Run these commands in each worktree, whether [Claude Code](https://code.claude.com/docs/en/worktrees) or [Git](https://git-scm.com/docs/git-worktree) created it.

```sh
git worktree list
cargo metadata --format-version 1 --no-deps
```

Compare `target_directory` in the two [Cargo reports](https://doc.rust-lang.org/cargo/commands/cargo-metadata.html). Different paths mean separate output directories. Measure both after building. Cargo can store intermediate files in a separate [build directory](https://doc.rust-lang.org/cargo/reference/build-cache.html), so check that path too.

## Try it with one source file {#experiment}

On macOS or Linux, start in an empty temporary directory outside any repository. Use Git, stable Rust, and Cargo’s default output locations. Create a project and a second worktree beside it.

```sh
cargo new --quiet --bin --vcs git sample
cd sample
git add Cargo.toml src/main.rs
git -c user.name=Demo -c user.email=demo@example.org \
  commit -qm 'First build'
git worktree add --detach ../review HEAD
git worktree list
```

Both rows should show the same commit. Stay in `sample` for the rest of the experiment. Parentheses run the second build in another directory without moving your shell.

```sh
cargo build --quiet
(cd ../review && cargo build --quiet)
du -sh target ../review/target
```

On one Mac with Cargo 1.97.1, both builds took the same space.

```text
980K  target
980K  ../review/target
```

Your sizes may differ. Each directory contains a copy of the program.

## What happens if you share the target? {#layer-1-cargo-and-sccache}

Give [Cargo a shared destination](https://doc.rust-lang.org/cargo/commands/cargo-build.html) for one build. Run the resulting binary directly.

```sh
cargo build --quiet --target-dir ../shared
../shared/debug/sample
```

The program prints Rust’s default greeting. Change the greeting in the review worktree and build to the same destination.

```sh
printf '%s\n' 'fn main() { println!("Review"); }' > ../review/src/main.rs
(cd ../review && cargo build --quiet --target-dir ../shared)
```

Back in your original worktree, check Git and run both binaries.

```sh
git status --short -- src
../shared/debug/sample
target/debug/sample
```

Git reports no source changes. The shared program prints “Review” and the private one prints the original greeting. Both agents wrote to `shared/debug/sample`. A script that runs that path tests whichever build finished last.

## Which files can the agents share? {#why-standard-fixes-fail}

For parallel tests, keep separate output directories. A [compiler cache such as sccache](https://doc.rust-lang.org/cargo/reference/build-cache.html#shared-cache) lets the builds reuse some compiled dependencies.

If you share a directory, let one build and its tests finish before the other starts. Check for scripts that set `CARGO_TARGET_DIR` for every terminal.

Here, `shared` sits outside both checkouts. [Removing either worktree](/docs/git-worktrees-for-coding-agents) leaves that directory on disk.
