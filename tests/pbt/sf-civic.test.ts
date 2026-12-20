// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Civic } from "../../apps/web/src/island/civic.ts";
import { Residents } from "../../apps/web/src/island/civic-people.ts";
import { firstPolicy, type CivicEnv, type CivicPolicy, type CivicReport } from "../../apps/web/src/island/civic-types.ts";
import { day } from "../../apps/web/src/island/model.ts";

const bay: CivicEnv = { housing: 399, jobs: 392, open: 10, routes: 10, stock: 54, power: 432, storm: 0, built: 1 };
const shift = day / 4;

function check(r: CivicReport) {
  assert.equal(r.served + r.waiting, r.households);
  assert.equal(r.served, Math.min(r.households, r.grid, r.homes!));
  assert.ok(r.employed <= Math.min(r.jobs, r.population));
  assert.ok(r.households <= r.population && r.population <= r.households * 5);
  assert.ok(r.kits >= 0 && r.kits <= 48 && r.freight >= 0 && r.freight <= 12);
  assert.ok(r.pressure >= -100 && r.pressure <= 100 && r.demand >= 0 && r.demand <= 100);
  assert.equal(r.districts.length, 9);
  for (const k of ["jobs", "population", "waiting"] as const) {
    assert.equal(r.districts.reduce((n, d) => n + d[k], 0), r[k]);
  }
  assert.equal(r.launches - r.returns, r.flights!.length);
  assert.equal(new Set(r.flights!.map(f => f.id)).size, r.flights!.length);
  assert.ok(r.flights!.filter(f => f.passenger).length <= 1);
  assert.equal(r.colonies, r.flocks!.length);
  assert.equal(r.drones, r.flocks!.reduce((n, f) => n + f.members!, 0));
  assert.ok(r.flocks!.every(f => f.battery >= 0 && f.battery <= 1 && f.spacing >= .8 && f.spacing <= 1.2));
  assert.ok(r.events.length <= 8 && r.events.every(e => e.day <= r.day));
}

test("seeded households, jobs and trips survive pauses, repeated reports and different batch boundaries", () => {
  fc.assert(fc.property(
    fc.nat(2 ** 31 - 1), fc.integer({ min: 1, max: 61 * shift }), fc.integer({ min: 0, max: 100 }),
    fc.integer({ min: 1, max: 8 }), fc.boolean(), fc.integer({ min: 1, max: 60 }),
    (seed, duration, housing, crews, reserve, fare) => {
      const whole = new Civic(seed), interrupted = new Civic(seed);
      const policy = { ...firstPolicy, housing, crews, reserve, fare };
      whole.advance(duration, policy, bay);
      for (let t = 0; t < duration; t += 907) {
        interrupted.advance(t, policy, bay);
        check(interrupted.report());
      }
      interrupted.advance(duration, policy, bay);
      interrupted.advance(duration, policy, bay);
      for (const invalid of [-1, NaN, Infinity, .5, Number.MAX_SAFE_INTEGER]) interrupted.advance(invalid, policy, bay);
      assert.deepEqual(interrupted.report(), whole.report());
      assert.equal(interrupted.digest(), whole.digest());
    },
  ), { numRuns: 8 });
});

test("an occupied lease requires a standing floor and grid power, even after a building is removed", () => {
  const c = new Civic(42);
  c.advance(0, firstPolicy, bay);
  const first = c.report();
  assert.ok(first.population > 50000 && first.taxis > 0 && first.commuters! > 0);
  assert.equal(first.person.name, "Lina");
  assert.equal(first.person.home, 4);
  assert.equal(first.person.work, 8);
  c.advance(shift, firstPolicy, { ...bay, housing: 0, open: 0 });
  const closed = c.report();
  check(closed);
  assert.equal(closed.served, 0);
  assert.equal(closed.commuters, 0);
  assert.equal(closed.taxis, 0);
  assert.equal(closed.person.activity, "Waiting for the ferry");
  c.advance(2 * shift, firstPolicy, bay);
  assert.ok(c.report().served > 0);
  assert.ok(first.taxis > 0 && first.served > 0);
});

