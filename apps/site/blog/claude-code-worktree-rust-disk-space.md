# Why Claude Code worktrees duplicate Rust builds

Git worktrees

Git shares the commit history between worktrees. Cargo usually builds a separate copy in each one. Try sharing the output and see which binary you run.

Two Claude Code sessions can start at the same Git commit and compile the same Rust project twice. Git shares the repository’s history between worktrees. Cargo normally puts build files under each workspace root, so each checkout gets its own copy.

You can point both builds at one directory. There’s a catch if you run the program by name. The second agent can replace the binary the first agent is about to test.

## Where did the second build go? {#why-worktrees-multiply-disk}

Run this in each Rust workspace, whether you created it with [Claude Code](https://code.claude.com/docs/en/worktrees) or [Git](https://git-scm.com/docs/git-worktree).

```sh
git worktree list
cargo metadata --format-version 1 --no-deps
```

Compare `target_directory` in the two [Cargo reports](https://doc.rust-lang.org/cargo/commands/cargo-metadata.html). If the paths differ, measure both directories after building. If they match, you already share a destination. Check for a separate [build directory](https://doc.rust-lang.org/cargo/reference/build-cache.html) before blaming the second checkout for the extra space.

## Try it with one source file {#experiment}

Start in an empty temporary directory outside any repository. You’ll need Git, stable Rust, and a shell on macOS or Linux. Use Cargo’s default output locations for this example. The commands create a sample repository and a second worktree beside it.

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

On one Mac with Cargo 1.97.1, the two debug builds of the generated program took this much space.

```text
980K  target
980K  ../review/target
```

The sizes will vary with your compiler and filesystem. The useful result is that both directories contain a program built from the same source. The two copies live outside Git’s object database.

## What happens if you share the target? {#layer-1-cargo-and-sccache}

Give [Cargo a shared destination](https://doc.rust-lang.org/cargo/commands/cargo-build.html) for one build. Run the resulting binary directly.

```sh
cargo build --quiet --target-dir ../shared
../shared/debug/sample
```

The program prints the Rust greeting. Edit only the generated file in the review worktree. Have that build use the same destination.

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

Git reports no changes under the original source directory. The shared binary prints “Review” and the private one prints the original greeting. The source in front of you never changed. A test script that runs the shared binary by path has lost the connection between the code it read and the program it tested.

## Which files can the agents share? {#why-standard-fixes-fail}

If two agents need to test different fixes at the same time, keep their final binaries separate. To avoid recompiling some dependencies, [Cargo documents how to use sccache](https://doc.rust-lang.org/cargo/reference/build-cache.html#shared-cache) to reuse compiler output across workspaces.

If the agents take turns, a shared directory can work. Build the revision you intend to run and let its tests finish before the other build starts. That rule also applies to scripts that set `CARGO_TARGET_DIR` for every terminal.

Before [removing a worktree](/docs/git-worktrees-for-coding-agents), check where its output went. In this example the shared directory sits outside both checkouts. Removing either worktree leaves that directory on disk.
