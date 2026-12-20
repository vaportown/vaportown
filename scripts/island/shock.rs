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
                let old = self.soil[k] as i32;
                self.soil[k] -= s0 as i16;
                self.stripped(k, old);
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
                self.rock[k] -= m as i16; self.bury(k, m, 0); self.ash[k] = 70;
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

}

// Track both constituents, even once a player covers fine soil with a dune.
// The low 23 bits store sand mass + 1 in 1/255ths of a height unit. Zero means
// the untouched initial mixture. TOP * 255 + 1 fits. The next byte measures
// transient pore pressure and the high bit remembers motion on the last pass.
const MASS: u32 = (1 << 23) - 1;
const MOVING: u32 = 1 << 31;
const SKIN: i32 = 2 * U;
const DIRECTIONS: [(i32, i32); 8] =
    [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)];

pub struct Grains {
    pub column: Vec<u32>,
    cursor: usize,
    pub loaded: i32,
    pub moved: i32,
    requests: Vec<Slide>,
}

impl Grains {
    pub fn new(nn: usize) -> Self {
        Self { column: vec![0; nn], cursor: 0, loaded: 0, moved: 0, requests: vec![] }
    }
}

struct Slide {
    from: usize,
    flows: [u8; 8],
    amount: i32,
    sand: i32,
    water: i32,
}

impl W {
    // The skin mixes readily. The rest mixes separately. Rounding the visible
    // fraction leaves the residual in the exact inventory, never in a sink.
    fn strata(&self, k: usize, depth: i32) -> (i32, i32) {
        let mass = self.grains.column[k] & MASS;
        let sand = self.sand[k] as i32;
        let total = if mass == 0 { depth * sand } else { mass as i32 - 1 };
        let skin = SKIN.min(depth);
        let top = (skin * sand).clamp(total - (depth - skin) * 255, total);
        (total, top)
    }

    fn layers(&mut self, k: usize, total: i32, top: i32) {
        let depth = (self.soil[k] as i32).min(SKIN);
        debug_assert!(total >= top && top >= 0 && top <= depth * 255);
        self.grains.column[k] = (self.grains.column[k] & !MASS) | (total + 1) as u32;
        self.sand[k] = ((top + depth / 2) / depth.max(1)) as u8;
    }

    pub fn bury(&mut self, k: usize, amount: i32, sand: i32) {
        self.deposit(k, amount, amount * sand);
    }

    fn deposit(&mut self, k: usize, amount: i32, sand: i32) {
        let depth = self.soil[k] as i32;
        let (total, top) = self.strata(k, depth);
        let visible = if amount >= SKIN {
            // Every deposit thicker than the skin is a homogeneous brush stroke.
            sand / amount * SKIN
        } else {
            let skin = SKIN.min(depth);
            sand + top * skin.min(SKIN - amount) / skin.max(1)
        };
        self.soil[k] += amount as i16;
        self.layers(k, total + sand, visible);
    }

    /// Remove material from the surface. The caller lowered the column first.
    pub fn stripped(&mut self, k: usize, old: i32) -> i32 {
        let left = self.soil[k] as i32;
        let (total, top) = self.strata(k, old);
        let skin = old.min(SKIN);
        let cut = old - left;
        let deep = old - skin;
        let take = |n: i32| ((total - top) as i64 * n as i64 / deep.max(1) as i64) as i32;
        let lost = if cut <= skin { top * cut / skin.max(1) } else { top + take(cut - skin) };
        let visible = top + take(deep.min(cut)) - lost;
        self.layers(k, total - lost, visible);
        if left == 0 { self.pressure(k, 0); self.grains.column[k] = 0 }
        lost
    }

    pub fn pore(&self, k: usize) -> i32 { ((self.grains.column[k] >> 23) & 255) as i32 }

    fn pressure(&mut self, k: usize, value: i32) {
        let last = self.pore(k);
        let load = value.clamp(0, 65);
        self.grains.column[k] = (self.grains.column[k] & (MASS | MOVING)) | (load as u32) << 23;
        self.grains.loaded += (load > 0) as i32 - (last > 0) as i32;
        if load > last && load / 8 > last / 8 { let b = self.block_of(k); self.loose[b] = 2 }
    }

    // Game calibration: sustained inflow into nearly full pores reduces effective
    // stress. Standing saturated ground can drain. Finer soil drains more slowly.
    pub fn infiltrate(&mut self, k: usize, inflow: i32, drain: bool) {
        let last = self.pore(k);
        if inflow <= 3 && last == 0 { return }
        let cap = self.cap(k);
        let fill = if cap < 12 { 0 } else { self.damp[k] as i32 * 100 / cap };
        let pulse = (fill - 75).clamp(0, 25) * inflow.min(24) / 24;
        let relief = if drain { 3 + self.sand[k] as i32 / 32 + last / 8 } else { 0 };
        self.pressure(k, if fill < 65 { 0 } else { last + pulse - relief });
    }

