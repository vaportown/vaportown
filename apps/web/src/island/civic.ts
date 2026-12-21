// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { draw, Residents } from "./civic-people";
import { bayCapacity, phases, taxiLoad } from "./bay";
import { colonyNames as roles, firstPolicy, launchPower, type CivicEnv, type CivicPolicy, type CivicReport } from "./civic-types";
import { dawn } from "./journal";
import { day, daylight } from "./model";

// Four market clearings per day. One crew handles an entire block of
// apartments. All power accounting, including the grid, is in home loads.
const shiftLength = day / 4, block = 58, cycle = 8;
const opening: CivicEnv = { housing: 399, jobs: 392, open: 10, routes: 10, stock: 54, power: 432, storm: 0, built: 0 };
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi));

interface Flight {
  id: number;
  start: number;
  lunar: boolean;
  passenger: boolean;
  docked: boolean;
  ticket: number;
}

interface Colony {
  district: number;
  role: number;
  members: number;
  charge: number;
  pulse: number;
  spacing: number;
  profit: number;
  repairs: number;
}

function colony(seed: number, role: number): Colony {
  return { district: [0, 4, 5, 8, 1][role]!, role, members: 64, charge: 85,
    pulse: 85 + draw(seed, role) % 31, spacing: 85 + draw(seed, role + 5) % 31,
    profit: 0, repairs: 0 };
}

export class Civic {
  private readonly seed: number;
  private readonly people: Residents;
  private readonly flocks: Colony[];
  private readonly flights: Flight[] = [];
  private readonly events: CivicReport["events"] = [];
  private readonly rotations: { arrived: boolean; secure: boolean; fogDays: number; margin: number }[] = [];
  private elapsed = 0;
  private shift = 0;
  private cached: CivicReport | undefined;
  private baseHousing = 0;
  private baseJobs = 0;
  private jobs = 0;
  private commissioned = 350 * block;
  private completed = 0;
  private homes = 0;
  private grid = 0;
  private substations = 0;
  private expansion = false;
  private kits = 6;
  private credit = 0;
  private freight = 0;
  private rent = 16;
  private launches = 0;
  private returns = 0;
  private launchTick = -1;
  private station = 0;
  private lunar = 0;
  private taxis = 0;
  private taxiShifts = 0;
  private bay = 0;
  private fog = false;
  private routes = 100;
  private market = 0;
  private concert = 0;
  private goal = 0;
  private boarded = false;
  private onTime = false;
  private secure = true;
  private margin = 0;
  private fogDays = 0;
  private policy = firstPolicy;

  constructor(seed: number) {
    this.seed = seed;
    this.people = new Residents(seed);
    this.flocks = roles.map((_, i) => colony(seed, i));
    this.measure(opening);
    this.log("Lina starts her shift. Give transit priority so she can reach Mateo’s concert tonight.");
  }

  private get date() { return 1 + Math.floor(this.shift / 4); }
  private get served() { return Math.min(this.homes, this.grid, this.people.households); }
  private get away() { return this.flights.find(f => f.passenger); }
  private get hour() {
    const t = (this.elapsed + dawn) % day;
    return Math.floor(t < daylight ? 6 + t / daylight * 12 : 18 + (t - daylight) / (day - daylight) * 12) % 24;
  }

  private log(text: string) {
    this.events.unshift({ day: this.date, text });
    if (this.events.length > 8) this.events.pop();
  }

  // A lease needs both a physical floor in the voxel world and a finished
  // interior. Normalize the two supported map sizes to the same opening city.
  private measure(e: CivicEnv) {
    this.routes = e.routes > 0 ? clamp(Math.floor(e.open * 100 / e.routes), 0, 100) : 0;
    this.homes = Math.min(this.commissioned, Math.floor(23500 * e.housing / (this.baseHousing || opening.housing)));
    this.jobs = Math.floor(36000 * e.jobs / (this.baseJobs || opening.jobs)) + this.market * 8 + this.station * 48;
    if (e.bay) {
      if (e.bay !== this.bay) {
        this.bay = e.bay;
        this.cached = undefined;
        this.log(phases[this.bay] + " opens in the bay.");
      }
      const district = bayCapacity(this.bay);
      this.homes += district.homes;
      this.jobs += district.jobs;
    }
    const front = (this.date - 1) % 14;
    this.fog = front === 6 || front === 7 || e.storm > 0;
    const supply = (428 + 32 * this.substations - (this.fog ? 112 : 0)) * block;
    this.grid = Math.max(0, supply + (e.power - 432) * 3);
    if (!this.shift) this.taxis = this.dispatch(this.grid - this.served);
  }

