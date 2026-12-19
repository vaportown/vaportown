// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

//! Project onto each triangle's largest plane. One visit per grid column
//! plus an edge band. Samples stay in bind space for the entire animation.
use crate::{Vec3 as V, JOINTS};
use std::mem::size_of;

const LIMIT: usize = 900_000;

#[repr(C)]
#[derive(Clone, Copy, Default)]
pub struct Vertex {
    pub p: [i16; 3],
    pub material: u8,
    pub level: u8,
    pub color: [u8; 3],
    pub first: u8,
    pub normal: [i8; 3],
    pub a: u8,
    pub blink: [i8; 3],
    pub b: u8,
    pub smile: [i8; 3],
    pub alpha: u8,
}
const _: () = assert!(size_of::<Vertex>() == 24);
fn short(b: &[u8], i: usize) -> i16 {
    i16::from_le_bytes([b[i], b[i + 1]])
}
pub fn word(b: &[u8], i: usize) -> usize {
    u32::from_le_bytes(b[i..i + 4].try_into().unwrap()) as usize
}

pub struct Model {
    pub vertices: Vec<Vertex>,
    pub faces: Vec<[u16; 3]>,
    pub joint: [V; JOINTS],
}
impl Model {
    pub fn read(bytes: &[u8], prev: Option<Self>) -> Option<Self> {
        if bytes.len() < 16 || &bytes[..4] != b"VW01" || word(bytes, 4) != JOINTS {
            return None;
        }
        let n = word(bytes, 8);
        let count = word(bytes, 12);
        let off = 16 + 12 * JOINTS;
        if n == 0
            || n > 65535
            || count == 0
            || count > 300000
            || count % 3 != 0
            || bytes.len() != off + n * 24 + count * 2
        {
            return None;
        }
        let mut m = prev.unwrap_or_else(|| Self {
            vertices: Vec::with_capacity(n.max(25_000)),
            faces: Vec::with_capacity((count / 3).max(43_500)),
            joint: [V::default(); JOINTS],
        });
        m.vertices.clear();
        m.faces.clear();
        for (dst, b) in m.joint.iter_mut().zip(bytes[16..off].chunks_exact(12)) {
            let f = |i: usize| f32::from_le_bytes(b[i..i + 4].try_into().unwrap());
            *dst = V(f(0), f(4), f(8));
            if !(dst.dot(*dst) < 4.0) {
                return None;
            }
        }
        for b in bytes[off..off + n * 24].chunks_exact(24) {
            // The fitting form sets bit 4 on skin, shirt, eyes and denim.
            let valid = matches!(b[6], 0..=8 | 16 | 17 | 18 | 23);
            if b[15] as usize >= JOINTS || b[19] as usize >= JOINTS || !valid || b[7] != 0 {
                return None;
            }
            let triple = |i: usize| [b[i] as i8, b[i + 1] as i8, b[i + 2] as i8];
            m.vertices.push(Vertex {
                p: [short(b, 0), short(b, 2), short(b, 4)],
                material: b[6],
                level: 0,
                color: [b[8], b[9], b[10]],
                first: b[11],
                normal: triple(12),
                a: b[15],
                blink: triple(16),
                b: b[19],
                smile: triple(20),
                alpha: b[23],
            })
        }
        for b in bytes[off + n * 24..].chunks_exact(6) {
            let face = [short(b, 0) as u16, short(b, 2) as u16, short(b, 4) as u16];
            if face.iter().any(|&i| i as usize >= n) {
                return None;
            }
            m.faces.push(face);
        }
        Some(m)
    }
}

#[derive(Default)]
pub struct Grid {
    pub cells: Vec<Vertex>,
    // Indices remain valid when the vector grows. A new level starts
    // a new table, so two nested grids cannot overwrite one another.
    slots: Vec<u32>,
    first: usize,
    scores: Vec<f32>,
    work: u32,
}
fn weight(v: [Vertex; 3], w: [f32; 3]) -> (u8, u8, u8) {
    if v[0].a == v[1].a && v[0].a == v[2].a && v.iter().all(|t| t.first == 255) {
        return (v[0].a, v[0].a, 255);
    }
    let mut js = [255u8; 6];
    let mut ws = [0.0; 6];
    let mut n = 0;
    for k in 0..3 {
        let p = v[k].first as f32;
        for (j, a) in [(v[k].a, p), (v[k].b, 255. - p)] {
            if a == 0. {
                continue;
            }
            let mut i = 0;
            while i < n && js[i] != j {
                i += 1
            }
            if i == n {
                js[i] = j;
                n += 1
            }
            ws[i] += a * w[k];
        }
    }
    let mut first = 0;
    let mut second = 0;
    for i in 1..n {
        if ws[i] > ws[first] {
            second = first;
            first = i
        } else if second == first || ws[i] > ws[second] {
            second = i
        }
    }
    if first == second {
        return (js[first], js[first], 255);
    }
    (
        js[first],
        js[second],
        (255. * ws[first] / (ws[first] + ws[second]) + 0.5) as u8,
    )
}
fn mix(x: f32, y: f32, z: f32, w: [f32; 3]) -> f32 {
    x * w[0] + y * w[1] + z * w[2]
}
fn blend(v: [Vertex; 3], p: [i16; 3], level: u8, w: [f32; 3], material: u8) -> Vertex {
    let (a, b, first) = weight(v, w);
    let rgb = std::array::from_fn(|i| {
        (mix(
            v[0].color[i] as f32,
            v[1].color[i] as f32,
            v[2].color[i] as f32,
            w,
        ) + 0.5) as u8
    });
    let signed = |a: [i8; 3], b: [i8; 3], c: [i8; 3]| {
        std::array::from_fn(|i| mix(a[i] as f32, b[i] as f32, c[i] as f32, w).round() as i8)
    };
    let [x, y, z] = v;
    Vertex {
        p,
        material,
        level,
        color: rgb,
        first,
        normal: signed(x.normal, y.normal, z.normal),
        a,
        blink: signed(x.blink, y.blink, z.blink),
        b,
        smile: signed(x.smile, y.smile, z.smile),
        alpha: 255,
    }
}

