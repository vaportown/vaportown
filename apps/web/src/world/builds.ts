// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Clip, Grid, Reply } from "./model";
import type { Settings } from "./score";

// Each worker processes ordered messages. Bound its queue to one build of
// each kind. While a slider moves, keep only the newest requested settings.
export class Builds {
  // A scan comes with a small pose table. Changes to depth or pace
  // sample it directly, so only its grid needs a worker request.
  constructor(readonly captured = false) {}

  clip?: Extract<Reply, Clip>;
  grid: Omit<Extract<Reply, Grid>, "cells"> | undefined;
  buildingGrid = false;
  buildingClip = false;

  get busy() {
    return this.buildingGrid || this.buildingClip;
  }

  request(v: Settings, send: (command: Grid | Clip) => void) {
    const clip = this.clip;
    if (
      !this.captured &&
      !this.buildingClip &&
      (!clip || clip.mode !== v.mode || clip.wind !== v.breeze || clip.physics !== v.physics)
    ) {
      this.buildingClip = true;
      send({ kind: "clip", mode: v.mode, physics: v.physics, wind: v.breeze });
    }
    if (!this.buildingGrid && this.grid?.level !== v.level) {
      // Building B replaces A inside the CPU renderer. A quick A–B–A
      // slider change must still rebuild A after B arrives.
      this.grid = undefined;
      this.buildingGrid = true;
      send({ kind: "grid", level: v.level });
    }
  }

  receive(data: Extract<Reply, Grid | Clip>, v: Settings) {
    if (data.kind === "grid") {
      this.buildingGrid = false;
      // Only retain counters. The buffer is already on the GPU or
      // resident in the worker. A duplicate can cost over 13 MiB.
      if (data.level === v.level) this.grid = { kind: "grid", level: data.level, count: data.count, ms: data.ms };
    } else {
      this.buildingClip = false;
      if (data.mode === v.mode && data.wind === v.breeze && data.physics === v.physics) this.clip = data;
    }
  }
}
