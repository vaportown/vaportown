// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

use super::*;

// Keep each choice independent of the eventual height. A crew can remove
// the roof and add a floor without redrawing a single occupied window.
const VICTORIAN: u32 = 5;
const LOFT: u32 = 6;
const WORKS: u32 = 7;
const CAMPUS: u32 = 8;
const GLASS_TOWER: u32 = 9;
const WAREHOUSE: u32 = 10;
const DECO: u32 = 11;
const TERRACE: u32 = 12;
pub(super) const COTTAGE: u32 = 13;

pub(super) fn course(b: &mut Frame, style: u32, variant: u32, floor: i32, floors: i32) {
    let i = (variant % 4) as usize;
    let (wall, accent) = match style {
        VICTORIAN | COTTAGE => (
            [PASTEL, STUCCO, STEEL, COPPER][i],
            [IRON, COPPER, BRICK, TIMBER][i],
        ),
        LOFT | WAREHOUSE => ([BRICK, BRICK, TIMBER, PASTEL][i], [IRON, COPPER, RED, TIMBER][i]),
        WORKS => ([BRICK, STEEL, IRON, STONE][i], [STEEL, RED, STUCCO, COPPER][i]),
        CAMPUS => ([STONE, TRIM, STEEL, STUCCO][i], [COPPER, TIMBER, IRON, STEEL][i]),
        GLASS_TOWER => ([STEEL, IRON, STEEL, COPPER][i], [COPPER, STEEL, TRIM, STEEL][i]),
        DECO => ([STONE, STUCCO, BRICK, TRIM][i], [COPPER, TIMBER, IRON, COPPER][i]),
        _ => ([STUCCO, PASTEL, TRIM, STEEL][i], [TIMBER, BRICK, COPPER, IRON][i]),
    };
    let d = Design {
        city: 3,
        style,
        variant,
        wall,
        accent,
    };
    let organic = match style {
        CAMPUS | GLASS_TOWER | TERRACE => variant >> 20 & 3 != 0,
        DECO => variant >> 20 & 1 != 0,
        _ => false,
    };
    if organic {
        shell(b, &d, floor, floor == floors);
    } else if style == WORKS {
        // Keep the workshop's robot arms, truck aisle, and sawtooth skylights.
        let shed = Design { style: 2, ..d };
        if floor == floors {
            shed.roof(b);
        } else {
            shed.facade(b, floor, floors);
        }
    } else if floor == floors {
        crown(b, &d);
    } else {
        storey(b, &d, floor);
    }
}

