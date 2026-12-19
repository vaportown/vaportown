// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

//! One instance belongs to one worker. Buffers cross the Wasm boundary
//! synchronously and the worker transfers a copy before the next call.
mod calf;
mod paint;
mod pose;
mod voxel;
use std::{
    cell::RefCell,
    ops::{Add, Mul, Neg, Sub},
};
use voxel::{Grid, Model};

const JOINTS: usize = 33;
#[derive(Default, Clone, Copy, Debug)]
struct Vec3(f32, f32, f32);
impl Vec3 {
    fn dot(self, o: Self) -> f32 {
        self.0 * o.0 + self.1 * o.1 + self.2 * o.2
    }
    fn cross(self, o: Self) -> Self {
        Self(
            self.1 * o.2 - self.2 * o.1,
            self.2 * o.0 - self.0 * o.2,
            self.0 * o.1 - self.1 * o.0,
        )
    }
    fn array(self) -> [f32; 3] {
        [self.0, self.1, self.2]
    }
    fn len(self) -> f32 {
        self.dot(self).sqrt()
    }
    fn unit(self) -> Self {
        self * (1. / self.len().max(1e-8))
    }
}
impl From<[f32; 3]> for Vec3 {
    fn from(a: [f32; 3]) -> Self {
        Self(a[0], a[1], a[2])
    }
}
impl Add for Vec3 {
    type Output = Self;
    fn add(self, b: Self) -> Self {
        Self(self.0 + b.0, self.1 + b.1, self.2 + b.2)
    }
}
impl Sub for Vec3 {
    type Output = Self;
    fn sub(self, b: Self) -> Self {
        Self(self.0 - b.0, self.1 - b.1, self.2 - b.2)
    }
}
impl Neg for Vec3 {
    type Output = Self;
    fn neg(self) -> Self {
        self * (-1.)
    }
}
impl Mul<f32> for Vec3 {
    type Output = Self;
    fn mul(self, x: f32) -> Self {
        Self(self.0 * x, self.1 * x, self.2 * x)
    }
}

#[derive(Default)]
struct State {
    bytes: Vec<u8>,
    model: Option<Model>,
    grid: Grid,
    frames: Vec<f32>,
    painter: paint::Screen,
    params: Vec<f32>,
}
thread_local! { static STATE:RefCell<State>=RefCell::new(State::default()); }

#[no_mangle]
pub extern "C" fn reserve(n: u32) -> *mut u8 {
    STATE.with_borrow_mut(|s| {
        if n > 2_000_000 || n < 16 {
            return std::ptr::null_mut();
        }
        s.bytes.resize(n as usize, 0);
        s.bytes.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn load_model() -> bool {
    STATE.with_borrow_mut(|s| {
        s.model = Model::read(&std::mem::take(&mut s.bytes), s.model.take());
        s.model.is_some()
    })
}
#[no_mangle]
pub extern "C" fn raster(level: u8) -> usize {
    STATE.with_borrow_mut(|s| {
        if let Some(m) = &s.model {
            if s.grid.bake(m, level, !s.params.is_empty()) {
                return s.grid.cells.len();
            }
        }
        0
    })
}
#[no_mangle]
pub extern "C" fn output() -> *const u8 {
    STATE.with_borrow(|s| s.grid.cells.as_ptr().cast())
}

#[no_mangle]
pub extern "C" fn clip(mode: u8, wind: f32, secondary: u8) -> *const f32 {
    STATE.with_borrow_mut(|s| {
        if mode > 2 || !(0.0..=1.0).contains(&wind) || secondary > 1 {
            return std::ptr::null();
        }
        if let Some(m) = &s.model {
            pose::generate(&mut s.frames, &m.joint, mode, wind, secondary == 1);
            return s.frames.as_ptr();
        }
        std::ptr::null()
    })
}
#[no_mangle]
pub extern "C" fn stride() -> usize {
    pose::STRIDE
}

#[no_mangle]
pub extern "C" fn inputs(n: usize) -> *mut f32 {
    STATE.with_borrow_mut(|s| {
        if !(paint::DRAW_SIZE..=paint::DRAW_SIZE + 12 * 8192).contains(&n) {
            return std::ptr::null_mut();
        }
        s.painter.prepare();
        s.params.resize(n, 0.);
        s.params.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn draw(w: usize, h: usize) -> *const u32 {
    STATE.with_borrow_mut(|s| {
        if let Some(m) = &s.model {
            if w < 1
                || h < 1
                || w > 4096
                || h > 4096
                || w * h > 2_000_000
                || s.params.len() < paint::DRAW_SIZE
            {
                return std::ptr::null();
            }
            return s.painter.draw(w, h, &s.params, m, &s.grid);
        }
        std::ptr::null()
    })
}
