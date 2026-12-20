// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

use super::*;
use std::collections::BTreeSet;

#[derive(Default)]
pub struct Workshop {
    pieces: BTreeSet<u32>,
    pub changed: bool,
}

impl W {
    // Slabs, beams, and glass join along their faces. A connected piece stands
    // when any part rests on a solid column, a tree trunk, or masonry.
    pub fn construct(&mut self, kind: i32, x: i32, y: i32, z: i32, r: i32) {
        if kind == 12 {
            let m = self.vox(x, y, z);
            if m != 0 && !open(m) {
                self.put(x, y, z, 0)
            } else if self.road(self.k(x, z)) > 0 {
                self.pave(self.k(x, z), 0)
            } else {
                self.dig(self.k(x, z), (y - 1) * U, (y + 1) * U)
            }
            return;
        }
        if kind == 11 {
            for dz in -r..=r {
                for dx in -r..=r {
                    if dx * dx + dz * dz > r * r || !self.flat(x + dx, z + dz) {
                        continue;
                    }
                    let k = self.k(x + dx, z + dz);
                    self.smother(k);
                    self.pave(k, 1);
                    self.moved(k);
                }
            }
            return;
        }
        if y < 2 || y >= Y as i32 - 2 {
            return;
        }
        let half = r.min(5) - 1;
        for dz in -half..=half {
            for dx in -half..=half {
                let (a, b) = (x + dx, z + dz);
                if !self.flat(a, b) || self.vox(a, y, b) != 0 || self.solid(a, y, b) {
                    continue;
                }
                self.put(a, y, b, (kind + 16) as u8);
                self.workshop.pieces.insert(key(a, y, b));
                self.workshop.changed = true;
            }
        }
    }

    pub fn settle_builds(&mut self) {
        if self.workshop.pieces.is_empty() || (!self.workshop.changed && self.tick % 30 != 0) {
            return;
        }
        self.workshop.changed = false;
        let mut todo = std::mem::take(&mut self.workshop.pieces);
        todo.retain(|&p| {
            let (x, y, z) = unkey(p);
            (24..=26).contains(&self.vox(x, y, z))
        });
        self.workshop.pieces = todo.clone();
        let mut group = Vec::new();
        while let Some(first) = todo.pop_first() {
            group.clear();
            group.push(first);
            let mut rests = false;
            let mut i = 0;
            while i < group.len() {
                let (x, y, z) = unkey(group[i]);
                i += 1;
                for (a, b, c) in [
                    (1, 0, 0),
                    (-1, 0, 0),
                    (0, 1, 0),
                    (0, -1, 0),
                    (0, 0, 1),
                    (0, 0, -1),
                ] {
                    let (p, q, r) = (x + a, y + b, z + c);
                    if !self.inside(p, q, r) {
                        continue;
                    }
                    let m = self.vox(p, q, r);
                    if (24..=26).contains(&m) {
                        if todo.remove(&key(p, q, r)) {
                            group.push(key(p, q, r))
                        }
                    } else if (b < 0 && (m != 0 || self.solid(p, q, r)))
                        || woody(m)
                        || m == STONE
                        || (16..24).contains(&m)
                    {
                        rests = true;
                    }
                }
            }
            if rests {
                continue;
            }
            // Packed keys sort bottom first. Move once per tick, keeping the
            // original shape and never trampling another piece or a cave pool.
            group.sort_unstable();
            for &p in &group {
                let (x, y, z) = unkey(p);
                let m = self.vox(x, y, z);
                self.put(x, y, z, 0);
                self.put(x, y - 1, z, m);
                self.workshop.pieces.remove(&p);
                self.workshop.pieces.insert(key(x, y - 1, z));
            }
        }
    }

    // Match the renderer's bilinear terrain. Extend a pool's level into dry
    // corners and expose the bank when the film is too thin to draw.
    fn surfaces(&self, x: i32, z: i32, a: f32, b: f32) -> (f32, f32) {
        let end = self.n as i32 - 1;
        let mut g = [0.; 4];
        let mut w = [0.; 4];
        let (mut sum, mut n) = (0., 0.);
        for i in 0..4 {
            let k = self.k(
                (x + (i & 1) as i32).min(end),
                (z + (i >> 1) as i32).min(end),
            );
            g[i] = self.ground(k) as f32 / U as f32;
            if self.wat[k] > 0 {
                w[i] = self.level(k) as f32 / U as f32;
                sum += w[i];
                n += 1.;
            }
        }
        let bil = |v: [f32; 4]| {
            (v[0] * (1. - a) + v[1] * a) * (1. - b) + (v[2] * (1. - a) + v[3] * a) * b
        };
        let ground = bil(g);
        if n == 0. {
            return (ground, ground);
        }
        for v in &mut w {
            if *v == 0. {
                *v = sum / n;
            }
        }
        let level = bil(w);
        (ground, if level - ground > 0.16 { level } else { ground })
    }