// The street grid stays fixed while the cross-section changes with height.
// A shell can contract to a narrow shaft, open into a pair of galleries,
// or split into four lobes. Corner piers carry the ordinary demolition test.
fn shell(b: &mut Frame, d: &Design, floor: i32, roof: bool) {
    let phase = ((d.variant >> 16) % 12) as i32;
    let bone = [STONE, STUCCO, TRIM, PASTEL][(d.variant >> 8 & 3) as usize];
    let vein = [COPPER, STEEL, TIMBER, COPPER][(d.variant >> 12 & 3) as usize];
    if roof {
        canopy(b, d, bone, vein);
        return;
    }
    let ground = floor == 0;
    let gallery = !ground && (floor + phase) % 4 == 0;
    let flip = (floor / 2 + phase) % 2 == 0;
    let lit = hash(floor, phase, d.variant);
    for y in 0..=5 {
        let h = 6 * floor + y;
        let curl = (h + phase) % 24;
        let sweep = ((curl - 12).abs() - 6) / 2;
        // Opposite ribs exchange places over a four-storey cycle. The
        // integer contours align at every step on both simulation targets.
        let r = if ground {
            [6, 6, 5, 5, 6, 7][y as usize]
        } else if gallery {
            [6, 5, 4, 4, 5, 6][y as usize]
        } else {
            match d.style {
                CAMPUS => [5, 6, 7, 7, 6, 5][y as usize],
                GLASS_TOWER => 4 + (curl - 12).abs() / 4,
                DECO => 4 + ((h + phase) % 18 - 9).abs() / 3,
                _ => [7, 7, 6, 5, 5, 6][y as usize],
            }
        };
        for z in -7i32..=7 {
            for x in -7i32..=7 {
                let (u, v) = if flip { (x, z) } else { (z, x) };
                let (a, c) = (u.abs(), v.abs());
                let disc = x * x + z * z;
                let (dist, radius) = if ground || gallery {
                    (disc, r)
                } else {
                    match d.style {
                        // Ovoid lenses joined at the waist.
                        CAMPUS => (disc + v * v / 2, r),
                        // Sweeping ribs around a variable-diameter shaft.
                        GLASS_TOWER => (disc, r),
                        // Four leaf-shaped projecting bays.
                        DECO => (disc + a.min(c).pow(2), r),
                        // Alternating pairs of rounded balconies.
                        _ => ((a - 2).pow(2) + v * v, r - 2),
                    }
                };
                if dist > radius * (radius + 1) {
                    continue;
                }
                if y == 5 {
                    b.put(x, y, z, if dist >= (radius - 1).pow(2) { bone } else { STEEL });
                    continue;
                }
                // The atrium opens to the sky between bridges. Reserve
                // four entrances and a flat lintel for an address sign.
                if ground && y < 4 && a.min(c) <= 2 {
                    continue;
                }
                if gallery && y < 4 && a <= 3 - y / 2 {
                    continue;
                }
                // Broaden the seam at the notch between two pointed bays.
                // Otherwise the outermost voxel touches only on a diagonal.
                let inset = if d.style == DECO && a.abs_diff(c) <= 1 {
                    2
                } else {
                    1
                };
                if dist < (radius - inset).pow(2) {
                    continue;
                }
                let streak = if x.abs() >= z.abs() {
                    z * x.signum()
                } else {
                    -x * z.signum()
                };
                let rib = match d.style {
                    GLASS_TOWER => (streak - sweep).abs() <= 1,
                    DECO => a.min(c) == 0 || a == c,
                    TERRACE => a == 2 && y > 1,
                    _ => a == 0 || (a - 3).abs() + (y - 2).abs() == 3,
                };
                let face = (x > 0) as u32 + 2 * (z > 0) as u32;
                let m = if rib || ground && y == 4 {
                    bone
                } else if gallery || y == 0 && d.style == TERRACE {
                    vein
                } else if lit >> (3 * face) & 7 == 0 {
                    LIT
                } else if a > c {
                    GLASS
                } else {
                    MIRROR
                };
                b.put(x, y, z, m);
            }
        }
    }
    // Fork each exterior column into the floor plate, both arms sharing
    // an edge with the next voxel even at the narrowest point of a tower.
    for sx in [-1, 1] {
        for sz in [-1, 1] {
            b.block([6 * sx, 0, 6 * sz], [6 * sx, 5, 6 * sz], vein);
            for i in 0..=3 {
                let a = 6 - i;
                let h = 2 + i;
                b.put(sx * a, h, sz * a, bone);
                b.put(sx * (a - 1), h, sz * a, bone);
                b.put(sx * a, h, sz * (a - 1), bone);
                b.put(sx * (a - 1), h, sz * (a - 1), bone);
            }
            if gallery {
                b.ring(4 * sx, 0, 4 * sz, 1, true, TIMBER);
                b.ring(4 * sx, 1, 4 * sz, 1, true, COPPER);
                b.put(4 * sx, 2, 4 * sz, COPPER);
            }
        }
    }
}

