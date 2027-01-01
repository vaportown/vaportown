---
path: /docs/mac-app
title: Set up Vapor for Mac
description: Install Vapor on an Apple silicon Mac, start a coding session in Rex, and move your draft between the menu bar and a window.
listed: false
---
# Set up Vapor for Mac

You need a Mac with Apple silicon and macOS 15 or later. On the [Vapor homepage](https://vapor.town/#install), choose **Download for Mac**.

## Open Vapor from Applications {#mac-app}

If you already use Vapor on this Mac or access sessions from a phone, [check your setup before installing](#switch).

1. Open the disk image and drag Vapor to Applications.
2. Open Vapor from Applications so its service can start at login.
3. If Vapor asks for Rex, choose **Install Rex**. Rex opens your agents in terminal panes.

## Start a session {#session}

<span id="gone"></span>Choose a coding client and add a login. Review [what Vapor does automatically](/docs#automatic), then press Enter on **Keep these**.

In the overview, choose **Model** to check the project folder and login. Press Cmd+L and type a question such as “How do I run one test in this project?” Return adds a line. Drag to select text, press Cmd+V to replace it, and use Cmd+Z to undo.

Choose **Review prompt** and check the full text and destination before you choose **Start session**. If you see **Review in terminal**, follow the prompts there with the same draft. See [how to start an agent from the terminal](/docs#prompt).

## Return to your draft {#window}

After login or an update, click Vapor in the menu bar to open its window. Press Cmd+Tab to switch back from another app. If you closed the window, click Vapor in the Dock to reopen it.

Option-click the menu bar icon for a smaller view. Cmd+Return moves the same draft between the two views. [Compare both views in the terminal tour](https://vapor.town/#mac-preview).

In the window, press Cmd+K to jump to a session or section. Use the **View** menu to adjust text size and row spacing.

## Check for updates {#updates}

<span id="stay"></span><span id="back"></span>Open **More options** and choose **Check for updates…**. The Mac app updates its service at the same time. You can turn off **Automatic updates** in the same menu.

## Switch to the desktop app {#switch}

**Do you use Cloud Relay or Nearby sessions on an iPhone or iPad?** Keep your current app and service in place if you rely on those features. The [desktop service doesn’t support Cloud Relay](https://github.com/vaportown/vapor/blob/v0.8.0/CHANGELOG.md). The desktop app also doesn’t offer the companion’s Nearby pairing.

For remote access to the desktop, [open the same pane in Rex](/docs#remote). Check that you can reach your computer from your phone before switching. Signing in to Vapor on iOS won’t connect it to the desktop app.

In Terminal, check which copy of Vapor you have in Applications.

```sh
plutil -extract CFBundleIdentifier raw -- /Applications/Vapor.app/Contents/Info.plist
```

If you see `town.vapor.app`, you already have the desktop app. [Check for updates](#updates) in Vapor.

If you see `town.vapor.mac`, the desktop app installs separately. You'll need Apple silicon and macOS 15 or later. Settings and paired devices stay with the companion.

If the companion says “Vapor for Mac is available,” its **Install update** button opens the update window. The switch notice links to this guide and leaves the companion in place.

1. Finish any recordings, save your drafts and [check Vapor Browser](#browser).
2. In Vapor settings, turn off **Open Vapor at login**. Quit Vapor.
3. Move that copy of Vapor from Applications to a backup folder. Keep it until you've checked your setup.
4. [Download Vapor for Mac](https://vapor.town/#install) and [open it from Applications](#mac-app).

## Check the Vapor Browser command {#browser}

<span id="export"></span>Finish work in open tabs and save anything you need. Keep the app that owns those tabs until you’re done. The command and the [running Browser service](https://github.com/vaportown/vapor-browser#updates) can come from different copies.

If you use `vapor-browser`, check the command in Terminal.

```sh
command -v vapor-browser
readlink "$(command -v vapor-browser)"
```

Continue below only if the first line shows `.local/bin/vapor-browser` in your home folder and the second points inside `/Applications/Vapor.app`. Leave any custom command alone. If a service, plug-in or custom command still relies on the companion, keep it in place.

### Connect the command to standalone Browser

[Download Vapor Browser](/browser#install) and put `VaporBrowser.app` in Applications. If it’s already there, use that copy. Open it in Finder. Check that this command prints a version before going on.

```sh
/Applications/VaporBrowser.app/Contents/MacOS/vapor-browser --version
```

Installing the app leaves the command unchanged. This step saves the companion’s link as `vapor-browser.companion` beside it and creates a link to the standalone app. It stops if the paths differ or a backup already exists.

```sh
(
  apps=/Applications
  exe=VaporBrowser.app/Contents/MacOS/vapor-browser
  old="$apps/Vapor.app/Contents/Helpers/$exe"
  new="$apps/$exe"
  link="$HOME/.local/bin/vapor-browser"
  saved="$link.companion"
  if [ "$(command -v vapor-browser)" = "$link" ] &&
     [ -L "$link" ] && [ "$(readlink "$link")" = "$old" ] &&
     [ -f "$new" ] && [ -x "$new" ] &&
     [ ! -L "$apps/VaporBrowser.app" ] &&
     [ ! "$new" -ef "$old" ] &&
     [ ! -e "$saved" ] && [ ! -L "$saved" ]; then
    mv -n "$link" "$saved" || exit 1
    if ! ln -s "$new" "$link"; then
      mv -n "$saved" "$link"
      exit 1
    fi
  else
    echo "No change. Check the paths and backup."
  fi
)
```

Open a new Terminal window and check again.

```sh
readlink "$(command -v vapor-browser)"
vapor-browser --version
```

[Return to the switching steps](#switch) only when the path starts with `/Applications/VaporBrowser.app/` and the command prints a version. Otherwise leave the companion where it is.
