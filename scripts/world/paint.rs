// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

//! Optional CPU path for browsers without hardware WebGL. Same bind grid,
//! joint palette and calf field. Evaluate one lighting value per visible
//! face, then walk integer spans through the three pairs of box planes.
use crate::{
    pose::{Transform, FIELD, PALETTE, POS, Q, STRIDE},
    voxel::{Grid, Model, Vertex},
    Vec3 as V,
};
pub const DRAW_SIZE: usize = STRIDE + 34;
fn vec(a: &[f32], i: usize) -> V {
    V(a[i], a[i + 1], a[i + 2])
}
fn mix(a: V, b: V, t: f32) -> V {
    a + (b - a) * t
}
fn clamp(x: f32) -> f32 {
    x.clamp(0., 1.)
}
fn smooth(k: f32) -> f32 {
    let x = clamp(k);
    x * x * (3. - 2. * x)
}
fn color(c: V) -> u32 {
    u32::from_le_bytes([
        (c.0 * 255.) as u8,
        (c.1 * 255.) as u8,
        (c.2 * 255.) as u8,
        255,
    ])
}
impl V {
    fn product(self, b: V) -> V {
        V(self.0 * b.0, self.1 * b.1, self.2 * b.2)
    }
    fn abs(self) -> V {
        V(self.0.abs(), self.1.abs(), self.2.abs())
    }
    fn inv(self) -> V {
        let f = |x: f32| 1. / x.abs().max(0.000001).copysign(x);
        V(f(self.0), f(self.1), f(self.2))
    }
}
struct View<'a> {
    params: &'a [f32],
    moving: bool,
    eye: [V; 3],
    target: V,
    scale: f32,
    center: V,
    split: usize,
    sun: V,
    half_vector: V,
    jacket: V,
    wrap: V,
    skin: V,
    hair: V,
    iris: V,
    beard: f32,
}
impl View<'_> {
    fn project(&self, p: V) -> V {
        let [x, y, z] = self.eye;
        V(p.dot(x), p.dot(y), p.dot(z))
    }
    fn screen(&self, p: V) -> V {
        let a = self.project(p - self.target) * self.scale;
        self.center + V(a.0, -a.1, a.2)
    }
    fn blend(&self, v: Vertex) -> Transform {
        let a = v.a as usize * 8;
        let b = v.b as usize * 8;
        let u = self.params;
        let f = v.first as f32 / 255.;
        // Use the shorter quaternion arc, as in the WebGL vertex shader.
        let g = if vec(u, a).dot(vec(u, b)) + u[a + 3] * u[b + 3] < 0. {
            f - 1.
        } else {
            1. - f
        };
        let real = vec(u, a) * f + vec(u, b) * g;
        let w = u[a + 3] * f + u[b + 3] * g;
        let i = 1. / (real.dot(real) + w * w).max(0.00001).sqrt();
        let q = Q(real * i, w * i);
        let d = (vec(u, a + 4) * f + vec(u, b + 4) * g) * i;
        let dw = (u[a + 7] * f + u[b + 7] * g) * i;
        Transform {
            rot: q,
            offset: (d * q.1 - q.0 * dw + q.0.cross(d)) * 2.,
        }
    }
    fn calf(&self, p: V) -> V {
        let h = ((p.1 - 0.07148) * 18.10).clamp(0., 7.999);
        let x = p.0 - p.0.signum() * (0.1914 - 0.0407 * h * 0.125);
        let z = p.2 - 0.019 - 0.0288 * h * 0.125;
        let a = x.atan2(z) * std::f32::consts::FRAC_2_PI * 2. + 8.;
        let k = a as usize;
        let ring = |i: usize| {
            let f = FIELD + (i + if p.0 < 0. { 9 } else { 0 }) * 32;
            mix(
                vec(self.params, f + 4 * (k % 8)),
                vec(self.params, f + 4 * ((k + 1) % 8)),
                a - k as f32,
            )
        };
        mix(ring(h as usize), ring(h as usize + 1), h.fract())
    }
    fn deform(&self, v: Vertex, tr: Transform) -> (V, Q, V, V) {
        let [x, y, z] = v.p.map(|s| s as f32 * 1.8 / 32768.);
        let mut p = V(x, y, z);
        let m = v.material;
        // Pigment depends on the finish. Motion depends on the low nibble.
        let role = m & 15;
        let u = self.params;
        let lid = u[POS];
        let mut c = V::from(v.color.map(|s| s as f32 / 255.));
        if self.moving && y > 0.071 && y < 0.514 {
            p = p + self.calf(p)
        }
        if y > 1.12 && y < 1.49 && x.abs() < 0.19 {
            p.2 += u[POS + 2]
                * 0.006
                * smooth((y - 1.12) / 0.21)
                * (1. - smooth((y - 1.36) / 0.13))
                * (1. - smooth((x.abs() - 0.12) / 0.07));
        }
        if m == 0 {
            let roots = (1. - smooth((c.0 - 0.46) / 0.27))
                * smooth((y - 1.66) / 0.025)
                    .max(smooth((y - 1.552) / 0.047) * (1. - smooth((z - 0.08) / 0.043)));
            c = c.product(mix(self.skin, self.hair, roots));
            if self.beard > 0. && y > 1.512 && y < 1.64 && z > 0.06 {
                let ax = x.abs();
                let h = y - 1.584;
                let lip = h.abs() - 0.009 + 0.003 * smooth((ax - 0.014) / 0.015);
                let upper = (1. - smooth(((h - 0.014 + 0.12 * ax).abs() - 0.003) / 0.005))
                    * (1. - smooth((ax - 0.022) / 0.009));
                let jaw = if self.beard < 2.5 {
                    smooth((z - 0.05) / 0.031)
                        * smooth((y - 1.514) / 0.028)
                        * (1.
                            - smooth(
                                (h + 0.026 - 0.59 * ax - 0.026 * smooth((ax - 0.044) / 0.027))
                                    / 0.016,
                            ))
                } else {
                    0.
                };
                let mask = upper.max(jaw)
                    * smooth((lip - 0.001) / 0.005).max(smooth((ax - 0.023) / 0.009));
                let grain = (52.982
                    * ((x * 741.).floor() * 0.06711056 + (y * 741.).floor() * 0.00583715)
                        .rem_euclid(1.))
                .fract();
                c = mix(
                    c,
                    V(0.26, 0.145, 0.118).product(self.hair) * (0.77 + 0.46 * grain),
                    mask * if self.beard < 1.5 { 0.30 } else { 0.938 },
                );
            }
        }
        if m == 3 {
            let f = if y > 1.66 { 0.66 } else { 0.1 };
            c = c.product(V::from(self.hair.array().map(|q| q.min(1. + (q - 1.) * f))));
        }
        if m == 5 {
            c = c.product(self.hair);
        }
        if m == 1 {
            c = c.product(self.jacket);
            if z > 0.069 && x.abs() < 0.196 {
                let edge = x.abs() - 0.106 - 0.089 * (y - 1.16);
                c = c
                    * (1. - 0.17 * smooth((edge + 0.003) / 0.006))
                    * (1. + 0.21 * (1. - smooth(((edge + 0.008).abs() - 0.001) / 0.002)));
                let badge = (x - 0.085).abs();
                let g = y - 1.34 + 0.52 * badge;
                if badge < 0.029 && (g.abs() < 0.005 || (g - 0.016).abs() < 0.005) {
                    c = V(0.94, 0.76, 0.49)
                }
            }
        }
        if m == 7 && y > 0.77 && y < 0.965 {
            let line = |s: f32| 1. - smooth((s.abs() - 0.001) / 0.002);
            if z > 0.052 && x.abs() > 0.064 {
                let g = y - 0.961 + x * x * 3.7;
                c = c * (1. - 0.34 * (1. - smooth((g.abs() - 0.003) / 0.004)))
                    + V(0.16, 0.115, 0.067) * line(g + 0.008);
            } else if z < 0. && x.abs() > 0.026 && x.abs() < 0.133 {
                let k = (x.abs() - 0.079).abs();
                let e = (k - 0.046).max(y - 0.908).max(0.784 + 0.68 * k - y);
                c = c * (if e <= 0. { 0.84 } else { 1. }) + V(0.132, 0.093, 0.062) * line(e);
            }
        }
        if m == 4 && c.1 < 0.51 {
            c = c.product(self.wrap)
        }
        let qx = x.abs() - 0.0324;
        let qy = y - 1.6515;
        if m == 2 {
            let r = (qx * qx + qy * qy).sqrt();
            if r < 0.00602 {
                let iris = mix(
                    self.iris,
                    V(0.108, 0.073, 0.067),
                    smooth((r - 0.0039) / 0.00185),
                );
                let iris = iris
                    + V(0.042, 0.063, 0.027) * (1. - smooth(((r - 0.004).abs() - 0.0003) / 0.0011));
                let iris = mix(V(0.039, 0.033, 0.04), iris, smooth((r - 0.00223) / 0.00049));
                c = mix(iris, c, smooth((r - 0.00552) / 0.00050));
            }
            c = c
                * (1. - 0.28 * smooth((qy + 0.002) / 0.0069))
                * (1. - 0.25 * smooth((qx.abs() - 0.006) / 0.008));
            let glint = ((qx + 0.00195 * x.signum()).powi(2) + (qy - 0.0018).powi(2)).sqrt();
            c = c + V(0.99, 0.98, 0.93) * (1. - smooth((glint - 0.00057) / 0.00065));
        }
        if role == 2 {
            p.2 -= 0.003 * lid;
            let skin = if m == 2 {
                V(0.73, 0.43, 0.31).product(self.skin)
            } else {
                V(109., 176., 191.) * (1. / 255.)
            };
            c = mix(c, skin, smooth((lid - 0.62) / 0.35));
        }
        let vector = |a: [i8; 3]| V::from(a.map(|k| k as f32));
        let weight = if y > 1.1 && y < 1.5 {
            u[PALETTE + 4 * (if x > 0. { 12 } else { 15 }) + 3]
        } else if y > 0.52 && y < 0.925 {
            u[PALETTE + 4 * (if x > 0. { 6 } else { 9 }) + 3]
        } else {
            lid * (if role == 0 { 0.705 } else { 1. }) / 8192.
        };
        p = p + vector(v.blink) * weight + vector(v.smile) * (u[POS + 1] / 8192.);
        let mut n = vector(v.normal) * (1. / 127.);
        if role == 0 && p.2 > 0.115 && qx.abs() < 0.029 && (p.1 - 1.6515).abs() < 0.023 {
            let qy = p.1 - 1.6515;
            let r = qx * qx + qy * qy;
            let sphere = 0.1278 + (0.00043 - r).max(0.).sqrt();
            if p.2 > 0.122 {
                p.2 += (sphere - p.2).max(0.)
                    * (1. - smooth((r.sqrt() - 0.017) / 0.005))
                    * smooth(lid / 0.45)
            }
            let d = ((qx * 0.91).powi(2) + (qy * 1.26).powi(2)).sqrt();
            let soft = (1. - smooth((d - 0.016) / 0.01)) * lid;
            n = mix(
                n,
                V((qx * 24. + 0.16) * x.signum(), qy * 23., 1.).unit(),
                soft,
            );
            if m == 0 {
                c = mix(c, V(0.824, 0.536, 0.437).product(self.skin), soft);
            }
        }
        let mut n = self.project(tr.rot.apply(n)).unit();
        if m == 4 && n.2 < 0. {
            n = -n
        }
        (self.screen(tr.at(p)), tr.rot, n, c)
    }

    fn lit(&self, n: V, m: u8, c: V) -> V {
        let nl = self.sun.dot(n);
        let light = smooth((nl + 0.45) / 1.45);
        if m == 2 {
            return c * (0.79 + 0.19 * light);
        }
        let diffuse = if m == 0 {
            let wrap = |s: f32| smooth(((nl + s) / (1. + s) + 0.36) / 1.36);
            V(
                0.62 + 0.56 * wrap(0.26),
                0.607 + 0.455 * wrap(0.10),
                0.685 + 0.349 * wrap(0.055),
            )
        } else {
            mix(V(0.54, 0.53, 0.66), V(1.19, 1.08, 0.97), light)
        };
        let a = c.product(diffuse) * (0.91 + 0.09 * n.1);
        let r = (-0.8 * n.0 + 0.336 * n.1 - 0.5 * n.2).max(0.);
        let l = (0.85 * n.0 + 0.21 * n.1 - 0.48 * n.2).max(0.);
        let a = a + V(0.54, 0.31, 0.175) * (r * r) + V(0.158, 0.228, 0.265) * (l * l);
        let k = n.dot(self.half_vector).max(0.);
        let s = match m {
            0 => 0.065,
            5 => 0.094,
            8 => 0.27,
            _ => 0.032,
        };
        a + V(1., 0.91, 0.81) * (s * k.powi(23))
    }
}
#[derive(Default, Clone, Copy)]
struct Point {
    p: V,
    c: V,
    a: f32,
}
#[derive(Default)]
pub struct Screen {
    w: usize,
    h: usize,
    depth: Vec<f32>,
    pixels: Vec<u32>,
    base: Vec<Point>,
}

