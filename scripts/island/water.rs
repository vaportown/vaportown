// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Open water. Each pair of neighboring columns is joined by a pipe. A difference in
// level speeds the pipe up, so water overshoots, and that is a wave. Blocks whose water
// has come to rest fall asleep and cost nothing.
use super::*;

#[inline(always)]
fn face(la: i32, lb: i32, wa: i32, wb: i32, q: i32) -> i32 {
    let d = la - lb;
    let deep = (wa.max(wb) >> 5).min(78);
    let mut v = q + ((d * (12 + deep)) >> 4);
    v -= (v >> 6) + (v > 0) as i32;
    // Never promise more than the giving side holds.
    v = v.min(wa * 16).max(-wb * 16).clamp(-4000, 4000);
    // A film clings to dry ground until it is deep enough to run.
    let give = if v > 0 { wa } else { wb };
    // The deep sea averages out ripples below a sixth of a voxel. The
    // finer threshold remains at shallows where the shoreline can change.
    let deep_calm = (wa > 8 * U) & (wb > 8 * U) & (d.abs() < 16) & (v.abs() < 480);
    let tolerance = if la > (SEA + 2) * U && lb > (SEA + 2) * U { 4 } else { 7 };
    let cling = ((wb == 0) & (d < 20)) | ((wa == 0) & (d > -20)) | (give < 12)
        | ((d.abs() < tolerance) & (v.abs() < 220)) | deep_calm;
    if cling { 0 } else { v }
}

