// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A closed ecosystem on a square of up to 2,048 by 2,048 columns, 256 voxels tall.
//
// Most of a landscape is one surface, so each column stores its rock, loose ground,
// water, snow and lava as heights in ninety-sixths of a voxel. Voxels are stored only
// where a column is not enough: trees, fire, caves, and stone with air beneath it. A
// coarse grid holds the air. Work follows change: still water, settled slopes and
// untouched voxels cost nothing, so a larger world costs more only where it is busy.
//
// Everything is an integer once the land is made, and the land uses only operations
// that IEEE 754 defines exactly. The same seed and the same commands give the same
// world on every machine. The simulation never creates or destroys water.
#![allow(clippy::needless_range_loop, clippy::too_many_arguments, clippy::missing_safety_doc)]

mod air;
mod beasts;
mod fire;
mod land;
mod look;
mod plants;
mod shock;
mod water;
#[cfg(not(test))]
pub mod wasm;
#[cfg(test)]
mod tests;

pub const Y: usize = 256;
pub const T: usize = 8; // voxels per tile edge
pub const TY: usize = Y / T;
pub const B: usize = 32; // columns per block edge, also the width of an air cell
pub const CY: usize = 16; // air cells are 32 by 16 by 32
pub const AH: usize = Y / CY;
pub const U: i32 = 96; // units in one voxel, for height and for water
pub const SEA: i32 = 64;
pub const DAY: u32 = 7200;
pub const LIGHT: i32 = 5040; // ticks of daylight
pub const SAP: i32 = 2; // water held by one plant voxel
pub const TOP: i32 = (Y as i32 - 2) * U; // water never stands higher than this
pub const AF: i32 = 16; // air counts sixteenths of a unit
pub const MOST_PARTS: usize = 6000;

// Voxel codes. Zero means the column decides.
pub const CAVE: u8 = 1;
pub const STONE: u8 = 2;
pub const WOOD: u8 = 3;
pub const BIRCH: u8 = 4;
pub const CHAR: u8 = 5;
pub const FIRE: u8 = 6;
pub const EMBER: u8 = 7;
pub const LEAF: u8 = 8; // to 15, one code per kind of foliage
pub const POOL: u8 = 31; // 32 to 127: water under a roof, holding code - 31 units

// What a flying particle is made of.
pub const P_SOIL: i32 = 1;
pub const P_SAND: i32 = 2;
pub const P_ROCK: i32 = 3;
pub const P_WATER: i32 = 4;
pub const P_FIRE: i32 = 5;
pub const P_LAVA: i32 = 6;
pub const P_SMOKE: i32 = 7;
pub const P_LEAF: i32 = 8;

pub const D4: [(i32, i32); 4] = [(1, 0), (0, 1), (-1, 0), (0, -1)];

#[repr(C)]
#[derive(Clone, Copy, Default, Debug)]
pub struct P { pub x: i32, pub y: i32, pub z: i32, pub vx: i32, pub vy: i32, pub vz: i32, pub m: i32, pub d: i32 }

#[inline] pub fn leafy(m: u8) -> bool { m & 0xF8 == LEAF }
#[inline] pub fn woody(m: u8) -> bool { m == WOOD || m == BIRCH }
#[inline] pub fn plant(m: u8) -> bool { woody(m) || leafy(m) }
#[inline] pub fn pool(m: u8) -> i32 { if m > POOL { (m - POOL) as i32 } else { 0 } }
#[inline] pub fn held(m: u8) -> i64 { if plant(m) { SAP as i64 } else { pool(m) as i64 } }
// Codes that water and animals pass through.
#[inline] pub fn open(m: u8) -> bool { m == CAVE || m > POOL }

