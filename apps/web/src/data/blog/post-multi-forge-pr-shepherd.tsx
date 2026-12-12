// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { MULTI_FORGE_PR_SHEPHERD_ARTICLE } from "./manifest";

const opening = `A build passes for commit A. Before the agent can merge it, a teammate pushes commit B to the same pull request. The review URL hasn’t changed. The test result belongs to code you’re about to replace.

That race shapes how Vapor handles Git forges, the services where teams host repositories and review changes. Every integration needs to answer three questions. Which change are we following? Which revision did the checks cover? What can the service do if we ask it to merge?

To see the capabilities of your installed version, run this command. It doesn’t register a review or queue a merge.

\`\`\`sh
vapor land --forges
\`\`\``;

export const POST_MULTI_FORGE_PR_SHEPHERD = essay(MULTI_FORGE_PR_SHEPHERD_ARTICLE, opening, [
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
    id: "forge-coverage-matrix",
    label: "What each adapter reads and requests",
    note: {
      term: "Discovery",
      text: "GitHub, GitLab, and Gerrit have discovery queries. For the other rows, supply the review URL explicitly.",
      anchor: "A service may let you read a review by URL without offering the same search by author.",
    },
    body: `The table follows the [Vapor 0.7.24 adapters](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapord/src/forge_client.rs) and [landing guide](https://github.com/vaportown/vapor/blob/v0.7.24/docs/landing.md). It describes requests Vapor makes. Permissions and repository rules determine which requests succeed.

| Forge family | Evidence for the review | Action after checks |
| --- | --- | --- |
| GitHub and Enterprise | The GitHub CLI reads pull request checks. Actions can supply a failed job log. | Request auto-merge. Vapor can ask GitHub to disable it while pending. |
| GitLab | Read the merge request’s head pipeline and its jobs, including projects in nested groups. | Pass the head SHA and request a squash when the pipeline succeeds. A pending request can be withdrawn. |
| Bitbucket | Read pull request statuses on Cloud or commit build statuses on Data Center. | Read the head again before sending the merge request. A push can race that last read. |
| Forgejo, Gitea, and Codeberg | Look up the combined status of the head commit. | Send the expected head in \`head_commit_id\` with the squash request. |
| Azure Repos | Read pull request statuses under the organization, project, and repository. | Set auto-complete. Clear it to recall a pending request. |
| Gerrit | Read checks on the current revision and the Verified label. | Submit the named revision. The project decides how to integrate it. |
| AWS CodeCommit | Evaluate approval rules for the pull request revision. Passing that evaluation alone says nothing about unit tests. | Request a squash through the AWS CLI with the source commit ID. |
| SourceHut | Track the emailed patch set. The landing adapter returns no build checks because it can’t associate arbitrary builds with those patches. | Leave application of the patch to the maintainer. |
| Phabricator and Phorge | Look up Harbormaster builds for the diff attached to a Differential revision. | Watch only. The developer can land locally with \`arc land\`. |
| Tangled | Read Spindle checks from the pull request data. | Watch only. The maintainer merges on the forge. |`,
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

On [GitLab](https://docs.gitlab.com/api/merge_requests/), the merge request can carry the expected source SHA. On [Gerrit](https://gerrit-review.googlesource.com/Documentation/rest-api-changes.html), the revision appears in the submit URL. Bitbucket illustrates why those details matter. Reading the head before a write can detect a push that already happened. It can’t exclude one that arrives between the read and the write.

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
