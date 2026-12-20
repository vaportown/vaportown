// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// What a viewer needs. Nothing here feeds back into the simulation, so any number of
// viewers can watch the same world at their own pace without changing it.
use super::*;

impl W {
    /// The top of everything in one tile, in four parts of 4 by 4 voxels. Each part
    /// includes the next column over, because the ground between columns is sloped.
    pub fn raise(&mut self, t: usize) {
        let (x0, z0) = (t % self.tn * T, t / self.tn * T);
        let mut top = [0i32; 4];
        for z in 0..=T { for x in 0..=T {
            let k = (x0 + x).min(self.n - 1) + (z0 + z).min(self.n - 1) * self.n;
            let h = self.level(k) + self.lava[k] as i32 + self.snow[k] as i32 / 4 + if self.wat[k] == 0 { self.grass[k] as i32 * 2 } else { 60 };
            for q in 0..4 { let (a, c) = (x as i32 - (q as i32 & 1) * 4, z as i32 - (q as i32 >> 1) * 4); if (0..=4).contains(&a) && (0..=4).contains(&c) { top[q] = top[q].max(h) } }
        } }
        for v in &mut top { *v = (*v + U - 1) / U + 1 }
        // A ray above the ground itself only has to look for trees and stones.
        let land = top;
        for y in (0..TY).rev() {
            if top.iter().all(|h| *h >= ((y + 1) * T) as i32) { break }
            let b = self.at[t + y * self.tn * self.tn];
            if b == 0 { continue }
            let brick = &self.bricks[b as usize];
            for i in 0..512 { if brick[i] > CAVE && brick[i] <= POOL { let q = (i & 7) / 4 + (i >> 6) / 4 * 2; top[q] = top[q].max((y * T + (i >> 3 & 7) + 1) as i32) } }
        }
        let s = self.tn * 2;
        for q in 0..4 {
            let i = t % self.tn * 2 + (q & 1) + (t / self.tn * 2 + (q >> 1)) * s;
            self.roof[i] = top[q].min(255) as u8;
            self.tops[i * 2] = top[q].min(255) as u8;
            self.tops[i * 2 + 1] = land[q].min(255) as u8;
        }
    }
    // Fire and lava light the ground around them. Animals use this map to flee.
    pub fn shine(&mut self) {
        for v in &mut self.glow { *v -= *v / 4 + (*v > 0) as u8 }
        let mut add = |t: usize, n: u8| self.glow[t] = self.glow[t].saturating_add(n);
        for &i in &self.burning { let (x, _, z) = unkey(i); add((x >> 3) as usize + (z >> 3) as usize * self.tn, 3) }
        let s = self.shift;
        for &k in self.turf.iter().chain(&self.molten) { let (x, z) = (k as usize & (self.n - 1), k as usize >> s); add(x / T + z / T * self.tn, 5) }
    }

    pub fn look(&mut self) {
        let drop = U as i64;
        let air = |f: &Vec<i32>| (f.iter().map(|v| *v as i64).sum::<i64>() / (U * AF) as i64) as i32;
        self.stat = [
            self.tick as i32, (self.clock() % DAY) as i32, self.sun(), self.wind[0], self.wind[1],
            (self.sums[0] / drop) as i32, (self.sums[1] / drop) as i32, ((self.sums[3] + self.held) / drop) as i32,
            air(&self.vap), air(&self.cloud), (self.sums[2] / drop) as i32, self.trees.len() as i32,
            self.rain.iter().filter(|r| **r > 0).count() as i32, (self.burning.len() + self.turf.len()) as i32, self.molten.len() as i32, self.parts.len() as i32,
            self.busy as i32, self.quake, self.storm, self.erupt, self.bricks.len() as i32, self.pools.len() as i32,
            self.start[0], self.start[1], self.start[2], self.charge, self.count[0], self.count[1], self.count[2], self.beasts.len() as i32, self.n as i32, 0,
        ];
    }