impl W {
    pub fn tide(&mut self) {
        let (n, bn) = (self.n, self.bn);
        // Work on every awake block and any neighbor its water could reach.
        self.near.fill(0);
        let mut list = std::mem::take(&mut self.list);
        list.clear();
        for b in 0..bn * bn {
            if self.awake[b] == 0 { continue }
            let (x, z) = (b % bn, b / bn);
            if self.near[b] == 0 { self.near[b] = 1; list.push(b as u32) }
            // A wet edge only wakes the adjacent block when its connecting
            // pipes carry momentum or can start moving on this pass.
            let k = x * B + z * B * n;
            let level = |i: usize| self.rock[i] as i32 + self.soil[i] as i32 + self.wat[i] as i32;
            let mut cross = |other: usize, base: usize, step: usize, delta: usize, flux: &[i16]| {
                if self.near[other] != 0 || self.awake[other] > 0 { return }
                let starts = (0..B).any(|i| {
                    let a = base + i * step;
                    let b = a + delta;
                    let (wa, wb) = (self.wat[a] as i32, self.wat[b] as i32);
                    flux[a] != 0 || ((wa > 0 || wb > 0) && face(level(a), level(b), wa, wb, 0) != 0)
                });
                if starts { self.near[other] = 1; list.push(other as u32) }
            };
            if x > 0 { cross(b - 1, k - 1, n, 1, &self.qx) }
            if x + 1 < bn { cross(b + 1, k + B - 1, n, 1, &self.qx) }
            if z > 0 { cross(b - bn, k - n, 1, n, &self.qz) }
            if z + 1 < bn { cross(b + bn, k + (B - 1) * n, 1, n, &self.qz) }
        }
        list.sort_unstable();
        self.busy = list.len() as u32;
        for &b in &list {
            let b = b as usize;
            let (bx, bz) = (b % bn, b / bn);
            let east = bx + 1 < bn && self.near[b + 1] != 0;
            let south = bz + 1 < bn && self.near[b + bn] != 0;
            let rim = bx == 0 || bz == 0 || bx + 1 == bn || bz + 1 == bn;
            let mut most = 0i32;
            let mut line = [[0i32; B + 1]; 2];
            let mut deep = [[0i32; B + 1]; 2];
            let read = |w: &W, z: usize, line: &mut [i32; B + 1], deep: &mut [i32; B + 1]| {
                let k = bx * B + z * n;
                let m = if bx + 1 < bn { B + 1 } else { B };
                let (r, s, t) = (&w.rock[k..k + m], &w.soil[k..k + m], &w.wat[k..k + m]);
                for x in 0..m { deep[x] = t[x] as i32; line[x] = r[x] as i32 + s[x] as i32 + t[x] as i32 }
            };
            read(self, bz * B, &mut line[0], &mut deep[0]);
            for z in 0..B {
                let k = bx * B + (bz * B + z) * n;
                let below = bz * B + z + 1 < n && (z + 1 < B || south);
                if bz * B + z + 1 < n { read(self, bz * B + z + 1, &mut line[1], &mut deep[1]) }
                let (a, b2) = line.split_at(1);
                let (c, d) = deep.split_at(1);
                let (la, lb, wa, wb) = (&a[0], &b2[0], &c[0], &d[0]);
                // Most rows of a waking block are dry, and a dry row moves nothing.
                if wa.iter().chain(wb).fold(0, |a, w| a | w) == 0 {
                    self.qx[k..k + B].fill(0); self.qz[k..k + B].fill(0);
                    line.swap(0, 1); deep.swap(0, 1);
                    continue;
                }
                let qx = &mut self.qx[k..k + B];
                for x in 0..B {
                    let v = face(la[x], la[x + 1], wa[x], wa[x + 1], qx[x] as i32);
                    qx[x] = v as i16; most = most.max(v.abs());
                }
                if !east { qx[B - 1] = 0 }
                let qz = &mut self.qz[k..k + B];
                if below { for x in 0..B {
                    let v = face(la[x], lb[x], wa[x], wb[x], qz[x] as i32);
                    qz[x] = v as i16; most = most.max(v.abs());
                } } else { qz.fill(0) }
                if rim { for x in 0..B { qx[x] -= qx[x] / 5; qz[x] -= qz[x] / 5 } }
                line.swap(0, 1); deep.swap(0, 1);
            }
            if most > 0 { self.awake[b] = 3 } else if self.awake[b] > 0 { self.awake[b] -= 1 }
        }
        // How much of its promise each column can keep, in two-hundred-fifty-sixths.
        for &b in &list {
            let b = b as usize;
            for z in 0..B {
                let k = (b % bn) * B + (b / bn * B + z) * n;
                if self.wat[k..k + B].iter().fold(0, |a, w| a | w) == 0 { self.lim[k..k + B].fill(0); continue }
                let mut out = [0i32; B];
                for x in 0..B { out[x] = (self.qx[k + x].max(0) >> 4) as i32 + (self.qz[k + x].max(0) >> 4) as i32 }
                if k % n > 0 { let q = &self.qx[k - 1..k - 1 + B]; for x in 0..B { out[x] += (-q[x].min(0) >> 4) as i32 } }
                else { let q = &self.qx[k..k + B - 1]; for x in 1..B { out[x] += (-q[x - 1].min(0) >> 4) as i32 } }
                if k >= n { let q = &self.qz[k - n..k - n + B]; for x in 0..B { out[x] += (-q[x].min(0) >> 4) as i32 } }
                let (w, l) = (&self.wat[k..k + B], &mut self.lim[k..k + B]);
                for x in 0..B {
                    let keep = (w[x] as f32 * 256.0 / (out[x].max(1)) as f32) as i32;
                    l[x] = keep.min(256) as i16;
                }
            }
        }
        for &b in &list {
            let b = b as usize;
            let (mut changed, mut faded) = (false, false);
            for z in 0..B {
                let k = (b % bn) * B + (b / bn * B + z) * n;
                let or = |f: &[i16]| f.iter().fold(0, |a, v| a | v);
                let still = or(&self.qx[k..k + B]) | or(&self.qz[k..k + B]) | if k % n > 0 { self.qx[k - 1] } else { 0 } | if k >= n { or(&self.qz[k - n..k - n + B]) } else { 0 };
                if still == 0 && self.foam[k..k + B].iter().fold(0, |a, v| a | v) == 0 { continue }
                let mut gain = [0i32; B];
                let mut rush = [0i32; B];
                #[inline(always)]
                fn go(q: i16, give: i16, take: i16) -> i32 { let q = q as i32; if q > 0 { ((q >> 4) * give as i32) >> 8 } else { -(((-q >> 4) * take as i32) >> 8) } }
                let m = if k % n + B < n { B } else { B - 1 };
                { let (q, l) = (&self.qx[k..k + m], &self.lim[k..k + m]); let r = &self.lim[k + 1..k + 1 + m]; for x in 0..m { let f = go(q[x], l[x], r[x]); gain[x] -= f; rush[x] += f.abs() } }
                if k % n > 0 { let (q, l, r) = (&self.qx[k - 1..k - 1 + B], &self.lim[k - 1..k - 1 + B], &self.lim[k..k + B]); for x in 0..B { gain[x] += go(q[x], l[x], r[x]) } }
                else { for x in 1..B { gain[x] += go(self.qx[k + x - 1], self.lim[k + x - 1], self.lim[k + x]) } }
                if k + n < n * n { let (q, l, r) = (&self.qz[k..k + B], &self.lim[k..k + B], &self.lim[k + n..k + n + B]); for x in 0..B { let f = go(q[x], l[x], r[x]); gain[x] -= f; rush[x] += f.abs() } }
                if k >= n { let (q, l, r) = (&self.qz[k - n..k - n + B], &self.lim[k - n..k - n + B], &self.lim[k..k + B]); for x in 0..B { gain[x] += go(q[x], l[x], r[x]) } }
                let (mut any, mut fade, mut high) = (0, 0, 0);
                let (w, f) = (&mut self.wat[k..k + B], &mut self.foam[k..k + B]);
                for x in 0..B {
                    w[x] += gain[x] as i16;
                    any |= gain[x];
                    // Foam is a picture of breaking water. It has no effect on the flow.
                    let deep = w[x] as i32;
                    let froth = if deep == 0 { 0 } else { (gain[x].abs() * 5 + if deep < 260 { rush[x] * 3 / 2 } else { 0 } - 50).clamp(0, 255) };
                    let old = f[x] as i32;
                    high = high.max(deep);
                    f[x] = old.max(froth).min(old + 20).sub_floor(if froth < old { 4 } else { 0 });
                    fade |= f[x] as i32 ^ old;
                }
                changed |= any != 0;
                faded |= fade != 0;
                // A deep shaft can draw in more than one column may hold.
                if high > TOP { for j in k..k + B { let m = self.wat[j] as i32 - TOP; if m > 0 { self.wat[j] -= m as i16; self.breathe(j, m) } } }
            }
            // A receiving block may have no moving pipes of its own yet.
            // Keep it awake until its new depth propagates and foam fades.
            if changed || faded { self.awake[b] = self.awake[b].max(2) }
            if changed { self.dirty[b] |= 5 } else if faded { self.dirty[b] |= 4 }
        }
        self.scour(&list);
        self.list = list;
        // Springs draw on the sea, and its level falls to match in `seasons`. They slow as it
        // falls and stop at 64 units down, so ponds inland cannot drain it.
        let full = (64 + self.store / self.ocean.max(1)).clamp(0, 64) as i32;
        for i in 0..self.springs.len() {
            let (k, n) = self.springs[i];
            let n = n * full / 64;
            self.store -= n as i64;
            self.pour(k as usize, n);
        }
    }

