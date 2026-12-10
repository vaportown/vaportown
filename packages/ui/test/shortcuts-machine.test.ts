// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createShortcutMachineState,
  formatShortcutKeys,
  matchWholeShortcut,
  parseShortcutText,
  stepShortcutMachine,
  type ShortcutBinding,
} from "../src/shortcuts-machine.ts";

const BINDINGS: readonly ShortcutBinding[] = [
  { id: "cmd-palette", keys: "mod+k", label: "Command Palette", group: "Global", allowInInput: true },
  { id: "cheatsheet", keys: "?", label: "Keyboard Shortcuts", group: "Global" },
  { id: "go-home", keys: "g h", label: "Go to Index", group: "Navigation" },
  { id: "go-docs", keys: "g d", label: "Go to Docs", group: "Navigation" },
];

describe("shortcut state machine", () => {
  it("matches mod+k even inside editable inputs", () => {
    const s0 = createShortcutMachineState();
    const res = stepShortcutMachine(
      s0,
      {
        key: "k",
        metaKey: true,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        isEditableTarget: true,
      },
      BINDINGS,
      1000,
    );
    assert.equal(res.matchedId, "cmd-palette");
    assert.equal(res.consumed, true);
  });

  it("suppresses plain keys and chords while typing in inputs", () => {
    const s0 = createShortcutMachineState();
    const res = stepShortcutMachine(
      s0,
      {
        key: "?",
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: true,
        isEditableTarget: true,
      },
      BINDINGS,
      1000,
    );
    assert.equal(res.matchedId, null);
    assert.equal(res.consumed, false);
  });

  it("handles 2-key chords within timeout and expires stale prefixes", () => {
    const s0 = createShortcutMachineState();
    const s1 = stepShortcutMachine(
      s0,
      {
        key: "g",
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        isEditableTarget: false,
      },
      BINDINGS,
      1000,
    );
    assert.equal(s1.matchedId, null);
    assert.equal(s1.state.pendingPrefix, "g");

    const s2 = stepShortcutMachine(
      s1.state,
      {
        key: "d",
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        isEditableTarget: false,
      },
      BINDINGS,
      1400,
    );
    assert.equal(s2.matchedId, "go-docs");
    assert.equal(s2.state.pendingPrefix, null);

    // Expired chord (> 800ms)
    const expired = stepShortcutMachine(
      s1.state,
      {
        key: "d",
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        isEditableTarget: false,
      },
      BINDINGS,
      2500,
    );
    assert.equal(expired.matchedId, null);
  });

  it("formats shortcut keycaps for macOS and non-macOS", () => {
    assert.deepEqual(formatShortcutKeys("mod+k", true), ["⌘", "K"]);
    assert.deepEqual(formatShortcutKeys("mod+k", false), ["Ctrl", "K"]);
    assert.deepEqual(formatShortcutKeys("g d", true), ["G", "D"]);
    assert.deepEqual(formatShortcutKeys("cmd+shift+v", true), ["⌘", "⇧", "V"]);
    assert.deepEqual(formatShortcutKeys("cmd+return", true), ["⌘", "↩"]);
    assert.deepEqual(formatShortcutKeys("cmd+comma", true), ["⌘", ","]);
    assert.deepEqual(formatShortcutKeys("shift+f10", true), ["⇧", "F10"]);
    assert.deepEqual(formatShortcutKeys("shift+f10", false), ["Shift", "F10"]);
  });

  it("tokenizes inline keyboard shortcuts into structured keycap segments", () => {
    assert.deepEqual(
      parseShortcutText(
        "Vapor for Mac (⌘⇧V menu bar + ⌘O session window)",
        true,
      ),
      [
        { kind: "text", value: "Vapor for Mac (" },
        { kind: "kbd", tokens: ["⌘", "⇧", "V"], raw: "⌘⇧V" },
        { kind: "text", value: " menu bar + " },
        { kind: "kbd", tokens: ["⌘", "O"], raw: "⌘O" },
        { kind: "text", value: " session window)" },
      ],
    );

    assert.deepEqual(parseShortcutText("Press Cmd/Ctrl+Enter or Shift+F10", true), [
      { kind: "text", value: "Press " },
      { kind: "kbd", tokens: ["⌘", "↵"], raw: "Cmd/Ctrl+Enter" },
      { kind: "text", value: " or " },
      { kind: "kbd", tokens: ["⇧", "F10"], raw: "Shift+F10" },
    ]);

    assert.deepEqual(parseShortcutText("Press Cmd/Ctrl+Enter or Shift+F10", false), [
      { kind: "text", value: "Press " },
      { kind: "kbd", tokens: ["Ctrl", "↵"], raw: "Cmd/Ctrl+Enter" },
      { kind: "text", value: " or " },
      { kind: "kbd", tokens: ["Shift", "F10"], raw: "Shift+F10" },
    ]);

    assert.deepEqual(matchWholeShortcut("⌘↩"), ["⌘", "↩"]);
    assert.deepEqual(matchWholeShortcut("⌘,"), ["⌘", ","]);
    assert.equal(matchWholeShortcut("vapor tui"), null);
  });
});