impl Screen {
    // The site caps CPU rendering at 420k pixels. Reserve once before
    // the grid to keep a rotation or resize from fragmenting Wasm memory.
    pub fn prepare(&mut self) {
        if self.depth.capacity() == 0 {
            self.depth.reserve_exact(420_000);
            self.pixels.reserve_exact(420_000);
            self.base.reserve_exact(25_000);
        }
    }
    fn box_at(&mut self, p: V, r: V, axis: [V; 3], shade: impl Fn(usize) -> u32, start: usize) {
        let [u, v, d] = axis;
        let hx = u.abs().dot(r);
        let hy = v.abs().dot(r);
        let lo = ((p.0 - hx + 0.5) as usize).max(start);
        let hi = ((p.0 + hx + 0.5) as usize).min(self.w);
        if lo >= hi {
            return;
        }
        let bottom = ((p.1 + hy + 0.5) as usize).min(self.h);
        let top = (p.1 - hy + 0.5) as usize;
        if top >= bottom {
            return;
        }
        let inv = d.inv();
        let a = r.product(inv.abs());
        let x = u.product(inv);
        let y = v.product(inv);
        let near = p.2 + r.dot(d.abs());
        // Most cells are hidden. Evaluate light only after a depth win,
        // then reuse the color on every other pixel of that face.
        let mut colors = [0; 3];
        for j in top..bottom {
            let row = j * self.w;
            let t = y * (j as f32 + 0.5 - p.1);
            let pixels = &mut self.pixels[row + lo..row + hi];
            let depths = &mut self.depth[row + lo..row + hi];
            for (i, (px, z)) in pixels.iter_mut().zip(depths).enumerate() {
                if *z >= near {
                    continue;
                }
                let q = t - x * ((lo + i) as f32 + 0.5 - p.0);
                let f = q + a;
                let e = q - a;
                let minf = if f.0 < f.1 { f.0 } else { f.1 };
                let best = if minf < f.2 { minf } else { f.2 };
                if (best < e.0) | (best < e.1) | (best < e.2) | (p.2 + best <= *z) {
                    continue;
                }
                *z = p.2 + best;
                let i = if f.0 == best {
                    0
                } else if f.1 == best {
                    1
                } else {
                    2
                };
                if colors[i] == 0 {
                    colors[i] = shade(i)
                }
                *px = colors[i];
            }
        }
    }

