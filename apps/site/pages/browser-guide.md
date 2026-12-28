---
path: /docs/vapor-browser
title: Set up Vapor Browser for agent automation on Mac
description: Connect a coding agent to Vapor Browser on an Apple silicon Mac, test a handoff in a temporary tab, and choose a profile for signed-in sites.
schema: TechArticle
---
# Connect an agent to Vapor Browser

Use [Vapor Browser](/browser) to automate a website in a separate WebKit profile on your Mac. When the site needs your sign-in, you can take over the same tab and return it to your agent.

## Connect on your Mac {#connect}

Browser is a separate app. You can use it with or without [Vapor](/docs#install).

1. [Download Vapor Browser](/browser#install) on an Apple silicon Mac running macOS 14 or later.
2. Unzip the download, drag VaporBrowser to Applications, and open it.
3. Choose **Connect agents** in the sidebar and review the request. Skip this step if the background service is connected.

While connected, local programs can use sign-ins in agent profiles. Choose a separate profile for each sign-in you want to keep apart.

## Test a handoff {#handoff}

Ask your agent to try a public page on the Mac running Browser.

```text prompt
Use Vapor Browser in Applications to open example.com in a temporary tab. Show me the page, wait for me to return it, then tell me the heading.
```

Choose **Return to agent**. The agent should report **Example Domain**. This first test needs no sign-in. If you cancel the handoff instead, tell the agent whether to try again.

In [Vapor](/docs#answers), choose **Open browser** under **Needs you** to bring a waiting tab forward. To identify a control when the agent asks, select it, review the selection, and choose **Send selection**.

## Choose a profile {#profiles}

Use a temporary tab for a one-time read. For a site you visit repeatedly, ask the agent to open it in a named profile such as work. Check the profile, site, and user name before you sign in. Tabs in that profile share site data.

A site may refuse WebKit sign-in. Use a supported browser if the site requires a different browser or an extension. [Watch a handoff with sample data](/browser#example).

If two agents need different roles on one site, [test which tabs share data](/blog/browser-profiles-for-coding-agents) before you sign in.

## Use the CLI or MCP {#commands}

If the command-line tool is on your path, inspect the instructions available to agents.

```sh
vapor-browser skill
```

Use the [command reference](https://github.com/vaportown/vapor-browser#commands) for terminal automation. For a client that uses the Model Context Protocol (MCP), follow the [connection instructions](https://github.com/vaportown/vapor-browser#connect-an-agent) for that client.

## Click a point on a chart {#pointer}

On some charts, moving over a point selects it. Clicking opens its details. With `--pointer`, [Vapor Browser 0.16.0](https://github.com/vaportown/vapor-browser/releases/tag/v0.16.0) sends both events inside the tab without moving your Mac’s cursor.

If you already clicked, continue only if you can confirm that the click had no effect. Choose one method.

Replace `tab_1` with your tab ID.

**Button on the chart.** Take a fresh snapshot.

```sh
vapor-browser snapshot tab_1
```

Use the button’s reference and the snapshot number (epoch) to click its center. This example assumes `@e1` at epoch 3.

```sh
vapor-browser click tab_1 @e1 --epoch 3 --pointer
```

**Canvas without a reference.** Use coordinates measured in CSS pixels from the upper left of the visible page.

```sh
vapor-browser click tab_1 --xy 42 26 --pointer
```

**MCP.** To select the same point with `browser_click`, pass these arguments.

```json
{
  "tabId": "tab_1",
  "x": 42,
  "y": 26,
  "pointer": true
}
```

If Vapor Browser detects a click from the page during the sequence, it stops and reports an unknown outcome. Check the page before continuing.

The page receives untrusted events. Take over the tab for verification, CSS `:hover`, or a control that requires trusted input.
