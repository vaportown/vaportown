// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Deer, birds and fish. Positions are in two-hundred-fifty-sixths of a voxel. Animals
// look for kin through a coarse map, so a crowd costs what its neighbors cost.
use super::*;
use land::{hash, root};

#[repr(C)]
#[derive(Clone, Copy, Default, Debug)]
pub struct Beast { pub x: i32, pub y: i32, pub z: i32, pub vx: i32, pub vy: i32, pub vz: i32, pub kind: i32, pub pose: i32, pub food: i32, pub age: i32, pub hx: i32, pub hz: i32 }
pub const DEER: i32 = 0;
pub const BIRD: i32 = 1;
pub const FISH: i32 = 2;

impl W {
    fn crowd(&self, kind: i32) -> i32 { let a = (self.n * self.n / 1024) as i32; a * [13, 26, 70][kind as usize] / 1000 }
    pub fn populate(&mut self) { for k in 0..3 { for _ in 0..self.crowd(k) { self.birth(k); } } }

    fn birth(&mut self, kind: i32) -> bool {
        let n = self.n as u32;
        for _ in 0..80 {
            let (x, z) = (20 + self.below(n - 40), 20 + self.below(n - 40));
            let k = self.k(x, z);
            let (g, w) = (self.ground(k) / U, self.wat[k] as i32 / U);
            let y = match kind {
                DEER if self.wat[k] == 0 && self.grass[k] > 40 && self.wild[k] < 140 && g < 150 => g,
                BIRD if g > SEA => (g + 40).min(Y as i32 - 8),
                FISH if w > 4 => self.level(k) / U - 2,
                _ => continue,
            };
            // Herds, flocks and schools arrive together.
            for _ in 0..[4, 7, 9][kind as usize] {
                let (a, c) = (x * 256 + self.below(4000) - 2000, z * 256 + self.below(4000) - 2000);
                let b = Beast { x: a, y: y * 256, z: c, vx: 60, vy: 0, vz: 0, kind, pose: 0, food: 700, age: 900 + self.below(4000), hx: 60, hz: 0 };
                self.beasts.push(b);
            }
            return true;
        }
        false
    }
    pub fn live(&mut self) {
        // Sort the animals into squares of 64 voxels.
        let side = self.n / 64;
        self.herd.clear(); self.herd.resize(side * side * 3, u32::MAX);
        self.next_kin.clear(); self.next_kin.resize(self.beasts.len(), u32::MAX);
        self.count = [0; 3];
        for i in 0..self.beasts.len() {
            let b = &self.beasts[i];
            let h = (b.x >> 14) as usize + (b.z >> 14) as usize * side + b.kind as usize * side * side;
            self.next_kin[i] = self.herd[h]; self.herd[h] = i as u32;
            self.count[b.kind as usize] += 1;
        }
        // New arrivals keep a kind from vanishing after a bad day.
        if self.tick % 240 == 0 { for k in 0..3 { if self.count[k as usize] < self.crowd(k) * 2 { self.birth(k); } } }
        let night = self.sun() < 40;
        let edge = self.n as i32 * 256 - 1024;
        let mut dead = vec![];
        for i in 0..self.beasts.len() {
            let mut b = self.beasts[i];
            b.age += 1;
            let alive = match b.kind { DEER => self.deer(&mut b, i, night), BIRD => self.bird(&mut b, i, night), _ => self.fish(&mut b, i) };
            // Remember the last heading so a resting animal keeps facing that way.
            if b.vx.abs() + b.vz.abs() > 12 { b.hx += (b.vx - b.hx) / 6; b.hz += (b.vz - b.hz) / 6 }
            b.x = b.x.clamp(1024, edge); b.z = b.z.clamp(1024, edge); b.y = b.y.clamp(0, Y as i32 * 256 - 600);
            self.beasts[i] = b;
            if !alive { dead.push(i) }
        }
        for i in dead.into_iter().rev() { self.beasts.swap_remove(i); }
    }
    // Average offset and heading of nearby kin.
    fn kin(&self, b: &Beast, me: usize, reach: i32) -> [i32; 6] {
        let mut s = [0i32; 6];
        let side = self.n as i32 / 64;
        let (hx, hz) = (b.x >> 14, b.z >> 14);
        for c in -1..=1 { for a in -1..=1 {
            let (p, q) = (hx + a, hz + c);
            if p < 0 || q < 0 || p >= side || q >= side { continue }
            let mut j = self.herd[(p + q * side + b.kind * side * side) as usize];
            while j != u32::MAX {
                let o = &self.beasts[j as usize];
                let i = j as usize;
                j = self.next_kin[i];
                if i == me { continue }
                let (x, y, z) = ((o.x - b.x) >> 8, (o.y - b.y) >> 8, (o.z - b.z) >> 8);
                let d = x.abs() + y.abs() + z.abs();
                if d > reach { continue }
                s[5] += 1; s[0] += x; s[1] += y; s[2] += z; s[3] += o.vx; s[4] += o.vz;
                if d < 7 { s[0] -= x * 12; s[1] -= y * 12; s[2] -= z * 12 }
            }
        } }
        let n = s[5].max(1);
        for v in &mut s[..5] { *v /= n }
        s
    }
    // The way out of nearby fire and lava, or zero.
    fn fear(&self, x: i32, z: i32) -> (i32, i32) {
        let mut f = (0, 0);
        for c in -2..=2 { for a in -2..=2 {
            let (p, q) = ((x >> 3) + a * 2, (z >> 3) + c * 2);
            if p < 0 || q < 0 || p >= self.tn as i32 || q >= self.tn as i32 { continue }
            if self.glow[p as usize + q as usize * self.tn] > 20 { f.0 -= a; f.1 -= c; if a == 0 && c == 0 { f.0 += 2 } }
        } }
        f
    }
    fn aim(b: &mut Beast, dx: i32, dz: i32, speed: i32, ease: i32) {
        let l = root(dx * dx + dz * dz).max(1);
        b.vx += (dx * speed / l - b.vx) / ease; b.vz += (dz * speed / l - b.vz) / ease;
    }
    fn deer(&mut self, b: &mut Beast, me: usize, night: bool) -> bool {
        let (x, z) = (b.x >> 8, b.z >> 8);
        let k = self.k(x, z);
        let (ground, w) = (self.ground(k), self.wat[k] as i32);
        if self.lava[k] > 0 || self.flame[k] > 40 && self.odds(60) { return false }
        if self.tick % 8 == 0 { b.food -= if night { 1 } else { 2 } }
        if b.food <= 0 { return false }
        let scared = self.quake > 120;
        let swim = w > 2 * U;
        if swim {
            // Swim. The current carries the animal while it looks for higher ground.
            b.pose = 3;
            if self.tick % 2 == 0 { b.food -= 1 }
            b.vx += (self.qx[k] as i32 / 40 - b.vx) / 6; b.vz += (self.qz[k] as i32 / 40 - b.vz) / 6;
            let mut best = (ground, 0, 0);
            for (dx, dz) in D4 { for r in [6, 18, 40] { let (p, q) = (x + dx * r, z + dz * r); if self.flat(p, q) { let h = self.ground(self.k(p, q)); if h > best.0 { best = (h, dx, dz) } } } }
            b.vx += best.1 * 9; b.vz += best.2 * 9;
        } else if (self.tick as usize + me * 5) % 12 == 0 || scared {
            let f = self.fear(x, z);
            if f != (0, 0) || scared {
                b.pose = 2;
                let d = if f != (0, 0) { f } else { (b.vx + self.below(60) - 30, b.vz + self.below(60) - 30) };
                Self::aim(b, d.0 * 16, d.1 * 16, 130, 2);
            } else if night { b.pose = 4; b.vx = 0; b.vz = 0 }
            else if b.food < 1500 && self.grass[k] > 34 && !self.odds(6) {
                b.pose = 1; b.vx /= 4; b.vz /= 4;
                let m = (self.grass[k] as i32 - 24).min(10);
                self.grass[k] -= m as u8; self.breathe(k, m); self.dirty_ground(k);
                b.food += m * 5;
                if b.food > 1300 && b.age > 3000 && self.count[0] < self.crowd(DEER) * 7 && self.odds(50) { b.food -= 600; let mut young = *b; young.age = 0; young.food = 500; young.vx = -40; self.beasts.push(young); self.count[0] += 1; self.next_kin.push(u32::MAX) }
            } else {
                b.pose = 0;
                let s = self.kin(b, me, 70);
                let (mut dx, mut dz) = (b.vx + s[0] * 2 + self.below(90) - 45, b.vz + s[2] * 2 + self.below(90) - 45);
                // Walk toward better grazing.
                for (a, c) in D4 { let (p, q) = (x + a * 14, z + c * 14); if self.flat(p, q) { let g = self.grass[self.k(p, q)] as i32; dx += a * g / 3; dz += c * g / 3 } }
                if self.odds(4) { b.vx = 0; b.vz = 0 } else { Self::aim(b, dx, dz, 40, 2) }
            }
        }
        // Take the step only onto ground an animal could climb.
        for axis in 0..2 {
            let (mut p, mut q) = (b.x, b.z);
            if axis == 0 { p += b.vx } else { q += b.vz }
            let (a, c) = (p >> 8, q >> 8);
            let ok = self.flat(a - 4, c - 4) && self.flat(a + 4, c + 4) && {
                let j = self.k(a, c);
                let up = self.ground(j) - ground;
                let tall = self.vox(a, self.ground(j) / U + 1, c);
                (swim || self.wat[j] as i32 <= 2 * U) && up <= 3 * U && (up >= -5 * U || swim) && self.lava[j] == 0 && !woody(tall) && tall != STONE
            };
            if ok { b.x = p; b.z = q } else if axis == 0 { b.vx = -b.vx / 2 } else { b.vz = -b.vz / 2 }
        }
        let k = self.k(b.x >> 8, b.z >> 8);
        let goal = if self.wat[k] as i32 > 2 * U { self.level(k) * 256 / U - 560 } else { self.ground(k) * 256 / U };
        b.vy = (goal - b.y).clamp(-240, 240) / 3;
        b.y += b.vy;
        true
    }
    fn bird(&mut self, b: &mut Beast, me: usize, night: bool) -> bool {
        let (x, y, z) = (b.x >> 8, b.y >> 8, b.z >> 8);
        let t = (x >> 3) as usize + (z >> 3) as usize * self.tn;
        let alarm = self.quake > 160 || self.rest > 70 || self.glow[t] > 40;
        let tired = night || self.storm > 0 || b.food < 60;
        if b.pose == 4 {
            if (tired || b.food < 400) && !alarm { let h = self.peak(x, z); b.y = (h + 1) * 256; b.food += 2; return true }
            b.pose = 0; b.vy = 190;
        }
        if tired && !alarm && (self.tick as usize + me) % 4 == 0 {
            let h = self.peak(x, z);
            if y - h < 4 && self.wat[self.k(x, z)] == 0 { b.pose = 4; b.vx = 0; b.vy = 0; b.vz = 0; return true }
        }
        let c = self.cell(x, y, z);
        if (self.tick as usize + me) % 4 == 0 {
            b.food = (b.food - 1).max(0);
            let s = self.kin(b, me, 60);
            let flock = me as i32 / 7;
            let home = 2 * ((self.tick / 1100) as i32 + flock * 5);
            let n = self.n as u32;
            let (hx, hz) = ((n / 5 + hash(home, 1, 8) % (n * 3 / 5)) as i32, (n / 5 + hash(home, 2, 8) % (n * 3 / 5)) as i32);
            let (dx, dz) = (s[0] * 5 + s[3] / 2 + (hx - x) / 4 + self.below(40) - 20, s[2] * 5 + s[4] / 2 + (hz - z) / 4 + self.below(40) - 20);
            Self::aim(b, dx, dz, if alarm { 300 } else { 190 }, 8);
            let roof = self.level(self.k(x, z)) / U;
            let goal = if tired { self.peak(x, z) } else { (roof.max(SEA) + 46 + s[1].clamp(-6, 6) + hash(flock, 3, 8) as i32 % 18).min(Y as i32 - 8) };
            b.vy += ((goal - y) * 7 - b.vy) / 6;
            if !tired && self.odds(1500) { self.seed(x, z, 0); }
        }
        b.x += b.vx + self.u[c]; b.z += b.vz + self.w[c];
        let floor = self.level(self.k((b.x >> 8).clamp(0, self.n as i32 - 1), (b.z >> 8).clamp(0, self.n as i32 - 1))) * 256 / U + 300;
        b.y = (b.y + b.vy).max(floor);
        true
    }
    fn fish(&mut self, b: &mut Beast, me: usize) -> bool {
        let (x, z) = (b.x >> 8, b.z >> 8);
        let k = self.k(x, z);
        let (g, l, w) = (self.ground(k), self.level(k), self.wat[k] as i32);
        if w < U { b.food -= 6; b.pose = 1; b.vx = 0; b.vz = 0; b.y = g * 256 / U; return b.food > 0 }
        b.pose = 0; b.food = (b.food + 1).min(900);
        if (self.tick as usize + me) % 5 == 0 {
            let q = self.kin(b, me, 34);
            let (mut dx, mut dz) = (b.vx + q[0] * 4 + q[3] / 2 + self.below(50) - 25, b.vz + q[2] * 4 + q[4] / 2 + self.below(50) - 25);
            for (a, c) in D4 { for r in [5, 14] { let (p, o) = (x + a * r, z + c * r); if !self.flat(p, o) || (self.wat[self.k(p, o)] as i32) < 3 * U { dx -= a * 70; dz -= c * 70 } } }
            Self::aim(b, dx, dz, if self.quake > 120 { 150 } else { 70 }, 4);
            let goal = (g + 2 * U).max(l - (2 + (hash(me as i32 / 9, 4, 4) % 6) as i32) * U) * 256 / U;
            b.vy = ((goal - b.y) / 14).clamp(-60, 60);
            if b.age > 4000 && self.count[2] < self.crowd(FISH) * 12 && self.odds(2400) { b.age = 0; let mut young = *b; young.vx = -b.vx; self.beasts.push(young); self.count[2] += 1; self.next_kin.push(u32::MAX) }
        }
        b.x += b.vx + self.qx[k] as i32 / 60; b.z += b.vz + self.qz[k] as i32 / 60;
        b.y = (b.y + b.vy).clamp(g * 256 / U + 100, (l * 256 / U - 160).max(g * 256 / U + 100));
        true
    }
}
