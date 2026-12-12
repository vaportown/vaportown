// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CUMULUS_RELEASE, CUMULUS_RUST, CUMULUS_VERSION, INSTALL, REPOS } from "./product";

// spec[ref spec.describe.only-shipped]
export const DEVELOPER_TOOLS = [
  {
    name: "Cumulus",
    job: "Find stale documentation",
    // claim[tools.cumulus]
    summary: "Cumulus follows a Git change back to the passages that cite it. Mark a claim once in each document and share the check across them.",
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
    href: "/blog/spec-driven-development-tools",
    source: REPOS.spec,
    setup: "In the vapor-spec checkout",
    command: "python3 tool/vapor_spec show trail.identity.one-per-session",
    result: "Read the rule for how many trails a session can have and which components it covers.",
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

export const CUMULUS_TITLE = "Find stale documentation in your Git diff";
// claim[tools.cumulus]
export const CUMULUS_LEAD = "See which passages to review before you ship. Cumulus links a claim in your docs to the source files or JSON fields that support it.";
export const DEMO_COMMAND = DEVELOPER_TOOLS[0].command;
export const CUMULUS_PLATFORMS = "Apple silicon Macs and Linux";
export const DEMO_LEAD = "The demo removes Linux from a sample release in memory. Two guides mention Linux support in different words. You decide whether either passage needs an edit.";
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

export const DEMO_STEPS = [
  {
    title: "Mark each passage",
    body: "Put the same comment above the sentence in the README and the download instructions in the install guide. Markdown readers see only the prose.",
    filename: "README.md",
    language: "markdown",
    code: DEMO_MARKDOWN,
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
    title: "Review the change",
    body: "Start a branch from origin/main with the four sample files in place. Remove Linux from the list, then compare the release targets with both passages.",
    filename: "From the project root",
    language: "bash",
    code: "cumulus affected --since origin/main",
  },
  {
    title: "Require review in CI",
    body: "Fetch origin/main before running this check. It exits 1 if a source check fails or a change needs review. The summary counts passages without printing their text.",
    filename: "In a pull request",
    language: "bash",
    code: "cumulus check --since origin/main --summary",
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
    ...DEMO_STEPS.flatMap((step) => [
      `## ${step.title}`, "", step.body, "",
      ...[step, ...("files" in step ? step.files : [])].flatMap((file) => [
        file.filename, "", "```".concat(file.language), file.code, "```", "",
      ]),
    ]), `[Source](${REPOS.cumulus}) · [Review a sample release](${base}/blog/documentation-drift) · [Developer tools](${base}/developers)`, "",
  ].join("\n");
}
