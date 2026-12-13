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
      text: "The head is the commit at the tip of the proposed branch. A push can move that tip without changing the review number.",
      anchor: "A pull request number is useful for finding the discussion again. To decide whether the code passed, the watcher also needs the revision.",
    },
    body: `The [URL parser](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/forge.rs) separates the service, host, repository, and review number. For example, in this GitLab URL, everything between the host and the separator belongs to the project path.

\`\`\`text
https://gitlab.example.org/team/platform/api/-/merge_requests/42
\`\`\`

A parser that expects an owner and a repository would lose part of that path. Even a correctly parsed number can mean something different elsewhere. Gerrit keeps one change number while contributors upload successive patch sets. Its submit endpoint can address a specific revision.

There’s a second place to check the identity. What key does the watcher store? The [local watch in 0.7.27](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-store/src/landings.rs#L291-L343) uses the machine running Vapor, the repository path, and the change number. The forge hostname is absent. If a GitHub pull request and a GitLab merge request are both number 42 in \`team/api\`, a second registration on that machine can join the first watch. [Cancellation by URL](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/land_cli.rs#L631-L651) also looks up the path and number. Manage those overlapping reviews directly on their forges.

When the head changes, the daemon starts evaluating the new revision. On a service that accepts a commit ID with the merge request, it can also tell the server which revision it intended to merge.`,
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