    /// Maximum still slope in height units per horizontal voxel. Partial wetting
    /// builds capillary bridges. Only excess pressure weakens saturated material.
    pub fn repose(&self, k: usize) -> i32 {
        let sand = self.sand[k] as i32;
        let sat = (self.damp[k] as i32 * 256 / self.cap(k).max(1)).clamp(0, 256);
        let capillary = sat * (256 - sat) * (24 + sand / 16) / 16384;
        let friction = (185 - sand * 100 / 255) * (100 - self.pore(k)) / 100;
        let roots = self.grass[k] as i32 / 2 + self.root_hold(k);
        let hold = friction + capillary + roots;
        let hold = if self.quake > 0 { hold * 2 / 3 } else { hold };
        if self.grains.column[k] & MOVING != 0 { hold * 9 / 10 } else { hold }
    }

    // Debiting water along with the moving bed avoids a saturated, unsupported
    // film at a retreating bank. Any excess at either end becomes open water.
    fn lift_bed(&mut self, k: usize, amount: i32) -> (i32, i32) {
        let old = self.soil[k] as i32;
        let water = self.damp[k] as i32 * amount / old;
        self.damp[k] -= water as i16;
        self.soil[k] -= amount as i16;
        let sand = self.stripped(k, old);
        self.finish_bed(k, amount);
        (sand, water)
    }

    fn lay_bed(&mut self, k: usize, amount: i32, sand: i32, water: i32) {
        self.deposit(k, amount, sand);
        self.damp[k] += water as i16;
        self.finish_bed(k, amount);
    }

    fn finish_bed(&mut self, k: usize, amount: i32) {
        if amount > 20 { self.smother(k) }
        self.squeeze(k);
        self.spill(k);
        let (x, z) = self.xz(k);
        self.lift(x, z);
        let b = self.block(x, z);
        self.loose[b] = 2;
        self.dirty[b] |= 3;
        if self.wat[k] > 0 { self.awake[b] = 12 }
        // Cutting a toe on a block boundary wakes the bank on the other side.
        if x & 31 == 0 && x > 0 { self.loose[b - 1] = 2 }
        if x & 31 == 31 && x + 1 < self.n as i32 { self.loose[b + 1] = 2 }
        if z & 31 == 0 && z > 0 { self.loose[b - self.bn] = 2 }
        if z & 31 == 31 && z + 1 < self.n as i32 { self.loose[b + self.bn] = 2 }
    }

    pub fn carry_bed(&mut self, k: usize, to: usize, amount: i32) {
        let moved = amount.min(self.soil[k] as i32).min(TOP - self.ground(to));
        if moved <= 0 { return }
        let (sand, water) = self.lift_bed(k, moved);
        self.lay_bed(to, moved, sand, water);
    }

    /// Request downhill flux from one snapshot. Limit each donor to one voxel
    /// and divide each receiver's headroom among its eight possible suppliers.
    fn slope(&self, k: usize, x: i32, z: i32) -> Option<Slide> {
        let supply = (self.soil[k] as i32).min(U);
        if supply <= 0 { return None }
        let g = self.ground(k);
        // The interior of most active blocks is settled. Reject whole
        // neighborhoods below even the weakest possible friction bound.
        if x > 0 && z > 0 && x + 1 < self.n as i32 && z + 1 < self.n as i32 {
            let n = self.n;
            let lower = |p| self.ground(p - 1).min(self.ground(p)).min(self.ground(p + 1));
            let low = lower(k-n).min(lower(k+n)).min(self.ground(k-1)).min(self.ground(k+1));
            let base = (185 - self.sand[k] as i32 * 100 / 255) * (100 - self.pore(k)) / 100;
            if g - low <= base * (if self.quake == 0 { 9 } else { 5 }) / 10 { return None }
        }
        let mut drop = [0; 8];
        let mut high = 0;
        for (i, (a, c)) in DIRECTIONS.iter().enumerate() {
            if !self.flat(x + a, z + c) { continue }
            let j = self.k(x + a, z + c);
            let h = self.ground(j) + self.lava[j] as i32;
            drop[i] = g - h;
            high = high.max(drop[i]);
        }
        if high < 16 { return None }
        let hold = self.repose(k);
        if high <= hold { return None }
        let mut sum = 0;
        for (i, v) in drop.iter_mut().enumerate() {
            let threshold = if i % 2 == 0 { hold } else { (hold * 362 + 128) >> 8 };
            let room = ((TOP - g + *v) / 8).max(0);
            *v = ((*v - threshold + 15) / 16).clamp(0, room);
            sum += *v;
        }
        if sum == 0 { return None }
        let amount = supply.min(sum);
        let mut flows = [0; 8];
        let mut prefix = 0;
        for (i, v) in drop.into_iter().enumerate() {
            flows[i] = (((prefix + v) * amount / sum) - (prefix * amount / sum)) as u8;
            prefix += v;
        }
        Some(Slide { from: k, flows, amount, sand: 0, water: 0 })
    }