fn band(p: [i16; 3], max: u8) -> u8 {
    if max <= 9 {
        // Preserve the eyes and mouth at play distance. The inset edges
        // are multiples of the coarse pitch so the grids meet flush.
        return if max >= 7
            && (28416..30720).contains(&p[1])
            && p[2] >= 2048
            && p[0].unsigned_abs() < 1024
        {
            (max + 2).min(10)
        } else {
            max
        };
    }
    if p[1] < 27648 {
        return 9;
    }
    if max == 10 || !(27904..31488).contains(&p[1]) || p[2] < 1600 || p[0].unsigned_abs() >= 1664 {
        return 10;
    }
    if max == 12 && (28416..30528).contains(&p[1]) && p[2] >= 2048 && p[0].unsigned_abs() < 1024 {
        12
    } else {
        11
    }
}

impl Grid {
    fn put(&mut self, v: [Vertex; 3], q: [f32; 3], w: [f32; 3], level: u8, max: u8) -> bool {
        let [x, y, z] = q.map(|n| n.floor() as i32);
        let step = 1 << (15 - level);
        let p = [x, y, z].map(|i| (i * step + step / 2) as i16);
        if band(p, max) != level {
            return true;
        }
        let k = if w[0] >= w[1] && w[0] >= w[2] {
            0
        } else if w[1] >= w[2] {
            1
        } else {
            2
        };
        let m = v[k].material;
        if m == 5 && mix(v[0].alpha as f32, v[1].alpha as f32, v[2].alpha as f32, w) < 52.0 {
            return true;
        }
        let dx = q[0] - x as f32 - 0.5;
        let dy = q[1] - y as f32 - 0.5;
        let dz = q[2] - z as f32 - 0.5;
        let priority = match m & 15 {
            3 => 1.0,
            // At 64 the buckle, leather and denim can occupy the same
            // cell. Preserve their outside-in order along the two belt rows.
            8 if level == 6 && (34..=35).contains(&y) => 1.54,
            6 if level == 6 && (34..=35).contains(&y) => 0.88,
            5 => 0.24,
            2 => 0.04,
            _ => 0.,
        };
        let score = priority - dx * dx - dy * dy - dz * dz;
        let mask = self.slots.len() - 1;
        let hash = x.wrapping_mul(73856093) ^ y.wrapping_mul(19349663) ^ z.wrapping_mul(83492791);
        let mut slot = hash as usize & mask;
        loop {
            let id = self.slots[slot] as usize;
            if id == 0 {
                if self.cells.len() >= LIMIT || self.scores.len() >= self.slots.len() * 3 / 4 {
                    return false;
                }
                self.cells.push(blend(v, p, level, w, m));
                self.scores.push(score);
                self.slots[slot] = self.scores.len() as u32;
                break;
            }
            let cell = self.first + id - 1;
            if self.cells[cell].p == p {
                if score > self.scores[id - 1] {
                    self.cells[cell] = blend(v, p, level, w, m);
                    self.scores[id - 1] = score;
                }
                break;
            }
            slot = (slot + 1) & mask;
        }
        true
    }

