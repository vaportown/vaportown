// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { agentMarkdown, spec } from "./guide-setup";
import { CLI_SOURCE, CLI_SPEC_COMMIT, CLI_VERSION, REPOS } from "./product";

// spec[ref spec.describe.only-shipped]
// spec[ref session.title.generated+2]
export const SPEC_TITLE = spec.title;
// claim[tools.spec.title]
export const SPEC_LEAD = "What makes a good session title? Vapor asks for a short summary of the latest chapter. Follow that requirement from vapor-spec to the Rust code that rejects a 13-word title.";

// watch[tools.spec.title,tools.spec.citation]
export const TITLE_ID = "session.title.generated";
// watch[tools.spec.title,tools.spec.citation]
export const TITLE_REVISION = TITLE_ID + "+2";
// watch[tools.spec.title]
export const TITLE_LOOKUP = "cumulus spec show " + TITLE_ID;
// watch[tools.spec.title]
export const TITLE_SEARCH = "git grep -nF '" + TITLE_REVISION + "' -- crates";
export const TITLE_RULE = "Vapor MUST generate the session title as a short summary of its latest chapter.";
// watch[tools.spec.title]
export const TITLE_FILE = CLI_SOURCE + "/crates/vapor-providers/src/digest.rs";
// watch[tools.spec.title]
export const TITLE_SOURCE = REPOS.spec + "/blob/" + CLI_SPEC_COMMIT + "/behaviour/turns-and-summaries.md#L410";

export const SPEC_TRAIL = [
  // watch[tools.spec.title]
  { label: "Requirement", location: "turns-and-summaries.md", href: TITLE_SOURCE, text: TITLE_RULE },
  { label: "Implementation", location: "digest.rs:57", href: TITLE_FILE + "#L57-L62", text: "The validator caps a chapter title at 12 words." },
  { label: "Test", location: "digest.rs:247", href: TITLE_FILE + "#L247-L283", text: "The test repeats one word 13 times and expects the validator to reject the title." },
] as const;

// watch[tools.spec.title]
export const SPEC_TAG = "Vapor tag v" + CLI_VERSION;
// watch[tools.spec.title]
export const SPEC_START = "Run these commands in a new directory. The release pins its own copy of vapor-spec, so one clone gives you the requirement, implementation, and test.";
export const SPEC_CLONE = [
  "git clone --depth 1 --branch v" + CLI_VERSION + " \\",
  "  " + REPOS.vapor + ".git",
  "cd vapor",
  TITLE_LOOKUP,
].join("\n");

// watch[tools.spec.title]
export const SPEC_TRACE = "Search for the ID with its revision. The impl marker points to the validator. The verify marker points to its test. Both live in digest.rs.";
export const SPEC_TEST = "cargo test --locked -p vapor-providers --lib \\\n  digest::tests::a_boundary_requires_both_chapter_pairs_in_the_single_turn_response \\\n  -- --exact";
export const SPEC_LIMIT = "The citation check reads references. Run the Rust test to exercise the word limit. Judging how well a title summarizes the chapter takes a reader.";

// claim[tools.spec.citation]
export const SPEC_CITE = "A lookup by name shows the revision pinned by this checkout. In a citation, leaving off the revision means version 1. Try both forms in the new clone. Each command writes citation.md.";
// watch[tools.spec.citation]
const citation = (id: string) => "echo 'spec[" + ["ref", id].join(" ") + "]' > citation.md\ncumulus spec check --summary";
export const SPEC_TRIALS = [
  {
    label: "Cite version 1",
    // watch[tools.spec.citation]
    code: citation(TITLE_ID),
    // watch[tools.spec.citation]
    status: 1,
    result: "citation.md:1  marker cites version 1 of session.title.generated; the pinned spec holds version 2",
    explanation: "Read the rule at revision 2. Check that the passage you want to cite describes the same behavior.",
  },
  {
    label: "Cite version 2",
    // watch[tools.spec.citation]
    code: citation(TITLE_REVISION),
    // watch[tools.spec.citation]
    status: 0,
    // watch[tools.spec.citation]
    result: "passed",
    explanation: "The +2 suffix matches the pinned rule. The checker accepts the reference.",
  },
] as const;

// claim[tools.spec.summary]
export const SPEC_SUMMARY = "Cumulus 0.15 or later keeps every error and suggested fix in the short report. Add --json for counts by kind. Replace --summary with --all to see each advisory item.";
export const SPEC_COMPARISON = "/blog/spec-driven-development-tools";

export function specMarkdown(base: string) {
  const block = (code: string, language = "bash") => ["```" + language, code, "```", ""];
  return [
    "## " + TITLE_REVISION, "",
    // watch[tools.spec.title]
    ...SPEC_TRAIL.flatMap(item => [`**${item.label}** · [${item.location}](${item.href})`, "", item.text, ""]),
    "## Read the rule", "", `Use Git and [Cumulus 0.15 or later](${base}/cumulus).`, "",
    SPEC_START, "", ...block(SPEC_CLONE),
    ...agentMarkdown(spec.prompt),
    "## Find both markers", "", SPEC_TRACE, "", ...block(TITLE_SEARCH),
    "## Check a citation", "", SPEC_CITE, "",
    ...SPEC_TRIALS.flatMap(trial => ["### " + trial.label, "", ...block(trial.code),
      "Output excerpt · exit " + trial.status, "", ...block(trial.result, "text"), trial.explanation, ""]),
    SPEC_SUMMARY, "", "## Run the test", "", SPEC_LIMIT, "", ...block(SPEC_TEST),
    `[vapor-spec source](${REPOS.spec}) · [Compare spec-driven development tools](${base}${SPEC_COMPARISON}) · [Developer tools](${base}/developers)`, "",
  ].join("\n");
}
