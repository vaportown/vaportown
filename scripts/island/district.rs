// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Buildings are sparse solids like trees. Each lot owns a disjoint envelope.
// Stages are a foundation, occupied floors from bottom to top, then a roof.
use super::*;

const PLASTER: u8 = 16;
const SLATE: u8 = 17;
const CLAY: u8 = 18;
const BEAM: u8 = 19;
const GLASS: u8 = 20;
const LIGHT: u8 = 21;
const TRIM: u8 = 22;
const COPPER: u8 = 23;
const STOREY: i32 = 6;

#[derive(Clone, Copy)]
pub(super) struct Lot {
    pub site: usize,
    pub stage: i32,
    pub floors: i32,
    pub ruined: bool,
    pub x: i32,
    pub z: i32,
    pub y: i32,
    a: i32,
    b: i32,
    pier: i32,
    wall: u8,
    tile: u8,
    landmark: bool,
    ridge: bool,
    market: bool,
}

impl Lot {
    pub fn finished(self) -> bool {
        !self.ruined && self.stage == self.floors + 2
    }
    fn roof(self) -> i32 {
        self.y + self.pier + self.floors * STOREY
    }
    fn top(self) -> i32 {
        self.roof() + if self.landmark { 19 } else { 8 }
    }
    fn corner(self, dx: i32, dz: i32) -> bool {
        dx.abs() == self.a && dz.abs() == self.b
    }

    // Check the entire remaining envelope before ordering another floor. An
    // altered pad, player beam, roof garden, or an incoming flood pauses work.
    pub fn clear(self, w: &W) -> bool {
        let base = if self.stage == 0 { self.y } else { self.y + self.pier + (self.stage - 1) * STOREY };
        for z in self.z - self.b - 1..=self.z + self.b + 1 {
            for x in self.x - self.a - 1..=self.x + self.a + 1 {
                let k = w.k(x, z);
                if w.ground(k) != self.y * U || w.wat[k] > U as i16 / 4 || w.lava[k] > 0 || w.road(k) < 7 {
                    return false;
                }
                if (base..=self.top()).any(|y| w.vox(x, y, z) != 0) {
                    return false;
                }
            }
        }
        true
    }

    // Four independent piers. Losing opposite corners or shearing through the
    // posts of any storey brings down the floors they were holding up.
    fn sound(self, w: &W) -> bool {
        let mut supports = 0;
        for dx in [-self.a, self.a] {
            for dz in [-self.b, self.b] {
                let (x, z) = (self.x + dx, self.z + dz);
                let top = self.y + self.pier + (self.stage - 1).min(self.floors) * STOREY;
                if w.solid(x, self.y - 1, z) && (self.y..top).all(|y| (PLASTER..=COPPER).contains(&w.vox(x, y, z)))
                {
                    supports += 1;
                }
            }
        }
        supports >= 3
    }

    pub fn advance(&mut self, w: &mut W) {
        if self.stage == 0 {
            for x in -self.a..=self.a {
                for z in -self.b..=self.b {
                    for i in 0..self.pier {
                        let m = if i == self.pier - 1 {
                            TRIM
                        } else if self.corner(x, z) || (x % 4 == 0 && z.abs() == self.b) {
                            BEAM
                        } else if x.abs() <= 1 && z.abs() >= self.b - self.pier + i + 1 {
                            SLATE
                        } else {
                            continue;
                        };
                        w.put(self.x + x, self.y + i, self.z + z, m);
                    }
                }
            }
        } else if self.stage <= self.floors {
            self.storey(w, self.stage - 1);
        } else {
            self.cap(w);
        }
        self.stage += 1;
    }

