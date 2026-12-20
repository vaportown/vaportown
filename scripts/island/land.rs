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
pub struct Draft { h: Vec<f32>, sand: Vec<f32> }

impl W {
    pub fn snow_base(&self) -> i32 {
        [196, 147, 218, 235, 229, 172, 179, 201][self.seed as usize % 8]
    }

    pub fn land(&mut self, seed: u32) {
        // Derive a separate noise key, leaving room for the octave offsets.
        let s = hash(seed as i32, 14, 319) >> 1;
        let half = self.n / 2;
        let scale = 2048.0 / half as f32;
        let mut d = draft(half, scale, s, self.seed as usize % 8);
        erode(&mut d.h, half, s);
        // A little roughness keeps rivers from crossing flat ground in straight lines.
        let rough: Vec<f32> = (0..half * half).map(|k| d.h[k] + noise((k % half) as f32 / 9.0, (k / half) as f32 / 9.0, s + 90) * 0.7 + noise((k % half) as f32 / 3.1, (k / half) as f32 / 3.1, s + 91) * 0.35).collect();
        let (fall, flow, mut lake) = drain(&rough, half);
        for k in 0..half * half { if lake[k] < d.h[k] + 0.5 { lake[k] = 0.0 } }
        self.carve(&mut d, half, &fall, &flow, &lake);
        self.lay(&d, half, s, &lake);
        drop((d, rough, fall, flow, lake));
        self.settle();
        self.springs.retain(|&(k, _)| self.town.road[k as usize] == 0);
        self.plants(s);
        self.plant_gardens();
        self.weather();
        for b in 0..self.bn * self.bn { self.open_sea(b); }
        self.populate();
        self.ext = self.total();
    }

    // Cut a channel where enough rain collects, and find where each river begins.
    fn carve(&mut self, d: &mut Draft, n: usize, fall: &[u32], flow: &[f32], lake: &[f32]) {
        let sea = SEA as f32;
        let family = self.seed as usize % 8;
        let least = (n * n) as f32 / [1600.0, 1100.0, 800.0, 360.0, 480.0, 970.0, 1800.0, 950.0][family];
        let sources = [30, 18, 12, 7, 8, 18, 32, 16][family];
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
            if !fed[k] && before[k] > sea + 10.0 && self.springs.len() < sources {
                let k = self.k(x * 2 + 1, z * 2 + 1);
                self.springs.push((k as u32, [200, 146, 96, 70, 110, 150, 210, 124][family]));
            }
        }
    }

    fn lay(&mut self, d: &Draft, half: usize, s: u32, lake: &[f32]) {
        let n = self.n;
        let scale = 2048.0 / n as f32;
        let u = U as f32;
        let family = self.seed as usize % 8;
        let snowline = self.snow_base() as f32;
        let moisture = [0.80, 0.62, 0.43, 0.25, 0.60, 0.50, 0.86, 0.47][family];
        let growth = [0.55, 0.47, 0.38, 0.29, 0.42, 0.47, 0.66, 0.40][family];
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
            self.wild[k] = ((fbm(a, b, 300.0, 3, s + 340) * 1.7 + growth).clamp(0.0, 1.0) * 255.0) as u8;
            let g = self.ground(k);
            let pond = lake[(x / 2) + (z / 2) * half];
            let top = if g < SEA * U && h0 < SEA as f32 + 0.5 { SEA * U } else if pond > 0.0 { ((pond - 3.0) * u) as i32 } else { 0 };
            if top > g { self.wat[k] = (top - g) as i16 }
            let wet = if top > g { 1.0 } else { moisture - (moisture - 0.13) * step(0.6, 0.9, sandy) + 0.2 * (1.0 - step(0.0, 20.0, h - SEA as f32)) };
            self.damp[k] = (self.cap(k) as f32 * wet.clamp(0., 1.)) as i16;
            if h > snowline + noise(a / 60.0, b / 60.0, s + 350) * 16.0 + 26.0 * crag { self.snow[k] = (90.0 + (h - snowline).max(0.0) * 4.0).min(300.0) as i16 }
        } }
    }

    pub(super) fn weather(&mut self) {
        let (bn, n) = (self.bn, self.n);
        for bz in 0..bn { for bx in 0..bn {
            self.level_floor(bx + bz * bn);
            let at = (bx * B + B / 2) + (bz * B + B / 2) * n;
            // Start only where water may run. The rest of the world begins asleep.
            let mut run = false;
            for z in 0..B { for x in 0..B { let k = at - B / 2 - B / 2 * n + x + z * n; run |= self.wat[k] > 0 && self.level(k) > SEA * U + 8 } }
            if run { self.awake[bx + bz * bn] = 12 }
        } }
        // Pick the highest exposed ridge after erosion and construction.
        let summit = (0..n*n).max_by_key(|&k| self.ground(k)).unwrap();
        let (x,z) = self.xz(summit);
        self.vent = [x,z];
        self.wind = [[6,4], [9,3], [-6,5], [4,16], [11,-4], [3,-4], [-7,-6], [8,6]][self.seed as usize % 8];
        self.aim = self.wind;
        self.fronts(0, 1);
        for b in 0..bn * bn { self.tally(b) }
        self.sums = self.part;
        for (i, v) in self.vap.iter_mut().enumerate() { if self.shut[i] != 0 { continue } *v = self::air::sat(0, (i / (bn * bn)) as i32, false) / 256 * self.front[i % (bn * bn)] * 8 / 10 }
        for t in 0..bn * bn { for y in 4..8 { let (x, z) = (t % bn, t / bn); if self.front[x + z * bn] < 250 && self.shut[t + y * bn * bn] == 0 { self.cloud[t + y * bn * bn] = 26_000 + (noise(x as f32 / 2.3, z as f32 / 2.3, 6) * 20_000.0) as i32 } } }
    }
}

