// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Fire, lava and things in flight. Each keeps a list of what is active, so a quiet
// world spends nothing on them.
use super::*;

const MOST_FIRE: usize = 24_000;

impl W {
    /// Light a plant voxel.
    pub fn ignite(&mut self, x: i32, y: i32, z: i32) -> bool {
        let m = self.vox(x, y, z);
        if !plant(m) || self.burning.len() >= MOST_FIRE { return false }
        self.put(x, y, z, if leafy(m) { FIRE } else { EMBER });
        let c = self.cell(x, y, z);
        self.vap[c] += SAP * AF;
        self.burning.push(key(x, y, z));
        true
    }
    /// Light the grass on a column.
    pub fn kindle(&mut self, k: usize) -> bool {
        let g = self.grass[k] as i32;
        if g < 10 || self.wat[k] > 12 || self.snow[k] > 10 || self.turf.len() >= MOST_FIRE || self.flame[k] > 0 { return false }
        self.grass[k] = 0;
        self.breathe(k, g);
        self.flame[k] = (50 + g) as u8;
        self.turf.push(k as u32);
        let b = self.block_of(k);
        self.dirty[b] |= 6;
        true
    }
    fn lean(v: i32, r: u32) -> i32 { let k = (r & 63) as i32; if k < (v.abs() * 2).min(44) { v.signum() } else { (r >> 8) as i32 % 3 - 1 } }

    pub fn burn(&mut self) {
        let wind = self.wind;
        let mut i = 0;
        while i < self.turf.len() {
            let k = self.turf[i] as usize;
            let r = self.rnd();
            let b = self.block_of(k);
            let (x, z) = self.xz(k);
            let wet = self.rain[b] > 8;
            let f = self.flame[k] as i32 - if r & 3 == 0 { 1 } else { 0 } - if wet { 6 } else { 0 };
            if f <= 0 || self.wat[k] > 12 {
                self.flame[k] = 0; self.ash[k] = self.ash[k].saturating_add(170); self.dirty[b] |= 6;
                self.turf.swap_remove(i);
                continue;
            }
            self.flame[k] = f as u8;
            self.dirty[b] |= 4;
            if r >> 4 & 3 == 0 {
                let (p, q) = (x + Self::lean(wind[0], r >> 7), z + Self::lean(wind[1], r >> 17));
                if self.flat(p, q) {
                    let j = self.k(p, q);
                    let dry = 4 + self.damp[j] as i32 * 12 / self.cap(j).max(1);
                    if self.odds(dry as u32) { self.kindle(j); }
                    let y = self.ground(j) / U;
                    let up = y + (r >> 26) as i32 % 4;
                    if plant(self.vox(p, up, q)) && self.odds(5) { self.ignite(p, up, q); }
                }
            }
            if r & 0x3FF0 == 0x10 { let y = self.ground(k) * 256 / U; self.puff(x * 256 + 128, y + 400, z * 256 + 128, 90) }
            if r & 31 == 0 { let c = self.cell(x, self.ground(k) / U + 6, z); self.smoke[c] = (self.smoke[c] + 40).min(60_000); self.temp[c] = (self.temp[c] + (r >> 9 & 1) as i32).min(700) }
            i += 1;
        }
        let mut i = 0;
        while i < self.burning.len() {
            let (x, y, z) = unkey(self.burning[i]);
            let m = self.vox(x, y, z);
            if m != FIRE && m != EMBER { self.burning.swap_remove(i); continue }
            let r = self.rnd();
            let b = self.block(x, z);
            let wet = self.rain[b] > 8;
            let life = if m == FIRE { 70 } else { 260 };
            if (r >> 3) % if wet { 14 } else { life } == 0 || y * U < self.level(self.k(x, z)) && self.wat[self.k(x, z)] > 0 {
                let left = if m == EMBER && r & 1 == 0 { CHAR } else { 0 };
                self.put(x, y, z, left);
                if left == 0 { let k = self.k(x, z); self.ash[k] = self.ash[k].saturating_add(16) }
                self.burning.swap_remove(i);
                continue;
            }
            i += 1;
            let far = if r & 0x40 == 0 { 1 } else { 2 };
            if r >> 4 & 3 == 0 {
                let up = [0, 1, 1, -1, 0, 2, 1, -2][(r >> 24) as usize & 7];
                let (p, q, s) = (x + Self::lean(wind[0], r >> 7) * far, y + up, z + Self::lean(wind[1], r >> 17) * far);
                let m = self.vox(p, q, s);
                if plant(m) {
                    let k = self.k(p, s);
                    let moist = self.damp[k] as i32 * 8 / self.cap(k).max(1);
                    let hard = if leafy(m) { 2 + moist } else { 14 + moist * 3 };
                    if self.odds((hard * if wet { 6 } else { 1 }) as u32) { self.ignite(p, q, s); }
                } else if r >> 28 == 0 {
                    // Embers drop and light the grass below.
                    let k = self.k(p.clamp(0, self.n as i32 - 1), s.clamp(0, self.n as i32 - 1));
                    if q - self.ground(k) / U < 12 { self.kindle(k); }
                }
            }
            if r & 0x1FFC0 == 0 { self.puff(x * 256, y * 256 + 300, z * 256, 160) }
            if r & 0xFFF80 == 0x80 && self.parts.len() < MOST_PARTS / 2 {
                let v = [wind[0] * 14 + self.below(120) - 60, 120 + self.below(160), wind[1] * 14 + self.below(120) - 60];
                self.spawn(x * 256 + 128, y * 256 + 280, z * 256 + 128, v, P_FIRE, 0);
            }
            if r & 63 == 5 { let c = self.cell(x, y + 6, z); self.smoke[c] = (self.smoke[c] + 110).min(60_000); self.temp[c] = (self.temp[c] + 1).min(700) }
        }
    }
    pub fn puff(&mut self, x: i32, y: i32, z: i32, size: i32) {
        if self.parts.len() > MOST_PARTS * 3 / 4 { return }
        let v = [self.wind[0] * 6 + self.below(40) - 20, 110 + self.below(70), self.wind[1] * 6 + self.below(40) - 20];
        self.spawn(x, y, z, v, P_SMOKE, size << 16);
    }

