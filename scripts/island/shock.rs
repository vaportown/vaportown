// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Sudden things: lightning, earthquakes and eruptions, and the slopes that give way.
use super::*;
use land::root;

impl W {
    pub fn strike(&mut self, x: i32, z: i32) {
        // Lightning finds the highest point within reach.
        let (x, z) = (x.clamp(0, self.n as i32 - 1), z.clamp(0, self.n as i32 - 1));
        let mut best = (-1, x, z);
        for c in -14..=14 { for a in -14..=14 {
            let (p, q) = (x + a, z + c);
            if !self.flat(p, q) { continue }
            let h = self.peak(p, q);
            if h > best.0 { best = (h, p, q) }
        } }
        let (h, x, z) = best;
        self.charge = 0; self.rest = 90;
        self.say(1, x, h, z);
        for c in -3..=3i32 { for a in -3..=3i32 { for b in -4..=1 {
            if a * a + b * b + c * c <= 10 { self.ignite(x + a, h + b, z + c); }
        } if self.flat(x + a, z + c) && a * a + c * c < 9 { let k = self.k(x + a, z + c); self.kindle(k); } } }
        let k = self.k(x, z);
        for _ in 0..24 {
            let v = [self.below(500) - 250, 200 + self.below(400), self.below(500) - 250];
            self.spawn(x * 256 + 128, (h + 2).min(Y as i32 - 2) * 256, z * 256 + 128, v, P_FIRE, 0);
        }
        let c = self.cell(x, self.ground(k) / U, z);
        self.temp[c] += 20;
    }
    /// The highest solid or wet voxel in a column, plants included.
    pub fn peak(&self, x: i32, z: i32) -> i32 {
        let g = self.level(self.k(x, z)) / U;
        let mut t = Y as i32 - 1;
        while t > g {
            if self.at[self.tile(x, t, z)] == 0 { t = (t & !7) - 1; continue }
            let m = self.vox(x, t, z);
            if m != 0 && !open(m) { return t }
            t -= 1;
        }
        g
    }

