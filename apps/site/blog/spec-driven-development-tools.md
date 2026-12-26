# A requirement that survives a second import

Specifications

Importing the same conversation twice should leave one history. A second conversation with a reused identifier tests a different promise.

You’re adding an import button to a transcript reader. Someone double-clicks it. The same file arrives twice and the reader shows one conversation. The demo works.

Then another file arrives. It has a different conversation ID and the same history ID. A rule that ignores every repeated history ID quietly drops the second conversation.

## Name the two things that can repeat {#requirement}

Vapor calls the conversation a **session** and its portable record a **trail**. In this exercise, give each session one trail and each trail one owner. Try these inputs against a small importer in the order shown.

```text
session   trail   expected effect
s1        t1      add the pair
s1        t1      leave it alone
s2        t1      reject the conflict
s1        t2      reject the conflict
s2        t2      add the pair
```

The last row is a useful check on the two before it. If rejecting the third row reserved s2, the fifth row fails even though both identifiers should be free.

## A count hides the wrong history {#evidence}

An importer could overwrite the first pair with the third and finish that step with one row. A test that counts rows would pass. Read back the owner of t1 after each rejected input. It must be s1.

Try the reverse lookup as well. After the fourth input, s1 must point to t1. Checking only the owner of t1 misses an extra t2 attached to the same conversation.

## Where a specification helps {#traceability}

For one importer, the five rows fit in a table-driven test. The need for a shared statement appears when a second program imports the same records. A reviewer has two places to check and two sets of names for the same case.

The [Vapor specification](https://github.com/vaportown/vapor-spec) gives the relationship a stable name, `trail.identity.one-per-session`. The table above is a proposed exercise for an importer. The specification supplies the relationship. The decision to reject a conflicting file, and what to show the person importing it, belongs in the importer’s own tests.
