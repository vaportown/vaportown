// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Keep leases in stable slots. A household's five seats share the lease,
// food, care and earnings. Person IDs survive moves and are never recycled.
const capacity = 32768, seats = 5, year = 365;
const districts = [4, 3, 1, 5, 8, 1, 4, 5, 0, 2, 6, 7];
const employers = [8, 4, 0, 1, 0, 2, 0, 1, 7, 8, 6, 3, 5];
const names = ["Noa", "Mira", "Jay", "Toni", "Kai", "Ash", "Rey", "Ari", "Emi", "Sasha"];

// Counter-based draws leave every other family on its original path if
// a specific resident moves, changes plans or misses a shift.
export function draw(seed: number, key: number) {
  let n = seed ^ Math.imul(key, 0x9e3779b9);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

export class Residents {
  private readonly seed: number;
  private readonly id = new Uint32Array(capacity * seats);
  private readonly parent = new Uint32Array(capacity * seats);
  private readonly born = new Int32Array(capacity * seats);
  private readonly work = new Uint8Array(capacity * seats);
  private readonly wage = new Uint8Array(capacity * seats);
  private readonly outbound = new Uint8Array(capacity * seats);
  private readonly inbound = new Uint8Array(capacity * seats);
  private readonly departures = new Int32Array(24);
  private readonly home = new Uint8Array(capacity);
  private readonly heir = new Uint32Array(capacity);
  private readonly pregnant = new Uint32Array(capacity);
  private readonly coins = new Float64Array(capacity);
  private readonly lastRent = new Float64Array(capacity);
  private readonly lastPay = new Float64Array(capacity);
  private readonly settled = new Int32Array(capacity);
  private readonly free: number[] = [];
  private serial = 0;
  private end = 0;
  private rentIndex = 0;
  private payIndex = 0;
  private followed = 0;
  private day = 1;
  readonly local = new Int32Array(9);
  readonly workforce = new Int32Array(9);
  births = 0;
  deaths = 0;
  population = 0;
  households = 0;
  employed = 0;

  constructor(seed: number, families = 21000) {
    this.seed = seed;
    this.lease(4, 240);
    this.add(0, 32, 0, true);
    this.add(1, 8, 1, false);
    for (let i = 1; i < Math.min(families, capacity); i++) this.arrive(true);
  }

  private lease(home: number, coins: number) {
    const h = this.free.pop() ?? this.end++;
    this.households++;
    this.home[h] = home;
    this.coins[h] = coins;
    this.lastPay[h] = this.payIndex;
    this.lastRent[h] = this.rentIndex;
    this.settled[h] = this.day;
    return h;
  }

  arrive(initial = false) {
    if (this.households === capacity) return;
    const r = draw(this.seed, this.serial + 1);
    const h = this.lease(districts[r % districts.length]!, 100 + r % 500);
    const first = h * seats;
    if (this.followed < 0) this.followed = first;
    const age = 21 + (r >>> 9) % (initial ? 61 : 24);
    this.add(first, age, 0, true);
    if (r % 5 !== 0) this.add(first + 1, age - 3, 0, true);
    const children = age >= 65 ? 0 : age > 28 ? (r >>> 12) % 4 : (r >>> 18) % 2;
    for (let i = 0; i < children; i++) {
      const child = Math.max(age - 43, Math.min(age - 19, 22, 3 * i + draw(r, i) % 15));
      this.add(first + 2 + i, child, this.id[first]!, true);
    }
    // Seed pregnancies already in progress on the opening date.
    if (initial && age <= 40 && children < 3 && h % year >= 97 && r % 10 === 1) {
      this.pregnant[h] = this.id[first]!;
    }
  }

  private age(i: number) {
    return Math.floor((this.day - this.born[i]!) / year);
  }

  private job(i: number, active: boolean) {
    if (active === !!this.wage[i]) return;
    const r = draw(this.seed, this.id[i]!);
    const site = this.id[i] === 1 ? 8 : employers[r % employers.length]!;
    this.work[i] = site;
    this.wage[i] = active ? (this.id[i] === 1 ? 42 : 28 + (r >>> 8) % 31) : 0;
    this.workforce[site]! += active ? 1 : -1;
    this.employed += active ? 1 : -1;
  }

  // School-aged siblings leave at the same hour.
  // Keep the counts by hour instead of evaluating all plans at every step.
  private plan(i: number) {
    if (this.outbound[i]) {
      this.departures[this.outbound[i]!]!--;
      this.departures[this.inbound[i]!]!--;
      this.outbound[i] = 0;
    }
    if (!this.id[i]) return;
    if (this.wage[i]) {
      const r = draw(this.seed, this.id[i]!);
      this.outbound[i] = this.id[i] === 1 ? 9 : 6 + r % 4;
      this.inbound[i] = this.outbound[i]! + 8 + (r >>> 8) % 3;
    } else if (this.age(i) >= 6 && this.age(i) < 18) {
      this.outbound[i] = 7;
      this.inbound[i] = 15;
    } else return;
    this.departures[this.outbound[i]!]!++;
    this.departures[this.inbound[i]!]!++;
  }

  commuters(hour: number, access: number) {
    return Math.floor(this.departures[hour]! * access / 100);
  }

  private add(i: number, age: number, parent: number, hiring: boolean) {
    this.id[i] = ++this.serial;
    this.parent[i] = parent;
    this.born[i] = this.day - age * year;
    this.work[i] = this.home[Math.floor(i / seats)]!;
    this.population++;
    this.local[this.work[i]!]!++;
    if (hiring && age >= 18 && age < 67) this.job(i, true);
    this.plan(i);
  }

  // Every household accrues exactly the same calendar of route availability
  // and rents. Settle only before something changes inside the household.
  private settle(h: number) {
    let mouths = 0, earnings = 0, pension = 0, care = 0;
    for (let i = h * seats; i < (h + 1) * seats; i++) if (this.id[i]) {
      mouths++;
      earnings += this.wage[i]!;
      if (this.age(i) >= 67) pension += 26;
      if (this.age(i) < 4) care += 6;
    }
    const wages = Math.floor(earnings * (this.payIndex - this.lastPay[h]!) / 100);
    const days = this.day - this.settled[h]!;
    this.coins[h]! += wages + days * (pension - 6 * mouths - care) - (this.rentIndex - this.lastRent[h]!);
    this.lastRent[h] = this.rentIndex;
    this.lastPay[h] = this.payIndex;
    this.settled[h] = this.day;
  }

  private move(i: number, to: number) {
    const from = this.home[Math.floor(i / seats)]!, dest = this.home[Math.floor(to / seats)]!;
    this.local[from]!--;
    this.local[dest]!++;
    this.id[to] = this.id[i]!;
    this.born[to] = this.born[i]!;
    this.parent[to] = this.parent[i]!;
    this.work[to] = this.work[i]!;
    this.wage[to] = this.wage[i]!;
    this.outbound[to] = this.outbound[i]!;
    this.inbound[to] = this.inbound[i]!;
    this.outbound[i] = 0;
    this.id[i] = this.wage[i] = 0;
    if (this.followed === i) this.followed = to;
  }

  // Reviews use the lease's anniversary. The second calendar bucket is
  // offset by gestation, so a newborn never needs a daily polling pass.
  nextDay(rent: number, access: number, jobs: number, homes: number, away: boolean) {
    this.day++;
    this.rentIndex += rent;
    this.payIndex += access;
    if (this.followed >= 0) this.settle(Math.floor(this.followed / seats));
    const prior = this.id[this.followed]!;
    for (let h = (this.day + year - 270) % year; h < this.end; h += year) {
      if (!this.pregnant[h]) continue;
      this.settle(h);
      for (let i = h * seats; i < (h + 1) * seats; i++) if (!this.id[i]) {
        this.add(i, 0, this.pregnant[h]!, false);
        this.births++;
        break;
      }
      this.pregnant[h] = 0;
    }
    for (let h = this.day % year; h < this.end; h += year) {
      const start = h * seats;
      if (!this.id[start]) continue;
      this.settle(h);
      const head = this.id[start]!;
      let count = 0, eldest = -1;
      for (let i = start; i < start + seats; i++) if (this.id[i]) {
        const age = this.age(i);
        const roll = draw(this.seed ^ this.day, this.id[i]!);
        const risk = age < 50 ? 7 : age < 67 ? 45 : Math.min(10000, 110 + (age - 67) ** 2 * 7);
        // This ticket includes the return shift. Reassign on the ground.
        const traveling = away && i === this.followed;
        if (!traveling && roll % 10000 < risk) {
          this.job(i, false);
          this.deaths++;
          this.population--;
          this.local[this.home[h]!]!--;
          if (this.id[i] === this.pregnant[h]) this.pregnant[h] = 0;
          this.id[i] = 0;
          this.plan(i);
          continue;
        } else if (!traveling) {
          if (age >= 18) this.job(i, age < 67 && (jobs > this.employed || jobs === this.employed && !!this.wage[i]));
          this.plan(i);
          if (i > start && age >= 21 && this.parent[i] && this.wage[i] && homes > this.households &&
            this.households < capacity && this.coins[h]! >= 500 && !this.pregnant[h]) {
            this.coins[h]! -= 300;
            const address = this.lease(this.work[i]!, 300) * seats;
            this.heir[h] = address + 1;
            this.move(i, address);
            continue;
          }
        }
        if (eldest === -1 || age > this.age(eldest)) eldest = i;
        count++;
      }
      const heir = this.heir[h]! - 1;
      const successor = heir >= 0 && this.id[heir] && this.parent[heir] === head ? heir : -1;
      if (this.followed === start && !away && (!this.id[start] || this.age(start) >= 67) && successor >= 0) {
        this.followed = successor;
        this.settle(Math.floor(successor / seats));
      }
      if (!count) {
        if (successor >= 0) this.coins[Math.floor(successor / seats)]! += Math.max(0, this.coins[h]!);
        this.heir[h] = 0;
        this.households--;
        this.free.push(h);
        if (Math.floor(this.followed / seats) === h) this.followed = this.id[0] ? 0 : this.id.findIndex(Boolean);
        continue;
      }
      // Survivors inherit the joint account and tenancy. The eldest
      // succeeds the leaseholder, including a child with a public guardian.
      if (!this.id[start]) this.move(eldest, start);
      if (Math.floor(this.followed / seats) === h && !this.id[this.followed]) this.followed = start;
      const age = this.age(start);
      if (this.followed === start && age >= 67 && !away) {
        for (let i = start + 1; i < start + seats; i++) if (this.wage[i]) {
          this.followed = i;
          break;
        }
      }
      if (count < seats && !this.pregnant[h] && this.coins[h]! > 180 && age >= 21 && age < 43 &&
        draw(this.day ^ this.seed, h) % 100 < (homes >= this.households ? 18 : 6)) {
        this.pregnant[h] = this.id[start]!;
      }
    }
    return this.id[this.followed] !== prior;
  }

  get balance() { return this.coins[Math.floor(this.followed / seats)] ?? 0; }
  get pay() { return this.wage[this.followed] ?? 0; }
  get name() {
    const id = this.id[this.followed];
    return !id ? "No residents" : id === 1 ? "Lina" : id === 2 ? "Mateo" : names[id % names.length]!;
  }
  transact(amount: number) { this.coins[Math.floor(this.followed / seats)]! += amount; }

  profile() {
    const i = this.followed, h = Math.floor(i / seats);
    if (i < 0) return { name: this.name, age: 0, home: 4, work: 4, family: "No tenants", balance: 0, wage: 0, children: 0 };
    let members = 0, children = 0;
    for (let j = h * seats; j < (h + 1) * seats; j++) if (this.id[j]) {
      members++;
      if (this.age(j) < 18) children++;
    }
    const family = this.id[i] === 1 && this.id[h * seats + 1] === 2 ?
      "Mateo, " + this.age(h * seats + 1) : members === 1 ? "Lives alone" : members + " at home";
    const home = this.home[h]!;
    return { name: this.name, age: this.age(i), home, work: this.pay ? this.work[i]! : home,
      family, balance: this.balance, wage: this.pay, children };
  }

  digest() {
    let n = this.seed;
    for (const xs of [this.id, this.born, this.work, this.parent, this.wage, this.pregnant, this.home,
      this.outbound, this.inbound, this.departures, this.heir,
      this.coins, this.lastPay, this.lastRent, this.settled, this.free, [this.serial, this.end, this.rentIndex, this.payIndex, this.followed, this.day]]) {
      for (let i = 0; i < xs.length; i++) n = Math.imul(n ^ xs[i]!, 16777619);
    }
    return n >>> 0;
  }
}