    // Fast shallow water carries loose ground downstream. Roots hold it.
    fn scour(&mut self, list: &[u32]) {
        let n = self.n;
        for &b in list {
            if !self.odds(4) { continue }
            let b = b as usize;
            for _ in 0..4 {
                let (x, z) = ((b % self.bn * B) as i32 + self.below(32), (b / self.bn * B) as i32 + self.below(32));
                let k = self.k(x, z);
                let w = self.wat[k] as i32;
                if !(12..=4 * U).contains(&w) || self.soil[k] < 24 { continue }
                // Use the outgoing face. A negative east flux enters this
                // column, so westward erosion must check the other pipe.
                let east = if x + 1 < n as i32 { self.qx[k] as i32 } else { 0 };
                let west = if x > 0 { -(self.qx[k - 1] as i32) } else { 0 };
                let south = if z + 1 < n as i32 { self.qz[k] as i32 } else { 0 };
                let north = if z > 0 { -(self.qz[k - n] as i32) } else { 0 };
                let flow = east.max(west).max(south).max(north);
                let fast = flow * self.lim[k] as i32 / 256;
                if fast < 320 { continue }
                let j = if flow == east { k+1 } else if flow == west { k-1 } else if flow == south { k+n } else { k-n };
                if self.ground(j) > self.ground(k) { continue }
                let resist = 320 + self.grass[k] as i32 * 10 + self.root_hold(k) * 22
                    + (255 - self.sand[k] as i32) - self.pore(k) * 2;
                if fast <= resist { continue }
                self.carry_bed(k, j, (1 + (fast - resist) / 300).min(8));
            }
        }
    }