test("a passenger keeps both legs of the same ticket while a storm delays the return", () => {
  const c = new Civic(1);
  let t = 0;
  while (t < 10 * day && !c.report().flights!.some(f => f.passenger)) {
    t += shift;
    c.advance(t, firstPolicy, bay);
  }
  const booked = c.report(), seat = booked.flights!.find(f => f.passenger)!;
  assert.ok(seat && !seat.docked && seat.age === 0);
  assert.equal(booked.launchTick, t);
  c.advance(t + shift / 2, firstPolicy, bay);
  assert.equal(c.report().flights!.find(f => f.passenger)!.age, .5);
  c.advance(t + shift, firstPolicy, bay);
  assert.equal(c.report().person.pose, "orbit");
  c.advance(t + 5 * shift, firstPolicy, { ...bay, storm: 90 });
  const held = c.report();
  check(held);
  assert.equal(held.flights!.find(f => f.passenger)!.id, seat.id);
  assert.equal(held.person.pose, "orbit");
  assert.equal(held.taxis, 0);
  assert.equal(held.fog, true);
  c.advance(t + 6 * shift, firstPolicy, bay);
  const home = c.report();
  check(home);
  assert.ok(!home.flights!.some(f => f.id === seat.id));
  assert.ok(home.returns > held.returns);
  assert.ok(home.events.some(e => e.text.includes("missed connection")));
});

test("changing the charging order can save an appointment until its pickup deadline", () => {
  const early = new Civic(1), late = new Civic(1);
  const transit = { ...firstPolicy, priority: "transit" as const };
  early.advance(2 * shift, transit, bay);
  late.advance(2 * shift, firstPolicy, bay);
  late.advance(2 * shift, transit, bay);
  assert.equal(early.report().person.activity, "At the concert");
  assert.equal(late.report().person.activity, "Waiting for a taxi");
  assert.equal(late.report().person.balance - early.report().person.balance, 4);
  assert.ok(early.report().taxis > late.report().taxis);
});

test("the same city can protect affordable service, sell only freight, or spend every crew on homes", () => {
  function run(policy: Partial<CivicPolicy>) {
    const c = new Civic(3);
    c.advance(31 * day, { ...firstPolicy, ...policy }, bay);
    check(c.report());
    return c.report();
  }
  const healthy = run({});
  assert.equal(healthy.goal, 7);
  assert.ok(healthy.lunar! > 0 && healthy.station >= 6 && healthy.colonies > 5);
  assert.equal(run({ fare: 60 }).goal, 0);
  assert.equal(run({ fare: 1 }).goal, 0);
  assert.equal(run({ housing: 100 }).launches, 0);
  assert.ok(run({ expand: false }).launches < healthy.launches);
  assert.ok(run({ priority: "transit" }).taxis > run({ priority: "freight" }).taxis);
});

test("annual summaries preserve births, deaths, lease accounts, the part-shift clock and outstanding cargo", () => {
  const live = new Civic(7), annual = new Civic(7);
  const start = 6 * shift + 694;
  for (const c of [live, annual]) c.advance(start, firstPolicy, bay);
  live.advance(start + day * 365, firstPolicy, bay);
  annual.year(firstPolicy, bay);
  const { events, launchTick, ...summary } = annual.report();
  check(annual.report());
  assert.equal(summary.day, 367);
  assert.ok(summary.births > 0 && summary.deaths > 0 && summary.person.age === 33);
  assert.ok(events[0]!.text.startsWith("Year in review"));
  assert.equal(launchTick, -1);
  assert.deepEqual({ ...summary, events: live.report().events, launchTick: live.report().launchTick }, live.report());
  annual.advance(start + shift, firstPolicy, bay);
  assert.equal(annual.report().day, 367);
  check(annual.report());
});

test("a planned birth takes 270 days and starts a new food and childcare bill on arrival", () => {
  const family = new Residents(10, 1);
  const tomorrow = () => family.nextDay(12, 100, 20, 20, false);
  // Seed 10 starts a pregnancy at the lease review on day 365.
  for (let d = 1; d < 634; d++) tomorrow();
  assert.equal(family.births, 0);
  const before = family.balance;
  tomorrow();
  assert.equal(family.births, 1);
  assert.equal(family.profile().children, 2);
  assert.equal(family.balance - before, 18);
  tomorrow();
  assert.equal(family.balance - before, 24);
});

test("a child inherits the lease, the last tenant can die, and a later arrival starts a new account", () => {
  const family = new Residents(29, 1);
  const successors: string[] = [];
  for (let i = 0; i < 120 * 365; i++) if (family.nextDay(36, 0, 0, 0, false)) successors.push(family.name);
  assert.deepEqual(successors, ["Mateo", "No residents"]);
  assert.equal(family.deaths, 2);
  assert.equal(family.balance, 0);
  assert.equal(family.population, 0);
  assert.equal(family.employed, 0);
  assert.equal(family.households, 0);
  assert.equal(family.profile().age, 0);
  family.arrive();
  assert.equal(family.households, 1);
  assert.ok(family.balance > 0 && family.profile().age >= 18);
});
