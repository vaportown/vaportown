# When should a long-running coding agent wake up?

Vapor missions

A build failed, the repair agent stopped, and the branch moved. How Vapor missions decide when to run a worker, wait for evidence, or send a report.

You ask a coding agent to keep an upload test passing for five days. At 2 a.m. the test fails. The agent pushes a fix and loses its connection before reporting back. At 2:03 another commit lands on the branch.

What should the next agent do? Start by reading the branch. The fix may already be there. Even if the push failed, the new commit might have solved the problem. Running the same repair again is a good way to get two pull requests for one failure.

This is the question behind [Vapor missions](/docs#missions). A mission gives a manager the brief, the log, and responsibility for following up after the conversation that started the work ends. The manager can send one agent to repair the test, another to check the result, and neither if the current commit already passes.

## Which checks need a model? {#wake}

A GitHub Actions run has a machine-readable status. If all you need is the result in your current conversation, [set a session monitor](/docs#monitors). If the result matters after you close the conversation, give the run to a mission. You can ask for the conclusion alone or send an agent to investigate a failure.

We tested this preview with the [0.8.17 prerelease](https://github.com/vaportown/vapor/releases/tag/v0.8.17). The run ID is an example. The preview prints the plan locally without looking up the run or starting work.

```sh
vapor mission create "Check the current commit before repairing the upload test. Work on a branch. Leave merging to me." \
  --github-run sample/api#42 --preview
```

Under `launch.plan`, look for `"github_run": "sample/api#42"` and `"notify_only": false`. Add `--notify-only` and preview again. The second value turns true. The `review` list includes a GitHub CLI command you can run to verify access to your own run.

With `--notify-only` and access to the run, the mission reports the conclusion and pauses. Without the flag the manager can act on the result. Either way, the local service can ask GitHub whether the run finished without spending a model turn on each poll.

One run covers one revision. To keep checking for five days, choose a recurring schedule. Where should the model enter the picture?

- **Fetch new evidence.** Use `--every 2h` for a worker that needs to fetch the latest test results on each pass. If a script already knows how to detect a failure and what to do, a scheduled script may be enough.
- **Interpret evidence you have.** Use `--every 2h --judge` to have the manager read available evidence at low effort and decide whether to assign work. A quiet check costs a model turn. It can’t discover a new failure hidden on a server nobody queried.

[Gas City orders](https://github.com/gastownhall/gascity/blob/main/docs/tutorials/07-orders.md) make it possible to inspect why an order is waiting, down to the time left on a cooldown. We wanted that question to have an answer here too. Inspect `progress.wake.reason` and `check_at` in [the mission details](/docs#mission-wake) before assuming a quiet mission is stuck.

## What if the manager needs a different check? {#watches}

The upload failed. A worker traced it to a test that lost its network connection. Someone reruns the test. [GitHub can report two results for the same run ID and commit](/blog/github-actions-rerun-attempts), so asking whether the run finished could bring back the first failure.

With the [0.8.18 prerelease](https://github.com/vaportown/vapor/releases/tag/v0.8.18), give the manager a name for the run when you [set up a watch](/docs#mission-watches). It can wait for the second attempt, send a worker to review the upload code in the meantime, and cancel that wait if a new commit makes the answer irrelevant.

You choose which evidence the manager can watch before you know how many attempts the repair will take. It can choose another attempt of a run you named. A different repository would need a new source.

## How many checks did the laptop miss? {#overlap}

Suppose the laptop sleeps through three intervals. Do you need three repairs on three old commits, or one look at the current branch?

[Temporal schedules](https://docs.temporal.io/cli/command-reference/schedule) make catch-up and overlap separate choices. Use a workflow engine when every scheduled job needs its own business record. For the upload test, Vapor counts missed intervals as one opportunity to check. A scheduled worker that’s busy skips the next run. If the machine sleeps, the service waits with it.

## A worker disappeared after a push {#recover}

When we designed missions, we looked at how other systems handle repeated attempts and supervision. Here’s how those ideas apply to the missing worker.

[Geoffrey Huntley’s Ralph loop](https://ghuntley.com/ralph/) offers a small starting point. Run another attempt with instructions and look at what it leaves on disk. For the upload failure, give the next attempt a test that rejects a duplicate file. An agent that can see the failing assertion has something more useful than “try harder.”

For comparison, the [OpenAI Symphony specification](https://github.com/openai/symphony/blob/main/SPEC.md) calls for a check for more work even after a worker exits normally. That distinction matters when a push succeeds. A worker can finish its assignment while the new commit is waiting for CI. The manager needs to keep following the result.

[Erlang/OTP supervisors](https://www.erlang.org/doc/system/sup_princ.html) give us a question about repeated failures. Should we restart this worker in isolation, or are several workers failing for the same reason? If all of them lost access to GitHub, sending three more agents to push won’t help.

In Vapor, the manager gets the failure and retry information. Its instructions are to inspect the last result and check for a completed write before repeating it. For this job, find the commit on the remote branch, look at [which revision CI tested](/blog/github-merge-queue-after-a-push), and resume from the first missing step. The manager can make a mistake. Give it a check that catches one.

What if the branch is unreachable too? The manager can record an uncertain outcome, the evidence it has, and what to check next. That objective stays open even if the worker has stopped. When the branch is readable again, the manager can verify the push and close the objective. A record of the lost reply can keep a future worker from pushing twice.

## Which decisions can wait until morning? {#scope}

[Steve Yegge describes Wheelhouse](https://yegge.ai/essays/the-shape-of-things-to-come/) with separate workers and roles that have standing orders. That’s a useful way to write a brief. Give the manager the decisions you’d trust it to make on the second night, after the first worker is gone.

```text
Check the upload test every two hours for five days.
Reproduce failures on the current commit. You may patch the test
or upload code on a branch and open a pull request.
Verify a lost reply produces exactly one file. Never merge.
If CI is down, run the test locally and record what remains unverified.
Report the commit, result, and any remaining blocker at the end.
```

Before leaving, try the test in the worker’s folder and confirm the login can read CI and open a pull request. Decide what to skip if access fails. This brief gives the manager room to change its approach. A request to merge would need a separate decision.

## When to stop {#stop}

The five days measure elapsed time. With `--for 5d`, Vapor pauses new assignments and posts a report at the deadline. The report can say a check is outstanding.

For a single repair, give the manager the test to run and use `--until-done` to finish when the brief is met. If you want to verify the result yourself, [require a Field check](/docs#mission-checks). That option waits for you to replay the check outside the agent session.

For an open-ended assignment like finding smaller failing inputs, the scarce resource might be your weekly allowance. [Set a fuel target and an upper limit](/docs#mission-limit) and give the manager time to wait for capacity. For a critical check, leave the mission’s fuel limit unset. You’ll need a machine that’s awake and a login with room to work.

At 2:03, the manager can leave this update in the log without waking you.

> The fix is on the branch. The next commit is in CI. I’m waiting for the upload test on that commit.