    // ---- water under a roof ------------------------------------------------
    // Cave voxels fall, spread and draw from any open water they touch.
    pub fn run_pools(&mut self) {
        if self.pools.is_empty() { return }
        let list = std::mem::take(&mut self.pools);
        let mut next: Vec<u32> = Vec::with_capacity(list.len());
        for &i in &list {
            let (x, y, z) = unkey(i);
            let m = self.vox(x, y, z);
            if !open(m) { continue }
            let mine = pool(m);
            let mut busy = false;
            // Fall first, then share with the sides.
            if mine > 0 {
                let under = self.vox(x, y - 1, z);
                if open(under) && pool(under) < U {
                    let t = (U - pool(under)).min(mine);
                    self.fill_pool(x, y - 1, z, pool(under) + t); self.fill_pool(x, y, z, mine - t);
                    next.push(key(x, y - 1, z)); next.push(i);
                    for (a, c) in D4 { if open(self.vox(x + a, y, z + c)) { next.push(key(x + a, y, z + c)) } }
                    continue;
                }
            }
            let mut mine = mine;
            for (a, c) in D4 {
                let (p, q) = (x + a, z + c);
                if !self.flat(p, q) { continue }
                let o = self.vox(p, y, q);
                if open(o) {
                    let e = pool(o);
                    if mine > e + 1 { let t = (mine - e) / 2; mine -= t; self.fill_pool(p, y, q, e + t); next.push(key(p, y, q)); busy = true }
                } else if o == 0 {
                    // Open water beside the mouth of a cave.
                    let k = self.k(p, q);
                    let (g, l) = (self.ground(k), self.level(k));
                    if g > y * U + U / 2 { continue }
                    let here = (l - y * U).clamp(0, U);
                    if self.wat[k] > 0 && here > mine + 4 {
                        let t = ((here - mine) / 2).min(self.wat[k] as i32);
                        self.wat[k] -= t as i16; mine += t; self.wet(k); busy = true;
                    } else if mine > here + 4 && l < y * U + U {
                        let t = (mine - here) / 2; mine -= t; self.pour(k, t); busy = true;
                    }
                }
            }
            if mine != pool(self.vox(x, y, z)) {
                self.fill_pool(x, y, z, mine);
                if open(self.vox(x, y + 1, z)) { next.push(key(x, y + 1, z)) }
                for (a, c) in D4 { if open(self.vox(x + a, y, z + c)) { next.push(key(x + a, y, z + c)) } }
            }
            // Keep watching water that touches the open air.
            if busy || self.odds(40) || D4.iter().any(|(a, c)| self.flat(x + a, z + c) && self.vox(x + a, y, z + c) == 0 && self.level(self.k(x + a, z + c)) < y * U + U) { next.push(i) }
        }
        if self.tick % 4 == 0 { self.siphon(&list) }
        // `siphon` may have asked for more.
        next.append(&mut self.pools);
        next.sort_unstable();
        next.dedup();
        self.pools = next;
    }
    fn fill_pool(&mut self, x: i32, y: i32, z: i32, n: i32) { self.put(x, y, z, if n > 0 { POOL + n as u8 } else { CAVE }) }