    fn triangle(&mut self, v: [Vertex; 3], level: u8, max: u8) -> bool {
        if max <= 9
            && level > max
            && (v.iter().all(|s| s.p[1] < 28416)
                || v.iter().all(|s| s.p[1] > 30720)
                || v.iter().all(|s| s.p[2] < 2048))
        {
            return true;
        }
        if level > 9 && v.iter().all(|s| s.p[1] < 27648) {
            return true;
        }
        if level == 9 && max > 9 && v.iter().all(|s| s.p[1] >= 27648) {
            return true;
        }
        if level >= 11 && (v.iter().all(|s| s.p[1] > 31488) || v.iter().all(|s| s.p[2] < 1600)) {
            return true;
        }
        if level == 12 && (v.iter().all(|s| s.p[1] > 30528) || v.iter().all(|s| s.p[2] < 2048)) {
            return true;
        }
        let s = 1.0 / (1 << (15 - level)) as f32;
        let [a, b, c] = v.map(|t| t.p.map(|k| k as f32 * s));
        let d: [f32; 3] = std::array::from_fn(|i| b[i] - a[i]);
        let e: [f32; 3] = std::array::from_fn(|i| c[i] - a[i]);
        let normal = V::from(d).cross(V::from(e)).array().map(f32::abs);
        let k = if normal[0] > normal[1] && normal[0] > normal[2] {
            0
        } else if normal[1] > normal[2] {
            1
        } else {
            2
        };
        let x = (k + 1) % 3;
        let y = (k + 2) % 3;
        let lo = |i: usize| a[i].min(b[i]).min(c[i]).floor() as i32;
        let hi = |i: usize| a[i].max(b[i]).max(c[i]).floor() as i32;
        let work = (hi(x) - lo(x) + 1) * (hi(y) - lo(y) + 1);
        if work < 1 || work > 12_000_000 || self.work + work as u32 > 48_000_000 {
            return false;
        }
        self.work += work as u32;
        // Tiny facial triangles still contribute, even below a pixel.
        if work <= 4 {
            for i in 0..3 {
                let mut w = [0.; 3];
                w[i] = 1.;
                if !self.put(v, [a, b, c][i], w, level, max) {
                    return false;
                }
            }
        }
        let det = d[x] * e[y] - d[y] * e[x];
        if det.abs() < 1e-8 {
            return true;
        }
        let inv = 1. / det;
        // A fractional coverage margin seals seams between projection axes.
        let tol = |u: f32, v: f32| 0.38 * (u.abs() + v.abs()) * inv.abs();
        let wu = tol(e[x], e[y]);
        let wv = tol(d[x], d[y]);
        let wt = tol(e[x] - d[x], e[y] - d[y]);
        for j in lo(y)..=hi(y) {
            let fy = j as f32 + 0.5 - a[y];
            for i in lo(x)..=hi(x) {
                let fx = i as f32 + 0.5 - a[x];
                let u = (fx * e[y] - fy * e[x]) * inv;
                let r = (fy * d[x] - fx * d[y]) * inv;
                let t = 1. - u - r;
                if u < -wu || r < -wv || t < -wt {
                    continue;
                }
                let sum = t.max(0.) + u.max(0.) + r.max(0.);
                let w = [t.max(0.) / sum, u.max(0.) / sum, r.max(0.) / sum];
                let q = std::array::from_fn(|j| a[j] + d[j] * w[1] + e[j] * w[2]);
                if !self.put(v, q, w, level, max) {
                    return false;
                }
            }
        }
        true
    }
    pub fn bake(&mut self, model: &Model, max: u8, software: bool) -> bool {
        self.cells.clear();
        self.scores.clear();
        self.work = 0;
        if !(6..=12).contains(&max) || model.faces.is_empty() {
            return false;
        }
        // Cover the fitted shape and hair extremes at each tier. Growing a
        // full vector by even one cell would otherwise double it, and
        // a browser cannot return those extra Wasm pages to the OS.
        // Reserve the last two portrait tiers together. In the CPU path,
        // which also keeps a depth and color buffer, group all three.
        // This avoids stranding another large allocation between them.
        let cap = match max {
            6 => 4200,
            7 => 18500,
            8 => 68500,
            9 => 221000,
            10 if !software => 331000,
            _ => 629000,
        };
        let slots = 1
            << match max {
                6 => 13,
                7 => 15,
                8 => 17,
                _ => 19,
            };
        if cap > self.cells.capacity() {
            // Release the old grid and all scratch space together, then
            // allocate the largest block first to reduce fragmentation.
            self.cells = Vec::new();
            self.slots = Vec::new();
            self.scores = Vec::new();
            self.cells.reserve_exact(cap);
            self.slots.reserve_exact(slots);
            // Scores describe one tier at a time. Reuse that scratch
            // space across the head, face and eyelid passes.
            self.scores.reserve_exact(cap.min(221000));
        }
        let finest = if (7..=9).contains(&max) {
            (max + 2).min(10)
        } else {
            max
        };
        for level in max.min(9)..=finest {
            if max <= 9 && level != max && level != finest {
                continue;
            }
            self.first = self.cells.len();
            self.scores.clear();
            self.slots.clear();
            self.slots.resize(slots, 0);
            for f in &model.faces {
                if !self.triangle(f.map(|i| model.vertices[i as usize]), level, max) {
                    return false;
                }
            }
        }
        !self.cells.is_empty()
    }
}
