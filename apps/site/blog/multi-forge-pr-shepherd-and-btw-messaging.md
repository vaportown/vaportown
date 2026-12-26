# The pull request is green. Which commit passed?

Code review

A teammate pushes between the last passing check and a merge request. Follow two commit IDs through a GitHub review and a Vapor session.

A build passes for commit A. Before you merge, a teammate pushes commit B. The review URL is the same. The change you’re about to ship has different bytes.

Here’s a possible sequence for pull request 418.

```text
10:04   A   tests pass
10:05   B   pushed to the same branch
10:06   B   tests start
```

A green result at 10:04 says nothing about B. Looking at the latest check by completion time can make this worse. A slow check on A might finish after B arrives.

## Read the head and the checks together {#two-reads}

For one review, open the pull request on GitHub and compare the latest commit with the commit on the check run. If you only need a terminal view, [GitHub CLI](https://cli.github.com/manual/gh_pr_checks) can watch checks on your branch.

If you want the result sent back to the agent, run this inside a Vapor session on a branch with a GitHub pull request. You need GitHub CLI access to the repository.

```sh
vapor land --no-merge
```

Vapor 0.8.7 asks GitHub for checks by commit ID. If the list is incomplete or belongs to another commit, Vapor retries. A new push changes which result matters. The watch follows the pull request, so you can fix a failing test on the same branch.

## Watching and merging have separate owners {#merge-methods}

The flag matters. Starting a watch without it requests a merge by default. Watching with it lets the session report a failure without asking GitHub to merge anything.

A second session can join the watch. If someone else has already requested a merge, adding a watcher leaves that request in place. Before stepping away, check GitHub for auto-merge or a queue entry.

## When the last check finishes {#late-checks}

A passing run, a place in the merge queue, and a merged commit are three different facts. If you came back to a green build after lunch, open the latest revision, review the new push, and confirm the outcome on GitHub.

The [landing guide for this release](https://github.com/vaportown/vapor/blob/v0.8.7/docs/landing.md) covers GitHub and GitHub Enterprise, including how to withdraw a request. For a different code host, use its own review and merge controls.
