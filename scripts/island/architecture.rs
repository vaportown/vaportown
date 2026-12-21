// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// City parcels are assembled one six-voxel storey at a time. Every feature,
// including a balcony or a robot arm, belongs to that storey's own volume.
use super::*;
#[path = "sf_blocks.rs"]
mod sf_blocks;
pub(super) use sf_blocks::ferry;

const STUCCO: u8 = 16;
const IRON: u8 = 17;
const BRICK: u8 = 18;
const TIMBER: u8 = 19;
const GLASS: u8 = 20;
const LIT: u8 = 21;
const TRIM: u8 = 22;
const COPPER: u8 = 23;
const MIRROR: u8 = 27;
const STEEL: u8 = 28;
const PASTEL: u8 = 29;
const RED: u8 = 30;
const STONE: u8 = 31;

// Coordinates in the drawings below are local to the parcel. Only the
// landmarks can be compressed vertically, so a hill keeps the whole spire.
struct Frame<'a> {
    w: &'a mut W,
    x: i32,
    y: i32,
    z: i32,
    height: i32,
    rotated: bool,
}

impl Frame<'_> {
    fn put(&mut self, x: i32, y: i32, z: i32, m: u8) {
        let h =
            if self.height > 0 && self.y + self.height > 238 { y * (238 - self.y) / self.height } else { y };
        let (x, z) = if self.rotated { (z, -x) } else { (x, z) };
        self.w.put(self.x + x, self.y + h, self.z + z, m);
    }

    fn block(&mut self, [x, y, z]: [i32; 3], [u, v, t]: [i32; 3], m: u8) {
        for j in y..=v {
            for k in z..=t {
                for i in x..=u {
                    self.put(i, j, k, m);
                }
            }
        }
    }

    fn slab(&mut self, y: i32, a: i32, b: i32, m: u8) {
        self.block([-a, y, -b], [a, y, b], m);
    }

    fn face(&mut self, side: i32, u: i32, y: i32, depth: i32, m: u8) {
        let (x, z) = match side {
            0 => (u, depth),
            1 => (depth, -u),
            2 => (-u, -depth),
            _ => (-depth, u),
        };
        self.put(x, y, z, m);
    }

    // A ring one or two voxels thick. A solid disc also serves as a floor.
    fn ring(&mut self, x: i32, y: i32, z: i32, r: i32, solid: bool, m: u8) {
        for v in -r..=r {
            for u in -r..=r {
                let d = v * v + u * u;
                if d <= r * r + r && (solid || d >= (r - 1).max(0).pow(2)) {
                    self.put(x + u, y, z + v, m);
                }
            }
        }
    }
}

// Draw a single bay on each elevation. End walls carry services while
// opposite entrances leave a continuous passage through the ground floor.
struct Design {
    city: u32,
    style: u32,
    variant: u32,
    wall: u8,
    accent: u8,
}