// All planter foliage is patinated copper. Live leaf voxels store water
// and would cause a crew to treat a removable crown as a player edit.
fn canopy(b: &mut Frame, d: &Design, bone: u8, vein: u8) {
    let hand = if d.variant & 4 == 0 { 1 } else { -1 };
    b.ring(0, 0, 0, 5, true, vein);
    match d.style {
        CAMPUS => {
            // An oculus under a vented shell. Offset successive louvers
            // to expose a band of sky between the ribs.
            for (i, r) in [6i32, 7, 7, 6, 5, 4, 3, 2].into_iter().enumerate() {
                let y = 1 + i as i32;
                for x in -r..=r {
                    for z in -r..=r {
                        let n = x * x + z * z;
                        if n > r * (r + 1) || n < (r - 1) * (r - 1) {
                            continue;
                        }
                        let fin = x == 0 || z == 0 || (x.abs() - z.abs()).abs() <= 1;
                        if fin || y % 2 == 1 || r < 4 {
                            b.put(x, y, z, if fin { bone } else { MIRROR });
                        }
                    }
                }
            }
            b.ring(0, 9, 0, 2, true, GLASS);
            b.put(0, 9, 0, LIT);
        }
        GLASS_TOWER | DECO => {
            // Ribs peel away from the center to catch the wind. The
            // shorter pair leaves a saddle between the two high scoops.
            for y in 1..=9 {
                b.ring(0, y, 0, (9 - y) / 3, true, if y == 9 { LIT } else { MIRROR });
                for side in 0..4 {
                    if side % 2 == 1 && y > 5 {
                        continue;
                    }
                    let depth = if d.style == DECO {
                        5 - y / 3
                    } else {
                        3 + y * y / 20
                    };
                    let edge = ((y - 1) / 2 - 2) * hand;
                    for i in -2i32..=2 {
                        let u = edge + i;
                        let m = if i.abs() == 2 {
                            bone
                        } else if i == 0 {
                            vein
                        } else {
                            GLASS
                        };
                        b.face(side, u, y, depth, m);
                        b.face(side, u, y, depth - 1, m);
                    }
                }
            }
        }
        _ => {
            // Four planted terraces under the petals of a shade canopy.
            for x in [-3, 3] {
                for z in [-3, 3] {
                    b.ring(x, 1, z, 2, true, TIMBER);
                    b.ring(x, 2, z, 2, true, COPPER);
                    b.ring(x, 3, z, 1, true, COPPER);
                }
            }
            b.block([0, 1, 0], [0, 8, 0], bone);
            for side in 0..4 {
                for r in 0..=6 {
                    let h = [5, 5, 5, 5, 6, 7, 8][r as usize];
                    let span = [0, 1, 1, 2, 2, 1, 0][r as usize];
                    for u in -span..=span {
                        b.face(side, u, h, r, if u == 0 { bone } else { GLASS });
                        b.face(side, u, h - 1, r, vein);
                    }
                }
            }
            b.put(0, 9, 0, LIT);
        }
    }
}