  private dispatch(power: number) {
    const transit = this.policy.priority === "transit" ? 6 : this.policy.priority === "freight" ? 1 : 3;
    const load = taxiLoad(this.taxiShifts);
    return this.fog ? 0 : Math.floor(Math.min(96, transit * 14 * 24 / load, power / load, this.people.population / 100) * this.routes / 100);
  }

  // Feed the total clock, including after pause and replay. Only a crossed
  // boundary can settle a market or roll a family event. No frame-time debt.
  advance(elapsed: number, policy: CivicPolicy, e: CivicEnv) {
    if (!Number.isSafeInteger(elapsed) || elapsed < this.elapsed || elapsed - this.elapsed > 365 * day) return;
    const hour = this.hour, taxis = this.taxis;
    if (!this.baseHousing && e.housing > 0) this.baseHousing = e.housing;
    if (!this.baseJobs && e.jobs > 0) this.baseJobs = e.jobs;
    this.policy = policy;
    for (let tick = (Math.floor(this.elapsed / shiftLength) + 1) * shiftLength; tick <= elapsed; tick += shiftLength) {
      this.clear(e, tick);
    }
    if (this.flights.length && elapsed !== this.elapsed) this.cached = undefined;
    this.elapsed = elapsed;
    const homes = this.homes, jobs = this.jobs, grid = this.grid, routes = this.routes, fog = this.fog;
    this.measure(e);
    if (hour !== this.hour || taxis !== this.taxis || homes !== this.homes || jobs !== this.jobs || grid !== this.grid ||
      routes !== this.routes || fog !== this.fog || this.cached && this.reason() !== this.cached.reason) this.cached = undefined;
  }

  /** Summarize travel against the last physical survey. Settle each manifest
   * once, preserving the sub-shift clock and every outstanding commitment. */
  year(policy: CivicPolicy, e: CivicEnv) {
    this.advance(this.elapsed, policy, e);
    const before = this.people.population, births = this.people.births, deaths = this.people.deaths;
    const followed = this.people.name;
    for (let i = 0; i < 365 * 4; i++) this.clear(e, -1);
    this.measure(e);
    this.launchTick = -1;
    if (followed !== this.people.name && this.people.population) {
      this.log(this.people.name + " takes over from " + followed + " as the resident to follow.");
    }
    this.log("Year in review · " + (this.people.births - births) + " births, " + (this.people.deaths - deaths) +
      " deaths, " + (this.people.population - before) + " net residents.");
  }

