// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

use super::*;
use land::hash;
#[path = "district.rs"]
mod district;
#[path = "paths.rs"]
mod paths;
#[cfg(any(cities, test))]
#[path = "geography.rs"]
mod geography;
#[cfg(any(cities, test))]
#[path = "architecture.rs"]
mod architecture;
#[cfg(any(cities, test))]
#[path = "urban.rs"]
mod urban;

#[derive(Default)]
pub struct Town {
    pub(super) road: Vec<u8>,
    travel: [i32; 16],
    low_road: [i32; 4],
    closures: Vec<[i32; 4]>,
    sites: Vec<Site>,
    routes: Vec<Route>,
    pipes: Vec<(usize, usize)>,
    drains: Vec<(usize, usize)>,
    pub(super) drain_after: u32,
    lots: Vec<district::Lot>,
    lights: Vec<(i32, i32, i32)>,
    gardens: Vec<(i32, i32)>,
    depots: Vec<Depot>,
    #[cfg(any(cities, test))]
    urban: urban::Urban,
    #[cfg(any(cities, test))]
    civic: Option<urban::Civic>,
}

#[derive(Clone, Copy, Default)]
struct Depot {
    waiting: i32,
    stock: i32,
    connected: bool,
}

#[derive(Clone, Copy)]
struct Site {
    x: i32,
    z: i32,
    a: i32,
    b: i32,
    y: i32,
}

struct Route {
    from: usize,
    to: usize,
    line: Vec<usize>,
    blocked: u8,
}

impl W {
    // Surface codes shared with the shader. 1-6 are wheel lanes (asphalt,
    // yellow stripe, edge line, crossing deck, cobbles, zebra crossing),
    // 7-9 are sidewalks, stone pads and timber quays.
    pub fn road(&self, k: usize) -> u8 {
        self.town.road.get(k).copied().unwrap_or(0)
    }
    pub fn pave(&mut self, k: usize, road: u8) {
        if self.town.road.is_empty() {
            self.town.road.resize(self.n * self.n, 0)
        }
        self.town.road[k] = road;
        self.dirty_ground(k);
    }
    // Truck and skiff (x,z,yaw in milliradians), market x,z, occupied lots,
    // total lots, open routes, total routes, waiting, delivered, ruins, towns.
    pub fn travel(&self) -> [i32; 16] {
        self.town.travel
    }