    fn triangle(&mut self, [a, b, c]: [Point; 3], split: usize, bias: f32) {
        let u = b.p - a.p;
        let v = c.p - a.p;
        let den = u.0 * v.1 - v.0 * u.1;
        if den.abs() < 0.0001 {
            return;
        }
        let min = a.p.0.min(b.p.0).min(c.p.0) as usize;
        let max = ((a.p.0.max(b.p.0).max(c.p.0) + 1.) as usize).min(self.w);
        if min >= max {
            return;
        }
        let top = a.p.1.min(b.p.1).min(c.p.1) as usize;
        let bottom = ((a.p.1.max(b.p.1).max(c.p.1) + 1.) as usize).min(self.h);
        let inv = den.recip();
        let alpha = a.a < 0.25 || b.a < 0.25 || c.a < 0.25;
        for y in top..bottom {
            let dy = y as f32 + 0.5 - a.p.1;
            for x in min..max {
                let dx = x as f32 + 0.5 - a.p.0;
                let k = (dx * v.1 - dy * v.0) * inv;
                let l = (u.0 * dy - u.1 * dx) * inv;
                if k < 0.
                    || l < 0.
                    || k + l > 1.
                    || (alpha && a.a * (1. - k - l) + b.a * k + c.a * l < 0.205)
                {
                    continue;
                }
                let z = a.p.2 + k * u.2 + l * v.2 - if x < split { 0. } else { bias };
                let idx = y * self.w + x;
                if self.depth[idx] >= z {
                    continue;
                }
                self.depth[idx] = z;
                self.pixels[idx] = color(a.c * (1. - k - l) + b.c * k + c.c * l);
            }
        }
    }