    fn storey(self, w: &mut W, floor: i32) {
        let base = self.y + self.pier + floor * STOREY;
        for z in -self.b..=self.b {
            for x in -self.a..=self.a {
                let facade = z.abs() == self.b;
                let flank = x.abs() == self.a;
                let span = if facade { x } else { z };
                let bay = (span + 1).rem_euclid(4);
                let pane =
                    if hash(self.x + span.div_euclid(4), self.z + floor, w.seed) % 3 == 0 { LIGHT } else { GLASS };
                for dy in 0..STOREY {
                    let m = if self.market && dy == STOREY - 1 {
                        if (x + z / 3) % 3 == 0 {
                            TRIM
                        } else {
                            self.tile
                        }
                    } else if dy == STOREY - 1 {
                        if flank || facade {
                            TRIM
                        } else {
                            BEAM
                        }
                    } else if self.market {
                        if self.corner(x, z) || (facade && x % 4 == 0) {
                            BEAM
                        } else if z.abs() == self.b - 1 && x.abs() <= self.a - 1 && x.abs() >= 2 && dy < 2 {
                            if dy == 0 {
                                BEAM
                            } else {
                                self.wall
                            }
                        } else {
                            continue;
                        }
                    } else if self.corner(x, z) {
                        BEAM
                    } else if !facade && !flank {
                        continue;
                    } else if facade && floor == 0 && x.abs() <= 1 && dy < 4 {
                        continue;
                    } else if self.landmark && floor == 0 && bay > 0 && dy < 4 {
                        continue;
                    } else if bay == 0 {
                        if self.ridge {
                            BEAM
                        } else {
                            TRIM
                        }
                    } else if (1..=3).contains(&dy) && (bay != 3 || self.floors > 3) {
                        pane
                    } else {
                        self.wall
                    };
                    w.put(self.x + x, base + dy, self.z + z, m);
                }
            }
        }
        // Shop awnings and open balconies project by one voxel.
        for side in [-1, 1] {
            for x in -self.a..=self.a {
                let z = self.z + side * (self.b + 1);
                if floor == 0 && x.abs() <= 4 {
                    w.put(self.x + x, base + 4, z, if x % 2 == 0 { self.tile } else { TRIM })
                }
                if floor > 0 && self.tile == COPPER {
                    w.put(self.x + x, base, z, BEAM);
                    if x % 2 == 0 {
                        w.put(self.x + x, base + 1, z, COPPER)
                    }
                }
            }
        }
    }

    fn cap(self, w: &mut W) {
        let y = self.roof();
        for z in -self.b - 1..=self.b + 1 {
            for x in -self.a - 1..=self.a + 1 {
                let inside = (self.a + 1 - x.abs()).min(self.b + 1 - z.abs());
                let rise = if self.ridge {
                    (self.a + 1 - x.abs()) * 2 / 3
                } else if self.landmark {
                    inside / 2
                } else {
                    (inside > 0) as i32
                };
                let top = y + rise;
                // Close both gables and cap each step with a row of tiles.
                if z.abs() == self.b || (self.landmark && x.abs().max(z.abs()) <= 3) || (!self.ridge && inside == 1)
                {
                    for v in y..top {
                        w.put(self.x + x, v, self.z + z, self.wall)
                    }
                }
                let tile = if self.market && x.rem_euclid(4) < 2 { TRIM } else { self.tile };
                w.put(self.x + x, top, self.z + z, tile);
            }
        }
        if self.landmark && w.seed % 8 == 7 {
            // Steel lattice water tower on the industrial waterfront.
            for h in 0i32..=15 {
                for dx in -4i32..=4 {
                    for dz in -4i32..=4 {
                        let edge = dx.abs().max(dz.abs());
                        let material = match h {
                            0..=6
                                if edge == 3
                                    && (dx.abs() == dz.abs()
                                        || dx.abs() == (h - 3).abs()
                                        || dz.abs() == (h - 3).abs()) =>
                            {
                                BEAM
                            }
                            7..=13 if dx * dx + dz * dz <= 18 => {
                                if h == 7 || h == 13 {
                                    SLATE
                                } else {
                                    CLAY
                                }
                            }
                            14 if edge <= 2 => TRIM,
                            15 if edge == 0 => LIGHT,
                            _ => continue,
                        };
                        w.put(self.x + dx, y + h, self.z + dz, material);
                    }
                }
            }
        } else if self.landmark && matches!(w.seed % 8, 2 | 3 | 5) {
            // Glazed oculus above the stone lanterns of the drier islands.
            for h in 0..=7 {
                let radius = [25, 23, 21, 18, 13, 8, 4, 1][h as usize];
                for dx in -self.a..=self.a {
                    for dz in -self.b..=self.b {
                        if dx * dx + dz * dz > radius {
                            continue;
                        }
                        let tile = if h == 7 {
                            LIGHT
                        } else if dx == 0 || dz == 0 || h == 0 {
                            TRIM
                        } else {
                            COPPER
                        };
                        w.put(self.x + dx, y + 2 + h, self.z + dz, tile);
                    }
                }
            }
        } else if self.landmark {
            // A lit lantern room above a square copper belfry is visible from
            // the next switchback, even after the market streets fall dark.
            for v in 0..=17 {
                let r = match v {
                    0..=4 => 3,
                    5..=8 => 2,
                    9 => 3,
                    10..=12 => 2,
                    13 => 1,
                    _ => 0,
                };
                for dx in -r..=r {
                    for dz in -r..=r {
                        let m = match v {
                            0..=4 => TRIM,
                            5..=8 if dx * dx + dz * dz == 8 => BEAM,
                            5..=8 => LIGHT,
                            17 => LIGHT,
                            _ => COPPER,
                        };
                        w.put(self.x + dx, y + v, self.z + dz, m);
                    }
                }
            }
        } else if self.ridge && !self.market {
            for dy in 0..=6 {
                w.put(self.x + 2, y + dy, self.z + 2, if dy == 6 { SLATE } else { CLAY })
            }
        }
    }

