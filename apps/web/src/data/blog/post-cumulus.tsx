// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CUMULUS_PLATFORMS, DEMO_COMMAND, DEMO_OUTPUT, DEMO_STEPS } from "../developer-tools";
import { essay } from "./essay";
import { CUMULUS_ARTICLE } from "./manifest";

const opening = `Imagine you’re reviewing a release of a command-line tool. The build configuration lists macOS and Linux. The proposed change drops Linux.

\`\`\`diff
-  "os": ["macOS", "Linux"]
+  "os": ["macOS"]
\`\`\`

Would you approve it? The README promises Linux support. The installation guide tells readers to download a Linux build. Neither file appears in the diff. Even a link checker can pass if the download points to last week’s release.

That gap between the product and its instructions is **documentation drift**. Keeping docs in Git lets you review edits alongside code. To find instructions nobody edited, you need a way to start from the changed setting and work back to the sentences that depend on it.`;

export const POST_CUMULUS = essay(CUMULUS_ARTICLE, "2026-12-13", opening, [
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

What about instructions you haven’t marked? At the end of the install guide, leave a blank line and add \`Build from source on Ubuntu.\` as line six. Run two more checks.

\`\`\`sh
cumulus candidates
cumulus check
\`\`\`

On Cumulus 0.4.1, \`candidates\` printed one line.

\`\`\`text
install.md:6  Build from source on Ubuntu.
\`\`\`

The configuration includes Ubuntu as a search term. Does this sentence depend on the list of downloads? A source build can work perfectly well without a binary release. Check its build steps before deciding what to mark.

\`cumulus check\` finished without a message, even with Linux missing. It checks the references themselves. To see the distinction, change \`cli.platforms\` to \`cli.downloads\` in the install guide and run it again. The check exits with code 2 and reports \`unknown claim cli.downloads\`. Restore the name to make it pass. The release decision is yours either way.`,
  },
  {
    id: "other-checks",
    label: "What else would catch this?",
    note: {
      term: "Release target",
      anchor: "If you publish a table of supported platforms, generate the table from the build list. That eliminates one place the list can get out of sync.",
      text: "The list records what the release job is meant to build. Inventory the files after upload to see what people can download.",
    },
    body: `Other passages need judgment. Dropping the Linux download might call for a new source-build guide, a link to the last supported version, or a change to the release plan.

| What you want to know | A useful check | Apply it to the Linux release |
| --- | --- | --- |
| Where else do we mention Linux? | \`git grep -in -e linux -e ubuntu -- '*.md'\` | A good first pass for a small repository. Read the matches for phrases that refer to the same step. |
| Does the link resolve? | [lychee](https://lychee.cli.rs/) | Check the response. Verify the artifact version separately. |
| Is the terminology consistent? | [Vale](https://vale.sh/docs) | Flag a spelling that goes against your style guide. The preferred spelling can describe an unsupported platform. |
| Does the example run? | [Doc Detective](https://docs.doc-detective.com/) or [rustdoc tests](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html) | Exercise an install command on the target OS or compile a Rust example with the library. |
| Which passages depend on this value? | [Cumulus](/cumulus) | Follow the \`/os\` field to the two marked passages. Check candidates for missing connections. |
| Can a tool propose the edit? | [Swimm](https://swimm.io/blog/swimm-native-integrations) or [Detail](https://docs.detail.dev/features/doc-fixes/) | Review a suggested update against the release decision, especially if the deletion was accidental. |`,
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
