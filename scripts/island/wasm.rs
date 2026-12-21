// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The browser boundary: plain numbers in, plain numbers and memory addresses out.
use super::*;

static mut WORLD: Option<Box<W>> = None;
#[allow(static_mut_refs)]
fn w() -> &'static mut W { unsafe { WORLD.as_mut().expect("call start first") } }
#[cfg(not(cities))]
#[no_mangle] pub extern "C" fn start(seed: u32, shift: u32) { unsafe { WORLD = None; WORLD = Some(Box::new(W::new(seed, shift))) } }
#[cfg(cities)]
#[no_mangle] pub extern "C" fn start(seed: u32, shift: u32, city: u32, version: u32) { unsafe { WORLD = None; WORLD = Some(Box::new(W::city_version(seed, shift, city, version))) } }
#[cfg(cities)]
#[no_mangle] pub extern "C" fn civic(elapsed: u32, housing: u32, crews: u32, reserve: u32, expand: u32, pressure: i32, demand: i32, mobility: u32) {
    w().civic(elapsed, housing, crews, reserve, expand, pressure, demand, mobility)
}
#[cfg(cities)]
#[no_mangle] pub extern "C" fn future(years: u32) { w().future(years) }
#[cfg(cities)]
#[no_mangle] pub extern "C" fn pulse() -> *const i32 { w().pulse().as_ptr() }
#[cfg(cities)]
#[no_mangle] pub extern "C" fn urban() -> *const i32 { w().urban_report().as_ptr() }
#[no_mangle] pub extern "C" fn drainage(after: u32) { w().town.drain_after = after }
#[no_mangle] pub extern "C" fn step() { w().step() }
#[no_mangle] pub extern "C" fn look() { w().look() }
#[no_mangle] pub extern "C" fn command(k: i32, x: i32, y: i32, z: i32, r: i32) { w().command(k, x, y, z, r) }
#[no_mangle] pub extern "C" fn digest() -> u32 { w().digest() }
// Every unit of water, less what commands added. Zero means none was made or lost.
#[no_mangle] pub extern "C" fn drift() -> f64 { (w().total() - w().ext) as f64 }
#[no_mangle] pub extern "C" fn roof() -> *const u8 { w().roof.as_ptr() }
#[no_mangle] pub extern "C" fn tops() -> *const u8 { w().tops.as_ptr() }
#[no_mangle] pub extern "C" fn glow() -> *const u8 { w().glow.as_ptr() }
#[no_mangle] pub extern "C" fn sky() -> *const u8 { w().sky.as_ptr() }
#[no_mangle] pub extern "C" fn parts() -> *const P { w().parts.as_ptr() }
#[no_mangle] pub extern "C" fn beasts() -> *const beasts::Beast { w().beasts.as_ptr() }
#[no_mangle] pub extern "C" fn stat() -> *const i32 { w().stat.as_ptr() }
#[no_mangle] pub extern "C" fn event() -> *const i32 { w().event.as_ptr() }
#[no_mangle] pub extern "C" fn pack(blocks: u32, tiles: u32, x: i32, z: i32) -> i32 { w().gather(blocks as usize, tiles as usize, x, z) }
#[no_mangle] pub extern "C" fn packed() -> *const u8 { w().pack.as_ptr() }
#[no_mangle] pub extern "C" fn ground(x: i32, z: i32) -> i32 { let s = w(); let n = s.n as i32 - 1; let k = s.k(x.clamp(0, n), z.clamp(0, n)); s.level(k) }
// Returns 1 and, at `hit`, the point that was met and what it was.
#[no_mangle] pub extern "C" fn pick(a: f32, b: f32, c: f32, d: f32, e: f32, f: f32) -> i32 {
    match w().pick([a, b, c], [d, e, f]) { None => 0, Some(h) => { w().hit[..7].copy_from_slice(&h); 1 } }
}
#[no_mangle] pub extern "C" fn hit() -> *const i32 { w().hit.as_ptr() }

// Travel, wildlife, and a local soil reading. Snapshot after picking so
// survey and cursor describe the same tick, including while paused.
#[no_mangle] pub extern "C" fn survey(x:i32,z:i32) -> *const i32 {
    let s = w();
    let routes = s.travel();
    let life = s.ecology();
    s.survey[..16].copy_from_slice(&routes);
    s.survey[16..24].copy_from_slice(&life);
    if s.flat(x,z) {
        let k=s.k(x,z);
        let soil=[x,z,s.wat[k] as i32,s.sand[k] as i32,s.damp[k] as i32*100/s.cap(k).max(1),s.pore(k),s.repose(k),s.road(k) as i32];
        s.survey[24..32].copy_from_slice(&soil);
    }
    let crossing = s.crossing();
    s.survey[32..].copy_from_slice(&crossing);
    s.survey.as_ptr()
}

#[no_mangle] pub extern "C" fn refresh() {
    let s=w();
    s.dirty.fill(7);
    for (i,&b) in s.at.iter().enumerate() {
        if b!=0 && s.tile_dirty[i]==0 { s.tiles.push(i as u32); s.tile_dirty[i]=1 }
    }
}
#[no_mangle] pub extern "C" fn pending() -> usize { w().tiles.len() }
