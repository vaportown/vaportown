// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Trees. Each kind has a few shapes, built once and listed in the order they grow. A
// tree adds the next voxels of its shape when its roots find water, and regrows what
// it lost. Every voxel in it can burn or be cut.
use super::*;
use land::{hash, noise};

pub struct Model { pub cells: Vec<[i8; 4]>, pub kind: u8 }
#[derive(Clone, Copy, Debug)]
pub struct Tree { pub x: i32, pub y: i32, pub z: i32, pub model: u16, pub turn: u8, pub dying: u8, pub grown: u16, pub scan: u16 }

pub const PINE: u8 = 0;
pub const OAK: u8 = 1;
pub const ASPEN: u8 = 2;
pub const PALM: u8 = 3;
pub const BUSH: u8 = 4;
pub const CHERRY: u8 = 5;
const EACH: usize = 5;

/// Cosine and sine of a turn between 0 and 1, the same on every machine.
fn around(t: f32) -> (f32, f32) {
    let t = t - t.floor();
    let half = |t: f32| { let x = t * 2.0; let y = x * (1.0 - x); 16.0 * y / (5.0 - 4.0 * y) };
    let s = |t: f32| { let t = t - t.floor(); if t < 0.5 { half(t) } else { -half(t - 0.5) } };
    (s(t + 0.25), s(t))
}
struct Shape { cells: Vec<([i8; 4], u32)>, used: std::collections::HashSet<(i8, i8, i8)> }
impl Shape {
    fn put(&mut self, x: f32, y: f32, z: f32, m: u8, order: f32) {
        let p = (x.floor(), y.floor(), z.floor());
        if p.0.abs() > 30.0 || p.2.abs() > 30.0 || !(-2.0..120.0).contains(&p.1) { return }
        let p = (p.0 as i8, p.1 as i8, p.2 as i8);
        if self.used.insert(p) { self.cells.push(([p.0, p.1, p.2, m as i8], (order * 16.0) as u32)) }
    }
    fn limb(&mut self, a: [f32; 3], b: [f32; 3], r0: f32, r1: f32, m: u8, from: f32) {
        let l = ((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2])).sqrt();
        let steps = (l * 1.6) as i32 + 1;
        for i in 0..=steps {
            let t = i as f32 / steps as f32;
            let r = r0 + (r1 - r0) * t;
            let p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
            let e = r.ceil() as i32;
            for c in -e..=e { for q in -e..=e { if (q * q + c * c) as f32 <= r * r + 0.25 { self.put(p[0] + q as f32, p[1], p[2] + c as f32, m, from + l * t) } } }
        }
    }
    // A leafy clump: dense at the skin, hollow inside, ragged at the edge.
    fn clump(&mut self, o: [f32; 3], r: [f32; 3], m: u8, from: f32, s: u32) {
        let e = [r[0].ceil() as i32 + 1, r[1].ceil() as i32 + 1, r[2].ceil() as i32 + 1];
        for y in -e[1]..=e[1] { for z in -e[2]..=e[2] { for x in -e[0]..=e[0] {
            let d = (x as f32 / r[0], y as f32 / r[1], z as f32 / r[2]);
            let q = (d.0 * d.0 + d.1 * d.1 + d.2 * d.2).sqrt();
            let rough = noise((x + y * 3) as f32 / 2.7, (z - y * 2) as f32 / 2.7, s) * 0.28;
            let grain = (hash(x + y * 57, z - y * 91, s) & 255) as f32 / 255.0;
            if q + rough > 1.0 || q < 0.5 || grain > if y < 0 { 0.42 } else { 0.66 } { continue }
            self.put(o[0] + x as f32, o[1] + y as f32, o[2] + z as f32, m, from + q * 6.0 + grain * 5.0);
        } } }
    }
}

