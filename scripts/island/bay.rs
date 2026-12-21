// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

use super::*;

// Horizontal dimensions scale with the shoreline. Flight levels, floors,
// and the headroom under a bridge stay the same on both maps.
type Point = (i32, i32, i32);
const HUB: Point = (680, 70, 640);
const NORTH: Point = (670, 69, 560);
const SOUTH: Point = (686, 69, 732);
const BRANCHES: [Point; 4] = [(646, 164, 593), (730, 159, 590), (736, 164, 702), (643, 166, 695)];
const UPPER: [Point; 2] = [(665, 196, 610), (700, 200, 675)];
const COST: [i32; 8] = [10, 12, 12, 16, 16, 20, 20, 0];
const PEAK: [i32; 8] = [106, 166, 166, 166, 166, 180, 214, 242];
const MOBILITY: [u32; 8] = [0, 0, 0, 40, 55, 70, 70, 100];

const PEARL: u8 = 22;
const GLASS: u8 = 20;
const COPPER: u8 = 23;
const MIRROR: u8 = 27;
const LAMP: u8 = 21;
const STEEL: u8 = 28;
const PLANK: u8 = 19;
const GILT: u8 = 29;

fn offset((x, y, z): Point, dx: i32, dy: i32, dz: i32) -> Point {
    (x + dx, y + dy, z + dz)
}
fn level((x, _, z): Point, y: i32) -> Point {
    (x, y, z)
}
fn scaled((x, y, z): Point, s: i32) -> Point {
    (x * s, y, z * s)
}

// A turn is 256 steps. Use the same rational sine approximation as the
// branches in plants.rs so every rib meets its partner in native and Wasm.
fn radial(center: Point, r: i32, angle: i32) -> Point {
    let sin = |a: i32| {
        let t = a.rem_euclid(128);
        let n = t * (128 - t);
        let d = 5 * 128 * 128 - 4 * n;
        let v = (16 * r * n + d / 2) / d;
        if a & 128 != 0 {
            -v
        } else {
            v
        }
    };
    offset(center, sin(angle + 64), 0, sin(angle))
}

pub(super) struct Settlement {
    scale: i32,
    phase: usize,
    delivered: i32,
    obstruction: Option<u32>,
}

impl Settlement {
    pub(super) fn start(w: &mut W) -> Self {
        let scale = (w.n / 1024) as i32;
        let mut project = Self {
            scale,
            phase: 0,
            delivered: 0,
            obstruction: None,
        };
        project.construct(w);
        project
    }

    pub(super) fn report(&self, w: &W, c: Civic) -> [i32; 8] {
        let (x, y, z) = scaled(HUB, self.scale);
        let stage = self.phase.saturating_sub(1);
        [
            self.phase as i32,
            x,
            y,
            z,
            PEAK[stage],
            self.delivered,
            COST[stage],
            self.blocker(w, c),
        ]
    }

    pub(super) fn blocker(&self, w: &W, c: Civic) -> i32 {
        if self.phase == 0 {
            return 6;
        }
        if self.phase == COST.len() {
            return 0;
        }
        if !c.expand {
            return 1;
        }
        if c.demand < 20 {
            return 2;
        }
        if c.mobility < MOBILITY[self.phase - 1] {
            return 3;
        }
        if w.town.travel[10] * 2 < w.town.travel[11] {
            return 4;
        }
        // Losing the central foundations halts upward work. Restoring a
        // missing support with player-built beams is a valid repair.
        let (x, y, z) = scaled(HUB, self.scale);
        let intact = [-4, 4]
            .iter()
            .filter(|&&dx| w.solid(x + dx, y - 1, z) && (y..=106).all(|h| matches!(w.vox(x + dx, h, z), 16..=31)))
            .count();
        if intact < 2 {
            return 5;
        }
        if self.obstruction.is_some_and(|k| blocked(w, k)) {
            return 6;
        }
        0
    }

    pub(super) fn build(&mut self, w: &mut W, power: &mut [i32; DISTRICTS], c: Civic, annual: bool) {
        if self.phase == COST.len() || self.blocker(w, c) != 0 {
            return;
        }
        // Coastal depots bid first, then their suppliers. Keep the local
        // substation reserve intact. A long jump samples four supply runs.
        let need = COST[self.phase - 1];
        let mut budget = if annual { 8 } else { 1 };
        for d in [0, 1, 4, 7, 8, 2, 3, 5, 6] {
            let depot = &mut w.town.depots[d];
            let spare = depot.stock - if c.reserve { 2 } else { 0 };
            let kits = budget.min(need - self.delivered).min(spare).min(power[d] / 4);
            if depot.connected && kits > 0 {
                power[d] -= 4 * kits;
                depot.stock -= kits;
                self.delivered += kits;
                budget -= kits;
            }
            if budget == 0 {
                break;
            }
        }
        if self.delivered == need {
            self.construct(w);
        }
    }