    // ---- lava --------------------------------------------------------------
    pub fn melt(&mut self, k: usize, n: i32) {
        self.smother(k);
        if self.lava[k] == 0 && !self.molten.contains(&(k as u32)) { self.molten.push(k as u32) }
        self.lava[k] = (self.lava[k] as i32 + n).min(20 * U) as i16;
        let b = self.block_of(k);
        self.dirty[b] |= 5;
        let (x, z) = self.xz(k);
        self.lift(x, z);
    }
    // Lava runs toward the lowest side, slowly, and leaves rock where it cools.
    pub fn creep(&mut self) {
        let mut i = 0;
        while i < self.molten.len() {
            let k = self.molten[i] as usize;
            let l = self.lava[k] as i32;
            let b = self.block_of(k);
            if l <= 0 { self.lava[k] = 0; self.molten.swap_remove(i); self.dirty[b] |= 5; continue }
            i += 1;
            let r = self.rnd();
            if r & 1 == 0 { continue }
            let (x, z) = self.xz(k);
            self.dirty[b] |= 4;
            if self.wat[k] > 0 { let n = (self.wat[k] as i32).min(2 * U); self.wat[k] -= n as i16; self.steam(k, n); self.wet(k); self.freeze(k, l.min(U)); continue }
            let g = self.ground(k) + l;
            let (mut best, mut to) = (24, None);
            for (a, c) in D4 {
                let (p, q) = (x + a, z + c);
                if !self.flat(p, q) { continue }
                let j = self.k(p, q);
                if self.wat[j] > 0 && r >> 4 & 3 == 0 { let n = (self.wat[j] as i32).min(U); self.wat[j] -= n as i16; self.steam(j, n); self.wet(j); self.freeze(k, l.min(40)) }
                if r >> 6 & 3 == 0 { self.kindle(j); let y = g / U + (r >> 10) as i32 % 5; self.ignite(p, y, q); }
                let d = g - self.ground(j) - self.lava[j] as i32;
                if d > best { best = d; to = Some(j) }
            }
            let l = self.lava[k] as i32;
            if let Some(j) = to { let m = (best / 3).min(l); if m > 0 { self.lava[k] -= m as i16; self.melt(j, m) } }
            // Thin lava cools first.
            if l > 0 && (r >> 12) % (if l < 60 { 26 } else { 80 }) == 0 { self.freeze(k, (l / 3).max(12).min(l)) }
            if r >> 22 == 7 { let y = g * 256 / U; self.puff(x * 256, y + 300, z * 256, 120) }
        }
    }
    fn freeze(&mut self, k: usize, n: i32) {
        let n = n.min(self.lava[k] as i32);
        if n <= 0 { return }
        self.lava[k] -= n as i16;
        let d = self.damp[k] as i32;
        self.damp[k] = 0;
        self.steam(k, d);
        self.rock[k] = (self.ground(k) + n).min((Y as i32 - 10) * U) as i16;
        let old = self.soil[k] as i32; self.soil[k] = 0; self.stripped(k, old); self.ash[k] = 255;
        self.dirty_ground(k);
        self.moved(k);
    }

