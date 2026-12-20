// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

use super::*;

// Nine freight districts, each with up to four mobile fabrication crews.
// One crew erects a storey in 90 ticks if it can draw power and reach the site.
const DISTRICTS: usize = 9;
const PERIOD: u32 = 15;
const LIFTS: i32 = 6;
const CREWS: usize = 4;
const CENTERS: usize = 20 + 4 * DISTRICTS * CREWS;
const RECYCLED: usize = CENTERS + DISTRICTS * 2;
const HOUSING: usize = RECYCLED + 1;
const WORK: usize = HOUSING + 1;

#[derive(Default)]
pub(super) struct Urban {
    city: u32,
    pub(super) parcels: Vec<Parcel>,
    report: Vec<i32>,
    power: [i32; DISTRICTS],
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
        let city = city.clamp(1, 4);
        let mut w = W::blank(seed, shift.clamp(10, 11));
        w.town.sites = geography::lay(&mut w, city);
        architecture::offshore(&mut w, city);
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
            report: vec![0; WORK + 1],
            power: [48; DISTRICTS],
            ..Default::default()
        };
        u.layout(&mut w);
        w.plan_drains();
        w.plants(hash(seed as i32, 14, 319) >> 1);
        w.plant_gardens();
        w.weather();
        for b in 0..w.bn * w.bn {
            w.open_sea(b);
        }
        w.populate();
        w.ext = w.total();
        u.schedule(&mut w);
        w.town.urban = u;
        w
    }

    pub fn urban_report(&self) -> &[i32] {
        &self.town.urban.report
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
        if self.tick % PERIOD == 0 {
            u.schedule(self);
        }
        self.town.urban = u;
    }
}

impl Urban {
    fn layout(&mut self, w: &mut W) {
        let monuments = monuments(self.city, &w.town.sites);
        for district in 0..DISTRICTS {
            let s = w.town.sites[district];
            self.report[CENTERS + 2 * district] = s.x;
            self.report[CENTERS + 2 * district + 1] = s.z;
            for dx in (-s.a + 24..s.a).step_by(48) {
                for dz in (-s.b + 24..s.b).step_by(48) {
                    let (x, z, y) = (s.x + dx, s.z + dz, s.y);
                    if let Some(id) = monuments.iter().position(|&p| p == (district, dx, dz)) {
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
                    if block % 13 == 0 {
                        w.garden(x - 6, y, z);
                        w.garden(x + 6, y, z);
                        continue;
                    }
                    for a in [-8, 8] {
                        for b in [-8, 8] {
                            let (x, z) = (x + a, z + b);
                            let seed = hash(x, z, block);
                            // A low-rise frontage leaves room to drift across the
                            // runway in a crosswind as the glider gains height.
                            let maximum = if district == 0 && (z - s.z).abs() == 16 {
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
                            let built = (seed >> 20) % 10 < if district < 2 { 8 } else { 6 };
                            let edge = (35 * (dx + a).abs() / s.a).max(35 * (dz + b).abs() / s.b);
                            let height = if built && maximum > 12 {
                                limit.min(maximum * (70 - edge) / 100)
                            } else {
                                limit
                            };
                            let target = 1 + ((seed >> 8) % height as u32) as i32;
                            let floors = if built { target } else { 0 };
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
    fn schedule(&mut self, w: &mut W) {
        let day = 1 + w.tick / DAY;
        let mut jobs = [0; DISTRICTS];
        let mut shops = [0; DISTRICTS];
        for p in &self.parcels {
            if p.ruined {
                continue;
            }
            // Offices and fabrication floors attract residents. Additional
            // housing makes the next commercial project more attractive.
            jobs[p.district] += if p.style == 0 { -p.floors } else { p.floors };
            if p.style == 2 && p.capped {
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
            let demand = if p.style == 0 { market[d] } else { -market[d] };
            let cycle = hash(p.block as i32, d as i32, w.seed ^ day);
            // Blocks review demand at different times of day. Nearby
            // parcels share an investment cycle. A downturn releases upper
            // floors as kits that can be used across the same district.
            let review = w.tick % DAY / PERIOD == p.block % (DAY / PERIOD);
            if day > 1 && review && p.floors == p.target && cycle % 3 == 0 {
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
            if p.blocked && w.tick % 90 != 0 {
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
            let priority = score + demand.clamp(-30, 30) + (cycle % 60) as i32 + (p.seed % 20) as i32;
            queue[d].push((-priority, i));
        }

        self.report[6] = day as i32;
        self.report[8..10].fill(0);
        self.report[19..CENTERS].fill(0);
        let mut count = 0;
        let wind = (w.wind[0].abs() + w.wind[1].abs()).min(32);
        let sun = if w.storm > 0 { w.sun() / 4 } else { w.sun() };
        for (d, projects) in queue.iter_mut().enumerate() {
            let depot = &mut w.town.depots[d];
            // Batteries carry daytime generation into the evening. Factories
            // can process extra freight and operate additional rigs.
            self.power[d] = (self.power[d] + sun / 52 + wind / 12).min(96);
            let capacity = (1 + shops[d].min(2) + usize::from(d == 0)).min(CREWS);
            if depot.connected && w.tick % 180 == 0 {
                depot.stock = (depot.stock + shops[d].min(2) as i32).min(12);
            }
            projects.sort_unstable();
            let mut active = 0;
            for &(_, i) in projects.iter() {
                if active >= capacity || self.power[d] < 2 {
                    break;
                }
                let p = &mut self.parcels[i];
                if p.target > p.floors && w.town.depots[d].stock == 0 {
                    continue;
                }
                if !p.clear(w) {
                    p.blocked = true;
                    blocked += 1;
                    continue;
                }
                p.blocked = false;
                self.power[d] -= 2;
                p.progress += i32::from(w.tick > 1500);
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
                self.report[if p.style == 0 { HOUSING } else { WORK }] += p.floors;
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
        };
        w
    }

    fn advance(w: &mut W, ticks: u32) {
        for _ in 0..ticks {
            w.tick += 1;
            w.town_step();
        }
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