    fn construct(&mut self, w: &mut W) {
        let s = self.scale;
        let hub = scaled(HUB, s);
        let north = scaled(NORTH, s);
        let south = scaled(SOUTH, s);
        let n = level(north, 134);
        let m = level(south, 140);
        let center = level(hub, 140);
        let branches = BRANCHES.map(|p| scaled(p, s));
        let upper = UPPER.map(|p| scaled(p, s));
        let mut d = Draft::default();
        match self.phase {
            0 => {
                d.reclaim(hub, 0, 17 * s);
                d.annulus(hub, 7 * s, 14 * s, PEARL);
                for dx in [-4, 4] {
                    d.bar(offset(hub, dx, 0, 0), offset(hub, dx, 36, 0), STEEL);
                }
                d.spire(hub, 106, 13 * s, 7 * s, 8);
                d.annulus(level(hub, 106), 3, 8 * s, COPPER);
            }
            1 => {
                d.reclaim(hub, 17 * s, 28 * s);
                d.spire(level(hub, 106), 166, 7 * s, 3 * s, 8);
                d.annulus(center, 4 * s, 14 * s, PEARL);
                d.annulus(level(hub, 166), 2 * s, 4 * s, LAMP);
                for i in 0..8 {
                    let root = radial(hub, 23 * s, i * 32);
                    let summit = radial(level(hub, 130), 6 * s, i * 32 + 16);
                    let elbow = radial(level(hub, 94), 21 * s, i * 32 + 8);
                    d.bar(root, elbow, PEARL);
                    d.bar(elbow, summit, PEARL);
                    d.bar(offset(root, 0, 1, 0), offset(elbow, 0, 1, 0), COPPER);
                    d.tree(radial(hub, 19 * s, i * 32 + 16), i);
                }
            }
            2 => d.pontoon(north, 18 * s, 98),
            3 => d.pontoon(south, 20 * s, 104),
            4 => {
                for (base, pad) in [(north, n), (south, m)] {
                    d.spire(base, pad.1, 5 * s, 7 * s, 5);
                    d.lotus(pad, 23 * s, 17);
                    d.link(pad, center);
                }
            }
            5 => {
                for (i, p) in branches.into_iter().enumerate() {
                    d.lotus(p, 14 * s, 14);
                    d.link(if i < 2 { n } else { m }, p);
                    d.link(center, p);
                }
            }
            6 => {
                d.link(upper[0], upper[1]);
                for (i, p) in upper.into_iter().enumerate() {
                    d.lotus(p, 16 * s, 14);
                    d.link(branches[2 * i], p);
                    d.link(branches[2 * i + 1], p);
                    d.bar(level(hub, 165), offset(p, 0, -6, 0), STEEL);
                }
            }
            7 => {
                for (i, base) in [n, m].into_iter().enumerate() {
                    let p = level(base, 208);
                    d.spire(base, 208, 4 * s, 6 * s, 5);
                    d.lotus(p, 25 * s, 20);
                    d.link(p, upper[i]);
                }
                d.link(branches[0], branches[3]);
                d.link(branches[1], branches[2]);
                d.halo(s);
            }
            _ => return,
        }
        self.obstruction = d.commit(w);
        if self.obstruction.is_none() {
            self.phase += 1;
            self.delivered = 0;
        }
    }
}

// A phase is atomic. Survey all of its cells, including submerged rock,
// before moving any water or placing the first truss. Keep player additions
// and previously finished masonry. Never repaint a phase on later ticks.
#[derive(Default)]
struct Draft {
    cells: Vec<(u32, u8)>,
    land: Vec<(i32, i32)>,
}

fn blocked(w: &W, k: u32) -> bool {
    let (x, y, z) = unkey(k);
    let m = w.vox(x, y, z);
    let i = w.k(x, z);
    (m != 0 && !masonry(m) && !plant(m)) || w.ground(i) + w.lava[i] as i32 > y * U
}

