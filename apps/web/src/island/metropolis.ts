// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Civic } from "./civic";
import { flightTechnology } from "./bay";
import { firstPolicy, validPolicy, type CivicEnv } from "./civic-types";
import { historyLimit, yearLimit, type CityAction } from "./journal";
import { bayOffset, day, urbanInts, type Kernel, type View } from "./model";

/** Shared by live play and recovery. Views and camera requests never advance the city. */
export class Metropolis {
  readonly history: CityAction[] = [];
  readonly people: Civic;
  private policy = firstPolicy;
  private elapsed = 0;
  private steps = 0;
  private years = 0;
  private liftoff = -1;

  get clock() { return this.elapsed; }

  constructor(private w: Kernel, seed: number) {
    this.people = new Civic(seed);
    this.sync();
    this.people.advance(0, this.policy, this.environment());
  }

  private sync() {
    const { housing, crews, reserve, expand } = this.policy;
    const { pressure, demand, taxiShifts } = this.people.report();
    this.w.civic!(this.elapsed, housing, crews, +reserve, +expand, pressure, demand, flightTechnology(taxiShifts ?? 0));
  }

  private environment(): CivicEnv {
    const w = this.w;
    const u = new Int32Array(w.memory.buffer, w.urban!(), urbanInts);
    const a = new Int32Array(w.memory.buffer, w.pulse!(), 3);
    return {
      housing: u[183]!, jobs: u[184]!, stock: u[2]!, power: u[7]!, built: u[0]!,
      open: a[0]!, routes: a[1]!, storm: a[2]!,
      bay: u[bayOffset]!,
    };
  }

  apply(action: CityAction) {
    const { change } = action;
    if (this.history.length >= historyLimit) return false;
    if (change === "year" ? this.years >= yearLimit : !validPolicy(change)) return false;
    this.settle();
    if (change === "year") {
      this.years++;
      this.sync();
      this.people.year(this.policy, this.environment());
      if (this.people.report().taxiShifts !== undefined) this.sync();
      this.w.future!(1);
      this.liftoff = -1;
    } else {
      this.policy = change;
    }
    this.sync();
    this.settle();
    this.history.push(action);
    return true;
  }

  step() {
    this.elapsed += this.policy.tempo;
    this.sync();
    this.w.step();
    // Publish exactly on the step crossing each market boundary. Otherwise
    // sample at most half a second apart, including between tempo changes.
    this.steps++;
    if (this.steps % 15 === 0 || this.elapsed % (day / 4) < this.policy.tempo) this.settle();
  }

  private settle() {
    const before = this.people.report().launchTick;
    this.people.advance(this.elapsed, this.policy, this.environment());
    const after = this.people.report().launchTick;
    if (before !== after) this.liftoff = after < 0 ? -1 : this.steps;
  }

  view(v: View) {
    v.civic = this.people.report();
    v.policy = this.policy;
    v.elapsed = this.elapsed;
    v.tempo = this.policy.tempo;
    if (this.liftoff >= 0) v.launchAge = this.steps - this.liftoff;
  }

  digest() {
    let d = this.people.digest() ^ this.elapsed;
    const p = this.policy;
    for (const n of [p.tempo, p.housing, p.crews, +p.reserve, +p.expand, p.fare, ["balanced", "transit", "freight"].indexOf(p.priority)]) {
      d = Math.imul(d ^ n, 16777619);
    }
    return d;
  }
}