    pub fn settle(&mut self) {
        let mut town = Town { sites: paths::survey(self), road: vec![0; self.n * self.n], ..Default::default() };
        let (routes, pipes, mut deck) = paths::plan(self, &town.sites, &mut town.road);
        town.routes = routes;
        town.pipes = pipes;

        // Grade the streets, quays and blocks before vegetation takes root.
        for s in &town.sites {
            for z in -s.b - 7..=s.b + 7 {
                for x in -s.a - 7..=s.a + 7 {
                    let k = self.k(s.x + x, s.z + z);
                    let (u, v) = (x.abs(), z.abs());
                    let dx = (u % 48).min(48 - u % 48).min((s.a - u).abs());
                    let dz = (v % 40).min(40 - v % 40).min((s.b - v).abs());
                    // Preserve the entry to each highway where it meets the belt.
                    if (u > s.a + 5 || v > s.b + 5) && town.road[k] != 0 {
                        continue;
                    }
                    deck[k] = (s.y * U) as i16;
                    town.road[k] = if v <= 7 {
                        if (8..=10).contains(&dx) && v % 2 == 0 {
                            6
                        } else if dx <= 6 {
                            1
                        } else if v == 0 && x.rem_euclid(14) < 7 {
                            2
                        } else if v == 7 {
                            3
                        } else {
                            1
                        }
                    } else if dx <= 5 || dz <= 5 {
                        if dx.min(dz) == 0 && dx.max(dz) > 7 && (x + z).rem_euclid(12) < 5 {
                            3
                        } else {
                            5
                        }
                    } else if dx <= 7 || dz <= 7 || v <= 10 {
                        7
                    } else if z > 0 && s.x == town.sites[0].x && s.z == town.sites[0].z {
                        9
                    } else {
                        8
                    };
                }
            }
        }
        for k in 0..deck.len() {
            if town.road[k] == 0 {
                continue;
            }
            self.rock[k] = deck[k];
            self.soil[k] = 0;
            self.wat[k] = 0;
            self.damp[k] = 0;
            self.snow[k] = 0;
            self.sand[k] = 0;
        }
        paths::shoulders(self, &town.road, &mut deck);
        drop(deck);
        let port = town.sites[0];
        // The first 3 lanes stay clear for the truck and the glider launch.
        let truck = port.x - port.a / 2;
        let (x, z, heading) = self.moor(truck, port.z);
        let end =
            town.sites.iter().skip(1).min_by_key(|s| (s.x - truck).pow(2) + (s.z - port.z).pow(2)).unwrap_or(&port);
        town.travel = [
            truck,
            port.z,
            0,
            x,
            z,
            heading,
            end.x,
            end.z,
            0,
            0,
            town.routes.len() as i32,
            town.routes.len() as i32,
            0,
            0,
            0,
            town.sites.len() as i32,
        ];
        town.depots.resize(town.sites.len(), Depot::default());
        self.town = town;
        self.district();
        self.quay(port, x, z, heading);
        self.plan_drains();
        self.town.closures.resize(self.town.routes.len(), [0; 4]);
        // A low causeway away from a junction is a good place to try a flood.
        // Keep the same point after reopening so the player can find it again.
        let mut best = None;
        for route in &self.town.routes {
            for (i, &k) in route.line.iter().enumerate() {
                let (x, z) = self.xz(k);
                let dry = D4.iter().all(|&(a, b)| {
                    let (u, v) = (x + a * 18, z + b * 18);
                    !self.flat(u, v) || self.wat[self.k(u, v)] == 0
                });
                let rank =
                    (dry, i.min(route.line.len() - 1 - i) < 14, self.ground(k), i.abs_diff(route.line.len() / 2));
                if best.is_none_or(|prior| rank < prior) {
                    best = Some(rank);
                    self.town.low_road = self.route_point(route, i, 1);
                }
            }
        }
    }

    // Find a straight run into the open sea before committing to a berth.
    fn moor(&self, x: i32, z: i32) -> (i32, i32, i32) {
        let mut score = i32::MAX;
        let mut dock = (16, 16, 0);
        for distance in [60, 22, 6] {
            for r in (0..self.n as i32).step_by(4) {
                if r * r >= score {
                    break;
                }
                for q in (-r..r).step_by(4) {
                    for (a, b) in [(x + q, z - r), (x + r, z + q), (x - q, z + r), (x - r, z - q)] {
                        let cost = r * r + q * q;
                        if cost >= score
                            || !self.flat(a - 8, b - 8)
                            || !self.flat(a + 8, b + 8)
                            || self.wat[self.k(a, b)] < 3 * U as i16
                        {
                            continue;
                        }
                        for (dx, dz, heading) in [(1, 0, 0), (0, 1, 1571), (-1, 0, 3142), (0, -1, -1571)] {
                            if !self.flat(a + dx * (distance + 2), b + dz * (distance + 2)) {
                                continue;
                            }
                            let open = (-5..=distance).all(|l| {
                                (-3..=3).all(|d| {
                                    let k = self.k(a + dx * l - dz * d, b + dz * l + dx * d);
                                    self.wat[k] >= 3 * U as i16 && self.level(k) == SEA * U
                                })
                            });
                            if open {
                                score = cost;
                                dock = (a, b, heading);
                                break;
                            }
                        }
                    }
                }
            }
            if score != i32::MAX {
                break;
            }
        }
        dock
    }

    // Report the same observation used for freight. A current closure
    // takes priority over a road waiting for three dry dispatches.
    pub fn crossing(&self) -> [i32; 4] {
        let mut point = self.town.low_road;
        for &stop in &self.town.closures {
            match stop[2] {
                2..=4 => return stop,
                5 => point = stop,
                _ => {}
            }
        }
        point
    }

