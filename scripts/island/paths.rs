// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Survey a coarse grid. Joining towns on their own gates lets each place keep a
// legible street plan. Road cost pays for bends, excavation and wet crossings.
use super::*;
use std::cmp::Reverse;
use std::collections::BinaryHeap;

const STRIDE: i32 = 8;
const MARGIN: i32 = 16;

impl Site {
    fn distance(self, x: i32, z: i32) -> i32 {
        ((x - self.x).abs() - self.a).max((z - self.z).abs() - self.b).max(0)
    }
    fn gates(self) -> [(i32, i32); 4] {
        [(self.x - self.a, self.z), (self.x + self.a, self.z), (self.x, self.z - self.b), (self.x, self.z + self.b)]
    }
}

// Start near navigable water, then look for dry, buildable sites spread across
// the island. Smaller maps have fewer blocks, not smaller doors or lanes.
pub(super) fn survey(w: &W) -> Vec<Site> {
    let n = w.n as i32;
    let family = w.seed as usize % 8;
    let want = [5, 4, 4, 4, 3, 4, 5, 7][family].min(2 + n / 256);
    let mut sites: Vec<Site> = vec![];
    for i in 0..want {
        let size = if i == 0 {
            (n / 512).clamp(1, 3)
        } else if n >= 1024 {
            1 + (family == 7 && i < 3) as i32
        } else {
            0
        };
        let (a, b) = match size {
            0 => (24, 32),
            1 => (48, 40),
            2 => (96, 40),
            _ if family == 4 || family == 3 => (96, 40),
            _ => (96, 80),
        };
        let mut best = None;
        let mut score = i32::MIN;
        for z in (b + 24..n - b - 23).step_by(STRIDE as usize) {
            for x in (a + 24..n - a - 23).step_by(STRIDE as usize) {
                let k = w.k(x, z);
                // The port must have two free grid steps east of its gate.
                // The first crosses the curb, the second can turn inland.
                if i == 0 && (x + a + 2 * STRIDE + MARGIN > n || (n == 256 && x > 104)) {
                    continue;
                }
                let offshore = w.wat[k] > 0 || w.ground(k) > 140 * U;
                if offshore && i > 1 {
                    continue;
                }
                if sites.iter().any(|s| (s.x - x).abs() < s.a + a + 32 && (s.z - z).abs() < s.b + b + 32) {
                    continue;
                }
                let spacing =
                    sites.iter().map(|s| land::root((x - s.x).pow(2) + (z - s.z).pow(2))).min().unwrap_or(0);
                let y = (w.ground(k) / U).clamp(SEA + 3, SEA + 45);
                let mut cost = 0;
                let mut sea = 0;
                for dx in [-a - 12, -a / 2, 0, a / 2, a + 12] {
                    for dz in [-b - 12, -b / 2, 0, b / 2, b + 12] {
                        let p = w.k(x + dx, z + dz);
                        let cut = (w.ground(p) / U - y).abs();
                        cost += cut.min(24) + (cut - 22).max(0) / 2;
                        sea += (w.wat[p] > 2 * U as i16) as i32;
                    }
                }
                // A little exposed coast is useful for the port, deep water
                // beneath the whole town would require too much fill.
                let coast = if i == 0 {
                    let approach = w.k(x + a + 20, z);
                    let west = w.k(x - a - 20, z);
                    420 * sea.min(1)
                        - 24 * (sea - 4).max(0)
                        - (y - SEA) * 9
                        - (w.ground(approach) / U - y).abs() * 8
                        + if w.wat[west] > U as i16 { 140 } else { 0 }
                        - x * 135 / n
                } else {
                    -sea * 24 + (y - SEA) * if i == 1 { 2 } else { 0 }
                };
                let merit = (spacing * 1050 / n).min(460) - cost - 10000 * offshore as i32
                    + coast
                    + (hash(x, z, w.seed) % 35) as i32;
                if merit <= score {
                    continue;
                }
                // Leave room for an approach to climb to the square, including
                // when a crossing has to bridge two shores at different heights.
                let mut level = y;
                for s in &sites {
                    let gap = ((x - s.x).abs() - s.a - a).max((z - s.z).abs() - s.b - b).max(0);
                    let rise = (gap - 14).max(0) / 12;
                    level = level.clamp(s.y - rise, s.y + rise);
                }
                best = Some(Site { x, z, a, b, y: level });
                score = merit;
            }
        }
        if let Some(s) = best {
            sites.push(s)
        }
    }
    if sites.is_empty() {
        sites.push(Site { x: n / 2, z: n / 2, a: 48, b: 40, y: SEA + 3 });
    }
    // Multiple nearby sites constrain one another. Relax all approaches so
    // adjusting a late site never invalidates the previous site's bound.
    for _ in 0..sites.len() {
        for i in 0..sites.len() {
            for j in 0..sites.len() {
                let (a, b) = (sites[i], sites[j]);
                let gap = ((a.x - b.x).abs() - a.a - b.a).max((a.z - b.z).abs() - a.b - b.b);
                sites[i].y = a.y.min(b.y + (gap - 14).max(0) / 12);
            }
        }
    }
    sites
}