pub struct W {
    pub n: usize, // columns along one edge
    pub shift: u32,
    pub tn: usize, // tiles along one edge
    pub bn: usize, // blocks along one edge
    // One entry per column.
    pub rock: Vec<i16>, pub soil: Vec<i16>, pub wat: Vec<i16>, pub qx: Vec<i16>, pub qz: Vec<i16>, pub lim: Vec<i16>,
    pub damp: Vec<i16>, pub snow: Vec<i16>, pub lava: Vec<i16>,
    pub sand: Vec<u8>, pub ash: Vec<u8>, pub grass: Vec<u8>, pub foam: Vec<u8>, pub flame: Vec<u8>, pub wild: Vec<u8>,
    // Sparse voxels: a brick number for each tile, or zero.
    pub at: Vec<u32>, pub bricks: Vec<[u8; 512]>, pub fill: Vec<u16>, pub free: Vec<u32>,
    pub roof: Vec<u8>, pub tops: Vec<u8>, pub roofs: Vec<u32>, pub roof_old: Vec<u8>,
    pub tile_dirty: Vec<u8>, pub tiles: Vec<u32>,
    // One entry per block.
    pub awake: Vec<u8>, pub near: Vec<u8>, pub loose: Vec<u8>, pub dirty: Vec<u8>, pub rain: Vec<u8>, pub sent: usize,
    pub glow: Vec<u8>, pub list: Vec<u32>,
    // Air cells.
    pub temp: Vec<i32>, pub vap: Vec<i32>, pub cloud: Vec<i32>, pub smoke: Vec<i32>,
    pub u: Vec<i32>, pub v: Vec<i32>, pub w: Vec<i32>, pub d: Vec<i32>, pub shut: Vec<u8>, pub floor: Vec<u8>, pub sky: Vec<u8>,
    pub models: Vec<plants::Model>, pub trees: Vec<plants::Tree>, pub rooted: Vec<u16>, pub tree_at: usize, pub gone: Vec<u32>,
    pub burning: Vec<u32>, pub turf: Vec<u32>, pub molten: Vec<u32>, pub pools: Vec<u32>,
    pub beasts: Vec<beasts::Beast>, pub herd: Vec<u32>, pub next_kin: Vec<u32>, pub count: [i32; 3],
    pub parts: Vec<P>,
    pub springs: Vec<(u32, i32)>, pub store: i64, pub ocean: i64, pub sea: Vec<u8>, pub held: i64, pub ext: i64,
    pub r: u32, pub tick: u32,
    /// How readily the air over each block holds water, and how far the wind has carried that pattern.
    pub front: Vec<i32>, pub drift: [i32; 2],
    pub wind: [i32; 2], pub aim: [i32; 2], pub hold: i32, pub storm: i32,
    pub quake: i32, pub epi: [i32; 2], pub erupt: i32, pub vent: [i32; 2], pub charge: i32, pub rest: i32, pub thick: (i32, usize),
    pub counted: bool,
    pub event: [i32; 8], pub stat: [i32; 32], pub sums: [i64; 8], pub part: [i64; 8],
    pub pack: Vec<u8>, pub hit: [i32; 8], pub start: [i32; 8], pub busy: u32,
}

