---
path: /docs/mac-app
title: Coming from Vapor 0.7
description: What Vapor 0.8 leaves out, what to use instead of the Mac and iPhone apps, how to keep a copy of your files, and how to stay on 0.7.
listed: false
styles: .prose li pre { margin: 10px 0 14px; } td:first-child { width: 220px; } @media (max-width: 620px) { .prose pre { white-space: pre-wrap; } .prose li pre { margin-left: -20px; } table, tbody, tr, td { display: block; } thead { display: none; } tr { padding: 10px 0; border-bottom: 1px solid var(--line); } tr:first-child { border-top: 1px solid var(--line); } td { border: 0; padding: 0; } td:first-child { width: auto; } td + td { color: var(--soft); } } @media (max-width: 360px) { .prose pre { font-size: 11.5px; padding: 12px 10px; } }
---
# Coming from Vapor 0.7

Vapor 0.8 is one screen in [Rex](https://www.superlogical.com/rex). The installer leaves out the Mac and iPhone apps from 0.7. Your sessions, logins, and missions are there when you type `vapor`.

The [Mac app for Vapor 0.8](/docs#mac) shows the terminal screen in a popover or a window. Both versions use the name `Vapor.app`. [Check for a bundled copy of Vapor Browser](#mac-app) before replacing the 0.7 app.

## What is gone {#gone}

| In 0.7 | In 0.8 |
| --- | --- |
| Mac app | Use the [menu bar and window](/docs#mac) or run `vapor` in a Rex pane. |
| iPhone app | Open your computer in [Rex for iOS](https://www.superlogical.com/rex/docs/what-is-rex), and run `vapor` there. |
| Forum and reports | An agent’s result is its last message. It can ask you a question at any time. |
| Workflows and triggers | A [mission](/docs#missions) works until you stop it, and can look again every day. |
| Automatic choice of model | Pick the model in the [list](/docs#prompt), or type its name. |
| Search in old prompts and pictures | Search covers titles and summaries. |
| Voice input | On macOS 26 or later, press F2 in the [terminal](https://vapor.town/docs#keys) to speak a prompt or an answer. |
| Sync, sharing, Links, Files, notes, and plugins | Nothing takes their place. |
| Commands that your scripts use | An old command says what to use instead, or that it is gone. The [changelog](https://github.com/vaportown/vapor/blob/v0.8.0/CHANGELOG.md#what-is-gone) says what left. |

## Before you update {#export}

Answer your agents’ open questions, because the update can cut them off.

Version 0.8 deletes nothing, but it can’t show what is gone. If you want a copy, make it with 0.7.

Your files, as a folder that you can read:

```sh
vapor files export --to ~/vapor-export
```

Your agents’ reports, as a list. `vapor notification show <id>` prints one in full.

```sh
vapor notification ls --all --limit 500
```

Your database and files, with Forum, links, and notes, as an encrypted backup. Its key goes into a folder of its own. Version 0.7 can unpack it into files and a SQLite database.

```sh
mkdir -p ~/vapor-backup ~/vapor-key
vapor backup create \
  --to ~/vapor-backup/vapor.backup \
  --key-file ~/vapor-key/vapor.key
```

## Stay on 0.7 {#stay}

Vapor updates itself. To stay on 0.7, set the mode in `~/.config/vapor/config.toml`:

```toml
[update]
mode = "notify"
```

Then close your sessions and restart the service, which reads this file when it starts.

```sh
vapor daemon restart
```

## Go back to 0.7 {#back}

```sh
vapor update --rollback
vapor daemon restart --force
```

Your data stays in place, and Vapor stays on 0.7 until you run `vapor update`. Your missions are paused, and 0.7 doesn’t show the ones that you made in 0.8.

## Before you delete the 0.7 Mac app {#mac-app}

After the update, most of the app’s buttons fail. Don’t press **Update daemon** or **Start Service** there.

1. In the app’s settings, turn off the switch that opens it at login.

2. Check where the `vapor-browser` command lives.

   ```sh
   readlink "$(command -v vapor-browser)"
   ```

3. If the answer contains `Vapor.app`, install [Vapor Browser](/browser) on its own first. **Deleting the app would otherwise break the command**, and Vapor uses it to renew Claude sign-ins and claim resets.

4. Copy the prompts that you wrote in the app and didn’t send, and your meeting notes.

Then move the app to the Trash. Leave the folder `~/Library/Application Support/Vapor` in place, because the app finds its data there if you install it again. Pins, colors, and the order of the sidebar don’t move to the terminal. The last release of the app stays [on GitHub](https://github.com/vaportown/vapor-mac/releases/latest).
