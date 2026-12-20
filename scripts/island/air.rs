// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Air, weather and the slow life of the ground. An air cell is 32 voxels wide and 16
// tall. One of four steps runs each tick, so no single tick carries all the work.
use super::*;

/// Water vapor one cell can hold. It doubles every 10 degrees and falls with height.
pub fn sat(temp: i32, y: i32, storm: bool) -> i32 {
    let cold = if storm && y > 7 { 64 } else { 0 };
    let k = (temp - y * 28 - cold + if y < 7 { 520 } else { 420 }).clamp(0, 1200);
    const S: [i32; 10] = [256, 274, 294, 315, 338, 362, 388, 416, 446, 478];
    let (a, b) = (k / 160, (k % 160) / 16);
    (S[b as usize] * 18 / 10 * 32) << a
}
const FULL: i32 = 51_200;
const LAYER: i32 = (B * B) as i32 * AF; // one unit on every column of a block

impl W {
    /// Remember how high the ground stands under each stack of cells.
    pub fn level_floor(&mut self, b: usize) {
        let (bx, bz, n) = (b % self.bn * B, b / self.bn * B, self.n);
        let mut sum = 0;
        for z in 0..4 { for x in 0..4 { sum += self.level(bx + x * 8 + 4 + (bz + z * 8 + 4) * n) } }
        let h = (sum / 16 / U).clamp(0, Y as i32 - 1);
        self.floor[b] = h as u8;
        let layer = self.bn * self.bn;
        for y in 0..AH { self.shut[b + y * layer] = ((y as i32 + 1) * CY as i32 <= h) as u8 }
    }

    pub fn air(&mut self) {
        match self.tick % 4 { 0 => self.push(), 1 => self.settle_air(), 2 => self.carry(), _ => self.condense() }
        if self.tick % 2 == 0 { for v in &mut self.rain { *v = v.saturating_sub(1) } }
    }

    // Weather wanders. A person can aim the wind for a while, then it drifts again.
    fn gusts(&mut self) {
        if self.hold > 0 { self.hold -= 4 } else if self.odds(330) { self.aim = [self.below(33) - 16, self.below(33) - 16] }
        for k in 0..2 {
            let goal = if self.storm > 0 { self.aim[k] * 2 } else { self.aim[k] };
            if self.tick % 16 < 4 { self.wind[k] += (goal - self.wind[k]).signum() }
        }
        self.storm = (self.storm - 4).max(0);
    }

    fn push(&mut self) {
        self.gusts();
        let (bn, sun) = (self.bn, self.sun() / 4);
        let layer = bn * bn;
        // Land warms quickly in the sun and the sea holds its heat.
        for b in 0..layer {
            let h = self.floor[b] as i32;
            let y = h as usize / CY;
            let wet = h <= SEA;
            let shade: i32 = (y..AH).map(|q| self.cloud[b + q * layer]).sum::<i32>() / 1300;
            let goal = if wet { 32 + sun / 10 } else { -70 + (sun - shade.min(sun)) * 9 / 8 };
            let t = b + y * layer;
            self.temp[t] += (goal - self.temp[t]) / 12;
            for q in 0..AH { let t = b + q * layer; self.temp[t] -= (self.temp[t] - if q > y { 8 } else { self.temp[t] }) / 24 }
        }
        for y in 0..AH {
            let mean = self.temp[y * layer..(y + 1) * layer].iter().sum::<i32>() / layer as i32;
            let high = 3 + y as i32 * 3 / 4;
            for z in 0..bn { for x in 0..bn {
                let i = x + z * bn + y * layer;
                let (e, s) = ((x + 1) % bn + z * bn + y * layer, x + (z + 1) % bn * bn + y * layer);
                let shut = self.shut[i] != 0;
                if shut || self.shut[e] != 0 { self.u[i] = 0 } else { let g = self.wind[0] * high / 9; self.u[i] += (g - self.u[i]) / 8 + (g - self.u[i]).signum() }
                if shut || self.shut[s] != 0 { self.w[i] = 0 } else { let g = self.wind[1] * high / 9; self.w[i] += (g - self.w[i]) / 8 + (g - self.w[i]).signum() }
                if y + 1 == AH || shut || self.shut[i + layer] != 0 { self.v[i] = 0 } else {
                    // Warm, cloudy air rises until it meets the still air near the top.
                    let lift = if y > 10 { -2 } else { (self.temp[i] - mean) / 14 + self.cloud[i] / 28_800 };
                    self.v[i] += lift - self.v[i] / 5;
                }
            } }
        }
    }