pub fn models(seed: u32) -> Vec<Model> {
    let mut out = vec![];
    for kind in 0..6u8 { for v in 0..EACH as u32 {
        let s = hash(kind as i32, v as i32, seed ^ 0x51);
        let mut i = 0;
        let mut rnd = || { i += 1; (hash(i, kind as i32, s) & 0xFFFF) as f32 / 65_536.0 };
        let mut shape = Shape { cells: vec![], used: Default::default() };
        let leaf = LEAF + kind;
        match kind {
            PINE => {
                let h = 32.0 + rnd() * 26.0;
                shape.limb([0.5, -1.0, 0.5], [0.5, h - 2.0, 0.5], 1.35, 0.3, WOOD, 9.0);
                let wide = 6.4 + rnd() * 2.6;
                let mut y = h * (0.12 + rnd() * 0.08);
                while y < h + 1.0 {
                    let left = 1.0 - y / (h + 1.5);
                    let r = wide * (0.16 + 0.95 * left) * (0.85 + rnd() * 0.3);
                    let arms = 6 + (r * 0.9) as i32;
                    let first = rnd();
                    for a in 0..arms {
                        let (c, t) = around(first + (a as f32 + rnd() * 0.5) / arms as f32);
                        let len = r * (0.75 + rnd() * 0.35);
                        let mut d = 0.6;
                        while d < len {
                            // Needles hang from each arm, and the arm itself droops.
                            let droop = y - d * 0.42 + d * d * 0.012;
                            let side = (1.0 - d / len) * 1.3 + 0.35;
                            for k in [-1.0f32, 0.0, 1.0] { if k == 0.0 || rnd() < side * 0.62 { shape.put(0.5 + c * d - t * k * side, droop, 0.5 + t * d + c * k * side, leaf, y + d * 0.9) } }
                            if rnd() < 0.5 { shape.put(0.5 + c * d, droop - 1.0, 0.5 + t * d, leaf, y + d * 0.9 + 1.0) }
                            d += 0.8;
                        }
                    }
                    y += 2.1 + left * 0.9;
                }
                for q in 0..5 { shape.put(0.5, h - 2.0 + q as f32, 0.5, leaf, h + 2.0) }
            }
            OAK | CHERRY => {
                let big = if kind == OAK { 1.12 } else { 0.85 };
                let h = (12.0 + rnd() * 6.0) * big;
                let bend = [0.5 + (rnd() - 0.5) * 4.0, h, 0.5 + (rnd() - 0.5) * 4.0];
                shape.limb([0.5, -1.0, 0.5], bend, 1.25 * big, 0.85 * big, WOOD, 0.0);
                let limbs = 5 + (rnd() * 3.0) as i32;
                let first = rnd();
                for a in 0..limbs {
                    let (c, t) = around(first + (a as f32 + rnd() * 0.6) / limbs as f32);
                    let out = (5.5 + rnd() * 4.5) * big;
                    let up = (3.0 + rnd() * 8.0) * big;
                    let tip = [bend[0] + c * out, bend[1] + up, bend[2] + t * out];
                    shape.limb(bend, tip, 0.62 * big, 0.2, WOOD, h);
                    let r = (4.0 + rnd() * 2.2) * big;
                    shape.clump(tip, [r, r * 0.72, r], leaf, h + out, s + a as u32);
                }
                let r = (5.0 + rnd() * 2.0) * big;
                shape.clump([bend[0], bend[1] + 9.5 * big, bend[2]], [r, r * 0.75, r], leaf, h + 9.0, s + 77);
            }
            ASPEN => {
                let h = 26.0 + rnd() * 12.0;
                let lean = [(rnd() - 0.5) * 3.0, (rnd() - 0.5) * 3.0];
                shape.limb([0.5, -1.0, 0.5], [0.5 + lean[0], h, 0.5 + lean[1]], 0.95, 0.25, BIRCH, 4.0);
                let mut y = h * 0.36;
                while y < h + 2.0 {
                    let t = y / h;
                    let (c, q) = around(rnd());
                    let r = 3.7 - (t - 0.62).abs() * 4.0 + rnd() * 1.1;
                    let d = r * 0.55;
                    shape.clump([0.5 + lean[0] * t + c * d, y, 0.5 + lean[1] * t + q * d], [r, r * 0.8, r], leaf, y + 5.0, s + y as u32);
                    y += 2.6;
                }
            }
            PALM => {
                let h = 17.0 + rnd() * 9.0;
                let (c, t) = around(rnd());
                let lean = 4.0 + rnd() * 7.0;
                let at = |q: f32| [0.5 + c * lean * q * q, h * q, 0.5 + t * lean * q * q];
                for i in 0..6 { let (a, b) = (i as f32 / 6.0, (i + 1) as f32 / 6.0); shape.limb(at(a), at(b), 0.9, 0.7, WOOD, h * a) }
                let top = at(1.0);
                let fronds = 9 + (rnd() * 4.0) as i32;
                for f in 0..fronds {
                    let (c, t) = around((f as f32 + rnd() * 0.5) / fronds as f32);
                    let (len, up) = (8.0 + rnd() * 3.0, 0.55 + rnd() * 0.6);
                    let mut d = 0.5;
                    while d < len {
                        let y = top[1] + 1.0 + d * up - d * d * 0.118;
                        for k in [-1.0f32, 0.0, 1.0] { if k == 0.0 || d > 1.5 && rnd() < 0.6 { shape.put(top[0] + c * d - t * k, y - k.abs() * 0.8, top[2] + t * d + c * k, leaf, h + 3.0 + d) } }
                        d += 0.75;
                    }
                }
            }
            _ => {
                for q in 0..2 + (rnd() * 3.0) as u32 {
                    let (c, t) = around(rnd());
                    let (d, r) = (rnd() * 3.0, 2.0 + rnd() * 2.2);
                    shape.clump([0.5 + c * d, r * 0.5, 0.5 + t * d], [r, r * 0.8, r], leaf, q as f32 * 2.0, s + q);
                }
                shape.put(0.5, 0.0, 0.5, WOOD, 0.0);
            }
        }
        // Growth order, then a stable order for ties.
        shape.cells.sort_by_key(|c| (c.1, c.0));
        let root = shape.cells.iter().position(|c| c.0 == [0, 0, 0, WOOD as i8] || c.0 == [0, 0, 0, BIRCH as i8]).unwrap_or(0);
        let base = shape.cells.remove(root);
        shape.cells.insert(0, base);
        shape.cells.truncate(u16::MAX as usize);
        out.push(Model { cells: shape.cells.into_iter().map(|c| c.0).collect(), kind });
    } }
    out
}

