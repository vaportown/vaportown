# What happens when two agents remember different rules?

Vapor Field

Claude Code memory and AGENTS.md can tell two agents how to start. A numbered decision lets the second writer catch a change before replacing it.

An upload times out. Ada asks Claude Code to retry it twice. In another terminal, Bo has learned that the server can save a file and lose the reply. A second upload could create a duplicate. Bo tells Codex to reuse the original request ID so the server can recognize a retry.

Either agent can finish first. You need both changes. Which one survives if both agents rewrite the same instruction?

## Where does an agent look for a rule? {#instructions}

[Claude Code](https://code.claude.com/docs/en/memory) reads project instructions in `CLAUDE.md` and can save its own notes in auto memory. [Codex](https://developers.openai.com/codex/guides/agents-md/) reads `AGENTS.md` files on the way to the working directory. For a rule that everyone should follow on the next checkout, write it down in the repository, review the change, and put a test next to the upload code.

That leaves an interval between Bo’s discovery and the merge. In two [Git worktrees](/docs/git-worktrees-for-coding-agents), each agent can read a different copy of the instructions. Even if they share a document, each might have read it before the other wrote.

We wanted the second writer to find out *which decision had changed* while there was time to revise the work.

## Make the second write fail {#race}

[Vapor Field](/field) gives the worktrees of one local repository a shared record. Each replacement names the decision the writer read. You can try the race with [standalone Field](/field#install) outside an agent session. We ran it with [Field 0.8.14](https://github.com/vaportown/vapor/releases/tag/v0.8.14). A disposable home starts the numbering at one.

```sh
(
  cd "$(mktemp -d)" || exit 1
  export HOME="$PWD"
  vapor-field --as ada decide upload.retry "Retry every timeout." --file upload.rs
  vapor-field --as bo decide upload.retry "Retry only with the original request ID." --file upload.rs --replaces 1
  vapor-field --as ada decide upload.retry "Retry at most twice." --file upload.rs --replaces 1
  vapor-field find --topic upload.retry --history
)
```

Bo’s replacement succeeds. Ada’s last write gets this reply.

```text
Read decision #2 before using --replaces 2.
```

The history has two entries. If you leave out Bo’s command in a fresh run, Ada’s second write succeeds and takes number 2. The difference is the decision number, even though Ada sent exactly the same words.

## Why make the writer read again? {#reconcile}

A script could read the latest number and retry the write. That would quietly discard Bo’s condition. An agent should read the replacement, check the server contract, and combine the rules only if they work together. For this server the combined rule could be “Reuse the original request ID for up to two retries. If the ID is missing, look up the upload before sending anything.”

The number protects the record. An agent can ignore the record and edit the file anyway. For work that depends on this decision, [cite the number on the request](/docs/field#requests). A replacement then gives the next agent a reason to check the fix again before marking the request complete.

The test worth keeping simulates a lost reply after the server saved the upload. Count the files after the retry. You should find one.