    // Push air out of crowded cells until what flows in also flows out.
    fn settle_air(&mut self) {
        let bn = self.bn;
        let layer = bn * bn;
        for pass in 0..6 { for y in 0..AH { for z in 0..bn {
            let mut x = (pass + y + z) & 1;
            while x < bn {
                let i = x + z * bn + y * layer;
                if self.shut[i] != 0 { x += 2; continue }
                let (xm, zm) = ((x + bn - 1) % bn + z * bn + y * layer, x + (z + bn - 1) % bn * bn + y * layer);
                let (xp, zp) = ((x + 1) % bn + z * bn + y * layer, x + (z + 1) % bn * bn + y * layer);
                let o = |j: usize| self.shut[j] == 0;
                let open = [o(xp), o(xm), o(zp), o(zm), y + 1 < AH && o(i + layer), y > 0 && o(i - layer)];
                let n = open.iter().filter(|o| **o).count() as i32;
                x += 2;
                if n == 0 { continue }
                let div = self.u[i] - self.u[xm] + self.w[i] - self.w[zm] + self.v[i] - if y > 0 { self.v[i - layer] } else { 0 };
                let (f, mut rest) = (div / n, div % n);
                let mut take = || { let r = rest.signum(); rest -= r; f + r };
                if open[0] { self.u[i] -= take() }
                if open[1] { self.u[xm] += take() }
                if open[2] { self.w[i] -= take() }
                if open[3] { self.w[zm] += take() }
                if open[4] { self.v[i] -= take() }
                if open[5] { self.v[i - layer] += take() }
            }
        } } }
        for v in self.u.iter_mut().chain(self.v.iter_mut()).chain(self.w.iter_mut()) { *v = (*v).clamp(-60, 60) }
    }

    fn carry(&mut self) {
        let bn = self.bn;
        let layer = bn * bn;
        for q in 0..4 {
            let mut f = std::mem::take(match q { 0 => &mut self.vap, 1 => &mut self.cloud, 2 => &mut self.smoke, _ => &mut self.temp });
            self.d.fill(0);
            let spread = if q == 1 { 128 } else { 64 };
            for y in 0..AH { for z in 0..bn { for x in 0..bn {
                let i = x + z * bn + y * layer;
                if self.shut[i] != 0 { continue }
                for (j, v) in [((x + 1) % bn + z * bn + y * layer, self.u[i]), (x + (z + 1) % bn * bn + y * layer, self.w[i]), (if y + 1 < AH { i + layer } else { i }, self.v[i])] {
                    if j == i || self.shut[j] != 0 { continue }
                    let go = if v > 0 { f[i] / 320 * v + f[i] % 320 * v / 320 } else { f[j] / 320 * v + f[j] % 320 * v / 320 } + (f[i] - f[j]) / spread;
                    // Never promise more than a sixth of what a cell holds.
                    let go = if q == 3 { go } else { go.clamp(-f[j] / 6, f[i] / 6) };
                    self.d[i] -= go; self.d[j] += go;
                }
            } } }
            for (a, b) in f.iter_mut().zip(&self.d) { *a += b }
            match q { 0 => self.vap = f, 1 => self.cloud = f, 2 => self.smoke = f, _ => self.temp = f }
        }
    }