impl Design {
    fn facade(&self, b: &mut Frame, floor: i32, floors: i32) {
        let (city, style, wall, accent) = (self.city, self.style, self.wall, self.accent);
        let apartment = style == 4;
        let tower = style == 3 || apartment;
        let shop = style == 1;
        let works = style == 2;
        let r = if tower && !apartment && 3 * floor < 2 * floors { 7i32 } else { 6 };
        let frame = if works {
            IRON
        } else if tower {
            STEEL
        } else {
            TRIM
        };
        // The slab stays with the storey when work stops for the night.
        b.slab(5, r, r, frame);
        for side in 0..4 {
            let front = side % 2 == 0;
            let width = if works { 3 } else { 2 };
            let arch = city == 4 || (city == 1 && style == 0);
            for u in -r..=r {
                let a = u.abs();
                let bay = (u + r).div_euclid(3);
                let lit = hash(side * 11 + bay, floor, self.variant) % 5 < if shop { 2 } else { 1 };
                let pane = if lit {
                    LIT
                } else if tower || shop {
                    MIRROR
                } else {
                    GLASS
                };
                for y in 0..5 {
                    if front && floor == 0 && a <= width && y < 4 - (arch && a == width) as i32 {
                        continue;
                    }
                    let m = if a == r {
                        frame
                    } else if apartment {
                        if y == 0 || a % 4 == 2 { wall } else { pane }
                    } else if tower {
                        // Spiral ribbons, limestone piers, glass belts or sun shades.
                        match city {
                            1 if (u + y + floor * 6).rem_euclid(9) == 0 => accent,
                            2 if a % 3 == 0 => wall,
                            3 if y == 0 || y == 4 && floor % 4 == 3 => STEEL,
                            4 if (y == 4 && floor % 2 == 0) || a % 4 == 0 => wall,
                            _ if y == 0 => IRON,
                            _ => pane,
                        }
                    } else if works {
                        if a % 5 == 0 {
                            IRON
                        } else if y == 3 || y == 4 {
                            pane
                        } else if (u + y).rem_euclid(7) == 0 {
                            accent
                        } else {
                            wall
                        }
                    } else if shop || floor == 0 && front {
                        if a % 3 == 0 || y == 4 {
                            wall
                        } else if y == 0 {
                            frame
                        } else {
                            pane
                        }
                    } else if a % 3 != 0 && (1..=3).contains(&y) {
                        if arch && y == 3 && a % 3 == 1 {
                            TRIM
                        } else {
                            pane
                        }
                    } else {
                        wall
                    };
                    b.face(side, u, y, r, m);
                }
                if tower {
                    if apartment && floor > 0 && a < 6 && (floor + side) % 2 == 0 {
                        // Alternating loggias wrap the residential tower.
                        b.face(side, u, 0, 7, TRIM);
                        b.face(side, u, 1, 7, if a % 3 == 0 { accent } else { GLASS });
                        b.face(side, u, 2, 7, accent);
                    } else if r < 7 && (city == 4 || floor % 5 == 0) {
                        b.face(side, u, 5, r + 1, accent);
                    }
                    continue;
                }
                if works {
                    // Roller door lintels and striped crash guards.
                    if front && a <= 4 {
                        b.face(side, u, 4, 7, if a % 2 == 0 { accent } else { IRON });
                    }
                    if a == 5 {
                        for y in 0..=5 {
                            b.face(side, u, y, 7, if y == 1 { LIT } else { STEEL });
                        }
                    }
                    continue;
                }
                if floor == 0 && front && a <= 4 {
                    let canopy = if a % 2 == 0 && shop { TRIM } else { accent };
                    b.face(side, u, 4, 7, canopy);
                    if a == 3 {
                        for y in 0..4 {
                            b.face(side, u, y, 7, if y == 3 { LIT } else { TRIM });
                        }
                    }
                } else if city == 3 && front && !shop && (2..=4).contains(&a) {
                    // Projecting Victorian bays with painted sills.
                    for y in 0..=5 {
                        let m = match y {
                            0 | 4 => TRIM,
                            5 => wall,
                            _ => pane,
                        };
                        b.face(side, u, y, 7, if a != 3 && y == 3 { TRIM } else { m });
                    }
                } else if city == 4 && floor > 0 && front && a <= 5 {
                    // Iron galleries and wooden shutters.
                    b.face(side, u, 0, 7, TRIM);
                    if a % 2 == 1 {
                        b.face(side, u, 1, 7, IRON);
                    }
                    b.face(side, u, 2, 7, IRON);
                    if a % 3 == 0 {
                        for y in 1..=3 {
                            b.face(side, u, y, 6, accent);
                        }
                    }
                } else if city == 2 && floor > 0 && front && !shop && a <= 3 {
                    // Alternating flights of the fire escape.
                    b.face(side, u, 0, 7, IRON);
                    let rise = if floor % 2 == 0 { 3 + u } else { 3 - u };
                    for y in rise.saturating_sub(1).max(0)..=rise.min(5) {
                        b.face(side, u, y, 7, IRON);
                    }
                    if a == 3 {
                        b.face(side, u, 1, 7, IRON);
                    }
                } else if city == 1 && a <= 5 && (floor > 0 || !front) {
                    b.face(side, u, 4, 7, accent);
                    if a >= 4 {
                        b.face(side, u, 5, 7, accent);
                    }
                } else if shop && a % 3 == 0 {
                    for y in 0..=4 {
                        b.face(side, u, y, 7, accent);
                    }
                }
            }
        }
        // The structural check follows these four continuous piers through
        // setbacks. Leave them independent of facade and lighting choices.
        for x in [-6, 6] {
            for z in [-6, 6] {
                b.block([x, 0, z], [x, 5, z], frame);
            }
        }
        if works {
            // Two articulated assembly arms framing the loading aisle.
            for side in [-1, 1] {
                let z = if (self.variant ^ floor as u32) & 1 == 0 { 2 } else { -2 };
                b.block([side * 4, 0, z], [side * 4, 2, z], IRON);
                b.block([side * 4, 2, z - 1], [side * 4, 3, z], accent);
                b.block([side * 4, 3, z - 3], [side * 4, 3, z - 1], STEEL);
                b.put(side * 4, 2, z - 3, LIT);
            }
        }
    }

