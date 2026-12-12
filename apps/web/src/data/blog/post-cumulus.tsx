// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Fragment } from "react";
import { MarkdownView } from "../../components/MarkdownView";
import { SectionHeading, TakeawayCard } from "../../components/blog/TuftePrimitives";
import { CUMULUS_RUST, CUMULUS_VERSION, REPOS } from "../product";
import { CUMULUS_ARTICLE } from "./manifest";
import type { BlogPostDocument } from "./types";

// The article demonstrates a marker that belongs to the example project.
const exampleMarker = "<!-- claim[land.forges] -->";

const opening = `Start with the [command help](https://github.com/vaportown/vapor/blob/61d9761d1ef3acb6be08f668740635957485bf1d/crates/vapor/src/land_cli.rs#L18-L35) and the [manual](https://github.com/vaportown/vapor/blob/61d9761d1ef3acb6be08f668740635957485bf1d/docs/landing.md#L179) at the same Git commit. Both describe \`vapor land\`, which watches the checks on a proposed code change. The help lists GitLab among the hosts it accepts. The manual says “GitHub only”.

The manual even contradicts itself. Its [command reference](https://github.com/vaportown/vapor/blob/61d9761d1ef3acb6be08f668740635957485bf1d/docs/landing.md#L29-L32) names GitLab and tells you how to pass a URL. Scroll down to the limits section and you’ll read that Vapor refuses a pull request on another host.`;

const takeaway = "Putting documentation in Git gives reviewers a way to inspect every sentence an author edits. The sentence that needed attention here sat outside the diff.";

const sections = [
  {
    id: "find-the-passage-outside-the-diff",
    label: "Find the passage outside the diff",
    body: `Try the search a reviewer might run after spotting the error. Run this command in a clone of the Vapor repository with its history.

\`\`\`sh
git grep -n 'GitHub only' 61d9761d -- docs/landing.md crates/vapor/src/guide.md
\`\`\`

That finds line 179 of the manual. The [agent guide](https://github.com/vaportown/vapor/blob/61d9761d1ef3acb6be08f668740635957485bf1d/crates/vapor/src/guide.md#L25) mentions a pull request “on \`github.com\`”. It never uses the word “only” in that sentence.

Those passages call for different edits. The manual makes a false promise about what the command refuses. The guide describes a supported case. An agent reading it might miss the option to pass a GitLab URL. A reviewer could add the other hosts or point readers to the command that lists them.

A second search for \`github.com\` can find both lines. The hard part is remembering to run that search when someone edits the URL parser six months later.`,
  },
  {
    id: "save-the-reason-to-search",
    label: "Save the reason to search",
    body: `[Cumulus](/cumulus) lets you put that decision in the repository. Give the assertion a name and point it at the code that could invalidate it. Here’s the full \`cumulus.json\` used to model the old behavior.

\`\`\`json
{
  "version": 1,
  "documents": ["docs/landing.md", "crates/vapor/src/guide.md"],
  "claims": {
    "land.forges": {
      "statement": "The command accepts only github.com pull requests.",
      "review": "Compare the limitations with the supported hosts in CLI help.",
      "sources": [{"path": "crates/vapor/src/land_cli.rs"}],
      "targets": [{"path": "docs/landing.md", "quote": "GitHub only"}],
      "terms": ["on \`github.com\`"]
    }
  }
}
\`\`\`

The quote locates a passage in a historical file without changing its contents. For a document you edit directly, you can place a comment above the passage instead.

\`\`\`md
${exampleMarker}
\`\`\`

The search term has a different job. It gives a reviewer a way to find other passages that mention the same constraint. A matching line is a lead. Deciding whether it expresses the same claim takes a reading of the surrounding text.`,
  },
  {
    id: "replay-the-change-locally",
    label: "Replay the change locally",
    // claim[tools.cumulus.replay,tools.cumulus.install]
    body: `With Rust ${CUMULUS_RUST} or later and Git, clone both repositories into an empty directory and run the replay.

\`\`\`sh
git clone --branch v${CUMULUS_VERSION} ${REPOS.cumulus}.git
git clone ${REPOS.vapor}.git
cargo run --locked --manifest-path cumulus/Cargo.toml --example replay -- vapor
\`\`\`

The replay reads three files from Git into memory. It starts one commit before support for additional hosts arrived. Comparing that snapshot with itself reports no changes. Then the replay compares it with the feature commit.

| Check | Result | Review decision |
| --- | --- | --- |
| \`cumulus affected --since HEAD\` | The CLI source changed. The quote resolves to line 179 of the manual. | Correct the stated limit. |
| \`cumulus candidates\` | The search term matches line 25 of the agent guide. | Explain how to list supported hosts. |
| \`cumulus check\` after the [documentation fix](https://github.com/vaportown/vapor/commit/4cb592244830b0d3f00cb2798da35b1b9f37e9a9) | The original quote is gone. | Update the claim and point it at the revised passages. |

The last check matters. A missing quote can mean that someone fixed the manual, removed the instruction, or changed two words. If the tool silently dropped that target, the next change would skip the passage.

The replay checks that the CLI source contains \`vapor land --forges\`. That supports a narrow statement about the help text. To establish which hosts accept a merge, you’d need evidence from each host.`,
  },
  {
    id: "decide-what-deserves-a-recurring-check",
    label: "Decide what deserves a recurring check",
    body: `This was a retrospective test. The replay uses a known failure, two selected documents, and a search term chosen after reading them. It tells you how to reproduce the review. It can’t estimate how many errors an unfamiliar repository would yield.

The cost shows up on the next edit. Watching the whole CLI file will also flag a spelling correction in an unrelated help message. Checking for the presence of \`--forges\` alone would miss a change to the host list.

For a first trial, find a correction in your own documentation history. Write down what changed in the product and which sentence a reader would have relied on. Replay that change, then replay an unrelated edit in the same file. Keep a count of passages worth editing and passages you could have skipped. Use the second run to decide whether the source you picked is specific enough.`,
  },
];

export const POST_CUMULUS: BlogPostDocument = {
  ...CUMULUS_ARTICLE,
  headings: sections.map(({ id, label }) => ({ id, label })),
  highlights: sections.slice(0, 3).map(({ label }) => label),
  review: {
    author: "Vapor engineering",
    reviewer: "Codex (GPT-6)",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-12",
  },
  markdownBody: [
    opening,
    takeaway,
    ...sections.map(({ label, body }) => `## ${label}\n\n${body}`),
  ].join("\n\n"),
  renderBody: () => (
    <>
      <MarkdownView markdown={opening} />
      <TakeawayCard kicker="Code review" title={takeaway} />
      {sections.map(({ id, label, body }) => (
        <Fragment key={id}>
          <SectionHeading id={id}>{label}</SectionHeading>
          <MarkdownView markdown={body} />
        </Fragment>
      ))}
    </>
  ),
};
