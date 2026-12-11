// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const editorialGuide = `High-velocity agentic projects outgrow hand-edited changelogs and static launch manifestos within days. Vapor maintains both [\`vapor.town/buildlog\`](/buildlog) and [\`vapor.town/vision\`](/vision) as standing \`taste\`-class Missions on \`vapord\`.

## How the two Missions divide the chronicle

1. **\`vaportown-buildlog\` (\`--event buildlog.refresh\`)** advances per-repository Git watermarks, verifies exact-SHA GitHub merge receipts, reconciles cent-denominated Vapor Trail Fuel ledgers, chunks unsummarized commits into waves, and enforces 100% commit coverage via \`npm run buildlog:check\`.
2. **\`vaportown-vision\` (\`--event vision.refresh\`)** advances 40-character SHA watermarks across \`vapor-spec\` and sibling architecture docs, scans local transcripts for candidate founder vision prompts without auto-publishing raw logs, distills how the agents interpret new philosophical notes into \`vision/\`, and enforces cross-reference and \`STYLE.md\` checks via \`npm run vision:check\`.
3. **Human judgment in Vapor Forum:** When a multi-repo wave or philosophical shift introduces a genuine fork, the pass posts a question in Vapor Forum (\`vapor ask --forum\`) and checkpoints on that question ID before publishing.

## Provision and wake on your host

\`\`\`sh
npm run missions:editorial -- setup
npm run missions:editorial -- status

vapor mission signal vaportown-buildlog buildlog.refresh wave-20261211
vapor mission signal vaportown-vision vision.refresh spec-20261211
\`\`\`

Inspect the compiled outputs at [\`/buildlog\`](/buildlog) ([\`/buildlog.md\`](/buildlog.md)) and [\`/vision\`](/vision) ([\`/vision.md\`](/vision.md)), or read the full editorial playbooks in [\`buildlog/EDITORIAL.md\`](https://github.com/vaportown/vaportown/blob/main/buildlog/EDITORIAL.md) and [\`vision/EDITORIAL.md\`](https://github.com/vaportown/vaportown/blob/main/vision/EDITORIAL.md).`;
