---
path: /browser
title: Vapor Browser
description: A Mac browser for your coding agents. You sign in to a site once, your agents work in it, and they hand you the window when it asks for a code.
styles: @media (max-width: 620px) { .prose pre { white-space: pre-wrap; } } @media (max-width: 360px) { .prose pre { font-size: 11.5px; padding: 12px 10px; } }
---
# Let your agents use the sites you sign in to

Vapor Browser is a Mac browser for coding agents, separate from your own. You sign in to a site once, and your agents work there. When it asks for a password or a code, they hand you the window.

It works with Claude Code, Codex, Antigravity, OpenCode, and any agent that can run a command. Vapor works without it. If you have both, Vapor uses it to renew your Claude sign-ins before they expire.

## Install it on your Mac {#install}

```sh
brew install --cask vaportown/tap/vapor-browser
```

You need macOS 14 or later on Apple silicon. Without Homebrew, follow the [install script instructions](https://github.com/vaportown/vapor-browser#install). The script also sets up agents unless you pass `--no-agent-rules`. The app updates itself while it’s idle.

## Try a handoff {#example}

Open a public page in a temporary tab. This command uses the tab ID that Browser returns.

```sh
tab=$(vapor-browser open https://example.com --ephemeral |
  plutil -extract tabId raw -o - -) &&
  vapor-browser show "$tab" --wait --message "Check the page"
```

Look for **Example Domain** in the window on your Mac. Choose **Return to agent** to finish the command. This page needs no sign-in.

When a session in Vapor needs a step in Browser, choose **Open browser** under [Needs you](/docs#answers). This brings the window forward on the Mac running Browser, even when you’re reading Vapor through Rex on another device. The request stays until you finish or cancel.

With two requests open, check the profile and site at the bottom of the window before typing. For a sign-in, choose **Return to agent** when you’re done. If the agent asks which part of a page you mean, click the element, review the selection, and choose **Send selection**. Press Esc to cancel.

## Share a sign-in {#profile}

Use a named profile for a site you trust. Replace the address below with your site, sign in, and choose **Return to agent**.

```sh
vapor-browser login work https://console.example.com
```

Agents that open a tab with `--profile work` share that sign-in. Choose a different profile for another account. Other programs on your Mac can use these sign-ins too.

Preview the skill and rules Browser can add for Claude Code, Codex, and Antigravity.

```sh
vapor-browser setup-agents --dry-run
```

Run `vapor-browser setup-agents` to apply them. Use `vapor-browser setup-agents --uninstall` to remove the rules and unedited skills.

## What Vapor Browser can’t do {#limits}

- **Run Chrome-only sites or Chrome extensions.** It uses WebKit, the engine of Safari. For those, use Playwright or Chrome.
- **Sign in to Google everywhere.** Google can refuse a browser like this one.
- **Use a hardware security key** or a passkey from iCloud Keychain.
- **Stop a page from misleading your agent.** Give each profile only the access that the work needs.

## Find the rest in the repository {#more}

The [repository](https://github.com/vaportown/vapor-browser) has every command, the MCP setup, and ready-made actions for common sites. The [privacy page](/privacy) lists what the app reports, and how to turn that off.