impl Draft {
    fn commit(self, w: &mut W) -> Option<u32> {
        for &(cell, _) in &self.cells {
            if blocked(w, cell) {
                return Some(cell);
            }
        }
        for &(x, z) in &self.land {
            let k = w.k(x, z);
            let bottom = w.ground(k) / U;
            if bottom >= SEA || w.lava[k] != 0 {
                return Some(key(x, SEA - 1, z));
            }
            for h in bottom..=HUB.1 {
                if w.vox(x, h, z) != 0 {
                    return Some(key(x, h, z));
                }
            }
        }
        for (x, z) in self.land {
            let k = w.k(x, z);
            // Transfer the displaced water to the same ocean reservoir
            // used by the air and spring solvers. The tide redistributes it.
            w.store += w.wat[k] as i64 + w.damp[k] as i64 + w.grass[k] as i64 + w.snow[k] as i64;
            w.wat[k] = 0;
            w.damp[k] = 0;
            w.grass[k] = 0;
            w.snow[k] = 0;
            w.soil[k] = 0;
            w.rock[k] = (HUB.1 * U) as i16;
            w.sand[k] = 0;
            w.pave(k, 8);
            w.moved(k);
            let b = w.block_of(k);
            if w.sea[b] != 0 {
                w.open_sea(b);
            }
        }
        for (cell, m) in self.cells {
            let (x, y, z) = unkey(cell);
            if w.vox(x, y, z) == 0 {
                w.store -= held(m);
                w.put(x, y, z, m);
            }
        }
        None
    }

    fn put(&mut self, (x, y, z): Point, m: u8) {
        self.cells.push((key(x, y, z), m));
    }

    fn bar(&mut self, a: Point, b: Point, m: u8) {
        let n = (a.0 - b.0).abs().max((a.1 - b.1).abs()).max((a.2 - b.2).abs()).max(1);
        let mut last = a;
        for t in 0..=n {
            let lerp = |x, y| (x * (n - t) + y * t + n / 2) / n;
            let p = (lerp(a.0, b.0), lerp(a.1, b.1), lerp(a.2, b.2));
            // Step across shared faces even on an oblique truss.
            if p.0 != last.0 {
                self.put((p.0, last.1, last.2), m)
            }
            if p.1 != last.1 {
                self.put((p.0, p.1, last.2), m)
            }
            self.put(p, m);
            last = p;
        }
    }

    fn annulus(&mut self, p: Point, inner: i32, r: i32, m: u8) {
        for x in -r..=r {
            for z in -r..=r {
                let d = x * x + z * z;
                if d >= inner * inner && d <= r * r + r {
                    self.put(offset(p, x, 0, z), m);
                }
            }
        }
    }

    fn reclaim(&mut self, p: Point, inner: i32, r: i32) {
        for x in -r..=r {
            for z in -r..=r {
                let d = x * x + z * z;
                if d <= r * r + r && (inner == 0 || d > inner * inner + inner) {
                    self.land.push((p.0 + x, p.2 + z));
                }
            }
        }
    }

    // A helix of ribs turns around an open shaft. Horizontal diaphragms
    // meet every rib, with a lighted gallery on alternating landings.
    fn spire(&mut self, p: Point, top: i32, base: i32, cap: i32, ribs: i32) {
        let height = top - p.1;
        for y in 0..=height {
            let c = offset(p, 0, y, 0);
            let r = (base * (height - y) + cap * y) / height;
            let angle = y * 110 / height;
            if y % 12 == 0 || y == height {
                self.annulus(c, (r - 3).max(1), r + 1, if y % 24 == 0 { LAMP } else { PEARL });
            }
            if y == height {
                break;
            }
            let next = offset(c, 0, 1, 0);
            let r2 = (base * (height - y - 1) + cap * (y + 1)) / height;
            for i in 0..ribs {
                let a = i * 256 / ribs;
                for (edge, m) in [(0, PEARL), (-1, COPPER)] {
                    self.bar(
                        radial(c, r + edge, a + angle),
                        radial(next, r2 + edge, a + (y + 1) * 110 / height),
                        m,
                    );
                }
                if y % 12 < 8 {
                    let lo = radial(c, r - 2, a + angle);
                    self.bar(lo, radial(c, r - 1, a + angle), STEEL);
                    self.bar(
                        lo,
                        radial(c, r - 2, a + angle + 90 / ribs),
                        if y % 12 == 7 { STEEL } else { MIRROR },
                    );
                }
            }
        }
    }

