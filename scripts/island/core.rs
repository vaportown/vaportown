// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A small closed ecosystem. Fine voxels hold solids and liquids. A coarse grid
// holds air: wind, heat, vapor, cloud and smoke. Everything is an integer, so the
// same seed and the same commands give the same world on every machine.
//
// Water is never created or destroyed by the simulation. `total()` adds up the sea,
// the ground, the plants, the air and the falling drops.
#![allow(clippy::needless_range_loop, clippy::too_many_arguments, clippy::missing_safety_doc)]

pub const X: usize = 384;
pub const Y: usize = 128;
pub const Z: usize = 384;
const N: usize = X * Y * Z;
const T: usize = 8; // voxels per tile edge, also the size of one air cell
const TX: usize = X / T;
const TY: usize = Y / T;
const TZ: usize = Z / T;
const TN: usize = TX * TY * TZ;
pub const SEA: i32 = 39;
pub const DAY: u32 = 3600;

pub const AIR: u8 = 0;
pub const ROCK: u8 = 1;
pub const SOIL: u8 = 2; // data: moisture, 0..=192
pub const SAND: u8 = 3; // data: moisture, 0..=96
pub const WATER: u8 = 4; // data: how full the voxel is, 1..=96
pub const GRASS: u8 = 5; // data: dryness
pub const WOOD: u8 = 6;
pub const LEAF: u8 = 7; // data: dryness
pub const FIRE: u8 = 8; // data: fuel left
pub const ASH: u8 = 9;
pub const GRAVEL: u8 = 10;
pub const LAVA: u8 = 11;
pub const GLASS: u8 = 12;

const DROP: i32 = 96; // units of water in one full voxel
const FULL: u8 = DROP as u8;
const SAP: i32 = 8; // units held by one plant voxel
const WET: i32 = 192; // most a soil voxel holds
const AF: i32 = 16; // air stores sixteenths of a unit
const PMAX: usize = 6000;
const D4: [(i32, i32); 4] = [(1, 0), (0, 1), (-1, 0), (0, -1)];

#[repr(C)]
#[derive(Clone, Copy, Default)]
pub struct P { x: i32, y: i32, z: i32, vx: i32, vy: i32, vz: i32, m: i32, d: i32 }

#[repr(C)]
#[derive(Clone, Copy, Default)]
pub struct Beast { x: i32, y: i32, z: i32, vx: i32, vy: i32, vz: i32, kind: i32, pose: i32, food: i32, age: i32, hx: i32, hz: i32 }
pub const DEER: i32 = 0;
pub const BIRD: i32 = 1;
pub const FISH: i32 = 2;

#[derive(Clone, Copy)]
struct Tree { x: i32, y: i32, z: i32, h: i32, goal: i32, pine: bool, full: i32 }

pub struct W {
    c: Vec<[u8; 2]>,
    stamp: Vec<u8>,
    top: Vec<u8>,
    now: Vec<u8>, next: Vec<u8>, dirty: Vec<u8>,
    occ: Vec<u16>, solid: Vec<u16>, hot: Vec<u16>,
    temp: Vec<i32>, vap: Vec<i32>, cloud: Vec<i32>, smoke: Vec<i32>, glow: Vec<i32>,
    u: Vec<i32>, v: Vec<i32>, w: Vec<i32>, d: Vec<i32>,
    skin: Vec<u8>,
    // One entry per column: the surface, the depth of open water and its momentum.
    surf: Vec<u8>, deep: Vec<u8>, lev: Vec<i32>, qx: Vec<i32>, qz: Vec<i32>, mx: Vec<i32>, mz: Vec<i32>,
    out: Vec<i32>, gain: Vec<i32>, foam: Vec<u8>, stale: Vec<u8>, stales: Vec<u32>,
    roofed: Vec<u32>, roof_at: usize, seen: Vec<u8>, round: u8, queue: Vec<u32>,
    meadow: Vec<u8>, spring: usize, searched: usize,
    beasts: Vec<Beast>, sheet: Vec<[i16; 2]>, pack: Vec<u8>, hit: [i32; 8],
    parts: Vec<P>, trees: Vec<Tree>,
    held: [i64; 16], count: [i64; 16],
    pub ext: i64,
    r: u32, pub tick: u32,
    wind: [i32; 2], aim: [i32; 2], hold: i32,
    storm: i32, quake: i32, erupt: i32, vent: [i32; 3], charge: i32, rest: i32,
    pub work: u32,
    event: [i32; 8],
    stat: [i32; 32],
}

#[inline] fn ix(x: i32, y: i32, z: i32) -> usize { x as usize + y as usize * X + z as usize * X * Y }
#[inline] fn tile(x: i32, y: i32, z: i32) -> usize { (x >> 3) as usize + (y >> 3) as usize * TX + (z >> 3) as usize * TX * TY }
#[inline] fn inside(x: i32, y: i32, z: i32) -> bool { (x as u32) < X as u32 && (y as u32) < Y as u32 && (z as u32) < Z as u32 }
#[inline] fn units(m: u8, d: u8) -> i64 { match m { WATER | SOIL | SAND => d as i64, GRASS | WOOD | LEAF => SAP as i64, _ => 0 } }
#[inline] fn loose(m: u8) -> bool { m == AIR || m == WATER }
#[inline] fn burns(m: u8) -> bool { m == GRASS || m == WOOD || m == LEAF }
#[inline] fn cap(m: u8) -> i32 { match m { SOIL => WET, SAND => DROP, _ => 0 } }
#[inline] fn solid(m: u8) -> bool { !matches!(m, AIR | WATER | LEAF | GRASS | FIRE) }

fn hash(x: i32, z: i32, s: u32) -> u32 {
    let mut h = (x as u32).wrapping_mul(0x9E37_79B1) ^ (z as u32).wrapping_mul(0x85EB_CA77) ^ s.wrapping_mul(0xC2B2_AE3D);
    h ^= h >> 15; h = h.wrapping_mul(0x2C1B_3C6D); h ^= h >> 12; h = h.wrapping_mul(0x297A_2D39); h ^ (h >> 15)
}
// Value noise in 0..=255 with a period of `p` voxels.
fn noise(x: i32, z: i32, p: i32, s: u32) -> i32 {
    let (gx, gz) = (x.div_euclid(p), z.div_euclid(p));
    let e = |t: i32| { let t = t * 256 / p; t * t * (768 - 2 * t) / 65536 };
    let (fx, fz) = (e(x.rem_euclid(p)), e(z.rem_euclid(p)));
    let g = |a, b| (hash(gx + a, gz + b, s) & 255) as i32;
    let a = g(0, 0) * (256 - fx) + g(1, 0) * fx;
    let b = g(0, 1) * (256 - fx) + g(1, 1) * fx;
    (a * (256 - fz) + b * fz) / 65536
}
fn fbm(x: i32, z: i32, p: i32, s: u32) -> i32 {
    (noise(x, z, p, s) * 8 + noise(x, z, p / 2, s + 1) * 4 + noise(x, z, p / 4, s + 2) * 2 + noise(x, z, p / 8, s + 3)) / 15
}
fn root(v: i32) -> i32 { let mut a = 0; while (a + 1) * (a + 1) <= v { a += 1 } a }

impl W {
    pub fn new(seed: u32) -> W { let mut w = W::blank(seed); w.land(seed); w }
    // Nothing but air.
    fn blank(seed: u32) -> W {
        let mut w = W {
            c: vec![[0, 0]; N], stamp: vec![0; N], top: vec![0; X * Z],
            now: vec![0; TN], next: vec![0; TN], dirty: vec![1; TN],
            occ: vec![0; TN], solid: vec![0; TN], hot: vec![0; TN],
            temp: vec![0; TN], vap: vec![0; TN], cloud: vec![0; TN], smoke: vec![0; TN], glow: vec![0; TN],
            u: vec![0; TN], v: vec![0; TN], w: vec![0; TN], d: vec![0; TN],
            skin: vec![0; TN * 4],
            surf: vec![0; X * Z], deep: vec![0; X * Z], lev: vec![0; X * Z],
            qx: vec![0; X * Z], qz: vec![0; X * Z], mx: vec![0; X * Z], mz: vec![0; X * Z],
            out: vec![0; X * Z], gain: vec![0; X * Z], foam: vec![0; X * Z], stale: vec![0; X * Z], stales: vec![],
            roofed: vec![u32::MAX; TN], roof_at: 0, seen: vec![0; N], round: 0, queue: vec![],
            meadow: vec![0; X * Z], spring: 0, searched: 0,
            beasts: vec![], sheet: vec![[0; 2]; X * Z], pack: vec![], hit: [0; 8],
            parts: Vec::with_capacity(PMAX), trees: Vec::with_capacity(1024),
            held: [0; 16], count: [0; 16], ext: 0,
            r: hash(seed as i32, 7, 99) | 1, tick: 700,
            wind: [9, 3], aim: [9, 3], hold: 0,
            storm: 0, quake: 0, erupt: 0, vent: [0; 3], charge: 0, rest: 0, work: 0,
            event: [0; 8], stat: [0; 32],
        };
        w.count[0] = N as i64;
        w
    }
    #[inline] fn rnd(&mut self) -> u32 { let mut r = self.r; r ^= r << 13; r ^= r >> 17; r ^= r << 5; self.r = r; r }
    #[inline] fn odds(&mut self, n: u32) -> bool { (self.rnd() >> 4).is_multiple_of(n) }
    #[inline] fn below(&mut self, n: u32) -> i32 { ((self.rnd() >> 4) % n) as i32 }
    #[inline] fn get(&self, x: i32, y: i32, z: i32) -> u8 { if inside(x, y, z) { self.c[ix(x, y, z)][0] } else { ROCK } }
    #[inline] fn data(&self, x: i32, y: i32, z: i32) -> u8 { self.c[ix(x, y, z)][1] }
    #[inline] fn top(&self, x: i32, z: i32) -> i32 { self.top[x as usize + z as usize * X] as i32 }
    #[inline] fn wake(&mut self, x: i32, y: i32, z: i32) { self.next[tile(x, y, z)] = 1; }

    // Every change goes through here or `quiet`, so counts, heights and water stay exact.
    fn set(&mut self, x: i32, y: i32, z: i32, m: u8, d: u8) {
        if !self.quiet(x, y, z, m, d) { return }
        // Wake every tile that can see this cell.
        let (a, b, e) = (x & 7, y & 7, z & 7);
        for dz in -((e == 0) as i32)..=((e == 7) as i32) {
            for dy in -((b == 0) as i32)..=((b == 7) as i32) {
                for dx in -((a == 0) as i32)..=((a == 7) as i32) {
                    if inside(x + dx, y + dy, z + dz) { self.next[tile(x + dx, y + dy, z + dz)] = 1 }
                }
            }
        }
    }
    // Change a cell without waking its neighbors. Returns whether they might care.
    fn quiet(&mut self, x: i32, y: i32, z: i32, m: u8, d: u8) -> bool {
        let i = ix(x, y, z);
        let t = tile(x, y, z);
        let [om, od] = self.c[i];
        if om == m && od == d { return false }
        self.c[i] = [m, d];
        // Small moisture changes look the same, so they skip the upload.
        if om != m || (m != WATER && od >> 5 != d >> 5) { self.dirty[t] = 1 }
        if om != m || m == WATER { self.touch(x as usize + z as usize * X) }
        self.held[om as usize] -= units(om, od);
        self.held[m as usize] += units(m, d);
        if om == m && m != FIRE { return false }
        self.count[om as usize] -= 1;
        self.count[m as usize] += 1;
        self.occ[t] = self.occ[t] + (m != AIR) as u16 - (om != AIR) as u16;
        self.solid[t] = self.solid[t] + solid(m) as u16 - solid(om) as u16;
        let h = |m| (m == FIRE || m == LAVA) as u16;
        self.hot[t] = self.hot[t] + h(m) - h(om);
        let k = x as usize + z as usize * X;
        if m != AIR { if y as u8 >= self.top[k] { self.top[k] = y as u8 + 1 } }
        else if self.top[k] == y as u8 + 1 {
            let mut q = y;
            while q > 0 && self.c[ix(x, q - 1, z)][0] == AIR { q -= 1 }
            self.top[k] = q as u8;
        }
        true
    }
    #[inline] fn touch(&mut self, k: usize) { if self.stale[k] == 0 { self.stale[k] = 1; self.stales.push(k as u32) } }
    // Change a voxel and return any water it can no longer hold to the air.
    fn turn(&mut self, x: i32, y: i32, z: i32, m: u8, d: u8) {
        let [a, b] = self.c[ix(x, y, z)];
        self.breathe(x, y, z, (units(a, b) - units(m, d)) as i32);
        self.set(x, y, z, m, d);
    }
    fn swap(&mut self, a: (i32, i32, i32), b: (i32, i32, i32)) {
        let (p, q) = (self.c[ix(a.0, a.1, a.2)], self.c[ix(b.0, b.1, b.2)]);
        self.set(a.0, a.1, a.2, q[0], q[1]);
        self.set(b.0, b.1, b.2, p[0], p[1]);
        self.stamp[ix(a.0, a.1, a.2)] = self.tick as u8;
        self.stamp[ix(b.0, b.1, b.2)] = self.tick as u8;
    }
    fn breathe(&mut self, x: i32, y: i32, z: i32, n: i32) { self.vap[tile(x, y, z)] += n * AF }
    fn steam(&mut self, x: i32, y: i32, z: i32, n: i32) { let t = tile(x, y, z); self.cloud[t] += n * AF; self.temp[t] += 12 }
    fn clear(&mut self, x: i32, y: i32, z: i32) {
        let [m, d] = self.c[ix(x, y, z)];
        self.breathe(x, y, z, units(m, d) as i32);
        self.set(x, y, z, AIR, 0);
    }
    pub fn total(&self) -> i64 {
        let air: i64 = self.vap.iter().chain(self.cloud.iter()).map(|v| *v as i64).sum();
        let parts: i64 = self.parts.iter().map(|p| units(p.m as u8, p.d as u8)).sum();
        (self.held.iter().sum::<i64>() + parts) * AF as i64 + air
    }
    fn spawn(&mut self, x: i32, y: i32, z: i32, v: [i32; 3], m: u8, d: u8) -> bool {
        if self.parts.len() >= PMAX { return false }
        self.parts.push(P { x: x * 256 + 128, y: y * 256 + 128, z: z * 256 + 128, vx: v[0], vy: v[1], vz: v[2], m: m as i32, d: d as i32 });
        true
    }
    fn say(&mut self, kind: i32, x: i32, y: i32, z: i32) { let n = self.event[0] + 1; self.event = [n, kind, x, y, z, self.tick as i32, 0, 0] }

