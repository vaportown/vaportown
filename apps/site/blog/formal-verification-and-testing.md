# A passing handoff test can lose an answer

Verification

A second coding client starts in the same pane. The test passes even if Vapor drops the first client’s last answer. Change the order of two events.

An agent writes a test for switching subscriptions. The test displays a usage limit, starts a replacement, and checks that the session continues in the same terminal pane.

The test passes. It would also pass if the original client finished the work while the replacement was starting and its answer disappeared.

## Give the test a reason to refuse {#why-velocity-breaks-manual-qa}

Run the same setup twice. In the second run, let the first client add an answer to its conversation after Vapor reads it and before Vapor commits to the switch.

```text
Run A   limit → prepare → recheck
Run B   limit → prepare → answer → recheck
```

In A, the original is at its limit, an eligible replacement is ready, and all other conditions for switching hold. The replacement can take over. In B, the original has made progress. Check that it keeps the terminal and that the prepared copy doesn’t receive the next line.

A test that only counts running processes can miss both mistakes. Send a distinctive line through the terminal. Have each client report the line it received and assert which one saw it.

## Choose the order before the delay {#deterministic-simulation}

A sleep makes a race more likely on one machine. It can also make the test depend on the time it takes a busy machine to start a process.

Give the simulated client two separate actions, preparing and answering. Hold preparation open until the test has delivered the answer. Then let the switch proceed. You can replay the same order even when the machine is busy.

## What the model can miss {#tla-model-checking}

The [Vapor 0.8.7 model](https://github.com/vaportown/vapor/blob/v0.8.7/specs/InPlaceRotation.tla#L238-L259) treats progress as a fact available at the final check. It can describe what must happen when that fact is true. A model with that input can’t tell you whether the running client wrote a record the program recognizes.

That’s a separate test. Use a [terminal fixture](https://github.com/vaportown/vapor/blob/v0.8.7/crates/vapor/tests/e2e_pty_rotation.rs) that writes the answer while the replacement starts. Check the conversation the next time you read it. Then ask [which client got the next keystroke](/blog/rex-and-the-layer-above-the-harness).