    fn route_point(&self, route: &Route, i: usize, state: i32) -> [i32; 4] {
        let (x, z) = self.xz(route.line[i]);
        let (a, b) = self.xz(route.line[i.saturating_sub(6)]);
        let (c, d) = self.xz(route.line[(i + 6).min(route.line.len() - 1)]);
        // Approximate the tangent in milliradians from +x toward +z.
        // Folding to one octant keeps both the ratio and the arithmetic bounded.
        let (dx, dz) = ((c - a).abs(), (d - b).abs());
        let ratio = dx.min(dz) * 1000 / dx.max(dz).max(1);
        let mut angle = ratio * (785 + 273 * (1000 - ratio) / 1000) / 1000;
        if dz > dx {
            angle = 1571 - angle
        }
        if c < a {
            angle = 3142 - angle
        }
        if d < b {
            angle = -angle
        }
        [x, z, state, angle]
    }

    fn route_blockage(&self, k: usize) -> Option<i32> {
        if !(1..=6).contains(&self.road(k)) {
            return Some(3);
        }
        if self.wat[k] > U as i16 / 3 {
            return Some(2);
        }
        let (x, z) = self.xz(k);
        let ground = (self.ground(k) + U - 1) / U;
        (self.lava[k] > 0 || (ground..ground + 4).any(|y| self.solid(x, y, z))).then_some(4)
    }

    // Inspect actual street samples. A load needs an intact roadbed, four
    // voxels of headroom, and water below the hubs. Wait for three quiet
    // samples after a flood to avoid dispatching a load between waves.
    fn dispatch(&mut self) {
        let mut available = 0;
        for i in 0..self.town.routes.len() {
            let route = &self.town.routes[i];
            let blocked = route
                .line
                .iter()
                .enumerate()
                .find_map(|(j, &k)| self.route_blockage(k).map(|state| self.route_point(route, j, state)));
            let cooldown = if blocked.is_some() { 3 } else { route.blocked.saturating_sub(1) };
            if let Some(stop) = blocked {
                self.town.closures[i] = stop;
            } else {
                self.town.closures[i][2] = if cooldown > 0 { 5 } else { 0 };
            }
            self.town.routes[i].blocked = cooldown;
            available += (cooldown == 0) as i32;
        }
        self.town.travel[10] = available;
        let depots = &mut self.town.depots;
        for depot in depots.iter_mut() {
            depot.connected = false
        }
        depots[0].connected = true;
        for _ in 1..depots.len() {
            for r in &self.town.routes {
                if r.blocked == 0 && (depots[r.from].connected || depots[r.to].connected) {
                    depots[r.from].connected = true;
                    depots[r.to].connected = true;
                }
            }
        }
        let mut landed = 0;
        for depot in depots.iter_mut().skip(1) {
            depot.waiting = (depot.waiting + 1).min(256);
            if depot.connected {
                let sent = depot.waiting.min(3);
                depot.waiting -= sent;
                depot.stock = (depot.stock + sent).min(12);
                landed += sent;
            }
        }
        depots[0].stock = (depots[0].stock + landed).min(12);
        self.town.travel[12] = depots.iter().map(|d| d.waiting).sum();
        self.town.travel[13] = self.town.travel[13].saturating_add(landed);
        // One crew per site. Reserve two loads for each new stage and leave
        // them in storage if the pad has flooded or someone else built there.
        for site in 0..self.town.depots.len() {
            let depot = self.town.depots[site];
            if !depot.connected || depot.stock < 2 || (site == 0 && landed == 0) {
                continue;
            }
            for i in 0..self.town.lots.len() {
                let mut lot = self.town.lots[i];
                if lot.site != site || lot.finished() || lot.ruined || !lot.clear(self) {
                    continue;
                }
                lot.advance(self);
                if lot.finished() {
                    self.town.travel[8] += 1
                }
                self.town.lots[i] = lot;
                self.town.depots[site].stock -= 2;
                break;
            }
        }
    }

