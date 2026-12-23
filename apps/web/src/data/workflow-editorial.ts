// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const editorialGuide = `A pull request can tell you when a feature landed. The person who asked for it might have wanted something larger. Compare what shipped with the original request and linked sources before publishing.

Suppose someone asks for a session they can pick up from any phone. A test on an iPhone simulator belongs in an internal test note. A promise that anyone can download the app needs a release.

## Check the public files

From a checkout of [the website](https://github.com/vaportown/vaportown) with Node.js 24 and the project dependencies installed, run this check. It reads the published News records without starting a Mission or opening a session transcript.

\`\`\`sh
npm run news:check
\`\`\`

Look for \`news:check OK\`. The check verifies that the generated News data, feeds, and Markdown match their source records. A passing check cannot tell you whether a sentence overstates a release.

Try changing one sentence in \`apps/web/public/news.md\` in a disposable checkout. Run \`npm run news:check\` again. It should report that the Markdown differs. Run \`npm run news:build\` to regenerate the public copies, then repeat the check.

## When a project gives this work to agents

The [News Mission](https://github.com/vaportown/vaportown/blob/main/news/mission.json) runs once a day at 23:45 UTC to maintain [News](/news). It collects developer stories, verifies primary sources, and checks every generated feed before opening a pull request.

When two readings would lead to different promises, an agent working on a Mission can ask the owner in Forum. During a Mission pass, \`vapor ask --forum\` sends a question to that Mission’s Forum. Keep the question ID so the next pass can find the answer. A reply settles what the author meant. Check release evidence separately.

Run this example only if you want to send the question.

\`\`\`sh
vapor ask --forum "Did you mean any phone or the iPhone in the test?"
\`\`\`

## Inspect a configured host

If you maintain this site, check the selected host and Mission ID before changing it. You need the Vapor CLI and access to the local service for this step.

\`\`\`sh
npm run missions:editorial -- status
\`\`\`

An \`unregistered\` row means the script didn’t find that ID in the list it read. Check the host and the full Mission list before creating anything. The setup script creates the brief or updates the matching ID. Signaling an event can start a pass that uses fuel and reads local project data.

Read the [News procedure](https://github.com/vaportown/vaportown/blob/main/news/EDITORIAL.md) before granting access. The public check above works without registering the Mission.`;
