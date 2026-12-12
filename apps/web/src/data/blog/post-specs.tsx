// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { SPECS_ARTICLE } from "./manifest";

const opening = `A coding agent adds an export button. The feature plan says each session should have one portable record, called a trail. The export works. Six months later, someone adds an import button in another application. They need to find the same rule before their importer assigns one trail to two sessions.

Spec-driven development covers two different jobs here. The first is to decide what to build and plan the work. The second is **requirements traceability**, keeping the rule connected to the code and tests that depend on it after the feature ships.`;

export const POST_SPECS = essay(SPECS_ARTICLE, opening, [
  {
    id: "planning",
    label: "Start with the change",
    body: `[GitHub Spec Kit](https://github.com/github/spec-kit) gives a coding agent a sequence for specifying a feature, planning its implementation, and dividing the work into steps. For the export, write down what happens when the user exports twice before choosing a file format. The answer changes the implementation. Two copies of a file can refer to the same trail.

[OpenSpec](https://github.com/Fission-AI/OpenSpec) is useful when an import feature changes a product that has a specification. Put the proposed change in its own directory and describe how it alters the requirements. A reviewer can inspect the difference before the change is archived and folded into the maintained spec.

[Kiro](https://kiro.dev/docs/specs/) brings requirements, design, and implementation steps into the editor. A developer deciding how to handle duplicate imports can work from the acceptance criteria to the corresponding code change without leaving the feature.`,
  },
  {
    id: "compare",
    label: "Choose the artifact you want to review",
    body: `These five alternatives cover different stages of the same example. The comparison concerns what a reviewer can inspect, without scoring the quality of generated code.

| Tool | What the reviewer opens | Better than Vapor at |
| --- | --- | --- |
| Spec Kit | A feature specification, plan, and work breakdown | Leading an agent from an idea to implementation |
| OpenSpec | A change proposal and changes to requirements | Reviewing a proposed change separately from the current spec |
| Kiro | An editor workflow for requirements, design, and implementation steps | Working through a feature inside an IDE |
| [Cucumber](https://cucumber.io/docs/gherkin/reference/) | A scenario with steps connected to test code | Running examples written in the language of the product |
| [Tracey](https://github.com/bearcove/tracey) | Coverage of specification rules in a codebase | Exploring coverage through an editor or web interface |`,
  },
  {
    id: "requirement",
    label: "Follow one rule into two products",
    body: `[vapor-spec](https://github.com/vaportown/vapor-spec) is the public specification for the Vapor projects. Use it to look up a requirement, its status, and the components that have agreed to implement it. Try the trail rule with Git and Python 3.9 or later.

\`\`\`sh
git clone https://github.com/vaportown/vapor-spec.git
cd vapor-spec
python3 tool/vapor_spec show trail.identity.one-per-session
\`\`\`

The result says each session must have exactly one trail and each trail must record exactly one session. Both directions matter. A test that exports the same session twice can check the first half. It could miss an importer that assigns the same trail to two different sessions.

Vapor gives that rule a stable identifier. Each product repository pins a revision of the specification. Code can cite the rule where it implements it, and a test can cite it where it checks behavior. Here’s the comment a Rust test would use.

\`\`\`rust
// spec[verify trail.identity.one-per-session]
\`\`\`

A proposed statement records a design choice. An accepted statement records a requirement. This distinction lets someone reading a new proposal tell whether another product has to adopt it.`,
  },
  {
    id: "evidence",
    label: "Check the rule and the example separately",
    body: `Try a small review exercise. Give the importer two different session IDs and the same trail ID. If the import silently associates both sessions with that trail, the implementation violates the rule. The rule alone leaves room to choose the response, such as refusing the second import or asking the user to resolve a conflict.

A reference check can tell you that a test points to a known requirement. To tell whether the test protects the second half, allow the duplicate in a local test build and see if the test fails.

That’s where the tools can work together. Put the conflict behavior in the feature proposal, exercise it in a test, and keep a reference to the shared rule. If changing the importer also changes what the manual promises, [connect that passage to the code](/blog/documentation-drift).`,
  },
]);