impl W {
    pub fn new(seed: u32, shift: u32) -> W { let mut w = W::blank(seed, shift); w.land(seed); w }
    pub fn blank(seed: u32, shift: u32) -> W {
        let shift = shift.clamp(8, 11);
        let n = 1usize << shift;
        let (tn, bn, nn) = (n / T, n / B, n * n);
        let cells = bn * bn * AH;
        W {
            n, shift, tn, bn,
            rock: vec![0; nn], soil: vec![0; nn], wat: vec![0; nn], qx: vec![0; nn], qz: vec![0; nn], lim: vec![0; nn],
            damp: vec![0; nn], snow: vec![0; nn], lava: vec![0; nn],
            sand: vec![0; nn], ash: vec![0; nn], grass: vec![0; nn], foam: vec![0; nn], flame: vec![0; nn], wild: vec![0; nn],
            at: vec![0; tn * tn * TY], bricks: vec![[0; 512]], fill: vec![0], free: vec![],
            roof: vec![0; tn * tn * 6], tops: vec![0; tn * tn * 8], roofs: vec![], roof_old: vec![0; tn * tn],
            tile_dirty: vec![0; tn * tn * TY], tiles: vec![],
            awake: vec![0; bn * bn], near: vec![0; bn * bn], loose: vec![0; bn * bn], dirty: vec![7; bn * bn], rain: vec![0; bn * bn], sent: 0,
            glow: vec![0; tn * tn], list: vec![],
            temp: vec![0; cells], vap: vec![0; cells], cloud: vec![0; cells], smoke: vec![0; cells],
            u: vec![0; cells], v: vec![0; cells], w: vec![0; cells], d: vec![0; cells], shut: vec![0; cells], floor: vec![0; bn * bn], sky: vec![0; cells * 4],
            models: vec![], trees: vec![], rooted: vec![0; tn * tn], tree_at: 0, gone: vec![],
            burning: vec![], turf: vec![], molten: vec![], pools: vec![],
            beasts: vec![], herd: vec![], next_kin: vec![], count: [0; 3],
            parts: Vec::with_capacity(MOST_PARTS),
            springs: vec![], store: 0, ocean: 0, sea: vec![0; bn * bn], held: 0, ext: 0,
            r: land::hash(seed as i32, 7, 99) | 1, tick: 1500,
            front: vec![256; bn * bn], drift: [0; 2],
            wind: [9, 3], aim: [9, 3], hold: 0, storm: 0,
            quake: 0, epi: [0; 2], erupt: 0, vent: [n as i32 / 2; 2], charge: 0, rest: 0, thick: (0, 0),
            counted: false,
            event: [0; 8], stat: [0; 32], sums: [0; 8], part: [0; 8],
            pack: vec![], hit: [0; 8], start: [0; 8], busy: 0,
        }
    }

    // ---- small helpers -----------------------------------------------------
    #[inline] pub fn rnd(&mut self) -> u32 { let mut r = self.r; r ^= r << 13; r ^= r >> 17; r ^= r << 5; self.r = r; r }
    #[inline] pub fn odds(&mut self, n: u32) -> bool { (self.rnd() >> 4) % n == 0 }
    #[inline] pub fn below(&mut self, n: u32) -> i32 { ((self.rnd() >> 4) % n) as i32 }
    #[inline] pub fn k(&self, x: i32, z: i32) -> usize { x as usize | (z as usize) << self.shift }
    #[inline] pub fn xz(&self, k: usize) -> (i32, i32) { ((k & (self.n - 1)) as i32, (k >> self.shift) as i32) }
    #[inline] pub fn flat(&self, x: i32, z: i32) -> bool { (x as u32) < self.n as u32 && (z as u32) < self.n as u32 }
    #[inline] pub fn inside(&self, x: i32, y: i32, z: i32) -> bool { self.flat(x, z) && (y as u32) < Y as u32 }
    #[inline] pub fn tile(&self, x: i32, y: i32, z: i32) -> usize { (x >> 3) as usize + self.tn * ((z >> 3) as usize + self.tn * (y >> 3) as usize) }
    #[inline] pub fn block(&self, x: i32, z: i32) -> usize { (x >> 5) as usize + (z >> 5) as usize * self.bn }
    #[inline] pub fn block_of(&self, k: usize) -> usize { let (x, z) = self.xz(k); self.block(x, z) }
    /// The air cell that holds a voxel.
    #[inline] pub fn cell(&self, x: i32, y: i32, z: i32) -> usize { self.block(x, z) + (y.clamp(0, Y as i32 - 1) >> 4) as usize * self.bn * self.bn }
    /// The height of the ground, in units.
    #[inline] pub fn ground(&self, k: usize) -> i32 { self.rock[k] as i32 + self.soil[k] as i32 }
    #[inline] pub fn level(&self, k: usize) -> i32 { self.ground(k) + self.wat[k] as i32 }
    /// Water one column of ground can hold.
    #[inline] pub fn cap(&self, k: usize) -> i32 { (self.soil[k] as i32 / 2).min(480) }