    fn roof(&self, b: &mut Frame) {
        let (city, style, accent) = (self.city, self.style, self.accent);
        let profile = (self.variant >> 5) % 4;
        let swap = if self.variant & 4 == 0 { -1 } else { 1 };
        if style == 2 {
            // Three sawtooth skylights, extraction stacks and beacon caps.
            for x in -7i32..=7 {
                let h = (x + 7) % 5;
                for z in -6i32..=6 {
                    if z.abs() == 6 || h == 4 {
                        for y in 0..h {
                            b.put(x, y, z, if z.abs() == 6 { self.wall } else { GLASS });
                        }
                    }
                    b.put(x, h, z, if h == 4 { accent } else { STEEL });
                    if h > 0 {
                        b.put(x, h - 1, z, STEEL);
                    }
                }
            }
            for (z, top) in [(-4, 9), (3, 7)] {
                for y in 0..=top {
                    b.ring(
                        4 * swap,
                        y,
                        z,
                        1,
                        true,
                        if y == top {
                            LIT
                        } else if y + 2 == top {
                            RED
                        } else {
                            IRON
                        },
                    );
                }
            }
        } else if style == 0 && (city == 1 || city == 3) {
            // A long tiled ridge or a pair of street-facing gables.
            for x in -7i32..=7 {
                let h = if city == 1 { 4 - x.abs() / 2 } else { 4 - (x.abs() - 3).abs() };
                for z in -7i32..=7 {
                    let y = h + (city == 1 && x.abs() > 5 && z.abs() > 6) as i32;
                    if z.abs() == 6 {
                        for i in 0..y {
                            b.put(x, i, z, self.wall);
                        }
                    }
                    b.put(x, y, z, if z.abs() == 7 || h == 4 { TRIM } else { accent });
                    if y > 0 {
                        b.put(x, y - 1, z, accent);
                    }
                }
            }
            b.block([swap * 4, 0, 3], [swap * 4, 6, 4], BRICK);
        } else {
            for side in 0..4 {
                for u in -6..=6 {
                    b.face(side, u, 0, 6, if city == 4 && profile == 2 { BRICK } else { self.wall });
                }
            }
            if city == 2 && style != 3 && profile <= 1 {
                // New York's rooftop tank on a four-legged steel frame.
                for x in [-2, 2] {
                    for z in [-2, 2] {
                        b.block([x, 0, z], [x, 3, z], IRON);
                    }
                }
                for y in 3..=9 {
                    let r = if y < 8 { 3 } else { 9 - y + 1 };
                    b.ring(
                        0,
                        y,
                        0,
                        r,
                        true,
                        match y {
                            3 | 6 => IRON,
                            8.. => STEEL,
                            _ => TIMBER,
                        },
                    );
                }
            } else if style == 3 && profile == 0 {
                // A stepped crown and maintenance mast.
                for h in 0..=4 {
                    let r = 5 - h / 2;
                    b.slab(h, r, r, if h % 2 == 0 { accent } else { MIRROR });
                }
                b.block([0, 5, 0], [0, 8, 0], STEEL);
                b.put(0, 9, 0, LIT);
            } else if style == 3 && profile < 3 {
                // Sloping glazed atrium with ribs along its leading edge.
                for x in -5..=5 {
                    let h = 2 + (x * swap + 5) / 2;
                    for z in -4i32..=4 {
                        if z.abs() == 4 || x == 5 * swap || x == -5 * swap {
                            for j in 0..h {
                                b.put(x, j, z, if x % 3 == 0 { accent } else { GLASS });
                            }
                        }
                        b.put(x, h - 1, z, MIRROR);
                        b.put(x, h, z, if z % 4 == 0 { STEEL } else { MIRROR });
                    }
                }
                b.put(5 * swap, 8, 4, LIT);
            } else if profile == 0 || profile == 3 {
                // Glazed stairwell, service vents and a roof garden rail.
                b.block([-5, 0, -4], [-1, 2, -1], self.wall);
                b.block([-5, 3, -4], [-1, 3, -1], GLASS);
                b.block([-5, 4, -4], [-1, 4, -1], TRIM);
                for x in [2, 4] {
                    b.block([x, 0, -3], [x, 1, -1], STEEL);
                    b.put(x, 2, -2, IRON);
                }
                for x in -5..=5 {
                    if x % 2 == 0 {
                        b.put(x, 0, 4, accent);
                    }
                    b.put(x, 1, 4, accent);
                }
            } else if profile == 1 {
                // Tiled loggia, open to the courtyard.
                for x in [-5, 0, 5] {
                    for z in [-4, 0] {
                        b.block([x, 0, z], [x, 3, z], TRIM);
                    }
                }
                for x in -5..=5 {
                    for z in -4..=0 {
                        b.put(x, 4, z, if city == 4 { BRICK } else { accent });
                        if z <= -2 {
                            b.put(x, 5, z, self.wall);
                        }
                    }
                }
                b.ring(3, 0, 4, 1, true, TRIM);
                b.ring(3, 1, 4, 1, true, COPPER);
            } else {
                // Shaded roof terrace and inclined photovoltaic collectors.
                for x in [-4, 4] {
                    for z in [-4, 0] {
                        b.block([x, 0, z], [x, 3, z], accent);
                    }
                }
                for x in -4..=4 {
                    for z in -4..=0 {
                        b.put(x, 4, z, if x % 3 == 0 { accent } else { MIRROR });
                    }
                }
                b.block([-3, 0, 2], [3, 0, 4], STEEL);
                b.block([-3, 1, 2], [3, 1, 3], MIRROR);
                b.block([-3, 1, 4], [3, 2, 4], MIRROR);
            }
        }
    }
}

pub(super) fn build(
    w: &mut W,
    city: u32,
    x: i32,
    y: i32,
    z: i32,
    style: u32,
    floor: i32,
    floors: i32,
    seed: u32,
) {
    let last_style = if city == 3 { sf_blocks::COTTAGE } else { 4 };
    if !(1..=4).contains(&city) || style > last_style || floors < 1 || !(0..=floors).contains(&floor) {
        return;
    }
    let variant = hash(x, z, seed);
    let mut b = Frame { w, x, y: y + 6 * floor, z, height: 0, rotated: variant & 8 != 0 };
    if style > 4 {
        sf_blocks::course(&mut b, style, variant, floor, floors);
        return;
    }
    let i = (variant % 4) as usize;
    let (wall, accent) = match city {
        1 => ([TRIM, STONE, STEEL, STUCCO][i], [IRON, STEEL, COPPER, TRIM][i]),
        2 => ([BRICK, TIMBER, STONE, TRIM][i], [IRON, COPPER, BRICK, STEEL][i]),
        3 => ([PASTEL, STUCCO, TRIM, COPPER][i], [IRON, COPPER, BRICK, TRIM][i]),
        _ => ([PASTEL, STUCCO, PASTEL, STONE][i], [COPPER, STONE, TRIM, TIMBER][i]),
    };
    let d = Design { city, style, variant, wall, accent };
    if floor == floors {
        d.roof(&mut b);
    } else {
        d.facade(&mut b, floor, floors);
    }
}

// A crown is drawn after the last occupied storey. Use horizontal courses
// for setbacks so even the one-voxel ribs tie back to a floor.
impl Frame<'_> {
    fn setback(&mut self, lo: i32, hi: i32, a: i32, b: i32, wall: u8) {
        for y in lo..=hi {
            if y == lo || y == hi || y % 12 == 0 {
                self.slab(y, a, b, wall);
                continue;
            }
            for side in 0..4 {
                let (half, depth) = if side % 2 == 0 { (a, b) } else { (b, a) };
                for u in -half..=half {
                    let m = if u.abs() == half || u % 3 == 0 || y % 4 == 0 {
                        wall
                    } else if hash(u, y / 4, side as u32) % 6 == 0 {
                        LIT
                    } else {
                        GLASS
                    };
                    self.face(side, u, y, depth, m);
                }
            }
        }
    }

    fn mast(&mut self, bottom: i32, top: i32) {
        for y in bottom..=top {
            let m = if y == top || y % 15 == 0 { LIT } else { STEEL };
            self.ring(0, y, 0, (top - y) / 12, true, m);
        }
    }
}

