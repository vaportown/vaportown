// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The land is drawn once: warped noise for the coast and the ranges, then rain that
// cuts valleys, then rivers and lakes wherever that rain would collect. Distances are
// in the voxels of a 2,048 wide world, so smaller worlds are the same place made small.
use super::*;

pub fn hash(x: i32, z: i32, s: u32) -> u32 {
    let mut h = (x as u32).wrapping_mul(0x9E37_79B1) ^ (z as u32).wrapping_mul(0x85EB_CA77) ^ s.wrapping_mul(0xC2B2_AE3D);
    h = (h ^ h >> 15).wrapping_mul(0x2C1B_3C6D);
    h = (h ^ h >> 12).wrapping_mul(0x297A_2D39);
    h ^ h >> 15
}
pub fn root(v: i32) -> i32 { (v.max(0) as f64).sqrt() as i32 }

const G: [(f32, f32); 8] = [(1.0, 0.0), (0.7071, 0.7071), (0.0, 1.0), (-0.7071, 0.7071), (-1.0, 0.0), (-0.7071, -0.7071), (0.0, -1.0), (0.7071, -0.7071)];
/// Gradient noise between about -1 and 1.
pub fn noise(x: f32, z: f32, s: u32) -> f32 {
    let (i, j) = (x.floor(), z.floor());
    let (a, b) = (x - i, z - j);
    let (i, j) = (i as i32, j as i32);
    let g = |p: i32, q: i32| { let v = G[(hash(i + p, j + q, s) >> 9) as usize & 7]; v.0 * (a - p as f32) + v.1 * (b - q as f32) };
    let f = |t: f32| t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    let (u, v) = (f(a), f(b));
    let (p, q) = (g(0, 0), g(0, 1));
    let (p, q) = (p + (g(1, 0) - p) * u, q + (g(1, 1) - q) * u);
    (p + (q - p) * v) * 1.6
}
pub fn fbm(x: f32, z: f32, period: f32, octaves: u32, s: u32) -> f32 {
    let (mut f, mut a, mut sum, mut top) = (1.0 / period, 1.0, 0.0, 0.0);
    for o in 0..octaves { sum += noise(x * f, z * f, s + o) * a; top += a; a *= 0.5; f *= 2.03 }
    sum / top
}
/// Ridges that sharpen where they are already high.
fn ridged(x: f32, z: f32, period: f32, octaves: u32, s: u32) -> f32 {
    let (mut f, mut a, mut sum, mut top, mut w) = (1.0 / period, 1.0, 0.0, 0.0, 1.0f32);
    for o in 0..octaves {
        let v = 1.0 - noise(x * f, z * f, s + o).abs();
        let v = v * v * w;
        w = (v * 1.7).clamp(0.0, 1.0);
        sum += v * a; top += a; a *= 0.48; f *= 2.07;
    }
    sum / top
}
fn step(a: f32, b: f32, v: f32) -> f32 { let t = ((v - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
fn near(x: f32, z: f32, a: (f32, f32), b: (f32, f32)) -> (f32, f32) {
    let (dx, dz) = (b.0 - a.0, b.1 - a.1);
    let t = (((x - a.0) * dx + (z - a.1) * dz) / (dx * dx + dz * dz)).clamp(0.0, 1.0);
    let (p, q) = (x - a.0 - dx * t, z - a.1 - dz * t);
    ((p * p + q * q).sqrt(), t)
}

pub struct Draft { h: Vec<f32>, sand: Vec<f32> }

impl W {
    pub fn land(&mut self, s: u32) {
        let half = self.n / 2;
        let scale = 2048.0 / half as f32;
        let mut d = draft(half, scale, s);
        erode(&mut d.h, half, s);
        // A little roughness keeps rivers from crossing flat ground in straight lines.
        let rough: Vec<f32> = (0..half * half).map(|k| d.h[k] + noise((k % half) as f32 / 9.0, (k / half) as f32 / 9.0, s + 90) * 0.7 + noise((k % half) as f32 / 3.1, (k / half) as f32 / 3.1, s + 91) * 0.35).collect();
        let (fall, flow, mut lake) = drain(&rough, half);
        for k in 0..half * half { if lake[k] < d.h[k] + 0.5 { lake[k] = 0.0 } }
        self.carve(&mut d, half, &fall, &flow, &lake);
        self.lay(&d, half, s, &lake);
        self.plants(s);
        self.weather();
        for b in 0..self.bn * self.bn { self.open_sea(b); }
        self.populate();
        self.ext = self.total();
    }

    // Cut a channel where enough rain collects, and find where each river begins.
    fn carve(&mut self, d: &mut Draft, n: usize, fall: &[u32], flow: &[f32], lake: &[f32]) {
        let sea = SEA as f32;
        let least = (n * n) as f32 / 1100.0;
        let mut fed = vec![false; n * n];
        for k in 0..n * n { if flow[k] > least && fall[k] != k as u32 && d.h[k] > sea { fed[fall[k] as usize] = true } }
        let before = d.h.clone();
        for k in 0..n * n {
            if flow[k] <= least || before[k] < sea - 1.0 || lake[k] > 0.0 { continue }
            let size = (flow[k] / least).sqrt();
            let (wide, deep) = ((1.1 + size * 0.75).min(4.6), (1.5 + size * 0.75).min(4.5));
            let r = wide as i32 + 3;
            let (x, z) = ((k % n) as i32, (k / n) as i32);
            for c in -r..=r { for a in -r..=r {
                let (p, q) = (x + a, z + c);
                if p < 0 || q < 0 || p >= n as i32 || q >= n as i32 { continue }
                let j = p as usize + q as usize * n;
                let far = ((a * a + c * c) as f32).sqrt();
                let bed = before[k] - deep * (1.0 - step(wide * 0.35, wide + 1.0, far)) + ((far - wide).max(0.0) * 1.1);
                if bed < d.h[j] { d.h[j] = bed; if far < wide * 0.8 { d.sand[j] = d.sand[j].max(0.5) } }
            } }
            if !fed[k] && before[k] > sea + 10.0 && self.springs.len() < 40 {
                let k = self.k(x * 2 + 1, z * 2 + 1);
                self.springs.push((k as u32, 170));
            }
        }
    }

    fn lay(&mut self, d: &Draft, half: usize, s: u32, lake: &[f32]) {
        let n = self.n;
        let scale = 2048.0 / n as f32;
        let u = U as f32;
        // Quadratic B-splines keep slopes smooth when the half size draft is enlarged.
        let spline = |f: &[f32], x: usize, z: usize| {
            let (a, b) = (x as f32 * 0.5 + 0.25, z as f32 * 0.5 + 0.25);
            let (i, j) = (a.floor(), b.floor());
            let w = |t: f32| [0.5 * (1.0 - t) * (1.0 - t), 0.5 + t * (1.0 - t), 0.5 * t * t];
            let (p, q) = (w(a - i), w(b - j));
            let mut sum = 0.0;
            for c in 0..3 { for e in 0..3 {
                let (x, z) = ((i as i32 + e as i32 - 1).clamp(0, half as i32 - 1), (j as i32 + c as i32 - 1).clamp(0, half as i32 - 1));
                sum += f[x as usize + z as usize * half] * p[e] * q[c];
            } }
            sum
        };
        let mut smooth = vec![0f32; n * n];
        for z in 0..n { for x in 0..n { smooth[x + z * n] = spline(&d.h, x, z) } }
        for z in 0..n { for x in 0..n {
            let k = x + z * n;
            let (a, b) = (x as f32 * scale, z as f32 * scale);
            let h0 = smooth[k];
            let (e, f) = (smooth[if x + 2 < n { k + 2 } else { k }] - smooth[if x > 1 { k - 2 } else { k }], smooth[if z + 2 < n { k + 2 * n } else { k }] - smooth[if z > 1 { k - 2 * n } else { k }]);
            let steep = (e * e + f * f).sqrt() * 0.25;
            let sandy = d.sand[(x / 2) + (z / 2) * half];
            let crag = step(0.55, 1.25, steep);
            let mut h = h0;
            // Broken rock on steep ground and gentle bumps everywhere else.
            let px = (x as f32, z as f32);
            h += (ridged(px.0, px.1, 26.0, 3, s + 300) - 0.45) * 5.5 * crag;
            h += noise(px.0 / 11.0, px.1 / 11.0, s + 310) * 0.35 * (1.0 - sandy);
            let over = h - SEA as f32;
            if sandy > 0.6 && over > 5.0 {
                // Dunes lean away from the wind.
                let w = noise(a / 210.0, b / 210.0, s + 320) * 1.6 + noise(a / 70.0, b / 70.0, s + 321) * 0.5;
                let p = (a * 0.8 + b * 0.35) / 58.0 + w;
                let p = p - p.floor();
                let dune = if p < 0.72 { step(0.0, 0.72, p) } else { 1.0 - step(0.72, 1.0, p) };
                h += dune * 8.0 * step(5.0, 16.0, over) * step(0.6, 0.95, sandy) * (0.55 + 0.45 * noise(a / 160.0, b / 160.0, s + 322));
            }
            let h = h.clamp(5.0, 244.0);
            let deep = 9.0 + noise(a / 90.0, b / 90.0, s + 330) * 4.0;
            let cover = if sandy > 0.5 { deep + 8.0 * step(0.6, 1.0, sandy) } else { deep * (1.0 - step(0.75, 1.5, steep)) * (1.0 - 0.75 * step(168.0, 205.0, h)) };
            let cover = cover.min(h - 3.0).max(0.0);
            self.rock[k] = ((h - cover) * u) as i16;
            self.soil[k] = (cover * u) as i16;
            let shore = 1.0 - step(0.8, 3.6, h - SEA as f32 + noise(a / 30.0, b / 30.0, s + 331) * 1.4);
            self.sand[k] = (sandy.max(shore) * 255.0) as u8;
            self.wild[k] = ((fbm(a, b, 300.0, 3, s + 340) * 1.7 + 0.5).clamp(0.0, 1.0) * 255.0) as u8;
            let g = self.ground(k);
            let pond = lake[(x / 2) + (z / 2) * half];
            let top = if g < SEA * U && h0 < SEA as f32 + 0.5 { SEA * U } else if pond > 0.0 { (pond * u) as i32 } else { 0 };
            if top > g { self.wat[k] = (top - g) as i16 }
            let wet = if top > g { 1.0 } else { 0.62 - 0.45 * step(0.6, 0.9, sandy) + 0.2 * (1.0 - step(0.0, 20.0, h - SEA as f32)) };
            self.damp[k] = (self.cap(k) as f32 * wet) as i16;
            if (a - 1560.0).abs().max((b - 780.0).abs()) > 260.0 && h > 178.0 + noise(a / 60.0, b / 60.0, s + 350) * 16.0 + 26.0 * crag { self.snow[k] = (90.0 + (h - 178.0).max(0.0) * 4.0).min(300.0) as i16 }
        } }
    }

    fn weather(&mut self) {
        let (bn, n) = (self.bn, self.n);
        for bz in 0..bn { for bx in 0..bn {
            self.level_floor(bx + bz * bn);
            let at = (bx * B + B / 2) + (bz * B + B / 2) * n;
            // Start only where water may run. The rest of the world begins asleep.
            let mut run = false;
            for z in 0..B { for x in 0..B { let k = at - B / 2 - B / 2 * n + x + z * n; run |= self.wat[k] > 0 && self.level(k) > SEA * U + 8 } }
            if run { self.awake[bx + bz * bn] = 12 }
        } }
        self.vent = [(1560 * n / 2048) as i32, (780 * n / 2048) as i32];
        self.fronts(0, 1);
        for b in 0..bn * bn { self.tally(b) }
        self.sums = self.part;
        for (i, v) in self.vap.iter_mut().enumerate() { if self.shut[i] != 0 { continue } *v = self::air::sat(0, (i / (bn * bn)) as i32, false) / 256 * self.front[i % (bn * bn)] * 8 / 10 }
        for t in 0..bn * bn { for y in 4..8 { let (x, z) = (t % bn, t / bn); if self.front[x + z * bn] < 250 && self.shut[t + y * bn * bn] == 0 { self.cloud[t + y * bn * bn] = 26_000 + (noise(x as f32 / 2.3, z as f32 / 2.3, 6) * 20_000.0) as i32 } } }
    }
}

fn draft(n: usize, scale: f32, s: u32) -> Draft {
    let mut d = Draft { h: vec![0.0; n * n], sand: vec![0.0; n * n] };
    for j in 0..n { for i in 0..n {
        let (x, z) = (i as f32 * scale, j as f32 * scale);
        let (wx, wz) = (x + fbm(x, z, 520.0, 4, s + 1) * 130.0, z + fbm(x, z, 520.0, 4, s + 11) * 130.0);
        // One large island with a wide bay to the south, and smaller ones around it.
        let (cx, cz) = ((wx - 1010.0) / 740.0, (wz - 960.0) / 640.0);
        let mut c = 1.0 - (cx * cx + cz * cz).sqrt() + fbm(wx, wz, 560.0, 5, s + 21) * 0.62;
        let (bay, _) = near(wx, wz, (1010.0, 1430.0), (1120.0, 2048.0));
        c -= (1.0 - step(40.0, 330.0, bay)) * 1.0;
        let isle = |x0: f32, z0: f32, r: f32| { let (a, b) = (wx - x0, wz - z0); 0.55 - (a * a + b * b).sqrt() / r };
        c = c.max(isle(1720.0, 1690.0, 320.0)).max(isle(330.0, 1700.0, 260.0)).max(isle(1740.0, 300.0, 240.0)).max(isle(1260.0, 1880.0, 110.0));
        let rim = x.min(z).min(2047.0 - x).min(2047.0 - z) + fbm(x, z, 300.0, 3, s + 23) * 90.0;
        c -= (1.0 - step(40.0, 190.0, rim)) * 1.2;
        let land = step(-0.02, 0.22, c);
        // Seafloor, beaches and rolling ground.
        let mut h = if c < 0.0 { SEA as f32 + (c * 74.0).max(-34.0) + (c * 14.0).max(-10.0) } else { SEA as f32 + c * 34.0 };
        h += (fbm(wx, wz, 230.0, 5, s + 31) * 15.0 + 5.0) * land;
        // The main range runs across the north, with a spur to the west.
        let (far, along) = near(wx, wz, (430.0, 700.0), (1330.0, 470.0));
        let (spur, _) = near(wx, wz, (760.0, 600.0), (560.0, 1120.0));
        let m = (1.0 - step(0.0, 330.0, far)).max(0.62 * (1.0 - step(0.0, 210.0, spur)));
        let peak = 0.80 + 0.2 * (1.0 - (along * 2.0 - 1.0).abs());
        h += m * m * peak * (36.0 + ridged(wx, wz, 420.0, 6, s + 41) * 132.0) * land;
        h += fbm(wx, wz, 74.0, 4, s + 35) * 6.0 * land;
        h += m * fbm(wx, wz, 100.0, 4, s + 51) * 22.0 * land;
        // A volcano with an open crater stands alone in the east.
        let (a, b) = (x - 1560.0 + noise(x / 90.0, z / 90.0, s + 61) * 16.0, z - 780.0 + noise(x / 90.0, z / 90.0, s + 62) * 16.0);
        let r = (a * a + b * b).sqrt();
        let cone = (1.0 - r / 300.0).max(0.0);
        h += cone * cone * 165.0 * (1.0 + 0.10 * ridged(x, z, 80.0, 3, s + 63));
        if r < 42.0 { h -= (42.0 - r) * 1.15 }
        // Dry country in the south east.
        let (a, b) = ((wx - 1500.0) / 300.0, (wz - 1290.0) / 230.0);
        let dry = step(0.72, 1.12, 1.45 - (a * a + b * b).sqrt() + fbm(x, z, 260.0, 3, s + 71) * 0.4) * land;
        h = h + (SEA as f32 + 9.0 + (h - SEA as f32) * 0.35 - h) * dry * 0.85;
        // Flatten the shore so the sea can run up it.
        let o = h - SEA as f32;
        if o.abs() < 9.0 { h = SEA as f32 + o * (0.3 + 0.7 * (o.abs() / 9.0)) }
        let deep = 1.0 - step(-7.0, 1.5, h - SEA as f32);
        d.h[i + j * n] = h.clamp(8.0, 236.0);
        d.sand[i + j * n] = dry.max(deep * 0.9);
    } }
    d
}

// Drops of rain run downhill, pick up ground where they are fast and drop it where
// they slow. This is what turns noise into ridges, gullies and fans.
fn erode(h: &mut [f32], n: usize, s: u32) {
    let drops = n * n / 5;
    let sea = SEA as f32;
    let mut r = hash(s as i32, 77, 3) | 1;
    let mut rnd = || { r ^= r << 13; r ^= r >> 17; r ^= r << 5; (r >> 8) as f32 / 16_777_216.0 };
    for _ in 0..drops {
        let (mut x, mut z) = (2.0 + rnd() * (n as f32 - 5.0), 2.0 + rnd() * (n as f32 - 5.0));
        if h[x as usize + z as usize * n] < sea { continue }
        let (mut dx, mut dz, mut speed, mut water, mut mud) = (0.0f32, 0.0f32, 1.0f32, 1.0f32, 0.0f32);
        for _ in 0..56 {
            let (i, j) = (x as usize, z as usize);
            let (a, b) = (x - i as f32, z - j as f32);
            let k = i + j * n;
            let (p, q, u, v) = (h[k], h[k + 1], h[k + n], h[k + n + 1]);
            let gx = (q - p) * (1.0 - b) + (v - u) * b;
            let gz = (u - p) * (1.0 - a) + (v - q) * a;
            let old = p * (1.0 - a) * (1.0 - b) + q * a * (1.0 - b) + u * (1.0 - a) * b + v * a * b;
            dx = dx * 0.12 - gx * 0.88; dz = dz * 0.12 - gz * 0.88;
            let l = (dx * dx + dz * dz).sqrt();
            if l < 1e-6 { break }
            dx /= l; dz /= l; x += dx; z += dz;
            if x < 2.0 || z < 2.0 || x > n as f32 - 4.0 || z > n as f32 - 4.0 { break }
            let (i2, j2) = (x as usize, z as usize);
            let (a2, b2) = (x - i2 as f32, z - j2 as f32);
            let k2 = i2 + j2 * n;
            let new = h[k2] * (1.0 - a2) * (1.0 - b2) + h[k2 + 1] * a2 * (1.0 - b2) + h[k2 + n] * (1.0 - a2) * b2 + h[k2 + n + 1] * a2 * b2;
            let drop = new - old;
            let hold = (-drop).max(0.02) * speed * water * 3.2;
            if mud > hold || drop > 0.0 {
                let n2 = if drop > 0.0 { drop.min(mud) } else { (mud - hold) * 0.25 };
                mud -= n2;
                h[k] += n2 * (1.0 - a) * (1.0 - b); h[k + 1] += n2 * a * (1.0 - b); h[k + n] += n2 * (1.0 - a) * b; h[k + n + 1] += n2 * a * b;
            } else {
                // Spread each cut over a small disc so gullies stay wider than one column.
                let cut = ((hold - mud) * 0.26).min(-drop);
                mud += cut;
                for (o, w) in [(0i32, 0.2), (1, 0.12), (-1, 0.12), (n as i32, 0.12), (-(n as i32), 0.12), (n as i32 + 1, 0.08), (n as i32 - 1, 0.08), (1 - n as i32, 0.08), (-1 - n as i32, 0.08)] { h[(k as i32 + o) as usize] -= cut * w }
            }
            speed = (speed * speed - drop * 3.0).max(0.0).sqrt();
            water *= 0.975;
            if new < sea - 3.0 { break }
        }
    }
}

// Fill every basin to its lowest way out, visiting columns from the sea upward. Each
// column then drains to the one it was reached from.
fn drain(h: &[f32], n: usize) -> (Vec<u32>, Vec<f32>, Vec<f32>) {
    let sea = SEA as f32;
    let (mut fall, mut level, mut order) = ((0..(n * n) as u32).collect::<Vec<_>>(), vec![f32::MAX; n * n], Vec::with_capacity(n * n));
    // Buckets a sixteenth of a voxel tall are exact enough and avoid a heap.
    let mut queue: Vec<Vec<u32>> = vec![vec![]; 256 * 16];
    let slot = |v: f32| ((v * 16.0) as usize).min(256 * 16 - 1);
    for k in 0..n * n { let (x, z) = (k % n, k / n); if h[k] < sea || x == 0 || z == 0 || x == n - 1 || z == n - 1 { level[k] = h[k].max(sea); queue[slot(level[k])].push(k as u32) } }
    for b in 0..queue.len() {
        let mut i = 0;
        while i < queue[b].len() {
            let k = queue[b][i] as usize; i += 1;
            order.push(k as u32);
            let (x, z) = ((k % n) as i32, (k / n) as i32);
            for (a, c) in [(1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)] {
                let (p, q) = (x + a, z + c);
                if p < 0 || q < 0 || p >= n as i32 || q >= n as i32 { continue }
                let j = p as usize + q as usize * n;
                if level[j] != f32::MAX { continue }
                level[j] = h[j].max(level[k]); fall[j] = k as u32;
                let s = slot(level[j]).max(b);
                queue[s].push(j as u32);
            }
        }
        queue[b] = vec![];
    }
    let mut flow = vec![1.0f32; n * n];
    for k in order.iter().rev() { let k = *k as usize; if fall[k] as usize != k { flow[fall[k] as usize] += flow[k] } }
    let lake = (0..n * n).map(|k| if h[k] > sea && level[k] - h[k] > 0.8 { level[k] } else { 0.0 }).collect();
    (fall, flow, lake)
}
