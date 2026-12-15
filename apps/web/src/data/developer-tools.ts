// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CUMULUS_RELEASE, CUMULUS_RUST, CUMULUS_VERSION, INSTALL, REPOS } from "./product";

// watch[tools.cumulus.export]
const REVIEWED_PASSAGES = "cumulus chunks cli.platforms --require-reviews --jsonl";
// watch[tools.cumulus.export]
const TEST_AND_EXPORT = "cumulus test\n" + REVIEWED_PASSAGES;

// spec[ref spec.describe.only-shipped]
export const DEVELOPER_TOOLS = [
  {
    name: "Cumulus",
    job: "Find stale documentation",
    // claim[tools.cumulus]
    summary: "Cumulus shows which instructions to review when a source file changes. Link several passages to one setting, such as the list of release targets.",
    href: "/cumulus",
    source: REPOS.cumulus,
    setup: "Homebrew on Apple silicon Macs or Linux",
    command: `${INSTALL.cumulus}\ncumulus demo`,
    result: "Removing Linux from a sample release list flags two passages for review.",
  },
  {
    name: "vapor-spec",
    job: "Trace requirements to tests",
    // claim[tools.spec]
    summary: "Vapor gives each requirement an ID. Cite it in code and tests so the checker can find outdated references across projects.",
    // watch[tools.spec]
    href: "/vapor-spec",
    source: REPOS.spec,
    // watch[tools.spec]
    setup: "In a Vapor checkout with Cumulus installed",
    // watch[tools.spec,tools.spec.title]
    command: "cumulus spec show session.title.generated",
    // watch[tools.spec,tools.spec.title]
    result: "Read the rule for session titles, its revision, and the kind of evidence it needs.",
  },
  {
    name: "vlint",
    job: "Test the rendered interface",
    // claim[tools.vlint]
    summary: "Inspect a page in Chromium for clipped text, overlapping controls, and low contrast. The first run works without a baseline screenshot.",
    href: "/vlint",
    source: REPOS.vlint,
    setup: "With vlint and a local server on port 3000",
    command: "npx --no-install vlint look http://127.0.0.1:3000/ --at desktop,phone",
    result: "Compare findings at desktop and phone widths, then inspect the saved screenshots.",
  },
] as const;

export const TOOLS_TITLE = "Choose a check for your pull request";
export const TOOLS_LEAD = "A release can change what the docs promise, how a feature works, or what a visitor sees. Pick the tool that checks the part you changed.";

export const CUMULUS_TITLE = "Find the docs to review before you merge";
// claim[tools.cumulus]
export const CUMULUS_LEAD = "Start with one decision, such as which build to download. Link the README and install guide to your release targets. When a build drops Linux, Cumulus flags both instructions.";
export const DEMO_COMMAND = DEVELOPER_TOOLS[0].command;
export const CUMULUS_PLATFORMS = "Apple silicon Macs and Linux";
export const DEMO_LEAD = "The demo removes Linux from a sample release in memory. Check whether the build shipped before editing either guide. If the release job dropped Linux by mistake, fix the build.";
// claim[tools.cumulus.cases]
export const UNCOVERED_DOWNLOAD = "install.md:3  Download the Linux build.";
// claim[tools.cumulus.coverage]
export const COVERAGE_RESULT = "install.md:6  4 words without a claim  cli.platforms at install.md:4";
// claim[tools.cumulus.unclaimed]
export const HEADING_RESULT = "candidate  install.md  cli.platforms  added 1  previous []  current [1]";
export const DEMO_OUTPUT = `review  cli.platforms  platforms.json changed
  README.md:2  The CLI runs on macOS and Linux.
  install.md:4  Download the Linux build.`;
export const DEMO_MARKDOWN = `<!-- claim[cli.platforms] -->
The CLI runs on macOS and Linux.`;
export const DEMO_CONFIG = {
  version: 1,
  documents: ["README.md", "install.md"],
  claims: {
    "cli.platforms": {
      statement: "The CLI ships for Linux.",
      sources: [{ path: "platforms.json", pointer: "/os" }],
      review: "Check the release targets and the files available to download.",
      terms: ["Linux", "Ubuntu"],
    },
  },
};