struct Way {
    from: usize,
    to: usize,
    cost: i32,
    chain: Vec<usize>,
}

pub(super) fn plan(w: &W, sites: &[Site], road: &mut [u8]) -> (Vec<Route>, Vec<(usize, usize)>, Vec<i16>) {
    let n = w.n as i32 / STRIDE;
    let size = (n * n) as usize;
    let at = |x: i32, z: i32| (x / STRIDE + z / STRIDE * n) as usize;
    let point = |k: usize| (k as i32 % n * STRIDE, k as i32 / n * STRIDE);
    let gates: Vec<_> = sites.iter().map(|s| s.gates().map(|(x, z)| at(x, z))).collect();
    let mut grid = vec![0; size];
    let mut water = vec![0; size];
    for k in 0..size {
        let (x, z) = point(k);
        if x.min(z).min(w.n as i32 - x).min(w.n as i32 - z) < MARGIN || sites.iter().any(|s| s.distance(x, z) <= 12)
        {
            continue;
        }
        let index = w.k(x, z);
        grid[k] = w.level(index).max((SEA + 2) * U);
        water[k] = w.wat[index] as i32 / U;
    }
    for (s, g) in sites.iter().zip(&gates) {
        for &k in g {
            grid[k] = s.y * U;
            let (x, z) = point(k);
            grid[at(x + (x - s.x).signum() * STRIDE, z + (z - s.z).signum() * STRIDE)] = s.y * U;
        }
    }
    let mut ways = vec![];
    for from in 0..sites.len() - 1 {
        let mut dist = vec![i32::MAX; size];
        let mut prev = vec![usize::MAX; size];
        let mut heap = BinaryHeap::new();
        for &k in &gates[from] {
            // Driving straight from the quay leads out onto a highway.
            if from == 0 && k != gates[0][1] {
                continue;
            }
            dist[k] = 0;
            heap.push(Reverse((0, k)));
        }
        while let Some(Reverse((cost, k))) = heap.pop() {
            if dist[k] != cost {
                continue;
            }
            for d in [1, -1, n, -n, n + 1, n - 1, 1 - n, -1 - n] {
                let q = (k as i32 + d) as usize;
                if grid[q] == 0 {
                    continue;
                }
                let len = if d.abs() == 1 || d.abs() == n { 10 } else { 14 };
                let cut = (grid[q] - grid[k]).abs() / (len * 5);
                let bend = if prev[k] != usize::MAX && prev[k] as i32 + d != k as i32 { 13 } else { 0 };
                let wet = if water[q] > 0 { 42 + water[q] * 2 } else { 0 };
                let next = cost + len + cut.min(200).pow(2) / 5 + bend + wet;
                if next < dist[q] {
                    dist[q] = next;
                    prev[q] = k;
                    heap.push(Reverse((next, q)));
                }
            }
        }
        for to in from + 1..sites.len() {
            let mut k = *gates[to].iter().min_by_key(|&&k| dist[k]).unwrap();
            if dist[k] == i32::MAX {
                continue;
            }
            let mut way = Way { from, to, cost: dist[k], chain: vec![] };
            while k != usize::MAX {
                way.chain.push(k);
                k = prev[k]
            }
            way.chain.reverse();
            ways.push(way);
        }
    }
    // Connect every district, then admit a return route only if it opens new
    // ground. Otherwise two purported alternatives share the same bottleneck.
    ways.sort_unstable_by_key(|p| (p.cost, p.from, p.to));
    let mut labels: Vec<_> = (0..sites.len()).collect();
    let mut used = vec![false; size];
    let mut routes = vec![];
    let mut pipes = vec![];
    let mut deck = vec![0i16; road.len()];
    let mut offset = vec![u8::MAX; road.len()];
    let mut extra = if w.seed % 8 == 7 { 3 } else { 1 };
    for pass in 0..2 {
        for way in &ways {
            let (a, b) = (labels[way.from], labels[way.to]);
            if pass == 0 {
                if a == b {
                    continue;
                }
                for id in &mut labels {
                    if *id == b {
                        *id = a
                    }
                }
            } else {
                if extra == 0 || way.chain.iter().filter(|&&k| !used[k]).count() * 5 < way.chain.len() * 2 {
                    continue;
                }
                extra -= 1;
            }
            let mut path = Vec::new();
            for &k in &way.chain {
                let (x, z) = point(k);
                path.push([x, z, grid[k]]);
                used[k] = true;
            }
            // A quadratic B-spline rounds corners. Refine until adjacent
            // samples are roughly a voxel apart and preserve both gates.
            for _ in 0..4 {
                let mut fine = vec![path[0]];
                for pair in path.windows(2) {
                    let (a, b) = (pair[0], pair[1]);
                    for f in [1, 3] {
                        fine.push(std::array::from_fn(|i| (a[i] * (4 - f) + b[i] * f + 2) / 4))
                    }
                }
                fine.push(*path.last().unwrap());
                path = fine;
            }
            let mut route = Route { from: way.from, to: way.to, line: vec![], blocked: 0 };
            for (i, &[x, z, y]) in path.iter().enumerate() {
                let k = w.k(x, z);
                if route.line.last() == Some(&k) {
                    continue;
                }
                let center = route.line.len();
                route.line.push(k);
                let wet = w.ground(k) < (SEA + 1) * U || w.wat[k] > 0;
                if center % 8 == 0 && wet {
                    let p = path[i.saturating_sub(10)];
                    let q = path[(i + 10).min(path.len() - 1)];
                    let (dx, dz) = (q[0] - p[0], q[1] - p[1]);
                    let m = land::root(dx * dx + dz * dz).max(1);
                    let (a, b) = (dz * 12 / m, -dx * 12 / m);
                    if w.flat(x + a, z + b) && w.flat(x - a, z - b) {
                        pipes.push((w.k(x + a, z + b), w.k(x - a, z - b)));
                    }
                }
                for dz in -9..=9 {
                    for dx in -9..=9 {
                        let dist = dx * dx + dz * dz;
                        if dist > 81 {
                            continue;
                        }
                        let p = w.k(x + dx, z + dz);
                        if offset[p] as i32 <= dist {
                            continue;
                        }
                        offset[p] = dist as u8;
                        deck[p] = y as i16;
                        road[p] = match dist {
                            0 if center % 14 < 7 => 2,
                            37..=50 => 3,
                            57.. => 7,
                            _ if wet => 4,
                            _ => 1,
                        };
                    }
                }
            }
            routes.push(route);
        }
    }
    grade(w, sites, road, &mut deck);
    pipes.retain(|&(a, b)| road[a] == 0 && road[b] == 0);
    (routes, pipes, deck)
}

