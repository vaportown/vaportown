// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

//! Kinematic targets in metres, fixed 120 Hz response. Each clip includes a
//! lead-in so random seeking and reverse playback have the same history.
use crate::calf::{Calf, NODES};
use crate::{Vec3 as V, JOINTS};
use std::f32::consts::TAU;

pub const RATE: usize = 120;
pub const FRAMES: usize = RATE * 4;
const DT: f32 = 1. / RATE as f32;
const X: V = V(1., 0., 0.);
const Y: V = V(0., 1., 0.);
const Z: V = V(0., 0., 1.);
const ZERO: V = V(0., 0., 0.);

#[derive(Clone, Copy)]
pub struct Q(pub V, pub f32);
impl Q {
    const ID: Self = Self(ZERO, 1.);
    fn axis(a: V, r: f32) -> Self {
        let (s, c) = (r * 0.5).sin_cos();
        Self(a * s, c)
    }
    fn aim(a: V, b: V) -> Self {
        let (u, v) = (a.unit(), b.unit());
        let w = 1. + u.dot(v);
        let h = 1. / (2. * w.max(1e-7)).sqrt();
        Self(u.cross(v) * h, w * h)
    }
    fn mul(self, b: Self) -> Self {
        Self(
            self.0 * b.1 + b.0 * self.1 + self.0.cross(b.0),
            self.1 * b.1 - self.0.dot(b.0),
        )
    }
    pub fn apply(self, p: V) -> V {
        let u = self.0.cross(p) * 2.;
        p + u * self.1 + self.0.cross(u)
    }
    pub fn local(self, p: V) -> V {
        Self(-self.0, self.1).apply(p)
    }
    fn data(self) -> [f32; 4] {
        [self.0 .0, self.0 .1, self.0 .2, self.1]
    }
}
#[derive(Clone, Copy)]
pub struct Transform {
    pub rot: Q,
    pub offset: V,
}
impl Transform {
    const ID: Self = Self {
        rot: Q::ID,
        offset: ZERO,
    };
    fn set(q: Q, rest: V, target: V) -> Self {
        Self {
            rot: q,
            offset: target - q.apply(rest),
        }
    }
    pub fn at(self, p: V) -> V {
        self.rot.apply(p) + self.offset
    }
    fn child(self, rest: V, q: Q) -> Self {
        Self::set(q, rest, self.at(rest))
    }
    fn dual(self) -> [[f32; 4]; 2] {
        [
            self.rot.data(),
            Q(self.offset * 0.5, 0.).mul(self.rot).data(),
        ]
    }
}

pub const PALETTE: usize = 8 * JOINTS;
pub const POS: usize = PALETTE + JOINTS * 4;
pub const FIELD: usize = POS + 16;
pub const STRIDE: usize = FIELD + 2 * NODES * 4;
type Rig = [Transform; JOINTS];
type Rest = [V; JOINTS];
fn ease(t: f32, a: f32, b: f32) -> f32 {
    let x = ((t - a) / (b - a)).clamp(0., 1.);
    x * x * (3. - 2. * x)
}
fn hermite(t: f32, a: f32, b: f32, h: f32, k: f32, v: f32, w: f32) -> f32 {
    let f = ((t - a) / (b - a)).clamp(0., 1.);
    h + (k - h) * f * f * (3. - 2. * f) + (b - a) * f * (1. - f) * ((1. - f) * v - f * w)
}
pub fn rise(t: f32) -> f32 {
    // A half-second ballistic arc with matching takeoff and landing velocities.
    let v = 9.81 * 0.25;
    if t < 1.15 {
        hermite(t, 0.49, 1.15, 0., -0.19, 0., 0.)
    } else if t < 1.38 {
        hermite(t, 1.15, 1.38, -0.19, 0., 0., v)
    } else if t < 1.88 {
        let s = t - 1.38;
        s * (v - 4.905 * s)
    } else if t < 2.07 {
        hermite(t, 1.88, 2.07, 0., -0.18, -v, 0.)
    } else if t < 2.59 {
        hermite(t, 2.07, 2.59, -0.18, 0., 0., 0.)
    } else {
        -0.012 * (ease(t, 2.59, 2.76) - ease(t, 2.76, 3.20))
    }
}

