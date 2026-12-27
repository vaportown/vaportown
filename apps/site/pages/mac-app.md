---
path: /docs/mac-app
title: Set up Vapor for Mac
description: Install Vapor on an Apple silicon Mac, start a coding session in Rex, and move your draft between the menu bar and a window.
listed: false
---
# Set up Vapor for Mac

You need a Mac with Apple silicon and macOS 15 or later. On the [Vapor homepage](https://vapor.town/#install), choose **Download for Mac**.

## Open Vapor from Applications {#mac-app}

1. Open the disk image and drag Vapor to Applications.
2. Open Vapor from Applications so its service can start at login.
3. If Vapor asks for Rex, choose **Install Rex**. Rex opens your agents in terminal panes.

## Start a session {#session}

<span id="gone"></span>Choose a coding client and add a login. Review [what Vapor does automatically](/docs#automatic), then press Enter on **Keep these**.

[Choose your project](/docs#prompt) and type a question such as “How do I run one test in this project?” Press Enter to start the session.

## Work from the menu bar {#window}

Click Vapor in the menu bar. Press Cmd+Return to move your draft to a window. Press it again to move back. [Try both views](https://vapor.town/#mac-preview).

## Check for updates {#updates}

<span id="stay"></span><span id="back"></span>Open **More options** and choose **Check for updates…**. The Mac app updates its service at the same time. You can turn off **Automatic updates** in the same menu.

## Check the Vapor Browser command {#browser}

<span id="export"></span>If you use `vapor-browser`, check its location in Terminal before moving `Vapor.app`. Moving the app can break a link to a command inside it.

```sh
readlink "$(command -v vapor-browser)"
```

If the path includes `Vapor.app`, [install Vapor Browser separately](/browser#install) before moving the app.
