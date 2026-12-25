---
path: /browser
title: Vapor Browser
description: A Mac browser for your coding agents. You sign in to a site once, your agents work in it, and they hand you the window when it asks for a code.
styles: .prose p code { white-space: nowrap; } @media (max-width: 620px) { .prose pre { white-space: pre-wrap; } } @media (max-width: 360px) { .prose pre { font-size: 11.5px; padding: 12px 10px; } }
---
# Let your agents use the sites you sign in to

Vapor Browser is a Mac browser for coding agents, separate from your own. You sign in to a site once, and your agents work there. When it asks for a password or a code, they hand you the window.

It works with Claude Code, Codex, Antigravity, OpenCode, and any agent that can run a command. Vapor works without it. If you have both, Vapor uses it to renew your Claude sign-ins before they expire.

## Install it on your Mac {#install}

```sh
brew install --cask vaportown/tap/vapor-browser
```

You need macOS 14 or later on Apple silicon. Without Homebrew, use the [install script](https://github.com/vaportown/vapor-browser#install). The app updates itself while it’s idle.

Then teach your agents to use it:

```sh
vapor-browser setup-agents
```

This adds a skill and a few rules to the settings of the agents it finds. Add `--dry-run` to see the changes first.

## Sign in once for every agent {#example}

Give the sign-in a name, such as `work`:

```sh
vapor-browser login work https://example.com
```

A window opens on that site. Sign in, and then choose **Return to agent**. The command prints:

```text
{
  "status" : "done",
  "tabId" : "tab_1",
  "title" : "Deployments",
  "url" : "https:\/\/example.com\/"
}
```

Agents that open a tab with `--profile work` share this sign-in. Another name keeps another sign-in apart. If the site asks for a code later, the agent shows you its tab with a message and waits.

## What Vapor Browser can’t do {#limits}

- **Run Chrome-only sites or Chrome extensions.** It uses WebKit, the engine of Safari. For those, use Playwright or Chrome.
- **Sign in to Google everywhere.** Google can refuse a browser like this one.
- **Use a hardware security key** or a passkey from iCloud Keychain.
- **Stop a page from misleading your agent.** Give each profile only the access that the work needs. Other programs on your Mac can use its sign-ins too.

## Find the rest in the repository {#more}

The [repository](https://github.com/vaportown/vapor-browser) has every command, the MCP setup, and ready-made actions for common sites. The [privacy page](/privacy) lists what the app reports, and how to turn that off.