    // Each remaining masonry voxel becomes one voxel of loose fill below it.
    // Player blocks stay in place.
    fn collapse(&mut self, w: &mut W) {
        for z in self.z - self.b - 1..=self.z + self.b + 1 {
            for x in self.x - self.a - 1..=self.x + self.a + 1 {
                let k = w.k(x, z);
                let mut space = (TOP - w.ground(k)) / U;
                let mut pieces = 0;
                for y in self.y..=self.top() {
                    if (PLASTER..=COPPER).contains(&w.vox(x, y, z)) && space > 0 {
                        w.put(x, y, z, 0);
                        pieces += 1;
                        space -= 1;
                    }
                }
                if pieces > 0 {
                    w.mix(k, pieces * U, 64);
                    w.moved(k);
                }
            }
        }
        self.ruined = true;
    }
}

impl W {
    // Open a pocket of soil between shop fronts. The same rain, plant
    // metabolism and fire rules apply inside the district as in the hills.
    pub(super) fn garden(&mut self, x: i32, y: i32, z: i32) {
        for dx in -7..=7 {
            for dz in -8..=8 {
                if dx * dx + dz * dz > 84 {
                    continue;
                }
                let k = self.k(x + dx, z + dz);
                self.town.road[k] = 0;
                self.rock[k] = ((y - 6) * U) as i16;
                self.soil[k] = (6 * U) as i16;
                self.damp[k] = (3 * U) as i16;
            }
        }
        self.town.gardens.push((x, z));
        // Stone feet, timber seats and a backrest.
        for side in [-1, 1] {
            for x in x - 3..=x + 3 {
                let edge = z + side * 9;
                self.put(x, y, edge, TRIM);
                self.put(x, y + 1, edge, BEAM);
                self.put(x, y + 1, edge - side, BEAM);
                self.put(x, y + 2, edge - side, BEAM);
            }
        }
    }

    pub fn plant_gardens(&mut self) {
        for i in 0..self.town.gardens.len() {
            let (x, z) = self.town.gardens[i];
            self.street_tree(x, z);
        }
    }

    pub(super) fn district(&mut self) {
        let family = self.seed as usize % 8;
        for site in 0..self.town.sites.len() {
            let s = self.town.sites[site];
            let mut vacant = false;
            for dx in (-s.a + 12..s.a).step_by(24) {
                let dx = dx.signum() * (dx.abs() / 48 * 48 + if dx.abs() % 48 == 12 { 14 } else { 34 });
                for row in 0..(s.b / 40).max(1) {
                    for side in [-1, 1] {
                        let dz = side * (row * 40 + if s.b == 32 { 18 } else { 20 });
                        let (x, z) = (s.x + dx, s.z + dz);
                        let key = hash(x, z, self.seed);
                        let landmark = dx == 14 && row == 0 && side == -1;
                        let market = (dx == -14 || (dx == 62 && family == 0)) && row == 0 && side == -1;
                        let garden = (dx == 14 - s.a && side == 1 && row == 0 && s.a >= 48)
                            || (dx.abs() == 34 && (key >> 14) % 3 == 0)
                            || (row == 1 && (key >> 14) % 4 == 0);
                        if garden {
                            self.garden(x, s.y, z);
                            continue;
                        }
                        let floors = [3, 3, 4, 2, 2, 4, 3, 7][family];
                        let ridge = matches!(family, 0 | 1 | 4 | 6) && key % 4 != 0;
                        let mut lot = Lot {
                            site,
                            x,
                            z,
                            y: s.y,
                            stage: 0,
                            ruined: false,
                            landmark,
                            ridge: ridge || market,
                            market,
                            a: if s.a == 24 { 3 } else { 5 + (key % 2) as i32 },
                            b: if s.b == 32 { 5 } else { 6 + (key % 3) as i32 },
                            pier: if !market && matches!(family, 0 | 4) { 3 } else { 1 },
                            floors: if market {
                                1
                            } else if landmark {
                                floors + 1
                            } else {
                                1 + ((key >> 4) % floors as u32) as i32
                            },
                            wall: if key & 8 == 0 {
                                PLASTER
                            } else {
                                [PLASTER, CLAY, SLATE, CLAY, TRIM, TRIM, BEAM, SLATE][family]
                            },
                            tile: if market {
                                [CLAY, CLAY, CLAY, COPPER, COPPER, COPPER, CLAY, SLATE][family]
                            } else if landmark {
                                COPPER
                            } else if key & 32 == 0 {
                                CLAY
                            } else {
                                [COPPER, SLATE, CLAY, TRIM, COPPER, SLATE, COPPER, SLATE][family]
                            },
                        };
                        if !market
                            && !landmark
                            && ((key >> 9) % 8 == 0 || (!vacant && dx == 14 && row == 0 && side == 1))
                        {
                            vacant = true;
                        } else {
                            while !lot.finished() {
                                lot.advance(self)
                            }
                        }
                        self.town.lots.push(lot);
                    }
                }
            }
            // Lanterns stand outside the strip swept by a glider wing.
            for dx in (-s.a + 6..s.a).step_by(48) {
                for dz in [-11, 11] {
                    let (x, z) = (s.x + dx, s.z + dz);
                    for i in 0..8 {
                        self.put(
                            x,
                            s.y + i,
                            z,
                            match i {
                                0 | 7 => SLATE,
                                6 => LIGHT,
                                _ => BEAM,
                            },
                        )
                    }
                    self.town.lights.push((x, s.y, z));
                }
            }
        }
        self.town.travel[8] = self.town.lots.iter().filter(|l| l.finished()).count() as i32;
        self.town.travel[9] = self.town.lots.len() as i32;
    }