    /// Copy changed blocks and voxels, nearest to the viewer first, within a budget.
    /// Returns the number of blocks. The number of tiles follows in `hit[7]`.
    pub fn gather(&mut self, most_blocks: usize, most_tiles: usize, fx: i32, fz: i32) -> i32 {
        let (bn, n, tn) = (self.bn, self.n, self.tn);
        let mut due = std::mem::take(&mut self.list);
        due.clear();
        for b in 0..bn * bn { if self.dirty[b] != 0 { due.push(b as u32) } }
        if due.len() > most_blocks {
            // Half the budget goes to what is nearest and half to what waited longest.
            let far = |b: u32| { let (x, z) = ((b as usize % bn * B) as i32 + 16 - fx, (b as usize / bn * B) as i32 + 16 - fz); x * x + z * z };
            let near = (most_blocks * 3 / 4).max(1);
            due.select_nth_unstable_by_key(near - 1, |b| far(*b));
            let mut rest = due.split_off(near);
            rest.sort_unstable();
            let from = rest.partition_point(|b| (*b as usize) < self.sent);
            let m = rest.len();
            for i in 0..(most_blocks - near).min(m) { let b = rest[(from + i) % m]; due.push(b); self.sent = b as usize + 1 }
        }
        self.pack.clear();
        for &b in &due {
            let b = b as usize;
            let (bx, bz) = (b % bn * B, b / bn * B);
            if self.dirty[b] & 1 != 0 {
                let s = self.tn;
                for z in 0..5 { for x in 0..5 {
                    // One extra row and column on the near sides share an edge with this block.
                    let (p, q) = ((bx / T + x) as i32 - 1, (bz / T + z) as i32 - 1);
                    if p >= 0 && q >= 0 { let t = p as usize + q as usize * s; if self.roof_old[t] == 0 { self.roof_old[t] = 1; self.roofs.push(t as u32) } }
                } }
            }
            self.pack.extend_from_slice(&(b as u32).to_le_bytes());
            self.pack.extend_from_slice(&(self.dirty[b] as u32).to_le_bytes());
            self.dirty[b] = 0;
            let start = self.pack.len();
            self.pack.resize(start + B * B * 16, 0);
            let mut roads = [0_u8; B * B];
            for z in 0..B { for x in 0..B { roads[x + z * B] = self.road(bx + x + (bz + z) * n); } }
            let (ha, rest) = self.pack[start..].split_at_mut(B * B * 8);
            let (hb, hc) = rest.split_at_mut(B * B * 4);
            for z in 0..B {
                let k = bx + (bz + z) * n;
                let (r, s, w, qx, qz) = (&self.rock[k..k + B], &self.soil[k..k + B], &self.wat[k..k + B], &self.qx[k..k + B], &self.qz[k..k + B]);
                for (x, o) in ha[z * B * 8..(z + 1) * B * 8].chunks_exact_mut(8).enumerate() {
                    let g = r[x] + s[x];
                    o[..2].copy_from_slice(&g.to_le_bytes()); o[2..4].copy_from_slice(&w[x].to_le_bytes());
                    o[4..6].copy_from_slice(&qx[x].to_le_bytes()); o[6..8].copy_from_slice(&qz[x].to_le_bytes());
                }
                let (sand, ash, damp, grass) = (&self.sand[k..k + B], &self.ash[k..k + B], &self.damp[k..k + B], &self.grass[k..k + B]);
                for (x, o) in hb[z * B * 4..(z + 1) * B * 4].chunks_exact_mut(4).enumerate() {
                    // The first channel is sand, with thin cover over rock counted down to zero.
                    o[0] = sand[x]; o[1] = (roads[x + z * B] << 4) | (ash[x] >> 4);
                    o[2] = if s[x] < 48 { 0 } else { 40 + (damp[x] as i32 * 215 / (s[x] as i32 / 2).min(480)).clamp(0, 215) as u8 };
                    o[3] = grass[x];
                }
                let (snow, foam, lava, flame) = (&self.snow[k..k + B], &self.foam[k..k + B], &self.lava[k..k + B], &self.flame[k..k + B]);
                for (x, o) in hc[z * B * 4..(z + 1) * B * 4].chunks_exact_mut(4).enumerate() { o[0] = (snow[x] / 2).min(255) as u8; o[1] = foam[x]; o[2] = (lava[x] / 4).min(255) as u8; o[3] = flame[x] }
            }
        }
        let blocks = due.len();
        self.list = due;
        // Voxels, nearest first when there are too many for one picture.
        let far = |t: u32| { let t = t as usize % (tn * tn); let (x, z) = ((t % tn * T) as i32 - fx, (t / tn * T) as i32 - fz); x * x + z * z };
        if self.tiles.len() > most_tiles { self.tiles.select_nth_unstable_by_key(most_tiles, |t| far(*t)); }
        let count = self.tiles.len().min(most_tiles);
        for i in 0..count {
            let t = self.tiles[i] as usize;
            self.tile_dirty[t] = 0;
            let b = self.at[t];
            self.pack.extend_from_slice(&(t as u32).to_le_bytes());
            self.pack.extend_from_slice(&b.to_le_bytes());
            self.pack.extend_from_slice(&self.bricks[b as usize]);
        }
        self.tiles.drain(..count);
        self.hit[7] = count as i32;
        let list = std::mem::take(&mut self.roofs);
        for &t in &list { self.roof_old[t as usize] = 0; self.raise(t as usize) }
        // Each level above holds the highest of four below it, so a ray can cross open
        // air in one step.
        if !list.is_empty() {
            let (mut from, mut s) = (0, tn * 2);
            while s > 8 {
                let (low, high) = self.roof.split_at_mut(from + s * s);
                let low = &low[from..];
                let h = s / 2;
                for z in 0..h { let (a, b) = (&low[z * 2 * s..][..s], &low[(z * 2 + 1) * s..][..s]); for x in 0..h { high[x + z * h] = a[x * 2].max(a[x * 2 + 1]).max(b[x * 2]).max(b[x * 2 + 1]) } }
                from += s * s; s = h;
            }
        }
        blocks as i32
    }
}
