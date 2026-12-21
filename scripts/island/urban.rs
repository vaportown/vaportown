// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

use super::*;
#[path = "bay.rs"]
mod bay;

// Nine freight districts, each with up to four mobile fabrication rigs.
// One crew erects a storey in 90 civic ticks if it can draw power and reach the site.
const DISTRICTS: usize = 9;
const PERIOD: u32 = 15;
const LIFTS: i32 = 6;
const CREWS: usize = 4;
const CENTERS: usize = 20 + 4 * DISTRICTS * CREWS;
const RECYCLED: usize = CENTERS + DISTRICTS * 2;
const HOUSING: usize = RECYCLED + 1;
const WORK: usize = HOUSING + 1;
const SETTLEMENT: usize = WORK + 1;
const DAWN: u32 = 1500;

#[derive(Clone, Copy)]
pub(super) struct Civic {
    pub(super) clock: u32,
    slot: u32,
    years: u32,
    housing: i32,
    crews: usize,
    reserve: bool,
    expand: bool,
    pressure: i32,
    demand: i32,
    mobility: u32,
}

impl Civic {
    fn start() -> Self {
        Self {
            clock: DAWN,
            slot: DAWN / PERIOD,
            years: 0,
            housing: 75,
            crews: 4,
            reserve: true,
            expand: true,
            pressure: 0,
            demand: 75,
            mobility: 0,
        }
    }
}

#[derive(Default)]
pub(super) struct Urban {
    city: u32,
    pub(super) parcels: Vec<Parcel>,
    report: Vec<i32>,
    power: [i32; DISTRICTS],
    substations: [i32; DISTRICTS],
    pulse: [i32; 3],
    bay: Option<bay::Settlement>,
}

pub(super) struct Parcel {
    district: usize,
    x: i32,
    y: i32,
    z: i32,
    seed: u32,
    block: u32,
    style: u32,
    limit: i32,
    floors: i32,
    target: i32,
    capped: bool,
    opened: bool,
    progress: i32,
    blocked: bool,
    ruined: bool,
}

fn masonry(m: u8) -> bool {
    matches!(m, 16..=23 | 27..=31)
}

// The historic centers stay low even during a construction boom. Other
// districts compete for housing, jobs and production within a height limit.
fn envelope(city: u32, district: usize) -> i32 {
    (match city {
        1 => [23, 6, 14, 10, 8, 9, 12, 9, 13],
        2 => [24, 23, 10, 17, 9, 7, 17, 10, 8],
        3 => [19, 14, 5, 4, 7, 5, 4, 5, 8],
        _ => [3, 14, 5, 9, 12, 17, 4, 7, 6],
    })[district]
}

// Block centers, measured from the local avenues. Leave a full square
// around each landmark and never offer it to the development scheduler.
fn monuments(city: u32, sites: &[Site]) -> [(usize, i32, i32); 3] {
    let s = sites[0];
    match city {
        1 => [(0, -s.a + 24, -24), (0, 24, 24), (0, s.a - 24, -24)],
        2 => [(0, -24, 24), (0, 24, -24), (1, -24, 24)],
        3 => [(0, -24, -24), (0, 24, 24), (2, 24, -24)],
        _ => [(0, -s.a + 24, -s.b + 24), (0, 24, 24), (2, 24, -24)],
    }
}

impl Parcel {
    fn home(&self) -> bool {
        matches!(self.style, 0 | 4 | 5 | 6 | 12 | 13)
    }

    fn factory(&self) -> bool {
        matches!(self.style, 2 | 7 | 10)
    }

    fn roof(&self) -> i32 {
        self.y + self.floors * 6
    }

    fn sound(&self, w: &W) -> bool {
        let mut supports = 0;
        for dx in [-6, 6] {
            for dz in [-6, 6] {
                let (x, z) = (self.x + dx, self.z + dz);
                if w.solid(x, self.y - 1, z) && (self.y..self.roof()).all(|y| masonry(w.vox(x, y, z))) {
                    supports += 1;
                }
            }
        }
        supports >= 3
    }

    // Do not build through a player addition, even one high above the
    // roof. Only an original cap or the floor being recycled may move.
    fn clear(&self, w: &W) -> bool {
        let roof = self.roof();
        let lo = roof - if self.target < self.floors { 6 } else { 0 };
        let hi = if self.target == self.floors + 1 {
            roof + 16
        } else {
            roof + 10
        };
        let owned = roof + if self.capped { 10 } else { 0 };
        for z in self.z - 7..=self.z + 7 {
            for x in self.x - 7..=self.x + 7 {
                let k = w.k(x, z);
                if w.ground(k) != self.y * U || w.wat[k] > U as i16 / 4 || w.lava[k] != 0 || w.road(k) < 7 {
                    return false;
                }
                for y in lo..hi {
                    let m = w.vox(x, y, z);
                    if m != 0 && !(y < owned && masonry(m)) {
                        return false;
                    }
                }
            }
        }
        true
    }

