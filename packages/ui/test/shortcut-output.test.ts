// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { detectIsMac, matchWholeShortcut, parseShortcutText } from "../src/Kbd.tsx";

it("renders the same keycaps on Mac and Linux build hosts", (t) => {
  const platform = t.mock.getter(navigator, "platform", () => "Linux x86_64");
  const render = () => parseShortcutText("Press Cmd+Shift+V or Cmd/Ctrl+K", detectIsMac());
  const linux = render();
  platform.mock.mockImplementation(() => "MacIntel");
  assert.deepEqual(linux, render());
});

it("keeps an explicit Cmd chord intact when a browser uses Ctrl for cross-platform bindings", () => {
  for (const isMac of [false, true]) {
    assert.deepEqual(matchWholeShortcut("Cmd+Shift+V", isMac), ["⌘", "⇧", "V"]);
    assert.deepEqual(matchWholeShortcut("Cmd+Option+V", isMac), ["⌘", "⌥", "V"]);
    assert.deepEqual(matchWholeShortcut("Cmd/Ctrl+Shift+V", isMac),
      isMac ? ["⌘", "⇧", "V"] : ["Ctrl", "Shift", "V"]);
  }
});