// claim[tools.cumulus.references]
export const NOTICE_COMMAND = "cumulus references https://example.org/downloads --summary";
// watch[tools.cumulus.references]
export const NOTICE_OUTPUT = `release.targets  occurrences=1
  sources[0]  https://example.org/downloads#linux  platforms.json
guide.download  occurrences=1  via release.targets`;
export const NOTICE_TITLE = "Trace a vendor notice to two guides";
// watch[tools.cumulus.references]
export const NOTICE_BODY = "A vendor changes its downloads page. Neither guide prints the URL. The README cites a saved list of release targets. The install step depends on that list, so it appears under via.";
// watch[tools.cumulus.references]
export const NOTICE_RUN = "Open the extracted vendor-notice folder and run this command with Cumulus 0.8 or later. Omit --summary to read both passages. The lookup runs offline. Check the vendor’s release before you change either guide.";
export const NOTICE_PLAN_TITLE = "Find affected claims with the registry alone";
// watch[tools.cumulus.references]
export const NOTICE_PLAN = "Copy cumulus.json into an empty folder. Run this command there with Cumulus 0.9 or later. Both claims show passages=unscanned. Cumulus read only the registry, so the passage count is unknown. Run the full lookup in the vendor-notice folder to read both passages.";
// watch[tools.cumulus.references]
export const NOTICE_PLAN_COMMAND = "cumulus references https://example.org/downloads --registry-only";
export const NOTICE_FILES = {
  "README.md": "<!-- claim[release.targets] -->\nThe CLI runs on macOS and Linux.",
  "install.md": "# Install\n\n<!-- claim[guide.download] -->\nDownload the Linux build.",
  "platforms.json": JSON.stringify({ os: ["macOS", "Linux"], color: "clay" }, null, 2),
  "cumulus.json": JSON.stringify({
    version: 1,
    documents: ["README.md", "install.md"],
    claims: {
      "release.targets": {
        statement: "The vendor lists Linux as a release target.",
        sources: [{ path: "platforms.json", pointer: "/os", url: "https://example.org/downloads#linux" }],
        review: "Compare the saved list with the release page.",
      },
      "guide.download": {
        statement: "The install guide can point readers to a Linux build.",
        dependsOn: ["release.targets"],
        review: "Check the Linux build is available for download.",
      },
    },
  }, null, 2),
  "cumulus.tests.json": JSON.stringify({
    version: 1,
    cases: {
      "drop-linux": { path: "platforms.json", before: "Linux", after: "FreeBSD", expect: ["release.targets", "guide.download"] },
      "color": { path: "platforms.json", before: "clay", after: "sand", expect: [] },
      "download": {
        kind: "document", path: "install.md", before: "Download the Linux build.",
        after: "Download the Linux build for Arm only.", expect: ["guide.download"],
      },
      "heading": { kind: "document", path: "install.md", before: "# Install", after: "# Download", expect: [] },
    },
  }, null, 2),
};