    fn terrain(&mut self, c: &View) {
        let u = c.params;
        let breeze = u[STRIDE + 16];
        let t = u[STRIDE + 15] * std::f32::consts::FRAC_PI_2;
        let light = c.eye[0] * c.sun.0 + c.eye[1] * c.sun.1 + c.eye[2] * c.sun.2;
        let d = c.eye[2];
        for block in u[DRAW_SIZE..].chunks_exact(12) {
            let mut p = vec(block, 0);
            if u[STRIDE + 14] == 2. && p.0 * d.0 + p.2 * d.2 > 0.38 && p.1 > 0. {
                continue;
            }
            let mut size = vec(block, 4);
            let a = block[3];
            if a > 0. {
                let gust = (t * 2. + p.0 * 2.1 + p.2 * 4.).sin()
                    + 0.37 * (p.2 * 7. + p.0 * 3. + t * 3.).cos();
                let bend = a * (0.44 + 0.27 * gust) * breeze;
                p.0 += bend;
                p.2 -= bend * 0.24
            } else if a < 0. {
                let q = t + a;
                p.0 += breeze * 0.27 * q.sin() + 0.122 * (2. * q).cos();
                p.2 += 0.15 * (2. * q).cos();
                p.1 += 0.139 * (2. * q).sin();
                size = size * (0.66 + 0.35 * (3. * q).cos());
            }
            let rgb = vec(block, 8);
            let point = c.screen(p);
            let shadows = if p.1 < 0.18 && a >= 0. {
                let mut k = 0f32;
                for j in [8, 11] {
                    let foot = vec(u, crate::JOINTS * 8 + j * 4);
                    let r = V((p.0 - foot.0) * 1.35, 0., (p.2 - foot.2 - 0.043) * 0.7).len();
                    k = k.max(
                        (1. - smooth((r - 0.05) / 0.13))
                            * 0.85
                            * (1. - smooth((foot.1 - 0.06) / 0.17)),
                    );
                }
                let off = V(light.0, 0., light.2).unit();
                let pt = V(p.0, 0., p.2);
                let len = (pt - off * pt.dot(off).clamp(-0.72, 0.)).len();
                k.max(0.57 * (1. - smooth((len - 0.04) / 0.31)) * (1. - 1.72 * u[POS + 6]))
            } else {
                0.
            };
            let shade = |l: f32, high: f32| {
                if a < 0. {
                    return color(rgb);
                }
                let k = l.max(0.);
                let mut col = rgb.product(mix(V(0.83, 0.83, 1.12), V(1.15, 1., 0.82), k))
                    * (0.51 + 0.28 * high + 0.47 * k);
                if a > 0. {
                    col = mix(col, rgb.product(V(1.14, 0.98, 0.77)), 0.39)
                }
                if c.sun.0 > 0. {
                    col = mix(col.product(V(0.61, 0.81, 1.04)), V(0.134, 0.19, 0.30), 0.18)
                }
                color(mix(col, col.product(V(0.26, 0.29, 0.44)), shadows))
            };
            let tones = [
                shade(light.0 * d.0.signum(), 0.),
                shade(light.1 * d.1.signum(), 1.),
                shade(light.2 * d.2.signum(), 0.),
            ];
            self.box_at(point, size * (c.scale * 0.5), c.eye, |i| tones[i], 0);
        }
    }