#[derive(Clone, Copy, Default)]
struct Trail {
    pos: V,
    prev: V,
}
struct Ribbon<const N: usize> {
    nodes: [Trail; N],
    started: bool,
}
impl<const N: usize> Ribbon<N> {
    fn new() -> Self {
        Self {
            nodes: [Trail::default(); N],
            started: false,
        }
    }
    fn drive(
        &mut self,
        base: usize,
        rest: &Rest,
        rig: &mut Rig,
        anchor: V,
        t: f32,
        wind: f32,
        simulate: bool,
    ) {
        let hair = base == 18;
        self.nodes[0].pos = anchor;
        for i in 1..N {
            let p = &mut self.nodes[i];
            let gust =
                (TAU * t - i as f32 * 0.7).sin() + 0.4 * (TAU * t * 1.75 + i as f32 * 0.21).cos();
            if !self.started || !simulate {
                p.pos = anchor + (rest[base + i] - rest[base]);
                p.prev = p.pos;
                continue;
            }
            let drag = if hair { 0.94 } else { 0.972 };
            let force = if hair {
                V(6. * wind * gust, -14., -4. - 8. * wind)
            } else {
                V(
                    6. + 21. * wind,
                    -9.81 + 10. * wind * gust,
                    -7. - 5. * wind * (1. + gust),
                )
            };
            let next = p.pos + (p.pos - p.prev) * drag + force * (DT * DT);
            p.prev = p.pos;
            p.pos = next;
        }
        self.started = true;
        // Stretch projection in world space and a conservative back envelope.
        if simulate {
            for _ in 0..7 {
                for i in 1..N {
                    let d = self.nodes[i].pos - self.nodes[i - 1].pos;
                    let len = (rest[base + i] - rest[base + i - 1]).len();
                    let correction = d * (1. - len / d.len().max(1e-6));
                    if i > 1 {
                        self.nodes[i - 1].pos = self.nodes[i - 1].pos + correction * 0.5
                    }
                    let p = &mut self.nodes[i].pos;
                    *p = *p - correction * (if i == 1 { 1. } else { 0.5 });
                    p.2 = p.2.min(anchor.2 - 0.009 * i as f32);
                    if !hair {
                        p.0 = p.0.max(anchor.0 + 0.014 * i as f32)
                    }
                }
            }
            // The final forward pass fixes length exactly at every joint.
            for i in 1..N {
                let p = self.nodes[i - 1].pos;
                self.nodes[i].pos = p
                    + (self.nodes[i].pos - p).unit() * (rest[base + i] - rest[base + i - 1]).len();
            }
        }
        for i in 0..N {
            let lo = i.saturating_sub(1);
            let hi = (i + 1).min(N - 1);
            let q = Q::aim(
                rest[base + hi] - rest[base + lo],
                self.nodes[hi].pos - self.nodes[lo].pos,
            );
            rig[base + i] = Transform::set(q, rest[base + i], self.nodes[i].pos);
        }
    }
}

fn plant(p: V, q: V, target: V, pole: V, a: f32, b: f32) -> V {
    let axis = (target - p).unit();
    let d = (target - p).len().clamp((a - b).abs() + 1e-5, a + b - 1e-6);
    let along = (a * a - b * b + d * d) / (2. * d);
    let dir = (pole - axis * pole.dot(axis)).unit();
    let v = if dir.len() < 0.9 { (q - p).unit() } else { dir };
    p + axis * along + v * (a * a - along * along).max(0.).sqrt()
}

