// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface KeyEventInput {
  readonly altKey: boolean;
  readonly isEditableTarget: boolean;
  readonly key: string;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
}

export interface ShortcutBinding {
  readonly id: string;
  /** Examples: "mod+k", "?", "/", "g h", "g d", "shift+f10" */
  readonly keys: string;
  readonly label: string;
  readonly group: string;
  readonly allowInInput?: boolean | undefined;
}

export interface ShortcutMachineState {
  readonly pendingPrefix: string | null;
  readonly pendingSinceMs: number | null;
}

export interface ShortcutStepResult {
  readonly state: ShortcutMachineState;
  readonly matchedId: string | null;
  readonly consumed: boolean;
}

export const DEFAULT_CHORD_TIMEOUT_MS = 800;

export function createShortcutMachineState(): ShortcutMachineState {
  return { pendingPrefix: null, pendingSinceMs: null };
}

function normalizeKeyName(raw: string): string {
  const k = raw.trim();
  if (k === " ") return "space";
  return k.length === 1 ? k.toLowerCase() : k.toLowerCase();
}

interface ParsedCombo {
  readonly shift: boolean;
  readonly mod: boolean;
  readonly key: string;
  readonly alt: boolean;
}

function parseCombo(raw: string): ParsedCombo {
  const parts = raw
    .trim()
    .toLowerCase()
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);

  let mod = false;
  let alt = false;
  let shift = false;
  let key = "";

  for (const part of parts) {
    if (part === "mod" || part === "cmd" || part === "meta" || part === "ctrl") {
      mod = true;
    } else if (part === "alt" || part === "opt" || part === "option") {
      alt = true;
    } else if (part === "shift") {
      shift = true;
    } else {
      key = part;
    }
  }

  return { mod, alt, shift, key };
}

function matchesCombo(event: KeyEventInput, combo: ParsedCombo): boolean {
  const eventKey = normalizeKeyName(event.key);
  if (eventKey !== combo.key) return false;

  const hasMod = event.metaKey || event.ctrlKey;
  if (combo.mod !== hasMod) return false;
  if (combo.alt !== event.altKey) return false;

  // For shifted punctuation like "?" or "/", browsers report shiftKey=true even
  // when the binding is written simply as "?".
  const isShiftedPunctuation =
    combo.key.length === 1 && !/^[a-z0-9]$/.test(combo.key);
  if (!isShiftedPunctuation && combo.shift !== event.shiftKey) {
    return false;
  }

  return true;
}

export function stepShortcutMachine(
  state: ShortcutMachineState,
  event: KeyEventInput,
  bindings: readonly ShortcutBinding[],
  nowMs: number,
  chordTimeoutMs: number = DEFAULT_CHORD_TIMEOUT_MS,
): ShortcutStepResult {
  const eventKey = normalizeKeyName(event.key);

  // Ignore bare modifier presses
  if (
    eventKey === "shift" ||
    eventKey === "meta" ||
    eventKey === "control" ||
    eventKey === "alt"
  ) {
    return { state, matchedId: null, consumed: false };
  }

  const activePrefix =
    state.pendingPrefix !== null &&
    state.pendingSinceMs !== null &&
    nowMs - state.pendingSinceMs <= chordTimeoutMs
      ? state.pendingPrefix
      : null;

  // Escape always cancels a pending chord
  if (eventKey === "escape" && activePrefix !== null) {
    return {
      state: createShortcutMachineState(),
      matchedId: null,
      consumed: true,
    };
  }

  // 1. Check 2-key chords if a prefix is active
  if (activePrefix !== null && !event.metaKey && !event.ctrlKey && !event.altKey) {
    for (const binding of bindings) {
      if (event.isEditableTarget && !binding.allowInInput) continue;
      const steps = binding.keys.trim().toLowerCase().split(/\s+/);
      if (steps.length === 2 && steps[0] === activePrefix && steps[1] === eventKey) {
        return {
          state: createShortcutMachineState(),
          matchedId: binding.id,
          consumed: true,
        };
      }
    }
  }

  // 2. Check single-step bindings (including modifier combos like mod+k)
  for (const binding of bindings) {
    if (event.isEditableTarget && !binding.allowInInput) continue;
    const steps = binding.keys.trim().toLowerCase().split(/\s+/);
    if (steps.length !== 1) continue;
    const combo = parseCombo(steps[0] ?? "");
    if (matchesCombo(event, combo)) {
      return {
        state: createShortcutMachineState(),
        matchedId: binding.id,
        consumed: true,
      };
    }
  }

  // 3. Check if this key starts a 2-key chord
  if (!event.isEditableTarget && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
    const startsChord = bindings.some((binding) => {
      const steps = binding.keys.trim().toLowerCase().split(/\s+/);
      return steps.length === 2 && steps[0] === eventKey;
    });
    if (startsChord) {
      return {
        state: { pendingPrefix: eventKey, pendingSinceMs: nowMs },
        matchedId: null,
        consumed: true,
      };
    }
  }

  return {
    state: createShortcutMachineState(),
    matchedId: null,
    consumed: false,
  };
}

