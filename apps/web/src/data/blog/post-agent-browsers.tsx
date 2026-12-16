// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { ProfileExperiment } from "../../components/blog/BrowserFigures";
import { INSTALL, LOCAL_BIN_PATH } from "../product";
import archive from "../browser-archive.json";
import { checkBrowserHandoff } from "../browser-handoff";
import { essay } from "./essay";
import { BROWSER_ARTICLE } from "./manifest";

// claim[browser.archive]
const unpacked = (archive.unpackedBytes / 1_000_000).toFixed(1);

const opening = `Three agents are checking a change to your staging site. One opens the release page. Another checks the account settings. The third needs to see what happens when someone opens a shared link before signing in.

Give the first two agents separate tabs in a profile signed in to staging. Give the third a fresh profile. If you put all three in the first profile, the shared link might work only because the visitor was already signed in. That would hide the bug you wanted to catch.`;

export const POST_AGENT_BROWSERS = essay(BROWSER_ARTICLE, "2026-12-16", opening, [
  {
    id: "the-multi-agent-browser-dilemma",
    label: "Choose who shares a sign-in",
    note: {
      term: "Profile",
      anchor: "A tab holds the page you’re looking at. A profile holds website data that several tabs can use.",
      text: "On a Mac, Vapor Browser uses named WebKit data stores. A session can move to another subscription and use the same profile on that host.",
    },
    body: `On an Apple silicon Mac running macOS 14 or later, [install Vapor Browser](/browser) or use the copy in the Mac app. Replace the example origin with your staging site. Use a test identity in the staging profile. Open the visitor tab with \`--ephemeral\` to start with a temporary data store.

\`\`\`sh
${INSTALL.browser} &&
${LOCAL_BIN_PATH} &&
vapor-browser login staging https://staging.example.com --message "Sign in to staging and choose Return to agent."
\`\`\`

Check the profile name and the address in the window. Sign in, complete any second factor, and choose **Return to agent**. Continue only if the result reports \`done\` and you’ve confirmed the signed-in identity. Each agent can then open its own tab.

\`\`\`sh
vapor-browser open https://staging.example.com/releases --profile staging
vapor-browser open https://staging.example.com/settings --profile staging
vapor-browser open https://staging.example.com/shared/demo --ephemeral
\`\`\`

Ask each agent to report the URL and whether it sees a sign-in prompt. If one signs out of staging, the other tab can lose access. If two agents edit the same setting, tabs alone cannot prevent one edit from overwriting the other.

A profile separates website data. An agent that can control the browser may be able to select another profile. Only give the tool to a process you trust with that access.

Suppose the shared link should show a visitor the build number and keep the release notes private. Change the policy below. Which result could you trust if all three agents used the staging profile?`,
    figure: ProfileExperiment,
  },
  {
    id: "six-agent-browser-architectures",
    label: "Choose what the agent can observe",
    note: {
      term: "Snapshot",
      anchor: "For a release check, the agent needs to tell you which version appeared. A text snapshot can be enough.",
      text: "Page text can tell you the version number. It won’t tell you whether a banner covers the button underneath it.",
    },
    body: `For a broken popup, the agent might also need a screenshot or the network request that failed.

Choose a tool by the observation you need. You can find a bug in a shared browser, preserve it in a scripted test, and reproduce it on a separate machine.

| Approach | Example | Better than Vapor at |
| --- | --- | --- |
| Isolated test contexts | [Playwright](https://playwright.dev/docs/browser-contexts) | Running the same signed-out test across browser engines in CI |
| Browser tools for a coding client | [Playwright MCP](https://github.com/microsoft/playwright-mcp) | Giving the client a choice of browser engines and an isolated session |
| Test isolation | [Cypress](https://docs.cypress.io/app/core-concepts/test-isolation) | Resetting browser state between end-to-end tests in a Cypress suite |
| Remote WebDriver | [Selenium Grid](https://www.selenium.dev/documentation/grid/) | Distributing an established WebDriver suite across machines and browsers |
| Command-line browser | [agent-browser](https://github.com/vercel-labs/agent-browser) | Running a browser automation CLI on a Linux host |
| Debugging protocol | [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) | Investigating a Chrome performance trace |
| Browser agent | [Browser Use](https://github.com/browser-use/browser-use) | Giving a separate agent the whole browsing job |
| A script with one ambiguous step | [Stagehand](https://docs.stagehand.dev/) | Describing a changing control in words inside a browser program |
| Remote browsers | [Browserbase](https://www.browserbase.com/) | Provisioning browser sessions away from the developer’s machine |
| Screen interaction | [Computer use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool) | Working with controls that have no accessible DOM element |

For the three checks in our example, the first two benefit from a shared local sign-in. For the third, we would also write a Playwright test with a fresh context so every future change runs the signed-out case.

If the check only needs text, you could also try a headless engine such as [Lightpanda](https://github.com/lightpanda-io/browser). To reproduce a layout bug, run the check in the browser your visitors use.`,
  },
  {
    id: "benchmarking-a-staging-verification-loop",
    label: "Reproduce the failure with two browser contexts",
    note: {
      term: "Starting state",
      anchor: "Before timing anything, write down the state each run must start in.",
      text: "If one run starts signed in and another starts at the login page, only the second includes time spent signing in.",
    },
    body: `A browser context in Playwright can hold a separate set of cookies. The [sample program](/examples/browser-profiles.mjs) creates two contexts in Chromium. Two tabs share a synthetic membership cookie. A third opens the same link without it. The program supplies the responses itself, so you can run it without a staging server.

Inspect the file and save it as \`browser-profiles.mjs\` in an empty directory. With Node.js 20 or later and npm installed, run the following.

\`\`\`sh
npm install --save-exact playwright-core@1.65.1
npx playwright-core install chromium
node browser-profiles.mjs
\`\`\`

Each row shows the site policy, the signed-in response, and the visitor response.

\`\`\`text
restricted | Build 42, private notes | Sign in
preview | Build 42, private notes | Build 42
leak | Build 42, private notes | Build 42, private notes
\`\`\`

The middle column never changes. Even a perfect check of the signed-in page would miss both bugs. Checking for the words “Build 42” in the last column catches the first bug and misses the third row. The example asserts the full visitor response. It then clears the shared cookie and checks that both team tabs lose access on their next request.

You can also compare setup costs. Measure a cold install separately from the time to navigate three tabs in a running browser. The [${archive.version} archive](https://github.com/vaportown/vapor-browser/releases/tag/v${archive.version}) contains ${unpacked} MB unpacked, counting one million bytes per MB. It uses the WebKit engine installed with macOS. That figure measures files on disk. It tells you little about memory use or the number of tokens sent to an agent.`,
  },
  {
    id: "inside-vapor-browser",
    label: "Handle a page that changes before the click",
    note: {
      term: "Epoch",
      anchor: "Suppose the release tab refreshes while an agent is reading the list. Its next click refers to a version of the page that may have passed.",
      text: "An epoch is a version number for a snapshot. Supply it with the element reference so the browser can reject an action against an older snapshot.",
    },
    body: `Substitute the tab ID returned by the first open command. Suppose the snapshot shows a **View build** button at \`@e7\` and reports epoch 1. Check the button label and build number before clicking.

\`\`\`sh
vapor-browser snapshot tab_1
vapor-browser click tab_1 @e7 --epoch 1
\`\`\`

If another snapshot advanced the tab to epoch 2, the [session code](https://github.com/vaportown/vapor-browser/blob/v${archive.version}/Sources/VaporBrowserCore/SessionState.swift) can refuse the older reference. Read the page again. Locate the intended build and use the reference and epoch from that result. Changing only the number would assume the button kept its meaning.

A version check catches a stale reference. It cannot tell whether the build belongs to the right customer or whether you intended to publish it. Leave decisions like publishing with the person responsible for the release.

For a second sign-in prompt, ask the person to take over the tab. Cancel can return exit code zero, so the example checks for \`done\` before reading the page. Confirm the site and signed-in identity in the snapshot before acting. The [handoff commands](https://github.com/vaportown/vapor-browser/blob/v${archive.version}/README.md) also let a session request help and check the response later.

\`\`\`sh
(
${checkBrowserHandoff('vapor-browser show tab_1 --wait --message "Sign in to staging, then choose Return to agent."')}
  vapor-browser snapshot tab_1
)
\`\`\``,
  },
  {
    id: "where-vapor-browser-stops",
    label: "Decide what belongs in the build",
    note: {
      term: "Test setup",
      anchor: "A developer can use the shared profile to find a failure quickly. For the test that will run on every pull request, specify the setup it needs.",
      text: "A release job that depends on your Mac being awake and signed in will be hard for another developer to reproduce.",
    },
    body: `Include the steps to create the shared link. A saved URL that expires overnight can turn a passing check into a failure before anyone changes the code.

For the original change, keep two results. Save the version the signed-in user could see. Then save a test that starts without cookies, opens the shared link, and checks exactly what a visitor can see. The second result is the one that catches a private page accidentally exposed by the next change.

Add a negative assertion for the notes to the check for the build number. On a live site, inspect the response as well as the rendered text. A server that sends the notes and hides them with CSS has already given them to the visitor.

For the trade-offs between a reusable local profile and a test setup you can run in CI, see [Vapor Browser and Playwright MCP](/compare/vapor-browser-vs-playwright-mcp).`,
  },
]);