fn pose(j: &Rest, t: f32, mode: u8) -> (Rig, [f32; 8]) {
    let mut r = [Transform::ID; JOINTS];
    let phase = t * TAU * 0.25;
    let leap = mode == 1;
    let run = mode == 2;
    let bounce = if leap { rise(t) } else { 0. };
    let crouch = (-bounce / 0.19).max(0.);
    let fold = if leap {
        ease(t, 1.38, 1.62) - ease(t, 1.62, 1.88)
    } else {
        0.
    };
    let swing = if leap {
        -0.79 * ease(t, 0.5, 1.12) + 2.04 * ease(t, 1.12, 1.55) - 1.75 * ease(t, 1.64, 2.13)
            + 0.50 * ease(t, 2.13, 2.76)
    } else {
        0.
    };
    let calm = if run {
        0.
    } else {
        1. - ease(t, 0.4, 1.03) + ease(t, 2.2, 3.63)
    };
    let beat = phase * 5.;
    let shift = if run {
        0.022 * beat.sin()
    } else {
        0.038 * calm * (phase + 0.56).sin()
    };
    let height = if run {
        -0.096 + 0.038 * (2. * beat).cos()
    } else {
        bounce - calm * (0.026 + 0.008 * phase.cos())
    };
    let hip = V(
        shift,
        height,
        if run {
            -0.054
        } else {
            -0.114 * crouch - 0.012 * calm
        },
    );
    let yaw = if run {
        0.155 * beat.sin()
    } else {
        -0.114 * calm
    };
    let lean = if run {
        0.19
    } else {
        0.49 * crouch + 0.044 * fold + 0.012 * phase.sin()
    };
    let twist = if run {
        -0.195 * beat.sin()
    } else {
        0.12 * calm * (phase + 0.15).cos()
    };
    // Share the forward rotation with the pelvis during takeoff and
    // landing. The legs solve from these rotated sockets to planted feet.
    let pelvic_pitch = 0.205 * crouch + if run { 0.06 } else { 0. };
    r[0] = Transform::set(
        Q::axis(Y, yaw).mul(Q::axis(X, pelvic_pitch)),
        j[0],
        j[0] + hip,
    );
    for i in 1..=4 {
        let w = i as f32 / 3.;
        let rot = Q::axis(Y, yaw + (twist - yaw) * w)
            .mul(Q::axis(X, pelvic_pitch + (lean - pelvic_pitch) * w.min(1.)))
            .mul(Q::axis(Z, 0.48 * shift));
        r[i] = r[i - 1].child(j[i], rot)
    }
    let gaze = ease(t, 0.5, 0.61) - ease(t, 2.58, 2.72);
    let turn = ease(t, 0.62, 1.42) - ease(t, 2.71, 3.49);
    let face = Q::axis(Y, -0.06 + calm * (0.42 * turn - 0.09))
        .mul(Q::axis(
            X,
            lean * 0.46 + 0.055 * (phase * 2.).sin() - 0.09 * fold,
        ))
        .mul(Q::axis(Z, -0.055 * calm));
    r[5] = r[4].child(j[5], face);
    for i in [22, 23] {
        r[i] = r[5].child(j[i], face.mul(Q::axis(Y, (gaze - turn) * 0.21 + 0.04)))
    }
    for (s, k, m) in [(1., 6, 12), (-1., 9, 15)] {
        let stride = if run { beat.sin() * s } else { 0. };
        let lift = if run {
            (0.5 + 0.5 * beat.cos() * s).powi(2)
        } else {
            0.
        };
        let thigh = r[0].at(j[k]);
        let ankle = j[k + 2]
            + V(
                -s * (0.031 * fold + if run { 0.092 } else { 0. }),
                bounce.max(0.) + 0.101 * fold + 0.245 * lift,
                -0.125 * fold + stride * 0.293 - 0.26 * lift,
            );
        let a = (j[k + 1] - j[k]).len();
        let b = (j[k + 2] - j[k + 1]).len();
        let knee = plant(thigh, j[k + 1], ankle, V(s * 0.135, 0., 1.), a, b);
        r[k] = Transform::set(Q::aim(j[k + 1] - j[k], knee - thigh), j[k], thigh);
        r[k + 1] = Transform::set(Q::aim(j[k + 2] - j[k + 1], ankle - knee), j[k + 1], knee);
        r[k + 2] = r[k + 1].child(j[k + 2], Q::axis(X, 0.49 * fold + 0.79 * lift));
        let pitch = if run {
            -0.12 - 0.76 * stride
        } else {
            swing + 0.037 * (phase + s).cos()
        };
        let flex = if run {
            1.39
        } else {
            0.31 + 0.29 * fold + 0.052 * (phase + s).sin()
        };
        let upper = V(
            s * (0.215 + 0.14 * crouch + 0.06 * fold),
            -pitch.cos(),
            pitch.sin() - 0.158 * calm,
        );
        let fore = V(s * 0.124, -(pitch + flex).cos(), (pitch + flex).sin());
        r[m] = r[3].child(j[m], Q::aim(j[m + 1] - j[m], upper));
        r[m + 1] = r[m].child(j[m + 1], Q::aim(j[m + 2] - j[m + 1], fore));
        let h = V(
            s * 0.032,
            -(pitch + flex - 0.19).cos(),
            (pitch + flex - 0.19).sin(),
        );
        r[m + 2] = r[m + 1].child(j[m + 2], Q::aim(V(s * 0.044, -0.052, 0.077), h));
    }
    let blink = |u: f32| ease(t, u - 0.073, u) - ease(t, u + 0.025, u + 0.168);
    let b = blink(0.52) + blink(if leap { 2.057 } else { 2.63 });
    (
        r,
        [
            b,
            0.2 + 0.54 * turn,
            phase.sin(),
            fold,
            height,
            crouch,
            bounce.max(0.),
            t,
        ],
    )
}