    pub fn draw(&mut self, w: usize, h: usize, u: &[f32], mesh: &Model, grid: &Grid) -> *const u32 {
        self.w = w;
        self.h = h;
        self.depth.resize(w * h, 0.);
        self.depth.fill(-1e9);
        self.pixels.resize(w * h, 0);
        self.pixels.fill(0);
        let p = &u[STRIDE..];
        let sun = if p[17] > 0. {
            V(0.86, 0.74, 0.52)
        } else {
            V(-0.86, 0.74, 0.74)
        }
        .unit();
        let cam = View {
            params: u,
            moving: u[FIELD..STRIDE].iter().any(|v| *v != 0.),
            eye: [vec(p, 0), vec(p, 3), vec(p, 6)],
            target: vec(p, 9),
            scale: p[12],
            center: V(w as f32 * 0.5, h as f32 * 0.5, 0.),
            split: (w as f32 * p[13] + 0.5) as usize,
            sun,
            half_vector: (sun + V(0., 0., 1.)).unit(),
            jacket: vec(p, 18),
            wrap: vec(p, 21),
            skin: vec(p, 24),
            hair: vec(p, 27),
            iris: vec(p, 30),
            beard: p[33],
        };
        if p[14] != 1. {
            self.terrain(&cam)
        }
        // Share a transform and three box directions for single-joint cells.
        let rigid: [(Transform, [V; 3]); crate::JOINTS] = std::array::from_fn(|i| {
            let tr = cam.blend(Vertex {
                a: i as u8,
                b: i as u8,
                first: 255,
                ..Default::default()
            });
            (tr, cam.eye.map(|a| tr.rot.local(a)))
        });
        let pose = |v: Vertex| {
            if v.first == 255 {
                rigid[v.a as usize].0
            } else {
                cam.blend(v)
            }
        };
        self.base.clear();
        for &cell in &mesh.vertices {
            let (p, _, n, c) = cam.deform(cell, pose(cell));
            self.base.push(Point {
                p,
                c: cam.lit(n, cell.material, c),
                a: cell.alpha as f32 / 255.,
            });
        }
        for f in &mesh.faces {
            let bias = if mesh.vertices[f[0] as usize].p[1] > 27648 {
                0.00126
            } else {
                0.024
            };
            self.triangle(
                f.map(|i| self.base[i as usize]),
                cam.split,
                bias * cam.scale,
            );
        }
        if cam.split < w {
            for &v in &grid.cells {
                let mat = v.material;
                let tr = pose(v);
                let rigid_color = mat == 6
                    && !cam.moving
                    && u[POS + 2] == 0.
                    && v.blink == [0; 3]
                    && v.smile == [0; 3];
                let (p, q, n, tint) = if rigid_color {
                    let xyz = V::from(v.p.map(|s| s as f32 * 1.8 / 32768.));
                    (cam.screen(tr.at(xyz)), tr.rot, V::default(), V::default())
                } else {
                    cam.deform(v, tr)
                };
                let role = mat & 15;
                let reach = if matches!(role, 1 | 4 | 7) {
                    1. + 0.5 * (1. - v.first as f32 / 255.)
                } else if role == 0 && v.p[2] > 2270 && v.p[1] > 29650 && v.p[1] < 30400 {
                    1. + u[POS] * 0.36
                } else {
                    1.
                };
                let r = cam.scale * 1.8 * 0.55 * reach / (1 << v.level) as f32;
                if p.0 < cam.split as f32 - 2. * r
                    || p.0 > w as f32 + 2. * r
                    || p.1 < -2. * r
                    || p.1 > h as f32 + 2. * r
                {
                    continue;
                }
                let axes = if v.first == 255 {
                    rigid[v.a as usize].1
                } else {
                    cam.eye.map(|a| q.local(a))
                };
                let side = axes[2];
                let relief = if mat == 0 {
                    0.085 + 0.23 * smooth((r / 0.55 - 1.) / 5.)
                } else {
                    0.45
                };
                let lit = |normal: V| {
                    let (n, tint) = if rigid_color {
                        let n = V::from(v.normal.map(|s| s as f32)) * (1. / 127.);
                        (
                            cam.project(q.apply(n)).unit(),
                            V::from(v.color.map(|s| s as f32 / 255.)),
                        )
                    } else {
                        (n, tint)
                    };
                    color(cam.lit(
                        (n + cam.project(q.apply(normal)) * relief).unit(),
                        mat,
                        tint,
                    ))
                };
                self.box_at(
                    p,
                    V(r, r, r),
                    axes,
                    |i| {
                        lit(match i {
                            0 => V(side.0.signum(), 0., 0.),
                            1 => V(0., side.1.signum(), 0.),
                            _ => V(0., 0., side.2.signum()),
                        })
                    },
                    cam.split,
                );
            }
        }
        self.pixels.as_ptr()
    }
}