    // Walk voxel boundaries so a thin wall cannot fall between samples.
    // The final three words give the outward face for adjacent construction.
    pub fn pick(&self, o: [f32; 3], d: [f32; 3]) -> Option<[i32; 7]> {
        if !o.iter().chain(&d).all(|v| v.is_finite()) || d.iter().all(|v| v.abs() < 1e-8) {
            return None;
        }
        let hi = [self.n as f32, Y as f32, self.n as f32];
        let (mut t, mut end) = (0f32, 6000f32);
        let mut normal = [0, 1, 0];
        for j in 0..3 {
            if d[j].abs() < 1e-8 {
                if o[j] < 0. || o[j] >= hi[j] {
                    return None;
                }
                continue;
            }
            let (a, b) = (-o[j] / d[j], (hi[j] - o[j]) / d[j]);
            if a.min(b) > t {
                t = a.min(b);
                normal = [0; 3];
                normal[j] = -d[j].signum() as i32;
            }
            end = end.min(a.max(b));
        }
        let point = |t: f32| [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
        for _ in 0..(self.n * 2 + Y + 8) {
            if t >= end {
                break;
            }
            let cell = point(t + 0.0005).map(|v| v.floor() as i32);
            let [x, y, z] = cell;
            if !self.inside(x, y, z) {
                break;
            }
            let done = |t: f32, kind: i32, n: [i32; 3]| {
                let p = point(t);
                let pos =
                    |j: usize| ((p[j] * 256.) as i32).clamp(cell[j] * 256, cell[j] * 256 + 255);
                Some([pos(0), pos(1), pos(2), kind, n[0], n[1], n[2]])
            };
            let m = self.vox(x, y, z);
            if m != 0 && !open(m) {
                return done(t, 2, normal);
            }
            let mut next = end;
            let mut axis = 0;
            for j in 0..3 {
                if d[j].abs() < 1e-8 {
                    continue;
                }
                let v = ((cell[j] + (d[j] > 0.) as i32) as f32 - o[j]) / d[j];
                if v < next {
                    next = v;
                    axis = j;
                }
            }
            if m == 0 {
                let depth = |u: f32| {
                    let p = point(u);
                    let (g, l) = self.surfaces(
                        x,
                        z,
                        (p[0] - x as f32).clamp(0., 1.),
                        (p[2] - z as f32).clamp(0., 1.),
                    );
                    (p[1] - l, (l > g) as i32)
                };
                let a = depth(t);
                if a.0 <= 0. {
                    return done(t, a.1, [0, 1, 0]);
                }
                let mut lo = t;
                for mut right in [(t + next) * 0.5, next] {
                    if depth(right).0 <= 0. {
                        for _ in 0..10 {
                            let mid = (lo + right) * 0.5;
                            if depth(mid).0 <= 0. {
                                right = mid
                            } else {
                                lo = mid
                            }
                        }
                        return done(right, depth(right).1, [0, 1, 0]);
                    }
                    lo = right;
                }
            }
            normal = [0; 3];
            normal[axis] = -d[axis].signum() as i32;
            t = next;
        }
        None
    }
}

#[cfg(test)]
mod checks {
    use super::*;
    #[test]
    fn aim_matches_banks_and_thin_walls() {
        let mut w = W::blank(1, 8);
        for z in 4..6 {
            for x in 4..6 {
                let k = w.k(x, z);
                w.rock[k] = (x * 2 * U) as i16;
            }
        }
        let down = [0., -1., 0.];
        let h = w.pick([4.75, 23., 4.5], down).unwrap();
        assert!((h[1] - 9 * 256 - 128).abs() <= 1);
        let k = w.k(4, 4);
        w.wat[k] = (4 * U) as i16;
        assert_eq!(w.pick([4.75, 23., 4.5], down).unwrap()[3], 1);
        w.put(7, 15, 5, 24);
        let h = w.pick([6.5, 15.2, 5.97], [1., 0., 0.05]).unwrap();
        assert_eq!(&h[3..], &[2, -1, 0, 0]);
        assert!(w.pick([0.; 3], [f32::NAN; 3]).is_none());
    }
    #[test]
    fn cutting_a_support_drops_a_connected_span_without_losing_material() {
        let mut w = W::blank(1, 8);
        w.put(5, 6, 5, STONE);
        for x in 5..9 {
            w.command(8, x, 7, 5, 1)
        }
        w.settle_builds();
        assert_eq!(w.vox(8, 7, 5), 24);
        w.command(12, 5, 6, 5, 1);
        w.settle_builds();
        for x in 5..9 {
            assert_eq!(w.vox(x, 6, 5), 24);
            assert_eq!(w.vox(x, 7, 5), 0)
        }
        assert_eq!(w.workshop.pieces.len(), 4);
    }
}
