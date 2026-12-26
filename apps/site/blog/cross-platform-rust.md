# What belongs on the machine running the agent?

Cross-platform Rust

A Mac shows a coding session running on Linux. Follow one file lookup to see which decisions Vapor shares and which ones belong to the host.

You open a terminal on your Mac. Claude Code is running on a Linux machine across the room. You close the window to take a call. When you come back, the test has finished and Claude wants to know whether to update a fixture.

It’s tempting to describe this as the Mac app running a test on Linux. That would give the Mac a surprising amount of responsibility. The Linux machine already knows which checkout is open, which process started the test, and where to send the answer.

## A path has an owner {#host}

Suppose both computers have a project called **checkout**. On the Mac, you’ve renamed a test file. The copy on Linux has the old name. Asking the Mac to resolve an agent’s relative file path would lead you to the wrong test.

[Rex remote access](https://www.superlogical.com/rex/docs/linux/remote-access) gives you another view of the pane on the host. A useful first question when an agent appears to have lost an edit is which host and checkout it can see. Run this in a shell in the project on each machine.

```sh
git worktree list
```

The same branch name on two computers doesn’t imply the same files. Even a matching commit leaves room for uncommitted changes.

## One setting, two possible directories {#os}

Vapor has to make a similar decision about its own files. On Linux, a person can set an absolute configuration directory through `XDG_CONFIG_HOME`. What happens if they ran Vapor before they set it?

In [Vapor 0.8.7](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor-os/src/paths.rs), the configuration folder in the older location takes precedence when it exists. A fresh installation can use the configured location. If every caller constructed a path from the environment, a person could set one variable and appear to lose a working setup.

## Put the exception in one place {#clients}

The Rust code that chooses a folder can ask about the operating system, the environment, and the folders on disk. The code that decides whether a login has room can take its inputs as values. It doesn’t need a second copy of the directory rules.

That division also gives you two small tests. Give the path resolver the same environment with and without the older folder. Give the decision code the same usage readings from both hosts. Only the first test should care where the files live.