The [daemon](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/landing.rs#L1558-L1612) discards that observation. If a check failed, the failure already rules out a merge, so it can skip the second read. When a later poll sees B, the [decision code](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/landing.rs#L626-L658) forgets A’s required check names, failures, and merge attempts.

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
    body: `The table follows the [Vapor 0.7.27 adapters](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs) and [forge guide](https://github.com/vaportown/vapor/blob/v0.7.27/docs/forge-coverage.md). Run \`vapor land --forges\` to see the operations in your installed CLI. The links in the first column lead to the API or the adapter code. Test against your server version and repository rules before enabling writes.

| Forge family | Evidence for the review | Action after checks |
| --- | --- | --- |
| [GitHub and Enterprise](https://cli.github.com/manual/gh_pr_merge) | The GitHub CLI reads pull request checks. Actions can supply a failed job log. | Request auto-merge with the expected head. On certain refusals Vapor can try a direct merge of the same revision. |
| [GitLab](https://docs.gitlab.com/api/merge_requests/) | Read the merge request’s head pipeline and its jobs, including projects in nested groups. | Pass the head SHA. Ask GitLab to merge when the pipeline succeeds. Vapor can withdraw the auto-merge request. |
| [Bitbucket](https://developer.atlassian.com/cloud/bitbucket/rest/api-group-pullrequests/) | Read pull request statuses on Cloud or commit build statuses on Data Center. | Read the head again before sending the merge request. A push can race that last read. |
| [Forgejo, Gitea, and Codeberg](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L2927-L2953) | Look up the combined status of the head commit. | Send the expected head in \`head_commit_id\` with the chosen method. |
| [Azure Repos](https://learn.microsoft.com/en-us/rest/api/azure/devops/git/pull-requests/update?view=azure-devops-rest-7.1) | Read pull request statuses under the organization, project, and repository. | Set auto-complete. Clear it to recall a pending request. |
| [Gerrit](https://gerrit-review.googlesource.com/Documentation/rest-api-changes.html) | Read checks on the current revision and the Verified label. | Submit the named revision. The project decides how to integrate it. |
| [AWS CodeCommit](https://docs.aws.amazon.com/cli/latest/reference/codecommit/merge-pull-request-by-squash.html) | Evaluate approval rules for the pull request revision. Passing that evaluation alone says nothing about unit tests. | Give the AWS CLI the pull request number, repository, and source commit ID. |
| [SourceHut](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L1649-L1729) | Track the emailed patch set. The landing adapter returns no build checks because it can’t associate arbitrary builds with those patches. | Leave application of the patch to the maintainer. |
| [Phabricator and Phorge](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L2740-L2753) | Look up Harbormaster builds for the diff attached to a Differential revision. | Watch only. The developer can land locally with \`arc land\`. |
| [Tangled](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L2342-L2365) | Read Spindle checks from the pull request data. | Watch only. The maintainer merges on the forge. |`,
  },
  {
    id: "late-checks",
    label: "When the build list grows between polls",
    body: `A forge can return one successful job while it’s registering a second. How long should the watcher wait?

In this release the [GitHub adapter](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/landing.rs#L285-L302) can supply required check names. A missing required result holds the change. A skipped result can satisfy a named check, so be careful which workflows your repository permits to skip. The other adapters return no required names to the decision code, even when the server has a policy of its own.

Consider a GitLab pipeline with a required compiler and an experimental linter. Both fail. Which job blocks the merge? If the linter has [\`allow_failure: true\`](https://docs.gitlab.com/ci/yaml/#allow_failure), the [adapter](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L804-L832) counts its failure as a pass. The compiler failure blocks Vapor’s request. Cancel the linter instead of letting it fail and its cancellation blocks the request too.

Without required check names, Vapor considers workflow checks that haven’t been skipped. If there are none, it considers other checks that haven’t been skipped. It needs the same nonempty set of names to finish successfully twice in a row. Here’s the sequence from a [test of the fallback](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/landing.rs#L1418-L1454) on one revision.

| Poll | Build | Test | Decision |
| --- | --- | --- | --- |
| 1 | Pass | Absent | First complete set. Wait. |
| 2 | Pass | Pass | A name appeared. Start again. |
| 3 | Pass | Running | Discard the previous result. |
| 4 | Pass | Pass | First complete set after the rerun. |
| 5 | Pass | Pass | The set repeated. A merge request can proceed if authorized. |

A job could appear on the sixth poll. It could also be running the whole time and never appear in the results Vapor sees. [GitLab splits jobs into pages](https://docs.gitlab.com/api/jobs/#list-all-jobs-by-pipeline). The [adapter requests one page of up to 100 jobs](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L2621-L2639) per poll. If the compiler is on page two, polling page one twice tells you nothing about the build. Enforce required jobs on the forge.`,
  },
  {
    id: "gitlab-pipeline",
    label: "Why did GitLab report a failed pipeline?",
    body: `Open the [recorded responses for merge request 42](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/tests/fixtures/vcr/gitlab_mr_inspect.json#L15-L59) in \`acme/platform/api\`. The first response says the pipeline failed. The third lists the jobs. The formatting job passes. The integration job fails and the pipeline requires it. Which name does Vapor report?

In a disposable copy of the [Vapor 0.7.27 source tree](https://github.com/vaportown/vapor/tree/v0.7.27), run these commands with stable Rust. They make no changes on a forge.

\`\`\`sh
cargo test --locked -p vapor-core --lib landing::tests
cargo test --locked -p vapor-core --lib forge::tests
cargo test --locked -p vapord --lib vcr_replays_all_ten_forge_families_offline
cargo test --locked -p vapord --lib non_github_merge_method_mappings_cover_all_three_strategies
\`\`\`

The first two commands run 29 decision tests and six tests for URLs and forge support. The [third command](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L3502-L3686) replays responses for all ten families. For GitLab, it checks that discovery finds review 42 under the complete project path and that Vapor reports \`integration\` as the failed job. The [fourth command](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L3405-L3443) checks how merge methods translate to request fields.

Open \`crates/vapord/tests/fixtures/vcr/gitlab_mr_inspect.json\`. Keep the integration job’s status at \`failed\` throughout. Rerun the third command after each edit.

1. Change the value of \`allow_failure\` from \`false\` to \`true\`. The assertion fails. Vapor reports \`Some("pipeline")\` where the test expects \`Some("integration")\`.
2. Leave the job optional. Change the status inside \`head_pipeline\` in the first response from \`failed\` to \`success\`. The assertion fails again. This time Vapor reports \`None\`.
3. Undo both edits. The test passes.

The [review inspector](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L846-L857) looks for a job that explains the failure. When it finds none, it can report the pipeline’s own verdict. That explains why making one job optional left a failure on the review. The [merge decision](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L2621-L2639) uses the list of jobs. A failure label on the review and permission to merge answer different questions.`,
  },
  {
    id: "merge-methods",
    label: "What does rebase mean on each forge?",
    note: {
      term: "Fast-forward",
      text: "Git can move a branch pointer to a descendant commit without creating a commit. That requires the old tip to be an ancestor of the new one.",
      anchor: "A method name can travel across services more readily than the operation it describes.",
    },
    body: `Imagine that the proposed change ends at B. While the review is open, another pull request lands on the target branch at C.

\`\`\`text
       B  proposed change
      /
A ----
      \\
       C  target
\`\`\`

A [rebase](https://git-scm.com/docs/git-rebase) can replay the change made by B on top of C, producing a new commit. A [fast-forward](https://git-scm.com/docs/git-merge#_fast_forward_merge) from C to B is impossible. Moving the target directly to B would lose C from that branch’s history.

That distinction matters if you select \`--method rebase\`. On [Bitbucket Cloud](https://support.atlassian.com/bitbucket-cloud/docs/merge-a-pull-request/) and [CodeCommit](https://docs.aws.amazon.com/cli/latest/reference/codecommit/merge-pull-request-by-fast-forward.html), Vapor asks for a fast-forward. In the example above, bring the proposed branch up to date and run checks on the resulting head before trying again.

The [GitHub arguments](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/landing.rs#L657-L703) and [other adapters](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L2810-L2914) translate the three options as follows. The column headings are Vapor’s method names.

| Destination | \`squash\` (default) | \`merge\` | \`rebase\` |
| --- | --- | --- | --- |
| GitHub CLI | \`--squash\` | \`--merge\` | \`--rebase\` |
| GitLab | \`squash: true\` | \`squash: false\` | \`squash: false\` |
| Bitbucket Cloud | \`squash\` | \`merge_commit\` | \`fast_forward\` |
| Forgejo, Gitea, and Codeberg | \`squash\` | \`merge\` | \`rebase\` |
| Azure Repos | \`squash\` | \`noFastForward\` | \`rebase\` |
| CodeCommit | Squash | [Three-way merge](https://docs.aws.amazon.com/cli/latest/reference/codecommit/merge-pull-request-by-three-way.html) | Fast-forward |

On GitLab, choosing \`rebase\` turns off the squash request. It sends no instruction to replay commits. On Bitbucket Data Center the adapter sends a version field without a strategy. Gerrit uses its project’s submit policy. The three watch-only families receive no merge request.

Check what will happen to the source branch too. The requests to Bitbucket Cloud, Forgejo and its relatives, and Azure Repos ask the service to close or delete the branch after merging. If you need to keep the branch, check the repository settings and merge manually.`,
  },
  {
    id: "multi-forge-vapor-land",
    label: "Separate a merge request from its outcome",
    note: {
      term: "Recall",
      text: "Vapor can ask GitHub, GitLab, or Azure Repos to withdraw automation it requested. Removing a pull request from a GitHub merge queue takes a separate action.",
      anchor: "When a server accepts a request to merge later, the next useful observation is whether it queued the request or merged the code.",
    },
    body: `On GitHub, Vapor first requests auto-merge. If the repository has disabled auto-merge or the CLI reports that the pull request is ready to merge directly, [Vapor can try a direct merge](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/landing.rs#L779-L803) with the same method and expected head. A branch protection failure or a stale head doesn’t qualify for that fallback. If someone else enabled auto-merge, Vapor can observe it without taking ownership of it.

A [GitHub merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue) can test a proposed change together with changes ahead of it. Asking for auto-merge doesn’t create such a queue. The repository configures that policy. In a required queue, [the GitHub CLI doesn’t require a strategy](https://cli.github.com/manual/gh_pr_merge).

An adapter also has a version boundary. The [GitLab request in 0.7.27](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L2857-L2871) includes \`sha\` and \`merge_when_pipeline_succeeds\`. [GitLab deprecated the latter in 17.11](https://docs.gitlab.com/api/merge_requests/#merge-a-merge-request) in favor of \`auto_merge\`. When writing a new adapter, use the option your server documents and test what happens with a merge train enabled.

A successful read can hide a missing permission. Vapor can [read a GitLab review through \`glab\`](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L926-L941), but its merge call goes directly to the API. The host service needs \`GITLAB_TOKEN\` or \`GL_TOKEN\` for that call. On Azure, [\`az repos pr show\` can supply the review](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L1530-L1549) while [the statuses request](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L2685-L2707) uses \`AZURE_DEVOPS_EXT_PAT\` or \`AZDO_PAT\`. Check the [host settings for each service](/harness#forges).

For a self-managed installation, check [which host the adapter accepts](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/forge_client.rs#L564-L610) before diagnosing an authentication error. For example, a GitLab project URL can parse correctly while its host differs from \`GITLAB_HOST\`. Vapor restricts where it sends credentials supplied by the environment.

To try a watch, start with a pushed GitHub branch, an open pull request, and an authenticated GitHub CLI. In a Vapor session on that branch, run the following commands. The first registers the review without permission to merge it. The second shows the host’s registrations.

\`\`\`sh
vapor land --no-merge
vapor land --list
\`\`\`

If a check fails, the daemon tells the session where to look. Push a fix to the same branch and it follows the new head. When the forge reports a draft or a \`hold\` label, Vapor waits before asking for a merge.

For a session with one active watch, \`vapor land --cancel\` stops it. If Vapor asked the forge to merge later, it requests withdrawal where supported and reads the remote state again. Check the forge before walking away. A cancellation can arrive after the merge. And on GitHub, [disabling auto-merge](https://github.com/vaportown/vapor/blob/v0.7.27/docs/landing.md#what-a-cancel-does-to-a-queued-merge) leaves a pull request in the merge queue. Remove it on GitHub if you need it out of the queue.`,
  },
  {
    id: "authorizing-a-merge",
    label: "Who gave permission to merge?",
    body: `The author starts a watch with \`--no-merge\`. A reviewer in a second session runs \`vapor land\` on the same pull request. Both sessions follow one [registration on the host](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-store/src/landings.rs#L299-L342). It stays in watch mode.

A **new** registration behaves differently. Running \`vapor land\` by itself can authorize a merge as soon as the conditions pass. Use \`--no-merge\` each time you want to observe.

The target matters as much as the flag. Say you watch a GitLab merge request, then switch to a branch with a GitHub pull request. After approval, pass the full URL of the reviewed change to \`vapor land --merge <url> --method squash\`. Omitting the target makes Vapor [look up the current branch](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/land_cli.rs#L281-L305) with [\`gh pr view\`](https://cli.github.com/manual/gh_pr_view), which can select the GitHub pull request instead.

Only \`--merge\` can upgrade a watch. The \`--method\` flag tells Vapor how to merge once it has permission. The CLI rejects \`--no-merge\` and \`--method\` together.

Keep two decisions separate in a review tool. An operator can grant permission to merge a pull request that follows future pushes. A reviewer may have approved only a particular revision. If a new push should invalidate an approval, configure the forge to enforce that rule.`,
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
    body: `A live session may be busy or someone may be typing. Vapor can deliver a short question through \`/btw\` when the agent supports side conversations. Otherwise it waits for an idle prompt. The [messaging guide](https://github.com/vaportown/vapor/blob/v0.7.27/docs/session-messaging-and-pr-shepherd.md) describes delivery and replies.

For a failed build, send a pointer to the job. Let the receiving session inspect the log as external data. Copying a whole log into an agent’s prompt can turn test output into unintended instructions.`,
  },
  {
    id: "faq",
    label: "Test a new forge integration",
    body: `Use a disposable review with two commits. Delay the result for A until B is visible and check that A’s success can’t authorize B. Then repeat with a missing result, a refused merge, and a cancellation that arrives after the forge merged.

For a service that can only report status, the most important assertion is the absence of a write. An empty list of checks gives you no reason to submit a patch.`,
  },
]);
