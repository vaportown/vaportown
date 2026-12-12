// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CUMULUS_PLATFORMS, DEMO_COMMAND, DEMO_OUTPUT, DEMO_STEPS } from "../developer-tools";
import { essay } from "./essay";
import { CUMULUS_ARTICLE } from "./manifest";

const opening = `A release engineer removes Linux from a sample build configuration. Someone reviewing the pull request sees one deleted line. Someone following the installation guide sees “Download the Linux build.” The link might even work if it points to last week’s release.

That gap between the product and its instructions is **documentation drift**. Keeping docs in Git lets you review edits alongside code. To find instructions nobody edited, you need a way to start from the changed setting and work back to the sentences that depend on it.`;

export const POST_CUMULUS = essay(CUMULUS_ARTICLE, opening, [
  {
    id: "find-the-passage-outside-the-diff",
    label: "Try it on a sample release",
    // claim[tools.cumulus.install,tools.cumulus.replay]
    body: `[Cumulus](/cumulus) follows those connections. Its demo changes the list of operating systems in memory. You can try it without giving the program access to a project. On ${CUMULUS_PLATFORMS}, use Homebrew to install the CLI and run the demo.

\`\`\`sh
${DEMO_COMMAND}
\`\`\`

\`\`\`text
${DEMO_OUTPUT}
\`\`\`

The first sentence helps someone decide whether to try the program. The second tells them which file to fetch. Before editing either, check the release artifacts. If Linux disappeared by accident, fixing the build could be the right outcome for both readers.`,
  },
  {
    id: "save-the-reason-to-search",
    label: "Connect both instructions to one setting",
    // claim[tools.cumulus.replay]
    body: `To try the same change in Git, create four files at the root of a scratch repository. Start with \`platforms.json\`. The file stores the release targets and a theme color.

\`\`\`json
${DEMO_STEPS[0].files[1].code}
\`\`\`

Put the same comment above the two instructions. The file \`README.md\` can describe support in one sentence.

\`\`\`md
${DEMO_STEPS[0].code}
\`\`\`

The second file, \`install.md\`, tells a reader what to do.

\`\`\`md
${DEMO_STEPS[0].files[0].code}
\`\`\`

The name in the comments connects both passages to a review procedure in \`cumulus.json\`. The pointer \`/os\` selects the list of operating systems. Without it, changing the color would send both instructions back for review.

\`\`\`json
${DEMO_STEPS[1].code}
\`\`\``,
  },
  {
    id: "replay-the-change-locally",
    label: "Test the change and a control",
    // claim[tools.cumulus.replay]
    body: `Commit the four files. Change only the color from clay to sand and run the following command. Expect no output.

\`\`\`sh
cumulus affected --since HEAD
\`\`\`

Remove Linux from the list and repeat the command. Both marked passages should appear, in the same order as in the demo.

What about instructions you haven’t marked? Add a sentence about Ubuntu to the end of the install guide, below a blank line. Try two more checks.

\`\`\`sh
cumulus candidates
cumulus check
\`\`\`

The first command searches for unmarked mentions of the terms in your configuration. Read each result before adding a marker. An Ubuntu tutorial might describe building from source. A missing download affects that tutorial only if a step relies on the prebuilt file.

The second checks the references themselves. It can catch a broken connection even when the release settings haven’t changed.`,
  },
  {
    id: "decide-what-deserves-a-recurring-check",
    label: "Choose what to check in CI",
    body: `In a pull request, compare against the branch point. Using HEAD alone in a fresh checkout misses changes already committed to the branch. Fetch enough Git history to find the common ancestor with the target branch.

\`\`\`sh
base=$(git merge-base origin/main HEAD) && cumulus affected --since "$base"
\`\`\`

Put the resulting passages beside the diff. A reviewer can restore a missing artifact, update both instructions, or record why the change leaves them accurate. If a release job stops uploading Linux while the list stays the same, this check stays silent. Test the download separately.`,
  },
]);