    // ---- things in flight: water, blown sand, sparks, smoke and stones -------
    pub fn fly(&mut self) {
        let mut i = 0;
        let edge = self.n as i32 * 256 - 1;
        while i < self.parts.len() {
            let mut p = self.parts[i];
            let c = self.cell(p.x >> 8, p.y >> 8, p.z >> 8);
            let (wx, wz) = (self.u[c] * 12, self.w[c] * 12);
            let drag = match p.m { P_SMOKE => 24, P_FIRE => 20, P_LEAF => 10, P_SAND => 24, _ => 160 };
            p.vx += (wx - p.vx) / drag; p.vz += (wz - p.vz) / drag;
            if p.m == P_SMOKE {
                p.vy += (60 + self.v[c] * 4 - p.vy) / 40;
                p.d += 1;
                if p.d & 0xFFFF > 260 { self.parts.swap_remove(i); continue }
            } else { p.vy = (p.vy - match p.m { P_FIRE => 4, P_LEAF => 3, P_SAND => 14, _ => 24 }).max(if p.m == P_LEAF { -60 } else { -1100 }) }
            p.x += p.vx; p.y += p.vy; p.z += p.vz;
            if p.x < 0 || p.z < 0 || p.x > edge || p.z > edge || p.y >= Y as i32 * 256 {
                if p.m == P_WATER { let k = self.k((p.x >> 8).clamp(0, edge >> 8), (p.z >> 8).clamp(0, edge >> 8)); self.breathe(k, p.d) }
                self.parts.swap_remove(i);
                continue;
            }
            if p.m == P_FIRE { p.d += 1; if p.d > 150 { self.parts.swap_remove(i); continue } }
            let k = self.k(p.x >> 8, p.z >> 8);
            if p.m != P_SMOKE && p.y * U / 256 <= self.level(k) { self.land_on(k, p); self.parts.swap_remove(i); continue }
            if p.m == P_FIRE && p.d > 8 && plant(self.vox(p.x >> 8, p.y >> 8, p.z >> 8)) { if self.odds(3) { self.ignite(p.x >> 8, p.y >> 8, p.z >> 8); } self.parts.swap_remove(i); continue }
            self.parts[i] = p;
            i += 1;
        }
    }
    fn land_on(&mut self, k: usize, p: P) {
        match p.m {
            P_WATER => self.pour(k, p.d),
            P_FIRE => { self.kindle(k); }
            P_LAVA => { if self.wat[k] as i32 > U { self.steam(k, 1.min(self.wat[k] as i32)); self.wat[k] -= 1; self.wet(k); self.rock[k] += p.d.min(U).min((TOP - self.ground(k)).max(0)) as i16; self.moved(k) } else { self.melt(k, p.d) } }
            P_SOIL | P_SAND => { let n = p.d.min((Y as i32 - 12) * U - self.ground(k)); if n > 0 { self.mix(k, n, if p.m == P_SAND { 255 } else { 0 }); self.moved(k) } }
            P_ROCK => { self.smother(k); let n = p.d.min((Y as i32 - 12) * U - self.ground(k)).max(0); self.bury(k, n, 0); self.ash[k] = self.ash[k].saturating_add(90); self.dirty_ground(k); self.moved(k) }
            _ => {}
        }
        if self.wat[k] as i32 > U { let b = self.block_of(k); self.foam[k] = 255; self.dirty[b] |= 4; let j = k & !(0); let kick = p.vy.abs().min(900) * 2; if j + 1 < self.qx.len() { self.qx[j] = (self.qx[j] as i32 + kick).min(3000) as i16 } self.wet(k) }
    }
}