    // Pressure. A flooded passage links the open water at its mouths, and the highest
    // feeds the lowest. One passage is followed at a time, for a bounded number of steps.
    fn siphon(&mut self, list: &[u32]) {
        let first = list[self.below(list.len() as u32) as usize];
        let (x, y, z) = unkey(first);
        if pool(self.vox(x, y, z)) == 0 { return }
        let mut queue = vec![first];
        let mut done = std::collections::BTreeSet::new();
        done.insert(first);
        let (mut high, mut low, mut room): (Option<(i32, usize)>, Option<(i32, usize)>, Option<(i32, i32, i32, i32)>) = (None, None, None);
        let mut i = 0;
        while i < queue.len() && i < 6000 {
            let (x, y, z) = unkey(queue[i]); i += 1;
            let here = pool(self.vox(x, y, z));
            if here < U && room.is_none_or(|r| y * U + here < r.0) { room = Some((y * U + here, x, y, z)) }
            for (a, b, c) in [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, 1, 0), (0, -1, 0)] {
                let (p, q, r) = (x + a, y + b, z + c);
                if !self.inside(p, q, r) { continue }
                let m = self.vox(p, q, r);
                if open(m) {
                    if m == CAVE { if b >= 0 && room.is_none_or(|r| q * U < r.0) { room = Some((q * U, p, q, r)) } continue }
                    let j = key(p, q, r);
                    if done.insert(j) { queue.push(j) }
                } else if m == 0 {
                    let k = self.k(p, r);
                    let l = self.level(k);
                    if self.ground(k) > q * U + U / 2 { continue }
                    if self.wat[k] > 0 && l > q * U && high.is_none_or(|h| l > h.0) { high = Some((l, k)) }
                    if low.is_none_or(|h| l < h.0) { low = Some((l, k)) }
                }
            }
        }
        let Some((top, from)) = high else { return };
        if let Some((l, x, y, z)) = room {
            if top > l + 12 {
                let n = ((top - l) / 2).min(self.wat[from] as i32).min(U - pool(self.vox(x, y, z)));
                let now = pool(self.vox(x, y, z));
                if n > 0 { self.wat[from] -= n as i16; self.wet(from); self.fill_pool(x, y, z, now + n); self.pools.push(key(x, y, z)) }
                return;
            }
        }
        if let Some((l, to)) = low { if top > l + 12 { let n = ((top - l) / 4).min(self.wat[from] as i32).min(4 * U); self.wat[from] -= n as i16; self.wet(from); self.pour(to, n) } }
    }
}

trait Floor { fn sub_floor(self, n: i32) -> u8; }
impl Floor for i32 { #[inline(always)] fn sub_floor(self, n: i32) -> u8 { (self - n).max(0) as u8 } }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sleeping_blocks_receive_flux_from_any_side_and_foam_fades() {
        for (dx,dz) in D4 {
            let mut w = W::blank(1,8);
            let (x,z) = (96 + dx.min(0), 96 + dz.min(0));
            let k = w.k(x,z);
            let from = w.k(x-dx,z-dz);
            w.pour(from,10*U);
            let total = w.total();
            w.tide();
            assert!(w.wat[k] > 0 && w.awake[w.block_of(k)] > 0);
            assert_eq!(w.total(),total);
            w.foam[k] = 255;
            for _ in 0..180 { w.tide() }
            assert_eq!(w.foam[k],0);
            assert_eq!(w.total(),total);
        }
    }
}