    fn strip(&self, w: &mut W, lo: i32, rubble: bool) {
        let top = self.roof() + if self.capped { 10 } else { 0 };
        for z in self.z - 7..=self.z + 7 {
            for x in self.x - 7..=self.x + 7 {
                let mut pieces = 0;
                for y in lo..top {
                    if masonry(w.vox(x, y, z)) {
                        w.put(x, y, z, 0);
                        pieces += 1;
                    }
                }
                if rubble && pieces > 0 {
                    let k = w.k(x, z);
                    w.mix(k, (pieces * U).min((TOP - w.ground(k)).max(0)), 64);
                    w.moved(k);
                }
            }
        }
    }

    fn course(&self, w: &mut W, city: u32, floor: i32) {
        architecture::build(
            w,
            city,
            self.x,
            self.y,
            self.z,
            self.style,
            floor,
            self.target,
            self.seed,
        )
    }

    fn lift(&mut self, w: &mut W, city: u32, report: &mut [i32]) {
        let shrinking = self.target < self.floors;
        if self.capped || shrinking {
            self.strip(w, self.roof() - if shrinking { 6 } else { 0 }, false);
        }
        if shrinking {
            report[RECYCLED] += 1;
            self.floors -= 1;
            let depot = &mut w.town.depots[self.district];
            depot.stock = (depot.stock + 1).min(12);
        } else {
            w.town.depots[self.district].stock -= 1;
            self.course(w, city, self.floors);
            self.floors += 1;
            report[0] += 1;
            if self.floors == 1 {
                w.town.travel[8] += 1;
            }
        }
        self.capped = self.floors == self.target;
        if self.capped {
            self.course(w, city, self.floors);
            if !self.opened {
                report[5] += 1;
                self.opened = true;
            }
        }
        self.progress = 0;
    }
}

impl W {
    pub fn city(seed: u32, shift: u32, city: u32) -> Self {
        Self::city_version(seed, shift, city, 0)
    }

    pub fn city_version(seed: u32, shift: u32, city: u32, version: u32) -> Self {
        let metro = matches!(version, 1 | 2) && city == 3;
        let spread = metro && version == 2;
        let city = city.clamp(1, 4);
        let mut w = W::blank(seed, shift.clamp(10, 11));
        w.town.civic = metro.then(Civic::start);
        w.town.sites = geography::lay(&mut w, city, metro, spread);
        architecture::offshore(&mut w, city);
        let bay = spread.then(|| bay::Settlement::start(&mut w));
        let start = w.town.sites[0];
        let end = w.town.sites[1];
        let truck = start.x - 40;
        let (x, z, yaw) = w.moor(truck, start.z);
        let routes = w.town.routes.len();
        w.town.travel = [
            truck,
            start.z,
            0,
            x,
            z,
            yaw,
            end.x,
            end.z,
            0,
            0,
            routes as i32,
            routes as i32,
            0,
            0,
            0,
            DISTRICTS as i32,
        ];
        w.town.closures.resize(routes, [0; 4]);
        if let Some(route) = w.town.routes.first() {
            w.town.low_road = w.route_point(route, route.line.len() / 2, 1);
        }
        w.town.depots.resize(
            DISTRICTS,
            Depot {
                stock: 6,
                connected: true,
                waiting: 0,
            },
        );
        let mut u = Urban {
            city,
            report: vec![0; SETTLEMENT + 8],
            power: [48; DISTRICTS],
            bay,
            ..Default::default()
        };
        u.layout(&mut w, spread);
        w.plan_drains();
        w.plants(hash(seed as i32, 14, 319) >> 1);
        w.plant_gardens();
        w.weather();
        for b in 0..w.bn * w.bn {
            w.open_sea(b);
        }
        w.populate();
        w.ext = w.total();
        u.schedule(&mut w, DAWN, false);
        w.town.urban = u;
        w
    }

    pub fn urban_report(&self) -> &[i32] {
        &self.town.urban.report
    }

    pub fn pulse(&mut self) -> &[i32; 3] {
        self.town.urban.pulse = [self.town.travel[10], self.town.travel[11], self.storm];
        &self.town.urban.pulse
    }

    pub fn civic(
        &mut self,
        elapsed: u32,
        housing: u32,
        crews: u32,
        reserve: u32,
        expand: u32,
        pressure: i32,
        demand: i32,
        mobility: u32,
    ) {
        if let Some(c) = &mut self.town.civic {
            c.clock = c.clock.max(DAWN.saturating_add(elapsed));
            c.housing = housing.min(100) as i32;
            c.crews = crews.clamp(1, 8) as usize;
            c.reserve = reserve == 1;
            c.expand = expand == 1;
            c.pressure = pressure.clamp(-100, 100);
            c.demand = demand.clamp(0, 100);
            c.mobility = mobility.min(100);
        }
        if let (Some(c), Some(project)) = (self.town.civic, &self.town.urban.bay) {
            self.town.urban.report[SETTLEMENT + 7] = project.blocker(self, c);
        }
    }

    // Sample capital projects across the skipped years. A round can finish
    // at most one storey per rig and consumes its full crew energy and kit.
    // Neither weather nor travel physics advance during the jump.
    pub fn future(&mut self, years: u32) {
        let Some(c) = &mut self.town.civic else { return };
        if years == 0 {
            return;
        }
        c.years = c.years.saturating_add(years);
        let clock = c.clock;
        let mut u = std::mem::take(&mut self.town.urban);
        for _ in 0..years.min(4) * 4 {
            self.dispatch();
            u.schedule(self, clock, true);
        }
        self.town.urban = u;
    }