// The Pearl's three concrete shafts, raking legs and ruby observation decks.
fn pearl(b: &mut Frame) {
    b.slab(0, 14, 14, STONE);
    for y in 1..=84 {
        for (x, z) in [(0, 4), (-4, -2), (4, -2)] {
            b.ring(x, y, z, 1, true, TRIM);
            if y <= 27 {
                let u = x * (27 - y) / 12;
                let v = z * (27 - y) / 12;
                b.ring(x + u, y, z + v, 1, true, STEEL);
            }
        }
    }
    b.block([-1, 80, -1], [1, 109, 1], STEEL);
    for (h, r) in [(28, 13), (50, 5), (57, 5), (64, 5), (71, 5), (78, 5), (91, 10), (109, 5)] {
        for y in -r..=r {
            let d = land::root(r * r - y * y);
            let m = match y.abs() {
                0 => STEEL,
                1 if r >= 10 => LIT,
                2 if r >= 10 => GLASS,
                _ => RED,
            };
            b.ring(0, h + y, 0, d, true, m);
        }
    }
    b.mast(114, 137);
}

// A rounded triangle rotates through one third of a turn. Interpolate fixed
// unit normals at ten-degree intervals for the same cut on native and WASM.
fn shanghai_tower(b: &mut Frame) {
    const ARC: [(i32, i32); 13] = [
        (256, 0),
        (252, 44),
        (241, 88),
        (222, 128),
        (196, 165),
        (165, 196),
        (128, 222),
        (88, 241),
        (44, 252),
        (0, 256),
        (-44, 252),
        (-88, 241),
        (-128, 222),
    ];
    for y in 0..=168 {
        let i = (y / 14).min(11) as usize;
        let f = y - i as i32 * 14;
        let a = (ARC[i].0 * (14 - f) + ARC[i + 1].0 * f) / 14;
        let c = (ARC[i].1 * (14 - f) + ARC[i + 1].1 * f) / 14;
        let radius = 14 * 256 - y * 9;
        for x in -14..=14 {
            for z in -14..=14 {
                let u = a * x + c * z;
                let v = a * z - c * x;
                let cut = u.max((222 * v.abs() - 128 * u) / 256);
                let r2 = (x * x + z * z) * 256 * 256;
                if cut > radius * 2 / 3 || r2 > radius * radius {
                    continue;
                }
                let edge = cut > radius * 2 / 3 - 420 || r2 > (radius - 420).pow(2);
                let band = y % 18;
                let m = if y == 168 || band == 0 {
                    STEEL
                } else if !edge {
                    continue;
                } else if band == 1 {
                    if (x + z) % 4 == 0 {
                        LIT
                    } else {
                        GLASS
                    }
                } else if (u - v).abs() < 340 || (u + v).abs() < 340 {
                    STEEL
                } else if cut == u {
                    GLASS
                } else {
                    MIRROR
                };
                b.put(x, y, z, m);
            }
        }
    }
}

fn financial_center(b: &mut Frame) {
    // Taper two flanks into the open trapezoid under the sky bridge.
    for y in 0i32..=138 {
        let d = 12 - y / 15;
        let a = 13 - (y - 50).max(0) / 30;
        for x in -a..=a {
            for z in -d..=d {
                let edge = x.abs() == a || z.abs() == d;
                let opening = (114..=132).contains(&y);
                let jamb = 5 + (y - 114) / 6;
                if opening && x.abs() <= jamb {
                    continue;
                }
                let mat = if x.abs() == a || opening && x.abs() == jamb + 1 || matches!(y, 0 | 113 | 133 | 138)
                {
                    STEEL
                } else if !edge && y % 12 != 0 {
                    continue;
                } else if y == 135 || y % 24 == 0 && x % 3 == 0 {
                    LIT
                } else if y % 12 == 0 {
                    GLASS
                } else {
                    MIRROR
                };
                b.put(z, y, x, mat);
            }
        }
    }
}

fn empire(b: &mut Frame) {
    for (lo, hi, a, d) in
        [(0, 12, 14, 13), (13, 22, 12, 11), (23, 33, 10, 9), (34, 97, 8, 7), (98, 105, 7, 6), (106, 111, 5, 5)]
    {
        b.setback(lo, hi, a, d, STONE);
    }
    for y in 112..=126 {
        b.ring(
            0,
            y,
            0,
            4 - (y - 112) / 6,
            true,
            match y {
                112 | 117 | 121 => LIT,
                _ => TRIM,
            },
        );
    }
    b.mast(127, 143);
}

fn chrysler(b: &mut Frame) {
    b.setback(0, 15, 14, 12, TRIM);
    b.setback(16, 30, 11, 10, STONE);
    b.setback(31, 83, 8, 8, TRIM);
    // Projecting eagle heads and the scalloped steel crown. Each arc
    // carries a row of dark triangular windows below its outer rim.
    for side in 0..4 {
        for sign in [-1, 1] {
            for i in 0..=4 {
                b.face(side, sign * 7, 75 + i / 2, 8 + i, STEEL);
                b.face(side, sign * 7, 76 + i / 2, 8 + i, STEEL);
            }
        }
    }
    for i in 0..7 {
        let r = 9 - i;
        let start = 84 + i * 4;
        for side in 0..4 {
            for u in -r..=r {
                let cap = land::root(r * r - u * u);
                for j in 0..=cap {
                    let m = if j == cap {
                        STEEL
                    } else if j + 1 == cap && u % 3 == 0 {
                        LIT
                    } else if j + 1 < cap && (u % 3 == 0 || j + 2 < cap) {
                        GLASS
                    } else {
                        TRIM
                    };
                    b.face(side, u, start + j, r, m);
                }
            }
        }
        b.slab(start, r, r, STEEL);
        b.slab(start + 1, r - 1, r - 1, STEEL);
        b.slab(start + 2, r - 2, r - 2, STEEL);
        b.slab(start + 3, r - 2, r - 2, STEEL);
    }
    b.mast(112, 128);
}