    fn tree(&mut self, p: Point, i: i32) {
        let h = 3 + i.rem_euclid(3);
        self.bar(p, offset(p, 0, h, 0), WOOD);
        for j in 0..=3 {
            let m = LEAF + [1, 2, 4, 5][i.rem_euclid(4) as usize];
            self.annulus(offset(p, 0, h + j - 1, 0), 0, if j == 0 || j == 3 { 1 } else { 2 }, m);
        }
    }

    fn pontoon(&mut self, p: Point, r: i32, top: i32) {
        for h in -5..0 {
            self.annulus(offset(p, 0, h, 0), r - 5, r, if h == -2 { COPPER } else { STEEL });
        }
        self.annulus(p, 0, r, PLANK);
        self.annulus(offset(p, 0, 1, 0), r - 1, r, PEARL);
        for i in 0..8 {
            let c = radial(p, r - 6, i * 32);
            if i % 2 == 0 {
                self.tree(offset(c, 0, 1, 0), i / 2);
            } else {
                self.pavilion(c, 4, 10 + i);
            }
        }
        self.spire(p, top, 6, 3, 4);
    }

    fn pavilion(&mut self, p: Point, r: i32, height: i32) {
        for y in 1..=height {
            let c = offset(p, 0, y, 0);
            let a = if y + 2 >= height { r - 1 } else { r };
            if y % 4 == 0 || y == height {
                self.annulus(c, 0, a, PEARL);
            } else {
                for i in 0..6 {
                    self.put(radial(c, a, i * 256 / 6), STEEL);
                }
                self.annulus(c, a - 1, a, if y % 4 == 3 { GLASS } else { MIRROR });
            }
        }
        self.put(offset(p, 0, height + 1, 0), LAMP);
    }

    // Leaf-shaped decks rise at the tips and leave daylight through the
    // slots between neighbors. The underside ribs converge at a mooring.
    fn lotus(&mut self, p: Point, r: i32, h: i32) {
        self.annulus(p, 0, r / 2, PEARL);
        self.pavilion(p, (r / 5).clamp(3, 7), h - 1);
        let angle = (p.0 + p.2) % 32;
        for i in 0..8 {
            let a = angle + i * 32;
            let tip = radial(offset(p, 0, 3, 0), r, a);
            self.bar(offset(p, 0, -6, 0), tip, STEEL);
            self.bar(offset(p, 0, -5, 0), tip, COPPER);
            let mut previous = p;
            for j in r / 3..=r {
                let width = (land::root((j - r / 3) * (r - j)) * 2 / 3).max(1);
                let rise = (j * 4 / r - 1).max(0);
                let c = radial(offset(p, 0, rise, 0), j, a);
                self.bar(previous, c, PLANK);
                previous = c;
                let mut last = c;
                for k in -width..=width {
                    let q = radial(c, k.abs(), a + 64 * k.signum());
                    self.put(q, if k.abs() == width { PEARL } else { PLANK });
                    self.bar(last, q, PLANK);
                    last = q;
                    if k.abs() == width {
                        self.put(offset(q, 0, 1, 0), if j % 7 == 0 { LAMP } else { COPPER });
                    }
                }
            }
            let c = radial(offset(p, 0, 1, 0), 2 * r / 3, a);
            if i % 2 == 0 {
                self.tree(offset(c, 0, 1, 0), i / 2);
            } else {
                self.pavilion(c, (r / 7).clamp(2, 5), 6 + i / 2);
            }
        }
    }

    fn link(&mut self, a: Point, b: Point) {
        let dx = b.0 - a.0;
        let dz = b.2 - a.2;
        let n = dx.abs().max(dz.abs()).max(1);
        let mut last = [a; 5];
        let mut keel = offset(a, 0, -2, 0);
        for i in 0..=n {
            let arch = 32 * i * (n - i) / (n * n);
            let lerp = |u, v| (u * (n - i) + v * i + n / 2) / n;
            let p = (lerp(a.0, b.0), lerp(a.1, b.1) + arch, lerp(a.2, b.2));
            for lane in -2i32..=2 {
                let q = offset(p, -lane * dz / n, 0, lane * dx / n);
                let prev = &mut last[(lane + 2) as usize];
                let edge = lane.abs() == 2;
                self.bar(*prev, q, if edge { PEARL } else { STEEL });
                if edge {
                    self.put(offset(q, 0, 1, 0), if i % 9 == 0 { LAMP } else { COPPER });
                }
                *prev = q;
            }
            if i % 12 == 0 {
                self.bar(p, offset(p, 0, -2, 0), STEEL);
            }
            let next = offset(p, 0, -2, 0);
            self.bar(keel, next, COPPER);
            keel = next;
        }
    }