    // ---- voxels ------------------------------------------------------------
    #[inline] pub fn vox(&self, x: i32, y: i32, z: i32) -> u8 {
        if !self.inside(x, y, z) { return 0 }
        match self.at[self.tile(x, y, z)] { 0 => 0, b => self.bricks[b as usize][spot(x, y, z)] }
    }
    /// Whether something fills this voxel. The edge of the world is solid.
    pub fn solid(&self, x: i32, y: i32, z: i32) -> bool {
        if !self.flat(x, z) || y < 0 { return true }
        if y >= Y as i32 { return false }
        match self.vox(x, y, z) { 0 => y * U + U / 2 < self.ground(self.k(x, z)), m => !open(m) }
    }
    /// Every voxel change goes through here, so counts and water stay exact.
    pub fn put(&mut self, x: i32, y: i32, z: i32, m: u8) {
        if !self.inside(x, y, z) { return }
        let t = self.tile(x, y, z);
        let mut b = self.at[t] as usize;
        if b == 0 {
            if m == 0 { return }
            b = match self.free.pop() { Some(b) => b as usize, None => { self.bricks.push([0; 512]); self.fill.push(0); self.bricks.len() - 1 } };
            self.at[t] = b as u32;
        }
        let i = spot(x, y, z);
        let was = self.bricks[b][i];
        if was == m { return }
        self.held += held(m) - held(was);
        self.bricks[b][i] = m;
        self.fill[b] = self.fill[b] + (m != 0) as u16 - (was != 0) as u16;
        if self.fill[b] == 0 { self.at[t] = 0; self.free.push(b as u32) }
        if self.tile_dirty[t] == 0 { self.tile_dirty[t] = 1; self.tiles.push(t as u32) }
        self.lift(x, z);
    }
    /// Note that the highest point near this column may have changed.
    #[inline] pub fn lift(&mut self, x: i32, z: i32) {
        let t = (x >> 3) as usize + (z >> 3) as usize * self.tn;
        let mut mark = |t: usize| if self.roof_old[t] == 0 { self.roof_old[t] = 1; self.roofs.push(t as u32) };
        mark(t);
        if x & 7 == 0 && x > 0 { mark(t - 1) }
        if z & 7 == 0 && z > 0 { mark(t - self.tn) }
    }
    /// Note a change to the shape of a column. Neighbors may slide or flood.
    pub fn moved(&mut self, k: usize) {
        let (x, z) = self.xz(k);
        let b = self.block(x, z);
        self.dirty[b] |= 1; self.awake[b] = 12; self.loose[b] = 2;
        self.lift(x, z);
        self.spill(k);
    }
    /// Ground that rises under water can lift it past the top of the world. What stands
    /// too high leaves as vapor, so a column always fits its counter.
    pub fn spill(&mut self, k: usize) {
        let m = (self.level(k) - TOP).min(self.wat[k] as i32);
        if m > 0 { self.wat[k] -= m as i16; self.breathe(k, m) }
    }
    pub fn wet(&mut self, k: usize) { let b = self.block_of(k); self.awake[b] = 12; self.dirty[b] |= 1 }
    /// Give water units to the air above a column.
    pub fn breathe(&mut self, k: usize, n: i32) {
        if n == 0 { return }
        let (x, z) = self.xz(k);
        let c = self.cell(x, self.level(k) / U + 4, z);
        // Air that holds all it can count returns the rest to the sea.
        if self.vap[c] > 1 << 29 { self.store += n as i64 } else { self.vap[c] += n * AF }
    }
    pub fn steam(&mut self, k: usize, n: i32) {
        let (x, z) = self.xz(k);
        let c = self.cell(x, self.level(k) / U + 8, z);
        self.cloud[c] += n * AF; self.temp[c] += 2;
    }
    /// Take what the ground can no longer hold and leave it on the surface.
    pub fn squeeze(&mut self, k: usize) {
        let over = self.damp[k] as i32 - self.cap(k);
        if over > 0 { self.damp[k] -= over as i16; self.pour(k, over) }
    }
    /// Add open water to a column. What cannot fit rises as vapor.
    pub fn pour(&mut self, k: usize, n: i32) {
        let room = TOP - self.level(k);
        let m = n.min(room.max(0));
        self.wat[k] += m as i16;
        if n > m { self.breathe(k, n - m) }
        self.wet(k);
    }
    pub fn spawn(&mut self, x: i32, y: i32, z: i32, v: [i32; 3], m: i32, d: i32) -> bool {
        if self.parts.len() >= MOST_PARTS { return false }
        self.parts.push(P { x, y, z, vx: v[0], vy: v[1], vz: v[2], m, d });
        true
    }
    pub fn say(&mut self, kind: i32, x: i32, y: i32, z: i32) { let n = self.event[0] + 1; self.event = [n, kind, x, y, z, self.tick as i32, 0, 0] }
    pub fn sun(&self) -> i32 { let p = (self.tick % DAY) as i32; if p < LIGHT { p * (LIGHT - p) / (LIGHT * LIGHT / 1024) } else { 0 } }

    /// All the water there is, in sixteenths of a unit. This reads every column.
    pub fn total(&self) -> i64 {
        let add = |f: &[i16]| f.chunks(4096).map(|c| c.iter().map(|v| *v as i32).sum::<i32>() as i64).sum::<i64>();
        let grass: i64 = self.grass.chunks(4096).map(|c| c.iter().map(|v| *v as i32).sum::<i32>() as i64).sum();
        let air: i64 = self.vap.iter().chain(&self.cloud).map(|v| *v as i64).sum();
        let parts: i64 = self.parts.iter().filter(|p| p.m == P_WATER).map(|p| p.d as i64).sum();
        (add(&self.wat) + add(&self.damp) + add(&self.snow) + grass + self.held + self.store + parts) * AF as i64 + air
    }

    pub fn step(&mut self) {
        self.tick = self.tick.wrapping_add(1);
        self.fly();
        self.tide();
        self.run_pools();
        self.slide();
        self.burn();
        self.creep();
        if self.tick % 4 == 0 { self.shine() }
        self.seasons();
        self.forest();
        if self.quake > 0 { self.rumble() }
        if self.erupt > 0 { self.vents() }
        self.live();
        self.air();
    }

    // ---- commands ----------------------------------------------------------
    // A command may add or remove water. The ledger records exactly how much.
    pub fn command(&mut self, kind: i32, x: i32, y: i32, z: i32, r: i32) {
        let before = self.total();
        match kind {
            20 => self.strike(x, z),
            21 => self.shake(x, z),
            22 => { self.storm = 900; if self.aim[0].abs() + self.aim[1].abs() < 12 { self.aim = [14, 8] } }
            23 => { self.erupt = 240; let [x, z] = self.vent; self.say(3, x, self.ground(self.k(x, z)) / U, z) }
            24 => { self.aim = [x.clamp(-32, 32), z.clamp(-32, 32)]; self.hold = 900; for k in 0..2 { self.wind[k] = self.aim[k] } }
            0..=7 => self.brush(kind, x, y, z, r.clamp(0, 24)),
            _ => {}
        }
        self.ext += self.total() - before;
    }
    fn brush(&mut self, kind: i32, x: i32, y: i32, z: i32, r: i32) {
        for c in -r..=r { for a in -r..=r {
            let (p, q, d2) = (x + a, z + c, a * a + c * c);
            if d2 > r * r || !self.flat(p, q) { continue }
            let k = self.k(p, q);
            // Half the height of the ball over this column, in units.
            let half = land::root((r * r - d2) * U * U);
            let g = self.ground(k);
            match kind {
                0 => self.dig(k, y * U - half, y * U + half),
                1 | 3 => {
                    let n = (half / 2).min((Y as i32 - 12) * U - g).max(0);
                    if n == 0 { continue }
                    self.mix(k, n, if kind == 1 { 255 } else { 0 });
                    if kind == 3 { self.damp[k] += (n / 4).min(self.cap(k) - self.damp[k] as i32).max(0) as i16 }
                    self.moved(k);
                }
                2 => self.pour(k, half / 2),
                4 => {
                    // Above open air the stone stands on its own as voxels.
                    let (lo, hi) = ((y * U - half).max(0), (y * U + half).min((Y as i32 - 4) * U));
                    if lo <= g + U { if hi > g { self.smother(k); self.rock[k] = (hi - self.soil[k] as i32).max(self.rock[k] as i32) as i16; self.moved(k) } }
                    else { for v in (lo + U / 2) / U..(hi + U / 2) / U { if !plant(self.vox(p, v, q)) { self.put(p, v, q, STONE) } } }
                }
                5 => { if self.grass[k] > 12 && half > 0 { self.kindle(k); } for v in (y - half / U).max(0)..=y + half / U { self.ignite(p, v, q); } }
                6 => { let n = half.min((Y as i32 - 12) * U - g).max(0); if n > 0 { self.melt(k, n) } }
                _ => {
                    let want = self.cap(k) / 2;
                    if (self.damp[k] as i32) < want { self.damp[k] = want as i16 }
                    if a % 5 == 0 && c % 5 == 0 { self.seed(p, q, 0); }
                    self.dirty_ground(k);
                }
            }
        } }
    }
    #[inline] pub fn dirty_ground(&mut self, k: usize) { let b = self.block_of(k); self.dirty[b] |= 2 }
    /// Lay loose ground on a column. Colors blend by how much of each there is.
    pub fn mix(&mut self, k: usize, n: i32, sand: i32) {
        self.smother(k);
        let s = self.soil[k] as i32;
        let top = s.min(6 * U);
        self.sand[k] = ((self.sand[k] as i32 * top + sand * n) / (top + n).max(1)) as u8;
        self.soil[k] = (s + n) as i16;
        self.dirty_ground(k);
    }
    /// Return the water in grass and snow before something covers or removes them.
    pub fn smother(&mut self, k: usize) {
        let n = self.grass[k] as i32 + self.snow[k] as i32;
        if n > 0 { self.grass[k] = 0; self.snow[k] = 0; self.pour(k, n); let b = self.block_of(k); self.dirty[b] |= 6 }
    }
    /// Remove everything between two heights. Loose ground falls into the hole, and
    /// rock thick enough to span it stays up as the roof of a cave.
    fn dig(&mut self, k: usize, lo: i32, hi: i32) {
        let lo = lo.max(3 * U);
        let (x, z) = self.xz(k);
        for v in (lo + U / 2) / U..(hi + U / 2) / U {
            let m = self.vox(x, v, z);
            if m != 0 && m != CAVE && m <= POOL { self.put(x, v, z, 0) }
        }
        let (rock, g) = (self.rock[k] as i32, self.ground(k));
        if g <= lo { return }
        if rock > hi + 2 * U {
            for v in (lo + U / 2) / U..(hi + U / 2) / U { if self.vox(x, v, z) == 0 { self.put(x, v, z, CAVE); self.pools.push(key(x, v, z)) } }
            return;
        }
        self.smother(k);
        let cut = g.min(hi) - lo;
        let soil = (self.soil[k] as i32 - if rock < lo { cut } else { (g.min(hi) - rock).max(0) }).max(0);
        self.rock[k] = rock.min(lo) as i16;
        self.soil[k] = soil as i16;
        if rock < lo { self.soil[k] = (g - cut - rock) as i16 }
        // A cave that lost its roof becomes part of the open air.
        let g = self.ground(k);
        self.unroof(x, z, g);
        self.squeeze(k);
        self.moved(k);
    }
    /// Clear cave voxels that now stand above the ground, and return their water.
    pub fn unroof(&mut self, x: i32, z: i32, g: i32) {
        let mut water = 0;
        for v in (g / U - 1).max(0)..(g / U + 60).min(Y as i32) {
            let m = self.vox(x, v, z);
            if (v * U + U / 2 >= g) && open(m) { water += pool(m); self.put(x, v, z, 0) }
        }
        if water > 0 { let k = self.k(x, z); self.pour(k, water) }
    }

    // ---- looking -----------------------------------------------------------
    /// Walk a ray to the first thing it meets: ground, water or a voxel. The result is
    /// the point in two-hundred-fifty-sixths of a voxel, then the kind that was hit.
    pub fn pick(&self, o: [f32; 3], d: [f32; 3]) -> Option<[i32; 4]> {
        let hi = [self.n as f32, Y as f32, self.n as f32];
        let (mut t0, mut t1) = (0f32, 6000f32);
        for k in 0..3 {
            if d[k].abs() < 1e-9 { if o[k] < 0.0 || o[k] > hi[k] { return None } continue }
            let (a, b) = (-o[k] / d[k], (hi[k] - o[k]) / d[k]);
            t0 = t0.max(a.min(b)); t1 = t1.min(a.max(b));
        }
        let mut t = t0 + 1e-3;
        while t < t1 {
            let p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
            let (x, y, z) = (p[0] as i32, p[1] as i32, p[2] as i32);
            if !self.inside(x, y, z) { t += 0.25; continue }
            let done = |kind| Some([(p[0] * 256.0) as i32, (p[1] * 256.0) as i32, (p[2] * 256.0) as i32, kind]);
            let m = self.vox(x, y, z);
            if m != 0 && !open(m) { return done(2) }
            let k = self.k(x, z);
            let h = p[1] * U as f32;
            if m == 0 && h < self.level(k) as f32 { return done(if h < self.ground(k) as f32 { 0 } else { 1 }) }
            let tile = (x >> 3) as usize + (z >> 3) as usize * self.tn;
            // Above everything nearby there is nothing to find.
            t += if y > self.roof_at(tile) + 8 { 4.0 } else { 0.25 };
        }
        None
    }
    fn roof_at(&self, t: usize) -> i32 { let (x, z) = (t % self.tn * 2, t / self.tn * 2); let s = self.tn * 2; self.roof[x + z * s].max(self.roof[x + 1 + z * s]).max(self.roof[x + (z + 1) * s]).max(self.roof[x + 1 + (z + 1) * s]) as i32 }
    pub fn digest(&self) -> u32 {
        let mut h = 0x811C_9DC5u32;
        let mut eat = |v: u32| { h = (h ^ v).wrapping_mul(0x0100_0193); h ^= h >> 13 };
        for k in 0..self.n * self.n {
            eat(self.rock[k] as u16 as u32 | (self.soil[k] as u16 as u32) << 16);
            eat(self.wat[k] as u16 as u32 | (self.damp[k] as u16 as u32) << 16);
            eat(self.snow[k] as u16 as u32 | (self.grass[k] as u32) << 16 | (self.sand[k] as u32) << 24);
            eat(self.qx[k] as u16 as u32 | (self.qz[k] as u16 as u32) << 16);
        }
        for t in 0..self.at.len() { if self.at[t] != 0 { eat(t as u32); for c in self.bricks[self.at[t] as usize].chunks(4) { eat(u32::from_le_bytes([c[0], c[1], c[2], c[3]])) } } }
        for f in [&self.vap, &self.cloud, &self.temp, &self.smoke, &self.u, &self.v, &self.w] { for v in f { eat(*v as u32) } }
        for p in &self.parts { for v in [p.x, p.y, p.z, p.m, p.d] { eat(v as u32) } }
        for b in &self.beasts { for v in [b.x, b.y, b.z, b.kind, b.food] { eat(v as u32) } }
        eat(self.r);
        h
    }
}

#[inline] pub fn spot(x: i32, y: i32, z: i32) -> usize { ((x & 7) | (y & 7) << 3 | (z & 7) << 6) as usize }
/// One number for a voxel, for the lists of active ones.
#[inline] pub fn key(x: i32, y: i32, z: i32) -> u32 { x as u32 | (z as u32) << 11 | (y as u32) << 22 }
#[inline] pub fn unkey(k: u32) -> (i32, i32, i32) { ((k & 2047) as i32, (k >> 22 & 255) as i32, (k >> 11 & 2047) as i32) }
