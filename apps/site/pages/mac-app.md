---
path: /docs/mac-app
title: The Mac and iPhone apps
description: The Vapor apps for Mac and iPhone are paused. Their last release stays available, and Vapor runs in the terminal. Here is how to move.
listed: false
styles: .prose li pre { margin: 10px 0 14px; } @media (max-width: 620px) { .prose pre { white-space: pre-wrap; } .prose li pre { margin-left: -20px; } } @media (max-width: 360px) { .prose pre { font-size: 11.5px; padding: 12px 10px; } }
---
# The Mac and iPhone apps

We paused both apps. The last Mac release stays [on GitHub](https://github.com/vaportown/vapor-mac/releases/latest). New work on Vapor goes into the terminal, where it runs in [Rex](https://www.superlogical.com/rex).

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

The update also replaces the background service that the app talks to, so most of the app’s buttons stop working. Delete the app when you’re ready.

## Before you delete the Mac app

1. In the app’s settings, turn off the switch that opens it at login.

2. Check where the `vapor-browser` command lives.

   ```sh
   readlink "$(command -v vapor-browser)"
   ```

3. If the answer contains `Vapor.app`, install [Vapor Browser](/browser) on its own first. **Deleting the app would otherwise break the command.** Vapor uses it to renew Claude sign-ins, claim resets, and switch Antigravity logins. Your sign-ins should carry over. If a site asks again, sign in once more.

4. Copy any prompt that you wrote in the app and didn’t send. Read your meeting notes too, if you made any.

Then move the app to the Trash. Leave the folder `~/Library/Application Support/Vapor` in place. The app’s own data is there, and it finds it again if you reinstall.

Pins, colors, and the order of your sidebar don’t move to the terminal.

## The iPhone app

The app has no replacement on the phone. Your computer keeps your sessions, and you find them in Vapor there.
