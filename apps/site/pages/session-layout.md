---
path: /docs/session-layout
title: Preview GitHub checks on session rows
schema: TechArticle
description: Preview session layouts in Vapor for Mac or a source build. Compare GitHub check counts, pull request numbers, and the keys and taps that open each session.
styles: .prose pre code { white-space: pre-wrap; overflow-wrap: anywhere; } .prose th:first-child, .prose td:first-child { width: 7em; } .prose td:first-child { white-space: nowrap; } @media (max-width: 500px) { .prose pre { padding: 10px; font-size: 13px; gap: 4px; } .prose pre button { margin-right: -5px; } .prose th:first-child, .prose td:first-child { width: 6em; } }
---
# Preview GitHub checks on session rows

Press Ctrl+O in the [Mac app](#mac) or a Vapor **source build** to preview a check count or pull request number beside a session title. Vapor blocks a layout that would change what a key, tap, or answer does.

In this sample, two of seven checks have passed for pull request #418. At 60 columns, the session “Add rate limits to the public API” has room for one of these details.

```text
Default     Opus
PR checks   2/7
PR number   #418
```

On a Mac, [download Vapor](https://vapor.town/docs#mac) and open **Layout**. For the command line, check whether your installed version lists the preview command. If it’s missing, follow the [source build instructions](https://github.com/vaportown/vapor/blob/main/docs/session-layout.md). If you run the binary from the checkout, use `./target/debug/vapor` in place of `vapor`.

```sh
vapor layout --help
```

## Compare your own sessions {#compare}

1. Start Vapor with the matching daemon. Press Ctrl+O on the Vapor screen.
2. Choose **PR checks** or **PR number** with the arrow keys. The summary shows which rows change, how many model names disappear, and how many labels won’t fit.
3. Press Tab to cycle through **Before**, **After**, and the summary. In either view, tap a title or use the up and down arrows. The footer shows which session would open. Esc returns to the summary.
4. At the summary, press Enter to apply or Esc to cancel. To restore the usual rows, press Ctrl+O again, choose **Default**, and apply it.

Press M for **Keep model** to protect a model name that’s already visible. Vapor then uses empty space for the detail. A row without a model name won’t gain one.

A check count appears while checks run. The number on its left counts passes. The total on the right includes checks that haven’t passed. A missing label can mean there’s no matching pull request or too little space.

If a row changes or you resize the window, read the updated summary before applying. Vapor ignores Enter and taps for the first 400 milliseconds of a new review. If Vapor asks you to enlarge the window, give the list more room. If an action would change, leave the preview with Esc. Applying a layout changes what you see. It doesn’t start a watch or authorize a merge.

## Why a wider screen can hide the count {#width}

Vapor uses an empty gap first. If the label won’t fit there, it can replace the model name. When the list shares the screen with session details, the title can have less room.

| Sample size | Where the check count goes |
| --- | --- |
| 60 × 30 | Replaces Opus with 2/7. With **Keep model**, Opus stays and no space is left for 2/7. |
| 80 × 30 | 2/7 fits in a gap. Opus high stays visible. |
| 92 × 30 | The session details open beside the list. Too little room is left for 2/7. |
| 144 × 40 | 2/7 fits in a gap. The row shows no model name before or after. |

Run this comparison with sample data. It leaves your sessions and saved choice alone.

```sh
vapor layout preview checks --size 60x30 --size 80x30 --size 92x30 --size 144x40 --json
```

Keep the width at 92 columns and open the sample search. The count fits again. Look for `shown` changing from 0 to 1.

```sh
vapor layout preview checks --size 92x30 --search --json
```

## Move from the Mac menu bar to a window {#mac}

In the [Mac app](https://vapor.town/docs#mac), choose **Open window** from the menu bar view. Widen the window to compare the session list with its details. Choose **Menu bar** to take the same screen back. Press Ctrl+O or choose **Layout** in either view.

If you use the Mac app from Vapor 0.7, follow the [migration steps](https://vapor.town/docs/mac-app) before updating.

## Inspect layouts from the command line {#agents}

An agent can compare check counts against Default at the sample sizes.

```sh
vapor layout preview checks --json
```

Try the same comparison with **Keep model**. At 60 columns, the count disappears and Opus stays in place. At 144 columns, the count fits either way.

```sh
vapor layout preview checks --keep-model --json
```

To compare pull request numbers instead, change the choice.

```sh
vapor layout preview pull --json
```

Read the top-level `source` and `applied` fields first. A preview returns `sample` and `false`. It leaves the preference unchanged. Each entry in `samples` describes one size.

- `behavior_unchanged` reports whether the actions matched for that sample. It can be true even when no label fits.
- In each change, compare `tap_session` with `session`. In the 60-column example, both point to `s2`.
- `shown` and `hidden` count labels that fit and labels that don’t.
- `models_replaced` counts displaced model names. A zero can also mean the row had no model name. In a change, `before` is null when the label uses empty space.

Use a lowercase x between columns and rows. For example, 8x8 returns an error and exit code 2. Use 60x30 to try again.

Read the saved preference separately. Only the person at the Vapor screen can apply a layout.

```sh
vapor layout show --json
```

For a single branch, [GitHub CLI](https://cli.github.com/manual/gh_pr_checks) lists each check by name. To follow a pull request from a Vapor session, [watch its checks](https://vapor.town/docs#checks).
