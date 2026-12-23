# Naimer Keyboard can save names you type with learning on

> You can decline Contacts access and keep typing. A separate setting controls whether Naimer saves lines that include a name.

- Canonical URL: https://vapor.town/news/naimer-keyboard-one-hand-typing-mac
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-21T00:46:58.586Z (Updated 2026-12-23)
- Discovery channels: X feed
- Reading time: 2 min

---

Naimer Keyboard works without Contacts access. If you allow it, Naimer keeps contact names in memory. The separate learning feature can save names you type in a text file on your Mac.

[What the keyboard reads and stores locally](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/PRIVACY.md) · [Mac requirements and Accessibility permission](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/docs/INSTALL.md) · [Optional Contacts access in Naimer Keyboard 1.0.21](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.21)

## When Naimer uses contact names

Since 1.0.21, Naimer can check first names, last names, and nicknames of four letters or more.

Naimer 1.0.25 fixed a browser bug that could replace a contact name after the first word.

In 1.0.26, check names before sending. A rare error affects browser fields immediately after a space or very long lines. Chat history must load after the first key, and two keys in an earlier word must nearly coincide. The wrong word stays until the next keystroke.

To revoke access, open System Settings, choose Privacy & Security, then Contacts, and turn off Naimer Keyboard.

[Manual and automatic switching](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/docs/TYPING.md) · [What the keyboard reads and stores locally](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/PRIVACY.md) · [Mac requirements and Accessibility permission](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/docs/INSTALL.md) · [Optional Contacts access in Naimer Keyboard 1.0.21](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.21) · [Contact names in browser fields in Naimer Keyboard 1.0.25](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.25) · [Contact names at the end of a line in Naimer Keyboard 1.0.26](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.26)

## How to switch between one hand and two

Naimer starts when installed. Choose Off under the menu bar N to keep it off at login.

On the 10-key layout, typing on one side can trigger temporary one-handed mode. Naimer skips contact names in this mode. Press a key on the other side to switch back.

To switch manually, set `autoHand` to `false` as shown in the 1.0.16 release notes, then turn Naimer off and on. Three quick taps on either Shift key select that hand.

[Naimer Keyboard 1.0.19 and the menu bar switch](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.19) · [Naimer Keyboard 1.0.16 and the autoHand preference](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.16) · [How keys mirror each other in one-hand mode](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/README.md) · [Manual and automatic switching](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/docs/TYPING.md)

## What stays on the Mac

Naimer needs Accessibility permission to read keystrokes.

With learning on, Naimer can save lines you finish with Return in a local text file. Other programs you run can read it.

Run `naimer-keyboard learning off` to stop saving new lines. Earlier files remain. Naimer can still use the current session’s lines in memory.

[What the keyboard reads and stores locally](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/PRIVACY.md) · [Mac requirements and Accessibility permission](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/docs/INSTALL.md) · [Naimer Keyboard on GitHub repository](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/scripts/naimer-keyboard)

## Limits

Naimer Keyboard is for English text on Apple silicon Macs running macOS 14 or later with the U.S. or ABC layout.

## Primary sources

- [Naimer Keyboard 1.0.19 and the menu bar switch](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.19) · Naimer Keyboard on GitHub · 2026-12-21
- [Naimer Keyboard 1.0.16 and the autoHand preference](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.16) · Naimer Keyboard on GitHub · 2026-12-20
- [How keys mirror each other in one-hand mode](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/README.md) · Naimer Keyboard
- [Manual and automatic switching](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/docs/TYPING.md) · Naimer Keyboard
- [What the keyboard reads and stores locally](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/PRIVACY.md) · Naimer Keyboard
- [Mac requirements and Accessibility permission](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/docs/INSTALL.md) · Naimer Keyboard
- [How the command-line tool handles learning settings](https://github.com/jackn11/naimer-keyboard/blob/v1.0.25/scripts/naimer-keyboard) · Naimer Keyboard on GitHub
- [Optional Contacts access in Naimer Keyboard 1.0.21](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.21) · Naimer Keyboard on GitHub · 2026-12-22
- [Contact names in browser fields in Naimer Keyboard 1.0.25](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.25) · Naimer Keyboard on GitHub · 2026-12-23
- [Contact names at the end of a line in Naimer Keyboard 1.0.26](https://github.com/jackn11/naimer-keyboard/releases/tag/v1.0.26) · Naimer Keyboard on GitHub · 2026-12-23

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-23.