fn storey(b: &mut Frame, d: &Design, floor: i32) {
    let (style, wall, accent) = (d.style, d.wall, d.accent);
    let house = matches!(style, VICTORIAN | COTTAGE);
    let brick = matches!(style, LOFT | WAREHOUSE);
    let ground = floor == 0;
    let r: i32 = if style == COTTAGE { 5 } else { 6 };
    let frame = match style {
        GLASS_TOWER | DECO | WAREHOUSE => wall,
        CAMPUS => STEEL,
        LOFT => STONE,
        _ => TRIM,
    };
    b.slab(5, r, r, frame);
    for side in 0..4 {
        let front = side % 2 == 0;
        let entry = ground && (front || matches!(style, CAMPUS | GLASS_TOWER | DECO));
        let width = if matches!(style, WAREHOUSE | CAMPUS) { 3 } else { 2 };
        for u in -r..=r {
            let a = u.abs();
            let bay = (u + r) / 3;
            let lit = hash(7 * side + bay, floor, d.variant) % 8 < if ground { 4 } else { 1 };
            let pane = if lit {
                LIT
            } else if matches!(style, GLASS_TOWER | CAMPUS) {
                MIRROR
            } else {
                GLASS
            };

            // Recess the office lobby behind the pillars. Leave the central
            // aisle open through both shop fronts, even on the smallest lots.
            for y in 0..5 {
                if entry && a <= width && y < 4 {
                    continue;
                }
                let m = if a == r {
                    frame
                } else if ground && !house && style != WAREHOUSE {
                    match (a, y) {
                        (_, 4) => accent,
                        (_, 0) => frame,
                        (3, _) if width < 3 => wall,
                        _ => pane,
                    }
                } else if house {
                    if y == 0 || y == 4 || a % 3 == 0 {
                        wall
                    } else {
                        pane
                    }
                } else if brick {
                    // Recessed arched openings with stone sills.
                    match (a % 4, y) {
                        (2, _) => wall,
                        (_, 0) => frame,
                        (0, 4) => TRIM,
                        (_, 4) => wall,
                        (1, 3) => TRIM,
                        (_, 1) if style == WAREHOUSE => wall,
                        _ => pane,
                    }
                } else if style == DECO {
                    if a == 0 || a == 3 || a == 5 {
                        wall
                    } else if y == 0 {
                        accent
                    } else {
                        pane
                    }
                } else if style == CAMPUS {
                    if y == 0 || (u + 6) % 4 == 0 {
                        wall
                    } else {
                        pane
                    }
                } else if style == TERRACE {
                    if a == 2 || y == 0 {
                        wall
                    } else {
                        pane
                    }
                } else if y == 0 && floor % 4 == 0 {
                    accent
                } else {
                    pane
                };
                let deep = ground && matches!(style, CAMPUS | GLASS_TOWER) && a < r;
                b.face(side, u, y, if deep { r - 1 } else { r }, m);
            }

            if house && front && (2..=4).contains(&a) && !(ground && a == 2) {
                for y in 0..=5 {
                    let material = match (a, y) {
                        (_, 0 | 4) | (2 | 4, 3) => TRIM,
                        (_, 5) => accent,
                        _ => pane,
                    };
                    b.face(side, u, y, r + 1, material);
                }
            } else if entry && a <= width + 1 {
                let shade = if style == WAREHOUSE {
                    if a % 2 == 0 {
                        STUCCO
                    } else {
                        IRON
                    }
                } else if house || a % 2 == 0 && matches!(style, LOFT | TERRACE) {
                    TRIM
                } else {
                    accent
                };
                b.face(side, u, 4, r + 1, shade);
                b.face(side, u, 5, r + 1, frame);
                if a == width + 1 {
                    for y in 0..4 {
                        b.face(side, u, y, r + 1, if y == 3 { LIT } else { frame });
                    }
                }
            } else if brick && a % 4 == 2 {
                for y in 0..=5 {
                    b.face(side, u, y, 7, if y == 5 { STONE } else { wall });
                }
            } else if style == DECO && (a == 5 || a == 0 && !ground) {
                for y in 0..=5 {
                    b.face(
                        side,
                        u,
                        y,
                        7,
                        if floor % 5 == 4 && y == 5 { accent } else { wall },
                    );
                }
            } else if style == GLASS_TOWER && !ground {
                // Diagonal braces cross at each mechanical floor.
                let slope = (floor * 6) % 12;
                for y in 0..=5 {
                    if a == (slope + y - 6).abs() || a == (slope + y - 5).abs() {
                        b.face(side, u, y, 7, accent);
                    }
                }
            } else if style == CAMPUS && !ground && (a <= 4 || floor % 3 == 0) {
                b.face(side, u, 5, 7, wall);
                if (u + 6) % 4 == 0 {
                    for y in 0..5 {
                        b.face(side, u, y, 7, accent);
                    }
                }
            } else if style == TERRACE && !ground && (u - 2 * ((side + floor) % 3 - 1)).abs() <= 3 {
                b.face(side, u, 0, 7, TRIM);
                b.face(side, u, 1, 7, if a % 3 == 0 { accent } else { GLASS });
                b.face(side, u, 2, 7, accent);
            }
        }
    }
    for x in [-6, 6] {
        for z in [-6, 6] {
            b.block([x, 0, z], [x, 5, z], frame);
            if style == COTTAGE {
                b.put(x, 5, z - z.signum(), frame);
            }
        }
    }
    if ground {
        // A lobby with two desks, or a pair of pallet racks off the loading aisle.
        for x in [-4, 4] {
            // Leave the cross passage through four-sided lobbies open.
            if matches!(style, CAMPUS | GLASS_TOWER | DECO) {
                b.block([x, 0, -4], [x, 0, -2], accent);
                b.put(x, 1, -3, LIT);
                continue;
            }
            b.block([x, 0, -2], [x, 0, 2], accent);
            if style == WAREHOUSE {
                b.block([x, 1, -2], [x, 2, -1], TIMBER);
                b.block([x, 1, 1], [x, 1, 2], STEEL);
            } else {
                b.put(x, 1, -1, IRON);
                b.put(x, 1, 2, LIT);
            }
        }
    }
}