    pub(super) fn inspect_buildings(&mut self) {
        // Stagger checks across thirty ticks, independently of the camera.
        for i in (self.tick as usize % 30..self.town.lots.len()).step_by(30) {
            let mut lot = self.town.lots[i];
            if lot.stage == 0 || lot.ruined || lot.sound(self) {
                continue;
            }
            if lot.finished() {
                self.town.travel[8] -= 1
            }
            lot.collapse(self);
            self.town.lots[i] = lot;
            self.town.travel[14] += 1;
        }
        for i in (self.tick as usize % 30..self.town.lights.len()).step_by(30) {
            let (x, y, z) = self.town.lights[i];
            let mut stands = self.solid(x, y - 1, z);
            for v in y..y + 8 {
                let m = self.vox(x, v, z);
                if !stands && (PLASTER..=COPPER).contains(&m) {
                    self.put(x, v, z, 0)
                }
                stands &= m != 0;
            }
        }
    }
}

impl W {
    // Follow the bank to the closest strip of water that leaves the launch
    // course open. Build a pair of timber fingers if both sides have room.
    pub(super) fn quay(&mut self, s: Site, x: i32, z: i32, heading: i32) {
        let (fx, fz) = match heading {
            1571 => (0, 1),
            -1571 => (0, -1),
            3142 => (-1, 0),
            _ => (1, 0),
        };
        let mut berths = Vec::new();
        for (dx, dz) in D4 {
            let span = if dx == 0 { s.a } else { s.b };
            for t in (-span + 12..=span - 12).step_by(8) {
                let a = s.x + dx * (s.a + 7) - dz * t;
                let b = s.z + dz * (s.b + 7) + dx * t;
                if !self.flat(a + dx * 26, b + dz * 26) {
                    continue;
                }
                let far = self.k(a + dx * 21, b + dz * 21);
                if self.wat[far] < 2 * U as i16 {
                    continue;
                }
                let valid = (1..=24).all(|l| {
                    (-4..=4).all(|q| {
                        let (u, v) = (a + dx * l - dz * q, b + dz * l + dx * q);
                        let k = self.k(u, v);
                        let course = (u - x) * fx + (v - z) * fz;
                        let side = ((v - z) * fx - (u - x) * fz).abs();
                        self.road(k) == 0
                            && self.ground(k) <= (s.y + 1) * U
                            && (side > 7 || !(-10..=64).contains(&course))
                    })
                });
                if valid {
                    berths.push(((a - x).pow(2) + (b - z).pow(2), a, b, dx, dz))
                }
            }
        }
        berths.sort_unstable();
        let mut last: Option<(i32, i32)> = None;
        for (_, a, b, dx, dz) in berths {
            if let Some((u, v)) = last {
                if (a - u).pow(2) + (b - v).pow(2) < 26 * 26 {
                    continue;
                }
            }
            for l in 1..=24 {
                let y = (s.y * U - l * 10).max((SEA + 1) * U);
                for q in -4..=4 {
                    let (x, z) = (a + dx * l - dz * q, b + dz * l + dx * q);
                    let k = self.k(x, z);
                    self.rock[k] = y as i16;
                    self.soil[k] = 0;
                    self.sand[k] = 0;
                    self.wat[k] = 0;
                    self.damp[k] = 0;
                    self.snow[k] = 0;
                    self.town.road[k] = 9;
                    if q.abs() == 4 && l % 6 == 0 {
                        let post = y / U;
                        let height = if l == 24 || l == 6 { 6 } else { 3 };
                        for h in 0..height {
                            let m = if h == height - 1 {
                                if height == 6 {
                                    LIGHT
                                } else {
                                    SLATE
                                }
                            } else {
                                BEAM
                            };
                            self.put(x, post + h, z, m);
                        }
                        self.town.lights.push((x, post, z));
                    }
                }
            }
            if last.is_some() {
                break;
            }
            last = Some((a, b));
        }
    }
}
