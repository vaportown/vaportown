// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const modelChoices = [
  "auto", "frontier", "standard", "light",
  "fable", "astra", "carbon", "opus", "neon", "sol", "sonnet", "terra", "hydrogen",
] as const;

type ModelChoice = (typeof modelChoices)[number];
const choices: ReadonlySet<string> = new Set(modelChoices);
const dispatchKeys = new Set(["host_id", "project", "cwd", "prompt", "route"]);

interface ModelDispatch {
  host_id: string;
  project?: string | null;
  cwd?: string | null;
  prompt: string;
  route: { choice: ModelChoice; ultra: boolean };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The relay checks the selected host before forwarding the prompt unchanged. */
export function isModelDispatch(value: unknown, hostId: string): value is ModelDispatch {
  if (!record(value) || value.host_id !== hostId || Object.keys(value).some(key => !dispatchKeys.has(key))) return false;
  if (typeof value.prompt !== "string" || !value.prompt.trim()) return false;
  if ([value.project, value.cwd].some(field => field != null && typeof field !== "string")) return false;
  const route = value.route;
  return record(route) && Object.keys(route).every(key => key === "choice" || key === "ultra") &&
    typeof route.choice === "string" && choices.has(route.choice) && typeof route.ultra === "boolean";
}

interface HostFeature { name: string; levels: string[] }
interface HostCapabilities { host: string; features: HostFeature[]; version?: string }

const featureName = /^[a-zA-Z0-9._-]{1,128}$/;
function identifier(value: unknown): value is string {
  return typeof value === "string" && featureName.test(value);
}

/** Only the public feature list is needed to choose a model on a paired host. */
export function hostCapabilities(value: unknown, host: string): HostCapabilities | null {
  if (!record(value) || value.host !== host || !Array.isArray(value.features) || value.features.length > 256) return null;
  const features: HostFeature[] = [];
  for (const item of value.features) {
    if (!record(item) || !identifier(item.name)) return null;
    const levels = item.levels === undefined ? [] : item.levels;
    if (!Array.isArray(levels) || levels.length > 64 || !levels.every(identifier)) return null;
    features.push({ name: item.name, levels });
  }
  const result: HostCapabilities = { host, features };
  if (value.version !== undefined) {
    if (typeof value.version !== "string" || !/^[0-9]+[.][0-9]+[.][0-9]+(?:[-+][0-9A-Za-z.+-]+)?$/.test(value.version) ||
        value.version.length > 128) return null;
    result.version = value.version;
  }
  return result;
}
