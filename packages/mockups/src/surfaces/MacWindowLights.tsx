// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { MAC_WINDOW_BUTTON_COLORS } from "../macos-chrome.js";

const actions = ["close", "minimize", "zoom"] as const;

/** Decorative Aqua titlebar controls shared by the 2D window replicas. */
export function MacWindowLights() {
  return (
    <span className="mk-window-lights" aria-hidden="true">
      {actions.map((action, i) => (
        <span className="mk-window-light" key={action} data-action={action}
          style={{ backgroundColor: MAC_WINDOW_BUTTON_COLORS[i] }}>
          <i />
        </span>
      ))}
    </span>
  );
}