pub fn generate(out: &mut Vec<f32>, joints: &Rest, mode: u8, wind: f32, secondary: bool) {
    out.resize(FRAMES * STRIDE, 0.);
    let (mut hair, mut scarf) = (Ribbon::<4>::new(), Ribbon::<9>::new());
    let mut calves = [
        Calf::new(joints[7], joints[8]),
        Calf::new(joints[10], joints[11]),
    ];
    // Settle the ribbons through a full repeat so the scarf does not
    // snap from its last frame to its first. The calf solver damps faster.
    let lead = if secondary { FRAMES } else { 0 };
    for tick in -(lead as i32)..FRAMES as i32 {
        let t = tick.rem_euclid(FRAMES as i32) as f32 * DT;
        let (mut r, analog) = pose(joints, t, mode);
        let h = r[5].at(joints[18]);
        let root = r[4].at(joints[24]);
        hair.drive(18, joints, &mut r, h, t, wind, secondary);
        scarf.drive(24, joints, &mut r, root, t, wind, secondary);
        if tick < -(RATE as i32) {
            continue;
        }
        let start = tick.max(0) as usize * STRIDE;
        let frame = &mut out[start..start + STRIDE];
        for (i, j) in r.iter().enumerate() {
            let d = j.dual();
            frame[8 * i..8 * i + 4].copy_from_slice(&d[0]);
            frame[8 * i + 4..8 * i + 8].copy_from_slice(&d[1]);
            let p = PALETTE + 4 * i;
            frame[p..p + 3].copy_from_slice(&j.at(joints[i]).array());
        }
        // Same volume-preserving flexor as NPC. The spare w component
        // of each shoulder marker carries metres per signed field unit.
        for i in [12, 15] {
            let upper = joints[i + 1] - joints[i];
            let insertion = (joints[i + 2] - joints[i + 1]) * 0.17;
            let rest = upper.len() + insertion.len();
            let span = r[i].rot.apply(upper) + r[i + 1].rot.apply(insertion);
            let length = span.len().max(0.68 * rest).max(1e-8);
            frame[PALETTE + 4 * i + 3] = (0.032 / 127.) * ((rest / length).sqrt() - 1.);
        }
        // NPC's knee bend curve, evaluated once per leg and frame.
        // The w components use metres per signed field unit.
        for i in [6, 9] {
            let thigh = r[i].rot.apply(joints[i + 1] - joints[i]).unit();
            let shin = r[i + 1].rot.apply(joints[i + 2] - joints[i + 1]).unit();
            let angle = thigh.dot(shin).clamp(-1., 1.).acos();
            frame[PALETTE + 4 * i + 3] = (0.006 / 127.) * ease(angle, 0.04, 1.65);
        }
        frame[POS..POS + 8].copy_from_slice(&analog);
        for (i, c) in calves.iter_mut().enumerate() {
            let k = 7 + i * 3;
            let f = FIELD + i * NODES * 4;
            let drive = (0.16
                + 0.52 * analog[5]
                + 0.52 * analog[3]
                + if mode == 2 {
                    0.3 + 0.3 * (TAU * 1.25 * t + i as f32 * TAU * 0.5).sin()
                } else {
                    0.
                })
            .min(1.);
            let stats = c.advance(r[k], drive, secondary, &mut frame[f..f + NODES * 4]);
            frame[POS + 8 + 4 * i..POS + 12 + 4 * i].copy_from_slice(&stats);
        }
    }
}