fn one_world(b: &mut Frame) {
    // The eight alternating facets grow out of a square podium. The crown
    // is a square at 45 degrees to the base.
    b.setback(0, 15, 13, 13, STEEL);
    for y in 16..=128 {
        let diagonal = 26 - (y - 16) * 13 / 112;
        for x in -13i32..=13 {
            for z in -13i32..=13 {
                let sum = x.abs() + z.abs();
                if sum > diagonal {
                    continue;
                }
                let m = if y == 128 || y == 16 || sum == diagonal && x.abs().max(z.abs()) == 13 {
                    STEEL
                } else if x.abs() == 13 || z.abs() == 13 {
                    MIRROR
                } else if sum >= diagonal - 1 {
                    if y % 24 == 0 {
                        LIT
                    } else {
                        GLASS
                    }
                } else if y % 12 == 0 {
                    IRON
                } else {
                    continue;
                };
                b.put(x, y, z, m);
            }
        }
    }
    for y in 129..=134 {
        b.ring(0, y, 0, 6, y == 129, if y == 134 { LIT } else { STEEL });
    }
    b.mast(129, 162);
}

fn pyramid(b: &mut Frame) {
    // Criss-crossed podium, pale tapering skin and two service wings.
    b.block([-8, 0, -8], [8, 10, 8], IRON);
    for y in 0i32..=10 {
        for side in 0..4 {
            for u in -12i32..=12 {
                if (u + 12).rem_euclid(8) == 0 || ((u + 12).rem_euclid(8) - 4).abs() == (y - 5).abs().min(4) {
                    b.face(side, u, y, 12, TRIM);
                    if y < 10 {
                        b.face(side, u, y + 1, 12, TRIM);
                    }
                }
            }
        }
    }
    for y in 11i32..=102 {
        let r = 12 - (y - 11) * 12 / 91;
        let next = 12 - (y - 10) * 12 / 91;
        if next < r || y % 4 == 3 || y > 85 {
            b.slab(y, r, r, TRIM);
            continue;
        }
        for side in 0..4 {
            for u in -r..=r {
                let m = if u.abs() == r || u % 2 == 0 {
                    TRIM
                } else if y % 12 == 0 {
                    LIT
                } else {
                    GLASS
                };
                b.face(side, u, y, r, m);
            }
        }
    }
    for sign in [-1i32, 1] {
        for y in 44..=76 {
            let depth = 8 - (y - 44) / 14;
            for u in -2..=2 {
                for i in 3..=depth {
                    b.put(i * sign, y, u, if u == 0 && i == depth { GLASS } else { TRIM });
                }
            }
        }
    }
    b.put(0, 103, 0, LIT);
}

fn salesforce(b: &mut Frame) {
    for y in 0i32..=119 {
        let r = 13 - (y - 35).max(0).pow(2) / 1200;
        let m = if y >= 105 {
            if y % 3 == 0 || y == 119 {
                STEEL
            } else {
                LIT
            }
        } else if y % 4 == 0 {
            STEEL
        } else {
            MIRROR
        };
        b.ring(0, y, 0, r, y % 4 == 0 || y == 119, m);
    }
}

// Fluted shaft topped by an open observation arcade.
fn coit(b: &mut Frame) {
    for y in 0..=55 {
        let r = match y {
            0..=4 => 10,
            5..=8 => 8,
            9..=41 => 6,
            42..=44 => 7,
            _ => 8,
        };
        b.ring(0, y, 0, r, matches!(y, 0 | 4 | 8 | 42 | 44 | 54), STONE);
        if (9..=41).contains(&y) {
            for side in 0..4 {
                for u in [-3, 0, 3] {
                    b.face(side, u, y, 6, TRIM);
                }
            }
        }
    }
    for side in 0..4 {
        for u in -7i32..=7 {
            let offset = ((u + 7) % 5 - 2).abs();
            if offset == 2 {
                continue;
            }
            for y in 46..(53 - offset) {
                for d in 3..=8 {
                    b.face(side, u, y, d, 0);
                }
            }
        }
    }
}

fn morro(b: &mut Frame) {
    // A pointed seaward battery and two projecting landward bastions.
    // The two wall faces recede with height. The space between them makes
    // a walkable upper promenade around the open parade ground.
    for x in -14i32..=14 {
        for z in -14i32..=14 {
            let wing = 6 - ((x.abs() - 8).abs() + (z - 8).abs());
            let point = 14 + z - (x + 2).abs() * 2 / 3;
            let flank = 12 - x.abs() - (z + 3).abs() / 4;
            let d = point.min(flank).min(7 - z).max(wing);
            if d < 0 {
                continue;
            }
            let top = if z < -6 { 6 } else { 12 };
            for h in 0..=top {
                if d < h / 6 || d > 6 && z > -3 && wing < 0 {
                    continue;
                }
                if z >= 1 && x.abs() <= 2 && h < 7 - x.abs() {
                    continue;
                }
                if h == top - 3 && (x + z).rem_euclid(5) == 0 && d < 4 {
                    continue;
                }
                let m = if h == top {
                    TRIM
                } else if h < 2 || h == top - 1 {
                    STEEL
                } else if (x.abs() == 3 && z == 6 && h < 8) || (z == 6 && x.abs() <= 3 && h == 7) {
                    STUCCO
                } else {
                    STONE
                };
                b.put(x, h, z, m);
            }
            if d == top / 6 && (x + z).rem_euclid(4) != 0 {
                b.put(x, top + 1, z, STONE);
            }
        }
    }
    // Stair between the upper platform and the low battery.
    for h in 0..6 {
        b.block([-5, 6 + h, -12 + h], [-3, 6 + h, -11 + h], STONE);
    }
    for (x, z, y) in [(-10, 8, 12), (9, 10, 12), (-2, -12, 6)] {
        for h in 0..=7 {
            let r = match h {
                0 | 5 => 2,
                7 => 0,
                _ => 1,
            };
            b.ring(
                x,
                y + h,
                z,
                r,
                true,
                if h == 3 {
                    IRON
                } else if h >= 5 {
                    TRIM
                } else {
                    STONE
                },
            );
        }
    }
    // Solitary white beacon on the highest tier. The gallery projects
    // beyond the fluted shaft, with a dark cap above the lens.
    b.block([-8, 0, -6], [-2, 16, 0], TRIM);
    for h in 17..=37 {
        let r = match h {
            17..=21 => 3,
            22..=29 => 2,
            30 | 31 => 3,
            32..=34 => 2,
            35 => 1,
            _ => 0,
        };
        let m = match h {
            30 | 31 | 34.. => IRON,
            32 | 33 => LIT,
            _ => TRIM,
        };
        b.ring(-5, h, -3, r, true, m);
        if h < 30 && h % 4 == 0 {
            b.put(-5, h, r - 3, GLASS);
        }
    }
    // A small Puerto Rican flag above the entrance.
    b.block([4, 12, 4], [4, 26, 4], IRON);
    for i in 1..=7 {
        for j in 0i32..=4 {
            let m = if i == 2 && j == 2 {
                TRIM
            } else if i + (j - 2).abs() <= 3 {
                GLASS
            } else if j % 2 == 0 {
                RED
            } else {
                TRIM
            };
            b.put(4 + i, 22 + j, 4, m);
        }
    }
}