    // Two edges of an open solar collector twist in opposite directions
    // over the high crossing. The spokes flare out like veins of a leaf.
    fn halo(&mut self, s: i32) {
        let p = scaled((682, 221, 642), s);
        let rim = |turn: i32, band: i32| {
            let (c, _, v) = radial((0, 0, 0), 1024, turn);
            let (_, _, wave) = radial((0, 0, 0), 1024, 2 * turn);
            let across = (28 - band) * s * c / 1024;
            let depth = (6 - band) * s * wave / 1024;
            let rise = (21 - band) * v / 1024;
            offset(p, (3 * across + 8 * depth) / 9, rise, (-8 * across + 3 * depth) / 9)
        };
        for t in 0..256 {
            for k in [0, 1, 2, 7] {
                let m = match k {
                    0 | 1 => GILT,
                    2 => PEARL,
                    _ => LAMP,
                };
                self.bar(rim(t, k), rim(t + 1, k), m);
            }
            if t % 8 == 0 {
                let root = rim(t, 7);
                self.bar(root, rim(t + 6, 1), GILT);
                self.bar(root, rim(t - 2, 1), PEARL);
            }
        }
        let r = 5 + s;
        for i in -r..=r {
            let width = land::root(r * r - i * i);
            self.annulus(offset(p, 0, i, 0), 0, width, if i == 0 { GILT } else { PEARL });
        }
        for t in [32, 96, 160, 224] {
            self.bar(p, rim(t, 7), GILT);
        }
        let pier = level(p, 206);
        self.bar(pier, rim(192, 0), GILT);
        self.bar(pier, rim(192, 7), STEEL);
        for i in [0, 1] {
            let foot = scaled(UPPER[i], s);
            let elbow = rim(165 + 54 * i as i32, 1);
            self.bar(foot, elbow, GILT);
            self.bar(offset(foot, 0, 1, 0), offset(elbow, 0, 1, 0), PEARL);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_lost_support_or_an_occupied_site_halts_the_whole_phase() {
        let mut w = W::blank(1, 10);
        w.rock.fill((40 * U) as i16);
        w.wat.fill(((SEA - 40) * U) as i16);
        let inventory = w.total();
        w.town.travel[10..12].copy_from_slice(&[14, 14]);
        w.town.depots.resize(
            DISTRICTS,
            Depot {
                stock: 12,
                connected: true,
                waiting: 0,
            },
        );
        let mut power = [96; DISTRICTS];
        let mut c = Civic::start();
        let mut project = Settlement::start(&mut w);
        assert_eq!(w.total(), inventory);
        c.expand = false;
        assert_eq!(project.blocker(&w, c), 1);
        c.expand = true;
        c.demand = 19;
        assert_eq!(project.blocker(&w, c), 2);
        c.demand = 100;
        w.town.travel[10] = 6;
        assert_eq!(project.blocker(&w, c), 4);
        w.town.travel[10] = 14;
        w.put(684, 80, 640, 0);
        assert_eq!(project.blocker(&w, c), 5);
        w.put(684, 80, 640, 24);
        assert_eq!(project.blocker(&w, c), 0);
        // A player beam in the next pier's footprint blocks reclamation.
        w.put(703, 70, 640, 24);
        let k = w.k(701, 640);
        for _ in 0..3 {
            project.build(&mut w, &mut power, c, true);
        }
        assert_eq!(w.vox(703, 70, 640), 24);
        assert_eq!(project.blocker(&w, c), 6);
        assert_eq!(w.ground(k), 40 * U);
        assert_eq!(project.phase, 1);
        assert_eq!(w.town.depots[0].stock, 2);
        let battery = power;
        w.put(703, 70, 640, 0);
        project.build(&mut w, &mut power, c, true);
        assert_eq!(power, battery);
        assert_eq!(project.phase, 2);
        assert_eq!(w.ground(k), 70 * U);
        assert_eq!(w.wat[k], 0);
        assert_eq!(w.vox(684, 80, 640), 24);
        assert_eq!(w.total(), inventory);
    }
}
