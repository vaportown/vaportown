// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const editorialGuide = `A pull request can tell you when a feature landed. The person who asked for it might have wanted something larger. We keep [a record of what changed](/buildlog) and [a manifesto about the design](/vision) so you can compare the two.

Suppose someone asks for a session they can pick up from any phone. A test on an iPhone simulator belongs in the buildlog. A promise that anyone can download the app needs a release.

## Check the public files

From a checkout of [the website](https://github.com/vaportown/vaportown) with Node.js 24 and the project dependencies installed, run these checks. They read the published records without starting a Mission or opening a session transcript.

\`\`\`sh
npm run buildlog:check
npm run vision:check
\`\`\`

Look for \`buildlog:check OK\` and \`vision:check OK\`. The first check accounts for the indexed commits. The second follows references between prompts, sources, and proposals. Both compare generated files with their inputs. A passing check cannot tell you whether a sentence overstates a release.

Try changing one sentence in \`apps/web/public/vision.md\` in a disposable checkout. Run \`npm run vision:check\` again. It should report that the Markdown differs. Run \`npm run vision:build\` to regenerate the public copies, then repeat the check. To keep a change, edit the source under \`vision/\` first.

## When a project gives this work to agents

The [example briefs](/vision#substrate) use separate Missions. One listens for \`buildlog.refresh\`. It groups commits and compares merge times with the work recorded in each turn. The other listens for \`vision.refresh\`. It checks a proposed interpretation against the founder’s words and the project sources.

When two readings would lead to different promises, an agent working on a Mission can ask the owner in Forum. During a Mission pass, \`vapor ask --forum\` sends a question to that Mission’s Forum. Keep the question ID so the next pass can find the answer. A reply settles what the author meant. Check release evidence separately.

Run this example only if you want to send the question.

\`\`\`sh
vapor ask --forum "Did you mean any phone or the iPhone in the test?"
\`\`\`

## Inspect a configured host

If you maintain this site, check the selected host and the two Mission IDs before changing them. You need the Vapor CLI and access to the local service for this step.

\`\`\`sh
npm run missions:editorial -- status
\`\`\`

An \`unregistered\` row means the script didn’t find that ID in the list it read. Check the host and the full Mission list before creating anything. The setup script creates both briefs or updates matching IDs. Signaling an event can start a pass that uses fuel and reads local project data.

Read the [buildlog procedure](https://github.com/vaportown/vaportown/blob/main/buildlog/EDITORIAL.md) and [manifesto procedure](https://github.com/vaportown/vaportown/blob/main/vision/EDITORIAL.md) before granting access. The public checks above work without registering either Mission.`;