    pub(super) fn city_step(&mut self) {
        let mut u = std::mem::take(&mut self.town.urban);
        // Inspect a different slice each tick, even at night or without freight.
        for i in (self.tick as usize % 30..u.parcels.len()).step_by(30) {
            let p = &mut u.parcels[i];
            if !p.ruined && p.floors > 0 && !p.sound(self) {
                p.strip(self, p.y, true);
                p.ruined = true;
                self.town.travel[8] -= 1;
                self.town.travel[14] += 1;
            }
        }
        if let Some(c) = &mut self.town.civic {
            // Crossing time slots avoids losing a shift when the rate changes
            // or when a single 16-tick step crosses two 15-tick boundaries.
            let last = c.clock / PERIOD;
            let first = (c.slot + 1).max(last.saturating_sub(1));
            c.slot = last;
            for slot in first..=last {
                let clock = slot * PERIOD;
                if clock % 90 == 0 {
                    self.dispatch();
                }
                u.schedule(self, clock, false);
            }
        } else if self.tick % PERIOD == 0 {
            u.schedule(self, self.tick, false);
        }
        self.town.urban = u;
    }
}

// Architectural families cluster by neighborhood. Keep the longest streets
// lined with low houses and let the skyline concentrate at the two cores.
fn neighborhood_style(grid: geography::Grid, seed: u32, limit: i32) -> (i32, u32) {
    let i = (seed % 8) as usize;
    let d = grid.district;
    if grid.pitch.0 < 48 || grid.pitch.1 < 48 {
        return (3, 13);
    }
    let style = if grid.infill {
        match d {
            0 => [6, 8, 8, 6, 12, 8, 10, 11],
            1 => [5, 6, 7, 8, 5, 5, 12, 6],
            2 => [6, 5, 5, 8, 8, 6, 11, 5],
            7 => [5, 7, 7, 6, 10, 10, 8, 6],
            _ => [5, 5, 5, 5, 5, 6, 8, 12],
        }
    } else {
        match d {
            0 if grid.extension => [6, 8, 8, 8, 9, 10, 11, 12],
            0 => [8, 9, 9, 9, 11, 11, 11, 12],
            1 => [6, 7, 8, 9, 9, 11, 12, 12],
            2 => [5, 6, 6, 8, 8, 8, 11, 5],
            4 if grid.extension => [8, 8, 8, 9, 10, 12, 8, 9],
            4 => [6, 6, 8, 8, 8, 10, 12, 5],
            7 | 8 => [5, 6, 6, 7, 7, 8, 10, 12],
            _ => [5, 5, 5, 5, 5, 6, 8, 12],
        }
    }[i];
    let cap = match style {
        5 | 7 | 10 => 4,
        6 | 8 => 7,
        _ => 28,
    };
    let cap = if grid.infill {
        cap.min(if d == 0 { 9 } else { 3 + ((seed >> 10) % 2) as i32 })
    } else {
        cap
    };
    (limit.min(cap), style)
}

