# Which commit passed before the GitHub merge queue?

Pull request checks

A check passes while another agent pushes a fix. Follow the commit ID from review through GitHub’s merge queue to see which result you can use.

A reviewer approves commit `a14b`. An agent pushes `c982` to fix a spelling mistake. Seconds later, the build turns green. Can you merge?

Read the commit ID on the build. If it’s `a14b`, you’ve learned something about a commit the pull request has already left behind.

## Take two readings {#read}

From a branch with an open GitHub pull request and the GitHub CLI signed in, ask for the commit at the tip of the branch. Watch the required checks and ask again.

```sh
gh pr view --json headRefOid
gh pr checks --required --watch
gh pr view --json headRefOid
```

[`gh pr view`](https://cli.github.com/manual/gh_pr_view) prints the full commit ID. [`gh pr checks`](https://cli.github.com/manual/gh_pr_checks) is a good fit for watching one change from a terminal. Check the workflow run’s commit as well. If the IDs differ, inspect what changed and review the new revision before you act.

Even a match leaves a gap. Someone can push between your last read and the merge request. For a merge you’re authorized to request, [`gh pr merge`](https://cli.github.com/manual/gh_pr_merge) accepts `--match-head-commit`. Pass the full ID you reviewed. Looking it up again as part of the merge command would defeat the point.

## Why GitHub may test a third commit {#queue}

Your branch changes the argument to a function. Another branch adds a call using the old argument. Each branch builds against the same base. Merge the other branch first and your change can break the build.

A [GitHub merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue) tests a candidate that includes the base branch and changes ahead of yours. That candidate can have a third commit ID. A failing test there can catch the incompatible call even though every check on your branch passed.

If the queue waits for a check that never starts, inspect the workflow triggers. GitHub Actions workflows that provide required queue checks need to run for the `merge_group` event. Rerunning a successful pull request build won’t report a result for that group.

## Leave the watch with the agent {#watch}

If the agent will be fixing failures and pushing again, [Vapor](/docs#checks) can follow the pull request while the agent works. Run this in a Vapor session on the pull request branch.

```sh
vapor land --no-merge
```

Keep the flag. On a new watch, omitting it asks for a merge. A watch with the flag can coexist with another caller’s merge request. Inspect GitHub if you need to know whether the change is already queued.

[The Vapor service](https://github.com/vaportown/vapor/blob/v0.8.14/docs/landing.md#merge-after-review) asks GitHub for checks by commit ID and retries an incomplete or mismatched result before requesting a merge. That protects the check lookup. The agent has a separate obligation to get the new revision reviewed.

For the original spelling fix, read the diff from `a14b` to `c982`, verify the checks on `c982`, and let the queue test its candidate. Report the change as merged when GitHub confirms it. If all you need is a notification when one workflow finishes, [watch that run](/blog/watch-ci-and-schedules-across-usage-limits) instead.