    /// Fair and heavy weather drift over the island with the wind. Where the air is
    /// sinking it holds more water and the sky clears. Where it rises, clouds build.
    pub fn fronts(&mut self, from: usize, step: usize) {
        for b in (from..self.bn * self.bn).step_by(step) {
            let x = ((b % self.bn * B) as i32 - self.drift[0] / 10) as f32;
            let z = ((b / self.bn * B) as i32 - self.drift[1] / 10) as f32;
            let n = crate::land::noise(x / 430.0, z / 430.0, 81) + crate::land::noise(x / 150.0, z / 150.0, 82) * 0.45;
            self.front[b] = (275 + (n * 330.0) as i32).clamp(140, 470);
        }
    }

    fn condense(&mut self) {
        let bn = self.bn;
        let layer = bn * bn;
        let storm = self.storm > 0;
        let mut thick = (0, 0usize);
        for k in 0..2 { self.drift[k] += self.wind[k] }
        self.fronts(self.tick as usize / 4 % 16, 16);
        for y in 0..AH { for b in 0..layer {
            let i = b + y * layer;
            self.smoke[i] -= self.smoke[i] / 70 + (self.smoke[i] > 0) as i32;
            if self.shut[i] != 0 {
                // Ground that rose into a cell passes its water upward.
                if y + 1 < AH && self.vap[i] + self.cloud[i] > 0 { let (a, c) = (self.vap[i], self.cloud[i]); self.vap[i + layer] += a; self.cloud[i + layer] += c; self.vap[i] = 0; self.cloud[i] = 0 }
                continue;
            }
            let room = sat(self.temp[i], y as i32, storm) / 256 * self.front[b];
            let extra = self.vap[i] - room;
            if extra > 0 { let n = (extra + 3) / 4; self.vap[i] -= n; self.cloud[i] += n; self.temp[i] += n / 6400 }
            else if self.cloud[i] > 0 { let n = ((-extra) / 10).min(self.cloud[i]); self.vap[i] += n; self.cloud[i] -= n }
            // High air is too cold to dry a cloud. In fair weather the air sinks and carries
            // clouds down to where it is warm enough, and the sky opens.
            if y > 0 && self.shut[i - layer] == 0 {
                let n = self.cloud[i] / 1000 * (self.front[b] - 190).clamp(0, 250);
                self.cloud[i] -= n; self.cloud[i - layer] += n;
            }
            if self.cloud[i] > thick.0 { thick = (self.cloud[i], i) }
            let full = FULL / 340 * self.front[b];
            if self.cloud[i] > full && self.below(40_000) < self.cloud[i] - full + 4000 {
                let n = (1 + (self.cloud[i] - full) / 60_000).min(self.cloud[i] / LAYER).min(64);
                if n > 0 { self.cloud[i] -= n * LAYER; self.shower(b, n) }
            }
            let q = |v: i32| v.clamp(0, 255) as u8;
            self.sky[i * 4] = q(self.cloud[i] / 400);
            self.sky[i * 4 + 1] = q(self.smoke[i] / 60);
            self.sky[i * 4 + 2] = self.rain[b];
            self.sky[i * 4 + 3] = q(self.v[i] * 2 + 128);
        } }
        self.thick = thick;
        self.rest = (self.rest - 4).max(0);
        self.charge = (self.charge + (thick.0 - 96_000).clamp(0, 76_800) / 600 - 2).max(0);
        if self.charge > 5000 && self.rest == 0 {
            let b = thick.1 % layer;
            let (x, z) = ((b % bn * B) as i32 + self.below(32), (b / bn * B) as i32 + self.below(32));
            self.strike(x, z);
        }
    }

