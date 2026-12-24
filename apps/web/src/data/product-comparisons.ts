// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Each product has one decision to explain. Keep the page, the version
// without scripts, and the downloadable Markdown on the same examples.
export const PRODUCT_COMPARISONS = {
  "/download": {
    heading: "Compare Mac and iPhone apps",
    questions: [
      {
        question: "When is CodexBar enough?",
        // claim[clients.codexbar]
        answer: "Use CodexBar to check usage and reset times in the Mac menu bar. Vapor also lets you send a prompt and open the session that needs a reply.",
        source: "CodexBar features",
        url: "https://github.com/steipete/CodexBar",
      },
      {
        question: "Can I use Claude Code on my iPhone?",
        // claim[clients.remote]
        answer: "Yes. Claude Code Remote Control connects your phone to a Claude session running on your computer. With Vapor Pro, the iPhone test build shows sessions from multiple providers on your paired computer.",
        source: "Claude Code Remote Control",
        url: "https://code.claude.com/docs/en/remote-control",
      },
    ],
    link: "Compare Claude Code apps",
    href: "/compare/claude-code-ui-wrappers-vs-vapor",
  },
  "/harness": {
    heading: "Compare ways to keep working",
    questions: [
      {
        question: "What if I reach a Claude Code usage limit?",
        // claim[cli.rotation]
        answer: "With one subscription, you can wait for the limit to reset. With another eligible subscription, Vapor can start a new session in the same pane and pass along recent context.",
        source: "Claude Code usage limits",
        url: "https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan",
      },
      {
        question: "Can I pick up a Codex session myself?",
        // claim[cli.handoff]
        answer: "Yes. Use codex resume to reopen a saved conversation. Vapor can hand work to a new session when you reach a limit.",
        source: "Codex CLI features",
        url: "https://developers.openai.com/codex/cli/features",
      },
    ],
    link: "Compare Vapor and API gateways",
    href: "/compare/local-subscription-routing-vs-api-gateways",
  },
  "/browser": {
    heading: "Compare browser profiles",
    questions: [
      {
        question: "Why use Vapor Browser instead of a Chrome profile?",
        // claim[browser.commands]
        answer: "A Chrome profile keeps your work and personal browsing separate. Vapor Browser gives agents a separate WebKit profile on your Mac. You can take over a tab, sign in, and hand it back.",
        source: "Chrome profiles",
        url: "https://support.google.com/chrome/answer/2364824?hl=en",
      },
      {
        question: "When should I use Playwright MCP?",
        // claim[clients.playwright-profiles]
        answer: "Playwright MCP can keep a profile or start fresh for each checkout test. Use a named Vapor Browser profile when you want to take over a tab and hand it back.",
        source: "Playwright MCP profiles",
        url: "https://github.com/microsoft/playwright-mcp#user-profile",
      },
    ],
    link: "Compare Vapor Browser and Playwright MCP",
    href: "/compare/vapor-browser-vs-playwright-mcp",
  },
} as const;

export type ProductPath = keyof typeof PRODUCT_COMPARISONS;

export function comparisonMarkdown(path: ProductPath, origin: string) {
  const { heading, questions, link, href } = PRODUCT_COMPARISONS[path];
  return [
    "## " + heading, "",
    ...questions.flatMap(({ question, answer, source, url }) => [
      "### " + question, "", answer + " [" + source + "](" + url + ")", "",
    ]),
    "[" + link + "](" + origin + href + ")", "",
  ];
}