  private clear(e: CivicEnv, tick: number) {
    this.cached = undefined;
    this.shift++;
    if (this.shift % cycle === 0) this.closeRotation();
    if (this.shift % 4 === 0) {
      const access = Math.min(this.routes, Math.floor(100 * this.served / Math.max(1, this.people.households)));
      const old = this.people.name;
      if (this.people.nextDay(this.rent, access, this.jobs, this.homes, !!this.away)) {
        this.log(this.people.population ? this.people.name + " succeeds " + old + " on the family lease." :
          "The last lease closes. Restore homes and supply routes to bring people back.");
      }
      const pressure = this.people.households - this.homes;
      const asking = clamp(16 + Math.round(pressure / 250), 12, 42);
      this.rent += Math.sign(asking - this.rent);
    }
    this.commissioned += this.completed;
    this.completed = 0;
    if (this.expansion) this.substations++;
    this.expansion = false;
    const wasFog = this.fog;
    this.measure(e);
    if (this.fog !== wasFog) this.log(this.fog ? "Fog grounds flights. Solar output drops." : "The flight deck reopens.");
    if (this.fog && this.shift % 4 === 0) this.fogDays++;
    this.land();
    const connected = this.routes >= 50 && e.stock > 0;
    if (connected) this.kits = Math.min(48, this.kits + (this.fog ? 1 : e.stock < 18 ? 2 : 3));
    const arrivals = connected && this.homes > 0 ? Math.min(72, Math.floor((this.jobs - this.people.employed) / 12),
      Math.floor((this.homes + block * 18 - this.people.households) / 10)) : 0;
    for (let i = 0; i < arrivals; i++) this.people.arrive();

    const spare = this.grid - this.served;
    const p = this.policy;
    let power = spare, crews = p.crews;
    if (p.expand && spare < 58 * block && this.kits >= 2) {
      this.kits -= 2;
      crews--;
      this.expansion = true;
      if (spare < 8 * block) this.log("Two kits diverted to restart the grid next shift.");
    }
    this.taxis = this.dispatch(power);
    power -= this.taxis * taxiLoad(this.taxiShifts);
    if (this.bay) this.taxiShifts += this.taxis;
    const slot = p.priority === "transit" && this.freight >= 3 && !this.fog ? launchPower : 0;
    let construction = 0, cargo = 0;
    for (let i = 0; i < crews && this.routes >= 50; i++) {
      const next = this.credit + p.housing, home = next >= 100;
      const kits = home ? 1 : 2, load = (home ? 8 : 12) * block;
      if (this.kits < kits + (p.reserve ? 2 : 0) || power - slot < load) break;
      this.credit = next % 100;
      // Decline a speculative job if the vacancy rate is already high.
      if (home && this.commissioned > this.people.households * 1.12 || !home && this.freight >= 12) continue;
      this.kits -= kits;
      power -= load;
      if (home) {
        this.completed += block * 8;
        construction++;
      } else {
        this.freight++;
        cargo++;
      }
    }
    const eligible = this.tenancy();
    this.secure &&= eligible;
    if (!this.fog && this.routes >= 60 && power >= launchPower && this.freight >= 3) {
      this.launch(tick);
      power -= launchPower;
    }
    this.service(power, construction, cargo, e.built);
    // Each weekly performance has one pickup deadline. Once it passes,
    // changing the charging order cannot rewrite the family's evening.
    if (this.shift % 28 === 2 && this.people.name === "Lina" && this.people.profile().children) {
      const connected = !this.away && this.routes >= 80 && this.taxis >= 45 && this.people.balance >= 4;
      this.concert = connected ? this.date : -this.date;
      if (connected) {
        this.people.transact(-4);
        this.log("Transit gets the charging slot. Lina reaches the concert before the first song.");
      } else if (this.away) this.log("Lina hears the concert from orbit.");
      else this.log("Lina misses the concert. Give transit priority before next week’s pickup.");
    }
  }

  private tenancy() {
    return this.served >= this.people.households * .9 && this.people.balance >= this.rent;
  }

  private ticket() { return 2 * (this.policy.fare + 2); }
  private affordable() { return this.ticket() * 5 <= this.people.pay * 7 && this.people.balance >= this.ticket(); }

  private launch(tick: number) {
    const passenger = !this.boarded && !this.away && this.station > 0 && this.shift % cycle < 4 &&
      this.affordable() && this.tenancy() && (this.policy.priority !== "freight" || this.station >= 3);
    const lunar = !passenger && this.station >= 6 && (this.launches + 1) % 5 === 0;
    const ticket = passenger ? this.ticket() : 0;
    this.freight -= 3;
    this.launchTick = tick;
    this.flights.push({ id: ++this.launches, start: this.shift, lunar, passenger, ticket, docked: false });
    if (passenger) {
      this.people.transact(-ticket);
      this.boarded = true;
      this.log(this.people.name + " boards flight " + this.launches + " · $" + ticket + " including both connections.");
    } else if (this.launches === 1 || lunar) {
      this.log(lunar ? "A lunar survey leaves with twelve shifts of provisions." : "The first station section lifts off.");
    }
  }

