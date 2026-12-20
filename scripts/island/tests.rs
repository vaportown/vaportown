// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT
use super::*;
use crate::land::hash;

fn line(w: &mut W) -> String {
    w.look(); let s = w.stat;
    format!("t{} sun{} wind{},{} sea{} soil{} plants{} vap{} cloud{} snow{} trees{} rain{} fire{} lava{} parts{} busy{} bricks{} drift{} deer{} birds{} fish{} store{}",
        s[0], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9], s[10], s[11], s[12], s[13], s[14], s[15], s[16], s[20], w.total() - w.ext, s[26], s[27], s[28], w.store)
}
/// Milliseconds this thread has spent on a processor. Unlike a clock on the wall, it does
/// not count time spent waiting behind other programs.
fn cpu() -> f64 {
    #[repr(C)] struct T { s: i64, ns: i64 }
    extern "C" { fn clock_gettime(id: i32, t: *mut T) -> i32; }
    let mut t = T { s: 0, ns: 0 };
    // The clock for the current thread is 16 on macOS and 3 on Linux.
    assert_eq!(unsafe { clock_gettime(if cfg!(target_os = "macos") { 16 } else { 3 }, &mut t) }, 0);
    t.s as f64 * 1e3 + t.ns as f64 / 1e6
}
// Where the time of a tick goes.
#[test] #[ignore] fn parts() {
    let shift = std::env::var("SHIFT").ok().and_then(|s| s.parse().ok()).unwrap_or(11);
    let mut w = W::new(1, shift);
    let names = ["fly", "tide", "pools", "slide", "burn", "creep", "seasons", "forest", "live", "air"];
    for round in 0..8 {
        let mut sum = [0f64; 10];
        for _ in 0..200 {
            w.tick += 1;
            let f: [fn(&mut W); 10] = [W::fly, W::tide, W::run_pools, W::slide, W::burn, W::creep, W::seasons, W::forest, W::live, W::air];
            for (i, f) in f.iter().enumerate() { let t = cpu(); f(&mut w); sum[i] += (cpu() - t) / 200.0 }
        }
        let s: Vec<String> = names.iter().zip(sum).map(|(n, t)| format!("{n} {t:.2}")).collect();
        println!("{round}: total {:.2} ms busy {} | {}", sum.iter().sum::<f64>(), w.busy, s.join("  "));
    }
    println!("{}", line(&mut w));
}
#[test] #[ignore] fn cost() {
    let t = std::time::Instant::now();
    let shift = std::env::var("SHIFT").ok().and_then(|s| s.parse().ok()).unwrap_or(11);
    let mut w = W::new(1, shift);
    println!("made in {:.0} ms, springs {}", t.elapsed().as_secs_f64() * 1000.0, w.springs.len());
    for i in 0..60 {
        let mut worst = 0f64;
        let t = std::time::Instant::now();
        for _ in 0..100 { let u = std::time::Instant::now(); w.step(); worst = worst.max(u.elapsed().as_secs_f64() * 1e3) }
        println!("{:.2} ms/tick worst {worst:.1} {}", t.elapsed().as_secs_f64() * 10.0, line(&mut w));
        let half = w.n as i32 / 2;
        match i { 20 => w.command(22, 0, 0, 0, 0), 30 => w.command(21, half, 0, half, 0), 40 => w.command(23, 0, 0, 0, 0), _ => {} }
    }
}
// A relief map to look at: cargo free, and viewable with any image tool.
#[test] #[ignore] fn map() {
    let shift = std::env::var("SHIFT").ok().and_then(|s| s.parse().ok()).unwrap_or(11);
    let mut w = W::new(std::env::var("SEED").ok().and_then(|s| s.parse().ok()).unwrap_or(1), shift);
    for _ in 0..std::env::var("TICKS").ok().and_then(|s| s.parse().ok()).unwrap_or(0) { w.step() }
    let n = w.n;
    let mut o = format!("P6 {n} {n} 255\n").into_bytes();
    for k in 0..n * n {
        let g = w.ground(k);
        let l = if k % n + 1 < n && k + n < n * n { (w.ground(k + 1) - g + w.ground(k + n) - g) as f32 / 96.0 } else { 0.0 };
        let shade = (0.8 - l * 0.35).clamp(0.2, 1.4);
        let mix = |a: [f32; 3], b: [f32; 3], t: f32| [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        let mut c = if w.soil[k] < 48 { [120.0, 115.0, 110.0] } else { mix([110.0, 80.0, 55.0], [220.0, 195.0, 140.0], w.sand[k] as f32 / 255.0) };
        c = mix(c, [80.0, 130.0, 50.0], w.grass[k] as f32 / 96.0);
        if w.snow[k] > 20 { c = [240.0, 244.0, 250.0] }
        if w.wat[k] > 12 { c = mix([90.0, 180.0, 190.0], [20.0, 60.0, 110.0], (w.wat[k] as f32 / 2400.0).min(1.0)) }
        if w.lava[k] > 0 { c = [255.0, 90.0, 20.0] }
        let (x, z) = w.xz(k);
        if w.peak(x, z) > w.level(k) / U { c = [40.0, 80.0, 35.0] }
        for v in c { o.push((v * shade).clamp(0.0, 255.0) as u8) }
    }
    std::fs::write(std::env::var("MAP").expect("set MAP to a path"), o).unwrap();
    println!("{}", line(&mut w));
}
// Which blocks are awake, and what keeps them so.
#[test] #[ignore] fn restless() {
    let mut w = W::new(1, 11);
    for _ in 0..1500 { w.step() }
    let mut kinds = std::collections::BTreeMap::<&str, u32>::new();
    let mut rows = vec![String::new(); w.bn];
    for b in 0..w.bn * w.bn {
        if w.awake[b] == 0 { rows[b / w.bn].push(if w.near[b] != 0 { ':' } else { ' ' }); continue }
        let (mut dry, mut film, mut deep, mut fast) = (0, 0, 0, 0);
        for z in 0..B { for x in 0..B { let k = b % w.bn * B + x + (b / w.bn * B + z) * w.n; let v = w.wat[k]; if v == 0 { dry += 1 } else if v < 48 { film += 1 } else { deep += 1 } fast = fast.max(w.qx[k].abs().max(w.qz[k].abs())) } }
        let (name, c) = if deep == 1024 { ("open water", 'o') } else if w.level(b % w.bn * B + (b / w.bn * B) * w.n) < (SEA + 2) * U && deep > 60 { ("shore", 's') } else if deep > 30 { ("river or lake", 'r') } else { ("film", 'f') };
        *kinds.entry(name).or_default() += 1; let _ = (dry, film, fast);
        rows[b / w.bn].push(c);
    }
    for r in rows { println!("|{r}|") }
    println!("{kinds:?} busy {}", w.busy);
}