    // Each eight-by-eight paved catchment has one storm sewer. Survey
    // downhill for an outfall on open ground, preferring a short pipe
    // when two banks have similar elevations. Leave closed basins alone.
    fn plan_drains(&mut self) {
        for z in (0..self.n).step_by(T) {
            for x in (0..self.n).step_by(T) {
                let k = x + z * self.n;
                let Some(start) = (0..T * T).map(|i| k + i % T + i / T * self.n).find(|&i| self.road(i) != 0) else {
                    continue;
                };
                let (mut best, mut out) = (self.ground(start), None);
                // A trunk can span the largest port (206 columns). Pay
                // one unit of fall per column of pipe. Spread mouths along
                // the bank so neighboring blocks don't share a single jet.
                let offset = hash(x as i32, z as i32, self.seed);
                let cx = (x + offset as usize % T) as i32;
                let cz = (z + (offset >> 8) as usize % T) as i32;
                for r in (16..=240).step_by(16) {
                    for (a, b) in [(1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, 1), (-1, -1), (1, -1)] {
                        let (p, q) = (cx + a * r, cz + b * r);
                        if !self.flat(p, q) {
                            continue;
                        }
                        let j = self.k(p, q);
                        let cost = self.level(j) + if a * b == 0 { r } else { r * 7 / 5 };
                        if self.road(j) == 0 && cost < best {
                            best = cost;
                            out = Some(j);
                        }
                    }
                }
                if let Some(out) = out {
                    self.town.drains.push((k, out));
                }
            }
        }
    }

    // Spread the work over eight ticks. A rough surface retains small
    // puddles. The inlet capacity and the receiving water level limit
    // discharge, so a cloudburst or a submerged outlet can flood a road.
    fn runoff(&mut self) {
        for i in 0..self.town.drains.len() {
            let (base, out) = self.town.drains[i];
            let row = (self.tick as usize + i) % T;
            let k = base + row * self.n;
            if self.road(out) != 0 {
                continue;
            }
            for from in k..k + T {
                let road = self.road(from);
                if road == 0 {
                    continue;
                }
                let retained = if road == 5 { 5 } else { 2 };
                let excess = self.wat[from] as i32 - retained;
                if excess <= 0 {
                    continue;
                }
                let head = self.level(from) - self.level(out);
                let flow = excess.min(6).min(head / 2).min(TOP - self.level(out));
                if flow > 0 {
                    self.wat[from] -= flow as i16;
                    self.wat[out] += flow as i16;
                    self.wet(from);
                    self.wet(out);
                }
            }
        }
    }

    pub(super) fn clock(&self) -> u32 {
        #[cfg(any(cities, test))]
        if let Some(c) = self.town.civic {
            return c.clock;
        }
        self.tick
    }

