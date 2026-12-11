// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const SYSTEM_PATHS = [
  "/systems",
  "/systems/check-a-guide",
  "/systems/editorial-missions",
] as const;
export type SystemPath = (typeof SYSTEM_PATHS)[number];

export function systemsLlmsSection(origin: string): string {
  return [
    "## Work systems",
    `- [Work systems](${origin}/systems.md)`,
    `- [Check a guide after each release](${origin}/systems/check-a-guide.md)`,
    `- [Maintain a buildlog and vision manifesto with standing Missions](${origin}/systems/editorial-missions.md)`,
  ].join("\n");
}
