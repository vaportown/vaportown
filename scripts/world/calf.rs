// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

//! A small volume-constrained sleeve around each shin. Centers and end
//! rings are attached to the skeleton. Values are illustrative, in metres.
use crate::{pose::Transform, Vec3 as V};
use std::f32::consts::TAU;
const ROWS: usize = 9;
const SIDES: usize = 8;
pub const NODES: usize = ROWS * SIDES;
const TOTAL: usize = NODES + ROWS;

struct Tet {
    idx: [usize; 4],
    vol: f32,
}
pub struct Calf {
    rest: [V; TOTAL],
    p: [V; TOTAL],
    prev: [V; TOTAL],
    mass: [f32; TOTAL],
    cells: Vec<Tet>,
    last: Option<(Transform, Transform)>,
}
fn volume(a: V, b: V, c: V, d: V) -> f32 {
    (b - a).cross(c - a).dot(d - a)
}
impl Calf {
    pub fn new(knee: V, ankle: V) -> Self {
        let mut rest = [V::default(); TOTAL];
        let mut mass = [0.; TOTAL];
        let mut cells = vec![];
        for row in 0..ROWS {
            let f = row as f32 / (ROWS - 1) as f32;
            let radius = [
                0.043, 0.043, 0.047, 0.057, 0.069, 0.076, 0.073, 0.067, 0.068,
            ][row];
            let center = ankle + (knee - ankle) * f;
            rest[NODES + row] = center;
            for side in 0..SIDES {
                let (u, v) = (TAU * side as f32 / SIDES as f32).sin_cos();
                let j = row * SIDES + side;
                rest[j] = center + V(u, 0., v) * radius;
                mass[j] = (TAU * 0.5 * f).sin().powi(2);
            }
            if row == 0 {
                continue;
            }
            for side in 0..SIDES {
                let a = (row - 1) * SIDES + side;
                let b = (row - 1) * SIDES + (side + 1) % SIDES;
                let (i, j) = (a.min(b), a.max(b));
                let k = NODES + row - 1;
                // Consistent diagonal ordering across adjacent triangular prisms.
                for idx in [
                    [k, i, j, j + SIDES],
                    [k, i, i + SIDES, j + SIDES],
                    [k, k + 1, i + SIDES, j + SIDES],
                ] {
                    let [a, b, c, d] = idx.map(|t| rest[t]);
                    cells.push(Tet {
                        idx,
                        vol: volume(a, b, c, d),
                    });
                }
            }
        }
        Self {
            rest,
            p: rest,
            prev: rest,
            mass,
            cells,
            last: None,
        }
    }
    pub fn advance(
        &mut self,
        t: Transform,
        effort: f32,
        enabled: bool,
        out: &mut [f32],
    ) -> [f32; 4] {
        let (old, older) = self.last.unwrap_or((t, t));
        self.last = Some((t, old));
        if !enabled {
            out.fill(0.);
            return [0., 0., 1., 0.];
        }
        for i in 0..NODES {
            let base = self.rest[i];
            let acceleration = t.rot.local(t.at(base) - old.at(base) * 2. + older.at(base));
            let inertial = acceleration * (-0.58 * (0.003 / acceleration.len().max(0.003)));
            let offset = base - self.rest[NODES + i / SIDES];
            // Shorten the posterior region along the leg. Neighboring
            // nodes move radially when the signed volumes are projected.
            let active = (0.42 - offset.2 * 8.).clamp(0., 1.);
            let pull = V(0., 0.005 * effort * active, 0.);
            let step = (self.p[i] - self.prev[i]) * 0.881 + inertial * self.mass[i];
            self.prev[i] = self.p[i];
            self.p[i] = base
                + (self.p[i] - base + step) * (0.893 * self.mass[i].sqrt())
                + pull * (0.14 * self.mass[i]);
        }
        for pass in 0..4 {
            for k in 0..self.cells.len() {
                let c = &self.cells[if pass % 2 == 0 {
                    k
                } else {
                    self.cells.len() - 1 - k
                }];
                let [a, b, d, e] = c.idx.map(|j| self.p[j]);
                let gb = (d - a).cross(e - a);
                let gd = (e - a).cross(b - a);
                let ge = (b - a).cross(d - a);
                let grad = [-(gb + gd + ge), gb, gd, ge];
                let mut den = 1e-13;
                for j in 0..4 {
                    den += self.mass[c.idx[j]] * grad[j].dot(grad[j])
                }
                let factor = (c.vol - (b - a).dot(gb)) * 0.86 / den;
                for j in 0..4 {
                    let n = c.idx[j];
                    self.p[n] = self.p[n] + grad[j] * (factor * self.mass[n]);
                }
            }
        }
        let mut peak = 0f32;
        for i in 0..NODES {
            let d = self.p[i] - self.rest[i];
            out[i * 4..i * 4 + 3].copy_from_slice(&d.array());
            peak = peak.max(d.len());
        }
        let (mut drift, mut total, mut minimum, mut worst) = (0., 0., 1f32, 0f32);
        for c in &self.cells {
            let [a, b, d, e] = c.idx.map(|j| self.p[j]);
            let ratio = volume(a, b, d, e) / c.vol;
            drift += (ratio - 1.) * c.vol.abs();
            total += c.vol.abs();
            minimum = minimum.min(ratio);
            worst = worst.max((1. - ratio).abs());
        }
        [peak, drift / total, minimum, worst]
    }
}
