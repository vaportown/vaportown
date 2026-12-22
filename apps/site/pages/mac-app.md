---
path: /docs/mac-app
title: The Mac and iPhone apps
description: The Vapor apps for Mac and iPhone are paused. Their last release stays available, and Vapor runs in the terminal. Here is how to move.
listed: false
---
# The Mac and iPhone apps

We paused both apps. The last Mac release stays [on GitHub](https://github.com/vaportown/vapor-mac/releases/latest), and it gets no more updates. Vapor runs in your terminal, in [Rex](https://www.superlogical.com/rex), and gets every update there.

Your sessions, missions, logins, and history belong to the `vapor` command and its background service. They are already there when you open Vapor in a terminal.

## Move from the Mac app

1. If you don’t have the `vapor` command, run the install script.

   ```sh
   curl -fsSL https://vapor.town/install.sh | sh
   ```

2. Open a pane in Rex and start Vapor. The [docs](/docs) show the screen and its keys.

   ```sh
   vapor
   ```

You can keep the app beside it for as long as you like.

## Before you delete the Mac app

1. In the app’s settings, turn off the switch that opens it at login.

2. Check where the `vapor-browser` command lives.

   ```sh
   readlink "$(command -v vapor-browser)"
   ```

3. If the answer contains `Vapor.app`, install [Vapor Browser](/browser) on its own first. **Deleting the app would otherwise break that command.** Vapor uses it to renew Claude sign-ins, claim resets, and switch Antigravity logins.

4. Copy any prompt that you wrote in the app and didn’t send.

Then move the app to the Trash. Leave the folder `~/Library/Application Support/Vapor` in place, because Vapor Browser can keep your sign-ins there.

Pins, colors, and the order of your sidebar stay behind in the app.

## The iPhone app

The app has no replacement on the phone. Your computer keeps your sessions, and you find them in Vapor there.
