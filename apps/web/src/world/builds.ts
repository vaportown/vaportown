// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { outfit } from "./wardrobe";
import type { Clip, Grid, Reply, Geometry } from "./model";
import type { Settings } from "./score";

// Each worker processes ordered messages. Bound its queue to one build of
// each kind. While a slider moves, keep only the newest requested settings.
export class Builds {
  // A scan comes with a small pose table. Changes to depth or pace
  // sample it directly, so only its grid needs a worker request.
  constructor(readonly captured = false) {}

  clip?: Extract<Reply, Clip>;
  grid: Omit<Extract<Reply, Grid>, "cells" | "geometry"> | undefined;
  private pending: Geometry | undefined;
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
    const wear = this.captured ? outfit : v.wear;
    const shape = this.captured ? 0 : v.shape;
    if (
      !this.buildingGrid &&
      (this.grid?.level !== v.level || (this.grid.wear ?? outfit) !== wear || (this.grid.shape ?? 0) !== shape)
    ) {
      // Building B replaces A inside the CPU renderer. A quick A–B–A
      // slider change must still rebuild A after B arrives.
      this.grid = undefined;
      this.buildingGrid = true;
      send({ kind: "grid", level: v.level, ...(wear !== outfit ? { wear } : {}), ...(shape ? { shape } : {}) });
    }
  }

  receive(data: Extract<Reply, Grid | Clip>, v: Settings): Geometry | undefined {
    if (data.kind === "grid") {
      this.buildingGrid = false;
      // Only retain counters. The buffer is already on the GPU or
      // resident in the worker. A duplicate can cost over 13 MiB.
      // A stale resolution can carry the only copy of the new clothing
      // mesh. Commit it with the first matching grid, in worker order.
      if (data.geometry) this.pending = data.geometry;
      const wear = data.wear ?? outfit,
        shape = data.shape ?? 0;
      if (
        data.level === v.level &&
        wear === (this.captured ? outfit : v.wear) &&
        shape === (this.captured ? 0 : v.shape)
      ) {
        this.grid = { kind: "grid", level: data.level, wear, shape, count: data.count, ms: data.ms };
        const geometry = this.pending;
        this.pending = undefined;
        return geometry;
      }
    } else {
      this.buildingClip = false;
      if (data.mode === v.mode && data.wind === v.breeze && data.physics === v.physics) this.clip = data;
    }
  }
}