impl W {
    pub fn plants(&mut self, s: u32) {
        self.models = models(1);
        let n = self.n;
        // Start in a green season.
        for k in 0..n * n {
            let cap = self.cap(k);
            if self.wat[k] > 0 || cap < 24 || self.snow[k] > 0 { continue }
            let g = self.ground(k);
            let (x, z) = (k % n, k / n);
            let slope = (g - self.ground(if x + 1 < n { k + 1 } else { k - 1 })).abs().max((g - self.ground(if z + 1 < n { k + n } else { k - n })).abs());
            if slope > 190 { continue }
            let sand = self.sand[k] as i32;
            let v = (self.damp[k] as i32 * 130 / cap - 14).clamp(0, 96) * (200 - sand).clamp(0, 110) / 110 * (190 * U - g).clamp(0, 40 * U) / (40 * U);
            self.grass[k] = v as u8;
        }
        let want = n * n / 520;
        for i in 0..n * n / 24 {
            if self.trees.len() >= want { break }
            let h = (hash(i as i32, 1, s + 400), hash(i as i32, 2, s + 400));
            let (x, z) = (h.0 as i32 & (n as i32 - 1), h.1 as i32 & (n as i32 - 1));
            let age = 30 + (h.0 >> 20) as i32 % 71;
            self.seed(x, z, age);
        }
    }

