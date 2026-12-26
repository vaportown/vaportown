# What happens when Claude Code hits a usage limit?

Session recovery

When Claude Code hits a limit, Vapor can reopen the conversation on a second login. A late test result can stop the switch.

You can resume a Claude Code conversation after your usage resets. If you started Claude Code through Vapor, it can also try another eligible login in the same terminal pane. If Claude can’t reopen the original conversation, the next process gets a shorter handoff when Vapor can read the old messages.

Suppose you ask Claude to fix a bug that charges a customer twice. Claude edits the checkout, writes a regression test, and hits a weekly limit. The last thing you saw was the command to run the test.

The test could finish after you see the limit. That timing changes which copy of Claude should get your next message.

## Can you resume without switching logins? {#thursday-night-scar}

Yes. If you have one subscription and can wait, keep the terminal open. If you closed it, use [Claude Code’s session picker](https://code.claude.com/docs/en/sessions) from the same project after the reset. Run `claude --resume` and choose the conversation about checkout.

You can check which limit you hit in [Claude Code](https://code.claude.com/docs/en/commands). Use `/usage` for your plan and `/context` for the space left in the conversation. Compacting a long conversation can free up space for more messages. It won’t bring forward a [subscription reset](https://support.claude.com/en/articles/11647753-understanding-usage-and-length-limits).

In Vapor, a free reset can let the same login continue. With [switching turned off](/docs#automatic), the session waits for its own login. For the rest of this example, assume switching is on, no free reset applies, and a second Claude subscription has room.

## What moves to the second login? {#rex-loose-coupling}

Vapor starts another Claude Code process in the same working directory. If Claude can reopen the conversation, it has the earlier messages, including the reason you asked for the test. Your edits are on disk in that directory. They’re there even if Claude can’t reopen the conversation.

If reopening fails, Vapor can start a new conversation with a handoff. This also happens if you allow a different client, such as Codex, to take over. The handoff includes your request, recent messages, and the end of the terminal output. An earlier instruction about when to charge the card might be missing.

If you don’t want your handoff sent to another provider, [turn off switches between clients](/docs#automatic) before you start. If Vapor can’t read the old conversation, it asks you what to do next.

## Why would Vapor cancel a switch? {#five-layers}

A command can finish while the second process starts. In this example, Claude records the result a moment after Vapor copies the conversation.

```text
09:41:02  Claude A reports a limit
09:41:03  Vapor prepares Claude B
09:41:04  A records a passing test
09:41:05  Vapor checks A again
```

Vapor keeps Claude A in the pane. Its transcript changed after Vapor read it. Claude B would have seen the command without the result. If the result never arrives and A stays at its limit, a ready B can take over.

That’s why the [last check in Vapor 0.8.7](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/src/swap.rs#L7711-L7797) happens before Vapor redirects your keyboard input. If you start typing while B is getting ready, [Vapor cancels the switch](https://github.com/vaportown/vapor/blob/v0.8.7/README.md#at-a-usage-limit) and leaves the draft with A.

## Did the test make it into Git? {#checkout}

Open a shell in the same worktree. Compare the [files Git sees](https://git-scm.com/docs/git-status) with the [changes since the last commit](https://git-scm.com/docs/git-diff).

```sh
git status --short -uall
git diff HEAD
```

Here’s the status in our example.

```text
 M src/checkout.ts
?? tests/double-submit.test.ts
```

The diff shows the checkout edit. The new test is untracked, so the diff omits it. Ask the agent to open that file and rerun the test before changing the checkout again.

A changed request is harder to spot. In [Vapor’s Codex test](/blog/formal-verification-and-testing), someone replaces one instruction with another of the same length while the second process starts.