fn cathedral(b: &mut Frame) {
    // Deep nave, transept and drum. The main arched doorway faces +z.
    for x in -12i32..=12 {
        for z in -12i32..=12 {
            let nave = x.abs() <= 7;
            let crossing = (z + 4).abs() <= 4;
            if !nave && !crossing {
                continue;
            }
            let gable = (6 - x.abs().min((z + 4).abs())).max(0) / 2;
            let h = 11 + gable;
            if z.abs() == 12 || x.abs() == 12 || x.abs() == 7 && !crossing || (z + 4).abs() == 4 && !nave {
                for y in 0..h {
                    if z == 12 && x.abs() <= 2 && y < 7 - x.abs() {
                        continue;
                    }
                    let m = if (4..=8).contains(&y) && (x.abs() == 7 && z % 4 == 0 || z == 12 && x.abs() == 5) {
                        GLASS
                    } else if y == 10 || x.abs() == 3 {
                        TRIM
                    } else {
                        STUCCO
                    };
                    b.put(x, y, z, m);
                }
            }
            b.put(x, h, z, BRICK);
            b.put(x, h - 1, z, BRICK);
        }
    }
    for h in 12..=23 {
        let r = if h <= 18 { 5 } else { land::root(25 - (h - 18) * (h - 18)) };
        b.ring(0, h, -4, r, true, if h <= 18 { STUCCO } else { BRICK });
    }
    for h in 0..=23 {
        let r = match h {
            0..=14 => 3,
            15..=21 => 2,
            22 => 1,
            _ => 0,
        };
        for u in -r..=r {
            for v in -r..=r {
                if (16..=19).contains(&h) && (u == 0 || v == 0) {
                    continue;
                }
                b.put(-9 + u, h, 9 + v, if h == 14 || h == 20 { TRIM } else { STUCCO });
            }
        }
    }
    b.block([0, 14, 12], [0, 19, 12], TRIM);
    b.block([-2, 17, 12], [2, 17, 12], TRIM);
}

fn capitol(b: &mut Frame) {
    for y in 0..=3 {
        b.slab(y, 14, 14 - y, STONE);
    }
    b.setback(4, 15, 13, 8, TRIM);
    for sign in [-1, 1] {
        for u in (-12..=12).step_by(3) {
            b.block([u, 4, 11 * sign], [u, 14, 11 * sign], TRIM);
            for x in u - 1..=u + 1 {
                b.put(x, 14, 11 * sign, STONE);
            }
        }
    }
    b.slab(15, 14, 12, STONE);
    for y in 16..=39 {
        let (r, m) = match y {
            16..=17 => (10, TRIM),
            18..=23 => (9, if y % 4 == 0 { GLASS } else { STONE }),
            24..=25 => (10, TRIM),
            26..=34 => (land::root(100 - (y - 25) * (y - 25)), TRIM),
            35 => (4, STONE),
            36..=37 => (2, GLASS),
            38 => (2, TRIM),
            _ => (0, STEEL),
        };
        b.ring(0, y, 0, r, y == 16 || y >= 24, m);
        if (18..=23).contains(&y) {
            for side in 0..4 {
                for u in [-3, 0, 3] {
                    b.face(side, u, y, 10, TRIM);
                }
            }
        }
    }
}

pub(super) fn landmark(w: &mut W, city: u32, id: usize, x: i32, y: i32, z: i32) {
    if !(0..=238).contains(&y) {
        return;
    }
    let (height, draw): (i32, fn(&mut Frame)) = match (city, id) {
        (1, 0) => (137, pearl),
        (1, 1) => (168, shanghai_tower),
        (1, 2) => (138, financial_center),
        (2, 0) => (143, empire),
        (2, 1) => (128, chrysler),
        (2, 2) => (162, one_world),
        (3, 0) => (103, pyramid),
        (3, 1) => (119, salesforce),
        (3, 2) => (55, coit),
        (4, 0) => (37, morro),
        (4, 1) => (23, cathedral),
        (4, 2) => (39, capitol),
        _ => return,
    };
    draw(&mut Frame { w, x, y, z, height, rotated: false });
}

#[cfg(test)]
mod tests {
    use super::*;

    // A breadth-first walk from the pad catches a floating sign, a broken
    // setback or an unconnected spire. A filled voxel outside the envelope
    // also fails the count, even if it's in a different sparse tile.
    fn check(w: &W, radius: i32, base: i32, top: i32) {
        let span = 2 * radius + 1;
        let mut seen = vec![false; (span * span * (top - base + 1)) as usize];
        let mut todo = Vec::new();
        for i in -radius..=radius {
            for j in -radius..=radius {
                todo.push((i, base, j));
            }
        }
        let mut n = 0;
        while let Some((x, y, z)) = todo.pop() {
            if x.abs() > radius || z.abs() > radius || !(base..=top).contains(&y) {
                continue;
            }
            let slot = (x + radius + span * (z + radius + span * (y - base))) as usize;
            if seen[slot] {
                continue;
            }
            seen[slot] = true;
            let m = w.vox(128 + x, y, 128 + z);
            if m == 0 {
                continue;
            }
            assert!(matches!(m,16..=23|27..=31));
            n += 1;
            for (u, v) in D4 {
                todo.push((x + u, y, z + v));
            }
            todo.push((x, y + 1, z));
            todo.push((x, y - 1, z));
        }
        assert!(n > 0);
        assert_eq!(w.fill.iter().map(|a| *a as usize).sum::<usize>(), n);
    }