    /// Start a tree, or place one that is already `age` percent grown.
    pub fn seed(&mut self, x: i32, z: i32, age: i32) -> bool {
        if !self.flat(x - 32, z - 32) || !self.flat(x + 32, z + 32) || self.trees.len() >= self.n * self.n / 440 { return false }
        let k = self.k(x, z);
        let (g, sand, wild) = (self.ground(k), self.sand[k] as i32, self.wild[k] as i32);
        if self.wat[k] > 0 || self.snow[k] > 40 || self.lava[k] > 0 || self.flame[k] > 0 || self.soil[k] < 2 * U as i16 || g > 176 * U || (g - self.ground(k + 4)).abs().max((g - self.ground(k + 4 * self.n)).abs()) > 7 * U { return false }
        let r = hash(x, z, 71);
        let shore = g < (SEA + 9) * U;
        let kind = if sand > 120 {
            if shore && r % 5 < 2 { PALM } else if r % 23 == 0 && !shore { BUSH } else { return false }
        } else {
            let high = g + (noise(x as f32 / 120.0, z as f32 / 120.0, 72) * 22.0) as i32 * U;
            // Forests stand together, and meadows stay mostly open.
            if wild < 118 { if r % 13 > 0 { return false } if r >> 8 & 31 == 0 { CHERRY } else { BUSH } }
            else if r % 6 == 0 { BUSH }
            else if high > 112 * U || wild > 208 { PINE }
            else if noise(x as f32 / 70.0, z as f32 / 70.0, 73) > 0.34 { ASPEN }
            else if noise(x as f32 / 55.0, z as f32 / 55.0, 74) > 0.66 { CHERRY }
            else { OAK }
        };
        if self.damp[k] as i32 * 5 < self.cap(k) && kind != PALM { return false }
        let (tx, tz) = (x >> 3, z >> 3);
        let room = match kind { BUSH => 6, PINE => 9, PALM => 9, ASPEN => 7, _ => 12 };
        for c in -2..=2 { for a in -2..=2 {
            let (p, q) = (tx + a, tz + c);
            if p < 0 || q < 0 || p >= self.tn as i32 || q >= self.tn as i32 { continue }
            let t = self.rooted[p as usize + q as usize * self.tn] as usize;
            if t == 0 { continue }
            let o = self.trees[t - 1];
            if (o.x - x) * (o.x - x) + (o.z - z) * (o.z - z) < room * room || (a == 0 && c == 0) { return false }
        } }
        let model = kind as usize * EACH + (r >> 12) as usize % EACH;
        let t = Tree { x, y: g / U, z, model: model as u16, turn: (r >> 20 & 7) as u8, dying: 0, grown: 0, scan: 0 };
        self.trees.push(t);
        self.rooted[tx as usize + tz as usize * self.tn] = self.trees.len() as u16;
        if age > 0 {
            let n = self.models[model].cells.len() * age.min(100) as usize / 100;
            for i in 0..n { let (x, y, z, m) = self.place(&t, i); if self.free_for(x, y, z) { self.put(x, y, z, m) } }
            let last = self.trees.len() - 1;
            self.trees[last].grown = n as u16;
        }
        true
    }
    fn free_for(&self, x: i32, y: i32, z: i32) -> bool { self.inside(x, y, z) && y < Y as i32 - 2 && self.vox(x, y, z) == 0 }
    /// Where one voxel of a tree stands, after its turn and flip.
    fn place(&self, t: &Tree, i: usize) -> (i32, i32, i32, u8) {
        let [a, y, c, m] = self.models[t.model as usize].cells[i];
        let (a, c) = (a as i32, c as i32);
        let (a, c) = if t.turn & 1 != 0 { (c, a) } else { (a, c) };
        let (a, c) = (if t.turn & 2 != 0 { -a } else { a }, if t.turn & 4 != 0 { -c } else { c });
        (t.x + a, t.y + y as i32, t.z + c, m as u8)
    }
    // Draw water from the ground around the roots, or leave it all in place.
    fn drink(&mut self, t: &Tree, mut want: i32) -> bool {
        let mut from = [(0usize, 0i32); 16];
        for f in &mut from {
            let (a, c) = (self.below(17) - 8, self.below(17) - 8);
            let k = self.k(t.x + a, t.z + c);
            let m = (self.damp[k] as i32 - 30).clamp(0, want.min(24));
            self.damp[k] -= m as i16; want -= m;
            *f = (k, m);
            if want == 0 { return true }
        }
        for (k, m) in from { self.damp[k] += m as i16 }
        false
    }
    pub fn forest(&mut self) {
        if self.trees.is_empty() { return }
        let n = self.trees.len() / 256 + 1;
        for _ in 0..n {
            if self.trees.is_empty() { break }
            self.tree_at = (self.tree_at + 1) % self.trees.len();
            self.tend(self.tree_at);
        }
    }
    fn tend(&mut self, i: usize) {
        let mut t = self.trees[i];
        let size = self.models[t.model as usize].cells.len();
        let k = self.k(t.x, t.z);
        let g = self.ground(k) / U;
        let (_, _, _, want) = self.place(&t, 0);
        if t.dying == 0 && t.grown > 0 && ((g - t.y).abs() > 3 || self.vox(t.x, t.y, t.z) != want || self.lava[k] > 0) { t.dying = 1; t.scan = 0 }
        if t.dying > 0 {
            // A fallen tree returns its water to the air a part at a time.
            let end = (t.scan as usize + size / 3 + 1).min(size);
            for j in t.scan as usize..end {
                let (x, y, z, m) = self.place(&t, size - 1 - j);
                let have = self.vox(x, y, z);
                if have != m && have != CHAR { continue }
                self.put(x, y, z, 0);
                if have == m { let c = self.cell(x, y, z); self.vap[c] += SAP * AF }
                if self.odds(30) && self.parts.len() < MOST_PARTS / 2 { self.spawn(x * 256, y * 256, z * 256, [0, 0, 0], P_LEAF, m as i32); }
            }
            t.scan = end as u16;
            self.trees[i] = t;
            if end == size { self.fell(i) }
            return;
        }
        if t.grown == 0 && self.wat[k] as i32 > U { self.fell(i); return }
        // Replace what burned or was cut, then grow.
        let mut fix = 0;
        for _ in 0..80.min(t.grown) {
            t.scan = if t.scan + 1 >= t.grown { 0 } else { t.scan + 1 };
            let (x, y, z, m) = self.place(&t, t.scan as usize);
            let have = self.vox(x, y, z);
            if (have == 0 || have == CHAR) && fix < 30 && self.inside(x, y, z) && y < Y as i32 - 2 && self.burning.len() < 2000 { if !self.drink(&t, SAP) { break } self.put(x, y, z, m); fix += 1 }
        }
        let more = (size / 22 + 4).min(size - t.grown as usize);
        if fix < 8 && more > 0 && self.sun() > 60 && self.drink(&t, more as i32 * SAP) {
            let mut spare = 0;
            for j in t.grown as usize..t.grown as usize + more {
                let (x, y, z, m) = self.place(&t, j);
                if self.free_for(x, y, z) { self.put(x, y, z, m) } else { spare += SAP }
            }
            self.damp[k] += spare as i16;
            self.squeeze(k);
            t.grown += more as u16;
        }
        self.trees[i] = t;
        // Grown trees seed the ground around them.
        if t.grown as usize == size && self.odds(24) { let (a, c) = (self.below(61) - 30, self.below(61) - 30); self.seed(t.x + a, t.z + c, 0); }
    }
    fn fell(&mut self, i: usize) {
        let t = self.trees[i];
        self.rooted[(t.x >> 3) as usize + (t.z >> 3) as usize * self.tn] = 0;
        self.trees.swap_remove(i);
        if i < self.trees.len() { let o = self.trees[i]; self.rooted[(o.x >> 3) as usize + (o.z >> 3) as usize * self.tn] = i as u16 + 1 }
    }
}