impl Urban {
    fn layout(&mut self, w: &mut W, spread: bool) {
        let monuments = monuments(self.city, &w.town.sites);
        let metro = w.town.civic.is_some();
        let scale = (w.n / 1024) as i32;
        for g in geography::grids(&w.town.sites, scale, metro, spread) {
            let (district, s, extension) = (g.district, g.site, g.extension);
            if !extension {
                self.report[CENTERS + 2 * district] = s.x;
                self.report[CENTERS + 2 * district + 1] = s.z;
            }
            let (left, top) = g.origin();
            let (px, pz) = g.pitch;
            for dx in (left + px / 2..s.a).step_by(px as usize) {
                for dz in (top + pz / 2..s.b).step_by(pz as usize) {
                    let (x, z) = (s.x + dx, s.z + dz);
                    let y = if metro { w.ground(w.k(x, z)) / U } else { s.y };
                    if spread && (x, z) == (624 * scale - 24, 368 * scale + 24) {
                        architecture::ferry(w, x, y, z);
                        continue;
                    }
                    if let Some(id) = monuments.iter().position(|&p| !extension && p == (district, dx, dz)) {
                        architecture::landmark(w, self.city, id, x, y, z);
                        self.report[10 + 2 * id] = x;
                        self.report[11 + 2 * id] = z;
                        self.report[16 + id] = (y..=238)
                            .rev()
                            .find(|&h| (x - 14..=x + 14).any(|a| (z - 14..=z + 14).any(|b| masonry(w.vox(a, h, b)))))
                            .unwrap_or(y);
                        continue;
                    }
                    let block = hash(x, z, w.seed ^ self.city);
                    // A continuous commercial frontage along South Beach,
                    // the North Beach waterfront, and the Mission center.
                    let frontage = if spread {
                        matches!(district, 0 | 2 | 4) || px < 48 || pz < 48
                    } else {
                        metro
                            && (extension
                                || district == 0 && dz > 0
                                || district == 2 && dx < 0
                                || district == 4 && dx.abs() == 24 && dz.abs() == 24)
                    };
                    if !frontage && block % 13 == 0 {
                        w.garden(x - 6, y, z);
                        w.garden(x + 6, y, z);
                        continue;
                    }
                    let offsets = |pitch| -> &'static [i32] {
                        if pitch < 48 {
                            &[0]
                        } else {
                            &[-8, 8]
                        }
                    };
                    for &a in offsets(px) {
                        for &b in offsets(pz) {
                            let (x, z) = (x + a, z + b);
                            let seed = hash(x, z, block);
                            // A low-rise frontage leaves room to drift across the
                            // runway in a crosswind as the glider gains height.
                            let maximum = if extension {
                                if district == 0 {
                                    12
                                } else {
                                    9
                                }
                            } else if district == 0 && (z - s.z).abs() == 16 {
                                2
                            } else {
                                envelope(self.city, district)
                            };
                            let limit = 2 + ((maximum - 2) * (4 + ((seed >> 4) % 7) as i32)) / 10;
                            let style = match seed % 12 {
                                0 if maximum > 4 => 2,
                                1..=5 if limit >= 9 => 3,
                                6..=8 => 1,
                                _ => 0,
                            };
                            let limit = if style == 2 { 4.min(limit) } else { limit };
                            // Step down toward the waterfront. Empty pads and later
                            // additions can rise above the original street profile.
                            let built = frontage || (seed >> 20) % 10 < if district < 2 || spread { 8 } else { 6 };
                            let edge = (35 * (dx + a).abs() / s.a).max(35 * (dz + b).abs() / s.b);
                            let height = if built && maximum > 12 {
                                limit.min(maximum * (70 - edge) / 100)
                            } else {
                                limit
                            };
                            let target = 1 + ((seed >> 8) % height as u32) as i32;
                            let floors = if built { target } else { 0 };
                            // Taller mixed-use and apartment towers have a
                            // different ceiling than the initial street wall.
                            // Keep a full crown and beacon below the sky cap.
                            let (limit, style) = if metro && maximum > 2 && style != 2 {
                                let ceiling = [28, 24, 7, 8, 18, 8, 6, 14, 19][district];
                                // Step towers back behind lower street walls.
                                // Only one lot in six can reach the ceiling.
                                let band = [2, 3, 4, 6, 8, 10][((seed >> 16) % 6) as usize];
                                let permit = ceiling * band / 10;
                                let limit = limit.max(permit).min((Y as i32 - 10 - y) / 6);
                                let style = if frontage {
                                    if limit >= 9 {
                                        3
                                    } else {
                                        1
                                    }
                                } else if style == 0 && limit >= 9 {
                                    4
                                } else {
                                    style
                                };
                                (limit, style)
                            } else if frontage && style == 0 {
                                (limit, 1)
                            } else {
                                (limit, style)
                            };
                            let (limit, style) = if spread {
                                neighborhood_style(g, seed, limit)
                            } else {
                                (limit, style)
                            };
                            let target = target.min(limit);
                            let floors = floors.min(limit);
                            let p = Parcel {
                                district,
                                x,
                                y,
                                z,
                                seed,
                                block,
                                style,
                                limit,
                                floors,
                                target,
                                capped: floors > 0,
                                opened: floors > 0,
                                progress: 0,
                                blocked: false,
                                ruined: false,
                            };
                            if floors > 0 {
                                for i in 0..=floors {
                                    p.course(w, self.city, i);
                                }
                                w.town.travel[8] += 1;
                            }
                            self.parcels.push(p);
                        }
                    }
                }
            }
        }
        self.report[4] = self.parcels.len() as i32;
        w.town.travel[9] = self.report[4];
    }
}