    #[test]
    fn each_floor_keeps_the_four_piers_and_does_not_claim_the_next_storey() {
        for city in 1..=4 {
            for style in 0..if city == 3 { 5 } else { 4 } {
                let mut w = W::blank(1, 8);
                let floors = if style >= 3 { 24 } else { 4 };
                for f in 0..=floors {
                    build(&mut w, city, 128, 70, 128, style, f, floors, city.wrapping_mul(2053) + style);
                    if f < floors {
                        for u in [-6, 6] {
                            for v in [-6, 6] {
                                for h in 0..6 {
                                    assert_ne!(w.vox(128 + u, 70 + 6 * f + h, 128 + v), 0);
                                }
                            }
                        }
                    }
                    let top = 70 + 6 * f + if f == floors { 9 } else { 5 };
                    check(&w, 7, 70, top);
                }
            }
        }
    }

    #[test]
    fn sf_courses_fit_the_recyclable_volume_and_keep_entry_and_piers() {
        for style in 5..=sf_blocks::COTTAGE {
            let extent = if style == sf_blocks::COTTAGE { 6 } else { 7 };
            for seed in 0..12 {
                let mut w = W::blank(8, 8);
                for floor in 0..=3 {
                    build(&mut w, 3, 128, 64, 128, style, floor, 3, seed);
                    let base = 64 + 6 * floor;
                    check(&w, extent, 64, base + if floor == 3 { 9 } else { 5 });
                    if floor < 3 {
                        for x in [122, 134] {
                            for z in [122, 134] {
                                assert!((0..6).all(|h| w.vox(x, base + h, z) != 0), "pier for style {style}");
                            }
                        }
                    }
                }
                for u in -1..=1 {
                    for v in -extent..=extent {
                        let (x, z) = if hash(128, 128, seed) & 8 == 0 { (u, v) } else { (v, u) };
                        assert!((64..68).all(|h| w.vox(128 + x, h, 128 + z) == 0), "entry for style {style}");
                    }
                }
            }
        }
    }

