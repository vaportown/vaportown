# Which GitHub Actions rerun passed?

Workflow attempts

GitHub Actions keeps the run ID and commit when you rerun a workflow. Use the attempt number to check the result before an agent acts on it.

An alert says the release failed. You follow its link to GitHub Actions and see a green check. The alert and the page show the same commit and the same run ID. Which one should you believe?

Both can be right. GitHub gives each [attempt](https://docs.github.com/en/actions/reference/workflows-and-actions/variables) a number, starting at 1. A rerun increments that number and [keeps the original commit](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs). To see what happened, ask for each attempt separately.

## Read the two results {#compare}

We used [GitHub CLI](https://cli.github.com/manual/gh_run_view) 2.96.0 to read two attempts of [one Vapor release](https://github.com/vaportown/vapor/actions/runs/52083833013). This loop asks for the same run twice. Each row shows the first eight characters of the commit, the attempt, and the conclusion.

```sh
run=52083833013
for n in 1 2; do
  gh run view "$run" \
    -R vaportown/vapor \
    --attempt "$n" \
    --json headSha \
    --json attempt \
    --json conclusion \
    --jq '[.headSha[:8],
           .attempt,
           .conclusion]
          | join(" ")'
done
```

```text
5567cb79 1 failure
5567cb79 2 success
```

The first row explains the alert. The second tells you the rerun passed. Neither tells you why the first attempt failed. GitHub can [rerun failed jobs and their dependents](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs) while keeping outputs from jobs that passed on the first attempt.

To try this with your own run, sign in to GitHub CLI. Replace the repository and run ID in the command. You’ll find the ID after `runs/` in your workflow URL. If an attempt returns 404, check that you can open the run, that its history is available, and that someone started that attempt. A missing result leaves the question open.

## What can go ahead while you wait? {#wait}

Say you want to check the release notes against the source and try the installer. You can review the text while a builder runs. To try the installer, you need the package it produces.

If both checks are jobs in one workflow, put the build in [the install test’s list of dependencies](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idneeds) with `needs`. Leave that dependency off the review job. GitHub can run the review in parallel and skip the install test if the build fails.

To hear the result in an open conversation, use the Vapor CLI and service from the [0.8.18 prerelease](https://github.com/vaportown/vapor/releases/tag/v0.8.18). Give a [session monitor](/docs#monitors) the run URL ending in `/attempts/2`.

What if the installer is missing after a successful build? Someone has to check which jobs ran, whether the package finished uploading, and where the release notes tell people to find it.

In a [Vapor mission](/docs#mission-watches), a manager assigns work to coding agents. Give the manager a name for the build and tell it what to do when the next result arrives. For example, `github_run:sample/api#42@2` identifies attempt 2 of run 42 in the sample repository. Add `--every 2h` so a worker can review the notes on schedule while the build runs. Without a schedule, the first automatic review starts when an event arrives.

```text
Review the release notes while you wait.
When attempt 2 finishes, read its conclusion.
If it passed, verify the package came from that commit
before testing the installer. If it failed, identify
the failing job. Leave publishing to me.
```

The manager can’t mark the mission done while the wait is pending. A wait can’t prevent a worker from publishing. Keep required release checks in the publishing workflow.

## What if another result arrives? {#again}

We simulated a GitHub run with the opposite outcome. Attempt 2 failed. The service recorded the failure and removed the one-time wait. A separate watch for upload notifications stayed active.

We then asked the service to wait for attempt 3 and for a login with spare capacity. Attempt 3 passed. Our test had no logins, so the wait stayed open. After one minute, the log showed a timeout. We had a passing build, and nobody had tested the installer.

The manager can ask to hear about attempt 3 because it belongs to the same run. If someone pushes a fix, [check which commit the next build tested](/blog/github-merge-queue-after-a-push). A new build of a different commit needs its own run ID.

That distinction changes what to put in the release notes. “The build passed” sends the next reader back to the green check. “Attempt 2 of run 52083833013 passed on 5567cb79” tells them which result to look up.