// The tightest cones above and below the sampled profile are Lipschitz. Their
// midpoint bounds grade in both directions through every merge and crossing.
// Two Manhattan passes cover the grid, independent of the number of routes.
fn grade(w: &W, sites: &[Site], road: &[u8], deck: &mut [i16]) {
    let n = w.n;
    let mut lo = deck.to_vec();
    let mut hi: Vec<_> = deck.iter().map(|&h| if h > 0 { h } else { i16::MAX }).collect();
    for k in 0..deck.len() {
        for d in [1, n] {
            if k < d || (d == 1 && k % n == 0) {
                continue;
            }
            lo[k] = lo[k].max(lo[k - d] - 10);
            hi[k] = hi[k].min(hi[k - d].saturating_add(10));
        }
    }
    for k in (0..deck.len()).rev() {
        for d in [1, n] {
            if k + d >= deck.len() || (d == 1 && k % n == n - 1) {
                continue;
            }
            lo[k] = lo[k].max(lo[k + d] - 10);
            hi[k] = hi[k].min(hi[k + d].saturating_add(10));
        }
        if road[k] == 0 {
            continue;
        }
        let mut y = (lo[k] as i32 + hi[k] as i32) / 2;
        let (x, z) = w.xz(k);
        for s in sites {
            let rise = (s.distance(x, z) - 7).max(0) * 10;
            y = y.clamp(s.y * U - rise, s.y * U + rise);
        }
        deck[k] = y as i16;
    }
}