fn crown(b: &mut Frame, d: &Design) {
    let swap = if d.variant & 4 == 0 { -1 } else { 1 };
    let profile = (d.variant >> 5) % 4;
    let (wall, accent) = (d.wall, d.accent);
    match d.style {
        VICTORIAN | COTTAGE => {
            // Offset gables, a painted verge, and a round corner turret.
            let r: i32 = if d.style == COTTAGE { 5 } else { 6 };
            for x in -r - 1..=r + 1 {
                let h = if profile < 2 {
                    r - 1 - (x.abs() - 3).abs()
                } else {
                    5 - (x * swap + 1).abs() / 2
                };
                for z in -r - 1..=r + 1 {
                    if z.abs() == r && x.abs() <= r {
                        for y in 0..h {
                            let attic = x.abs() == 3 && profile < 2 && (1..=2).contains(&y);
                            b.put(x, y, z, if attic { GLASS } else { wall });
                        }
                    }
                    if x.abs() == r && z.abs() <= r {
                        b.block([x, 0, z], [x, h - 1, z], wall);
                    }
                    let tile = if z.abs() == r + 1 { TRIM } else { accent };
                    b.put(x, h, z, tile);
                    b.put(x, h - 1, z, tile);
                }
            }
            if profile % 2 == 0 {
                let x = 3 * swap;
                for y in 0..=9 {
                    let radius = match y {
                        0..=5 => 2,
                        6 => 3,
                        7 => 2,
                        8 => 1,
                        _ => 0,
                    };
                    let m = match y {
                        0..=3 => wall,
                        4 => GLASS,
                        5 => TRIM,
                        _ => accent,
                    };
                    b.ring(x, y, 3, radius, true, m);
                }
            }
            b.block([-4 * swap, 0, -4], [-4 * swap, 6, -3], BRICK);
            b.block([-4 * swap, 7, -4], [-4 * swap, 7, -3], STONE);
        }
        DECO => {
            // Stepped stone shoulders carry a narrower copper lantern.
            for y in 0..=8 {
                let r: i32 = 6 - (y + 1) / 2;
                let h = if profile < 2 { r } else { (r - 1).max(1) };
                b.slab(y, r, h, if y % 2 == 0 { wall } else { accent });
                if y % 2 == 1 {
                    for side in 0..4 {
                        let (half, depth) = if side % 2 == 0 { (r, h) } else { (h, r) };
                        for u in -half..=half {
                            let m = if u.abs() == half || u == 0 {
                                wall
                            } else if y == 7 {
                                LIT
                            } else {
                                GLASS
                            };
                            b.face(side, u, y, depth, m);
                        }
                    }
                }
            }
            b.slab(9, 1, 1, accent);
        }
        LOFT | WAREHOUSE => {
            // A glazed barrel vault for the old sheds, or a short monitor
            // behind stepped firewalls on the converted residential blocks.
            let shed = d.style == WAREHOUSE;
            let width: i32 = if shed { 6 } else { 4 };
            for x in -width..=width {
                let h = if shed {
                    1 + land::root(36 - x * x) * 2 / 3
                } else {
                    3 - x.abs() / 3
                };
                for z in -6i32..=6 {
                    if z.abs() == 6 || x.abs() == width {
                        b.block([x, 0, z], [x, h - 1, z], if z.abs() == 6 { wall } else { GLASS });
                    }
                    let mat = if z.abs() == 6 {
                        STONE
                    } else if z % 3 == 0 {
                        IRON
                    } else if x.abs() <= 2 {
                        GLASS
                    } else {
                        STEEL
                    };
                    b.block([x, h - 1, z], [x, h, z], mat);
                }
            }
            for z in [-6, 6] {
                for x in -6i32..=6 {
                    let h = if shed { 0 } else { 4 - x.abs() / 2 };
                    b.block([x, 0, z], [x, h, z], wall);
                    b.put(x, h + 1, z, STONE);
                }
            }
            let x = 5 * swap;
            b.block([x, 0, 2], [x, 6, 3], wall);
            b.block([x, 7, 2], [x, 7, 3], IRON);
        }
        CAMPUS => {
            // Sunshades on one side of a ventilated mechanical court.
            for side in 0..4 {
                for u in -6..=6 {
                    b.face(side, u, 0, 6, wall);
                }
            }
            for x in [-5, 0, 5] {
                for z in [-5, -1] {
                    b.block([x, 0, z], [x, 3, z], accent);
                }
            }
            for x in -5..=5 {
                for z in -5..=-1 {
                    b.put(x, 4, z, if x % 5 == 0 { STEEL } else { MIRROR });
                }
            }
            for x in [-4, 0, 4] {
                b.block([x - 1, 0, 2], [x + 1, 1, 4], STEEL);
                b.ring(x, 2, 3, 1, true, IRON);
                b.put(x, 2, 3, STEEL);
            }
            if profile == 0 {
                b.block([-5, 5, -5], [-5, 8, -5], IRON);
                b.put(-5, 9, -5, LIT);
            }
        }
        GLASS_TOWER => {
            let tower = Design { style: 3, ..*d };
            tower.roof(b);
        }
        _ => d.roof(b),
    }
}

