# Naimer Keyboard now turns on as soon as you install it

> Version 1.0.19 remembers your choice at login. A gray N in the Mac menu bar means the keyboard is off.

- Canonical URL: https://vapor.town/news/naimer-keyboard-one-hand-typing-mac
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-21T00:46:58.586Z (Updated 2026-12-22T04:24:54.296Z)
- Discovery channels: X feed
- Reading time: 1 min

---

Naimer Keyboard 1.0.19 turns on as soon as you install it on your Mac. To keep it off at the next login, click the N in the menu bar and choose Off. The N turns gray.

[Naimer Keyboard 1.0.19 and the menu bar switch](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.19) · [Manual and automatic switching](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/docs/TYPING.md)

## How to switch between one hand and two

On the 10-key layout, typing on one side can switch Naimer to one-handed typing automatically. Each key doubles as its mirror, so a J can count as an F. Press a key on the other side to return to two hands.

To switch manually, set `autoHand` to `false` as shown in the 1.0.16 release notes, then turn Naimer off and on. Three quick taps on either Shift key select that hand.

[Naimer Keyboard 1.0.16 and the autoHand preference](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.16) · [How keys mirror each other in one-hand mode](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/README.md) · [Manual and automatic switching](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/docs/TYPING.md)

## What stays on the Mac

Naimer needs Accessibility permission to read keystrokes. Automatic hand detection saves four counters on your Mac to track runs of keys on one side.

The separate learning feature can save lines you finish with Return in a local text file. Other programs you run can read it.

Run `naimer-keyboard learning off` to stop saving new lines. That leaves previously saved lines in place. Naimer can still use lines from the current session in memory.

[What the keyboard reads and stores locally](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/PRIVACY.md) · [Mac requirements and Accessibility permission](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/docs/INSTALL.md) · [Naimer Keyboard on GitHub repository](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/scripts/naimer-keyboard)

## Limits

Naimer Keyboard is for English text on Apple silicon Macs running macOS 14 or later with the U.S. or ABC layout.

## Primary sources

- [Naimer Keyboard 1.0.19 and the menu bar switch](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.19) · Naimer Keyboard on GitHub · 2026-12-21
- [Naimer Keyboard 1.0.16 and the autoHand preference](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.16) · Naimer Keyboard on GitHub · 2026-12-20
- [How keys mirror each other in one-hand mode](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/README.md) · Naimer Keyboard
- [Manual and automatic switching](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/docs/TYPING.md) · Naimer Keyboard
- [What the keyboard reads and stores locally](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/PRIVACY.md) · Naimer Keyboard
- [Mac requirements and Accessibility permission](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/docs/INSTALL.md) · Naimer Keyboard
- [How the command-line tool handles learning settings](https://github.com/jackn11/naimer-keyboard/blob/v1.0.19/scripts/naimer-keyboard) · Naimer Keyboard on GitHub

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-22.
