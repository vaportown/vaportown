// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Deer, birds and fish. Positions are in two-hundred-fifty-sixths of a voxel. Animals
// look for kin through a coarse map, so a crowd costs what its neighbors cost.
use super::*;
use land::{hash, root};

// The web renderer reads twelve little-endian words. Word eight holds
// a signed food reserve, foot width, and generation from low to high.
#[repr(C)]
#[derive(Clone, Copy, Default, Debug)]
pub struct Beast { pub x: i32, pub y: i32, pub z: i32, pub vx: i32, pub vy: i32, pub vz: i32, pub kind: i32, pub pose: i32, pub food: i16, pub pad: u8, pub generation: u8, pub age: i32, pub hx: i32, pub hz: i32 }
pub const DEER: i32 = 0;
pub const BIRD: i32 = 1;
pub const FISH: i32 = 2;

impl W {
    pub fn ecology(&self) -> [i32; 8] {
        let (mut sum, mut oldest, mut feeding) = (0, 0, 0);
        for b in self.beasts.iter().filter(|b| b.kind == BIRD) {
            sum += b.pad as i32;
            oldest = oldest.max(b.generation as i32);
            feeding += (b.pose == 4 && b.food < 980) as i32;
        }
        let saplings = self.trees.iter().filter(|t| t.dying == 0 && t.grown as usize * 2 < self.models[t.model as usize].cells.len()).count();
        [sum * 100 / (self.count[1].max(1) * 255), oldest, feeding, self.bird_events[0],
            self.bird_events[1], saplings as i32, self.grains.loaded, self.grains.moved]
    }

