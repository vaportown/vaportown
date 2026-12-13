// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { SPECS_ARTICLE } from "./manifest";

const opening = `You’re adding an import button to a transcript reader. Import the same file twice and the reader should show one conversation. A coding agent writes a test for that case. It passes.

Then a file arrives with a different conversation ID and the same record ID. Accept it and two conversations might point to one history. Overwrite the first row and a conversation disappears.

This makes a useful test of a spec tool. Before anyone writes code, can you find out which behavior the team wants? Six months later, can a developer building a different importer find the rule and the test that would catch a violation?`;

export const POST_SPECS = essay(SPECS_ARTICLE, "2026-12-13", opening, [
  {
    id: "planning",
    label: "Decide what a duplicate means",
    body: `Vapor calls one conversation a **session** and its portable record a **trail**. The [shared requirement](https://github.com/vaportown/vapor-spec/blob/main/behaviour/trail.md) says each session has exactly one trail and each trail records exactly one session.

Start with session A and trail 1. Here’s a proposed policy for an importer that only adds records. Assume the contents agree when both IDs match.

| Incoming pair | Meaning | Proposed response |
| --- | --- | --- |
| A and 1 | A second copy of the same record | Report that it was already imported. |
| A and 2 | A second trail for A | Reject the import and keep the original. |
| B and 1 | A second session for trail 1 | Reject the import and keep the original. |
| B and 2 | An unrelated conversation | Add a second row. |

The specification rules out the two conflicting associations. It leaves the user interface open. An importer that asks the user to resolve the conflict could satisfy the same rule.

This is where spec-driven development helps. A reviewer can object to rejecting a file, suggest a recovery path, or ask what happens when the IDs match but the bytes differ. Each answer can change the design before the team builds it.`,
  },
  {
    id: "compare",
    label: "Choose the artifact you want to review",
    body: `For a new feature, [GitHub Spec Kit](https://github.github.io/spec-kit/) takes a specification through a plan and tasks into implementation. Put the four cases in the spec. Let the plan explain whether to use a database constraint or check the incoming IDs in code.

For a change to a published format, [OpenSpec](https://github.com/Fission-AI/OpenSpec) gives you a proposal and a set of changes to the current specification. A reviewer can inspect which import behavior would change before archiving the proposal. That’s useful when another client depends on the previous behavior.

For a small importer, the four rows and a pull request might be enough. If you lose decisions between design and implementation, compare the documents a reviewer can open at that point.

| Tool | What to open | Better than Vapor at |
| --- | --- | --- |
| Spec Kit | Feature spec, implementation plan, and tasks | Guiding a coding agent through a new feature |
| OpenSpec | A proposal and the changed requirements | Reviewing a change separately from the maintained spec |
| [Kiro](https://kiro.dev/docs/specs/) | Requirements, design, and tasks inside the editor | Moving from an acceptance criterion to implementation in the IDE |
| [Agent OS](https://buildermethods.com/agent-os) | Project standards and the questions used to shape a spec | Applying a team’s conventions to a new change |
| [GSD Core](https://github.com/open-gsd/gsd-core) | The current phase, its plan, and the verification step | Splitting a long project into phases for separate agent runs |
| [BMad Method](https://github.com/bmad-code-org/BMAD-METHOD) | Product, design, and architecture decisions for a larger change | Coordinating work that spans product planning and engineering |
| [Traycer](https://docs.traycer.ai/) | Specs, tickets, and reviews for the change | Sharing planning documents between agents working on the same feature |`,
  },
  {
    id: "requirement",
    label: "Follow the rule into another repository",
    body: `**Requirements traceability** is the ability to follow a rule to the code and tests that depend on it, and back. A second importer might be written by another team, in a different language, long after the feature plan was archived.

[vapor-spec](https://github.com/vaportown/vapor-spec) is the specification and checker the Vapor projects use for that job. Each repository pins a revision of the shared terms and behavior. Try the lookup in a fresh directory with Git and Python 3.9 or later.

\`\`\`sh
git clone https://github.com/vaportown/vapor-spec.git
cd vapor-spec
git switch --detach d424214fab169c1a7406677bc1036a18333ed745
python3 tool/vapor_spec show trail.identity.one-per-session
\`\`\`

The entry identifies the rule as accepted, names the core and trail components, and calls for test evidence. A proposed entry records a design choice that can change. Teams can tell which rules they have committed to without reading the discussion that led to them.

A Rust test can point back to the entry with this comment. In Python, use the same marker after \`#\`.

\`\`\`rust
// spec[verify trail.identity.one-per-session]
\`\`\`

The checker can flag a reference to an unknown statement. A reference to the right statement can also sit beside a weak test. If the test tries only A and 1 twice, it can pass with both conflict cases broken.`,
  },
  {
    id: "evidence",
    label: "Make each half of the rule fail",
    body: `Try the two conflicts in an in-memory SQLite database. The Python example starts each trial with the same pair. The first trial deliberately leaves out one constraint.

\`\`\`python
import sqlite3

for constraint in ("", "UNIQUE"):
    db = sqlite3.connect(":memory:")
    db.execute(f"""CREATE TABLE pairs (
        session TEXT NOT NULL PRIMARY KEY,
        trail TEXT NOT NULL {constraint}
    )""")
    db.execute("INSERT INTO pairs VALUES ('A', '1')")
    for incoming in [("A", "2"), ("B", "1")]:
        try:
            db.execute("INSERT INTO pairs VALUES (?, ?)", incoming)
        except sqlite3.IntegrityError:
            result = "rejected"
        else:
            result = "accepted"
        print(constraint or "baseline", *incoming, result)
    db.close()
\`\`\`

\`\`\`text
baseline A 2 rejected
baseline B 1 accepted
UNIQUE A 2 rejected
UNIQUE B 1 rejected
\`\`\`

The primary key on the session prevents a second trail for A. Only the [unique constraint](https://www.sqlite.org/lang_createtable.html) on the trail catches B using trail 1.

Even the second table enforces only **at most one** in each direction. A session could be created elsewhere without a row here. To check **exactly one**, create a session through the application and verify that its trail exists. Then try a failed creation and check for a trail left behind.

The sample tests the storage rule. The importer also has to distinguish a harmless second copy from a conflict and preserve the old contents on error.`,
  },
  {
    id: "traceability",
    label: "Find a missing test across the project",
    body: `Imagine a **requirements traceability matrix** for the two directions of the same rule. Here is what we’d want to see in a review.

| Requirement | Test | A change the test must catch |
| --- | --- | --- |
| One trail per session | Import A and 2 after A and 1 | Remove the primary key on the session |
| One session per trail | Import B and 1 after A and 1 | Remove the unique constraint on the trail |
| Every session has a trail | Create a session, then look up its trail | Skip the write that creates the trail |

All three tests can cite the same ID. That’s convenient when the requirement changes, and a poor way to count how much of it is covered.

We tried two edits in a scratch project with the [checker at the revision above](https://github.com/vaportown/vapor-spec/blob/d424214fab169c1a7406677bc1036a18333ed745/FORMAT.md). We gave one Python test a verification marker for this rule and used \`ledger --init\` to record it as verified. Replacing the test body with \`pass\` left the check green. Removing the only marker made it fail with \`no verify marker\`.

So a reviewer can ask two different questions. Which requirements lost their last link to a test? Which tests fail if we remove a constraint? The first takes a coverage report. The second takes an experiment like the SQLite run above.

Here are five ways to inspect the links in your own project.

| Tool | How a reviewer finds related work | Better than Vapor at |
| --- | --- | --- |
| [Tracey](https://github.com/bearcove/tracey) | Follow annotations from Markdown or StrictDoc to implementation and tests | Exploring coverage in an editor or browser |
| [StrictDoc](https://strictdoc.readthedocs.io/en/stable/) | Open structured requirements and their relations | Maintaining a set of linked engineering documents |
| [Doorstop](https://doorstop.readthedocs.io/en/latest/) | Inspect links between versioned YAML items | Validating requirements and test cases in a document hierarchy |
| [Sphinx-Needs](https://sphinx-needs.readthedocs.io/en/latest/) | Query linked requirements, features, and tests in the docs | Building filtered views inside Sphinx |
| [LOBSTER](https://github.com/bmw-software-engineering/lobster) | Combine trace data from different tools in one report | Collecting coverage from separate requirements and engineering systems |

Tracey is a close comparison for the annotation in our example. Choose it if you want to connect your own specification to your code. Start with vapor-spec if you’re implementing a Vapor component and need its vocabulary, accepted rules, and decisions across repositories.`,
  },
  {
    id: "execution",
    label: "Choose a test for the remaining risk",
    body: `The importer may grow into a service. [OpenAPI](https://openapis.org/what-is-openapi/) can describe an HTTP request containing the two IDs. [Pact](https://docs.pact.io/) can check that a consumer and provider agree about a conflict response. [Cucumber](https://cucumber.io/docs/gherkin/reference/) can run the four examples once you connect the steps to test code.

Concurrency changes the question again. Two imports could each see that trail 1 is available before either writes. A [TLA+ model](https://docs.tlapl.us/) can describe the competing operations. Its model checker can explore their order within the model you supply. Run a concurrent integration test against the database you deploy, too.

For the proposed importer, put the four rows in the change proposal. Link the two conflict tests to the shared rule. If the user guide promises that importing twice is safe, [connect that sentence to the importer](/blog/documentation-drift) so it comes up for review with the code.`,
  },
]);