    // ---- terrain -----------------------------------------------------------
    fn land(&mut self, s: u32) {
        let mut source = i32::MAX;
        for z in 0..Z as i32 { for x in 0..X as i32 {
            // Distances are in sixteenths of two thirds of a voxel.
            let far16 = root(((x - 192) * (x - 192) + (z - 192) * (z - 192)) * 114);
            let isle = (118 * 16 - far16 - (fbm(x, z, 96, s + 10) - 128) * 34 / 8).clamp(-34 * 16, 62 * 16);
            let (mx, mz) = (x - 150, z - 138);
            let md = root((mx * mx + mz * mz) * 114) + (fbm(x, z, 60, s + 20) - 128) * 18 / 8;
            let peak = (64 * 16 - md).max(0);
            let ridge = 128 - (noise(x, z, 45, s + 30) - 128).abs();
            let hills = fbm(x, z, 108, s + 40);
            let mut h = 21 * 16 + isle * 15 / 62 + (hills - 110) * 14 / 8 + peak * peak / (92 * 16) + peak * ridge / 900;
            h += (fbm(x, z, 14, s + 45) - 128) * (12 + peak / 32) / 128;
            // A valley that carries water from the mountain to the south east shore.
            let line = (x - z) * 16 / 3 + (noise(x + z, 0, 90, s + 50) - 128) * 22 / 8;
            let down = (x + z - 300).clamp(0, 70);
            let cut = (13 * 16 - line.abs()).max(0);
            h -= cut * (h - 22 * 16).max(0) / (18 * 16) * down / 70;
            // The channel at the bottom of the valley.
            let bed = (4 * 16 - line.abs()).max(0) / 2 * down / 70;
            if h > 23 * 16 { h -= bed }
            let k = x as usize + z as usize * X;
            let open = fbm(x, z, 84, s + 90) > 138;
            self.meadow[k] = (open || (down > 20 && line.abs() < 17 * 16)) as u8;
            if x + z == 366 && line.abs() < source { source = line.abs(); self.spring = k }
            if md < 7 * 16 { h -= (7 * 16 - md) * 2 }
            let h = (h * 3 / 32).clamp(7, 122);
            // Dunes on the dry eastern side.
            let dry = (x - 225) * 2 / 3 + (fbm(x, z, 90, s + 60) - 128) / 3 - (z - 192).abs() * 2 / 15;
            let dune = dry > 22 && h >= SEA && h < 72;
            let beach = h <= SEA + 2;
            let steep = h > 86 || (peak > 26 * 16 && ridge > 112);
            let depth = if steep { 0 } else { 6 + noise(x, z, 30, s + 70) / 42 };
            for y in 0..h {
                let m = if y < h - depth { ROCK } else if dune || beach { SAND } else { SOIL };
                let wet = if y < SEA { WET } else { (96 + (SEA + 20 - y) * 4).clamp(40, 150) };
                let d = match m { SOIL => wet, SAND if y < SEA => DROP, _ => 0 };
                self.set(x, y, z, m, d as u8);
            }
            if dune { for y in h..h + noise(x * 2 + z, z - x, 33, s + 80) / 30 { self.set(x, y, z, SAND, 0) } }
            for y in h..SEA { if self.get(x, y, z) == AIR { self.set(x, y, z, WATER, FULL) } }
        } }
        self.vent = [150, self.top(150, 138), 138];
        for t in 0..TN { self.vap[t] = self.sat(0, ((t / TX) % TY) as i32) * 7 / 10 }
        self.settle();
        for _ in 0..117_000 { self.surface() }
        for _ in 0..1500 {
            let (x, z) = (8 + self.below(X as u32 - 16), 8 + self.below(Z as u32 - 16));
            self.seed(x, z);
        }
        for _ in 0..1500 { for i in 0..self.trees.len() { self.grow(i) } }
        // Start in a green season.
        for z in 0..Z as i32 { for x in 0..X as i32 {
            let y = self.top(x, z);
            if y < 94 && self.get(x, y - 1, z) == SOIL && self.data(x, y - 1, z) > 30 && !self.odds(5) { self.set(x, y, z, GRASS, 0) }
        } }
        self.settle();
        for k in 0..130 { self.birth(if k < 18 { DEER } else if k < 54 { BIRD } else { FISH }); }
        for t in 0..TN { self.next[t] = 1; self.dirty[t] = 1 }
        self.ext = self.total();
    }

    // ---- plants ------------------------------------------------------------
    fn seed(&mut self, x: i32, z: i32) -> bool {
        let y = self.top(x, z);
        if !(1..114).contains(&y) || self.trees.len() >= 900 { return false }
        if self.meadow[x as usize + z as usize * X] != 0 && !self.odds(60) { return false }
        let y = if self.get(x, y - 1, z) == GRASS { y - 1 } else { y };
        if self.get(x, y - 1, z) != SOIL || self.data(x, y - 1, z) < 40 { return false }
        let room = 7 + (hash(x, z, 5) % 7) as i32;
        if self.trees.iter().any(|t| (t.x - x).abs() + (t.z - z).abs() < room) { return false }
        let pine = y > 63 || hash(x / 60, z / 60, 3).is_multiple_of(3);
        let goal = if pine { 15 + self.below(13) } else { 11 + self.below(9) };
        self.trees.push(Tree { x, y, z, h: 0, goal, pine, full: 0 });
        true
    }
    // Draw water from the roots. A dry hillside cannot grow a forest.
    fn drink(&mut self, x: i32, y: i32, z: i32, n: i32) -> bool {
        for _ in 0..6 {
            let (a, b, c) = (x + self.below(11) - 5, y - 1 - self.below(6), z + self.below(11) - 5);
            if self.get(a, b, c) == SOIL && self.data(a, b, c) as i32 >= n + 10 {
                let d = self.data(a, b, c) - n as u8;
                self.set(a, b, c, SOIL, d);
                return true;
            }
        }
        false
    }
    fn grow(&mut self, i: usize) {
        let t = self.trees[i];
        if t.full > 40 && !self.odds(6) { return }
        let (mut x, mut y, mut z, mut m) = (t.x, t.y + t.h, t.z, WOOD);
        if t.h >= t.goal || (t.h > 3 && self.odds(2)) {
            let r = if t.pine { 1 + t.goal / 4 } else { 2 + t.goal / 4 };
            let (a, b, c) = (self.below(2 * r as u32 + 1) - r, self.below(2 * r as u32 + 1) - r, self.below(2 * r as u32 + 1) - r);
            if t.pine {
                let up = self.below(t.h as u32 - 1);
                let wide = (up * 2 % 5 + up * 2) * r / (t.h * 2).max(1) + 1;
                if a * a + c * c > wide * wide { return }
                y = t.y + t.h + 1 - up;
            } else {
                if a * a + b * b * 2 + c * c > r * r + 1 { return }
                y = t.y + t.h - 1 + b;
            }
            x += a; z += c; m = LEAF;
        }
        if !inside(x, y, z) || y >= Y as i32 - 3 { return }
        let at = self.get(x, y, z);
        if m == WOOD && !matches!(at, AIR | LEAF | GRASS) { return }
        // Old broad trees thicken at the base.
        if m == LEAF && !t.pine && t.h >= t.goal && self.odds(24) {
            let (a, b, c) = (t.x + self.below(2), t.y + self.below(t.goal as u32 * 2 / 3), t.z + self.below(2));
            if matches!(self.get(a, b, c), AIR | LEAF | GRASS) && (solid(self.get(a, b - 1, c))) && self.drink(t.x, t.y, t.z, SAP) { self.clear(a, b, c); self.set(a, b, c, WOOD, 0) }
            return;
        }
        if m == LEAF && at != AIR { self.trees[i].full += 1; return }
        if !self.drink(t.x, t.y, t.z, SAP) { return }
        if at != AIR { self.clear(x, y, z) }
        self.set(x, y, z, m, if m == WOOD { t.pine as u8 } else { 0 });
        self.trees[i].full = 0;
        if m == WOOD { self.trees[i].h += 1 }
    }