    pub fn town_step(&mut self) {
        if self.town.sites.is_empty() {
            return;
        }
        self.inspect_buildings();
        if self.tick > self.town.drain_after {
            self.runoff();
        }
        #[cfg(any(cities, test))]
        let physical_dispatch = self.town.civic.is_none();
        #[cfg(not(any(cities, test)))]
        let physical_dispatch = true;
        if physical_dispatch && self.tick % 90 == 0 {
            self.dispatch()
        }
        #[cfg(any(cities, test))]
        if !self.town.urban.parcels.is_empty() {
            self.city_step()
        }
        // Culverts exchange a limited flow along the difference in head. Once
        // both mouths are level they stay asleep like ordinary wet columns.
        if self.tick % 4 == 0 {
            for i in 0..self.town.pipes.len() {
                let (a, b) = self.town.pipes[i];
                let (from, to) = if self.level(a) > self.level(b) { (a, b) } else { (b, a) };
                let flow = ((self.level(from) - self.level(to)) / 6).min(self.wat[from] as i32).min(2 * U);
                if flow > 0 {
                    self.wat[from] -= flow as i16;
                    self.wat[to] += flow as i16;
                    self.wet(from);
                    self.wet(to);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paved_blocks_shed_runoff_but_hold_a_film_and_can_flood() {
        let mut w = W::new(1, 9);
        let [x, z, ..] = w.travel();
        let k = w.k(x, z);
        let total = w.total();
        let mut area = vec![];
        for p in -12..=12 {
            for q in -5..=5 {
                let i = w.k(x + p, z + q);
                assert!((1..=6).contains(&w.road(i)));
                w.pour(i, U / 2);
                area.push(i);
            }
        }
        let wet = total + area.len() as i64 * (U / 2 * AF) as i64;
        assert_eq!(w.route_blockage(k), Some(2));
        // The outlet needs to empty into the harbor. Leave out the
        // weather so rain and evaporation cannot affect this measurement.
        for _ in 0..8 {
            w.tick += 1;
            w.tide();
            w.town_step();
        }
        assert_eq!(w.route_blockage(k), Some(2), "a flood cannot drain in one pass");
        for _ in 0..152 {
            w.tick += 1;
            w.tide();
            w.town_step();
        }
        assert_eq!(w.total(), wet);
        assert!(area.iter().all(|&i| w.wat[i] <= 8), "only a film remains on the street");
        assert_eq!(w.route_blockage(k), None);
    }

    #[test]
    fn high_tailwater_or_a_removed_street_stops_its_drain() {
        let mut w = W::blank(1, 8);
        let (k, out) = (w.k(64, 80), w.k(48, 80));
        w.town.drains.push((k, out));
        w.pave(k, 5);
        w.rock[k] = 10 * U as i16;
        w.wat[k] = 10;
        w.wat[out] = 11 * U as i16;
        w.tick = 1600;
        w.runoff();
        assert_eq!(w.wat[k], 10);
        w.wat[out] = 0;
        w.dirty.fill(0);
        let before = w.total();
        w.runoff();
        assert_eq!((w.wat[k], w.wat[out]), (5, 5));
        assert_eq!(w.total(), before);
        for j in [k, out] {
            assert_ne!(w.dirty[w.block_of(j)] & 1, 0);
            assert!(w.awake[w.block_of(j)] > 0);
        }
        w.pave(k, 0);
        w.wat[k] = 20;
        w.runoff();
        assert_eq!(w.wat[k], 20);
    }

    #[test]
    fn landings_and_road_grades() {
        for seed in 0..8 {
            let w = W::new(seed, 9);
            let travel = w.travel();
            // The road leading out from the launch is the eastern trunk.
            assert!(w
                .town
                .routes
                .iter()
                .any(|r| r.from == 0 && r.line.first().is_some_and(|&k| w.xz(k).0 > w.town.sites[0].x)));
            assert!(travel[15] >= 2);
            assert!(travel[10] >= travel[15] - 1);
            assert!(w.wat[w.k(travel[3], travel[4])] >= 3 * U as i16);
            for dx in -20..=54 {
                let k = w.k(travel[0] + dx, travel[1]);
                assert!((1..=6).contains(&w.road(k)));
            }
            for route in &w.town.routes {
                for pair in route.line.windows(2) {
                    let (a, b) = (w.xz(pair[0]), w.xz(pair[1]));
                    let distance = (a.0 - b.0).abs() + (a.1 - b.1).abs();
                    assert!(
                        (w.ground(pair[0]) - w.ground(pair[1])).abs() <= 10 * distance,
                        "seed {seed} step {a:?} to {b:?}, {} to {}",
                        w.ground(pair[0]),
                        w.ground(pair[1])
                    );
                    assert!((1..=6).contains(&w.road(pair[0])));
                }
            }
        }
    }

    #[test]
    fn crossing_follows_damage_obstruction_water_and_reopening() {
        assert_eq!(W::blank(1, 8).crossing(), [0; 4]);
        let mut w = W::new(5, 9);
        let open = w.crossing();
        assert_eq!(open[2], 1);
        assert!(open[3].abs() <= 3142);
        let line = &w.town.routes[0].line;
        let k = line[line.len() / 3];
        let (x, z) = w.xz(k);
        let surface = w.road(k);
        w.pave(k, 0);
        w.dispatch();
        assert_eq!(&w.crossing()[..3], &[x, z, 3]);
        w.pave(k, surface);
        let y = (w.ground(k) + U - 1) / U;
        w.put(x, y, z, 24);
        w.dispatch();
        assert_eq!(&w.crossing()[..3], &[x, z, 4]);
        w.put(x, y, z, 0);
        w.wat[k] = U as i16;
        w.dispatch();
        assert_eq!(&w.crossing()[..3], &[x, z, 2]);
        w.wat[k] = 0;
        for _ in 0..2 {
            w.dispatch();
            assert_eq!(&w.crossing()[..3], &[x, z, 5]);
        }
        w.dispatch();
        assert_eq!(w.crossing(), open);
    }

    #[test]
    fn a_closed_route_stops_work_until_the_water_recedes() {
        let mut w = W::new(5, 9);
        let mut flooded = vec![];
        for route in &w.town.routes {
            let k = route.line[route.line.len() / 2];
            flooded.push(k);
            w.wat[k] = U as i16;
        }
        let n = w.travel()[8];
        for _ in 0..5 {
            w.dispatch()
        }
        assert_eq!(w.travel()[10], 0);
        assert!(w.travel()[12] > 0);
        assert_eq!(w.travel()[13], 0);
        assert_eq!(w.travel()[8], n);
        for k in flooded {
            w.wat[k] = 0
        }
        w.dispatch();
        w.dispatch();
        assert_eq!(w.travel()[10], 0);
        w.dispatch();
        assert_eq!(w.travel()[10], w.travel()[11]);
        assert!(w.travel()[13] > 0);
        for _ in 0..30 {
            w.dispatch()
        }
        assert_eq!(w.travel()[12], 0);
        assert!(w.travel()[8] > n);
    }

    #[test]
    fn lots_respect_edits_and_failed_columns_release_masonry() {
        let mut w = W::new(1, 9);
        let i = w.town.lots.iter().position(|l| l.stage == 0).unwrap();
        let yard = w.town.lots[i];
        w.put(yard.x, yard.y, yard.z, 24);
        for _ in 0..30 {
            w.dispatch()
        }
        assert_eq!(w.town.lots[i].stage, 0);
        assert_eq!(w.vox(yard.x, yard.y, yard.z), 24);
        let lot = w.town.lots.iter().find(|l| l.finished()).unwrap();
        let (x, y, z) = (lot.x, lot.y, lot.z);
        for dx in -6..=6 {
            for dz in -8..=8 {
                w.put(x + dx, y, z + dz, 0);
            }
        }
        w.put(x, y, z, 25);
        let water = w.total();
        let mass = |w: &W| {
            let mut n = 0;
            for dx in -7..=7 {
                for dz in -9..=9 {
                    n += w.ground(w.k(x + dx, z + dz));
                    for v in y..Y as i32 {
                        if (16..=23).contains(&w.vox(x + dx, v, z + dz)) {
                            n += U
                        }
                    }
                }
            }
            n
        };
        let before = mass(&w);
        for _ in 0..30 {
            w.tick += 1;
            w.inspect_buildings()
        }
        assert_eq!(w.travel()[14], 1);
        assert_eq!(w.vox(x, y, z), 25);
        assert_eq!(w.total(), water);
        assert_eq!(mass(&w), before);
    }

    #[test]
    #[ignore]
    fn routes_and_towns_on_different_sized_islands() {
        for shift in 8..=11 {
            for seed in (0..8).chain([u32::MAX, 23804]) {
                let t = std::time::Instant::now();
                let mut w = W::new(seed, shift);
                let travel = w.travel();
                let mut max = 0;
                for k in 0..w.n * w.n {
                    if !(1..=6).contains(&w.road(k)) {
                        continue;
                    }
                    for v in [1, w.n] {
                        if (1..=6).contains(&w.road(k + v)) {
                            max = max.max((w.ground(k) - w.ground(k + v)).abs());
                        }
                    }
                }
                let empty = w.town.lots.iter().filter(|l| l.stage == 0).count();
                let free = w.town.lots.iter().filter(|l| l.stage == 0 && l.clear(&w)).count();
                for _ in 0..30 {
                    w.tick += 1;
                    w.inspect_buildings()
                }
                w.dispatch();
                println!(
                    "n={} seed={seed} {:?} routes={} grade={} clear={free}/{empty} closed={} bricks={} ({:.2}s)",
                    w.n,
                    travel,
                    w.town.routes.iter().map(|r| r.line.len()).sum::<usize>(),
                    max,
                    travel[10] - w.travel()[10],
                    w.bricks.len(),
                    t.elapsed().as_secs_f64()
                );
                assert_eq!(w.travel()[14], 0);
                assert!(travel[15] >= 2);
                assert!(travel[10] >= travel[15] - 1);
                assert!(w.wat[w.k(travel[3], travel[4])] >= 3 * U as i16);
                assert!(max <= 10);
                assert_eq!(free, empty);
                assert_eq!(travel[10], w.travel()[10]);
            }
        }
    }
}
