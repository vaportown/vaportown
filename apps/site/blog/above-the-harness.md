# Above the harness

Agent architecture

A checkout bug outlives the agent fixing it. Follow the test, the conversation, and the review to see what another agent can pick up.

A customer presses **Place order** twice and gets two receipts. You ask an agent to reproduce it. The agent writes a test, runs it, and stops halfway through its answer.

The next morning you have a red test, an open terminal, and a pull request. Each tells you something different about where the work stopped.

## Start with the assertion {#harness}

The test sends the same order twice. The developer who wrote the first version checked the HTTP response both times. Both responses said “accepted.” That test passes when the system creates two orders.

A better test looks at the effect on the merchant’s side. For this example, here’s the evidence you want the next agent to find.

```text
Order key            checkout-17
Submit attempts      2
Orders stored        1
Receipts sent        1
```

A test in the checkout can preserve those expectations across a change of client. An explanation in a conversation travels only as far as that conversation does.

In discussions about coding agents, “harness” often means the software around the model. Vapor uses **harness** for one subscription set up on one machine. The distinction matters when a subscription runs out and the work has to continue elsewhere.

## Pick the smallest thing to move {#workspace}

If you only need to see how the test ended, open the same terminal through [Rex](/docs#remote). The checkout and the test process stay on the host. If you’re at the same desk, returning to the original pane is enough.

If the subscription runs out, decide whether to wait or [switch logins](/blog/rex-and-the-layer-above-the-harness). A client that can reopen its conversation has more to work with than a different client starting from a handoff.

If you want an independent implementation, use a [second worktree](/docs/git-worktrees-for-coding-agents). A new checkout starts from a commit. Your uncommitted test belongs to the first checkout. Commit the test or pass the patch before asking the second agent to run it.

## Leave one decision for the reviewer {#retry}

Two submits with the same order key should create one order. What about two submits with different keys and the same basket? A fix that compares only the basket may block a customer who deliberately ordered twice.

Put that second case beside the first test. The next person can run both without reading the conversation that led to the fix. Then [watch the checks on the commit under review](/blog/multi-forge-pr-shepherd-and-btw-messaging).
