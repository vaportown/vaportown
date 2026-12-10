// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const SYSTEM_PATHS = ["/systems", "/systems/check-a-guide"] as const;
export type SystemPath = typeof SYSTEM_PATHS[number];

export function systemsLlmsSection(origin: string): string {
  return `## Work systems\n- [Work systems](${origin}/systems.md)\n- [Check a guide after each release](${origin}/systems/check-a-guide.md)`;
}