    // One random look at the surface: evaporation, seepage, growth and drift.
    fn surface(&mut self) {
        let (x, z) = (self.below(X as u32), self.below(Z as u32));
        let y = self.top(x, z) - 1;
        if y < 0 { return }
        let [m, d] = self.c[ix(x, y, z)];
        let t = tile(x, (y + 1).min(Y as i32 - 1), z);
        let warm = self.temp[t];
        let thirst = self.sat(warm, (y + 1) / 8) - self.vap[t];
        match m {
            WATER => {
                let k = if self.storm > 0 { 4 } else { 1 };
                if thirst > 0 && self.below(1500) < (thirst / 16 + 4) * k {
                    let n = d.min(24);
                    self.breathe(x, y, z, n as i32);
                    if n == d { self.set(x, y, z, AIR, 0) } else { self.set(x, y, z, WATER, d - n) }
                }
            }
            SOIL => {
                let wet = d as i32;
                if thirst > 0 && wet > 12 && self.odds(3) { self.set(x, y, z, SOIL, d - 2); self.breathe(x, y, z, 2) }
                self.seep(x, y, z);
                self.wick(x, y, z);
                let sun = self.sun();
                if wet > 30 && sun > 20 && y < 94 && y + 1 < Y as i32 {
                    let near = D4.iter().any(|q| { let (a, b) = (x + q.0, z + q.1); inside(a, 0, b) && self.get(a, self.top(a, b) - 1, b) == GRASS });
                    if self.odds(if near { 4 } else { 60 }) && self.drink(x, y + 1, z, SAP) { self.set(x, y + 1, z, GRASS, 0) }
                }
            }
            GRASS => {
                self.seep(x, y - 1, z);
                self.wick(x, y - 1, z);
                if y < 1 || self.get(x, y - 1, z) != SOIL { self.clear(x, y, z); return }
                let wet = self.data(x, y - 1, z);
                if wet > 14 {
                    if thirst > 0 { self.set(x, y - 1, z, SOIL, wet - 1); self.breathe(x, y, z, 1) }
                    self.set(x, y, z, GRASS, d.saturating_sub(12));
                } else if d > 220 { self.clear(x, y, z); return } else { self.set(x, y, z, GRASS, d + 6) }
                if wet > 60 && self.odds(260) { self.seed(x, z); }
            }
            LEAF => {
                let mut held = false;
                // Trunks are vertical, so look level first and widen.
                'look: for r in 0..=8i32 { for c in -r..=r { for a in -r..=r {
                    if a.abs() != r && c.abs() != r { continue }
                    for b in [0, -3, -6, 3] { if self.get(x + a, y + b, z + c) == WOOD { held = true; break 'look } }
                } } }
                // The top of the canopy drops leaves and grows new ones.
                if !held || self.odds(70) { self.clear(x, y, z); return }
                let dry = if thirst > 1600 { d.saturating_add(3) } else { d.saturating_sub(4) };
                self.set(x, y, z, LEAF, dry);
            }
            SAND | ASH => {
                let t = tile(x, (y + 2).min(Y as i32 - 1), z);
                let (a, b) = (self.u[t], self.w[t]);
                let blow = a.abs() + b.abs();
                if m == SAND && d > 0 {
                    self.seep(x, y, z);
                    let d = self.data(x, y, z);
                    if thirst > 0 && d > 0 && y >= SEA { let n = d.min(3); self.set(x, y, z, SAND, d - n); self.breathe(x, y, z, n as i32) }
                }
                let d = self.data(x, y, z);
                let hold = if m == ASH { 5 } else { 17 + d as i32 };
                if blow > hold && y >= SEA && self.below(600) < (blow - hold) * 9 {
                    let up = 150 + self.below(200);
                    if self.spawn(x, y + 1, z, [a * 14, up, b * 14], m, d) { self.set(x, y, z, AIR, 0) }
                } else if m == ASH && self.odds(90) { self.set(x, y, z, SOIL, 0) }
            }
            ROCK => { self.seep(x, y, z) }
            _ => {}
        }
    }
    // Roots and fine soil lift water to a dry surface from wetter ground below.
    fn wick(&mut self, x: i32, y: i32, z: i32) {
        let a = y - 1 - self.below(6);
        if a < 1 || self.get(x, a, z) != SOIL || self.get(x, y, z) != SOIL { return }
        let (p, q) = (self.data(x, y, z), self.data(x, a, z));
        if p < 44 && q > p + 20 { self.set(x, a, z, SOIL, q - 8); self.set(x, y, z, SOIL, p + 8) }
    }
    // Moisture soaks down, then sideways toward the lower neighbor.
    fn seep(&mut self, x: i32, y: i32, z: i32) {
        let depth = self.below(5);
        let a = y - depth;
        let from = self.get(x, a.max(0), z);
        if a < 1 || cap(from) == 0 { return }
        let (dx, dz) = D4[self.below(4) as usize];
        let low = inside(x + dx, 0, z + dz) && self.top(x + dx, z + dz) < self.top(x, z);
        let to = if low && self.odds(2) { (x + dx, a - 1, z + dz) } else { (x, a - 1, z) };
        let into = self.get(to.0, to.1, to.2);
        if cap(into) == 0 { return }
        let (p, q) = (self.data(x, a, z) as i32, self.data(to.0, to.1, to.2) as i32);
        let (a1, b1) = (p * WET / cap(from), q * WET / cap(into));
        let move_ = ((a1 - b1 + 20) / 2 * cap(into) / WET).clamp(0, (cap(into) - q).min(p));
        if move_ > 1 {
            self.set(x, a, z, from, (p - move_) as u8);
            self.set(to.0, to.1, to.2, into, (q + move_) as u8);
        }
    }
    fn ignite(&mut self, x: i32, y: i32, z: i32) {
        let m = self.get(x, y, z);
        let fuel = match m { WOOD => 150, LEAF => 34, GRASS => 20, _ => return };
        self.breathe(x, y, z, SAP);
        self.set(x, y, z, FIRE, fuel);
    }

    // ---- voxels ------------------------------------------------------------
    fn cells(&mut self) {
        std::mem::swap(&mut self.now, &mut self.next);
        self.next.fill(0);
        self.work = 0;
        let flip = self.tick & 1 == 1;
        for ty in 0..TY { for a in 0..TZ { for b in 0..TX {
            let (tz, tx) = if flip { (TZ - 1 - a, TX - 1 - b) } else { (a, b) };
            let t = tx + ty * TX + tz * TX * TY;
            if self.now[t] == 0 || self.occ[t] == 0 { continue }
            self.work += 1;
            for j in 0..T { for k in 0..T { for l in 0..T {
                let (dz, dx) = if flip { (T - 1 - k, T - 1 - l) } else { (k, l) };
                let (x, y, z) = ((tx * T + dx) as i32, (ty * T + j) as i32, (tz * T + dz) as i32);
                let i = ix(x, y, z);
                let m = self.c[i][0];
                if m == AIR || m == ROCK || m == GLASS { continue }
                // The stamp wraps, so a skipped cell may not have moved. Look again next tick.
                if self.stamp[i] == self.tick as u8 { self.next[t] = 1; continue }
                self.cell(x, y, z, m, self.c[i][1]);
            } } }
        } } }
    }
    #[inline] fn cell(&mut self, x: i32, y: i32, z: i32, m: u8, d: u8) {
        match m {
            SAND | ASH | GRAVEL => {
                if y == 0 { return }
                if loose(self.get(x, y - 1, z)) { self.swap((x, y, z), (x, y - 1, z)); return }
                let turn = self.below(4) as usize;
                let drop = if m == GRAVEL { 2 } else { 1 };
                for k in 0..4 {
                    let (dx, dz) = D4[(turn + k) & 3];
                    let (a, b) = (x + dx, z + dz);
                    if loose(self.get(a, y, b)) && (1..=drop).all(|n| loose(self.get(a, y - n, b))) {
                        self.swap((x, y, z), (a, y - 1, b)); return
                    }
                }
            }
            SOIL => if y > 0 && loose(self.get(x, y - 1, z)) { self.swap((x, y, z), (x, y - 1, z)) },
            WATER => self.flow(x, y, z, d),
            GRASS => if y > 0 && !matches!(self.get(x, y - 1, z), SOIL) { self.clear(x, y, z) },
            WOOD => {
                if y == 0 || !matches!(self.get(x, y - 1, z), AIR | WATER | LEAF | GRASS) { return }
                for c in -1..=1 { for a in -1..=1 { if solid(self.get(x + a, y - 1, z + c)) { return } } }
                if burns(self.get(x, y - 1, z)) { self.clear(x, y - 1, z) }
                self.swap((x, y, z), (x, y - 1, z));
            }
            FIRE => self.burn(x, y, z, d),
            LAVA => self.lava(x, y, z),
            _ => {}
        }
    }
    // Falling and roofed water. Open water belongs to `tide`.
    fn flow(&mut self, x: i32, y: i32, z: i32, d: u8) {
        if y == 0 { return }
        let [under, ud] = self.c[ix(x, y - 1, z)];
        match under {
            AIR => {
                let mut q = y - 1;
                while q > 0 && y - q < 4 && self.get(x, q - 1, z) == AIR { q -= 1 }
                self.swap((x, y, z), (x, q, z)); return
            }
            WATER if ud < FULL => {
                let n = (FULL - ud).min(d);
                self.set(x, y - 1, z, WATER, ud + n);
                if n == d { self.set(x, y, z, AIR, 0) } else { self.set(x, y, z, WATER, d - n) }
                self.wake(x, y, z); self.wake(x, y - 1, z); return
            }
            GRASS => { self.clear(x, y - 1, z); return }
            LEAF => { self.swap((x, y, z), (x, y - 1, z)); return }
            _ => {}
        }
        let k = x as usize + z as usize * X;
        if self.stale[k] != 0 {
            // Measuring closes gaps, which can move the water in this very cell.
            self.measure(k);
            if self.c[ix(x, y, z)] != [WATER, d] { self.wake(x, y, z); return }
        }
        if y < self.surf[k] as i32 && y >= self.surf[k] as i32 - self.deep[k] as i32 {
            // Open water pours into a roofed gap beside it.
            for (dx, dz) in D4 {
                let (a, b) = (x + dx, z + dz);
                if self.get(a, y, b) != AIR { continue }
                let j = a as usize + b as usize * X;
                if self.stale[j] != 0 { self.measure(j) }
                if self.surf[j] as i32 <= y { continue }
                let n = (self.lev[k] - y * DROP).min(DROP);
                self.set(a, y, b, WATER, n as u8);
                self.pour(k, -n); self.measure(k);
                return
            }
            return
        }
        self.roofed[tile(x, y, z)] = ix(x, y, z) as u32;
        let turn = self.below(4) as usize;
        for k in 0..4 {
            let (dx, dz) = D4[(turn + k) & 3];
            let (a, b) = (x + dx, z + dz);
            if self.get(a, y, b) == AIR && self.get(a, y - 1, b) == AIR { self.swap((x, y, z), (a, y - 1, b)); return }
            // Neighbors under a roof share what they hold.
            if inside(a, y, b) && self.get(a, y, b) == WATER {
                let e = self.data(a, y, b);
                if d > e + 1 { let n = (d - e) / 2; self.set(x, y, z, WATER, d - n); self.set(a, y, b, WATER, e + n); self.wake(x, y, z); return }
            }
        }
        for k in 0..4 {
            let (dx, dz) = D4[(turn + k) & 3];
            if d > 12 && self.get(x + dx, y, z + dz) == AIR { self.set(x, y, z, WATER, d - d / 2); self.set(x + dx, y, z + dz, WATER, d / 2); return }
        }
    }

    // ---- open water --------------------------------------------------------
    // Find the surface of a column under any plants, and close gaps beneath it.
    fn measure(&mut self, k: usize) {
        let (x, z) = ((k % X) as i32, (k / X) as i32);
        // Each pass closes the highest gap, so every voxel below the surface ends up full.
        loop {
            let mut y = self.top[k] as i32;
            while y > 0 && matches!(self.get(x, y - 1, z), AIR | LEAF | GRASS | FIRE) { y -= 1 }
            let mut n = 0;
            while n < 250 && y - n > 0 && self.get(x, y - 1 - n, z) == WATER { n += 1 }
            self.surf[k] = y as u8; self.deep[k] = n as u8;
            if n < 2 { break }
            let mut gap = 0;
            for j in (y - n..y - 1).rev() { if self.data(x, j, z) < FULL { gap = j + 1; break } }
            if gap == 0 { break }
            let j = gap - 1;
            let (low, high) = (self.data(x, j, z), self.data(x, y - 1, z));
            let m = (FULL - low).min(high);
            self.set(x, j, z, WATER, low + m);
            if m == high { self.set(x, y - 1, z, AIR, 0) } else { self.set(x, y - 1, z, WATER, high - m) }
        }
        let y = self.surf[k] as i32;
        self.lev[k] = if self.deep[k] > 0 { (y - 1) * DROP + self.data(x, y - 1, z) as i32 } else { y * DROP };
        self.stale[k] = 0;
    }
    fn settle(&mut self) {
        let mut list = std::mem::take(&mut self.stales);
        for k in list.drain(..) { if self.stale[k as usize] != 0 { self.measure(k as usize) } }
        if self.stales.is_empty() { self.stales = list }
    }
    // Deep water rises through the rock and leaves the mountain as a river.
    fn rise(&mut self) {
        let k = self.below((X * Z) as u32) as usize;
        if self.deep[k] < 8 || self.surf[k] as i32 > SEA + 8 || self.stale[k] | self.stale[self.spring] != 0 { return }
        let n = DROP * 5 / 2;
        self.pour(k, -n);
        self.pour(self.spring, n);
        self.settle();
    }
    // Each pair of columns is joined by a pipe. A difference in level speeds the pipe
    // up, so water overshoots, and that is a wave. Deep water carries waves faster
    // than shallow water, so they bunch up and steepen on a beach.
    fn tide(&mut self) {
        self.settle();
        let (wx, wz) = (self.wind[0], self.wind[1]);
        let power = root((wx * wx + wz * wz) * 16) / 4;
        let (ax, az) = if power > 0 { (wx * 150 / power, wz * 150 / power) } else { (0, 0) };
        let beat = (self.tick as i32 & 0xFFFF) * 86;
        self.out.fill(0);
        for axis in 0..2 {
            let step = if axis == 0 { 1 } else { X };
            let push = if axis == 0 { wx } else { wz };
            let (q, mv) = if axis == 0 { (&mut self.qx, &mut self.mx) } else { (&mut self.qz, &mut self.mz) };
            for z in 0..Z { for x in 0..X {
                let k = x + z * X;
                if (axis == 0 && x + 1 == X) || (axis == 1 && z + 1 == Z) { continue }
                let j = k + step;
                let (na, nb) = (self.deep[k] as i32, self.deep[j] as i32);
                if na | nb == 0 { q[k] = 0; mv[k] = 0; continue }
                let d = self.lev[k] - self.lev[j];
                // A film of water clings until it is deep enough to run.
                if (nb == 0 && d < 20) || (na == 0 && d > -20) { q[k] = 0; mv[k] = 0; continue }
                let depth = na.max(nb).min(26);
                let mut v = q[k] + d * (12 + depth * 3) / 16;
                if na > 7 && nb > 7 {
                    let p = ((x as i32 * ax + z as i32 * az - beat) >> 6) & 63;
                    let wave = if p < 32 { p * (32 - p) } else { -(p - 32) * (64 - p) };
                    v += wave * push / 90;
                }
                v -= v / 56;
                let edge = x.min(z).min(X - 1 - x).min(Z - 1 - z);
                if edge < 8 { v -= v / 6 }
                v = v.clamp(-3000, 3000);
                q[k] = v;
                let m = v / 16;
                mv[k] = m;
                if m > 0 { self.out[k] += m } else { self.out[j] -= m }
            } }
        }
        self.gain.fill(0);
        for axis in 0..2 {
            let step = if axis == 0 { 1 } else { X };
            for k in 0..X * Z - step {
                let m = if axis == 0 { self.mx[k] } else { self.mz[k] };
                if m == 0 { continue }
                let (a, b) = if m > 0 { (k, k + step) } else { (k + step, k) };
                let have = if self.deep[a] == 0 { 0 } else { self.lev[a] - (self.surf[a] as i32 - self.deep[a] as i32) * DROP };
                let mut n = m.abs();
                if self.out[a] > have { n = n * have / self.out[a]; let v = n * 16 * m.signum(); if axis == 0 { self.qx[k] = v } else { self.qz[k] = v } }
                if n == 0 { continue }
                let drop = self.lev[a] - self.lev[b];
                self.gain[a] -= n;
                let ledge = (self.surf[a] as i32 - self.deep[a] as i32) * DROP > self.lev[b];
                if ledge && drop > 4 * DROP && n > 8 && self.parts.len() < PMAX / 2 {
                    // Water leaves a ledge as spray and lands on its own.
                    let (x, z) = ((b % X) as i32, (b / X) as i32);
                    let y = (self.lev[a] / DROP).min(Y as i32 - 1);
                    let (dx, dz) = (x - (a % X) as i32, z - (a / X) as i32);
                    if self.spawn(x, y, z, [dx * 130, 0, dz * 130], WATER, n.min(FULL as i32) as u8) { self.gain[b] += n - n.min(DROP); continue }
                }
                self.gain[b] += n;
                if n > 26 && self.deep[a] < 4 && self.deep[a] > 0 {
                    let rare = if self.surf[a] as i32 > SEA + 3 { 60_000 / n as u32 } else { 1400 };
                    if self.odds(rare) { self.drag(a, b); self.measure(a); self.measure(b) }
                }
            }
        }
        for k in 0..X * Z {
            let g = self.gain[k];
            // Foam is a picture of breaking water and has no effect on the flow.
            let rush = (g.abs() * 3 + if self.deep[k] < 5 { self.out[k] } else { 0 }).min(255) as u8;
            self.foam[k] = if rush > 70 { self.foam[k].max(rush) } else { self.foam[k].saturating_sub(5) };
            if g != 0 { self.pour(k, g) }
            if self.deep[k] == 1 {
                let (x, y, z) = ((k % X) as i32, self.surf[k] as i32 - 1, (k / X) as i32);
                if y < 1 || self.get(x, y, z) != WATER { continue }
                let [bed, wet] = self.c[ix(x, y - 1, z)];
                let d = self.data(x, y, z) as i32;
                let n = (cap(bed) - 12 - wet as i32).min(d).min(10);
                if n > 0 {
                    self.set(x, y - 1, z, bed, wet + n as u8);
                    if n == d { self.set(x, y, z, AIR, 0) } else { self.set(x, y, z, WATER, (d - n) as u8) }
                }
            }
        }
    }
    // Open water rising or falling matters to the voxel pass only beside a roofed gap.
    fn ripple(&mut self, x: i32, y: i32, z: i32, m: u8, d: u8) {
        if !self.quiet(x, y, z, m, d) || m != WATER { return }
        for (dx, dz) in D4 {
            let (a, b) = (x + dx, z + dz);
            if self.get(a, y, b) == AIR && self.surf[a as usize + b as usize * X] as i32 > y { self.wake(x, y, z) }
        }
    }
    // Add or take water at the top of a column.
    fn pour(&mut self, k: usize, g: i32) {
        let (x, z) = ((k % X) as i32, (k / X) as i32);
        let (mut g, mut y) = (g, self.surf[k] as i32 - 1);
        if self.deep[k] == 0 { y += 1 }
        while g < 0 && y >= 0 && self.get(x, y, z) == WATER {
            let d = self.data(x, y, z) as i32;
            if d > -g { self.ripple(x, y, z, WATER, (d + g) as u8); g = 0 } else { self.ripple(x, y, z, AIR, 0); g += d; y -= 1 }
        }
        while g > 0 && y < Y as i32 - 1 {
            let [m, d] = self.c[ix(x, y, z)];
            if m == WATER {
                let n = (DROP - d as i32).min(g);
                if n > 0 { self.ripple(x, y, z, WATER, d + n as u8); g -= n }
            } else if matches!(m, AIR | GRASS | LEAF | FIRE) {
                if m != AIR { self.clear(x, y, z) }
                let n = g.min(DROP);
                self.ripple(x, y, z, WATER, n as u8); g -= n;
            } else { break }
            y += 1;
        }
        if g != 0 { self.breathe(x, y.clamp(0, Y as i32 - 1), z, g) }
    }
    // Fast shallow water carries one voxel of its bed downstream. Roots hold it.
    fn drag(&mut self, a: usize, b: usize) {
        if self.stale[a] | self.stale[b] != 0 { return }
        let (x, z, p, q) = ((a % X) as i32, (a / X) as i32, (b % X) as i32, (b / X) as i32);
        let (na, nb) = (self.deep[a] as i32, self.deep[b] as i32);
        let bed = self.surf[a] as i32 - na - 1;
        let [m, wet] = self.c[ix(x, bed.max(0), z)];
        if bed < 3 || !(m == SOIL || m == SAND || m == ASH) { return }
        let to = self.surf[b] as i32 - nb;
        if to > bed || self.get(p, to + nb, q) != AIR { return }
        if D4.iter().any(|d| burns(self.get(x + d.0, bed + 1, z + d.1))) && !self.odds(12) { return }
        let last = self.data(x, bed + na, z);
        self.set(x, bed + na, z, AIR, 0);
        self.set(x, bed, z, WATER, if na == 1 { last } else { FULL });
        if na > 1 { self.set(x, bed + na - 1, z, WATER, last) }
        if nb > 0 { let last = self.data(p, to + nb - 1, q); self.set(p, to + nb, q, WATER, last); for y in to + 1..to + nb { self.set(p, y, q, WATER, FULL) } }
        self.set(p, to, q, m, wet);
    }
    // Pressure. Water under a roof links the open surfaces it touches, and the
    // highest of them feeds the lowest. This fills tunnels and levels siphons.
    fn siphon(&mut self) {
        self.searched = 0;
        for _ in 0..TN / 12 {
            if self.searched > 20_000 { break }
            self.roof_at = (self.roof_at + 1) % TN;
            let i = self.roofed[self.roof_at];
            if i == u32::MAX { continue }
            let at = |i: usize| ((i % X) as i32, (i / X % Y) as i32, (i / (X * Y)) as i32);
            let k = { let p = at(i as usize); p.0 as usize + p.2 as usize * X };
            if self.stale[k] != 0 { self.measure(k) }
            let y = at(i as usize).1;
            if self.c[i as usize][0] != WATER || y >= self.surf[k] as i32 - self.deep[k] as i32 { self.roofed[self.roof_at] = u32::MAX; continue }
            if self.round == 255 { self.seen.fill(0); self.round = 0 }
            self.round += 1;
            self.queue.clear(); self.queue.push(i); self.seen[i as usize] = self.round;
            let (mut high, mut low) = ((i32::MIN, 0usize), (i32::MAX, 0usize, false));
            let mut n = 0;
            while n < self.queue.len() && n < 5000 {
                self.searched += 1;
                let i = self.queue[n] as usize; n += 1;
                let (x, y, z) = at(i);
                let k = x as usize + z as usize * X;
                if self.stale[k] != 0 { self.measure(k) }
                if self.c[i][0] != WATER { continue }
                if y >= self.surf[k] as i32 - self.deep[k] as i32 && y < self.surf[k] as i32 {
                    let l = self.lev[k];
                    if l > high.0 { high = (l, k) }
                    if l < low.0 { low = (l, k, false) }
                    continue;
                }
                let d = self.c[i][1] as i32;
                if d < DROP && y * DROP + d < low.0 { low = (y * DROP + d, i, true) }
                for (a, b, c) in [(x, y + 1, z), (x + 1, y, z), (x - 1, y, z), (x, y, z + 1), (x, y, z - 1), (x, y - 1, z)] {
                    if !inside(a, b, c) { continue }
                    let j = ix(a, b, c);
                    let m = self.c[j][0];
                    if m == AIR && b > y - 1 && b * DROP < low.0 { low = (b * DROP, j, true) }
                    if m == WATER && self.seen[j] != self.round { self.seen[j] = self.round; self.queue.push(j as u32) }
                }
            }
            if high.0 == i32::MIN || low.0 == i32::MAX || high.0 - low.0 < 12 { continue }
            let gap = high.0 - low.0;
            let have = high.0 - (self.surf[high.1] as i32 - self.deep[high.1] as i32) * DROP;
            let room = if low.2 { DROP - if self.c[low.1][0] == WATER { self.c[low.1][1] as i32 } else { 0 } } else { DROP };
            // Ease between open surfaces. Larger steps would keep the waves going.
            let n = (if low.2 { gap / 2 } else { gap / 8 }).min(have).min(room);
            if n < 1 { continue }
            self.pour(high.1, -n);
            if low.2 {
                let (x, y, z) = at(low.1);
                let d = if self.c[low.1][0] == WATER { self.c[low.1][1] } else { 0 };
                self.set(x, y, z, WATER, d + n as u8);
            } else { self.measure(low.1); self.pour(low.1, n) }
            self.measure(high.1);
        }
    }

    // ---- animals -----------------------------------------------------------
    fn birth(&mut self, kind: i32) -> bool {
        for _ in 0..60 {
            let (x, z) = (10 + self.below(X as u32 - 20), 10 + self.below(Z as u32 - 20));
            let k = x as usize + z as usize * X;
            let (s, n) = (self.surf[k] as i32, self.deep[k] as i32);
            let y = match kind {
                DEER if n == 0 && self.meadow[k] != 0 && s > SEA && s < 80 && self.get(x, s - 1, z) == SOIL => s,
                BIRD => (self.top(x, z) + 20).min(Y as i32 - 8),
                FISH if n > 8 => s - 4,
                _ => continue,
            };
            let b = Beast { x: x * 256 + 128, y: y * 256, z: z * 256 + 128, vx: 60, vy: 0, vz: 0, kind, pose: 0, food: 700, age: self.below(4000), hx: 60, hz: 0 };
            self.beasts.push(b);
            return true;
        }
        false
    }
    fn live(&mut self) {
        let mut count = [0; 3];
        for b in &self.beasts { count[b.kind as usize] += 1 }
        // New arrivals keep a kind from vanishing after a bad day.
        if self.tick.is_multiple_of(240) { for (k, least) in [(DEER, 6), (BIRD, 24), (FISH, 40)] { if count[k as usize] < least { self.birth(k); } } }
        let night = self.sun() < 12;
        let mut i = 0;
        while i < self.beasts.len() {
            let mut b = self.beasts[i];
            b.age += 1;
            let alive = match b.kind { DEER => self.deer(&mut b, i, night, count[0]), BIRD => self.bird(&mut b, i, night), _ => self.fish(&mut b, i, count[2]) };
            // Remember the last heading so a resting animal keeps facing that way.
            if b.vx.abs() + b.vz.abs() > 12 { b.hx += (b.vx - b.hx) / 4; b.hz += (b.vz - b.hz) / 4 }
            if alive { self.beasts[i] = b; i += 1 } else { self.beasts.swap_remove(i); }
        }
    }
    // Average offset and heading of nearby kin.
    fn kin(&self, b: &Beast, me: usize, reach: i32) -> [i32; 6] {
        let mut s = [0i32; 6];
        for (j, o) in self.beasts.iter().enumerate() {
            if j == me || o.kind != b.kind { continue }
            let (x, y, z) = ((o.x - b.x) >> 8, (o.y - b.y) >> 8, (o.z - b.z) >> 8);
            let d = x.abs() + y.abs() + z.abs();
            if d > reach { continue }
            s[5] += 1; s[0] += x; s[1] += y; s[2] += z; s[3] += o.vx; s[4] += o.vz;
            if d < 6 { s[0] -= x * 12; s[1] -= y * 12; s[2] -= z * 12 }
        }
        let n = s[5].max(1);
        for v in &mut s[..5] { *v /= n }
        s
    }
    // The way out of nearby fire, or zero.
    fn fear(&self, x: i32, y: i32, z: i32) -> (i32, i32) {
        let mut f = (0, 0);
        for c in -2..=2 { for a in -2..=2 { for e in -1..=1 {
            let (p, q, r) = (x + a * 8, y + e * 8, z + c * 8);
            if inside(p, q, r) && self.hot[tile(p, q, r)] > 0 { f.0 -= a; f.1 -= c; if a == 0 && c == 0 { f.0 += 2 } }
        } } }
        f
    }
    fn aim(b: &mut Beast, dx: i32, dz: i32, speed: i32, ease: i32) {
        let l = root(dx * dx + dz * dz).max(1);
        b.vx += (dx * speed / l - b.vx) / ease; b.vz += (dz * speed / l - b.vz) / ease;
    }
    fn deer(&mut self, b: &mut Beast, me: usize, night: bool, count: i32) -> bool {
        let (x, z) = (b.x >> 8, b.z >> 8);
        let k = x as usize + z as usize * X;
        if self.stale[k] != 0 { self.measure(k) }
        let (ground, n) = (self.surf[k] as i32, self.deep[k] as i32);
        let y = b.y >> 8;
        if matches!(self.get(x, y.min(Y as i32 - 1), z), FIRE | LAVA) { return false }
        if self.tick.is_multiple_of(8) { b.food -= if night { 1 } else { 2 } }
        if b.food <= 0 { return false }
        let scared = self.quake > 60;
        if n > 1 {
            // Swim. The current carries the animal while it looks for higher ground.
            b.pose = 3; b.food -= 1;
            b.vx += (self.qx[k] / 10 - b.vx) / 6; b.vz += (self.qz[k] / 10 - b.vz) / 6;
            let mut best = (ground, 0, 0);
            for (dx, dz) in D4 { for r in [4, 12, 24] { let (p, q) = (x + dx * r, z + dz * r); if inside(p, 0, q) { let j = p as usize + q as usize * X; let h = self.surf[j] as i32 + if self.deep[j] == 0 { 40 } else { 0 }; if h > best.0 { best = (h, dx, dz) } } } }
            b.vx += best.1 * 9; b.vz += best.2 * 9;
        } else if (self.tick as usize + me * 5).is_multiple_of(12) || scared {
            let f = self.fear(x, ground.min(Y as i32 - 1), z);
            if f != (0, 0) || scared {
                b.pose = 2;
                let d = if f != (0, 0) { f } else { (b.vx + self.below(60) - 30, b.vz + self.below(60) - 30) };
                Self::aim(b, d.0 * 16, d.1 * 16, 120, 2);
            } else if night { b.pose = 4; b.vx = 0; b.vz = 0 }
            else {
                let mut meal = None;
                for _ in 0..14 { let (p, q) = (x + self.below(13) - 6, z + self.below(13) - 6); if inside(p, 0, q) { let h = self.surf[p as usize + q as usize * X] as i32; if h < Y as i32 && self.get(p, h, q) == GRASS { meal = Some((p, h, q)); break } } }
                match meal {
                    Some((p, h, q)) if b.food < 1500 && (p - x).abs() + (q - z).abs() < 5 => {
                        b.pose = 1; b.vx = (p - x) * 5; b.vz = (q - z) * 5; b.food += 46; self.clear(p, h, q);
                        if b.food > 1300 && count < 36 && self.odds(50) { b.food -= 700; let mut young = *b; young.age = 0; young.food = 500; young.vx = -40; self.beasts.push(young) }
                    }
                    Some((p, _, q)) if b.food < 1500 => { b.pose = 0; Self::aim(b, p - x, q - z, 42, 2) }
                    _ => {
                        b.pose = 0;
                        let s = self.kin(b, me, 70);
                        let (dx, dz) = (b.vx + s[0] * 2 + self.below(90) - 45, b.vz + s[2] * 2 + self.below(90) - 45);
                        if self.odds(3) { b.vx = 0; b.vz = 0 } else { Self::aim(b, dx, dz, 44, 2) }
                    }
                }
            }
        }
        // Take the step only onto ground an animal could climb.
        for axis in 0..2 {
            let (mut p, mut q) = (b.x, b.z);
            if axis == 0 { p += b.vx } else { q += b.vz }
            let (a, c) = (p >> 8, q >> 8);
            let j = if inside(a - 3, 0, c - 3) && inside(a + 3, 0, c + 3) { Some(a as usize + c as usize * X) } else { None };
            let ok = j.is_some_and(|j| { let up = self.surf[j] as i32 - ground; (n > 1 || self.deep[j] < 2) && up <= 3 && (up >= -5 || n > 1) && !matches!(self.get(a, self.surf[j] as i32 - 1, c), LAVA | WOOD) });
            if ok { b.x = p; b.z = q } else if axis == 0 { b.vx = -b.vx / 2 } else { b.vz = -b.vz / 2 }
        }
        let k = (b.x >> 8) as usize + (b.z >> 8) as usize * X;
        let goal = if self.deep[k] > 1 { self.lev[k] * 256 / DROP - 500 } else { (self.surf[k] as i32 - self.deep[k] as i32) * 256 };
        b.vy = (goal - b.y).clamp(-200, 200) / 2;
        b.y += b.vy;
        true
    }
    fn bird(&mut self, b: &mut Beast, me: usize, night: bool) -> bool {
        let (x, y, z) = ((b.x >> 8).clamp(0, X as i32 - 1), (b.y >> 8).clamp(0, Y as i32 - 1), (b.z >> 8).clamp(0, Z as i32 - 1));
        let roof = self.top(x, z);
        if matches!(self.get(x, y, z), FIRE | LAVA) { return false }
        let alarm = self.quake > 100 || self.rest > 40 || self.hot[tile(x, (roof).min(Y as i32 - 1), z)] > 0;
        let perch = roof > SEA + 4 && roof < Y as i32 - 8 && matches!(self.get(x, roof - 1, z), LEAF | WOOD);
        if b.pose == 4 {
            if (night || self.storm > 0 || b.food < 300) && !alarm && perch { b.y = roof * 256; b.food += 2; return true }
            b.pose = 0; b.vy = 190;
        }
        if (night || self.storm > 0 || b.food < 60) && !alarm && perch && y - roof < 4 { b.pose = 4; b.vx = 0; b.vy = 0; b.vz = 0; return true }
        let t = tile(x, y, z);
        if (self.tick as usize + me).is_multiple_of(4) {
            b.food = (b.food - 1).max(0);
            let s = self.kin(b, me, 46);
            let home = 2 * ((self.tick / 900) as i32 + (me as i32 % 3) * 5);
            let (hx, hz) = (90 + (hash(home, 1, 8) % 200) as i32, 90 + (hash(home, 2, 8) % 200) as i32);
            let (dx, dz) = (s[0] * 5 + s[3] / 2 + (hx - x) / 2 + self.below(30) - 15, s[2] * 5 + s[4] / 2 + (hz - z) / 2 + self.below(30) - 15);
            Self::aim(b, dx, dz, if alarm { 260 } else { 170 }, 7);
            let rest = night || self.storm > 0 || b.food < 60;
            let goal = if rest { roof + 1 } else { (roof.max(SEA) + 16 + (s[1]).clamp(-6, 6)).min(Y as i32 - 12) };
            b.vy += ((goal - y) * 9 - b.vy) / 5;
            if !rest && self.odds(900) { self.seed(x, z); }
        }
        b.x = (b.x + b.vx + self.u[t] * 2).clamp(512, X as i32 * 256 - 512);
        b.z = (b.z + b.vz + self.w[t] * 2).clamp(512, Z as i32 * 256 - 512);
        b.y = (b.y + b.vy).clamp((roof * 256).min(Y as i32 * 256 - 600), Y as i32 * 256 - 600);
        true
    }
    fn fish(&mut self, b: &mut Beast, me: usize, count: i32) -> bool {
        let (x, z) = (b.x >> 8, b.z >> 8);
        let k = x as usize + z as usize * X;
        if self.stale[k] != 0 { self.measure(k) }
        let (s, n) = (self.surf[k] as i32, self.deep[k] as i32);
        if n < 2 { b.food -= 12; b.pose = 1; b.y = (s - n) * 256; return b.food > 0 }
        b.pose = 0; b.food = (b.food + 1).min(900);
        if (self.tick as usize + me).is_multiple_of(5) {
            let q = self.kin(b, me, 26);
            let (mut dx, mut dz) = (b.vx + q[0] * 4 + q[3] / 3 + self.below(50) - 25, b.vz + q[2] * 4 + q[4] / 3 + self.below(50) - 25);
            for (a, c) in D4 { for r in [4, 9] { let (p, w) = (x + a * r, z + c * r); if !inside(p, 0, w) || self.deep[p as usize + w as usize * X] < 5 { dx -= a * 60; dz -= c * 60 } } }
            Self::aim(b, dx, dz, if self.quake > 60 { 130 } else { 64 }, 3);
            let goal = (s - n + 2).max(s - 3 - (hash(me as i32, 4, 4) % 7) as i32);
            b.vy = ((goal * 256 - b.y) / 12).clamp(-60, 60);
            if count < 90 && b.age > 3000 && self.odds(2400) { b.age = 0; let mut young = *b; young.vx = -b.vx; self.beasts.push(young) }
        }
        b.x = (b.x + b.vx + self.qx[k] / 24).clamp(512, X as i32 * 256 - 512);
        b.z = (b.z + b.vz + self.qz[k] / 24).clamp(512, Z as i32 * 256 - 512);
        b.y = (b.y + b.vy).clamp((s - n) * 256, (s - 1) * 256);
        true
    }
    fn burn(&mut self, x: i32, y: i32, z: i32, d: u8) {
        self.wake(x, y, z);
        let t = tile(x, y, z);
        let r = self.rnd();
        for (dx, dy, dz) in [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, 1, 0)] {
            if self.get(x + dx, y + dy, z + dz) == WATER {
                let n = self.data(x + dx, y + dy, z + dz) as i32;
                self.set(x + dx, y + dy, z + dz, AIR, 0);
                self.steam(x, y, z, n);
                self.set(x, y, z, if d > 40 { ASH } else { AIR }, 0);
                return
            }
        }
        if r & 3 == 0 { self.temp[t] = (self.temp[t] + 5).min(900); self.smoke[t] = (self.smoke[t] + 26).min(9000) }
        // Try two neighbors. Wind leans the choice downwind, heat leans it up.
        let wind = (self.u[t], self.w[t]);
        let lean = |v: i32, r: u32| { let k = (r & 63) as i32; if k < v.abs().min(40) { v.signum() } else { (r >> 8) as i32 % 3 - 1 } };
        for k in 0..2 {
            let q = if k == 0 { r >> 3 } else { self.rnd() };
            let (a, b, c) = (x + lean(wind.0, q), y + [0, 1, 1, -1, 0, 2, 1, 0][(q >> 14) as usize & 7], z + lean(wind.1, q >> 10));
            let m = self.get(a, b, c);
            if !burns(m) { continue }
            let dry = self.data(a, b, c) as u32;
            let hard = match m { GRASS => 14, LEAF => 13, _ => 70 };
            let damp = if self.vap[t] + self.cloud[t] > self.sat(0, y / 8) { 2 } else { 1 };
            if self.odds((hard * damp * 24 / (24 + dry)).max(2)) { self.ignite(a, b, c) }
        }
        if r >> 20 < 5 && self.get(x, y + 1, z) == AIR {
            let v = [wind.0 * 18 + self.below(160) - 80, 260 + self.below(260), wind.1 * 18 + self.below(160) - 80];
            self.spawn(x, y + 1, z, v, FIRE, 0);
        }
        if d <= 1 {
            let ash = y > 0 && self.get(x, y - 1, z) != AIR && r & 0x300 == 0;
            self.set(x, y, z, if ash { ASH } else { AIR }, 0)
        } else if r & 64 == 0 { self.set(x, y, z, FIRE, d - 1) }
    }
    fn lava(&mut self, x: i32, y: i32, z: i32) {
        self.wake(x, y, z);
        let t = tile(x, y, z);
        self.temp[t] = (self.temp[t] + 1).min(900);
        for (dx, dy, dz) in [(0, 1, 0), (1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0)] {
            let (a, b, c) = (x + dx, y + dy, z + dz);
            match self.get(a, b, c) {
                WATER => { let n = self.data(a, b, c) as i32; self.set(a, b, c, AIR, 0); self.steam(x, y, z, n); self.set(x, y, z, ROCK, 0); return }
                GRASS | LEAF | WOOD => self.ignite(a, b, c),
                _ => {}
            }
        }
        if self.odds(420) { self.set(x, y, z, ROCK, 0); return }
        if !self.odds(2) || y == 0 { return }
        if self.get(x, y - 1, z) == AIR { self.swap((x, y, z), (x, y - 1, z)); return }
        let turn = self.below(4) as usize;
        for k in 0..4 {
            let (dx, dz) = D4[(turn + k) & 3];
            let (a, b) = (x + dx, z + dz);
            if self.get(a, y, b) == AIR {
                if self.get(a, y - 1, b) == AIR { self.swap((x, y, z), (a, y - 1, b)); return }
                if self.get(x, y - 1, z) == LAVA && self.odds(3) { self.swap((x, y, z), (a, y, b)); return }
            }
        }
    }

    // ---- things in flight: rain, blown sand, embers and debris ---------------
    fn fly(&mut self) {
        let mut i = 0;
        while i < self.parts.len() {
            let mut p = self.parts[i];
            let m = p.m as u8;
            let c = |v: i32, n: usize| (v >> 8).clamp(0, n as i32 - 1);
            let t = tile(c(p.x, X), c(p.y, Y), c(p.z, Z));
            let (wx, wz) = (self.u[t] * 16, self.w[t] * 16);
            let drag = match m { WATER => 5, FIRE => 4, SAND | ASH => 5, _ => 40 };
            p.vx += (wx - p.vx) / drag; p.vz += (wz - p.vz) / drag;
            p.vy -= match m { FIRE => 9, SAND | ASH => 14, _ => 34 };
            p.vy = p.vy.max(if m == WATER { -760 } else { -900 });
            let steps = 1 + (p.vx.abs().max(p.vy.abs()).max(p.vz.abs()) >> 8);
            let mut done = false;
            for _ in 0..steps {
                let was = (c(p.x, X), c(p.y, Y), c(p.z, Z));
                p.x = (p.x + p.vx / steps).clamp(0, X as i32 * 256 - 1);
                p.z = (p.z + p.vz / steps).clamp(0, Z as i32 * 256 - 1);
                p.y += p.vy / steps;
                if p.y >= Y as i32 * 256 { p.y = Y as i32 * 256 - 1; p.vy = 0 }
                let at = (p.x >> 8, p.y >> 8, p.z >> 8);
                let hit = if p.y < 0 { ROCK } else { self.get(at.0, at.1, at.2) };
                if hit == AIR { continue }
                done = self.arrive(m, p.d as u8, was, at, hit);
                if done { break }
            }
            if m == FIRE { p.d += 1; if p.d > 90 { done = true } }
            if done { self.parts.swap_remove(i); } else { self.parts[i] = p; i += 1 }
        }
    }
    fn arrive(&mut self, m: u8, mut d: u8, was: (i32, i32, i32), at: (i32, i32, i32), hit: u8) -> bool {
        let (x, y, z) = at;
        if m == FIRE { if burns(hit) && (hit != WOOD) { self.ignite(x, y, z) } return true }
        if m == WATER {
            match hit {
                LEAF | GRASS => { self.set(x, y, z, hit, 0); return false }
                FIRE => { let f = self.data(x, y, z); self.set(x, y, z, if f > 60 { ASH } else { AIR }, 0); self.steam(x, y, z, d as i32); return true }
                LAVA => { self.set(x, y, z, ROCK, 0); self.steam(x, y, z, d as i32); return true }
                // The ground drinks what it can. The rest pools on top.
                SOIL | SAND => {
                    let held = self.data(x, y, z);
                    let n = (cap(hit) as u8).saturating_sub(held).min(d);
                    self.set(x, y, z, hit, held + n); d -= n;
                    if d == 0 { return true }
                }
                _ => {}
            }
        }
        let mut q = was.1;
        while q < Y as i32 && self.get(was.0, q, was.2) != AIR { q += 1 }
        if q < Y as i32 { self.set(was.0, q, was.2, m, d) }
        else { self.breathe(was.0, Y as i32 - 1, was.2, units(m, d) as i32) }
        true
    }

    // ---- air ---------------------------------------------------------------
    pub fn sun(&self) -> i32 { let p = (self.tick % DAY) as i32; if p < 2160 { p * (2160 - p) / 4556 } else { 0 } }
    // Vapor one air cell can hold. Doubles every 10 degrees and falls with height.
    fn sat(&self, temp: i32, y: i32) -> i32 {
        let cold = if self.storm > 0 && y > 7 { 64 } else { 0 };
        let k = (temp - y * 28 - cold + if y < 7 { 520 } else { 420 }).clamp(0, 1200);
        const S: [i32; 10] = [256, 274, 294, 315, 338, 362, 388, 416, 446, 478];
        let (a, b) = (k / 160, (k % 160) / 16);
        (S[b as usize] * 18 / 10) << a
    }
    fn air(&mut self) {
        const XZ: usize = TX * TY;
        let sun = self.sun();
        self.gusts();
        let shut: Vec<bool> = self.solid.iter().map(|n| *n > 230).collect();
        let id = |x: usize, y: usize, z: usize| x + y * TX + z * XZ;
        // Land warms quickly in the sun and the sea holds its heat.
        for z in 0..TZ { for x in 0..TX {
            let (gx, gz) = ((x * T + 3) as i32, (z * T + 3) as i32);
            let h = self.top(gx, gz);
            let wet = h > 0 && self.get(gx, h - 1, gz) == WATER;
            let y = (h as usize / T).min(TY - 1);
            let shade: i32 = (y..TY).map(|q| self.cloud[id(x, q, z)]).sum::<i32>() / 40;
            let goal = if wet { 32 + sun / 10 } else { -70 + (sun - shade.min(sun)) * 9 / 8 };
            let t = id(x, y, z);
            self.temp[t] += (goal - self.temp[t]) / 12;
            for q in 0..TY { let t = id(x, q, z); self.temp[t] -= (self.temp[t] - if q > y { 8 } else { self.temp[t] }) / 24 }
        } }
        let mut mean = [0i32; TY];
        for t in 0..TN { mean[(t / TX) % TY] += self.temp[t] }
        for m in &mut mean { *m /= (TX * TZ) as i32 }
        for z in 0..TZ { for y in 0..TY { for x in 0..TX {
            let i = id(x, y, z);
            let (e, n) = (id((x + 1) % TX, y, z), id(x, y, (z + 1) % TZ));
            let high = 3 + y as i32 * 3 / 4;
            if shut[i] || shut[e] { self.u[i] = 0 } else { let g = self.wind[0] * high / 9; self.u[i] += (g - self.u[i]) / 8 + (g - self.u[i]).signum() }
            if shut[i] || shut[n] { self.w[i] = 0 } else { let g = self.wind[1] * high / 9; self.w[i] += (g - self.w[i]) / 8 + (g - self.w[i]).signum() }
            if y + 1 == TY || shut[i] || shut[i + TX] { self.v[i] = 0 } else {
                let lift = (self.temp[i] - mean[y]) / 14 + self.cloud[i] / 900;
                self.v[i] += lift - self.v[i] / 5;
            }
        } } }
        // Push air out of crowded cells until what flows in also flows out.
        for pass in 0..8 { for z in 0..TZ { for y in 0..TY { for x in 0..TX {
            if (x + y + z) & 1 != pass & 1 { continue }
            let i = id(x, y, z);
            if shut[i] { continue }
            let (xm, zm) = (id((x + TX - 1) % TX, y, z), id(x, y, (z + TZ - 1) % TZ));
            let (xp, zp) = (id((x + 1) % TX, y, z), id(x, y, (z + 1) % TZ));
            let open = [!shut[xp], !shut[xm], !shut[zp], !shut[zm], y + 1 < TY && !shut[i + TX], y > 0 && !shut[i - TX]];
            let n = open.iter().filter(|o| **o).count() as i32;
            if n == 0 { continue }
            let div = self.u[i] - self.u[xm] + self.w[i] - self.w[zm] + self.v[i] - if y > 0 { self.v[i - TX] } else { 0 };
            let (f, mut rest) = (div / n, div % n);
            let mut take = || { let r = rest.signum(); rest -= r; f + r };
            if open[0] { self.u[i] -= take() }
            if open[1] { self.u[xm] += take() }
            if open[2] { self.w[i] -= take() }
            if open[3] { self.w[zm] += take() }
            if open[4] { self.v[i] -= take() }
            if open[5] { self.v[i - TX] += take() }
        } } } }
        for v in self.u.iter_mut().chain(self.v.iter_mut()).chain(self.w.iter_mut()) { *v = (*v).clamp(-60, 60) }
        for q in 0..4 {
            let mut f = std::mem::take(match q { 0 => &mut self.vap, 1 => &mut self.cloud, 2 => &mut self.smoke, _ => &mut self.temp });
            self.d.fill(0);
            // Divide toward zero. A shift would let an empty cell go into debt.
            let spread = if q == 1 { 128 } else { 64 };
            for z in 0..TZ { for y in 0..TY { for x in 0..TX {
                let i = id(x, y, z);
                if shut[i] { continue }
                for (j, v) in [(id((x + 1) % TX, y, z), self.u[i]), (id(x, y, (z + 1) % TZ), self.w[i]), (if y + 1 < TY { i + TX } else { i }, self.v[i])] {
                    if j == i || shut[j] { continue }
                    let go = if v > 0 { f[i] * v / 320 } else { f[j] * v / 320 } + (f[i] - f[j]) / spread;
                    // Never promise more than a sixth of what a cell holds.
                    let go = if q == 3 { go } else { go.clamp(-f[j] / 6, f[i] / 6) };
                    self.d[i] -= go; self.d[j] += go;
                }
            } } }
            for i in 0..TN { f[i] += self.d[i] }
            match q { 0 => self.vap = f, 1 => self.cloud = f, 2 => self.smoke = f, _ => self.temp = f }
        }
        let mut thick = (0, 0usize);
        for z in 0..TZ { for y in 0..TY { for x in 0..TX {
            let i = id(x, y, z);
            self.smoke[i] -= self.smoke[i] / 60 + (self.smoke[i] > 0) as i32;
            self.glow[i] += (self.hot[i] as i32 * 24 - self.glow[i]) / 3;
            let room = self.sat(self.temp[i], y as i32);
            let extra = self.vap[i] - room;
            if extra > 0 { let n = (extra + 3) / 4; self.vap[i] -= n; self.cloud[i] += n; self.temp[i] += n / 200 }
            else if self.cloud[i] > 0 { let n = ((-extra) / 10).min(self.cloud[i]); self.vap[i] += n; self.cloud[i] -= n }
            if self.cloud[i] > thick.0 { thick = (self.cloud[i], i) }
            // Heavy cloud gathers into drops.
            let full = 1600;
            if self.cloud[i] > full && self.below(2600) < self.cloud[i] - full + 60 {
                for _ in 0..1 + (self.cloud[i] - full) / 2600 {
                    if self.cloud[i] < DROP * AF { break }
                    let (a, b, c) = ((x * T) as i32 + self.below(8), (y * T) as i32 + self.below(8), (z * T) as i32 + self.below(8));
                    if self.get(a, b, c) == AIR && self.spawn(a, b, c, [0, -300, 0], WATER, FULL) { self.cloud[i] -= DROP * AF }
                }
            }
        } } }
        self.rest = (self.rest - 1).max(0);
        self.charge = (self.charge + (thick.0 - 3000).clamp(0, 2400) / 24 - 1).max(0);
        if self.charge > 6000 && self.rest == 0 {
            let (x, z) = ((thick.1 % TX * T) as i32 + self.below(8), (thick.1 / XZ * T) as i32 + self.below(8));
            self.strike(x, z);
        }
    }
    // Weather wanders. A person can aim the wind for a while, then it drifts again.
    fn gusts(&mut self) {
        if self.hold > 0 { self.hold -= 1 } else if self.odds(260) {
            let (a, b) = (self.below(33) - 16, self.below(33) - 16);
            self.aim = [a, b];
        }
        for k in 0..2 {
            let goal = if self.storm > 0 { self.aim[k] * 2 } else { self.aim[k] };
            if self.tick % 16 < 2 { self.wind[k] += (goal - self.wind[k]).signum() }
        }
        if self.storm > 0 { self.storm -= 1 }
    }

    // ---- shocks ------------------------------------------------------------
    pub fn strike(&mut self, x: i32, z: i32) {
        let mut best = (-1, x, z);
        for b in -10..=10 { for a in -10..=10 {
            let (p, q) = (x + a, z + b);
            if inside(p, 0, q) && self.top(p, q) > best.0 { best = (self.top(p, q), p, q) }
        } }
        let (h, x, z) = best;
        if h < 1 { return }
        self.charge = 0; self.rest = 50;
        self.say(1, x, h, z);
        for c in -2..=2i32 { for b in -3..=1i32 { for a in -2..=2i32 {
            if a * a + b * b + c * c > 7 { continue }
            let (p, q, r) = (x + a, h - 1 + b, z + c);
            match self.get(p, q, r) {
                SAND => self.turn(p, q, r, GLASS, 0),
                LEAF | WOOD | GRASS => self.ignite(p, q, r),
                SOIL | ROCK if a == 0 && c == 0 && b > -2 && inside(p, q, r) => { let d = [self.below(500) - 250, 600, self.below(500) - 250]; self.throw(p, q, r, d) }
                _ => {}
            }
        } } }
        let t = tile(x, (h).min(Y as i32 - 1), z);
        self.temp[t] += 120;
    }
    fn throw(&mut self, x: i32, y: i32, z: i32, v: [i32; 3]) {
        let [m, d] = self.c[ix(x, y, z)];
        let out = if m == ROCK { GRAVEL } else { m };
        if matches!(m, AIR | FIRE) || burns(m) { if burns(m) { self.clear(x, y, z) } return }
        if self.spawn(x, y, z, v, out, d) { self.set(x, y, z, AIR, 0) }
    }
    pub fn shake(&mut self, n: i32) {
        self.quake = n;
        let (mut x, mut z) = (95 + self.below(40), 110 + self.below(160));
        self.say(2, x, self.top(x, z), z);
        // The sea floor jolts offshore and drives water outward in a ring.
        let (ex, ez) = [(40, 330), (345, 60), (330, 340), (45, 60)][self.below(4) as usize];
        for c in -34..=34i32 { for a in -34..=34i32 {
            let (p, q, d) = (ex + a, ez + c, root(a * a + c * c));
            if d > 34 || d < 2 || !inside(p, 0, q) { continue }
            let k = p as usize + q as usize * X;
            if self.deep[k] > 4 { let v = d * (34 - d) * 17; self.qx[k] += a * v / d; self.qz[k] += c * v / d }
        } }
        // A crack runs across the island and throws its filling into the air.
        for k in 0..165 {
            if k % 3 == 0 { z = (z + self.below(5) - 2).clamp(4, Z as i32 - 5) }
            x += 1;
            let h = self.top(x, z);
            for dz in 0..2 { for y in (h - 11).max(3)..h {
                if self.get(x, y, z + dz) == WATER { continue }
                let v = [self.below(240) - 120, 420 + self.below(380), self.below(700) - 350];
                self.throw(x, y, z + dz, v);
            } }
        }
    }
    fn rumble(&mut self) {
        self.quake -= 1;
        for _ in 0..self.quake * 40 {
            let (x, z) = (self.below(X as u32), self.below(Z as u32));
            let h = self.top(x, z);
            if h < 2 { continue }
            let mut m = self.get(x, h - 1, z);
            let mut y = h - 1;
            if m == GRASS { self.clear(x, y, z); y -= 1; m = self.get(x, y, z) }
            if m == WATER {
                if self.odds(60) { let v = [self.below(300) - 150, 250 + self.below(450), self.below(300) - 150]; self.throw(x, y, z, v) }
                continue
            }
            let (dx, dz) = D4[self.below(4) as usize];
            let (a, b) = (x + dx, z + dz);
            if !inside(a, 0, b) { continue }
            let fall = y - self.top(a, b);
            let need = match m { SOIL | SAND | ASH | GRAVEL => 1, ROCK => 4, _ => continue };
            if fall < need { continue }
            let d = self.data(x, y, z);
            self.set(x, y, z, AIR, 0);
            self.set(a, y, b, if m == ROCK { GRAVEL } else { m }, d);
        }
    }
    fn vents(&mut self) {
        self.erupt -= 1;
        let [x, _, z] = self.vent;
        let y = self.top(x, z).min(Y as i32 - 4);
        self.vent[1] = y;
        for _ in 0..11 {
            let v = [self.below(360) - 180, 380 + self.below(420), self.below(360) - 180];
            let (a, b) = (x + self.below(7) - 3, z + self.below(7) - 3);
            self.spawn(a, (self.top(a, b) + 1).min(Y as i32 - 2), b, v, LAVA, 0);
        }
        let t = tile(x, y + 2, z);
        self.smoke[t] = (self.smoke[t] + 900).min(16000);
        self.temp[t] = (self.temp[t] + 40).min(900);
    }

    pub fn step(&mut self) {
        self.tick += 1;
        self.cells();
        self.fly();
        self.tide();
        self.settle();
        self.rise();
        self.siphon();
        for _ in 0..5800 { self.surface() }
        if !self.trees.is_empty() {
            for _ in 0..150 {
                let i = self.below(self.trees.len() as u32) as usize;
                let t = self.trees[i];
                let base = self.get(t.x, t.y, t.z);
                if t.h > 0 && base != WOOD { self.trees.swap_remove(i); if self.trees.is_empty() { break } } else { self.grow(i) }
            }
        }
        if self.quake > 0 { self.rumble() }
        if self.erupt > 0 { self.vents() }
        self.live();
        if self.tick.is_multiple_of(3) { self.air() }
    }

    // ---- commands ------------------------------------------------------------
    // A command may add or remove water. The ledger records exactly how much.
    pub fn command(&mut self, kind: i32, x: i32, y: i32, z: i32, r: i32) {
        let before = self.total();
        match kind {
            20 => self.strike(x, z),
            21 => self.shake(150),
            22 => { self.storm = 420; if self.aim[0].abs() + self.aim[1].abs() < 12 { self.aim = [14, 8] } }
            23 => self.erupt = 110,
            24 => { self.aim = [x.clamp(-32, 32), z.clamp(-32, 32)]; self.hold = 450; for k in 0..2 { self.wind[k] = self.aim[k] } }
            _ => {
                let r = r.clamp(0, 12);
                for c in -r..=r { for b in -r..=r { for a in -r..=r {
                    let (p, q, s) = (x + a, y + b, z + c);
                    if a * a + b * b + c * c > r * r || !inside(p, q, s) || q < 2 { continue }
                    let at = self.get(p, q, s);
                    match kind {
                        0 => self.set(p, q, s, AIR, 0),
                        1 if loose(at) => self.set(p, q, s, SAND, 0),
                        2 if at == AIR => self.set(p, q, s, WATER, FULL),
                        3 if loose(at) => self.set(p, q, s, SOIL, 120),
                        4 if loose(at) => self.set(p, q, s, ROCK, 0),
                        5 => self.ignite(p, q, s),
                        6 if loose(at) => self.set(p, q, s, LAVA, 0),
                        7 if b == 0 => { let d = self.data(p, q, s); if at == SOIL { self.set(p, q, s, SOIL, d.max(150)) } if a % 4 == 0 && c % 4 == 0 { self.seed(p, s); } }
                        _ => {}
                    }
                } } }
            }
        }
        self.ext += self.total() - before;
    }
    // Amanatides and Woo. Returns the solid cell and the open cell before it.
    pub fn pick(&self, o: [f32; 3], d: [f32; 3]) -> Option<([i32; 3], [i32; 3])> {
        let n = [X as f32, Y as f32, Z as f32];
        let (mut t0, mut t1) = (0f32, 1e9f32);
        for k in 0..3 {
            let (a, b) = ((0.0 - o[k]) / d[k], (n[k] - o[k]) / d[k]);
            t0 = t0.max(a.min(b)); t1 = t1.min(a.max(b));
        }
        if t0 >= t1 { return None }
        let mut c = [0i32; 3];
        let (mut s, mut dt, mut tm) = ([0i32; 3], [0f32; 3], [0f32; 3]);
        for k in 0..3 {
            let p = o[k] + d[k] * (t0 + 1e-3);
            c[k] = (p as i32).clamp(0, n[k] as i32 - 1);
            s[k] = if d[k] > 0.0 { 1 } else { -1 };
            dt[k] = (1.0 / d[k]).abs();
            tm[k] = t0 + (if d[k] > 0.0 { c[k] as f32 + 1.0 - p } else { p - c[k] as f32 }) * dt[k];
        }
        let mut last = c;
        for _ in 0..1400 {
            if !inside(c[0], c[1], c[2]) { return None }
            if self.get(c[0], c[1], c[2]) != AIR { return Some((c, last)) }
            last = c;
            let k = if tm[0] < tm[1] && tm[0] < tm[2] { 0 } else if tm[1] < tm[2] { 1 } else { 2 };
            c[k] += s[k]; tm[k] += dt[k];
        }
        None
    }
    pub fn digest(&self) -> u32 {
        let mut h = 0x811C_9DC5u32;
        let mut eat = |v: u32| { h = (h ^ v).wrapping_mul(0x0100_0193); h ^= h >> 13 };
        for c in &self.c { eat(c[0] as u32 | (c[1] as u32) << 8) }
        for f in [&self.vap, &self.cloud, &self.temp, &self.smoke, &self.u, &self.v, &self.w, &self.qx, &self.qz] { for v in f { eat(*v as u32) } }
        for p in &self.parts { for v in [p.x, p.y, p.z, p.m, p.d] { eat(v as u32) } }
        for b in &self.beasts { for v in [b.x, b.y, b.z, b.kind, b.food] { eat(v as u32) } }
        eat(self.r);
        h
    }
    fn gather(&mut self) -> i32 {
        self.pack.clear();
        let mut n = 0;
        for t in 0..TN {
            if self.dirty[t] == 0 { continue }
            self.dirty[t] = 0; n += 1;
            self.pack.extend_from_slice(&(t as u32).to_le_bytes());
            let (x, y, z) = (t % TX * T, t / TX % TY * T, t / (TX * TY) * T);
            for c in z..z + T { for b in y..y + T { for a in &self.c[x + b * X + c * X * Y..][..T] { self.pack.extend_from_slice(a) } } }
        }
        n
    }
    fn look(&mut self) {
        for i in 0..TN {
            let q = |v: i32| v.clamp(0, 255) as u8;
            self.skin[i * 4] = if self.occ[i] > 0 { 255 } else { 0 };
            self.skin[i * 4 + 1] = q(self.cloud[i] / 14);
            self.skin[i * 4 + 2] = q(self.smoke[i] / 14);
            self.skin[i * 4 + 3] = q(self.glow[i]);
        }
        for k in 0..X * Z { self.sheet[k] = if self.deep[k] > 0 { [self.lev[k] as i16, self.foam[k] as i16] } else { [0, 0] } }
        let sum = |f: &Vec<i32>| f.iter().map(|v| *v as i64).sum::<i64>() / (DROP * AF) as i64;
        let drop = DROP as i64;
        let plants = (self.held[GRASS as usize] + self.held[WOOD as usize] + self.held[LEAF as usize]) / drop;
        let rain = self.parts.iter().filter(|p| p.m == WATER as i32 && p.d == DROP).count();
        let drift = self.total() - self.ext;
        let herd = |k: i32| self.beasts.iter().filter(|b| b.kind == k).count() as i32;
        self.stat = [
            self.tick as i32, (self.tick % DAY) as i32, self.sun(), self.wind[0], self.wind[1],
            (self.held[WATER as usize] / drop) as i32, (self.held[SOIL as usize] / drop) as i32, plants as i32,
            sum(&self.vap) as i32, sum(&self.cloud) as i32, rain as i32, self.trees.len() as i32,
            self.count[GRASS as usize] as i32, self.count[FIRE as usize] as i32, self.count[LAVA as usize] as i32, self.parts.len() as i32,
            self.work as i32, self.quake, self.storm, self.erupt, self.count[LEAF as usize] as i32, drift as i32,
            self.count[SAND as usize] as i32, self.count[ROCK as usize] as i32, self.count[SOIL as usize] as i32, self.charge, herd(DEER), herd(BIRD), herd(FISH), self.beasts.len() as i32, 0, 0,
        ];
    }
}