export const DEMO_STEPS = [
  {
    title: "Link both instructions to one claim",
    body: "Put the same comment above the sentence in the README and the download instructions in the install guide. Leave unrelated wording unmarked. Markdown readers see only the prose.",
    filename: "README.md",
    language: "markdown",
    code: DEMO_MARKDOWN,
    more: "View install.md and platforms.json",
    files: [
      {
        filename: "install.md",
        language: "markdown",
        code: "# Install\n\n<!-- claim[cli.platforms] -->\nDownload the Linux build.",
      },
      {
        filename: "platforms.json",
        language: "json",
        code: JSON.stringify({ os: ["macOS", "Linux"], color: "clay" }, null, 2),
      },
    ],
  },
  {
    title: "Name the source",
    body: "Tell Cumulus which documents to scan. The JSON pointer selects the list of operating systems, so edits to unrelated fields leave this claim alone.",
    filename: "cumulus.json",
    language: "json",
    code: JSON.stringify(DEMO_CONFIG, null, 2),
  },
  {
    id: "preview-edit",
    title: "Try an edit before you save",
    // claim[tools.cumulus.probe]
    body: "What if the Linux download works only on x86-64? Run this from the example folder with Cumulus 0.10 or later. The marker above the download step links that sentence to cli.platforms. Try “Get the Linux build.” as the replacement. That edit reopens the same claim. Cumulus leaves the file untouched.",
    filename: "Limit the download",
    language: "bash",
    // watch[tools.cumulus.probe]
    code: "cumulus probe install.md \\\n  --before 'Download the Linux build.' \\\n  --after 'Download the Linux build on x86-64 only.'",
    // watch[tools.cumulus.probe]
    output: "document  cli.platforms",
    more: "Try changing only the heading",
    files: [
      {
        // watch[tools.cumulus.probe]
        filename: "Exit 1 · No claim would reopen for this edit.",
        language: "bash",
        // watch[tools.cumulus.probe]
        code: "cumulus probe install.md \\\n  --before '# Install' \\\n  --after '# Download'",
      },
    ],
  },
  {
    id: "preview-field",
    // watch[tools.cumulus.field]
    title: "Change one JSON field",
    // claim[tools.cumulus.field]
    body: "Suppose the next release drops Linux. In Cumulus 0.11 or later, use the JSON pointer /os to replace the list in memory. The result names the claim that connects the release file to both instructions.",
    // watch[tools.cumulus.field]
    filename: "Preview /os without Linux",
    language: "bash",
    // watch[tools.cumulus.field]
    code: "cumulus probe platforms.json --pointer /os --value '[\"macOS\"]'",
    // watch[tools.cumulus.field]
    output: "source  cli.platforms",
    // watch[tools.cumulus.field]
    more: "Try changing only the color",
    files: [
      {
        // watch[tools.cumulus.field]
        filename: "Exit 1 · The claim watches /os",
        language: "bash",
        // watch[tools.cumulus.field]
        code: "cumulus probe platforms.json --pointer /color --value '\"sand\"'",
      },
    ],
  },
  {
    id: "review-changes",
    title: "Start with a report",
    // claim[tools.cumulus.delta]
    body: "Start a branch from origin/main with the five sample files committed there. Remove Linux from the list in platforms.json. The report exits with status 0 when it lists the source file and counts both passages. You can stop here without saving a review.",
    filename: "From the project root",
    language: "bash",
    // watch[tools.cumulus.delta]
    code: "cumulus affected --since origin/main --by-source",
    outputTitle: "One source, two passages",
    // watch[tools.cumulus.replay]
    output: "platforms.json  pointer  changed  cli.platforms[0]\nreview  cli.platforms  occurrences=2",
    more: "Read the passages for this change",
    // watch[tools.cumulus.delta]
    followUp: "Omit --by-source to read both passages. Add --changes-only to leave an unrelated review deadline out of the report. A changed source appears even after review.",
    files: [{
      filename: "Only changed sources and their dependents",
      language: "bash",
      code: "cumulus affected --since origin/main --changes-only",
    }],
  },
  {
    title: "Decide when to block a merge",
    // watch[tools.cumulus.delta]
    body: 'A missing Linux download could block installation. To require evidence for that claim, add "maxAgeDays": 30 to cli.platforms in cumulus.json. The check exits 1 until you record support. The review expires after 30 days. Remove the field before the next example.',
    filename: "Require a review for the download",
    language: "bash",
    // watch[tools.cumulus.delta]
    code: "cumulus check",
    more: "Require evidence for every changed source",
    // watch[tools.cumulus.replay]
    followUp: "Use this option when every changed source warrants review. It exits 1 for the unreviewed change. The summary counts passages without printing their text.",
    files: [{
      filename: "Optional check for the same branch",
      language: "bash",
      // watch[tools.cumulus.replay]
      code: "cumulus check --since origin/main --summary",
    }],
  },
  {
    id: "measure-review-time",
    title: "Measure review time",
    // claim[tools.cumulus.metrics]
    body: "Suppose you spend three minutes confirming both guides are right. A second review takes five minutes and catches the same wrong download in both guides. Count it once. Expect eight minutes per correction. Try it with Cumulus 0.18 or later. Collection is off by default.",
    filename: "In a fresh copy of the example",
    language: "bash",
    code: [
      "cumulus metrics enable",
      "cumulus check",
      "cumulus metrics sample --minutes 3 --corrections 0",
      "cumulus metrics sample --minutes 5 --corrections 1",
      "cumulus metrics",
    ].join("\n"),
    more: "Read or delete the sample",
    followUp: "Cumulus stores command times and claim counts locally for this directory. When you time a review, skip builds and interruptions. Use cumulus metrics miss for a mistake the report missed. Run cumulus metrics clear in the example directory to stop collection and delete the sample.",
    files: [{
      filename: "Daily totals for the past week",
      language: "bash",
      code: "cumulus metrics --days 7 --json",
    }],
  },
  {
    id: "file-move",
    // watch[tools.cumulus.coverage]
    title: "Catch a file that leaves the registry",
    // claim[tools.cumulus.coverage]
    body: 'Start a fresh branch from origin/main with the five sample files committed there. Run git mv install.md install.txt. In cumulus.json, set documents to ["README.md"]. The source check above exits 0. With Cumulus 0.15 or later, this coverage check exits 1. Add install.txt to documents and update both test paths in cumulus.tests.json. Coverage and all four tests pass. Inspect the diff for edited moves and duplicate files.',
    filename: "After staging the move",
    language: "bash",
    // watch[tools.cumulus.coverage]
    code: "cumulus coverage --since origin/main --fail-on-loss --fail-on-exclusion",
    outputTitle: "First line of output",
    // watch[tools.cumulus.coverage]
    output: "identical file outside the registry  install.txt  from install.md",
  },
  {
    id: "lost-coverage",
    title: "Catch a paragraph split",
    // watch[tools.cumulus.coverage]
    body: "Copy the extracted documentation-drift folder and name the copy preview. Keep the folders side by side. In preview/install.md, put “Choose your platform.” immediately below the marker. Leave a blank line before “Download the Linux build.” Run Cumulus 0.14 or later in preview. It finds four words on line 6 that lost their claim. Remove the blank line and repeat. Expect zero gaps.",
    filename: "In the preview folder",
    language: "bash",
    // watch[tools.cumulus.coverage]
    code: "cumulus coverage --against ../documentation-drift",
    outputTitle: "First line of output",
    // watch[tools.cumulus.coverage]
    output: COVERAGE_RESULT,
    more: "See the split in preview/install.md",
    files: [
      {
        filename: "preview/install.md",
        language: "markdown",
        // watch[tools.cumulus.coverage]
        code: "# Install\n\n<!-- claim[cli.platforms] -->\nChoose your platform.\n\nDownload the Linux build.",
      },
    ],
  },
  {
    id: "unmarked-heading",
    // watch[tools.cumulus.unclaimed]
    title: "Find a promise in a heading",
    // claim[tools.cumulus.unclaimed]
    body: "Copy the documentation-drift folder. Name the copy heading and keep it beside the original. In heading/install.md, change “# Install” to “# Install on Linux”. In the copy, run cumulus test. All four cases pass. Run the comparison with Cumulus 0.16 or later. It flags line 1 because Linux is a search term for cli.platforms.",
    filename: "In the heading folder",
    language: "bash",
    // watch[tools.cumulus.unclaimed]
    code: "cumulus coverage --against ../documentation-drift --candidates",
    outputTitle: "First line of output",
    // watch[tools.cumulus.unclaimed]
    output: HEADING_RESULT,
    more: "Mark the heading and update its test",
    // watch[tools.cumulus.unclaimed]
    followUp: "Add the marker above the heading and compare again. The candidate disappears. Run cumulus test. The retitle-guide case reports “unexpected cli.platforms” because it expects the title to have no claim. Replace that case with the JSON below and rerun the tests. All four pass. Remove the new marker and expect “missed cli.platforms”.",
    files: [
      {
        filename: "heading/install.md",
        language: "markdown",
        // watch[tools.cumulus.unclaimed]
        code: "<!-- watch[cli.platforms] -->\n# Install on Linux\n\n<!-- claim[cli.platforms] -->\nDownload the Linux build.",
      },
      {
        filename: "retitle-guide in cumulus.tests.json",
        language: "json",
        // watch[tools.cumulus.unclaimed]
        code: `{
  "kind": "document",
  "path": "install.md",
  "before": "# Install on Linux",
  "after": "# Install on Windows",
  "expect": ["cli.platforms"]
}`,
      },
    ],
  },
  {
    id: "reviewed-passages",
    title: "Try exporting before review",
    // claim[tools.cumulus.export]
    body: "Extract the ZIP. Open the documentation-drift folder that contains cumulus.json. Run these commands there with Cumulus 0.12 or later. All four tests pass. The export exits 1 and prints no passages because nobody has reviewed the claim.",
    filename: "In documentation-drift",
    language: "bash",
    // watch[tools.cumulus.export]
    code: TEST_AND_EXPORT,
  },
  {
    title: "Save the evidence",
    // watch[tools.cumulus.export]
    body: "Read platforms.json and check the README and the download step against it. The list includes both macOS and Linux. Save your decision to a separate file. For your own project, check the release and cite the build you tested.",
    filename: "After reviewing the sample",
    language: "bash",
    // watch[tools.cumulus.export]
    code: "cumulus record cli.platforms supported \\\n  --evidence 'Sample platforms.json lists macOS and Linux.' \\\n  > review.next.json",
  },
  {
    title: "Inspect the decision",
    // watch[tools.cumulus.export]
    body: "Look for cli.platforms, the supported assessment, and the evidence you entered. The fingerprint ties that decision to both passages and their sources. Redirecting into the active review file would erase its contents.",
    filename: "Before saving the review",
    language: "bash",
    // watch[tools.cumulus.export]
    code: "cat review.next.json",
  },
  {
    title: "Export both passages",
    // watch[tools.cumulus.export]
    body: "In the fresh example, move the file into place. Expect two JSON lines, one for README.md:2 and one for install.md:4. Wait for exit 0 before replacing an index. Even a review due on another claim blocks a filtered export.",
    // watch[tools.cumulus.export]
    filename: "Only in the fresh example",
    language: "bash",
    // watch[tools.cumulus.export]
    code: "mv review.next.json cumulus.reviews.json\n" + REVIEWED_PASSAGES,
  },
  {
    title: "Add a detail the list cannot prove",
    // watch[tools.cumulus.export]
    body: "At the end of README.md line 2, add a space and “Linux requires x86-64.” The list says nothing about processors. All four tests pass again. The export exits 1 and withholds both passages.",
    filename: "After changing the README",
    language: "bash",
    // watch[tools.cumulus.export]
    code: TEST_AND_EXPORT,
  },
  {
    title: "Find the passage that changed",
    // watch[tools.cumulus.export]
    body: "Run the commands separately. The check exits 1. Without the review requirement, chunks shows both passages with status review. Only the README key changes. An agent can reuse the install guide’s embedding. It should wait for review before citing either passage.",
    filename: "Inspect the pending text",
    language: "bash",
    // watch[tools.cumulus.export]
    code: "cumulus check --require-reviews\ncumulus chunks cli.platforms",
  },
  {
    title: "Review a batch",
    // claim[tools.cumulus.batch]
    body: "Pass the IDs you plan to review, separated by spaces. Without IDs, prepare includes every claim due under check --require-reviews. In decisions.json, fill in assessment and evidence. In this example, use inconclusive until you can verify the new qualifier. A change to the selected text, its sources, or the saved reviews stops the batch before it prints a review map.",
    filename: "Before reading the passages",
    language: "bash",
    code: "cumulus prepare cli.platforms > decisions.json",
    more: "After filling in the decisions",
    files: [{
      filename: "Inspect review.next.json before saving",
      language: "bash",
      code: "cumulus record-batch < decisions.json > review.next.json",
    }],
  },
  {
    title: "Watch a single row",
    // claim[tools.cumulus.passages]
    body: "Start with a fresh copy of the example. Remove the README comment. Turn the support statement into a bullet and add this targets field to cli.platforms in cumulus.json. A neighboring bullet can change independently. A qualifier on the same line reopens review. Keep the comment if another line can change the meaning.",
    filename: "Inside cli.platforms",
    language: "json",
    code: JSON.stringify({ targets: [{ path: "README.md", quote: "The CLI runs on macOS and Linux.", context: "line" }] }, null, 2),
  },
  {
    title: "Run the demo from source",
    // claim[tools.cumulus.install]
    body: `To inspect the code behind the example, use Git and Rust ${CUMULUS_RUST} or later. Cargo builds the CLI on the first run.`,
    filename: "In an empty directory",
    language: "bash",
    code: [`git clone --branch v${CUMULUS_VERSION} ${REPOS.cumulus}.git`, "cd cumulus", "./cumulus demo"].join("\n"),
  },
] as const;