// ---- what must always hold ------------------------------------------------
fn run(w: &mut W, n: u32) { for _ in 0..n { w.step() } }
fn even(w: &W, when: &str) { assert_eq!(w.total(), w.ext, "water was made or lost {when}") }
/// The first dry, open column with deep soil, starting from the middle.
fn meadow(w: &W) -> (i32, i32) {
    let n = w.n as i32;
    for i in 0..n * n / 16 {
        let (x, z) = ((n / 2 + i % (n / 4) * 4) % n, (n / 2 + i / (n / 4) * 4) % n);
        if !w.flat(x - 24, z - 24) || !w.flat(x + 24, z + 24) { continue }
        let near: Vec<usize> = (-2..=2).flat_map(|c| (-2..=2).map(move |a| (a * 8, c * 8))).map(|(a, c)| w.k(x + a, z + c)).collect();
        let g = w.ground(near[12]);
        if near.iter().all(|k| w.wat[*k] == 0 && w.snow[*k] == 0 && w.soil[*k] > 3 * U as i16 && (w.ground(*k) - g).abs() < 5 * U && w.grass[*k] > 30) { return (x, z) }
    }
    panic!("no meadow on this island")
}

fn disasters(seed: u32) {
    let mut w = W::new(seed, 10);
    even(&w, "at the start");
    let n = w.n as i32;
    for (i, act) in [22, 21, 23, 20, 24, 21, 23, 22].iter().enumerate() {
        let at = |q: i32| hash(q, i as i32, seed) as i32 & (n - 1);
        w.command(*act, at(1), 0, at(2), 0);
        for kind in 0..8 { let (x, z) = (at(kind + 3), at(kind + 20)); let y = w.level(w.k(x, z)) / U; w.command(kind, x, y, z, 3 + kind * 2) }
        for _ in 0..4 { run(&mut w, 45); even(&w, &format!("with seed {seed} after command {act}")) }
    }
}
#[test] fn every_disaster_keeps_the_water() { disasters(1) }
#[test] fn every_disaster_keeps_the_water_on_another_island() { disasters(7) }
#[test] fn the_same_commands_give_the_same_world() {
    let play = |seed, watched: bool| {
        let mut w = W::new(seed, 10);
        for i in 0..400 {
            if i % 60 == 20 { let (x, z) = (200 + i, 900 - i * 2); let y = w.level(w.k(x, z)) / U; w.command(i / 60 % 8, x, y, z, 9) }
            if i == 100 { w.command(21, 500, 0, 600, 0) }
            if i == 200 { w.command(23, 0, 0, 0, 0) }
            w.step();
            // Looking at the world must never change it.
            if watched && i % 7 == 0 { w.look(); w.gather(64, 300, i, i); }
        }
        w.digest()
    };
    let (a, b, c) = (play(3, true), play(3, false), play(4, false));
    assert_eq!(a, b);
    assert_ne!(a, c);
}
#[test] fn an_eruption_starts_at_the_volcano() {
    for shift in [10, 11] {
        let mut w = W::new(1, shift);
        let [x, z] = w.vent;
        let (n, r) = (w.n as i32, 110 * w.n as i32 / 2048);
        let top = w.ground(w.k(x, z));
        let mut low = 0;
        for i in 0..32 { let a = (i % 8 - 4) * r / 4; let (p, q) = match i / 8 { 0 => (a, -r), 1 => (a, r), 2 => (-r, a), _ => (r, a) }; if w.flat(x + p, z + q) && w.ground(w.k(x + p, z + q)) < top { low += 1 } }
        assert!((x, z) != (n / 2, n / 2) && low >= 26, "the vent at {x},{z} is not on a peak: {low} of 32 points around it are lower");
        w.command(23, 0, 0, 0, 0);
        run(&mut w, 120);
        assert!(w.molten.len() > 20, "lava should reach the surface");
    }
}
fn weather(seed: u32, looks: i32) {
    let mut w = W::new(seed, 10);
    let (mut most, mut wet, mut broken) = (0, 0, 0);
    let mut log = vec![];
    for _ in 0..looks {
        run(&mut w, 30);
        let all = w.bn * w.bn;
        let r = w.rain.iter().filter(|r| **r > 0).count() * 100 / all;
        let sky = (0..all).filter(|b| (0..AH).any(|y| w.cloud[b + y * all] > 12_000)).count() * 100 / all;
        most = most.max(r);
        wet += (r > 0) as i32;
        broken += (8..=92).contains(&sky) as i32;
        log.push((r, sky));
    }
    let log = format!("seed {seed}, rain and cloud in percent: {log:?}");
    assert!(most <= 70, "rain fell on {most}% of the world at once, {log}");
    assert!(wet * 8 >= looks, "it rained in only {wet} of {looks} looks, {log}");
    assert!(broken * 10 >= looks * 6, "the sky was broken in only {broken} of {looks} looks, {log}");
}
#[test] fn weather_comes_in_patches() { weather(1, 50) }
#[test] #[ignore] fn weather_comes_in_patches_everywhere() { for seed in [1, 2, 5] { weather(seed, 240) } }
#[test] fn a_poured_pond_settles_and_then_sleeps() {
    let mut w = W::new(1, 10);
    let (x, z) = meadow(&w);
    let y = w.ground(w.k(x, z)) / U;
    w.command(0, x, y, z, 12);
    run(&mut w, 60);
    w.command(2, x, y, z, 10);
    let wet = |w: &W| (-14..=14).flat_map(|c| (-14..=14).map(move |a| (a, c))).map(|(a, c)| w.wat[w.k(x + a, z + c)] as i64).sum::<i64>();
    assert!(wet(&w) > 1000);
    run(&mut w, 500);
    assert!(wet(&w) > 500, "the pit should hold water");
    let levels: Vec<i32> = (-3..=3).map(|a| w.k(x + a, z)).filter(|k| w.wat[*k] as i32 > U).map(|k| w.level(k)).collect();
    assert!(levels.iter().max().unwrap_or(&0) - levels.iter().min().unwrap_or(&0) <= 24, "still water should lie level: {levels:?}");
    even(&w, "in a pond");
}
#[test] fn fire_spreads_through_dry_grass_and_goes_out_in_water() {
    let mut w = W::new(1, 10);
    let (x, z) = meadow(&w);
    let y = w.level(w.k(x, z)) / U;
    w.command(5, x, y, z, 6);
    run(&mut w, 8);
    let first = w.turf.len() + w.burning.len();
    assert!(first > 20, "only {first} places caught fire");
    let mut burnt = 0;
    for _ in 0..30 { run(&mut w, 10); burnt = burnt.max((-24..=24).flat_map(|c| (-24..=24).map(move |a| (a, c))).filter(|(a, c)| { let k = w.k(x + a, z + c); w.ash[k] > 0 || w.flame[k] > 0 }).count()) }
    assert!(burnt > first * 3 / 2, "the fire should spread past where it began: {burnt} from {first}");
    even(&w, "in a fire");
    let k = (0..w.n * w.n).find(|k| w.wat[*k] as i32 > 2 * U).unwrap();
    assert!(!w.kindle(k));
}
#[test] fn a_quake_under_the_sea_floods_the_shore() {
    let mut w = W::new(1, 10);
    run(&mut w, 60);
    let n = w.n as i32;
    let dry: Vec<usize> = (0..w.n * w.n).filter(|k| w.wat[*k] == 0 && w.ground(*k) < (SEA + 3) * U && w.ground(*k) > SEA * U).collect();
    w.command(21, n / 2, 0, n * 7 / 10, 0);
    let mut most = 0;
    for _ in 0..20 { run(&mut w, 15); most = most.max(dry.iter().filter(|k| w.wat[**k] as i32 > U / 4).count()) }
    assert!(most > 200, "only {most} of {} low columns flooded", dry.len());
    even(&w, "in a flood");
}
#[test] fn the_edges_and_the_top_are_safe() {
    let mut w = W::new(1, 10);
    let n = w.n as i32;
    for (x, z) in [(0, 0), (n - 1, 0), (0, n - 1), (n - 1, n - 1), (n / 2, 0), (-50, n + 50)] {
        for kind in 0..8 { for y in [0, SEA, Y as i32 - 1] { w.command(kind, x, y, z, 24) } }
        for kind in 20..24 { w.command(kind, x, 0, z, 0) }
    }
    for _ in 0..12 { w.command(4, n / 2, Y as i32 - 1, n / 2, 24); w.command(1, n / 2, Y as i32 - 1, n / 2, 24); w.command(2, n / 2, Y as i32 - 1, n / 2, 24); run(&mut w, 8) }
    run(&mut w, 200);
    even(&w, "at the edges");
    for k in 0..w.n * w.n { assert!(w.wat[k] >= 0 && w.soil[k] >= 0 && w.rock[k] >= 0 && w.damp[k] >= 0 && w.level(k) <= Y as i32 * U) }
}
#[test] fn a_full_shaft_never_holds_too_much_water() {
    // A deep pit inside a wall, full to the top of the world.
    let mut w = W::new(1, 9);
    let (x, z) = (256, 256);
    for c in -30..=30 { for a in -30..=30 {
        let (k, far) = (w.k(x + a, z + c), a * a + c * c);
        w.smother(k);
        let floor = if far < 24 * 24 { 4 * U } else { 250 * U };
        w.rock[k] = floor as i16; w.soil[k] = 0; w.damp[k] = 0; w.wat[k] = (TOP - floor) as i16;
        w.moved(k);
    } }
    w.ext = w.total();
    // Pour sand around the middle while time stands still. It lifts the water above it,
    // and that water then falls into the middle.
    for _ in 0..60 { for (a, c) in [(16, 0), (11, 11), (0, 16), (-11, 11), (-16, 0), (-11, -11), (0, -16), (11, -11)] {
        let y = w.ground(w.k(x + a, z + c)) / U;
        w.command(1, x + a, y, z + c, 8);
    } }
    even(&w, "under sand");
    for i in 0..300 {
        w.step();
        for k in 0..w.n * w.n { assert!((0..=TOP).contains(&(w.wat[k] as i32)), "{} units at {:?} after {i} ticks", w.wat[k], w.xz(k)) }
    }
    even(&w, "in a full shaft");
}
#[test] fn the_first_totals_count_the_whole_world() {
    let mut w = W::new(1, 10);
    for _ in 0..300 {
        w.look();
        let sea = w.wat.iter().map(|v| *v as i64).sum::<i64>() / U as i64;
        assert!((w.stat[5] as i64 - sea).abs() * 50 < sea, "the page says {} of {sea} at tick {}", w.stat[5], w.tick);
        w.step();
    }
}
#[test] fn rays_never_start_below_their_ceiling() {
    // The page skips empty space with these maps, so nothing may stand above them.
    let mut w = W::new(1, 10);
    run(&mut w, 200);
    w.command(21, 500, 0, 500, 0);
    run(&mut w, 100);
    for _ in 0..20 { w.look(); w.gather(4096, 1 << 20, 0, 0); }
    let s = w.tn * 2;
    for k in 0..w.n * w.n {
        let (x, z) = w.xz(k);
        let i = x as usize / 4 + z as usize / 4 * s;
        assert!(w.level(k) <= w.tops[i * 2 + 1] as i32 * U, "the surface at {x},{z} stands above its ceiling");
        assert!(w.tops[i * 2] >= w.tops[i * 2 + 1] && w.tops[i * 2] == w.roof[i]);
        if k % 7 == 0 { assert!(w.peak(x, z) < w.tops[i * 2] as i32 + 1, "a voxel at {x},{z} stands above its ceiling") }
    }
    let (mut from, mut s) = (0, s);
    while s > 8 {
        let h = s / 2;
        for i in 0..h * h { let (x, z) = (i % h, i / h); for q in 0..4 { assert!(w.roof[from + s * s + i] >= w.roof[from + x * 2 + (q & 1) + (z * 2 + (q >> 1)) * s]) } }
        from += s * s; s = h;
    }
}
#[test] #[ignore] fn days_go_by_in_balance() {
    let mut w = W::new(1, 10);
    w.look();
    let trees = w.trees.len();
    let beasts = w.beasts.len();
    for day in 0..6 {
        run(&mut w, DAY);
        println!("{}", line(&mut w));
        even(&w, &format!("on day {day}"));
        assert!((trees / 3..trees * 3).contains(&w.trees.len()), "trees went from {trees} to {}", w.trees.len());
        assert!((beasts / 4..beasts * 4).contains(&w.beasts.len()), "animals went from {beasts} to {}", w.beasts.len());
        for i in 26..29 { assert!(w.stat[i] > 0, "an animal died out") }
        let sea = w.level(w.k(4, 4));
        assert!((sea - SEA * U).abs() < 4 * U, "the sea moved to {sea}");
    }
}
// How warm and how damp each layer of air is, against what it could hold.
#[test] #[ignore] fn air_by_height() {
    let mut w = W::new(1, 10);
    let all = w.bn * w.bn;
    for look in 0..9 {
        println!("tick {} front {}..{}", w.tick, w.front.iter().min().unwrap(), w.front.iter().max().unwrap());
        for y in 0..AH {
            let open: Vec<usize> = (0..all).map(|b| b + y * all).filter(|i| w.shut[*i] == 0).collect();
            if open.is_empty() { continue }
            let m = |f: &Vec<i32>| open.iter().map(|i| f[*i] as i64).sum::<i64>() / open.len() as i64;
            let room = open.iter().map(|i| (air::sat(w.temp[*i], y as i32, false) / 256 * w.front[*i % all]) as i64).sum::<i64>() / open.len() as i64;
            print!("  y{y} n{} T{} v{} room{} c{};", open.len(), m(&w.temp), m(&w.vap) / 1000, room / 1000, m(&w.cloud) / 1000);
        }
        println!();
        run(&mut w, if look == 0 { 4 } else if look < 4 { 30 } else { 400 });
    }
}