    // Rain over one block. The ground drinks first and the rest runs off.
    fn shower(&mut self, b: usize, n: i32) {
        self.rain[b] = (self.rain[b] as i32 + 16 + n * 16).min(200) as u8;
        let (bx, bz) = (b % self.bn * B, b / self.bn * B);
        let line = self.snow_line();
        let (mut run, mut film, mut white) = (false, false, false);
        if self.sea[b] != 0 { self.store += n as i64 * (B * B) as i64; return }
        for z in bz..bz + B { for x in bx..bx + B {
            let k = x + z * self.n;
            let g = self.ground(k);
            if self.wat[k] as i32 > U { if self.level(k) + n > TOP { self.breathe(k, n) } else { self.wat[k] += n as i16; film = true } continue }
            if g > line && self.snow[k] < 900 { self.snow[k] += n as i16; white = true; continue }
            let room = (self.cap(k) - self.damp[k] as i32).clamp(0, n);
            self.damp[k] += room as i16;
            self.infiltrate(k, n, false);
            if n > room { self.wat[k] += (n - room) as i16; film = true; run |= self.wat[k] >= 20 }
        } }
        self.dirty[b] |= 2 | film as u8 | (white as u8) << 2;
        if run { self.awake[b] = 12 }
    }
    pub fn snow_line(&self) -> i32 { (self.snow_base() + self.sun() / 64) * U }