// ---- browser boundary --------------------------------------------------------
#[cfg(not(test))]
pub mod wasm {
    use super::*;
    static mut WORLD: Option<Box<W>> = None;
    #[allow(static_mut_refs)]
    fn w() -> &'static mut W { unsafe { WORLD.as_mut().expect("call start first") } }
    #[allow(static_mut_refs)]
    #[no_mangle] pub extern "C" fn start(seed: u32) { unsafe { WORLD = None; WORLD = Some(Box::new(W::new(seed))) } }
    #[no_mangle] pub extern "C" fn step() { w().step() }
    #[no_mangle] pub extern "C" fn look() { w().look() }
    #[no_mangle] pub extern "C" fn command(k: i32, x: i32, y: i32, z: i32, r: i32) { w().command(k, x, y, z, r) }
    #[no_mangle] pub extern "C" fn digest() -> u32 { w().digest() }
    #[no_mangle] pub extern "C" fn cells() -> *const u8 { w().c.as_ptr() as *const u8 }
    #[no_mangle] pub extern "C" fn skin() -> *const u8 { w().skin.as_ptr() }
    #[no_mangle] pub extern "C" fn sheet() -> *const i16 { w().sheet.as_ptr() as *const i16 }
    #[no_mangle] pub extern "C" fn parts() -> *const P { w().parts.as_ptr() }
    #[no_mangle] pub extern "C" fn beasts() -> *const Beast { w().beasts.as_ptr() }
    #[no_mangle] pub extern "C" fn stat() -> *const i32 { w().stat.as_ptr() }
    #[no_mangle] pub extern "C" fn event() -> *const i32 { w().event.as_ptr() }
    // Copies every changed tile, as a 4 byte index and 1,024 bytes of voxels.
    #[no_mangle] pub extern "C" fn pack() -> i32 { w().gather() }
    #[no_mangle] pub extern "C" fn packed() -> *const u8 { w().pack.as_ptr() }
    // Returns 1 and six integers at `hit`: the cell and the open cell before it.
    #[no_mangle] pub extern "C" fn pick(a: f32, b: f32, c: f32, d: f32, e: f32, f: f32) -> i32 {
        match w().pick([a, b, c], [d, e, f]) {
            None => 0,
            Some((h, o)) => { w().hit[..3].copy_from_slice(&h); w().hit[3..6].copy_from_slice(&o); 1 }
        }
    }
    #[no_mangle] pub extern "C" fn hit() -> *const i32 { w().hit.as_ptr() }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn line(w: &mut W) -> String {
        w.look(); let s = w.stat;
        format!("t{} sun{} wind{},{} sea{} soil{} plants{} vap{} cloud{} rain{} trees{} grass{} fire{} lava{} parts{} work{} leaf{} charge{} drift{} deer{} birds{} fish{}", s[0], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9], s[10], s[11], s[12], s[13], s[14], s[15], s[16], s[20], s[25], s[21], s[26], s[27], s[28])
    }
    #[test] fn water_is_conserved_through_every_disaster() {
        let mut w = W::new(1);
        for i in 0..1200 {
            match i { 100 => w.command(22, 0, 0, 0, 0), 300 => w.command(20, 128, 0, 150, 0), 500 => w.command(21, 0, 0, 0, 0),
                700 => w.command(23, 0, 0, 0, 0), 900 => w.command(2, 180, 115, 180, 8), 1000 => w.command(0, 192, 45, 192, 10), 1100 => w.command(24, 30, 0, 10, 0), _ => {} }
            w.step();
            if i % 10 == 0 { assert_eq!(w.total(), w.ext, "tick {i}") }
        }
        assert!(w.vap.iter().chain(&w.cloud).chain(&w.smoke).all(|v| *v >= 0), "air never goes negative");
    }
    #[test] fn counts_and_heights_match_a_full_scan() {
        let mut w = W::new(3);
        w.command(21, 0, 0, 0, 0); w.command(23, 0, 0, 0, 0);
        for _ in 0..400 { w.step() }
        let (mut count, mut held) = ([0i64; 16], [0i64; 16]);
        for c in &w.c { count[c[0] as usize] += 1; held[c[0] as usize] += units(c[0], c[1]) }
        assert_eq!(count, w.count); assert_eq!(held, w.held);
        for z in 0..Z as i32 { for x in 0..X as i32 {
            let mut y = Y as i32; while y > 0 && w.get(x, y - 1, z) == AIR { y -= 1 }
            assert_eq!(y, w.top(x, z), "column {x},{z}");
        } }
    }
    #[test] fn the_same_commands_replay_exactly() {
        let run = || { let mut w = W::new(9); for i in 0..500 { if i == 50 { w.command(21, 0, 0, 0, 0) } if i == 200 { w.command(22, 0, 0, 0, 0) } w.step() } w.digest() };
        let (a, b) = (run(), run());
        assert_eq!(a, b);
        println!("digest {a}");
    }
    // A walled tank of rock with nothing else going on.
    fn tank() -> W {
        let mut w = W::blank(2);
        for z in 20..60 { for x in 20..80 { for y in 0..70 { if x == 20 || x == 79 || z == 20 || z == 59 || y < 10 { w.set(x, y, z, ROCK, 0) } } } }
        w
    }
    fn swim(w: &mut W, n: i32) { for _ in 0..n { w.tick += 1; w.cells(); w.fly(); w.tide(); w.siphon() } }
    #[test] fn a_raised_end_of_a_tank_becomes_a_wave_that_returns() {
        let mut w = tank(); w.wind = [0, 0];
        for z in 21..59 { for x in 21..79 { for y in 10..if x < 35 { 30 } else { 22 } { w.set(x, y, z, WATER, FULL) } } }
        let held = w.total();
        let far = 76 + 40 * X;
        w.settle();
        let start = w.lev[far];
        let (mut high, mut after) = (0, i32::MAX);
        for _ in 0..500 { swim(&mut w, 1); if w.lev[far] > high { high = w.lev[far]; after = i32::MAX } after = after.min(w.lev[far]) }
        assert!(high > start + 2 * DROP, "the wave climbs the far wall: {start} {high}");
        assert!(after < high - DROP, "and falls back: {high} {after}");
        assert_eq!(held, w.total());
        swim(&mut w, 2500);
        let (mut lo, mut hi) = (i32::MAX, 0);
        for z in 21..59 { for x in 21..79 { let l = w.lev[x + z * X]; lo = lo.min(l); hi = hi.max(l) } }
        assert!(hi - lo <= 24, "still water is level: {lo} {hi}");
    }
    #[test] fn pressure_levels_two_shafts_joined_by_a_tunnel() {
        let mut w = tank(); w.wind = [0, 0];
        for z in 21..59 { for x in 21..79 { for y in 10..60 { w.set(x, y, z, ROCK, 0) } } }
        for z in 38..42 {
            for y in 12..60 { for x in (25..29).chain(60..64) { w.set(x, y, z, AIR, 0) } }
            for x in 25..64 { for y in 12..15 { w.set(x, y, z, AIR, 0) } }
            for y in 12..55 { for x in 25..29 { w.set(x, y, z, WATER, FULL) } }
        }
        let held = w.total();
        swim(&mut w, 3000);
        let (a, b) = (w.lev[26 + 40 * X], w.lev[61 + 40 * X]);
        // 688 voxels of water, less the 372 that fill the tunnel between the shafts, over 32 columns.
        let expect = 12 * DROP + (688 - 372) * DROP / 32;
        assert!((a - b).abs() < DROP && (b - expect).abs() < DROP, "levels {a} and {b}, expected {expect}");
        assert_eq!(held, w.total());
    }
    #[test] fn rain_soaks_into_a_meadow_without_flattening_it() {
        let mut w = tank();
        for z in 30..50 { for x in 30..50 { w.set(x, 10, z, SOIL, 60); w.set(x, 11, z, GRASS, 0) } }
        let held = w.total();
        for z in 30..50 { for x in 30..50 { if (x + z) % 3 == 0 { w.spawn(x, 40, z, [0, -300, 0], WATER, FULL); } } }
        let held = held + w.parts.len() as i64 * DROP as i64 * 16;
        swim(&mut w, 120);
        let wet: i32 = (30..50).flat_map(|z| (30..50).map(move |x| (x, z))).map(|(x, z)| w.data(x, 10, z) as i32).sum();
        assert_eq!(w.count[GRASS as usize], 400);
        assert!(wet > 400 * 60 + 5000, "{wet}");
        assert_eq!(held, w.total());
    }
    #[test] fn a_bird_crosses_a_column_that_reaches_the_top() {
        let mut w = tank();
        for top in [125, 126, 127, 128] {
            for y in 0..top { w.set(100, y, 100, ROCK, 0) }
            w.beasts = vec![Beast { x: 100 * 256, y: 120 * 256, z: 100 * 256, kind: BIRD, food: 700, ..Default::default() }];
            w.live();
            assert_eq!(w.beasts.len(), 1);
            assert!(w.beasts[0].y < Y as i32 * 256);
        }
    }
    #[test] fn lightning_on_a_full_column_stays_inside_the_world() {
        for z in [100, Z as i32 - 1] {
            let mut w = tank();
            for y in 0..Y as i32 { w.set(100, y, z, ROCK, 0) }
            if z + 1 < Z as i32 { w.set(100, 0, z + 1, ROCK, 0) }
            w.strike(100, z);
            if z + 1 < Z as i32 { assert_eq!(w.get(100, 0, z + 1), ROCK) }
            assert_eq!(w.get(100, Y as i32 - 1, z), AIR);
        }
    }
    #[test] fn nothing_freezes_when_the_tick_wraps() {
        let mut w = tank();
        w.tick = 767;
        for z in 30..34 { for x in 30..34 { for y in 10..14 { w.set(x, y, z, FIRE, 60) } } }
        w.set(50, 30, 50, SAND, 0);
        for _ in 0..2000 { w.tick += 1; w.cells(); w.fly() }
        assert_eq!(w.count[FIRE as usize], 0);
        assert_eq!(w.get(50, 10, 50), SAND);
    }
    // The site test plays the same scene on the checked in module.
    #[test] fn the_shipped_module_matches_this_source() {
        let mut w = W::new(5);
        for i in 0..150 { if i == 10 { w.command(21, 0, 0, 0, 0) } if i == 20 { w.command(22, 0, 0, 0, 0) } if i == 30 { w.command(6, 190, 90, 190, 5) } w.step() }
        assert_eq!(w.digest().to_string(), include_str!("digest.txt").trim());
    }
    #[test] fn a_roofed_sea_searches_a_bounded_number_of_cells() {
        let mut w = W::new(1);
        for z in 0..Z as i32 { for x in 0..X as i32 { if w.top(x, z) == SEA { w.set(x, SEA, z, ROCK, 0) } } }
        for _ in 0..30 { w.step(); assert!(w.searched <= 25_000, "{}", w.searched) }
    }
    #[test] fn an_offshore_quake_floods_dry_land() {
        let mut w = W::new(1);
        let dry: Vec<usize> = (0..X * Z).filter(|k| w.deep[*k] == 0 && w.surf[*k] as i32 >= SEA + 1).collect();
        let wet = |w: &W| dry.iter().filter(|k| w.deep[**k] > 0).count();
        for _ in 0..200 { w.step() }
        let before = wet(&w);
        w.command(21, 0, 0, 0, 0);
        let mut most = 0;
        for _ in 0..500 { w.step(); most = most.max(wet(&w)) }
        println!("flooded columns {before} -> {most}");
        assert!(most > before + 800, "{before} {most}");
    }
    #[test] #[ignore] fn long_run() {
        let mut w = W::new(1);
        println!("{}", line(&mut w));
        for i in 1..=14400 { w.step(); if i % 600 == 0 { println!("{}", line(&mut w)) } }
    }
    #[test] #[ignore] fn cost() {
        let mut w = W::new(1);
        for i in 0..2400 {
            let t = std::time::Instant::now();
            for _ in 0..100 { w.step() }
            let ms = t.elapsed().as_secs_f64() * 10.0;
            match i { 5 => w.command(22, 0, 0, 0, 0), 12 => w.command(21, 0, 0, 0, 0), 16 => w.command(23, 0, 0, 0, 0), 24 => break, _ => {} }
            println!("{ms:.2} ms/tick {}", line(&mut w));
        }
    }
}