    pub fn shake(&mut self, x: i32, z: i32) {
        self.quake = 240;
        let n = self.n as i32;
        let (x, z) = (x.clamp(40, n - 41), z.clamp(40, n - 41));
        self.epi = [x, z];
        self.say(2, x, self.ground(self.k(x, z)) / U, z);
        // The sea floor jolts at the nearest deep water and drives it outward in a ring.
        let mut spot = None;
        'look: for r in 1..n / 32 { for i in 0..16 {
            let d = [(16, 0), (15, 6), (11, 11), (6, 15), (0, 16), (-6, 15), (-11, 11), (-15, 6), (-16, 0), (-15, -6), (-11, -11), (-6, -15), (0, -16), (6, -15), (11, -11), (15, -6)][i as usize];
            let (p, q) = (x + d.0 * r * 2, z + d.1 * r * 2);
            if self.flat(p, q) && self.wat[self.k(p, q)] as i32 > 14 * U && self.level(self.k(p, q)) < (SEA + 3) * U { spot = Some((p, q)); break 'look }
        } }
        if let Some((ex, ez)) = spot {
            let w = 62;
            for c in -w..=w { for a in -w..=w {
                let d = root(a * a + c * c);
                if d >= w || d < 2 || !self.flat(ex + a, ez + c) { continue }
                let k = self.k(ex + a, ez + c);
                if self.wat[k] as i32 <= 2 * U { continue }
                let v = d * (w - d) * 4;
                self.qx[k] = (self.qx[k] as i32 + a * v / d).clamp(-4000, 4000) as i16;
                self.qz[k] = (self.qz[k] as i32 + c * v / d).clamp(-4000, 4000) as i16;
                self.wet(k);
            } }
        }
        // A crack runs through the epicenter and throws its filling into the air.
        let (dx, dz) = [(3, 1), (3, -1), (1, 3), (-1, 3), (2, 2), (2, -2)][self.below(6) as usize];
        let (mut p, mut q) = (x * 4 - dx * 110, z * 4 - dz * 110);
        for i in 0..220 {
            p += dx + self.below(5) - 2; q += dz + self.below(5) - 2;
            let wide = 1 + (110 - (i - 110i32).abs()) / 40;
            for c in -wide..=wide { for a in -wide..=wide {
                let (s, t) = (p / 4 + a, q / 4 + c);
                if a * a + c * c > wide * wide || !self.flat(s, t) { continue }
                let k = self.k(s, t);
                if self.wat[k] as i32 > U { continue }
                let deep = (wide * 3 * U).min(self.ground(k) - 6 * U).max(0);
                self.smother(k);
                let s0 = (self.soil[k] as i32).min(deep);
                self.soil[k] -= s0 as i16;
                if deep > s0 { self.rock[k] -= (deep - s0) as i16 }
                let g = self.ground(k);
                self.unroof(s, t, g);
                self.squeeze(k);
                self.moved(k);
                if self.odds(5) {
                    let v = [self.below(300) - 150, 350 + self.below(420), self.below(300) - 150];
                    self.spawn(s * 256, g * 256 / U + 900, t * 256, v, if s0 > 0 { P_SOIL } else { P_ROCK }, U / 2);
                }
            } }
        }
    }
    pub fn rumble(&mut self) {
        self.quake -= 1;
        // Shaking spreads outward. Slopes it reaches may give way.
        let reach = ((240 - self.quake) * 5).min(700);
        for _ in 0..self.quake / 8 {
            let (x, z) = (self.epi[0] + self.below(2 * reach as u32 + 1) - reach, self.epi[1] + self.below(2 * reach as u32 + 1) - reach);
            if !self.flat(x, z) { continue }
            let b = self.block(x, z);
            self.loose[b] = 2;
            let k = self.k(x, z);
            let side = if x + 1 < self.n as i32 { k + 1 } else { k - 1 };
            if self.ground(k) - self.ground(side) > 3 * U && self.rock[k] as i32 > 8 * U {
                // A steep face sheds stone.
                self.smother(k);
                let m = U.min(self.rock[k] as i32 - 8 * U);
                self.rock[k] -= m as i16; self.soil[k] += m as i16; self.ash[k] = 70;
                self.moved(k); self.dirty_ground(k);
            }
            if self.wat[k] as i32 > U { let v = self.below(1400) - 700; self.qx[k] = (self.qx[k] as i32 + v).clamp(-4000, 4000) as i16; self.wet(k) }
        }
    }
    pub fn vents(&mut self) {
        self.erupt -= 1;
        let [x, z] = self.vent;
        for _ in 0..9 {
            let (a, c) = (x + self.below(13) - 6, z + self.below(13) - 6);
            if !self.flat(a, c) { continue }
            let y = self.ground(self.k(a, c)) * 256 / U + 600;
            let v = [self.below(620) - 310, 620 + self.below(620), self.below(620) - 310];
            let d = 60 + self.below(110);
            self.spawn(a * 256, y.min(250 * 256), c * 256, v, P_LAVA, d);
        }
        let k = self.k(x, z);
        self.melt(k, 8 * U);
        let y = self.ground(k) / U;
        let cell = self.cell(x, y + 20, z);
        self.smoke[cell] = (self.smoke[cell] + 2600).min(90_000);
        self.temp[cell] = (self.temp[cell] + 9).min(800);
        if self.erupt % 2 == 0 { let (a, c) = (self.below(2400) - 1200, self.below(2400) - 1200); self.puff(x * 256 + a, (y + 6) * 256, z * 256 + c, 700) }
    }

    /// Loose ground slides until every slope is shallow enough to hold.
    pub fn slide(&mut self) {
        let (n, bn) = (self.n, self.bn);
        let shaking = self.quake > 0;
        for b in 0..bn * bn {
            if self.loose[b] == 0 || (b as u32 + self.tick) % 2 != 0 { continue }
            self.loose[b] -= 1;
            let mut any = false;
            let (bx, bz) = (b % bn * B, b / bn * B);
            let flip = self.tick & 2 == 0;
            for j in 0..B { for i in 0..B {
                let (x, z) = if flip { (bx + B - 1 - i, bz + B - 1 - j) } else { (bx + i, bz + j) };
                let k = x + z * n;
                let soil = self.soil[k] as i32;
                if soil < 4 { continue }
                let g = self.ground(k);
                let sand = self.sand[k] as i32;
                // Sand rests at a shallower angle than soil bound by roots.
                let mut hold = 185 - sand * 100 / 255 + (self.grass[k] as i32) / 2;
                if shaking { hold = hold * 2 / 3 }
                let (mut best, mut to) = (hold, None);
                for (a, c) in D4 {
                    let (p, q) = (x as i32 + a, z as i32 + c);
                    if !self.flat(p, q) { continue }
                    let o = p as usize + q as usize * n;
                    let d = g - self.ground(o) - self.lava[o] as i32;
                    if d > best { best = d; to = Some(o) }
                }
                let Some(o) = to else { continue };
                let m = ((best - hold) / 3 + 1).min(soil);
                if m > 20 { self.smother(k); self.smother(o) }
                self.soil[k] -= m as i16;
                let top = (self.soil[o] as i32).min(3 * U);
                self.sand[o] = ((self.sand[o] as i32 * top + sand * m) / (top + m)) as u8;
                self.soil[o] += m as i16;
                self.squeeze(k);
                any = true;
                let e = self.block_of(o);
                self.loose[e] = 3; self.dirty[e] |= 3;
                if self.wat[o] > 0 || self.wat[k] > 0 { self.awake[e] = 12 }
                let (p, q) = self.xz(o);
                self.lift(p, q); self.lift(x as i32, z as i32);
            } }
            if any { self.loose[b] = 3; self.dirty[b] |= 3 }
        }
    }
}