// Blend the cut back into the hillside over a wide shoulder. Propagate a
// weighted average of the nearest elevations rather than making vertical
// cliffs along a one-column terrain edit. Keep the sea level at low banks.
pub(super) fn shoulders(w: &mut W, road: &[u8], deck: &mut [i16]) {
    let n = w.n;
    let mut band = Vec::new();
    for k in n..n * n - n {
        if road[k] > 0 && [k - 1, k + 1, k - n, k + n].iter().any(|&j| road[j] == 0) {
            band.push(k)
        }
    }
    let mut layer = vec![u8::MAX; road.len()];
    for &k in &band {
        layer[k] = 0
    }
    let mut next = Vec::new();
    for d in 1..=44u8 {
        for &k in &band {
            for j in [k - 1, k + 1, k - n, k + n] {
                if layer[j] != u8::MAX
                    || road[j] != 0
                    || j % n < 2
                    || j % n >= n - 2
                    || j < n * 2
                    || j >= n * (n - 2)
                {
                    continue;
                }
                layer[j] = d;
                next.push(j);
            }
        }
        for &k in &next {
            let (mut sum, mut count) = (0, 0);
            for j in [k - 1, k + 1, k - n, k + n, k - 1 - n, k - 1 + n, k + 1 - n, k + 1 + n] {
                if layer[j] < d {
                    sum += deck[j] as i32;
                    count += 1
                }
            }
            let y = sum / count;
            deck[k] = y as i16;
            let g = w.ground(k);
            let level = w.level(k);
            let span = if g <= SEA * U {
                (8 + (y - SEA * U).max(0) / U).min(45)
            } else {
                (12 + (g - y).abs() / U).min(45)
            };
            if d as i32 >= span {
                continue;
            }
            let f = d as i32 * 256 / span;
            let weight = f * f * (768 - f * 2) / 65536;
            let grade = y + (g - y) * weight / 256;
            let soil = (w.soil[k] as i32).min(grade - 3 * U);
            w.rock[k] = (grade - soil) as i16;
            w.soil[k] = soil as i16;
            w.damp[k] = w.damp[k].min(w.cap(k) as i16);
            w.wat[k] = if w.wat[k] > 0 { (level - grade).max(0) as i16 } else { 0 };
            if y < g && grade < 150 * U {
                w.snow[k] = 0
            }
        }
        band.clear();
        std::mem::swap(&mut band, &mut next);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_eastern_shoal_cannot_trap_the_port_against_the_map_edge() {
        let mut w = W::blank(1, 9);
        w.wat.fill((SEA * U) as i16);
        let east = w.k(440, 256);
        w.rock[east] = ((SEA + 3) * U) as i16;
        w.wat[east] = 0;
        let sites = survey(&w);
        assert!(sites[0].x + sites[0].a + 2 * STRIDE + MARGIN <= w.n as i32);
        let mut road = vec![0; w.n * w.n];
        let (routes, _, _) = plan(&w, &sites, &mut road);
        assert!(routes.iter().any(|route| route.from == 0));
    }
}