impl Urban {
    fn schedule(&mut self, w: &mut W, clock: u32, annual: bool) {
        let civic = w.town.civic;
        if let (Some(project), Some(c)) = (&mut self.bay, civic) {
            if annual || clock % 180 == 0 {
                project.build(w, &mut self.power, c, annual);
            }
            self.report[SETTLEMENT..].copy_from_slice(&project.report(w, c));
        }
        let day = 1 + civic.map_or(clock, |_| clock - DAWN) / DAY;
        let season = day ^ civic.map_or(0, |c| c.years.rotate_left(16));
        let mut jobs = [0; DISTRICTS];
        let mut shops = [0; DISTRICTS];
        for p in &self.parcels {
            if p.ruined {
                continue;
            }
            // Offices and fabrication floors attract residents. Additional
            // housing makes the next commercial project more attractive.
            jobs[p.district] += if p.home() { -p.floors } else { p.floors };
            if p.factory() && p.capped {
                shops[p.district] += 1;
            }
        }
        // A street closure also cuts off the workers who would commute
        // between the two districts. Each open link shares a quarter of
        // the neighboring imbalance, computed from the same snapshot.
        let mut market = jobs;
        for route in &w.town.routes {
            if route.blocked == 0 {
                market[route.from] += jobs[route.to] / 4;
                market[route.to] += jobs[route.from] / 4;
            }
        }
        let mut queue: [Vec<(i32, usize)>; DISTRICTS] = Default::default();
        let mut blocked = 0;
        for (i, p) in self.parcels.iter_mut().enumerate() {
            if p.ruined {
                continue;
            }
            let d = p.district;
            let cycle = hash(p.block as i32, d as i32, w.seed ^ season);
            let mut bias = market[d];
            if let Some(c) = civic {
                // A policy change can rezone an uncommitted lot. Once the
                // crew starts pouring, the owner must finish the contract.
                if p.floors == 0 && p.progress == 0 && !p.factory() {
                    let share = (c.housing + c.pressure / 4).clamp(0, 100);
                    p.style = match ((p.seed % 100) < share as u32, p.limit >= 9, p.style > 4) {
                        (true, true, true) => 12,
                        (true, false, true) => 5,
                        (false, true, true) => 9,
                        (false, false, true) => 8,
                        (true, true, false) => 4,
                        (true, false, false) => 0,
                        (false, true, false) => 3,
                        (false, false, false) => 1,
                    };
                }
                bias = ((c.housing - 50) * 2 + c.pressure / 2 + bias.clamp(-100, 100) / 3).clamp(-100, 100);
            }
            let demand = if p.home() { bias } else { -bias };
            // Blocks review demand at different times of day. Nearby
            // parcels share an investment cycle. A downturn releases upper
            // floors as kits that can be used across the same district.
            let review = clock % DAY / PERIOD == p.block % (DAY / PERIOD);
            if let Some(c) = civic {
                if (annual || review && cycle % 2 == 0) && p.floors == p.target {
                    let bid = hash(p.x, p.z, p.seed ^ season ^ (clock / (DAY / 4)));
                    let margin = c.demand + demand / 3 + (bid % 60) as i32 - 48;
                    let up = margin > 0 && cycle % 17 != 0 && w.town.depots[d].connected;
                    let delta = if up {
                        1 + (bid % 5) as i32
                    } else {
                        -1 - (bid % 3) as i32
                    };
                    p.target = (p.floors + delta).clamp(1, p.limit);
                }
            } else if day > 1 && review && p.floors == p.target && cycle % 3 == 0 {
                let next = hash(p.x, p.z, p.seed ^ day);
                let delta = 1 + (next % 6) as i32;
                let grow = demand + (next as i32 & 31) > 15 && w.town.depots[d].connected;
                p.target = (p.floors + if grow { delta } else { -delta }).clamp(1, p.limit);
            }
            if p.floors == p.target {
                continue;
            }
            if !w.town.depots[d].connected {
                blocked += 1;
                continue;
            }
            // A blocked pad is inspected again at each freight delivery.
            if p.blocked && clock % 90 != 0 && !annual {
                blocked += 1;
                continue;
            }
            let score = if p.progress > 0 {
                1000
            } else if p.floors > 0 && !p.capped {
                500
            } else {
                0
            };
            let bid = match civic {
                None => demand.clamp(-30, 30),
                Some(_) if p.floors > p.target => -demand / 2,
                Some(_) => demand,
            };
            let priority = score + bid + (cycle % 60) as i32 + (p.seed % 20) as i32;
            queue[d].push((-priority, i));
        }

        let skipped = civic.map_or(0, |c| c.years.saturating_mul(365));
        self.report[6] = day.saturating_add(skipped).min(i32::MAX as u32) as i32;
        self.report[8..10].fill(0);
        self.report[19..CENTERS].fill(0);
        let mut count = 0;
        let wind = (w.wind[0].abs() + w.wind[1].abs()).min(32);
        let solar = if annual { 118 } else { W::sun_at(clock) };
        let sun = if w.storm > 0 { solar / 4 } else { solar };
        for (d, projects) in queue.iter_mut().enumerate() {
            let depot = &mut w.town.depots[d];
            // Batteries carry daytime generation into the evening. Factories
            // can process extra freight and operate additional rigs.
            let shipment = clock % 180 == 0 || annual;
            if depot.connected && shipment {
                depot.stock = (depot.stock + shops[d].min(2) as i32).min(12);
            }
            let mut generation = sun / 52 + wind / 12;
            let mut crews = 1 + shops[d].min(2) + usize::from(d == 0);
            let mut reserve = 0;
            if let Some(c) = civic {
                crews = c.crews;
                reserve = if c.reserve { 2 } else { 0 };
                if c.expand && depot.connected && shipment && depot.stock >= 2 {
                    let planned = (1 + day / 2 + c.years.min(2)).min(3) as i32;
                    if self.substations[d] < planned {
                        depot.stock -= 2;
                        self.substations[d] += 1;
                    } else if self.power[d] < 24 {
                        // The same reserve can replace a depleted battery.
                        depot.stock -= 2;
                        self.power[d] += 48;
                    }
                }
                generation += (self.substations[d] * 2 + shops[d].min(2) as i32) * c.demand / 100;
            }
            self.power[d] = (self.power[d] + generation * if annual { LIFTS } else { 1 }).min(96);
            let capacity = crews.min(CREWS).min(projects.len());
            projects.sort_unstable();
            let mut active = 0;
            for &(_, i) in projects.iter() {
                if active >= capacity || self.power[d] < 2 {
                    break;
                }
                let p = &mut self.parcels[i];
                if p.target > p.floors && w.town.depots[d].stock <= reserve {
                    continue;
                }
                let pair = i32::from(civic.is_some() && active + capacity < crews);
                let phases = if annual { LIFTS } else { 1 + pair };
                let work = phases.min(self.power[d] / 2).min(LIFTS - p.progress);
                // Intermediate phases make no edits. Inspect every voxel at
                // mobilization and again before committing a floor.
                let inspect = civic.is_none() || p.blocked || p.progress == 0 || p.progress + work == LIFTS;
                if (inspect && !p.clear(w))
                    || (civic.is_some() && p.floors > 0 && p.progress + work == LIFTS && !p.sound(w))
                {
                    p.blocked = true;
                    blocked += 1;
                    continue;
                }
                p.blocked = false;
                self.power[d] -= 2 * work;
                p.progress += work * i32::from(clock > DAWN || annual);
                active += 1;
                if p.progress == LIFTS {
                    p.lift(w, self.city, &mut self.report);
                    if p.capped {
                        continue;
                    }
                }
                if count == 0 {
                    self.report[8] = p.x;
                    self.report[9] = p.z;
                    self.report[19] = p.roof() + 6;
                }
                let off = 20 + count * 4;
                let level = if p.target < p.floors { p.roof() - 6 } else { p.roof() };
                let phase = if p.target < p.floors {
                    -p.progress - 1
                } else {
                    p.progress + if p.capped { 8 } else { 0 }
                };
                self.report[off..off + 4].copy_from_slice(&[p.x, level, p.z, phase]);
                count += 1;
            }
        }
        self.report[1] = count as i32;
        self.report[2] = w.town.depots.iter().map(|d| d.stock).sum();
        self.report[3] = blocked;
        self.report[7] = self.power.iter().sum();
        self.report[HOUSING] = 0;
        self.report[WORK] = 0;
        for p in &self.parcels {
            if !p.ruined {
                self.report[if p.home() { HOUSING } else { WORK }] += p.floors;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // A one-pad district connected to a port by one road. Isolate construction
    // from rain and geology so the timing of each interruption is known.
    fn block() -> W {
        let mut w = W::blank(5, 8);
        w.rock.fill((70 * U) as i16);
        w.town.road = vec![8; w.n * w.n];
        let bridge = w.k(55, 55);
        w.town.road[bridge] = 1;
        w.town.sites.push(Site {
            x: 128,
            y: 70,
            z: 128,
            a: 48,
            b: 48,
        });
        w.town.routes.push(Route {
            from: 0,
            to: 1,
            line: vec![bridge],
            blocked: 0,
        });
        w.town.closures.push([0; 4]);
        w.town.depots.resize(
            DISTRICTS,
            Depot {
                stock: 3,
                connected: true,
                waiting: 0,
            },
        );
        w.town.urban = Urban {
            city: 2,
            report: vec![0; WORK + 1],
            power: [48; DISTRICTS],
            parcels: vec![Parcel {
                district: 1,
                x: 128,
                y: 70,
                z: 128,
                seed: 13,
                block: 7,
                style: 3,
                limit: 12,
                floors: 0,
                target: 2,
                capped: false,
                opened: false,
                progress: 0,
                blocked: false,
                ruined: false,
            }],
            ..Default::default()
        };
        w
    }

    fn advance(w: &mut W, ticks: u32) {
        for _ in 0..ticks {
            w.tick += 1;
            w.town_step();
        }
    }

    fn civic_block() -> W {
        let mut w = block();
        w.town.urban.city = 3;
        w.town.civic = Some(Civic::start());
        w
    }

    #[test]
    fn peninsula_streets_hold_their_grade_at_both_map_sizes() {
        for shift in [10, 11] {
            let mut w = W::city_version(15497, shift, 3, 2);
            let s = (w.n / 1024) as i32;
            let streets = w.town.road.iter().filter(|v| (1..=6).contains(*v)).count();
            let pads = w.town.urban.parcels.len();
            let buildings = w.travel()[8];
            let bricks = w.bricks.len();
            assert_eq!(w.total(), w.ext);
            assert!(streets >= 260_000 * (s * s) as usize);
            assert!(pads >= 750 * (s * s) as usize);
            assert!(buildings >= 620 * s * s);
            assert!(bricks < if shift == 10 { 14 * 4096 } else { 30 * 4096 });
            for r in &w.town.routes {
                for &k in &r.line {
                    let (x, z) = w.xz(k);
                    for (a, b) in [(0, 0), (3, 0), (-3, 0), (0, 3), (0, -3)] {
                        assert_eq!(w.route_blockage(w.k(x + a, z + b)), None, "blocked at {x},{z} {a},{b}");
                    }
                }
                for pair in r.line.windows(2) {
                    let (x, z) = w.xz(pair[0]);
                    let climb = (w.ground(pair[0]) - w.ground(pair[1])).abs();
                    assert!(climb <= U / 5, "grade {climb} at {x},{z}");
                }
            }
            for p in &w.town.urban.parcels {
                for a in [-7, 0, 7] {
                    for b in [-7, 0, 7] {
                        let k = w.k(p.x + a, p.z + b);
                        assert_eq!(w.ground(k), p.y * U, "uneven pad {},{} at {a},{b}", p.x, p.z);
                        assert!(w.road(k) >= 7, "intrusion at {},{}", p.x + a, p.z + b);
                    }
                }
                if p.floors > 0 {
                    assert!(p.sound(&w), "bad pier at {},{}", p.x, p.z);
                }
            }
            assert_eq!(w.road(w.k(144 * s, 600 * s)), 0);
            assert_eq!(w.pulse(), &[14, 14, 0]);
            assert_eq!(
                &w.urban_report()[SETTLEMENT..],
                &[1, 680 * s, 70, 640 * s, 106, 0, 10, 0]
            );
            w.future(4);
            assert_eq!(
                &w.urban_report()[SETTLEMENT..],
                &[4, 680 * s, 70, 640 * s, 166, 0, 16, 3]
            );
            w.civic(0, 75, 4, 1, 1, 35, 80, 100);
            w.future(4);
            assert_eq!(
                &w.urban_report()[SETTLEMENT..],
                &[8, 680 * s, 70, 640 * s, 242, 0, 0, 0]
            );
            assert_eq!(w.vox(682 * s, 242, 642 * s), 29);
            assert_eq!(w.ground(w.k(701 * s, 640 * s)), 70 * U);
            assert!(w.bricks.len() < if shift == 10 { 14 * 4096 } else { 30 * 4096 });
            assert!(w.urban_report()[0] > 0);
            assert_eq!(w.total(), w.ext);
        }
    }

    #[test]
    fn crossing_two_shifts_and_switching_tempo_never_double_books_a_crew() {
        // 14 -> 30 crosses both the 15th and the 30th tick. A pause can
        // still deliver a policy change at an unchanged timestamp.
        let mut w = civic_block();
        for elapsed in [4, 8, 12, 13, 14, 30, 30] {
            w.civic(elapsed, 100, 1, 0, 0, 0, 100, 0);
            advance(&mut w, 1);
        }
        assert_eq!(w.town.urban.parcels[0].progress, 2);
        assert_eq!(w.clock(), DAWN + 30);
        assert_eq!(w.tick, DAWN + 7);
        for elapsed in [46, 62, 78, 90] {
            w.civic(elapsed, 100, 1, 0, 0, 0, 100, 0);
            advance(&mut w, 1);
        }
        assert_eq!(w.urban_report()[0], 1);
        assert_eq!(w.urban_report()[HOUSING], 1);
        assert_eq!(w.urban_report()[WORK], 0);
        assert_eq!(w.town.travel[13], 1);
        w.civic(u32::MAX, u32::MAX, u32::MAX, 2, 2, i32::MAX, i32::MIN, 0);
        advance(&mut w, 1);
        let c = w.town.civic.unwrap();
        assert_eq!((c.crews, c.housing, c.pressure, c.demand), (8, 100, 100, 0));
        assert!(w.urban_report()[0] <= 2);
        w.future(u32::MAX);
        assert_eq!(w.clock(), u32::MAX);
    }

    #[test]
    fn demand_and_the_reserve_move_physical_kits_and_rigs() {
        let mut w = civic_block();
        w.town.depots[1].stock = 1;
        for i in 1..=4 {
            w.civic(15 * i, 0, 8, 1, 0, -100, 100, 0);
            advance(&mut w, 1);
        }
        assert_eq!(w.urban_report()[0], 0);
        assert_eq!(w.town.depots[1].stock, 2);
        w.civic(75, 0, 8, 0, 1, -100, 100, 0);
        advance(&mut w, 1);
        assert_eq!(w.town.urban.parcels[0].progress, 2);
        w.put(128, 70, 128, 24);
        for i in 6..=8 {
            w.civic(15 * i, 0, 8, 0, 1, -100, 100, 0);
            advance(&mut w, 1);
        }
        assert_eq!(w.town.urban.substations[1], 1);
        assert_eq!(w.urban_report()[0], 0);
        w.future(1);
        assert_eq!(w.vox(128, 70, 128), 24);
        assert_eq!(w.urban_report()[0], 0);
        w.put(128, 70, 128, 0);
        w.future(1);
        assert!(w.urban_report()[WORK] >= 1);
        assert_eq!(w.urban_report()[HOUSING], 0);
    }

    #[test]
    fn bay_corridor_terraces_and_towers_survive_redevelopment() {
        let mut w = W::city_version(15497, 10, 3, 1);
        let centers = w.urban_report()[CENTERS..RECYCLED].to_vec();
        let monuments = w.urban_report()[10..19].to_vec();
        let initial = w.urban_report()[HOUSING] + w.urban_report()[WORK];
        assert_eq!(&centers[..2], &[528, 464]);
        assert_eq!(w.ground(w.k(224, 488)), 80 * U);
        for p in &w.town.urban.parcels {
            for dx in [-7, 7] {
                for dz in [-7, 7] {
                    let k = w.k(p.x + dx, p.z + dz);
                    assert_eq!(w.ground(k), p.y * U, "uneven lot at {},{}", p.x, p.z);
                    assert!(w.road(k) >= 7);
                }
            }
        }
        for (x, z) in [(448, 576), (560, 592), (608, 656), (592, 768)] {
            assert!(w
                .town
                .urban
                .parcels
                .iter()
                .any(|p| p.x == x && p.z == z && p.floors > 0));
        }
        for x in [480, 528, 576, 624] {
            for z in 560..640 {
                let k = w.k(x, z);
                assert_eq!(w.route_blockage(k), None);
                assert!((w.ground(k) - w.ground(w.k(x, z + 1))).abs() <= U / 5);
            }
        }
        assert_eq!(w.pulse(), &[11, 11, 0]);
        w.storm = 60;
        let plaza = w.k(576, 624);
        w.wat[plaza] = U as i16;
        w.dispatch();
        assert_eq!(w.pulse(), &[10, 11, 60]);
        assert!(w.town.depots[4].connected);
        w.wat[plaza] = 0;
        w.storm = 0;
        for i in 1..=900 {
            w.civic(i * 16, 75, 8, 1, 1, 30, 80, 0);
            w.tick += 1;
            w.city_step();
            assert!(w.urban_report()[1] <= (DISTRICTS * CREWS) as i32);
        }
        let built = w.urban_report()[0];
        assert!(built > 500);
        w.future(5);
        let u = w.urban_report();
        assert!(u[0] > built);
        assert_eq!(u[6], 1 + 2 + 365 * 5);
        assert_eq!(&u[CENTERS..RECYCLED], &centers);
        assert_eq!(&u[10..19], &monuments);
        assert_eq!(initial + u[0] - u[RECYCLED], u[HOUSING] + u[WORK]);
        assert!(w.town.urban.parcels.iter().any(|p| p.floors > 19));
        assert!(w
            .town
            .urban
            .parcels
            .iter()
            .all(|p| p.roof() + 9 < Y as i32 && !p.ruined));
        assert_eq!(w.total(), w.ext);
    }

    #[test]
    fn a_route_flood_and_player_construction_pause_the_same_job() {
        let mut w = block();
        let bridge = w.k(55, 55);
        w.wat[bridge] = U as i16;
        advance(&mut w, 210);
        assert_eq!(w.urban_report()[0], 0);
        assert_eq!(w.urban_report()[3], 1);
        assert_eq!(w.town.urban.parcels[0].progress, 1);
        w.wat[bridge] = 0;
        w.put(130, 70, 128, 24);
        advance(&mut w, 360);
        assert!(w.town.depots[1].connected);
        assert_eq!(w.vox(130, 70, 128), 24);
        assert_eq!(w.urban_report()[0], 0);
        w.put(130, 70, 128, 0);
        advance(&mut w, 270);
        assert_eq!(w.urban_report()[0], 2);
        assert_eq!(w.urban_report()[5], 1);
        assert_eq!(w.urban_report()[WORK], 2);
        assert!(w.town.urban.parcels[0].sound(&w));
    }

    #[test]
    fn generation_storage_salvage_and_supports_control_the_skyline() {
        let mut w = block();
        w.tick = LIGHT as u32;
        w.wind = [0, 0];
        w.town.urban.power.fill(0);
        advance(&mut w, 180);
        assert_eq!(w.urban_report()[1], 0);
        assert_eq!(w.urban_report()[0], 0);
        w.wind = [24, 0];
        advance(&mut w, 180);
        assert_eq!(w.urban_report()[0], 2);
        w.town.urban.parcels[0].target = 1;
        w.town.depots[1].stock = 0;
        advance(&mut w, 90);
        assert_eq!(w.urban_report()[RECYCLED], 1);
        assert_eq!(w.urban_report()[WORK], 1);
        assert_eq!(w.town.depots[1].stock, 2); // one shipment and one recovered kit
        w.put(122, 70, 122, 0);
        advance(&mut w, 30);
        assert_eq!(w.travel()[14], 0);
        w.put(125, 70, 125, 25);
        w.put(134, 70, 134, 0);
        advance(&mut w, 30);
        assert_eq!(w.travel()[14], 1);
        assert_eq!(w.vox(125, 70, 125), 25);
        assert!(w.ground(w.k(122, 134)) > 70 * U);
    }

    #[test]
    fn city_keeps_redeveloping_after_the_first_day_without_changing_the_landmarks() {
        let mut w = W::city(1, 10, 4);
        let mut count = 0;
        let centers = w.urban_report()[10..19].to_vec();
        let init = w.urban_report()[HOUSING] + w.urban_report()[WORK];
        for day in 0..3 {
            let mut active = [false; 4];
            // Exercise every scheduling and freight decision. The full
            // clock with weather is covered by the browser replay.
            for _ in 0..DAY / PERIOD {
                w.tick += PERIOD;
                if w.tick % 90 == 0 {
                    w.dispatch();
                }
                w.city_step();
                if w.urban_report()[1] > 0 {
                    active[(w.tick % DAY * 4 / DAY) as usize] = true;
                }
            }
            if day == 2 {
                assert!(active.iter().all(|&working| working), "idle quarter {active:?}");
            }
            let u = w.urban_report();
            assert!(u[0] > count);
            count = u[0];
            assert_eq!(init + u[0] - u[RECYCLED], u[HOUSING] + u[WORK]);
            assert_eq!(&u[10..19], centers.as_slice());
            for i in 0..3 {
                let (x, z) = (u[10 + 2 * i], u[11 + 2 * i]);
                assert!((x - 14..=x + 14).any(|a| (z - 14..=z + 14).any(|b| masonry(w.vox(a, u[16 + i], b)))));
            }
            assert!(w.town.urban.parcels.iter().all(|p| p.floors <= p.limit && !p.ruined));
        }
        assert!(w.urban_report()[RECYCLED] > 0);
        assert_eq!(w.total(), w.ext);
    }
}
