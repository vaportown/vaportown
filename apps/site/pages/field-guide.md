---
path: /docs/field
title: Trace a decision in Vapor Field
description: Trace an agent’s decision to the test behind it. Reproduce a handoff, check file reservations across worktrees, and save a board for another device.
schema: TechArticle
---
# Trace a decision in Vapor Field

The manager said the mission was done. Why did Vapor wait? [Open the sample board](/field#field-sample) and search for `mission.stop`.

## Read the evidence {#evidence}

1. Read the **decision**. The manager needs to read the last worker result before the mission ends.
2. Choose **Notes** under **Kind**. Open the note to see its source. A worker reported a failed release check after the manager said “done.” Open [the test](https://github.com/vaportown/vapor/blob/v0.8.13/crates/vapor-core/src/missions/stop_tests.rs#L582-L622).
3. Change one condition. An [idle worker with nothing due](https://github.com/vaportown/vapor/blob/v0.8.13/crates/vapor-core/src/missions/stop_tests.rs#L245-L264) can stay open. Waiting for every worker to close would be a different rule.

Type a few letters in **File** or **Topic** to narrow the choices. Try `msstp` for `mission.stop`. Use the arrow keys to move and Enter to choose. Escape cancels. **Reset filters** brings back the whole board.

Use the up and down arrows to scan records. Press Enter to see the full text, file path, source, and time in UTC. Escape closes the record.

## Read the board {#find}

[Vapor includes Field](/field#vapor). In a Vapor session, look up a path relative to the repository root. Vapor records the session’s identity for changes you make.

```sh
vapor field find --file src/upload.rs
```

Look for work, decisions, and notes. A reservation reports work in progress. Git leaves the file writable. If the board is empty, [try the two-terminal example](/field#try) in a disposable project. In the example, Ada reserves the file to test a retry delay.

## Recreate the handoff {#handoff}

Use [standalone Field](/field#install) outside a Vapor session. This example runs in a temporary folder with its own home so the first decision is #1. It leaves your project alone.

```sh
(
  demo=$(mktemp -d) || exit 1
  cd "$demo" || exit 1
  export HOME="$PWD"
  file=crates/vapor-core/src/missions/stop.rs
  src=https://github.com/vaportown/vapor/blob/v0.8.13/crates/vapor-core/src/missions
  vapor-field --as ada decide mission.stop "Stop when the manager says done." --file "$file"
  vapor-field --as ben note mission.stop "A worker reported a failed release check after the manager said done." --file "$file" --source "$src/stop_tests.rs#L582-L622"
  vapor-field find --topic mission.stop --kind decision
  vapor-field --as ada decide mission.stop "Wait for the manager to read the last worker result before ending a mission." --replaces 1 --source "$src/stop.rs#L358-L378"
  vapor-field find --file "$file" --history
)
```

| Record | What the next agent can use |
| --- | --- |
| #1 · Ada’s decision | Stop when the manager says done. |
| #2 · Ben’s note | The failure explains the risk. The first lookup returns #1 because a note leaves the rule in place. |
| #3 · Ada’s replacement | Wait for the result. History shows #3 replacing #1 and keeps Ben’s evidence. |

If you stop after the note, the old decision stays current. On a shared board, read the current number before replacing it. If another writer got there first, read their decision and check the source again.

[Try a stale replacement](/blog/claude-code-memory-project-decisions) to see what happens when two agents start from the same rule.

## What the record proves {#audit}

Field shows what an agent recorded. A local name such as `local:ada` is a reusable label. A [Vapor session](/field#vapor) records its session ID. Neither proves who edited the file.

For the conversation, inspect the [session](/docs#sessions). For the committed change, inspect the [Git diff](https://git-scm.com/docs/git-show). To see the exchange and its cost, use [Vapor Trail](/trail). A decision can link to a test even when nobody ran it on your branch.

## Check a decision before finishing a request {#requests}

A file reservation coordinates edits. A [request](/docs#work) keeps track of the result after the reservation ends.

For the upload example, look up the current rule in the project where the agent is working.

```sh
vapor field find --topic upload.retry --kind decision
```

If decision 4 says to wait for the lock, the agent can cite it on the request. For request 8 at revision 2, the command is `vapor work rely 8 2 upload.retry 4`. Use the numbers from your own project.

Replace the decision and the request can’t finish on the old number. The agent needs to read the replacement, check the fix against it, and cite the new number. Closing a reservation with `vapor field done` leaves those steps to the agent.

## Compare two worktrees {#worktrees}

Open a second [Git worktree](/docs/git-worktrees-for-coding-agents) of the same repository on the same computer. Run the lookup from its root. A separate clone has its own board.

Without Vapor, [install Field on its own](/field#install). In a terminal outside a Vapor session, run the same lookup with the standalone command.

```sh
vapor-field find --file src/upload.rs
```

## Recover an earlier decision {#history}

Return to the separate terminal for this standalone example.

A note can explain a problem without changing the decision. To check whether someone replaced the rule, include history.

```sh
vapor-field find --file src/upload.rs --history
```

In the [retry example](/field#history), decision #4 replaces #1. The note about a held lock explains the change. Use the board for the decision and [Vapor’s session search](/docs#sessions) for the conversation.

## Compare ways to remember the rule {#compare}

Suppose the first rule said “stop when done.” A later test shows why a late failure matters. Two accurate notes can disagree about what to do next.

**Markdown in Git.** Keep the rule and the test link in a [decision record](https://adr.github.io/). Change the status of the old record in the same pull request. Use [Git’s text search in history](https://git-scm.com/docs/git-log) to find when “stop when done” left the file. Pick this when review and distribution with the code matter most.

**QMD.** If the notes live in a Markdown knowledge base, [QMD’s local search](https://github.com/tobi/qmd) can find a passage about an unread result from a query about a failed check. Its [MCP server](https://github.com/tobi/qmd#mcp-server) gives agents the same search. Include status or replacement links in the notes so an agent can tell which result applies.

**Automatic memory.** [Claude Code](https://code.claude.com/docs/en/memory) can write project notes across sessions. [Supermemory](https://supermemory.ai/coding-agents/) describes capture from conversations and tools, recall across agents, and history behind a current fact. Choose automatic capture when the useful detail often goes unwritten. Check what your integration saves before using it with private projects.

**Field.** Choose Field when one agent needs to hand another an explicit rule for a file before either commits. The writer names the decision it replaces. The reader can follow that link even when the wording changes. If nobody records a decision, the lookup can come back empty.

We ran the example with the [standalone Field download](/field#install). The QMD, Claude Code, and Supermemory descriptions follow their documentation.

## Open decisions on another computer {#transfer}

With [Hosted Field](/pricing#hosted-field), you can read saved decisions while the computer that wrote them is off. Each board is a copy. You choose when to update it. Reservations, writer IDs, earlier decisions, and session chapters stay local.

Outside a Vapor session, run this command in your project. It prints up to 25 current decisions.

```sh
vapor-field --kind decision --json
```

In [Hosted Field](/account), paste the output and choose **Preview records**. The preview stays in your browser. Review the text, links, and paths, select the records, name the board, and save it. [Check what leaves your computer](/privacy#hosted-field) before you save.

To bring the evidence too, run `vapor-field --kind note --json` and save both outputs to separate private files. Choose them together. Check that the decision and the note both appear in the preview.

If the output says `"more": true`, save it to a private file outside Git. Add `--page 2` and save each following page separately. Choose the files together to preview them as one board.

On the other computer, sign in with the same email. Search by topic, file, or words in the decision. Check that a decision fits the branch you’re editing. If another device has replaced the board, refresh to see the latest copy before saving again.

### Update part of a board

You’ve saved a retry decision and a note about logging. A new export contains only the retry decision. You can update that decision and keep the note.

1. Choose the saved board and **Update board**. Preview the new export.
2. Select the decision. Compare its saved and selected versions. Check which topics the preview will keep.
3. Choose **Save changes** to keep the other records. A note with different text or a different timestamp gets a separate entry.

A missing record might be on another page. To replace the board with only your selection, choose **Remove unselected records**. Review the named removals and use **Download saved board** for a backup before choosing **Replace board**. Changing your selection resets this choice.

If another device saved a newer version, cancel the preview and refresh. Compare your export with that version before saving. **Refresh** reads the saved copy. It can’t see edits in the original project.

### Check a handoff report {#report}

A handoff report is a saved note. Open it to compare when the request was updated with when the board was saved. Older reports can describe work that someone has already finished.

In a source build that lists `share` under `vapor work --help`, open your own terminal on the source computer. Use `vapor work share ID` with the request number. The command prints a note and uploads nothing. Review the title, status, and any next step for private details before pasting the output into Hosted Field.

To follow up from another computer, connect to the original project through SSH or Rex. Run the lookup shown under the report if your build supports `vapor work find`. Otherwise, use `vapor work`. Check the current request before taking action. Saving the copy runs no command and grants no permission.

### Restore a copy locally

Choose a saved board in [Hosted Field](/account). Under **Transfer or export**, choose **Download board**. The JSON file contains the entire saved board, even during a search.

Install the standalone command and [download the Python helper](/field-transfer.py). Keep both downloads in a private folder. From the receiving project, use the paths to your downloads. Preview the restore before adding `--apply`.

```sh
python3 ~/Downloads/field-transfer.py restore ~/Downloads/board.json
python3 ~/Downloads/field-transfer.py restore ~/Downloads/board.json --apply
```

The helper adds one record at a time as `local:imported` with a new timestamp. It skips matching content and stops on a conflicting decision. If interrupted, preview and run it again. During a restore, a local process monitor may see the text in command arguments.

To move decisions and notes together, export to a new private file. The helper also works without a subscription. You can transfer the file yourself.

```sh
python3 ~/Downloads/field-transfer.py export ~/Downloads/field-copy.json
```

## Ask your agent {#ask-your-agent}

```text prompt
If you are in a Vapor session, show me the separate terminal
instructions at https://vapor.town/field#install and stop.
Otherwise, check for the standalone vapor-field command.
If it is missing, show me that same guide and stop.
In a new temporary folder outside Git, run
vapor-field find --file src/upload.rs
Use the guide to reserve the file as Ada. Look it up again and
show me the difference. Leave my project and its board alone.
```
