# Why Rust builds fill the disk in Git worktrees

Developer tools

Two agents build the same Rust commit in separate folders. Ask Cargo where it puts the output before you decide which files you can share.

Your first Claude Code session builds a Rust project. You open a second Git worktree and ask another agent to try a different fix. It starts compiling dependencies you watched the first session build a minute ago.

Both agents started at the same commit. Git can share the objects for that commit while Cargo writes two sets of build products.

## Ask Cargo in both terminals {#why-worktrees-multiply-disk}

Run this in either checkout.

```sh
git worktree list
```

Then run the next command from the Rust workspace in **each** terminal. Find the absolute path beside `target_directory` in the JSON.

```sh
cargo metadata --format-version 1 --no-deps
```

For a small example, we created a Rust package called sample and checked out the same commit in a linked worktree called another. With the shared parent directory left out, [Cargo’s metadata](https://doc.rust-lang.org/cargo/commands/cargo-metadata.html) gave these paths.

```text
sample/target
another/target
```

Those are destinations. The command doesn’t build the project or tell you how large either folder is. Check the size of the reported directories before you attribute the disk usage to Rust.

## A shared directory has a cost {#layer-1-cargo-and-sccache}

[Cargo’s build cache](https://doc.rust-lang.org/cargo/reference/build-cache.html) normally lives under the workspace root. You can choose a different location with `CARGO_TARGET_DIR`. If both terminals already report the same directory, changing that setting won’t remove a second copy.

Sharing one directory can let a later build reuse compatible artifacts. Two agents building at once can also spend time waiting for access. Different targets, profiles, or feature selections can produce distinct outputs in the same directory.

## Decide what to keep {#why-standard-fixes-fail}

If the agents need to run tests at the same time, separate build directories may be worth the space. If they take turns, compare a repeated build with a shared destination. Measure both elapsed time and disk use.

When an experiment ends, [check the worktree for unfinished changes](/docs/git-worktrees-for-coding-agents) and let its builds finish. A folder under that checkout might be the output directory another terminal is using. Check both paths again before removing it.
