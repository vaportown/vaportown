// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { DocPage } from "@vaportown/contracts";
import { OPENCODE_GUIDE } from "./doc-nav";
import { OPENCODE, OPENCODE_CLI_VERSION, REPOS } from "./product";

export const OPENCODE_DOC: DocPage = {
  ...OPENCODE_GUIDE,
  eyebrow: "OpenCode",
  sections: [
    {
      id: "choose-a-source",
      heading: "Where should the model run?",
      paragraphs: [
        `On macOS or Linux, open your project folder in a separate terminal and run \`vapor opencode\`. Type \`l\` and press Enter for [Ollama](${OPENCODE_GUIDE.path}#ollama). Press Enter on a blank line for [OpenRouter](${OPENCODE_GUIDE.path}#openrouter). Type \`q\` and press Enter to cancel.`,
        "OpenCode runs outside the subscription pool. You approve tools in OpenCode. Vapor won’t switch subscriptions or send automatic follow-up prompts.",
        `On Windows, use [OpenCode’s Windows build](https://opencode.ai/docs/). You can also [start OpenCode directly](${OPENCODE_GUIDE.path}#when-to-pair-opencode-with-native-clis) to keep your own provider or plugins.`,
      ],
      table: {
        headers: ["Choose", "Where prompts go", "Who pays"],
        rows: [
          ["Ollama", "A model installed on this computer", "You supply the hardware. No OpenRouter charges."],
          ["OpenRouter", "OpenRouter and the selected model hosts", "OpenRouter charges you per request. Providers can also bill you for linked keys."],
        ],
      },
    },
    {
      id: "check-setup",
      heading: "Check your installation",
      paragraphs: [
        `These commands use [Vapor CLI ${OPENCODE_CLI_VERSION}](${REPOS.vapor}/releases/tag/v${OPENCODE_CLI_VERSION}) on macOS or Linux with an ARM64 or x86-64 processor. If \`vapor --version\` shows an older release or the command is missing, use the [CLI installer](/harness#install).`,
        "When you see OpenCode during setup or on Vapor’s Pool screen, press `o` to open the chooser. Cancel or return from a setup error to keep your draft. Starting OpenCode closes the workspace. On older releases, save your draft before opening the chooser.",
        "The status command reads local settings. It doesn’t check your OpenRouter balance or list Ollama models. If `installed` is `false`, run `vapor opencode install` and check again for `true`.",
        "The `openrouter` field can stay `disconnected` for local work. A value of `saved` means this computer has a sign-in on file. It can expire.",
        `If \`busy\` is true, wait for sign-in, checkout or the request to finish and check again. If \`review_required\` is still true, [check the charge](${OPENCODE_GUIDE.path}#budget) before trying OpenRouter again. You can still choose Ollama.`,
        `When building an app, [check the terminal request](${REPOS.vapor}/blob/v${OPENCODE_CLI_VERSION}/docs/opencode.md#check-a-terminal-request-from-a-local-app). A \`requested\` reply means the terminal reached the project folder. You still decide whether to start. If you get \`unconfirmed\`, look for an open terminal before trying again.`,
      ],
      codeBlocks: [{ title: "Check setup without opening a session", lang: "bash", code: OPENCODE.status }],
      setup: [{
        title: "Ask your agent to check OpenCode",
        prompt: `Check the operating system. Continue only on macOS or Linux. Run \`vapor --version\` and \`${OPENCODE.status}\`. Tell me whether Vapor has its verified OpenCode client. If it’s missing, ask before running \`vapor opencode install\`, then check again. Leave sign-in, payment and starting a session to me.`,
      }],
    },
    {
      id: "ollama",
      heading: "Run OpenCode with a local Ollama model",
      paragraphs: [
        "Start [Ollama](https://docs.ollama.com/) on this computer. Run `ollama list` to check your installed models, then choose one in Vapor. Check the model and folder before confirming.",
        "If Vapor finds no local models, install one that supports text completion, tools and at least 16,384 context tokens. Run `vapor opencode --local` again.",
        "If you see “Choose another local model?” type `y` and press Enter to pick again. If you named a model on the command line, Vapor stops when that model can’t run. A local session never falls back to OpenRouter.",
        "Ollama can load a smaller context than the model supports. If your prompt is too long, run `ollama ps` to check the active context. Start a shorter conversation or increase the context in Ollama.",
        "Try asking “Which test covers checkout? Give me the file path and leave the files unchanged.” Review each request to read a file.",
      ],
      codeBlocks: [{ title: "Choose an installed model", lang: "bash", code: "vapor opencode --local" }],
    },
    {
      id: "openrouter",
      heading: "Connect OpenCode to OpenRouter",
      paragraphs: [
        `[Compare OpenRouter models](${OPENCODE_GUIDE.path}#benchmarks) before you sign in.`,
        "Run the sign-in command below in your own terminal. For help from an agent, ask it to run `vapor opencode setup`. Vapor can open a separate terminal for you or print the command to run yourself.",
        "Choose a weekly allowance in your terminal and approve sign-in in your browser. Vapor saves the connection in Keychain on macOS. On Linux, you need Secret Service and `secret-tool`.",
        "Check your OpenRouter sign-in and balance before you pay. If you need funds, `vapor opencode credits` opens a private window.",
        "Run `vapor opencode logout` to disconnect this computer. If you entered an OpenRouter API key in OpenCode with Vapor 0.7.76, signing out or upgrading won’t revoke it. When you no longer need that key, remove it in [OpenRouter’s API key settings](https://openrouter.ai/settings/keys).",
        "Auto picks an available model for each request. After sign-in, run `vapor opencode models` in your own terminal to see which IDs Auto can use.",
        "For more choices, run `vapor opencode models --all`. Each eligible ID shows its tool permissions, step limit per prompt, and maximum hold per request. Listing models sends no prompt and reserves no funds.",
        "To use one model, replace `ID` in `vapor opencode --model ID` with an ID from the list. If your model is missing, check your OpenRouter access. Vapor checks your funds before you start. Review the folder, estimated cost, and tool access before confirming.",
      ],
      table: {
        headers: ["Step", "Command"],
        commandColumn: 1,
        rows: [
          ["Sign in to OpenRouter", "vapor opencode login"],
          ["Check credits and spending", "vapor opencode usage"],
          ["List Auto models", "vapor opencode models"],
          ["See eligible IDs and limits", "vapor opencode models --all"],
          ["Review the Auto selection", "vapor opencode --auto"],
        ],
      },
    },
    {
      id: "benchmarks",
      heading: "Compare OpenRouter models",
      paragraphs: [
        "Run the command below before you sign in, or type `v` and press Enter when the OpenRouter menu shows Compare benchmarks. For a list an agent can read, use `vapor opencode benchmarks --json`.",
        "Each Terminal-Bench score belongs to a specific test version and agent. A published run can use a different agent from OpenCode.",
        "After sign-in, preview Auto with a minimum score of 57% by running `vapor opencode --min-terminal-score 57`. Vapor checks each available revision against your minimum and remaining funds. Models without a score can’t qualify. If none qualify, check availability with `vapor opencode models`.",
      ],
      codeBlocks: [{ title: "Read the bundled results", lang: "bash", code: "vapor opencode benchmarks" }],
    },
    {
      id: "budget",
      heading: "Check spending after a request",
      paragraphs: [
        "Run `vapor opencode budget 5` to set a $5 weekly allowance on this computer. It resets Monday at 00:00 UTC. Use `vapor opencode budget off` to remove it.",
        "Vapor reserves an estimate before each request. The final charge can exceed the estimate. Tool replies can trigger more paid requests. Vapor counts costs OpenRouter reports, including charges to linked provider keys.",
        "After an interruption or an unexpected charge, run `vapor opencode usage` to refresh pending receipts. Check the request and price in your [OpenRouter activity](https://openrouter.ai/activity).",
        "If Vapor still asks for a review, run `vapor opencode resolve`. It makes no payment. Adding credits won’t clear either of these two warnings.",
      ],
      bullets: [
        "If the receipt is missing, resolving counts the full reservation toward the week the request began. Confirm only after checking the request.",
        "If the charge exceeded the estimate, Vapor asks whether to resume. Review the actual charge before you confirm.",
      ],
    },
    {
      id: "tool-approvals",
      heading: "Which tools can the model use?",
      paragraphs: [
        "Check the tool permissions before starting. Local models below 32 billion parameters or with an unknown size get read-only tools and up to two model steps per prompt. So do OpenRouter models outside the Auto list.",
        "Other models get up to eight steps and can request edits, shell commands and web access. An approved command runs with your permissions. Tools can reach the network even when the model runs locally.",
      ],
    },
    {
      id: "when-to-pair-opencode-with-native-clis",
      heading: "Use your own OpenCode setup",
      paragraphs: [
        "Run `opencode` directly to use your own configuration. Check the provider you connected in OpenCode. [OpenCode](https://opencode.ai/docs/providers/) can connect to a ChatGPT plan, an API provider, or a local Claude Code installation through Claude Agent. Check the billing method for that session. For an API key, confirm the rate for the selected model.",
        "[Oh My OpenAgent](https://github.com/code-yeongyu/oh-my-openagent), also known as oh-my-opencode, adds orchestration to OpenCode. Review its model assignments and [plugin configuration](https://opencode.ai/docs/plugins/) before installing it. A subtask may use a different model from the conversation you see.",
        "For a subscription [handoff](/docs/in-place-rotation), start Claude Code, Codex or Antigravity through Vapor. An OpenCode conversation stays in OpenCode. [Above the harness](/blog/above-the-harness) compares ways to run agents.",
      ],
      codeBlocks: [
        {
          title: "Check both installations",
          lang: "bash",
          code: `command -v opencode
vapor harness status`,
        },
      ],
    },
    {
      id: "shared-agents-md-and-skills",
      heading: "Share instructions and hand over work",
      paragraphs: [
        "Put the test command in [the project’s AGENTS.md](/docs/portable-agents-md-and-claude-md) and check the directory each client opened. OpenCode can discover [skills](https://opencode.ai/docs/skills/) from multiple locations. Check for duplicate names before copying a skill.",
        "Suppose OpenCode wrote a failing test and you want Codex to finish it. Stop the first editor. Inspect staged, unstaged, and untracked files. Tell the next session which test fails and what it should do. Files on disk carry over. The other client’s transcript and approvals stay with that client.",
      ],
      codeBlocks: [
        {
          title: "Inspect the handoff and start Codex in the same checkout",
          lang: "bash",
          code: `git status --short
git diff --stat
git diff --cached --stat
vapor codex`,
        },
      ],
    },
    {
      id: "shared-webkit-profiles",
      heading: "Connect a standalone OpenCode client to Vapor Browser",
      paragraphs: [
        "If your goal is to check a signed-in page, you can use [Vapor Browser](/docs/vapor-browser) from a terminal or connect it through MCP independently of the session router. Start with the CLI. Choose a separate profile for the task and use a test sign-in.",
        "The second command prints a configuration snippet. Review the process it starts and merge only the server entry you want into the configuration for the project. Confirm the selected profile and tab before authorizing a change.",
      ],
      codeBlocks: [
        {
          title: "Inspect the service and print OpenCode configuration",
          lang: "bash",
          code: `vapor-browser health
vapor-browser mcp-config --agent opencode`,
        },
      ],
    },
  ],
};