    #[test]
    fn sf_shells_keep_their_shape_after_an_interrupted_roof_lift() {
        for style in [8, 9, 11, 12] {
            for seed in (0..48).filter(|&s| hash(128, 128, s) >> 20 & 1 == 1).take(4) {
                let mut w = W::blank(seed, 8);
                let mut straight = W::blank(seed, 8);
                let lift = |w: &mut W, floor, floors| build(w, 3, 128, 64, 128, style, floor, floors, seed);
                for f in 0..=7 {
                    lift(&mut w, f, 7);
                }
                check(&w, 7, 64, 115);
                for y in 106..=115 {
                    for x in 121..=135 {
                        for z in 121..=135 {
                            w.put(x, y, z, 0);
                        }
                    }
                }
                check(&w, 7, 64, 105);
                for f in 0..=16 {
                    lift(&mut straight, f, 16);
                    if f >= 7 {
                        lift(&mut w, f, 16);
                    }
                }
                check(&w, 7, 64, 169);
                assert_eq!(w.vox(128, 169, 128), LIT);
                assert!((0..4).all(|side| {
                    let (dx, dz) = D4[side];
                    w.vox(128 + dx * 7, 69, 128 + dz * 7) != 0
                }));
                for y in 64..=169 {
                    for x in 121..=135 {
                        for z in 121..=135 {
                            assert_eq!(w.vox(x, y, z), straight.vox(x, y, z));
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn ferry_opens_to_the_water_and_shows_a_clock_on_each_face() {
        let mut w = W::blank(8, 8);
        ferry(&mut w, 128, 64, 128);
        check(&w, 15, 64, 107);
        for x in -15..=15 {
            for z in -1..=1 {
                assert!((0..5).all(|y| w.vox(x + 128, y + 64, z + 128) == 0));
            }
        }
        for (x, z) in D4 {
            assert_eq!(w.vox(128 + x * 5, 90, 128 + z * 5), IRON);
            assert_eq!(w.vox(128 + x * 5, 89, 128 + z * 5), LIT);
        }
        assert_eq!(w.vox(128, 107, 128), LIT);
    }

    #[test]
    fn offshore_landmarks_remain_within_the_reserved_island() {
        for (city, y, draw) in [(2, 68, liberty as fn(&mut Frame)), (3, 69, alcatraz)] {
            let mut w = W::blank(city, 8);
            draw(&mut Frame { w: &mut w, x: 128, y, z: 128, height: 72, rotated: false });
            check(&w, 16, y, y + 72);
            for u in -16..=16 {
                for v in -16..=16 {
                    if u * u + v * v > 16 * 16 {
                        assert!((y..=y + 72).all(|h| w.vox(128 + u, h, 128 + v) == 0));
                    }
                }
            }
        }
    }

    #[test]
    fn landmarks_fit_the_square_and_keep_their_crowns_on_a_hill() {
        for city in 1..=4 {
            for id in 0..3 {
                for y in [68, 123] {
                    let mut w = W::blank(1, 8);
                    landmark(&mut w, city, id, 128, y, 128);
                    check(&w, 14, y, 238);
                    assert!((114..=142).any(|x| (114..=142).any(|z| w.vox(x, y + 21, z) != 0)));
                }
            }
        }
    }
}

// Liberty Island and Alcatraz sit outside the street network. The coast
// generator reserves a solid circular pad in each island's interior.
pub(super) fn offshore(w: &mut W, city: u32) {
    let scale = w.n as i32 / 1024;
    if scale == 0 {
        return;
    }
    match city {
        2 => liberty(&mut Frame { w, x: 247 * scale, y: 68, z: 842 * scale, height: 72, rotated: false }),
        3 => alcatraz(&mut Frame { w, x: 546 * scale, y: 69, z: 145 * scale, height: 36, rotated: false }),
        _ => (),
    }
}

// The figure looks east across the harbor. Horizontal offsets along the
// facade go from the uplifted torch on the viewer's left to the tablet.
fn liberty(b: &mut Frame) {
    // Pointed earthworks and the terraced stone pedestal.
    for y in 0i32..=3 {
        for x in -15i32..=15 {
            for z in -15i32..=15 {
                let a = x.abs().max(z.abs());
                let d = x.abs().min(z.abs());
                if a + d <= 15 || a <= 10 || a <= 13 && d <= 4 && a + d <= 16 {
                    b.put(x, y, z, if y == 3 { TRIM } else { STONE });
                }
            }
        }
    }
    for y in 4..=30 {
        let r: i32 = match y {
            4..=6 => 10,
            7..=9 => 9,
            10..=15 => 8,
            16..=23 => 7,
            24..=25 => 9,
            26..=28 => 7,
            _ => 8,
        };
        if matches!(y, 4 | 6 | 9 | 15 | 23 | 24 | 25 | 28 | 29 | 30) {
            b.slab(y, r, r, TRIM);
            continue;
        }
        for side in 0..4 {
            for u in -r..=r {
                let m = if (18..=21).contains(&y) && u.abs() <= 5 && u % 2 == 0 {
                    IRON
                } else if u.abs() >= r - 1 {
                    TRIM
                } else {
                    STONE
                };
                b.face(side, u, y, r, m);
            }
        }
    }
    // Robe, belt, shoulders and neck. Shift the pleats as they rise.
    for y in 31..=54 {
        let r: i32 = match y {
            31..=35 => 6,
            36..=40 => 5,
            41..=46 => 4,
            47..=51 => 5,
            _ => 2,
        };
        b.ring(0, y, 0, r, true, COPPER);
        if y < 48 {
            for u in [-3, 0, 3] {
                let v = u + (y - 31) / 8 - 1;
                let d = land::root((r * r + r - v * v).max(0)) + 1;
                b.face(1, v, y, d, COPPER);
            }
        }
    }
    // Hair, brow and seven rays of the diadem.
    for y in 53..=59 {
        b.ring(0, y, 0, if y == 53 || y == 59 { 2 } else { 3 }, true, COPPER);
    }
    b.face(1, 0, 55, 4, COPPER);
    for u in [-1, 1] {
        b.face(1, u, 56, 3, IRON);
    }
    for i in 0..=4 {
        b.face(1, 0, 59 + i, 0, COPPER);
        for sign in [-1, 1] {
            for (u, h) in [(3 + i, 57), (3 + i, 58 + i / 2), (2 + i / 2, 58 + i)] {
                b.face(1, sign * u, h, 0, COPPER);
                b.face(1, sign * u, h - 1, 0, COPPER);
            }
        }
    }
    for y in 47..=63 {
        let u = -4 - (y - 47).min(8) / 2;
        b.ring(1, y, -u, if y < 54 { 2 } else { 1 }, true, COPPER);
    }
    for y in 62..=71 {
        let r = match y {
            62..=64 => 1,
            65..=66 => 3,
            67..=68 => 2,
            69..=70 => 1,
            _ => 0,
        };
        b.ring(1, y, 8, r, true, if y < 67 { COPPER } else { LIT });
    }
    for y in 41..=50 {
        let u = 5 + (y - 46i32).abs() / 3;
        b.ring(0, y, -u, 2, true, COPPER);
        for v in 3..=7 {
            b.face(1, v, y, if y < 46 { 3 } else { 2 }, if v == 3 || y == 50 { IRON } else { COPPER });
        }
    }
}

fn alcatraz(b: &mut Frame) {
    // Cellhouse, paired tiers of barred windows, and the exercise yard.
    for y in 0..=14 {
        if matches!(y, 0 | 7 | 14) {
            b.block([-12, y, -8], [12, y, 1], TRIM);
            continue;
        }
        for x in -11i32..=11 {
            for z in -7..=0 {
                if x.abs() < 11 && z != 0 && z != -7 {
                    continue;
                }
                let window = (2..=5).contains(&(y % 7)) && x % 2 != 0;
                b.put(x, y, z, if window { IRON } else { STONE });
            }
        }
    }
    b.block([-8, 15, -5], [8, 16, -2], GLASS);
    b.block([-9, 17, -6], [9, 17, -1], IRON);
    for x in -9..=9 {
        for y in 0..=2 {
            b.put(x, y, 9, TRIM);
        }
    }
    for z in 1..=8 {
        for x in [-9, 9] {
            b.block([x, 0, z], [x, 2, z], TRIM);
        }
    }
    // Tank on a braced frame, separate from the lantern gallery.
    for x in [-8, -4] {
        for z in [3, 7] {
            b.block([x, 0, z], [x, 16, z], IRON);
        }
    }
    for h in 1..=15 {
        let u = -8 + ((h - 1) % 8 - 4i32).abs();
        for z in [3, 7] {
            b.block([u, h - 1, z], [u, h, z], STEEL);
        }
    }
    for y in 16..=24 {
        b.ring(-6, y, 5, if y < 23 { 3 } else { 2 }, true, if y == 16 || y == 22 { IRON } else { TRIM });
    }
    for y in 0..=36 {
        let r = match y {
            0..=8 => 3,
            9..=27 => 2,
            28..=29 => 3,
            30..=33 => 2,
            34..=35 => 1,
            _ => 0,
        };
        let m = match y {
            0..=27 => TRIM,
            30..=32 => LIT,
            _ => IRON,
        };
        b.ring(6, y, 5, r, true, m);
        if y % 6 == 3 && y < 27 {
            b.put(6, y, 5 + r, IRON);
        }
    }
}
