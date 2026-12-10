// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useCallback, useEffect, useState } from "react";

export const APPEARANCE_STORAGE_KEY = "vapor-design-palette-v1";
const APPEARANCE_EVENT = "vapor:appearance-change";

export const APPEARANCE_PALETTES = [
  { id: "catppuccin", label: "Catppuccin", lightBg: "#eff1f5", darkBg: "#1e1e2e", lightAccent: "#1750bf", darkAccent: "#92bafa", lightThemeColor: "#dce0e8", darkThemeColor: "#11111b" },
  { id: "gruvbox", label: "Gruvbox", lightBg: "#fbf1c7", darkBg: "#282828", lightAccent: "#065968", darkAccent: "#a9c1b8", lightThemeColor: "#e3d4aa", darkThemeColor: "#17191a" },
  { id: "rose-pine", label: "Rosé Pine", lightBg: "#faf4ed", darkBg: "#191724", lightAccent: "#68587a", darkAccent: "#c4a7e7", lightThemeColor: "#ebe2da", darkThemeColor: "#13111c" },
  { id: "tokyo-night", label: "Tokyo Night", lightBg: "#e1e2e7", darkBg: "#1a1b26", lightAccent: "#1d4e90", darkAccent: "#7aa2f7", lightThemeColor: "#c8cddf", darkThemeColor: "#11121a" },
  { id: "paper", label: "Paper", lightBg: "#f3f2ee", darkBg: "#1b1a18", lightAccent: "#aa3910", darkAccent: "#f2784b", lightThemeColor: "#d6d4cd", darkThemeColor: "#0d0d0c" },
] as const;

export const APPEARANCE_MODES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
] as const;

export type AppearancePalette = (typeof APPEARANCE_PALETTES)[number]["id"];
export type AppearanceMode = (typeof APPEARANCE_MODES)[number]["id"];
export type ResolvedAppearanceMode = "light" | "dark";

export interface AppearancePreference {
  readonly palette: AppearancePalette;
  readonly mode: AppearanceMode;
}

export const DEFAULT_APPEARANCE: AppearancePreference = {
  palette: "paper",
  mode: "system",
};

const PALETTE_MAP = new Map<string, (typeof APPEARANCE_PALETTES)[number]>(
  APPEARANCE_PALETTES.map((item) => [item.id, item]),
);

const MODE_LABELS: Readonly<Record<AppearanceMode, string>> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

export function isAppearancePalette(value: unknown): value is AppearancePalette {
  return typeof value === "string" && PALETTE_MAP.has(value);
}

export function isAppearanceMode(value: unknown): value is AppearanceMode {
  return value === "light" || value === "dark" || value === "system";
}

export function parseStoredAppearance(raw: string | null | undefined): AppearancePreference {
  if (!raw || raw.length > 256) return DEFAULT_APPEARANCE;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed !== null && typeof parsed === "object") {
      const candidate = parsed as Record<string, unknown>;
      if (isAppearancePalette(candidate.palette) && isAppearanceMode(candidate.mode)) {
        return { palette: candidate.palette, mode: candidate.mode };
      }
    }
  } catch {
    // Ignore malformed localStorage entries and fall back to defaults.
  }
  return DEFAULT_APPEARANCE;
}

export function resolveAppearanceMode(
  mode: AppearanceMode,
  systemPrefersDark: boolean,
): ResolvedAppearanceMode {
  if (mode === "system") return systemPrefersDark ? "dark" : "light";
  return mode;
}

export function formatAppearanceLabel(pref: AppearancePreference): string {
  const paletteLabel = PALETTE_MAP.get(pref.palette)?.label ?? "Paper";
  return `Appearance: ${paletteLabel}, ${MODE_LABELS[pref.mode]}`;
}

export function readSystemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function readStoredAppearance(): AppearancePreference {
  if (typeof window === "undefined") return DEFAULT_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (raw) return parseStoredAppearance(raw);
  } catch {
    // Ignore storage read failures in restricted contexts.
  }
  const root = document.documentElement;
  const palette = isAppearancePalette(root.dataset.palette)
    ? root.dataset.palette
    : DEFAULT_APPEARANCE.palette;
  const mode = isAppearanceMode(root.dataset.theme)
    ? root.dataset.theme
    : DEFAULT_APPEARANCE.mode;
  return { palette, mode };
}

export function applyAppearanceToDocument(
  pref: AppearancePreference,
  systemPrefersDark = readSystemPrefersDark(),
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = pref.mode;
  root.dataset.palette = pref.palette;
  const resolved = resolveAppearanceMode(pref.mode, systemPrefersDark);
  const spec = PALETTE_MAP.get(pref.palette);
  if (spec) {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        "content",
        resolved === "dark" ? spec.darkThemeColor : spec.lightThemeColor,
      );
    }
  }
}

export function setAppearancePreference(next: AppearancePreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write failures in private/restricted browsing modes.
  }
  applyAppearanceToDocument(next);
  window.dispatchEvent(new CustomEvent<AppearancePreference>(APPEARANCE_EVENT, { detail: next }));
}

export function useAppearance() {
  const [preference, setPreferenceState] = useState<AppearancePreference>(readStoredAppearance);
  const [systemDark, setSystemDark] = useState<boolean>(readSystemPrefersDark);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncAll = () => {
      const next = readStoredAppearance();
      const dark = media.matches;
      setPreferenceState(next);
      setSystemDark(dark);
      applyAppearanceToDocument(next, dark);
    };

    const onMediaChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
      applyAppearanceToDocument(readStoredAppearance(), event.matches);
    };

    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent<AppearancePreference>).detail;
      if (detail && isAppearancePalette(detail.palette) && isAppearanceMode(detail.mode)) {
        setPreferenceState(detail);
      } else {
        syncAll();
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== APPEARANCE_STORAGE_KEY && event.key !== null) return;
      syncAll();
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) syncAll();
    };

    syncAll();
    media.addEventListener("change", onMediaChange);
    window.addEventListener(APPEARANCE_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener(APPEARANCE_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  const setPalette = useCallback((palette: AppearancePalette) => {
    const current = readStoredAppearance();
    const next: AppearancePreference = { palette, mode: current.mode };
    setPreferenceState(next);
    setAppearancePreference(next);
  }, []);

  const setMode = useCallback((mode: AppearanceMode) => {
    const current = readStoredAppearance();
    const next: AppearancePreference = { palette: current.palette, mode };
    setPreferenceState(next);
    setAppearancePreference(next);
  }, []);

  const resolvedMode = resolveAppearanceMode(preference.mode, systemDark);
  const label = formatAppearanceLabel(preference);

  return {
    palette: preference.palette,
    mode: preference.mode,
    resolvedMode,
    label,
    setPalette,
    setMode,
  };
}