// A wave in turns. Use only operations shared exactly by Rust and Wasm.
fn wave(t: f32) -> f32 {
    let p = t - t.floor();
    let a = if p > 0.5 { p * 2.0 - 1.0 } else { p * 2.0 };
    let y = a * (1.0 - a);
    let w = (16.0 * y) / (5.0 - 4.0 * y);
    if p > 0.5 { -w } else { w }
}
fn sq(x: f32) -> f32 { x * x }
fn norm(x: f32, z: f32) -> f32 { (sq(x) + sq(z)).sqrt() }
fn bump(x: f32) -> f32 { 1.0 / sq(1.0 + 0.55 * sq(x)) }

fn draft(n: usize, scale: f32, s: u32, family: usize) -> Draft {
    let mut d = Draft { h: vec![0.0; n * n], sand: vec![0.0; n * n] };
    let spin = ((hash(3, 8, s) & 65535) as f32 / 65536.0 - 0.5) * 0.23;
    let phase = (hash(8, 3, s) & 65535) as f32 / 65536.0;
    let (cs, sn) = (wave(spin + 0.25), wave(spin));
    let (a, b) = (wave(phase + 0.25), wave(phase));
    for j in 0..n { for i in 0..n {
        let (x, z) = (i as f32 * scale / 1024.0 - 1.0, j as f32 * scale / 1024.0 - 1.0);
        let (ex, ez) = (cs * x + sn * z, -sn * x + cs * z);
        let warp = |k| noise(ex * 3.0, ez * 3.0, s + k) + 0.27 * noise(ex * 10.0, ez * 10.0, s + k + 10);
        let (wx, wz) = (warp(2), warp(5));
        let (u, v) = (ex + 0.12 * wx, ez + 0.12 * wz);
        let r = norm(u, v);
        let field = |f: f32, k| noise(u * f, v * f, s + k);
        let (p, q, m) = (field(2.3, 7), field(5.3, 9), field(12.0, 14));
        let f = p * 0.54 + q * 0.29 + m * 0.13;
        let jag = fbm(ex, ez, 0.039, 4, s + 31);
        // A radial harmonic without atan2. Successive complex products yield
        // different numbers of fingers around the rim of a basin or summit.
        let lobes = |n: usize| {
            let (c, t) = (u / r.max(0.001), v / r.max(0.001));
            let (mut dx, mut dz) = (a, b);
            for _ in 0..n { (dx, dz) = (c * dx - t * dz, t * dx + c * dz) }
            dz
        };
        let mut h = match family {
            0 => {
                // A spring-fed fan. Each bifurcation starts in the parent bed.
                let along = ez + 0.045 * wz;
                let width = 0.38 + 0.41 * (along + 0.68).max(0.0);
                let fan = (0.86 - r).min(width - u.abs()).min(0.77 - v);
                let stream = ex + 0.052 * wave(1.91 * ez + phase) + 0.045 * wz;
                let mut bed = stream.abs();
                for sign in [-1.0, 1.0] {
                    bed = bed.min((stream - sign * (along + 0.26).max(0.0) * (0.48 + 0.05 * wx)).abs())
                        .min((stream - sign * (along - 0.08).max(0.0) * (0.33 - 0.06 * q)).abs());
                }
                let channel = bump(bed / (0.023 + 0.012 * along)) * step(-0.58, -0.40, along);
                (fan + 0.23 * f) * 0.27 + 0.18 * bump((v + 0.45) * 4.0) + 0.032 * m + 0.023 * jag - channel * 0.38
            }
            1 => {
                // Parallel ice troughs deepen as the glacier approaches the ocean.
                let valley = wave(v * 2.07 + 0.20 * u + 0.077 * wx + phase).abs();
                0.98 - 1.34 * norm(0.945 * u, v) + 0.42 * f + 0.06 * jag - 0.21 * u
                    - 0.52 * sq(1.0 - valley) * step(-0.6, 0.1, u) - 0.85 * bump(valley * 5.0) * step(-0.41, 0.57, u)
            }
            2 => {
                // A drowned caldera with a notch connecting the crater to the sea.
                let rim = 0.47 + 0.05 * lobes(3);
                let breach = bump((u * b + v * a) * 8.0) * step(0.0, 0.35, u * a - v * b);
                let t = norm(u * 0.95, v * 1.025) + 0.037 * q;
                (0.77 - t) * 0.86 + 0.54 * bump((t - rim) * 6.0) - 0.96 * bump(t * 2.92)
                    - 1.13 * breach + 0.18 * f + 0.05 * jag
            }
            3 => {
                let dune = wave(v * 4.30 + u * 0.62 + phase + 0.13 * wz);
                0.23 * (0.85 - norm(u * 1.125, v * 1.26)) + 0.08 * f + 0.053 * (dune - 1.0)
                    + 0.018 * jag + 0.14 * bump((u + 0.54) * 4.0) * bump(v * 2.5)
            }
            4 => {
                // Reefs are broadest in the lee and break apart on the outer arc.
                let reef = norm(u * 0.88, v * 1.13) - 0.62 - 0.05 * lobes(4) - 0.035 * q;
                let lee = ((u * a - v * b) / r.max(0.001)).max(0.0);
                0.184 * bump(reef * 7.35) - 0.12 + 0.094 * q + 0.079 * m + 0.026 * jag
                    + 0.025 * lobes(5) + 0.12 * bump(reef * 5.0) * sq(lee) * lee
            }
            5 => {
                let shelf = (0.71 - norm(u * 0.91, v * 1.14) + 0.42 * f) * 8.0;
                let sink = field(5.0, 238).abs() + field(5.0, 77).abs();
                (shelf.floor() + 0.35) * 0.096 + 0.035 * jag - 0.015 - 0.68 * bump(sink * 5.6)
            }
            6 => {
                let fingers = lobes(7);
                let height = (0.67 + 0.145 * fingers + 0.23 * f - r) * 1.1 + 0.40 * f + 0.058 * jag;
                height + 0.21 * bump((u + 0.06) * 4.0) * bump((v - 0.05) * 4.0)
                    - 0.32 * bump((fingers + 1.0) * 2.0) * step(0.0, 0.43, r)
            }
            _ => {
                // Two shores of an estuary with a winding channel deep enough for freight.
                let cut = ex - 0.22 * wave(ez * 0.64 + phase) - 0.035 * wx - 0.05 * wz;
                (0.8 - norm(u * 0.9, v * 1.16) + 0.25 * f) * 0.90 + 0.096 * q + 0.044 * jag
                    - 0.96 * bump(cut * 7.5) + 0.08 * wave(1.27 * v + phase) - 0.46 * bump((u + 0.47) * 6.0) * bump((v + 0.19) * 6.0)
            }
        };
        h -= sq((norm(x,z) - 0.70 - 0.05 * q - 0.034 * p).max(0.0)) * 2.25;
        h = h.min((0.92 - x.abs().max(z.abs())) * 3.5);
        // Break exposed rock into ridges. Give the intertidal zone a gentle grade.
        h *= 168.0;
        h += step(35.0, 115.0, h) * (ridged(u, v, 0.30, 5, s + 41) - 0.45) * 36.0;
        h *= 0.43 + 0.57 * (h.abs() / 11.0).min(1.0);
        let dry = match family {
            3 => step(-0.64, 0.42, 0.54 + f + 0.32 * m),
            4 => step(-0.25, 0.6, 0.20 + 0.55 * f + 0.34 * m),
            2 => step(0.23, 0.75, f + 0.28 * m),
            _ => step(0.34, 0.72, f + 0.18 * m),
        };
        d.h[i + j * n] = SEA as f32 + h.clamp(-54.0, 168.0);
        d.sand[i + j * n] = dry.max((1.0 - step(-7.0, 1.5, h)) * 0.9);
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