    fn crowd(&self, kind: i32) -> i32 {
        let a = (self.n * self.n / 1024) as i32;
        (a * [13, 26, 70][kind as usize] / 1000).max(1)
    }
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
                let j = self.k(a >> 8, c >> 8);
                let (a, c, j) = if (kind == FISH && self.wat[j] as i32 <= 3 * U)
                    || (kind == DEER && (self.wat[j] > 0 || self.road(j) > 0 || self.vox(a >> 8, self.ground(j) / U + 1, c >> 8) != 0))
                    { (x * 256, z * 256, k) } else { (a, c, j) };
                let h = match kind {
                    FISH => (self.level(j) - 2 * U) * 256 / U,
                    DEER => self.ground(j) * 256 / U,
                    _ => y.max(self.peak(a >> 8, c >> 8) + 2).min(Y as i32 - 4) * 256,
                };
                let b = Beast { x: a, y: h, z: c, vx: 60, vy: 0, vz: 0, kind, pose: 0,
                    food: (420 + self.below(500)) as i16, pad: 32 + self.below(192) as u8, generation: 0,
                    age: 900 + self.below(4000), hx: 60, hz: 0 };
                self.beasts.push(b); self.count[kind as usize] += 1;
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
        let night = self.sun() < 40;
        let edge = self.n as i32 * 256 - 1024;
        let mut dead = vec![];
        for i in 0..self.beasts.len() {
            let mut b = self.beasts[i];
            b.age = b.age.saturating_add(1);
            let alive = match b.kind { DEER => self.deer(&mut b, i, night), BIRD => self.bird(&mut b, i, night), _ => self.fish(&mut b, i) };
            // Remember the last heading so a resting animal keeps facing that way.
            if b.vx.abs() + b.vz.abs() > 12 { b.hx += (b.vx - b.hx) / 6; b.hz += (b.vz - b.hz) / 6 }
            b.x = b.x.clamp(1024, edge); b.z = b.z.clamp(1024, edge); b.y = b.y.clamp(0, Y as i32 * 256 - 600);
            self.beasts[i] = b;
            if !alive { dead.push(i) }
        }
        for i in dead.into_iter().rev() {
            let b = self.beasts.swap_remove(i);
            self.count[b.kind as usize] -= 1;
            if b.kind == BIRD { self.bird_events[1] = self.bird_events[1].saturating_add(1) }
        }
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
                b.food += (m * 5) as i16;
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
                (swim || self.wat[j] as i32 <= 2 * U) && up <= 3 * U && (up >= -5 * U || swim) && self.lava[j] == 0 && (tall == 0 || open(tall) || leafy(tall))
            };
            if ok { b.x = p; b.z = q } else if axis == 0 { b.vx = -b.vx / 2 } else { b.vz = -b.vz / 2 }
        }
        let k = self.k(b.x >> 8, b.z >> 8);
        let goal = if self.wat[k] as i32 > 2 * U { self.level(k) * 256 / U - 560 } else { self.ground(k) * 256 / U };
        b.vy = (goal - b.y).clamp(-240, 240) / 3;
        b.y += b.vy;
        true
    }
    // A broad pad spreads weight on mud but finds fewer footholds on a
    // narrow branch. These are game odds, in 32nds per feeding attempt.
    fn forage(pad: u8, mud: i32) -> i32 {
        let p = pad as i32;
        let soft = 4 + p * 30 / (p + 90);
        let ledge = 26 - p * p * 21 / (255 * 255);
        (mud * soft + (100 - mud) * ledge) / 100
    }

    fn hatch(&mut self, b: &mut Beast) {
        let mut young = *b;
        b.food -= 420;
        young.food = 420;
        young.age = 0;
        young.generation = b.generation.saturating_add(1);
        let mutation = self.below(21) - self.below(21);
        young.pad = (b.pad as i32 + mutation).clamp(0, 255) as u8;
        young.pose = 0;
        young.vy = 120;
        young.vx = self.below(120) - 60;
        young.vz = self.below(120) - 60;
        self.beasts.push(young);
        self.count[1] += 1;
        self.bird_events[0] = self.bird_events[0].saturating_add(1);
    }

    fn bird(&mut self, b: &mut Beast, me: usize, night: bool) -> bool {
        let (x, y, z) = (b.x >> 8, b.y >> 8, b.z >> 8);
        let k = self.k(x, z);
        let t = (x >> 3) as usize + (z >> 3) as usize * self.tn;
        let alarm = self.quake > 160 || self.rest > 70 || self.glow[t] > 40 || self.lava[k] > 0;
        let shelter = night || self.storm > 0;
        let tired = shelter || b.food < 300;
        let pulse = (self.tick as usize + me) % 4 == 0;
        // Death and replacement come from the same cohort. No new flock
        // is inserted when a storm wipes out a local lineage.
        if b.food <= 0 || b.age > DAY as i32 * 2 { return false }
        if b.pose == 4 {
            let h = self.peak(x, z);
            let perch = self.vox(x, h, z);
            if !alarm && (shelter || b.food < 980) && (self.wat[k] < U as i16 || perch != 0)
                && (h + 1 - y).abs() <= 3
            {
                b.y = (h + 1) * 256;
                if pulse && b.food < 980 {
                    let mud = if perch != 0 || self.road(k) != 0 { 0 }
                        else { (self.damp[k] as i32 * 100 / self.cap(k).max(1) + self.wat[k] as i32 / 2).min(100) };
                    let yield_rate = Self::forage(b.pad, mud);
                    if self.below(32) < yield_rate {
                        // A grazed bank feeds fewer birds than a fresh meadow.
                        let rich = self.grass[k] > 8;
                        if rich { self.grass[k] -= 1; self.breathe(k, 1); self.dirty_ground(k) }
                        b.food += if rich { 12 } else { 6 };
                    }
                    // One attempt per completed meal. Better footing makes
                    // food for the chick more likely as well.
                    if b.food >= 980 && b.age >= 1800 && self.count[1] < self.crowd(BIRD) * 9
                        && self.below(42) < yield_rate { self.hatch(b) }
                }
                return true
            }
            b.pose = 0; b.vy = 190;
        }
        if tired && !alarm && pulse {
            let h = self.peak(x, z);
            if y - h < 4 && (self.wat[k] < U as i16 || self.vox(x, h, z) != 0) && h < Y as i32 - 4 {
                b.pose = 4; b.vx = 0; b.vy = 0; b.vz = 0;
                b.y = (h + 1) * 256;
                return true
            }
        }
        let c = self.cell(x, y, z);
        if pulse {
            b.food -= if alarm { 2 } else { 1 };
            let s = self.kin(b, me, 60);
            let flock = me as i32 / 7;
            let home = 2 * ((self.tick / 1100) as i32 + flock * 5);
            let n = self.n as u32;
            let (hx, hz) = ((n / 5 + hash(home, 1, 8) % (n * 3 / 5)) as i32, (n / 5 + hash(home, 2, 8) % (n * 3 / 5)) as i32);
            let (mut dx, mut dz) = (s[0] * 5 + s[3] / 2 + (hx - x) / 4 + self.below(40) - 20, s[2] * 5 + s[4] / 2 + (hz - z) / 4 + self.below(40) - 20);
            if tired && self.wat[k] >= U as i16 {
                for (a, d) in D4 {
                    let (p, q) = (x + a * 30, z + d * 30);
                    if self.flat(p, q) && self.wat[self.k(p, q)] < U as i16 {
                        dx += a * 100; dz += d * 100;
                    }
                }
            }
            Self::aim(b, dx, dz, if alarm { 300 } else if tired { 120 } else { 190 }, 8);
            let roof = self.level(k) / U;
            let goal = if tired { self.peak(x, z) } else { (roof.max(SEA) + 46 + s[1].clamp(-6, 6) + hash(flock, 3, 8) as i32 % 18).min(Y as i32 - 8) };
            b.vy += ((goal - y) * 7 - b.vy) / 6;
            if !tired && self.odds(1500) { self.seed(x, z, 0); }
        }
        let (p, q) = (b.x + b.vx + self.u[c], b.z + b.vz + self.w[c]);
        let (a, d) = ((p >> 8).clamp(0, self.n as i32 - 1), (q >> 8).clamp(0, self.n as i32 - 1));
        let floor = self.level(self.k(a, d)) * 256 / U + 300;
        let next = b.y + b.vy;
        if floor > next + 1200 || self.solid(a, next >> 8, d) || self.solid(a, (next >> 8) + 1, d) {
            b.vy = 180; b.y += b.vy;
        } else {
            b.x = p; b.z = q; b.y = next.max(floor);
        }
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
        let (p,q) = (b.x + b.vx + self.qx[k] as i32 / 60, b.z + b.vz + self.qz[k] as i32 / 60);
        let (a,c) = (p >> 8, q >> 8);
        let water = self.flat(a,c) && self.wat[self.k(a,c)] as i32 >= U;
        if water && !self.solid(a,(b.y + b.vy) >> 8,c) {
            b.x = p; b.z = q;
        } else { b.vx = -b.vx/2; b.vz = -b.vz/2 }
        let j = self.k(b.x >> 8, b.z >> 8);
        let bottom = self.ground(j) * 256 / U + 100;
        b.y = (b.y + b.vy).clamp(bottom, (self.level(j) * 256 / U - 160).max(bottom));
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_same_heritable_pad_has_opposite_payoffs_on_mud_and_ledge() {
        assert!(W::forage(25,90) < W::forage(230,90));
        assert!(W::forage(25,10) > W::forage(230,10));
        let mut w = W::blank(8,8);
        let mut parent = Beast { kind: BIRD, pad: 120, food: 980, generation: 4, ..Beast::default() };
        w.hatch(&mut parent);
        let young = w.beasts[0];
        assert_eq!(parent.food + young.food, 980);
        assert_eq!(young.generation, 5);
        assert!(young.pad.abs_diff(parent.pad) <= 20);
        assert_eq!(w.ecology()[3], 1);
        assert_eq!(w.ecology()[1], 5);
        assert_eq!(std::mem::size_of::<Beast>(), 12*4);
    }

    #[test]
    fn feeding_success_changes_the_lineage_without_replacement_on_extinction() {
        // Each bird arrives one bite short of a clutch. Both habitats see
        // the same sequence of pad widths and random feeding attempts.
        let trial = |wet: bool| {
            let mut w = W::blank(16,8);
            w.tick = 1500;
            let k = w.k(80,80);
            w.bury(k, 2*U, 0);
            w.damp[k] = if wet { U as i16 } else { 0 };
            let (mut sum,mut births) = (0,0);
            for i in 0..2048 {
                let mut parent = Beast { x: 80*256, z: 80*256, y: 3*256, pose: 4, kind: BIRD, age: 3000,
                    food: 979, pad: (i%256) as u8, ..Beast::default() };
                assert!(w.bird(&mut parent,0,false));
                if let Some(chick) = w.beasts.pop() {
                    sum += chick.pad as i32; births += 1; w.count[1] -= 1;
                }
            }
            assert!(births > 80);
            assert_eq!(w.ecology()[3], births);
            w.tick = 240; w.live();
            assert_eq!(w.count[1],0);
            sum / births
        };
        assert!(trial(true) > trial(false) + 30);
    }

    #[test]
    fn counts_match_actual_animals_before_play_and_after_death() {
        let mut w = W::blank(9,8);
        w.rock.fill((SEA * U + U) as i16);
        w.populate();
        assert!(w.count[1] > 0);
        assert_eq!(w.count.iter().sum::<i32>() as usize, w.beasts.len());
        let initial = w.count[1];
        w.beasts[0].food = 0;
        w.live();
        assert_eq!(w.count[1],initial-1);
        assert_eq!(w.ecology()[4],1);
    }
}
