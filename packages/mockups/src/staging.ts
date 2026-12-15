// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const authenticatorIconUrl = new URL("./assets/authenticator-icon.webp", import.meta.url).href;

export const deployments = [
  { id: 184, target: "Staging", project: "web", branch: "main", sha: "41d07e3", age: "4 min ago", duration: "38s" },
  { id: 183, target: "Production", project: "api", branch: "main", sha: "9f2c1ab", age: "22 min ago", duration: "46s" },
  { id: 182, target: "Staging", project: "web", branch: "fix/sync", sha: "c80be52", age: "1 hr ago", duration: "42s" },
] as const;
