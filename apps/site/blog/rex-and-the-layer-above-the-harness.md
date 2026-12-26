# What happens when Claude Code hits a usage limit?

Session recovery

Claude Code can resume the conversation after your usage resets. While you wait, check for new files that a Git diff can miss.

You ask Claude Code to fix a bug that charges a customer twice. It edits the checkout code and starts a test. Before you see the result, you hit your weekly usage limit.

You can resume the conversation when your allowance resets. To check the work right away, start with `git status`. A new test can be missing from `git diff` even when it’s on disk.

## Find the test missing from the diff {#checkout}

Open a shell in the same project directory. Run [Git’s status command](https://git-scm.com/docs/git-status) and [compare the files with the last commit](https://git-scm.com/docs/git-diff).

```sh
git status --short -uall
git diff HEAD
```

Here’s the status in our example.

```text
 M src/checkout.ts
?? tests/double-submit.test.ts
```

The diff shows the checkout edit. The two question marks mean Git isn’t tracking the test, so the diff omits it. Open that file. Does the test check that two requests produced only one charge? Both requests could succeed even if the customer paid twice.

## Resume after your usage resets {#thursday-night-scar}

If you kept the terminal open, continue in the same conversation. If you closed it, run `claude --resume` in the same project and choose the checkout conversation from [Claude Code’s session picker](https://code.claude.com/docs/en/sessions).

In [Claude Code](https://code.claude.com/docs/en/commands), `/usage` shows your plan allowance and `/context` shows the space left in the conversation. Compacting a conversation can free up space. It won’t bring forward a [subscription reset](https://support.claude.com/en/articles/11647753-understanding-usage-and-length-limits).

## Continue on a second login {#rex-loose-coupling}

Suppose you have a second Claude subscription with usage left. [Vapor](/) is a terminal tool that runs coding agents such as Claude Code and Codex. If you started the session in Vapor, it can switch logins in the same terminal pane.

Assume [login switching](/docs#automatic) is on and no free reset is available. With switching off, the session waits for its own login.

Vapor starts a second copy of Claude Code in the same directory. Both copies can read the test. What the second one knows about the double charge depends on whether it can reopen the conversation.

If reopening fails, Vapor can start a new conversation with a **handoff**. It includes your request, recent messages, and the end of the terminal output. An early instruction about when to charge the card might be missing. If Vapor can’t read the old conversation, it asks you what to do next.

A switch to another agent, such as Codex, also starts a new conversation. To keep a handoff from going to another provider, [turn off switches between clients](/docs#automatic) before you start.

## Where the test result goes {#five-layers}

Call the original Claude Code process A and the new one B. Suppose A records the result as part of its current reply a moment after Vapor copies the conversation.

```text
09:41:02  Claude A reports a limit
09:41:03  Vapor prepares Claude B
09:41:04  A records a passing test
09:41:05  Vapor checks A again
```

Vapor keeps Claude A in the pane. Its transcript changed after Vapor read it. B would have seen the command without the result.

A test running in the background can finish at the same moment without stopping the switch. If Claude A queues a completion notice for the next turn, Vapor can [deliver that notice to Claude B](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs#L15627-L15650).

The [last check in Vapor 0.8.7](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/src/swap.rs#L7711-L7797) happens before it redirects your keyboard input. If you type while B starts, [Vapor cancels the switch](https://github.com/vaportown/vapor/blob/v0.8.7/README.md#at-a-usage-limit) and leaves your draft with A.

An edit can be harder to spot than a new reply. In [a test with Codex](/blog/formal-verification-and-testing), a developer replaces “verify” with “cancel” without changing the file size.