  private land() {
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i]!, age = this.shift - f.start;
      if (!f.docked && age >= (f.lunar ? 5 : 1)) {
        f.docked = true;
        if (!f.lunar && this.station < 24 && (this.station < 6 || f.id % 3 === 0)) {
          this.station++;
          if (this.station === 1) this.log("The station opens. Passenger rotations can begin.");
          if (this.station === 6) this.log("A sixth module adds a lunar transfer dock.");
        }
      }
      const due = f.lunar ? 12 : 4;
      if (age < due || this.fog || this.routes < 60) continue;
      this.flights.splice(i, 1);
      this.returns++;
      this.kits = Math.min(48, this.kits + (f.lunar ? 6 : 3));
      if (f.lunar) {
        this.lunar++;
        this.log("Lunar samples traded for six fabrication kits.");
      } else if (f.passenger) {
        this.onTime = this.boarded && age === due;
        // Two remote shifts receive a hazard premium on safe return.
        this.people.transact(8);
        this.margin += f.ticket - 4 - 16; // Both connections, then shuttle maintenance.
        this.log(this.people.name + (this.onTime ? " makes the connection home." : " returns after a missed connection."));
      }
    }
  }

  // One round trip per two-day window. The first sustained service earns
  // a permanent milestone. Fog can cost one arrival, never the family lease.
  private closeRotation() {
    if (this.goal < 7) {
      this.rotations.push({ arrived: this.onTime, secure: this.secure, fogDays: this.fogDays, margin: this.margin });
      if (this.rotations.length > 7) this.rotations.shift();
      const funded = this.rotations.reduce((sum, r) => sum + r.margin, 0) >= 0;
      const successes = funded ? this.rotations.filter(r => r.arrived && r.secure).length : 0;
      this.goal = Math.min(6, successes);
      if (successes >= 6 && this.rotations.every(r => r.secure) && this.rotations.length === 7 &&
        this.rotations.reduce((sum, r) => sum + r.fogDays, 0) >= 2) {
        this.goal = 7;
        this.log("A ticket home · seven rotations through fog, with rent and maintenance paid.");
      }
    }
    this.boarded = this.onTime = false;
    this.secure = true;
    this.margin = 0;
    this.fogDays = 0;
  }

  private service(power: number, builds: number, cargo: number, floors: number) {
    const footfall = this.taxis >= 30 && this.routes >= 80;
    const old = this.market;
    this.market = clamp(this.market + (footfall ? 1 : -1), 0, 20);
    if (old === 11 && this.market === 12) this.log("Three busy days bring a night market and a drone repair shop.");
    if (old === 1 && !this.market) this.log("The night market loses its last customers.");
    const work = [builds + Number(floors > 0), Math.ceil(this.taxis / 20), this.market >= 12 ? 2 : 1,
      cargo + Number(this.returns > 0), this.station > 0 && !this.fog ? 2 : 0];
    const count = this.flocks.length;
    for (let i = 0; i < count; i++) {
      const c = this.flocks[i]!, jobs = work[c.role]!;
      if (power >= block) {
        c.charge = Math.min(100, c.charge + 24);
        power -= block;
      }
      const drain = 10 + Math.floor(c.spacing / 10);
      if (!jobs || c.charge < drain) continue;
      c.charge -= drain;
      c.profit += jobs;
      if (draw(this.seed ^ i, this.shift) % 13 === 0) c.members = Math.max(16, c.members - 1);
      if (c.members < 64 && this.market >= 12 && c.profit >= 2) {
        c.members++;
        c.repairs++;
        c.profit -= 2;
      }
      if (c.profit >= 22 && c.members >= 60 && this.kits > 3 && this.flocks.length < 20) {
        // A new pad needs spare parts, spare charge and a founding swarm.
        const r = draw(this.seed ^ this.shift, i);
        c.profit -= 22;
        this.kits -= 1;
        c.members -= 24;
        this.flocks.push({ ...c, district: (c.district + 1 + r % 8) % 9, members: 24,
          repairs: 0, profit: 0, pulse: clamp(c.pulse + r % 11 - 5, 80, 120),
          spacing: clamp(c.spacing + (r >>> 8) % 11 - 5, 80, 120) });
        this.log(roles[c.role] + " split. A new pad inherits their light pattern.");
      }
    }
  }

  private reason() {
    if (this.routes < 60) return "Reconnect district routes to the launch deck";
    if (this.fog) return "Fog holds flights and cuts solar power";
    if (this.grid - this.served < launchPower) return this.policy.expand ? "Reserve two kits for grid expansion" : "Enable grid expansion to power departures";
    if (!this.tenancy()) return "Add housing to protect the family lease";
    if (!this.people.pay) return "Waiting for a working family member";
    if (!this.affordable()) return "Lower the fare. The round trip exceeds the family budget";
    if (this.ticket() < 20) return "Set a fare of at least $8 to cover maintenance";
    if (this.policy.housing === 100) return "Assign some crews to freight for a launch";
    if (this.away) return this.people.name + " has a reserved return seat";
    if (this.goal === 7) return "A ticket home · service sustained through fog";
    if (this.boarded) return "Next passenger booking opens in " + (cycle - this.shift % cycle) + " shifts";
    if (this.policy.priority === "freight" && this.station < 3) return "Choose transit to open passenger seats sooner";
    return "Load three freight lots for " + (this.station ? "the next rotation" : "the first station section");
  }

  private person(): CivicReport["person"] {
    const { children, ...who } = this.people.profile();
    const hour = this.hour, flight = this.away;
    const at = (pose: CivicReport["person"]["pose"] & string, activity: string, district = who.home) =>
      ({ ...who, pose, activity, district });
    if (!this.people.population) return at("rest", "Waiting for new tenants");
    if (flight) {
      if (!flight.docked) return at("ferry", "On the launch ferry", 8);
      if (this.shift - flight.start >= 3 && !this.fog) return at("ferry", "Returning from orbit", 8);
      return at("orbit", this.fog ? "Waiting for a return window" : "Wiring the station", 8);
    }
    if (hour < 6 || hour >= 22) return at("rest", "Sleeping");
    if (hour < 8 && children) return at("walk", "Walking to school");
    if (hour < 17) {
      if (who.age < 18) return at("work", "Studying");
      if (!who.wage) return at("rest", "Caring for family");
      if (this.routes < 60) return at("walk", "Waiting for the ferry");
      if (hour < 10) return at("walk", "Taking the T Third");
      return at("work", this.market >= 12 && this.date % 3 === 0 ? "Repairing drones" : "Working at the yard", who.work);
    }
    if (hour < 19 && this.concert === -this.date) return at("walk", "Waiting for a taxi", who.work);
    if (hour < 19 && this.concert === this.date) return at("rest", "At the concert", 0);
    if (hour < 19 && children && this.shift % 28 === 1) return at("walk", "Heading to the taxi stand", who.work);
    if (hour < 19 && children && this.routes >= 60) return at("walk", "At music class", 8);
    if (this.market >= 12 && this.routes >= 60) return at("walk", "At the night market", 0);
    return at("rest", "At home");
  }

  report(): CivicReport {
    if (this.cached) return this.cached;
    const age = this.elapsed % shiftLength / shiftLength;
    const flights = this.flights.map(({ id, start, lunar, passenger, docked }) =>
      ({ id, age: this.shift - start + age, lunar, passenger, docked }));
    const p = this.people, served = this.served, waiting = p.households - served;
    const employed = Math.min(this.jobs, p.employed);
    const pressure = clamp(Math.round((p.households - this.homes) / block + (this.jobs - employed) / 500), -100, 100);
    const demand = clamp(Math.floor(100 * served / Math.max(p.households, 1)) - Math.floor((100 - this.routes) / 2), 0, 100);
    let pop = 0, work = 0;
    const districts = Array.from(p.local, (population, i) => {
      const workforce = p.workforce[i]!;
      const queued = Math.floor((pop + population) * waiting / Math.max(1, p.population)) - Math.floor(pop * waiting / Math.max(1, p.population));
      const jobs = p.employed ? Math.floor((work + workforce) * this.jobs / p.employed) - Math.floor(work * this.jobs / p.employed)
        : Math.floor(this.jobs * (i + 1) / 9) - Math.floor(this.jobs * i / 9);
      pop += population;
      work += workforce;
      return { population, jobs, waiting: queued };
    });
    this.cached = {
      day: this.date, population: p.population, households: p.households, served, waiting,
      births: p.births, deaths: p.deaths, jobs: this.jobs, employed, rent: this.rent, kits: this.kits,
      grid: this.grid, freight: this.freight, launches: this.launches, returns: this.returns,
      station: this.station, lunar: this.lunar, drones: this.flocks.reduce((a, c) => a + c.members, 0),
      flights, homes: this.homes, commuters: p.commuters(this.hour, this.routes),
      fogDays: this.fogDays + this.rotations.slice(-6).reduce((sum, r) => sum + r.fogDays, 0),
      colonies: this.flocks.length, flocks: this.flocks.map(c => ({ district: c.district, pulse: c.pulse / 100,
        spacing: c.spacing / 100, battery: c.charge / 100, role: c.role, members: c.members })),
      taxis: this.fog ? 0 : this.taxis, fog: this.fog,
      ...(this.bay && { taxiShifts: this.taxiShifts }),
      pressure, demand, launchTick: this.launchTick, goal: this.goal, reason: this.reason(),
      person: this.person(), events: this.events.slice(), districts,
    };
    return this.cached;
  }

  digest() {
    let n = this.people.digest();
    const state = JSON.stringify(this, (key, value) => key === "people" || key === "cached" ? undefined : value);
    for (let i = 0; i < state.length; i++) n = Math.imul(n ^ state.charCodeAt(i), 16777619);
    return n >>> 0;
  }
}