    pub fn slide(&mut self) {
        let mut requests = std::mem::take(&mut self.grains.requests);
        requests.clear();
        self.grains.moved = 0;
        // Bound work after an earthquake. All blocks of an ordinary brush stroke
        // use the same simultaneous pass, even when it crosses a block boundary.
        let mut budget = 20;
        for _ in 0..self.loose.len() {
            let b = self.grains.cursor;
            self.grains.cursor = (b + 1) % self.loose.len();
            if self.loose[b] == 0 { continue }
            self.loose[b] -= 1;
            let (bx, bz) = (b % self.bn * B, b / self.bn * B);
            for z in bz..bz + B { for x in bx..bx + B {
                let k = x + z * self.n;
                if let Some(request) = self.slope(k, x as i32, z as i32) {
                    requests.push(request);
                    self.grains.column[k] |= MOVING;
                } else { self.grains.column[k] &= !MOVING }
            } }
            budget -= 1;
            if budget == 0 { break }
        }
        for r in &mut requests {
            (r.sand, r.water) = self.lift_bed(r.from, r.amount);
            self.grains.moved += r.amount;
        }
        for r in &requests {
            let (x, z) = self.xz(r.from);
            let mut prefix = 0;
            for (i, &v) in r.flows.iter().enumerate() {
                if v == 0 { continue }
                let (a, c) = DIRECTIONS[i];
                let to = self.k(x + a, z + c);
                let n = v as i32;
                let portion = |q: i32| (prefix + n) * q / r.amount - prefix * q / r.amount;
                self.lay_bed(to, n, portion(r.sand), portion(r.water));
                prefix += n;
            }
        }
        self.grains.requests = requests;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stock(w: &W) -> (i64, i64, i64) {
        let mut bulk = 0;
        let mut sand = 0;
        for k in 0..w.soil.len() {
            let n = w.soil[k] as i32;
            let (mass, top) = w.strata(k, n);
            assert!((0..=n*255).contains(&mass));
            assert!((0..=n.min(SKIN)*255).contains(&top));
            assert!((0..=(n-SKIN).max(0)*255).contains(&(mass-top)));
            bulk += n as i64;
            sand += mass as i64;
        }
        (bulk, sand, w.total())
    }

    #[test]
    fn independent_solids_survive_mixing_wind_flow_and_landslides() {
        let mut w = W::blank(97, 8);
        let a = w.k(31, 32);
        w.bury(a, 6 * U, 0);
        w.bury(a, 2 * U, 255);
        w.damp[a] = 280;
        let before = stock(&w);
        w.carry_bed(a, a + 1, 2*U);
        assert_eq!((w.sand[a], w.sand[a + 1]), (0, 255));
        assert_eq!(stock(&w), before);
        for _ in 0..5000 {
            let k = w.below(512) as usize;
            let n = w.below(100);
            let sand = w.below(256);
            w.bury(k, n, sand);
            w.damp[k] = w.cap(k) as i16;
            w.moved(k);
        }
        let start = stock(&w);
        for i in 0..8000 {
            let (a,b,m) = (w.below(512) as usize, w.below(512) as usize, w.below(999));
            w.carry_bed(a,b,m.min(U));
            if i % 100 == 0 { w.slide() }
        }
        assert_eq!(stock(&w), start);
        assert!(w.soil.iter().all(|s| *s >= 0));
        assert!(w.damp.iter().enumerate().all(|(k,d)| (0..=w.cap(k)).contains(&(*d as i32))));
    }

    #[test]
    fn saturation_alone_is_different_from_excess_pressure() {
        let mut w = W::blank(12,8);
        let k = w.k(80,90);
        w.bury(k, 6 * U, 255);
        let dry = w.repose(k);
        w.damp[k] = w.cap(k) as i16 / 2;
        let damp = w.repose(k);
        assert!(damp > dry);
        w.damp[k] *= 2;
        assert_eq!(w.repose(k), dry);
        for _ in 0..3 { w.infiltrate(k, 16, false); }
        assert!(w.repose(k) < dry && w.pore(k) > 0);
        assert_eq!(w.grains.loaded,1);
        for _ in 0..20 { w.infiltrate(k, 0, true); }
        assert_eq!(w.repose(k), dry);
        assert_eq!(w.grains.loaded,0);
    }

    #[test]
    fn identical_piles_settle_differently_with_moisture_but_not_translation() {
        let settle = |offset: i32, wet: bool| {
            let mut w = W::blank(9,8);
            let (x,z) = (128+offset,128-offset);
            for _ in 0..6 { w.command(1,x,1,z,8); }
            if wet { for k in 0..w.soil.len() { w.damp[k] = (w.cap(k)/2) as i16; } }
            let start = stock(&w);
            for _ in 0..260 { w.slide(); }
            assert_eq!(stock(&w), start);
            let mut profile = vec![];
            for c in -32..=32 { for a in -32..=32 { profile.push(w.soil[w.k(x+a,z+c)]) } }
            profile
        };
        let dry = settle(0,false);
        let wet = settle(0,true);
        assert_eq!(&dry[..],&settle(5,false)[..]);
        assert!(wet.iter().max() > dry.iter().max());
    }
}