// An east-west passage links the plaza to the water. A clock faces each
// approach above the arched market hall and the open belfry.
pub(in crate::town) fn ferry(w: &mut W, x: i32, y: i32, z: i32) {
    let mut b = Frame {
        w,
        x,
        y,
        z,
        height: 43,
        rotated: true,
    };
    for x in -15i32..=15 {
        let offset = ((x + 3).rem_euclid(6) - 3).abs();
        let edge = x.abs() == 15;
        for sign in [-1, 1] {
            for h in 0..=11 {
                if h < 7 - offset / 2 && offset < 3 {
                    continue;
                }
                let m = if h == 7 || h == 11 || offset == 3 {
                    TRIM
                } else if h > 7 {
                    GLASS
                } else {
                    STONE
                };
                b.put(x, h, sign * 6, m);
                if offset == 3 || h == 7 || h == 11 {
                    b.put(x, h, sign * 7, if h == 0 { STEEL } else { STONE });
                }
            }
            if x.abs() > 3 && x.abs() < 14 {
                b.put(x, 0, sign * 4, TIMBER);
                b.put(x, 4, sign * 4, if offset % 2 == 0 { TRIM } else { COPPER });
                if offset == 3 {
                    b.block([x, 1, sign * 4], [x, 3, sign * 4], TIMBER);
                }
            }
        }
        for z in -6i32..=6 {
            let h = 15 - z.abs() / 2;
            if edge {
                b.block([x, 0, z], [x, h - 1, z], STONE);
            }
            b.block(
                [x, h - 1, z],
                [x, h, z],
                if z.abs() <= 1 { GLASS } else { COPPER },
            );
        }
    }
    b.slab(11, 5, 7, TRIM);
    for h in 12..=36 {
        let r = if matches!(h, 12 | 20 | 21 | 31 | 36) { 5 } else { 4 };
        if r == 5 {
            b.slab(h, r, r, TRIM);
            continue;
        }
        for side in 0..4 {
            for u in -4i32..=4 {
                if (32..=35).contains(&h) && u.abs() < 3 && u != 0 && h < 36 - u.abs() / 2 {
                    continue;
                }
                let slot = h < 20 && h > 14 && u.abs() == 2;
                b.face(
                    side,
                    u,
                    h,
                    r,
                    if slot {
                        IRON
                    } else if u.abs() == 4 {
                        TRIM
                    } else {
                        STONE
                    },
                );
            }
        }
    }
    for side in 0..4 {
        for u in -4i32..=4 {
            for v in -4i32..=4 {
                let d = u * u + v * v;
                if d <= 19 {
                    let hand = u == 0 && (0..=2).contains(&v) || v == 0 && (-2..=0).contains(&u);
                    b.face(side, u, 26 + v, 5, if hand || d > 12 { IRON } else { LIT });
                }
            }
        }
    }
    for h in 37..=41 {
        b.slab(h, 41 - h, 41 - h, COPPER);
    }
    b.put(0, 42, 0, IRON);
    b.put(0, 43, 0, LIT);
}
