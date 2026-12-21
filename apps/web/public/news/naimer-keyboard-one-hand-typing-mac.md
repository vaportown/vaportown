# Naimer Keyboard now detects one-handed typing on Mac

> On the ten-key layout, J can double as F. Press a key on the other side to switch back.

- Canonical URL: https://vapor.town/news/naimer-keyboard-one-hand-typing-mac
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-21T00:46:58.586Z
- Discovery channels: X feed
- Reading time: 1 min

---

If you type on one side of Naimer Keyboard’s ten-key layout, version 1.0.16 can switch to one-handed typing automatically. Each key then doubles as its mirror. For example, the keyboard can read a J as an F.

[Naimer Keyboard on GitHub release](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.16) · [How keys mirror each other in one-hand mode](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/README.md)

## How to switch back

Press a key on the other half of the keyboard to return to two hands. To keep switching manually, set `autoHand` to `false` as shown in the release notes, then switch the keyboard off and on. Three quick taps on either Shift key still select that hand.

[Naimer Keyboard on GitHub release](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.16) · [How keys mirror each other in one-hand mode](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/README.md) · [Manual and automatic switching](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/docs/TYPING.md)

## What stays on the Mac

Automatic detection is on by default. It saves four counters on your Mac to track runs of keys on one side.

Naimer needs Accessibility permission to read keystrokes. Its separate learning feature can save lines you finish with Return in a local text file. Other programs you run can read it. To stop saving new lines, run `naimer-keyboard learning off`. That leaves previously saved lines in place.

[Naimer Keyboard on GitHub release](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.16) · [What the keyboard reads and stores locally](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/PRIVACY.md) · [Mac requirements and Accessibility permission](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/docs/INSTALL.md) · [Naimer Keyboard on GitHub repository](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/scripts/naimer-keyboard)

## Limits

Naimer Keyboard is for English text on Apple silicon Macs running macOS 14 or later with the U.S. or ABC layout.

## Primary sources

- [Naimer Keyboard 1.0.16 and the autoHand preference](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.16) · Naimer Keyboard on GitHub · 2026-12-20
- [How keys mirror each other in one-hand mode](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/README.md) · Naimer Keyboard
- [Manual and automatic switching](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/docs/TYPING.md) · Naimer Keyboard
- [What the keyboard reads and stores locally](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/PRIVACY.md) · Naimer Keyboard
- [Mac requirements and Accessibility permission](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/docs/INSTALL.md) · Naimer Keyboard
- [How the command-line tool handles learning settings](https://github.com/jackn11/naimer-keyboard/blob/v1.0.16/scripts/naimer-keyboard) · Naimer Keyboard on GitHub

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-21.
