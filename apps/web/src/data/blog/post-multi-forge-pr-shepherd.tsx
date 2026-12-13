// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { MULTI_FORGE_PR_SHEPHERD_ARTICLE } from "./manifest";

const opening = `A build passes for commit A. Before the agent can merge it, a teammate pushes commit B to the same pull request. The review URL hasn’t changed. If you merge the tip of the branch, you can ship B on the strength of A’s tests.

That race shapes how Vapor handles Git forges, the services where teams host repositories and review changes. Every integration needs to answer three questions. Which change are we following? Which revision did the checks cover? What can the service do if we ask it to merge?

To see the capabilities of your installed version, run this command. It doesn’t register a review or queue a merge.

\`\`\`sh
vapor land --forges
\`\`\``;

export const POST_MULTI_FORGE_PR_SHEPHERD = essay(MULTI_FORGE_PR_SHEPHERD_ARTICLE, "2026-12-13", opening, [
  {
    id: "why-github-only-breaks",
    label: "Give the change a stable identity",
    note: {
      term: "Head",
      text: "The head is the commit at the tip of the proposed branch. A new push can move that tip without changing the review number.",
      anchor: "A pull request number is useful for finding the discussion again. To decide whether the code passed, the watcher also needs the revision.",
    },
    body: `The [URL parser](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-core/src/forge.rs) separates the service, host, repository, and review number. For example, in this GitLab URL, everything between the host and the separator belongs to the project path.

\`\`\`text
https://gitlab.example.org/team/platform/api/-/merge_requests/42
\`\`\`

A parser that expects an owner and a repository would lose part of that path. Even a correctly parsed number can mean something different elsewhere. Gerrit keeps one change number while contributors upload successive patch sets. Its submit endpoint can address a specific revision.

Vapor keeps the review identity for the lifetime of the watch. When the head changes, the daemon starts evaluating the new revision. On a service that accepts a commit ID with the merge request, it can also tell the server which revision it intended to merge.`,
  },
  {
    id: "two-reads",
    label: "Read the head on both sides of the checks",
    body: `It takes more than one API call to read a review and its build results. Imagine that the forge answers each call accurately.

| Order | Request or event | Result |
| --- | --- | --- |
| 1 | Read the pull request | Open, head A |
| 2 | Read its checks | Build passed on A |
| 3 | A teammate pushes | Head moves to B |
| 4 | Read the pull request again | Open, head B |

The [daemon](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/landing.rs#L1486-L1540) discards that observation. If a check failed, the failure already rules out a merge, so it can skip the second read. When a later poll sees B, the [decision code](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-core/src/landing.rs#L622-L654) forgets A’s required check names, failures, and merge attempts.

Move the push one step later, after the second read. Both reads say A. The client can’t tell that the branch moved. The strongest protection is a condition the server evaluates as part of the write. The [GitHub CLI](https://cli.github.com/manual/gh_pr_merge) calls it \`--match-head-commit\`. On services without that condition, enforce the review policy on the forge and treat a local recheck as a way to narrow the race.`,
  },
  {
    id: "forge-coverage-matrix",
    label: "What each adapter reads and requests",
    note: {
      term: "Discovery",
      text: "GitHub, GitLab, and Gerrit have discovery queries. For the other rows, supply the review URL explicitly.",
      anchor: "A service may let you read a review by URL without offering the same search by author.",
    },
    body: `The table follows the [Vapor 0.7.24 adapters](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/forge_client.rs) and [landing guide](https://github.com/vaportown/vapor/blob/v0.7.24/docs/landing.md). It describes requests Vapor makes. The links in the first column lead to the API or the adapter code. Test against your server version and repository rules before enabling writes.

| Forge family | Evidence for the review | Action after checks |
| --- | --- | --- |
| [GitHub and Enterprise](https://cli.github.com/manual/gh_pr_merge) | The GitHub CLI reads pull request checks. Actions can supply a failed job log. | Request auto-merge. Vapor can ask GitHub to disable it while pending. |
| [GitLab](https://docs.gitlab.com/api/merge_requests/) | Read the merge request’s head pipeline and its jobs, including projects in nested groups. | Pass the head SHA and request a squash when the pipeline succeeds. A pending request can be withdrawn. |
| [Bitbucket](https://developer.atlassian.com/cloud/bitbucket/rest/api-group-pullrequests/) | Read pull request statuses on Cloud or commit build statuses on Data Center. | Read the head again before sending the merge request. A push can race that last read. |
| [Forgejo, Gitea, and Codeberg](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/forge_client.rs#L2666-L2692) | Look up the combined status of the head commit. | Send the expected head in \`head_commit_id\` with the squash request. |
| [Azure Repos](https://learn.microsoft.com/en-us/rest/api/azure/devops/git/pull-requests/update?view=azure-devops-rest-7.1) | Read pull request statuses under the organization, project, and repository. | Set auto-complete. Clear it to recall a pending request. |
| [Gerrit](https://gerrit-review.googlesource.com/Documentation/rest-api-changes.html) | Read checks on the current revision and the Verified label. | Submit the named revision. The project decides how to integrate it. |
| [AWS CodeCommit](https://docs.aws.amazon.com/cli/latest/reference/codecommit/merge-pull-request-by-squash.html) | Evaluate approval rules for the pull request revision. Passing that evaluation alone says nothing about unit tests. | Request a squash through the AWS CLI with the source commit ID. |
| [SourceHut](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/forge_client.rs#L1425-L1505) | Track the emailed patch set. The landing adapter returns no build checks because it can’t associate arbitrary builds with those patches. | Leave application of the patch to the maintainer. |
| [Phabricator and Phorge](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/forge_client.rs#L2516-L2529) | Look up Harbormaster builds for the diff attached to a Differential revision. | Watch only. The developer can land locally with \`arc land\`. |
| [Tangled](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/forge_client.rs#L2073-L2102) | Read Spindle checks from the pull request data. | Watch only. The maintainer merges on the forge. |`,
  },
  {
    id: "late-checks",
    label: "When the build list grows between polls",
    body: `A forge can return one successful job while it’s registering a second. How long should the watcher wait?

In this release the [GitHub adapter](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/landing.rs#L283-L300) can supply required check names. A missing required result holds the change. A skipped result can satisfy a named check, so be careful which workflows your repository permits to skip. The other adapters return no required names to the decision code, even when the server has a policy of its own.

Without that list, Vapor considers workflow checks that haven’t been skipped. If there are none, it considers other checks that haven’t been skipped. It needs the same nonempty set of names to finish successfully twice in a row. Here’s the sequence from a [test of the fallback](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-core/src/landing.rs#L1414-L1450) on one revision.

| Poll | Build | Test | Decision |
| --- | --- | --- | --- |
| 1 | Pass | Absent | First complete set. Wait. |
| 2 | Pass | Pass | A name appeared. Start again. |
| 3 | Pass | Running | Discard the previous result. |
| 4 | Pass | Pass | First complete set after the rerun. |
| 5 | Pass | Pass | The set repeated. A merge request can proceed if authorized. |

Two polls can miss a job that appears on the sixth. Set required checks on the server when a particular job must run. An approval rule in CodeCommit and a compiler result in GitLab can both appear as a passing check, but they answer different questions.

To replay the decision tests without contacting a forge, use stable Rust in the [0.7.24 source tree](https://github.com/vaportown/vapor/tree/v0.7.24).

\`\`\`sh
cargo test --locked -p vapor-core --lib landing::tests
cargo test --locked -p vapor-core --lib forge::tests
\`\`\`

The first command ran 29 tests and the second ran four. These cover decisions and URL handling. Live credentials, permissions, and installed server versions need separate integration tests.`,
  },
  {
    id: "multi-forge-vapor-land",
    label: "Separate a merge request from its outcome",
    note: {
      term: "Recall",
      text: "A pending request to merge can be withdrawn on GitHub, GitLab, and Azure Repos. Undoing a completed merge requires a separate change.",
      anchor: "When a server accepts a request to merge later, the next useful observation is whether it queued the request or merged the code.",
    },
    body: `A [GitHub merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue) can test a proposed change together with changes ahead of it. Asking for auto-merge doesn’t create such a queue. The repository configures that policy.

An adapter also has a version boundary. The [GitLab request in 0.7.24](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/forge_client.rs#L2596-L2610) includes \`sha\` and \`merge_when_pipeline_succeeds\`. [GitLab deprecated the latter in 17.11](https://docs.gitlab.com/api/merge_requests/#merge-a-merge-request) in favor of \`auto_merge\`. When writing a new adapter, use the option your server documents and test what happens with a merge train enabled.

For a self-managed installation, check [which host the adapter accepts](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/forge_client.rs#L343-L389) before diagnosing an authentication error. For example, a GitLab project URL can parse correctly while its host differs from \`GITLAB_HOST\`. Vapor restricts where it sends credentials supplied by the environment.

To watch without authorizing a merge, run these commands in a Vapor session on a pushed GitHub branch with an open pull request and an authenticated GitHub CLI.

\`\`\`sh
vapor land --no-merge
vapor land --list
\`\`\`

If a check fails, the daemon tells the session where to look. Push a fix to the same branch and it follows the new head. To cancel a watch, use \`vapor land --cancel\` in the session with one active landing.

When a merge was authorized, cancellation can race the forge. Vapor reads the remote state after requesting withdrawal. If the change already merged, stopping the watch can’t undo it.`,
  },
  {
    id: "durable-pr-shepherd",
    label: "Follow an upstream fix across sessions",
    note: {
      term: "Upstream",
      text: "An upstream review belongs to another project whose code your repository uses. Its maintainers decide when to merge and release it.",
      anchor: "Sometimes you need to learn when a change lands even though you have no permission to merge it.",
    },
    body: `Suppose a dependency needs a patch before you can remove a workaround. The review might take a week. Use \`vapor prs track\` with the upstream review URL to keep it on the host after the original session ends.

The daemon saves pending follow-ups in SQLite. If the initiating session is gone, inspect them with \`vapor prs revivals\`. Before removing the workaround, check which version your project builds. A merged fix may be waiting for a release.`,
  },
  {
    id: "courteous-btw-messaging",
    label: "Deliver a question without taking over the prompt",
    note: {
      term: "Side conversation",
      text: "A side conversation lets an agent answer a short question outside its main turn. The coding client has to support it.",
      anchor: "Once a review needs attention, the host must decide when it can deliver a message.",
    },
    body: `A live session may be busy or someone may be typing. Vapor can deliver a short question through \`/btw\` when the agent supports side conversations. Otherwise it waits for an idle prompt. The [messaging guide](https://github.com/vaportown/vapor/blob/v0.7.24/docs/session-messaging-and-pr-shepherd.md) describes delivery and replies.

For a failed build, send a pointer to the job. Let the receiving session inspect the log as external data. Copying a whole log into an agent’s prompt can turn test output into unintended instructions.`,
  },
  {
    id: "faq",
    label: "Test a new forge integration",
    body: `Use a disposable review with two commits. Delay the result for A until B is visible and check that A’s success can’t authorize B. Then repeat with a missing result, a refused merge, and a cancellation that arrives after the forge merged.

For a service that can only report status, the most important assertion is the absence of a write. An empty list of checks gives you no reason to submit a patch.`,
  },
]);
