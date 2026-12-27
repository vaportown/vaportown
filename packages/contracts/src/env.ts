// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

export interface RuntimeConfig {
  readonly appOrigin: string;
  readonly emailFrom: string;
  readonly authMode: "live" | "dev";
}