#[test] fn springs_slow_down_as_the_sea_falls() {
    let mut w = W::new(1, 10);
    run(&mut w, 1);
    let full = w.springs.iter().map(|s| s.1 as i64).sum::<i64>();
    assert!(full > 0, "this island needs springs for the test to mean anything");
    let flow = |w: &mut W, fall: i64| { w.store = -w.ocean * fall; let before = w.store; w.tide(); before - w.store };
    assert_eq!(flow(&mut w, 0), full);
    let half = flow(&mut w, 32);
    assert!(half > full / 3 && half < full * 2 / 3, "{half} of {full}");
    assert_eq!(flow(&mut w, 64), 0);
}
// The site test plays the same scene against the built module.
#[test] fn the_scene_matches_its_recorded_digest() {
    let mut w = W::new(5, 9);
    for i in 0..150 {
        match i { 10 => w.command(21, 250, 0, 250, 0), 20 => w.command(22, 0, 0, 0, 0), 30 => w.command(6, 260, 90, 240, 5), 40 => w.command(23, 0, 0, 0, 0), _ => {} }
        w.step();
    }
    assert_eq!(w.digest().to_string(), include_str!("digest.txt").trim(), "if this change is meant to alter the island, record the new digest and rebuild the module");
}

/// What a server would carry: many players walking and digging in one world. Each player
/// is sent the columns and voxels that changed within 112 voxels, ten times a second.
#[test] #[ignore] fn crowd() {
    let shift = std::env::var("SHIFT").ok().and_then(|s| s.parse().ok()).unwrap_or(11);
    for players in [0usize, 100, 1000, 5000] {
        let mut w = W::new(1, shift);
        let (n, bn, tn) = (w.n as i32, w.bn, w.tn);
        run(&mut w, 60);
        let (mut g, mut v) = (w.rock.iter().zip(&w.soil).map(|(a, b)| a + b).collect::<Vec<i16>>(), w.wat.clone());
        w.dirty.fill(0); for t in std::mem::take(&mut w.tiles) { w.tile_dirty[t as usize] = 0 }
        let mut at: Vec<[i32; 2]> = (0..players as i32).map(|i| [hash(i, 1, 9) as i32 & (n - 1), hash(i, 2, 9) as i32 & (n - 1)]).collect();
        let (mut tick, mut diff, mut fan) = (vec![], vec![], vec![]);
        let (mut sent, mut most) = (0u64, 0u64);
        let rounds = 60u32;
        for r in 0..rounds {
            for t in 0..3u32 {
                let a = cpu();
                for (i, p) in at.iter_mut().enumerate() {
                    // A walk of about 20 voxels a second, and one dig or splash every two seconds.
                    let h = hash(i as i32, (r / 20) as i32, 5);
                    if t == 0 { *p = [(p[0] + (h & 3) as i32 - 1).clamp(0, n - 1), (p[1] + (h >> 2 & 3) as i32 - 1).clamp(0, n - 1)] }
                    if (i as u32 + r * 3 + t) % 60 == 0 { let y = w.level(w.k(p[0], p[1])) / U; w.brush([0, 2, 1, 3][(h >> 8 & 3) as usize], p[0], y, p[1], 3) }
                }
                w.step();
                tick.push(cpu() - a);
            }
            // One pass finds what changed. Every player nearby shares the result.
            let a = cpu();
            let mut bytes = vec![0u32; bn * bn];
            for b in 0..bn * bn {
                if w.dirty[b] == 0 { continue }
                w.dirty[b] = 0;
                let mut c = 0;
                for z in 0..B { let k = b % bn * B + (b / bn * B + z) * w.n; for k in k..k + B {
                    let h = w.rock[k] + w.soil[k];
                    if h != g[k] { g[k] = h; c += 2 }
                    if (w.wat[k] - v[k]).abs() > 2 || (w.wat[k] == 0) != (v[k] == 0) { v[k] = w.wat[k]; c += 2 }
                } }
                // A bit for each column says which ones follow.
                if c > 0 { bytes[b] = c + 4 + 256 }
            }
            for t in std::mem::take(&mut w.tiles) { let t = t as usize; w.tile_dirty[t] = 0; let c = t % (tn * tn); bytes[c % tn / 4 + c / tn / 4 * bn] += 516 }
            diff.push(cpu() - a);
            let a = cpu();
            for p in &at {
                let (x, z) = (p[0] / B as i32, p[1] / B as i32);
                let mut s = 0u64;
                for c in (z - 3).max(0)..=(z + 3).min(bn as i32 - 1) { for d in (x - 3).max(0)..=(x + 3).min(bn as i32 - 1) { s += bytes[d as usize + c as usize * bn] as u64 } }
                sent += s; most = most.max(s);
            }
            fan.push(cpu() - a);
        }
        let mid = |v: &mut Vec<f64>, q: usize| { v.sort_by(f64::total_cmp); v[(v.len() * q / 100).min(v.len() - 1)] };
        println!("crowd {players} on {n}x{n}: tick {:.1}/{:.1} ms p50/p95, changes {:.1} ms, sharing {:.2} ms, {:.1} KB/s each on average, {:.1} KB most in one send",
            mid(&mut tick, 50), mid(&mut tick, 95), mid(&mut diff, 50), mid(&mut fan, 50), sent as f64 * 10.0 / (rounds as usize * players.max(1)) as f64 / 1024.0, most as f64 / 1024.0);
    }
}
// Where all the water is, in thousands of voxels, as days go by.
#[test] #[ignore] fn where_the_water_goes() {
    let mut w = W::new(std::env::var("SEED").ok().and_then(|s| s.parse().ok()).unwrap_or(1), 10);
    for look in 0..9 {
        let (mut sea, mut coast, mut high) = (0i64, 0i64, 0i64);
        for b in 0..w.bn * w.bn { for z in 0..B { for x in 0..B {
            let k = b % w.bn * B + x + (b / w.bn * B + z) * w.n;
            let v = w.wat[k] as i64;
            if w.sea[b] != 0 { sea += v } else if w.ground(k) < SEA * U { coast += v } else { high += v }
        } } }
        let sum = |f: &[i16]| f.iter().map(|v| *v as i64).sum::<i64>();
        let t = |v: i64| v / 96_000;
        println!("t{} store {} sea {} coast {} high {} soil {} snow {} grass {} air {} | sea level {} ocean {} awake {} springs {}", w.tick, t(w.store), t(sea), t(coast), t(high), t(sum(&w.damp)), t(sum(&w.snow)),
            t(w.grass.iter().map(|v| *v as i64).sum()), t(w.vap.iter().chain(&w.cloud).map(|v| *v as i64).sum::<i64>() / AF as i64), w.level(w.k(4, 4)) - SEA * U, w.ocean, w.busy, w.springs.len());
        if look < 8 { run(&mut w, 1800) }
    }
}
// The page redraws only what a block reports, so water may never change unannounced.
#[test] fn every_change_to_water_is_reported() {
    let mut w = W::new(7, 9);
    w.storm = 2000;
    let all = w.bn * w.bn;
    w.dirty.fill(0);
    let mut seen = w.wat.clone();
    let mut white: Vec<(i16, u8)> = w.snow.iter().zip(&w.foam).map(|(a, b)| (*a, *b)).collect();
    for _ in 0..500 {
        w.step();
        for b in 0..all {
            let (x, z) = (b % w.bn * B, b / w.bn * B);
            let told = w.dirty[b] & 1 != 0;
            for q in z..z + B { let k = x + q * w.n; if told { seen[k..k + B].copy_from_slice(&w.wat[k..k + B]) } else { assert!(seen[k..k + B] == w.wat[k..k + B], "block {b} changed its water in silence at tick {}", w.tick) } }
            for q in z..z + B { for k in x + q * w.n..x + q * w.n + B {
                let now = (w.snow[k], w.foam[k]);
                if w.dirty[b] & 4 != 0 { white[k] = now } else { assert!(white[k] == now, "block {b} changed its snow or foam in silence at tick {}: {:?} to {now:?}", w.tick, white[k]) }
            } }
            w.dirty[b] = 0;
        }
    }
}
// What the air holds as the weather wanders.
#[test] #[ignore] fn how_the_sky_fills() {
    let mut w = W::new(std::env::var("SEED").ok().and_then(|s| s.parse().ok()).unwrap_or(2), 10);
    let all = w.bn * w.bn;
    for _ in 0..24 {
        run(&mut w, 800);
        let t = |f: &[i32]| f.iter().map(|v| *v as i64).sum::<i64>() / AF as i64 / 96_000;
        let mean = w.front.iter().sum::<i32>() / all as i32;
        let low = w.front.iter().filter(|f| **f < 200).count() * 100 / all;
        let sky: Vec<_> = (0..AH).map(|y| w.cloud[y * all..(y + 1) * all].iter().filter(|c| **c > 12_000).count() * 100 / all).collect();
        let cover = (0..all).filter(|b| (0..AH).any(|y| w.cloud[b + y * all] > 12_000)).count() * 100 / all;
        println!("t{} front mean {mean} heavy {low}% | vapor {} cloud {} cover {cover}% | rain {}% | wind {:?} drift {:?} | by layer {sky:?}", w.tick, t(&w.vap), t(&w.cloud), w.rain.iter().filter(|r| **r > 0).count() * 100 / all, w.wind, w.drift);
    }
}