export function formatShortcutKeys(binding: string, isMac = true): readonly string[] {
  const steps = binding.trim().split(/\s+/);
  const tokens: string[] = [];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i] ?? "";
    const parts = step.split("+").filter(Boolean);
    for (const part of parts) {
      const lower = part.toLowerCase();
      if (lower === "mod" || lower === "cmd" || lower === "meta") {
        tokens.push(isMac ? "⌘" : "Ctrl");
      } else if (lower === "ctrl" || lower === "control") {
        tokens.push(isMac ? "⌃" : "Ctrl");
      } else if (lower === "alt" || lower === "opt" || lower === "option") {
        tokens.push(isMac ? "⌥" : "Alt");
      } else if (lower === "shift") {
        tokens.push(isMac ? "⇧" : "Shift");
      } else if (lower === "escape" || lower === "esc") {
        tokens.push("Esc");
      } else if (lower === "enter") {
        tokens.push("↵");
      } else if (lower === "return") {
        tokens.push("↩");
      } else if (lower === "tab") {
        tokens.push("Tab");
      } else if (lower === "space") {
        tokens.push("Space");
      } else if (lower === "comma") {
        tokens.push(",");
      } else if (lower === "up" || lower === "arrowup") {
        tokens.push("↑");
      } else if (lower === "down" || lower === "arrowdown") {
        tokens.push("↓");
      } else if (lower === "left" || lower === "arrowleft") {
        tokens.push("←");
      } else if (lower === "right" || lower === "arrowright") {
        tokens.push("→");
      } else if (/^f\d{1,2}$/.test(lower)) {
        tokens.push(part.toUpperCase());
      } else {
        tokens.push(part.length === 1 ? part.toUpperCase() : part);
      }
    }
  }

  return tokens;
}

export type ShortcutTextSegment =
  | { readonly kind: "text"; readonly value: string }
  | {
      readonly kind: "kbd";
      readonly tokens: readonly string[];
      readonly raw: string;
    };

const UNICODE_MOD_CHORD =
  /(?<![A-Za-z0-9])([⌘⌃⌥⇧]+)(Tab|Esc|Space|Enter|Return|↩|↵|⇥|[A-Z0-9,./])(?![A-Za-z0-9])/;

const NAMED_CHORD =
  /(?<![A-Za-z0-9])(Cmd\/Ctrl|Ctrl\/⌘|Cmd|Ctrl|Shift|Alt|Option)\+(?:(Shift|Alt|Option|Ctrl)\+)?(Enter|Return|Space|Tab|Esc|F1[0-2]|F[1-9]|[A-Z0-9])(?![A-Za-z0-9])/;

const COMBINED_SHORTCUT_RE = new RegExp(
  `${UNICODE_MOD_CHORD.source}|${NAMED_CHORD.source}`,
  "g",
);

function mapNamedPart(part: string, isMac: boolean): string {
  switch (part) {
    case "Cmd/Ctrl":
    case "Ctrl/⌘":
      return isMac ? "⌘" : "Ctrl";
    case "Cmd":
      return "⌘";
    case "Ctrl":
      return "Ctrl";
    case "Shift":
      return isMac ? "⇧" : "Shift";
    case "Alt":
    case "Option":
      return isMac ? "⌥" : "Alt";
    case "Enter":
      return "↵";
    case "Return":
      return "↩";
    default:
      return part;
  }
}

/**
 * Splits prose containing keyboard shortcuts (e.g. `⌘⇧V`, `⌘O`, `⌘↩`, `Cmd+K`,
 * `Cmd/Ctrl+Enter`, `Shift+F10`, `Shift+Tab`, `Ctrl+Space`) into plain text and
 * structured keycap token runs.
 */
export function parseShortcutText(
  text: string,
  isMac = true,
): readonly ShortcutTextSegment[] {
  const segments: ShortcutTextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(COMBINED_SHORTCUT_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, idx) });
    }

    const raw = match[0];
    const unicodeMods = match[1];
    const unicodeKey = match[2];
    const namedMod1 = match[3];
    const namedMod2 = match[4];
    const namedKey = match[5];

    if (unicodeMods && unicodeKey) {
      const tokens = [...Array.from(unicodeMods), unicodeKey];
      segments.push({ kind: "kbd", tokens, raw });
    } else if (namedMod1 && namedKey) {
      // An explicit Cmd chord describes a Mac even when read on another OS.
      const macKeys = namedMod1 === "Cmd" || isMac;
      const tokens: string[] = [mapNamedPart(namedMod1, macKeys)];
      if (namedMod2) tokens.push(mapNamedPart(namedMod2, macKeys));
      tokens.push(mapNamedPart(namedKey, macKeys));
      segments.push({ kind: "kbd", tokens, raw });
    }

    lastIndex = idx + raw.length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ kind: "text", value: text }];
}

/**
 * Returns keycap tokens if the entire string is a single keyboard shortcut
 * (for example inside a Markdown backtick span like `` `⌘↩` `` or `` `Cmd+K` ``).
 */
export function matchWholeShortcut(
  text: string,
  isMac = true,
): readonly string[] | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const segments = parseShortcutText(trimmed, isMac);
  if (segments.length === 1 && segments[0]?.kind === "kbd") {
    return segments[0].tokens;
  }
  return null;
}
