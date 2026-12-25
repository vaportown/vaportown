// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Apply the saved palette and appearance before first paint. Makes no network requests.
// Also install a minimal Object.hasOwn polyfill for Safari < 15.4 and older WebViews
// so top-level module code and standalone pages (including /music) never crash.
(() => {
  if (typeof Object.hasOwn !== "function") {
    Object.defineProperty(Object, "hasOwn", {
      configurable: true,
      enumerable: false,
      writable: true,
      value: function hasOwn(target, key) {
        if (target === null || target === undefined) {
          throw new TypeError("Cannot convert undefined or null to object");
        }
        return Object.prototype.hasOwnProperty.call(Object(target), key);
      },
    });
  }
  const key = "vapor-design-palette-v1";
  const palettes = {
    catppuccin: ["#dce0e8", "#11111b"],
    gruvbox: ["#e3d4aa", "#17191a"],
    "rose-pine": ["#ebe2da", "#13111c"],
    "tokyo-night": ["#c8cddf", "#11121a"],
    paper: ["#d6d4cd", "#0d0d0c"],
  };
  const modes = { light: 1, dark: 1, system: 1 };
  const system = matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  let palette = "paper";
  let mode = "system";

  function read() {
    let saved = null;
    try {
      saved = localStorage.getItem(key);
    } catch {}
    let choice = null;
    try {
      if (saved && saved.length <= 256) choice = JSON.parse(saved);
    } catch {}
    const hasOwn = Object.prototype.hasOwnProperty;
    const valid =
      choice !== null &&
      typeof choice === "object" &&
      hasOwn.call(palettes, choice.palette) &&
      hasOwn.call(modes, choice.mode);
    palette = valid ? choice.palette : "paper";
    mode = valid ? choice.mode : "system";
  }

  function apply() {
    root.dataset.theme = mode;
    root.dataset.palette = palette;
    const dark = mode === "dark" || (mode === "system" && system.matches);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", palettes[palette][dark ? 1 : 0]);
  }

  read();
  apply();
  system.addEventListener("change", apply);
  window.addEventListener("storage", (event) => {
    if (event.key !== key && event.key !== null) return;
    read();
    apply();
  });
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    read();
    apply();
  });
})();