export function developerMarkdown(base: string) {
  return [TOOLS_TITLE, "", TOOLS_LEAD, "", ...DEVELOPER_TOOLS.flatMap((tool) => [
    `## ${tool.name}`, "", tool.job, "", tool.summary, "", tool.setup, "", "```bash", tool.command, "```", "",
    tool.result, "", `[Read the guide](${new URL(tool.href, base)}) · [Source](${tool.source})`, "",
  ])].join("\n");
}

export function cumulusMarkdown(base: string) {
  return [CUMULUS_TITLE, "", CUMULUS_LEAD, "", "## Try the example", "", DEMO_LEAD, "", `Homebrew · ${CUMULUS_PLATFORMS} · [Download binaries](${CUMULUS_RELEASE})`, "",
    "```bash", DEMO_COMMAND, "```", "", "```text", DEMO_OUTPUT, "```", "",
    `[Download the example (ZIP)](${base}/examples/documentation-drift.zip) · [See the pull request report](${base}/cumulus#review-changes) · [Run the four tests](${base}/blog/documentation-drift#test-the-selector) · [Export reviewed passages](${base}/cumulus#reviewed-passages)`, "",
    // watch[tools.cumulus.coverage]
    `[Catch a paragraph split](${base}/cumulus#lost-coverage)`, "",
    // watch[tools.cumulus.unclaimed]
    `[Find a promise in a heading](${base}/cumulus#unmarked-heading)`, "",
    ...DEMO_STEPS.flatMap((step) => [
      `## ${step.title}`, "", step.body, "",
      ...[step, ...("files" in step ? step.files : [])].flatMap((file) => [
        file.filename, "", "```".concat(file.language), file.code, "```", "",
        ...("output" in file ? ["```text", file.output, "```", ""] : []),
        ...("followUp" in file ? [file.followUp, ""] : []),
      ]),
    ]),
    `## ${NOTICE_TITLE}`, "", NOTICE_BODY, "",
    `[Download the vendor example (ZIP)](${base}/examples/vendor-notice.zip)`, "", NOTICE_RUN, "",
    "```bash", NOTICE_COMMAND, "```", "", "```text", NOTICE_OUTPUT, "```", "",
    "### " + NOTICE_PLAN_TITLE, "", NOTICE_PLAN, "",
    "```bash", NOTICE_PLAN_COMMAND, "```", "",
    "### Inside the vendor example", "", "```json", NOTICE_FILES["cumulus.json"], "```", "",
    // watch[tools.spec.title]
    `[Trace a requirement to its test](${base}/vapor-spec)`, "",
    `[Source](${REPOS.cumulus}) · [Review a sample release](${base}/blog/documentation-drift) · [Developer tools](${base}/developers)`, "",
  ].join("\n");
}
