# Who gets the next keystroke?

Sessions

Claude hits a usage limit. While Vapor prepares a second login, the first conversation moves on. Follow the decision inside one Rex pane.

You ask Claude Code to fix a duplicate order. It starts the checkout test, hits its weekly limit, and offers to wait. A second login has room. As Vapor prepares to switch, Claude adds the passing test to the conversation.

You type “Show the diff.” Which copy of Claude gets the message?

In this example the first one does. Its transcript changed after Vapor read it. Switching to a copy made before the result arrived would leave you asking about a test that the copy never saw.

## There are two clocks in the pane {#thursday-night-scar}

The terminal records what appeared on screen. Claude also writes a history that it can use to reopen the conversation. Those events can arrive at different times. The limit prompt tells Vapor when to start looking for another login. By itself, it says very little about when to stop the first process.

Here’s the order that matters in the checkout example.

```text
09:41:02  Claude A reports a limit
09:41:03  Vapor reads the conversation
09:41:04  Claude A records the test result
09:41:05  Vapor checks A again
```

The second read costs time. It also gives Vapor a chance to throw away the work it did in the intervening two seconds. The same decision applies if the limit has lifted. Typing during a switch cancels it too.

## What the terminal owns {#rex-loose-coupling}

[Rex](https://www.superlogical.com/rex) owns the pane. The agent process runs on the host where you started it. You can open the pane from an [iPhone or another Mac](https://www.superlogical.com/rex/docs/linux/remote-access) while the test runs.

Vapor sits between the pane and the coding client. It can change which process receives input without asking Rex to open another pane. The client owns the conversation. Keeping the pane open doesn’t guarantee that the next process can read that conversation.

## Change one event in the example {#five-layers}

Suppose the result never arrives. Claude A stays at its limit, there’s no free reset, and you’ve enabled switching. If Claude B can reopen the conversation, the same question reaches Claude with the earlier history available.

If reopening fails, or you allow a switch to Codex, a new conversation starts with a handoff. It includes your request, recent messages, and the end of the screen. Ask the new agent to inspect the diff before it makes another edit. An earlier design constraint may have fallen outside that handoff.

With one login, you can leave the session waiting. That’s also a good choice when the conversation contains a decision you can’t reconstruct from the checkout.

The [Vapor 0.8.7 switch model](https://github.com/vaportown/vapor/blob/v0.8.7/specs/InPlaceRotation.tla#L238-L259) spells out the last check. The [usage guide](/docs#limits) covers the choices you can make in the pane.