    /// Visit a few blocks each tick. Every block is seen once in 128 ticks.
    pub fn seasons(&mut self) {
        let all = self.bn * self.bn;
        let mut b = self.tick as usize % 128;
        // Visit in a scattered order so no edge sweeps across the land.
        b = b * 53 % 128;
        if self.tick % 128 == 0 { self.part = [0; 8]; self.counted = true }
        while b < all { self.season(b); b += 128 }
        // The first pass may begin partway through the world, so it is not shown.
        if self.tick % 128 == 127 && self.counted { self.sums = self.part }
    }
    fn season(&mut self, b: usize) {
        let (n, bn) = (self.n, self.bn);
        let (bx, bz) = (b % bn * B, b / bn * B);
        self.level_floor(b);
        let y = (self.floor[b] as usize / CY).min(AH - 1);
        let c = b + y * bn * bn;
        let thirst = (sat(self.temp[c], y as i32, false) - self.vap[c]).max(0) / LAYER;
        let dry = thirst.min(6);
        let sun = self.sun();
        let line = self.snow_line();
        if self.open_sea(b) {
            if self.grains.loaded > 0 { for z in bz..bz+B { for x in bx..bx+B { self.infiltrate(x + z * n, 0, true); } } }
            // The open sea moves as one. Rain, springs and the sun change its store, and
            // each block steps toward the level that the store implies.
            let e = (1 + dry / 2) as i64 * (B * B) as i64;
            self.store -= e;
            self.vap[c] += e as i32 * AF;
            let goal = SEA * U + (self.store / self.ocean.max(1)) as i32;
            // Rivers raise the sea where they meet it, so a high block gives back faster.
            let mean = (bz..bz + B).map(|z| { let k = bx + z * n; (k..k + B).map(|k| self.level(k) as i64).sum::<i64>() }).sum::<i64>() / (B * B) as i64;
            let d = goal - mean as i32;
            let m = (d / 6 + d.signum()).clamp(-16, 4);
            if m != 0 {
                for z in bz..bz + B { let k = bx + z * n; for w in &mut self.wat[k..k + B] { *w += m as i16 } }
                self.store -= m as i64 * (B * B) as i64;
                self.dirty[b] |= 1;
            }
            self.tally(b);
            return;
        }
        let gale = self.wind[0].abs() + self.wind[1].abs();
        // A thin film on paving warms in sunlight and dries faster in
        // wind. Limit evaporation to the room in the local air cell.
        let exposure = 2 + sun / 64 + gale.min(32) / 8;
        let film = (dry * exposure + 9) / 10;
        let mut breath = 0i32;
        let mut dirty = 0u8;
        let turn = (self.tick / 128) as usize;
        for z in bz..bz + B { for x in bx..bx + B {
            let k = x + z * n;
            if self.lava[k] > 0 { self.infiltrate(k, 0, true); continue }
            let w = self.wat[k] as i32;
            let g = self.ground(k);
            if w >= U || (w > 8 && g < SEA * U) {
                let e = (1 + dry / 2).min(w);
                self.wat[k] -= e as i16; breath += e; dirty |= 1;
                if self.grass[k] > 0 { let d = (self.grass[k] as i32).min(8); self.grass[k] -= d as u8; breath += d; dirty |= 2 }
                if self.snow[k] > 0 { self.wat[k] += self.snow[k]; self.snow[k] = 0; dirty |= 4 }
                let intake = 8 + self.sand[k] as i32 / 4;
                let d = (self.cap(k) - self.damp[k] as i32).clamp(0, intake).min(self.wat[k] as i32);
                self.damp[k] += d as i16; self.wat[k] -= d as i16;
                let rush = (self.qx[k] as i32).abs().max((self.qz[k] as i32).abs());
                self.infiltrate(k, d + rush / 96, true);
                continue;
            }
            let cap = self.cap(k);
            let mut inflow = 0;
            if w > 0 {
                let d = (cap - self.damp[k] as i32).clamp(0, w.min(24));
                self.damp[k] += d as i16; self.wat[k] -= d as i16; inflow += d;
                let paved = self.tick > self.town.drain_after && self.road(k) != 0;
                let e = (if paved { film } else { 1 + dry }).min(self.wat[k] as i32);
                self.wat[k] -= e as i16; breath += e; dirty |= 1;
            }
            if self.snow[k] > 0 && g < line + (land::hash(x as i32 >> 2, z as i32 >> 2, 4) % 900) as i32 - 450 {
                let m = (2 + sun / 100 + (line - g).max(0) / 700).min(self.snow[k] as i32);
                self.snow[k] -= m as i16; dirty |= 5;
                let d = (cap - self.damp[k] as i32).clamp(0, m);
                self.damp[k] += d as i16; self.wat[k] += (m - d) as i16; inflow += d;
                if m > d { self.awake[b] = 12 }
            }
            // Moisture creeps toward drier and lower ground.
            let j = if (x + z + turn) % 2 == 0 { if x + 1 < n { k + 1 } else { k } } else if z + 1 < n { k + n } else { k };
            if j != k {
                let tilt = ((g - self.ground(j)) / 6).clamp(-40, 40);
                let d = self.damp[k] as i32 - self.damp[j] as i32 + tilt;
                let m = (d / 6).clamp(-(self.damp[j] as i32) / 4, self.damp[k] as i32 / 4).clamp(-(cap - self.damp[k] as i32).max(0), (self.cap(j) - self.damp[j] as i32).max(0));
                self.damp[k] -= m as i16; self.damp[j] += m as i16;
                inflow += (-m).max(0);
                if m > 0 { self.infiltrate(j, m, false); self.dirty_ground(j) }
            }
            self.infiltrate(k, inflow, true);
            let damp = self.damp[k] as i32;
            let sand = self.sand[k] as i32;
            if damp > 16 {
                let e = (dry * (1 + (self.grass[k] > 40) as i32) / 2 + (damp * 2 > cap * 3 / 2) as i32).min(damp - 16);
                self.damp[k] -= e as i16; breath += e;
            }
            // Grass follows the water, up to the cold and down to the sand.
            let slope = (g - self.ground(if x + 1 < n { k + 1 } else { k - 1 })).abs().max((g - self.ground(if z + 1 < n { k + n } else { k - n })).abs());
            let mut goal = if self.road(k) != 0 || cap < 24 || sand > 170 || self.snow[k] > 24 || self.flame[k] > 0 || slope > 190 { 0 } else { (damp * 130 / cap - 14).clamp(0, 96) };
            goal = goal * (200 - sand).clamp(0, 110) / 110;
            goal = goal * (190 * U - g).clamp(0, 40 * U) / (40 * U);
            let have = self.grass[k] as i32;
            if have < goal && damp > 14 { let m = (1 + sun / 400).min(goal - have).min(damp - 8); self.grass[k] += m as u8; self.damp[k] -= m as i16; dirty |= 2 }
            else if have > goal { let m = (have - goal).min(3); self.grass[k] -= m as u8; breath += m; dirty |= 2 }
            if self.ash[k] > 0 { self.ash[k] -= (1 + self.ash[k] / 40).min(self.ash[k]); dirty |= 2 }
            // Dry sand creeps downwind and gathers in the lee.
            if sand > 200 && gale > 12 && damp * 4 < cap && self.soil[k] > U as i16 {
                let (p, q) = (x as i32 + self.wind[0].signum() * 3, z as i32 + self.wind[1].signum() * 3);
                let up = (x as i32 - self.wind[0].signum(), z as i32 - self.wind[1].signum());
                if self.flat(p, q) && self.flat(up.0, up.1) {
                    let (j, i) = (self.k(p, q), self.k(up.0, up.1));
                    let rise = g - self.ground(i);
                    if rise > -20 && self.wat[j] == 0 && self.root_hold(k) < 12 {
                        self.carry_bed(k, j, (gale / 8 + rise / 30).clamp(0, 6));
                    }
                }
            }
            if (k + turn) % 97 == 0 && self.grass[k] > 50 && !self.trees.is_empty() && self.odds(90) { self.seed(x as i32, z as i32, 0); }
        } }
        self.vap[c] += breath * AF;
        self.dirty[b] |= dirty | 2;
        // Rain and evaporation leave neighboring blocks at slightly different levels.
        let mid = bx + B / 2 + (bz + B / 2) * n;
        for (o, ok) in [(B, bx + B < n), (B * n, bz + B < n)] {
            if ok && self.wat[mid] > 0 && self.wat[mid + o] > 0 && (self.level(mid) - self.level(mid + o)).abs() > 5 { self.awake[b] = 12 }
        }
        self.tally(b);
    }
    // A block is open sea while every column in it is deep and near sea level.
    pub fn open_sea(&mut self, b: usize) -> bool {
        let (bx, bz) = (b % self.bn * B, b / self.bn * B);
        let deep = (bz..bz + B).all(|z| { let k = bx + z * self.n; (k..k + B).all(|k| self.wat[k] as i32 > 2 * U && (self.level(k) - SEA * U).abs() < 3 * U) });
        if deep != (self.sea[b] != 0) { self.sea[b] = deep as u8; self.ocean += if deep { (B * B) as i64 } else { -((B * B) as i64) } }
        deep
    }
    // Keep running totals for the page without reading the whole world at once.
    pub fn tally(&mut self, b: usize) {
        let mut s = [0i64; 4];
        for z in 0..B { let k = b % self.bn * B + (b / self.bn * B + z) * self.n; for k in k..k + B { s[0] += self.wat[k] as i64; s[1] += self.damp[k] as i64; s[2] += self.snow[k] as i64; s[3] += self.grass[k] as i64 } }
        for i in 0..4 { self.part[i] += s[i] }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_paved_film_returns_to_local_air_as_it_dries() {
        let evaporated = |tick, wind, humid| {
            let mut w = W::blank(1, 8);
            w.tick = tick;
            w.wind = [wind, 0];
            w.rock.fill((SEA as i16 + 3) * U as i16);
            let k = w.k(8, 8);
            let c = w.cell(8, SEA + 3, 8);
            w.pave(k, 1);
            w.wat[k] = 12;
            w.temp[c] = 100;
            let room = sat(w.temp[c], SEA / CY as i32, false);
            let vap = if humid { room } else { 0 };
            w.vap[c] = vap;
            let before = w.total();
            w.season(0);
            let loss = 12 - w.wat[k] as i32;
            assert_eq!(w.total(), before);
            assert_eq!(w.vap[c] - vap, loss * AF);
            loss
        };
        assert_eq!(evaporated(2500, 32, true), 0);
        let still = evaporated(2500, 0, false);
        assert!(still > evaporated(6000, 0, false));
        assert!(evaporated(2500, 32, false) > still);
    }
}
