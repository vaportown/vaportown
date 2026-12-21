// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The four harbor plans compress distance, but keep north at the top,
// the order of the river crossings and the land on either bank. Coordinates
// are in a 1024-square plan. Streets, vehicles and doors retain their width
// on the larger map, where each block splits into four.
use super::*;

type Point = (i32, i32);
type Block = (i32, i32, i32, i32, i32);

const SHANGHAI: &[Block] = &[
    (648, 448, 96, 96, 68), // Lujiazui
    (352, 448, 96, 96, 68), // Bund
    (112, 448, 96, 96, 69), // Jing'an
    (400, 184, 96, 96, 68), // Hongkou
    (672, 144, 96, 48, 68), // Yangpu
    (888, 448, 96, 96, 68), // Century Park
    (536, 728, 96, 96, 68), // Expo
    (208, 728, 96, 96, 69), // Xuhui
    (840, 752, 96, 96, 69), // Zhangjiang
];
const NEW_YORK: &[Block] = &[
    (496, 360, 96, 96, 71), // Midtown
    (416, 648, 96, 96, 69), // Lower Manhattan
    (576, 104, 96, 48, 72), // Upper Manhattan
    (832, 360, 96, 96, 69), // Long Island City
    (752, 648, 96, 96, 69), // DUMBO
    (744, 888, 96, 48, 70), // Brooklyn Heights
    (128, 648, 96, 96, 69), // Jersey City
    (176, 360, 96, 96, 70), // Hoboken
    (864, 136, 96, 48, 70), // Astoria
];
const SAN_FRANCISCO: &[Block] = &[
    (528, 464, 96, 96, 71), // Financial District
    (880, 600, 96, 96, 69), // Oakland
    (480, 280, 48, 48, 75), // Telegraph Hill
    (200, 464, 96, 96, 77), // Richmond
    (480, 736, 96, 96, 73), // Mission
    (144, 736, 96, 96, 75), // Sunset
    (200, 80, 48, 48, 78),  // Marin
    (856, 856, 96, 48, 68), // Alameda
    (544, 936, 96, 48, 69), // Bayview
];
const SAN_JUAN: &[Block] = &[
    (200, 248, 96, 96, 72), // Old San Juan
    (640, 296, 96, 48, 68), // Condado
    (400, 296, 48, 48, 70), // Puerta de Tierra
    (648, 512, 96, 96, 69), // Santurce
    (896, 360, 96, 48, 68), // Isla Verde
    (616, 752, 96, 96, 70), // Hato Rey
    (136, 680, 96, 96, 68), // Cataño
    (440, 480, 48, 48, 69), // Miramar
    (848, 848, 96, 96, 72), // Río Piedras
];

// A scanline cuts a set of disjoint intervals even along the concave
// north shore of San Juan and the hairpin of the Huangpu.
fn polygon(map: &mut [u8], n: usize, boundary: &[Point], land: bool) {
    let m = n as i32;
    let mut xs = Vec::with_capacity(boundary.len());
    for (j, row) in map.chunks_exact_mut(n).enumerate() {
        xs.clear();
        let mut last = *boundary.last().unwrap();
        for &(x, z) in boundary {
            let y = j as i32 * 1024;
            let (a, b) = last;
            if (z * m > y) != (b * m > y) {
                let u = x * m + (y - z * m) * (a - x) / (b - z);
                xs.push((u / 1024).clamp(0, m) as usize);
            }
            last = (x, z);
        }
        xs.sort_unstable();
        for pair in xs.chunks_exact(2) {
            row[pair[0]..pair[1]].fill(land as u8);
        }
    }
}

// Shoreline, tributaries and outlying islands. The distance transform
// below turns these outlines into beaches, steep headlands and deep channels.
#[rustfmt::skip]
fn coasts(city: u32, n: usize) -> Vec<u8> {
    let mut map = vec![0;n*n];
    let mut draw = |land, boundary:&[Point]| polygon(&mut map,n,boundary,land);
    match city {
        1 => {
            // Huangpu running north past the Bund and east around Lujiazui.
            draw(true,&[(0,0),(866,0),(812,88),(774,188),(699,224),(561,230),(484,274),
                (456,342),(462,440),(500,548),(472,584),(405,627),(364,710),(348,794),
                (263,873),(190,941),(171,1024),(0,1024)]);
            draw(true,&[(981,0),(1024,0),(1024,1024),(259,1024),(277,961),(357,903),
                (413,842),(430,724),(444,664),(522,617),(584,561),(552,477),
                (535,398),(554,340),(612,316),(745,308),(832,258),(910,153)]);
            // Suzhou Creek, including the loop near the confluence.
            draw(false,&[(0,258),(92,281),(165,266),(216,294),(278,311),(356,293),
                (417,314),(495,306),(493,334),(411,333),(358,316),(277,335),(202,314),
                (159,285),(99,303),(0,282)]);
            draw(false,&[(554,956),(558,915),(670,867),(730,797),(753,766),(761,841),(674,898),(568,929)]);
            draw(false,&[(794,626),(792,387),(746,301),(770,307),(814,389),(811,583),(1024,542),(1024,560),(811,607)]);
        }
        2 => {
            // Hudson, East River, Manhattan and New York Harbor.
            draw(true,&[(0,0),(354,0),(323,118),(269,221),(281,307),(257,510),
                (235,593),(240,732),(193,780),(57,790),(41,861),(0,868)]);
            draw(true,&[(521,0),(674,0),(695,117),(626,220),(611,310),(605,420),(577,493),
                (527,580),(527,680),(483,753),(379,785),(329,743),(307,665),(323,565),(383,451),
                (389,317),(444,185),(460,88)]);
            draw(true,&[(776,0),(1024,0),(1024,1024),(681,1024),(589,966),(627,818),
                (605,760),(635,658),(643,563),(727,472),(712,378),(735,263),(795,207),(741,85)]);
            // Roosevelt Island, Governors Island, Ellis Island and Liberty Island.
            draw(true,&[(685,237),(692,259),(660,414),(647,425),(651,381)]);
            draw(true,&[(457,821),(503,800),(557,853),(532,922),(466,891)]);
            draw(true,&[(194,763),(236,775),(227,795),(189,788)]);
            draw(true,&[(211,815),(249,804),(282,829),(271,868),(224,879),(208,853)]);
            draw(true,&[(0,955),(117,939),(160,1024),(0,1024)]);
        }
        3 => {
            // Marin and the Golden Gate, with the Pacific to the west.
            draw(true,&[(0,0),(403,0),(351,57),(288,64),(284,114),(241,162),(119,155),(87,182),(27,144),(0,113)]);
            draw(true,&[(0,365),(60,337),(143,356),(176,321),(205,300),(296,304),(351,286),
                (367,262),(424,250),(444,213),(501,212),(553,255),(555,320),(639,380),
                (651,501),(614,544),(621,629),(587,715),(618,829),(686,908),(643,1024),
                (0,1024),(22,836),(29,652),(52,531),(55,444)]);
            // Oakland, Alameda and the narrow estuary between them.
            draw(true,&[(914,0),(1024,0),(1024,798),(930,739),(881,716),(780,716),(753,652),
                (739,576),(765,503),(809,433),(794,386),(854,323),(836,244),(912,173)]);
            draw(true,&[(703,791),(742,752),(884,754),(962,797),(991,849),(946,936),(794,939),(743,894)]);
            draw(true,&[(624,359),(666,325),(697,350),(700,413),(679,436),(652,398)]);
            draw(true,&[(491,146),(518,120),(568,117),(593,149),(569,175),(512,167)]);
            draw(true,&[(523,0),(567,0),(645,60),(590,82),(496,60)]);
        }
        _ => {
            // The old walled islet, a narrow neck at Puerta de Tierra, a
            // sheltered western bay and the sandbar north of Condado Lagoon.
            draw(true,&[(61,104),(122,132),(244,142),(313,172),(356,219),(470,238),
                (489,298),(457,361),(319,335),(277,365),(164,369),(110,346),(76,254)]);
            draw(true,&[(0,418),(59,396),(130,453),(100,519),(68,534),(77,588),(166,548),
                (231,550),(267,628),(235,673),(282,707),(347,658),(401,677),(437,743),(500,666),
                (461,598),(379,569),(349,491),(407,399),(547,407),(747,396),(744,367),
                (588,358),(524,336),(512,278),(566,227),(689,214),(761,229),(844,281),
                (967,298),(1024,276),(1024,499),(960,518),(923,451),(854,453),(819,538),
                (898,603),(955,583),(1024,697),(1024,1024),(0,1024)]);
            // San José Lagoon and Martín Peña channel.
            draw(false,&[(1024,481),(972,462),(905,478),(819,542),(787,596),(674,632),
                (556,626),(447,571),(404,597),(549,654),(698,654),(816,626),(879,699),
                (962,687),(1024,629)]);
            draw(true,&[(272,418),(297,386),(317,411),(309,476),(232,480)]);
            draw(true,&[(146,497),(196,438),(209,454),(197,490)]);
        }
    }
    map
}

// Chamfer distance in thirds of a column. A single distance field on
// both sides of each shore gives the channel and the beach matching banks.
fn bank(mask: &[u8], n: usize) -> Vec<u8> {
    let mut d = vec![u8::MAX; mask.len()];
    for reverse in [false, true] {
        let at = |k| if reverse { mask.len() - 1 - k } else { k };
        for k in 0..mask.len() {
            let mut near = |i: usize, weight: u8| {
                let (p, q) = (at(k), at(i));
                let step = if mask[p] != mask[q] { 2 } else { d[q].saturating_add(weight) };
                d[p] = d[p].min(step);
            };
            if k % n > 0 {
                near(k - 1, 3)
            }
            if k >= n {
                near(k - n, 3);
                if k % n > 0 {
                    near(k - n - 1, 4)
                }
                if k % n + 1 < n {
                    near(k - n + 1, 4)
                }
            }
        }
    }
    d
}

// Smooth value noise with integer interpolation shared by Wasm and native worlds.
fn texture(x: i32, z: i32, s: i32, seed: u32) -> i32 {
    let (a, b) = (x / s, z / s);
    let sample = |i, j| (hash(i, j, seed) >> 24) as i32 - 128;
    let lerp = |p: i32, q: i32, w: i32| p + (q - p) * w * w * (3 * s - 2 * w) / (s * s * s);
    lerp(
        lerp(sample(a, b), sample(a + 1, b), x % s),
        lerp(sample(a, b + 1), sample(a + 1, b + 1), x % s),
        z % s,
    )
}

fn relief(w: &mut W, city: u32, scale: i32) {
    let mask = coasts(city, w.n);
    let distance = bank(&mask, w.n);
    // Twin Peaks and the headlands stand well above the low river flats.
    let hills: &[(i32, i32, i32, i32, i32)] = match city {
        1 => &[(100, 830, 248, 200, 6), (918, 910, 147, 169, 3)],
        2 => &[
            (86, 97, 350, 285, 38),
            (558, 42, 220, 275, 17),
            (966, 586, 195, 360, 12),
            (991, 965, 322, 195, 14),
        ],
        3 => &[
            (316, 747, 130, 228, 86),
            (359, 691, 106, 116, 59),
            (279, 872, 141, 189, 46),
            (369, 402, 152, 135, 42),
            (412, 327, 89, 127, 35),
            (118, 308, 172, 142, 34),
            (51, 57, 165, 150, 65),
            (324, 27, 145, 125, 57),
            (1021, 278, 176, 371, 68),
            (982, 772, 143, 245, 18),
        ],
        _ => &[(110, 146, 145, 232, 13), (354, 994, 335, 270, 26), (929, 995, 392, 333, 24)],
    };
    let mut rise = vec![0i16; w.n * w.n];
    for &(x, z, a, b, h) in hills {
        let end = w.n as i32;
        for j in ((z - b) * scale).max(0)..((z + b) * scale).min(end) {
            let dz = (j - z * scale) * 256 / (b * scale);
            for i in ((x - a) * scale).max(0)..((x + a) * scale).min(end) {
                let dx = (i - x * scale) * 256 / (a * scale);
                let q = ((65536 - dx * dx - dz * dz) / 256).max(0);
                let k = w.k(i, j);
                rise[k] = rise[k].max((h * U * q * q / 65536) as i16);
            }
        }
    }
    for k in 0..mask.len() {
        let (x, z) = w.xz(k);
        let (a, b) = (x / scale, z / scale);
        let coarse = texture(x, z, 48 * scale, w.seed ^ 324);
        let fine = texture(x, z, 13 * scale, w.seed ^ 314);
        let rough = coarse + fine / 3;
        let shore = distance[k] as i32;
        let park = match city {
            1 => (762..985).contains(&a) && (580..635).contains(&b),
            2 => (506..588).contains(&a) && (161..256).contains(&b),
            3 => (32..325).contains(&a) && (568..632).contains(&b),
            _ => (740..1000).contains(&a) && (580..735).contains(&b),
        };
        let extra = rise[k] as i32;
        let height = if mask[k] == 0 {
            -(shore * 19).min(31 * U + rough * 4)
        } else {
            let inland = (if city == 3 { 10 } else { 6 }) * U + rough + extra;
            let grade = if city == 4 { 9 } else { 15 };
            inland.min(shore * (grade + extra / 480))
        };
        let depth = if extra > 30 * U { 3 * U } else { 7 * U } + fine / 2;
        let sand = (if city == 4 { 330 } else { 243 }) - height.abs() / 2 + rough / 3;
        w.rock[k] = (SEA * U + height - depth) as i16;
        w.soil[k] = depth as i16;
        w.wat[k] = (-height).max(0) as i16;
        w.sand[k] = sand.clamp(9, 255) as u8;
        let moisture = if height < 0 {
            10
        } else if city == 4 {
            8
        } else {
            6
        };
        w.damp[k] = (w.cap(k) * moisture / 10) as i16;
        w.wild[k] = if park { 193 } else { (96 + coarse * 2 / 3 + fine / 5).clamp(36, 185) as u8 };
    }
    // Small offshore building pads retain a ring of natural shoreline.
    if city == 2 || city == 3 {
        let (x, z, y) = if city == 2 { (247, 842, 68) } else { (546, 145, 69) };
        for j in -22 * scale..=22 * scale {
            for i in -22 * scale..=22 * scale {
                let r = i.abs().max(j.abs());
                let k = w.k(x * scale + i, z * scale + j);
                let f = (r - 16 * scale).max(0);
                let g = y * U + (w.ground(k) - y * U) * f / (6 * scale);
                w.rock[k] = g as i16;
                w.soil[k] = 0;
                w.damp[k] = 0;
                w.sand[k] = 0;
                w.wat[k] = (SEA * U - g).max(0) as i16;
            }
        }
    }
}

// Each alignment joins two street ends. The last entry selects the
// structure on that particular crossing.
const EAST: usize = 0;
const SOUTH: usize = 1;
const WEST: usize = 2;
const NORTH: usize = 3;
const ROAD: u8 = 0;
const SPAN: u8 = 1;
const GATE: u8 = 2;
const BROOKLYN: u8 = 3;
const STAYS: u8 = 4;
const BAY: u8 = 5;
type Link = (usize, usize, i32, usize, usize, i32, u8);

fn network(city: u32) -> &'static [Link] {
    match city {
        1 => &[
            (0, EAST, 0, 5, WEST, 0, ROAD),
            (0, SOUTH, -1, 6, NORTH, 1, ROAD),
            (1, NORTH, 0, 3, SOUTH, -1, SPAN),
            (1, WEST, 0, 2, EAST, 0, ROAD),
            (1, SOUTH, -1, 7, NORTH, 1, ROAD),
            (2, SOUTH, 0, 7, NORTH, -1, ROAD),
            (2, NORTH, 0, 3, WEST, 0, SPAN),
            (3, EAST, 0, 4, WEST, 1, ROAD),
            (4, SOUTH, 1, 0, NORTH, 2, STAYS),
            (5, SOUTH, 0, 8, NORTH, 1, ROAD),
            (6, EAST, 0, 8, WEST, 0, ROAD),
            (7, EAST, 0, 6, WEST, 0, STAYS),
        ],
        2 => &[
            (0, SOUTH, -1, 1, NORTH, 1, ROAD),
            (0, SOUTH, -2, 1, NORTH, 0, ROAD),
            (0, EAST, 0, 3, WEST, 0, BAY),
            (0, NORTH, -1, 2, SOUTH, -2, ROAD),
            (2, EAST, 0, 8, WEST, 0, SPAN),
            (3, NORTH, 0, 8, SOUTH, 0, ROAD),
            (3, SOUTH, 0, 4, NORTH, 1, ROAD),
            (4, SOUTH, 0, 5, NORTH, 0, ROAD),
            (1, EAST, 0, 4, WEST, 0, BROOKLYN),
            (1, EAST, -1, 4, WEST, -1, BAY),
            (2, WEST, 0, 7, NORTH, 0, SPAN),
            (6, NORTH, 0, 7, SOUTH, 0, ROAD),
        ],
        3 => &[
            (0, EAST, 0, 1, WEST, -2, BAY),
            (0, WEST, 0, 3, EAST, 0, ROAD),
            (0, NORTH, -1, 2, SOUTH, 0, ROAD),
            (2, WEST, 0, 3, NORTH, 1, ROAD),
            (3, NORTH, 0, 6, SOUTH, 0, GATE),
            (0, SOUTH, 0, 4, NORTH, 1, ROAD),
            (3, SOUTH, 0, 5, NORTH, 1, ROAD),
            (4, WEST, 0, 5, EAST, 0, ROAD),
            (1, SOUTH, 0, 7, NORTH, 0, SPAN),
            (4, SOUTH, 1, 8, NORTH, 0, ROAD),
        ],
        _ => &[
            (0, EAST, 0, 2, WEST, -1, ROAD),
            (2, EAST, 0, 1, WEST, 0, SPAN),
            (2, SOUTH, 0, 7, NORTH, 0, SPAN),
            (1, EAST, 0, 4, WEST, -1, ROAD),
            (1, SOUTH, 0, 3, NORTH, 0, SPAN),
            (3, EAST, 0, 4, SOUTH, 0, ROAD),
            (3, WEST, 0, 7, EAST, 0, ROAD),
            (3, SOUTH, 0, 5, NORTH, 1, SPAN),
            (5, EAST, 1, 8, WEST, -1, ROAD),
            (5, WEST, 0, 6, EAST, 1, SPAN),
            (4, SOUTH, 1, 8, NORTH, 1, SPAN),
        ],
    }
}

fn alignment(a: Site, b: Site, link: Link, scale: i32) -> Vec<Point> {
    let gate = |s: Site, i: usize, offset: i32| {
        let (dx, dz) = D4[i];
        (s.x + dx * s.a + dz.abs() * offset * 48 * scale, s.z + dz * s.b + dx.abs() * offset * 48 * scale)
    };
    let start = gate(a, link.1, link.2);
    let end = gate(b, link.4, link.5);
    let (dx, dz) = ((end.0 - start.0).abs(), (end.1 - start.1).abs());
    let n = (dx + dz) * 3;
    let handle = |i: usize| {
        let (x, z) = D4[i];
        let r = (if x != 0 { dx } else { dz }) / if link.1 % 2 == link.4 % 2 { 3 } else { 2 };
        (x * r, z * r)
    };
    let (u, v) = handle(link.1);
    let (p, q) = handle(link.4);
    let mut path = vec![];
    for t in 0..=n {
        // Bezier control points keep the tangent aligned with each gate.
        let (s, t, h) = ((n - t) as i64, t as i64, (n as i64).pow(3));
        let curve = |a: i32, b: i32, c: i32, d: i32| {
            ((a as i64 * s * s * s
                + 3 * b as i64 * s * s * t
                + 3 * c as i64 * s * t * t
                + d as i64 * t * t * t
                + h / 2)
                / h) as i32
        };
        let xy = (curve(start.0, start.0 + u, end.0 + p, end.0), curve(start.1, start.1 + v, end.1 + q, end.1));
        if path.last() != Some(&xy) {
            path.push(xy)
        }
    }
    path
}

// Tangent normal for road shoulders, suspension cables and opposite
// culvert mouths. Estimate it across several columns to ignore grid steps.
fn side(path: &[Point], i: usize, r: i32) -> Point {
    let (a, b) = path[i.saturating_sub(11)];
    let (c, d) = path[(i + 11).min(path.len() - 1)];
    let m = land::root(((c - a).pow(2) + (d - b).pow(2)) * 256).max(1);
    ((b - d) * 16 * r / m, (c - a) * 16 * r / m)
}

fn level(i: usize, len: usize, a: Site, b: Site, style: u8) -> i32 {
    let head = (i as i32 - 8).max(0);
    let tail = (len as i32 - i as i32 - 9).max(0);
    if style == ROAD {
        a.y * U + (b.y - a.y) * U * head / (head + tail).max(1)
    } else {
        let high = match style {
            GATE => 92,
            SPAN => 73,
            _ => 81,
        };
        (high * U).min(a.y * U + head * 9).min(b.y * U + tail * 9)
    }
}

// SoMa shares downtown's depot. Mission Bay shares the Mission's. The two
// grids start at their northwest corners and retain the 48-column pitch
// on both maps, including where they meet the older neighborhoods.
#[derive(Clone, Copy)]
pub(super) struct Grid {
    pub(super) district: usize,
    pub(super) site: Site,
    pub(super) extension: bool,
    pub(super) infill: bool,
    pub(super) pitch: (i32, i32),
}

impl Grid {
    pub(super) fn origin(&self) -> Point {
        if self.extension { (0, 0) } else { (-self.site.a, -self.site.b) }
    }
}

pub(super) fn grids(sites: &[Site], scale: i32, metro: bool, spread: bool) -> Vec<Grid> {
    let mut grids: Vec<_> = sites.iter().enumerate().map(|(district, &site)| Grid {
        district, site, extension: false, infill: false, pitch: (48, 48),
    }).collect();
    if metro {
        for (d, x, z, a, b) in [(0, 432, 560, 192, 48), (4, 576, 640, 48, 144)] {
            let s = Site { x: x * scale, z: z * scale, a: a * scale, b: b * scale, y: sites[d].y };
            grids.push(Grid { district: d, site: s, extension: true, infill: false, pitch: (48, 48) });
        }
    }
    if spread {
        // The same rectangles drive zoning and pavement. Narrow seams have
        // one line of houses and a mews instead of two back-to-back rows.
        for (d, x, z, east, south) in [
            (2, 336, 272, 432, 368), // Russian Hill
            (2, 432, 328, 528, 368), // Chinatown
            (2, 528, 328, 576, 368), // eastern waterfront
            (3, 240, 320, 336, 368), // Pacific Heights
            (3, 296, 368, 336, 560), // Divisadero
            (0, 336, 368, 432, 608), // Western Addition and western SoMa
            (3, 56, 368, 104, 560),  // Ocean Beach
            (4, 240, 640, 384, 832), // Castro, Twin Peaks and Noe Valley
            (5, 48, 832, 240, 976),  // Parkside and Lake Merced
            (5, 16, 736, 48, 976),  // Great Highway
            (8, 240, 832, 432, 976), // Ingleside and Excelsior
            (8, 48, 976, 432, 1016), // county line
            (4, 432, 832, 576, 888), // Bernal Heights
            (4, 576, 784, 624, 832), // Dogpatch
            (4, 576, 832, 624, 888),
            (8, 448, 984, 640, 1016),
            (8, 640, 888, 680, 984), // shipyards
            (1, 784, 408, 976, 504), // Uptown Oakland
            (1, 832, 312, 976, 408), // Temescal
            (1, 880, 168, 976, 312), // Berkeley
            (1, 832, 264, 880, 312),
            (1, 880, 120, 928, 168),
            (1, 928, 24, 976, 168),
            (1, 976, 24, 1016, 696), // East Bay hills
            (1, 736, 552, 784, 696), // West Oakland
            (7, 760, 760, 952, 808), // Alameda waterfront
            (7, 760, 904, 952, 952),
            (7, 712, 808, 760, 856),
            (6, 56, 32, 152, 128),   // Marin
            (6, 16, 32, 56, 128),
            (6, 248, 32, 296, 80),
        ] {
            let (a, b) = (east - x, south - z);
            let pitch = |n| if n % 48 == 0 { 48 } else { n };
            let site = Site { x: x * scale, z: z * scale, a: a * scale, b: b * scale, y: sites[d].y };
            grids.push(Grid { district: d, site, extension: true, infill: true, pitch: (pitch(a), pitch(b)) });
        }
    }
    grids
}

// Shared elevation contours. Cross a grade on the nine columns either
// side of a street center. Floors and footings stay on integer terraces.
fn peninsula(x: i32, z: i32, scale: i32) -> i32 {
    let rise = |p: i32, line: i32| (line * scale + 9 - p).clamp(0, 18) * U / 18;
    let corner = 288 * scale + (z - 368 * scale + 9).clamp(0, 18) * 8 * scale / 18;
    let west = 71 * U + 2 * (rise(x, 336) + rise(x, 384)) + (corner + 9 - x).clamp(0,18) * U / 18 + rise(x, 432);
    let turn = 320 * scale + (x - 432 * scale + 9).clamp(0, 18) * 8 * scale / 18;
    let north = 71 * U + (turn + 9 - z).clamp(0, 18) * 3 * U / 18 + 2 * rise(z, 368);
    let south = 73 * U + 2 * rise(x, 336);
    let t = (z - 608 * scale).clamp(0, 32 * scale);
    let shore = if x >= 432 * scale {
        71 * U + (t * U / 8).min(U) + (U - (32 * scale - t) * U / 8).max(0)
    } else {
        71 * U
    };
    let base = west.max(north);
    if x < 320 * scale && z >= 632 * scale {
        south
    } else if x >= 432 * scale && t > 0 {
        shore
    } else {
        base + (south - base) * t / (32 * scale)
    }
}

// Rise in terraces only over the streets. Each interior 31-by-31 block
// stays level and every street leaving a district meets its original grade.
fn terrace(s: Site, dx: i32, dz: i32) -> i32 {
    let inset = (s.a - dx.abs()).min(s.b - dz.abs()).max(0);
    let rise = (inset + 9) / 48;
    let ramp = ((inset + 9) % 48).min(18) * U / 18;
    (rise * U + ramp - U / 2) * 2
}

fn street(points: &[Point], scale: i32) -> Vec<Point> {
    let mut path = vec![(points[0].0 * scale, points[0].1 * scale)];
    for &(x, z) in &points[1..] {
        let (mut a, mut b) = *path.last().unwrap();
        while (a, b) != (x * scale, z * scale) {
            a += (x * scale - a).signum();
            b += (z * scale - b).signum();
            path.push((a, b));
        }
    }
    path
}

fn alignment_for(a: Site, mut b: Site, link: Link, scale: i32, spread: bool) -> Vec<Point> {
    if spread {
        match (link.0, link.3) {
            // Follow the new streets instead of slicing through blocks.
            (2, 3) => return street(&[(432, 280), (432, 272), (336, 272), (336, 320), (240, 320), (240, 368)], scale),
            (4, 8) => return street(&[(528, 832), (528, 888), (544, 888)], scale),
            (1, 7) => b.b += 48 * scale,
            _ => {}
        }
    }
    alignment(a, b, link, scale)
}

fn roads(w: &mut W, sites: &[Site], city: u32, scale: i32, metro: bool, spread: bool) {
    let count = w.n * w.n;
    let mut deck = vec![0i16; count];
    let mut dist = vec![255u8; count];
    let mut bridge = vec![0u8; count];
    for &link in network(city) {
        let (from, _, _, to, _, _, style) = link;
        let (a, b) = (sites[from], sites[to]);
        let path = alignment_for(a, b, link, scale, spread);
        let mut route = Route { from, to, line: Vec::with_capacity(path.len()), blocked: 0 };
        for (i, &(x, z)) in path.iter().enumerate() {
            let y = level(i, path.len(), a, b, style);
            route.line.push(w.k(x, z));
            // Classify every deck column by its nearest centerline point.
            // Sweeping a cross-section along a curve can leave thin pillars
            // of uncut rock on the outside of a turn.
            let mut span = 0;
            if style != ROAD {
                let (p, q) = side(&path, i, 14);
                let (u, v) = (w.k(x + p, z + q), w.k(x - p, z - q));
                span = 1;
                let tower = path.len() / 4;
                let pier = if style == SPAN {
                    i % 24 < 3
                } else {
                    i.abs_diff(tower) < 3 || (path.len() - 1 - i).abs_diff(tower) < 3
                };
                if i >= 12 && i + 12 < path.len() && !pier && w.wat[u] > 0 && w.wat[v] > 0 {
                    span = 2;
                    if i % 8 == 4 {
                        w.town.pipes.push((u, v))
                    }
                }
            }
            for dz in -9i32..=9 {
                for dx in -9i32..=9 {
                    let e = dx * dx + dz * dz;
                    if e > 81 {
                        continue;
                    }
                    let k = w.k(x + dx, z + dz);
                    if e >= dist[k] as i32 {
                        continue;
                    }
                    dist[k] = e as u8;
                    deck[k] = y as i16;
                    bridge[k] = if w.wat[k] > 0 { span } else { 0 };
                    w.town.road[k] = match e {
                        0 if i % 14 < 7 => 2,
                        37..=50 => 3,
                        57.. => 7,
                        _ if style != ROAD => 4,
                        _ => 1,
                    };
                }
            }
        }
        w.town.routes.push(route);
    }
    for g in grids(sites, scale, metro, spread) {
        let (district, s) = (g.district, g.site);
        let hill = metro && !g.infill && matches!(district, 2 | 3 | 5 | 6) && !(spread && district == 2);
        let (left, top) = g.origin();
        for dz in top - 7..=s.b + 7 {
            for dx in left - 7..=s.a + 7 {
                let k = w.k(s.x + dx, s.z + dz);
                if g.infill && (dx < 0 || dz < 0 || dx > s.a || dz > s.b) && dist[k] == 254 {
                    continue;
                }
                let grid = |i: i32, pitch: i32| ((i + pitch / 2).rem_euclid(pitch) - pitch / 2).abs();
                let (u, v) = (grid(dx, g.pitch.0), grid(dz, g.pitch.1));
                let d = u.min(v);
                let avenue = dz.abs() <= 7;
                let shoulder = 9 - dz.abs();
                let through = (dx.abs() > s.a + 5 || dz.abs() > s.b + 5) && dist[k] <= 56;
                let code = if through {
                    1
                } else if avenue {
                    if (8..=10).contains(&u) && v % 2 == 0 {
                        6
                    } else if u > 7 && v == 7 {
                        3
                    } else if u > 7 && v == 0 && dx.rem_euclid(14) < 7 {
                        2
                    } else {
                        1
                    }
                } else if d <= 5 {
                    if (8..=10).contains(&u.max(v)) && d % 2 == 0 {
                        6
                    } else if d == 0 && u.max(v) > 10 && (dx + dz).rem_euclid(14) < 7 {
                        2
                    } else if city == 4 {
                        5
                    } else {
                        1
                    }
                } else if d <= 7 || shoulder >= 0 {
                    7
                } else {
                    8
                };
                w.town.road[k] = code;
                if spread { dist[k] = 254; }
                bridge[k] = 0;
                let base = if spread && matches!(district, 0 | 2 | 3 | 4 | 5 | 8) {
                    peninsula(s.x + dx, s.z + dz, scale)
                } else {
                    s.y * U
                };
                deck[k] = (base + if hill { terrace(s, dx, dz) } else { 0 }) as i16;
            }
        }
    }
    if metro {
        // A second freight path keeps Mission Bay connected during a closure
        // on the inland route. Both run over the same graded park strip.
        let line = (560 * scale..=640 * scale).map(|z| w.k(576 * scale, z)).collect();
        w.town.routes.push(Route { from: 0, to: 4, line, blocked: 0 });
        for z in 608 * scale..=640 * scale {
            let rise = ((z - 608 * scale) * U / 8).min(U) + (U - (640 * scale - z) * U / 8).max(0);
            let left = if spread { 336 } else { 432 };
            for x in left * scale - 7..=624 * scale + 7 {
                let k = w.k(x, z);
                let dx = ((x + 24).rem_euclid(48) - 24).abs();
                let dz = (z - 608 * scale).min(640 * scale - z);
                let d = dx.min(dz);
                w.town.road[k] = match d {
                    0 if dx.max(dz) > 10 && (x + z) % 14 < 7 => 2,
                    0..=5 if (8..=10).contains(&dx.max(dz)) && d % 2 == 0 => 6,
                    0..=5 => 1,
                    6..=7 => 7,
                    _ => 8,
                };
                deck[k] = if spread { peninsula(x, z, scale) } else { sites[0].y * U + rise } as i16;
                bridge[k] = 0;
            }
        }
    }
    if spread {
        for (from, to, path) in [
            (0, 3, street(&[(432, 512), (296, 512)], scale)),
            (0, 4, street(&[(384, 560), (384, 640)], scale)),
            (4, 5, street(&[(384, 832), (240, 832)], scale)),
        ] {
            let line = path.into_iter().map(|(x,z)| w.k(x,z)).collect();
            w.town.routes.push(Route { from, to, line, blocked: 0 });
        }
    }
    // Keep the banks of each channel clear of the artificial slopes that
    // would otherwise spread outward from the elevated bridge deck.
    let mut shoulders = w.town.road.clone();
    for (k, m) in shoulders.iter_mut().enumerate() {
        if bridge[k] != 0 {
            *m = 0
        }
    }
    paths::shoulders(w, &shoulders, &mut deck.clone());
    for (k, &h) in deck.iter().enumerate() {
        if h == 0 {
            continue;
        }
        w.rock[k] = h;
        w.soil[k] = 0;
        w.sand[k] = 0;
        w.damp[k] = 0;
        w.wat[k] = 0;
        // Leave the piers on rock. Equilibrated water under the deck is
        // stored like a flooded cave. Paired culvert mouths exchange head.
        if bridge[k] == 2 {
            let (x, z) = w.xz(k);
            w.put(x, SEA - 1, z, POOL + U as u8);
            for y in SEA..h as i32 / U - 2 {
                w.put(x, y, z, CAVE)
            }
        }
    }
    let road = &w.town.road;
    w.town.pipes.retain(|&(a, b)| road[a] == 0 && road[b] == 0 && w.wat[a] > 0 && w.wat[b] > 0);
}

pub(super) fn lay(w: &mut W, city: u32, metro: bool, spread: bool) -> Vec<Site> {
    let scale = (w.n / 1024) as i32;
    assert!(matches!(w.n, 1024 | 2048));
    let blocks = match city {
        1 => SHANGHAI,
        2 => NEW_YORK,
        3 => SAN_FRANCISCO,
        _ => SAN_JUAN,
    };
    let mut sites: Vec<_> = blocks
        .iter()
        .map(|&(x, z, a, b, y)| Site { x: x * scale, z: z * scale, a: a * scale, b: b * scale, y })
        .collect();
    w.town.road = vec![0; w.n * w.n];
    relief(w, city, scale);
    if spread {
        sites[8].y = sites[4].y;
    }
    roads(w, &sites, city, scale, metro, spread);
    if metro {
        promenade(w, scale);
    }
    for &link in network(city) {
        if link.6 == ROAD {
            continue;
        }
        let path = alignment_for(sites[link.0], sites[link.3], link, scale, spread);
        crossing(w, &path, link.6, scale);
    }
    sites
}

// Structural details use the same solid materials as the city buildings.
// A cable or railing follows consecutive samples even on a curved deck.
const STEEL: u8 = 28;
const GLASS: u8 = 20;
const VERMILION: u8 = 30;
const LIMESTONE: u8 = 31;
const LAMP: u8 = 21;
type Voxel = (i32, i32, i32);

fn strut(w: &mut W, a: Voxel, b: Voxel, m: u8) {
    let n = (a.0 - b.0).abs().max((a.1 - b.1).abs()).max((a.2 - b.2).abs()).max(1);
    for i in 0..=n {
        let along = |p, q| (p * (n - i) + q * i + n / 2) / n;
        w.put(along(a.0, b.0), along(a.1, b.1), along(a.2, b.2), m);
    }
}

// A planted promenade and a stepped steel footbridge over the freight road.
fn promenade(w: &mut W, scale: i32) {
    let (cx, z) = (576 * scale, 624 * scale);
    for x in (432 * scale + 24..624 * scale).step_by(48) {
        if (x - cx).abs() > 24 {
            w.garden(x - 6, 72, z);
            w.garden(x + 6, 72, z);
        }
    }
    for dx in -23i32..=23 {
        let x = cx + dx;
        let h = 72 + ((24 - dx.abs()) / 2).min(8);
        strut(w, (x, h, z - 3), (x, h, z + 3), LIMESTONE);
        let truss = 85 + (8 - dx.abs()) / 3;
        if dx.abs() <= 8 {
            strut(w, (x, truss, z - 3), (x, truss, z + 3), if dx % 4 == 0 { STEEL } else { GLASS });
        }
        for side in [z - 3, z + 3] {
            if dx.abs() >= 8 {
                strut(w, (x, 72, side), (x, h, side), STEEL);
            }
            w.put(x, h + 1, side, STEEL);
            w.put(x, h + 2, side, if dx % 6 == 0 { LAMP } else { VERMILION });
            if dx.abs() <= 8 {
                w.put(x, truss, side, VERMILION);
                if dx % 4 == 0 {
                    strut(w, (x, h + 1, side), (x, truss, side), VERMILION);
                }
            }
        }
    }
}

fn crossing(w: &mut W, path: &[Point], style: u8, scale: i32) {
    let len = path.len();
    let (left, right) = (len / 4, len - 1 - len / 4);
    let material = match style {
        GATE | STAYS => VERMILION,
        BROOKLYN => LIMESTONE,
        _ => STEEL,
    };
    let span = right - left;
    let height = match style {
        GATE => 50,
        BROOKLYN => 30,
        STAYS => 38,
        _ => 28,
    } + (scale - 1) * 16;
    let point = |i: usize, lateral: i32, h: i32| {
        let (x, z) = path[i];
        let (a, b) = side(path, i, lateral);
        (x + a, h, z + b)
    };
    let deck: Vec<_> = path.iter().map(|&(x, z)| (w.ground(w.k(x, z)) + U - 1) / U).collect();
    for i in 12..len - 12 {
        for sign in [-1, 1] {
            let p = point(i, sign * 8, deck[i]);
            w.put(p.0, p.1 - 1, p.2, material);
            if i > 12 {
                strut(w, point(i - 1, sign * 8, deck[i - 1]), p, material);
            }
            if i % 24 == 12 {
                strut(w, p, (p.0, p.1 + 5, p.2), STEEL);
                w.put(p.0, p.1 + 6, p.2, LAMP);
            }
        }
    }
    if style == SPAN {
        return;
    }
    // Two towers. The Golden Gate has open portals with transverse
    // struts, Brooklyn has heavy piers and pointed masonry arches.
    let top = (deck[left].max(deck[right]) + height).min(232);
    for i in [left, right] {
        for sign in [-1, 1] {
            let (x, _, z) = point(i, sign * 9, 0);
            for a in -2i32..=2 {
                for b in -2i32..=2 {
                    let k = w.k(x + a, z + b);
                    for y in (w.ground(k) / U).min(SEA)..=top {
                        let ledge = style == BROOKLYN && (top - y) % 10 == 0;
                        if a.abs().max(b.abs()) < 2 || ledge || y <= deck[i] + 2 {
                            w.put(x + a, y, z + b, if y < deck[i] || ledge { 22 } else { material });
                        }
                    }
                }
            }
            w.put(x, top + 1, z, LAMP);
        }
        let high = top - deck[i];
        for level in 1..=4 {
            let y = deck[i] + high * level / 4;
            if y < deck[i] + 10 {
                continue;
            }
            for h in [y - 1, y] {
                strut(w, point(i, -9, h), point(i, 9, h), material)
            }
            if style == BAY && level > 1 {
                for r in [-8, 8] {
                    strut(w, point(i, r, y - high / 4), point(i, -r, y), STEEL);
                }
            }
        }
        if style == BROOKLYN {
            for r in -8i32..=8 {
                let h = top - 4 - r.abs();
                for j in i - 1..=i + 1 {
                    strut(w, point(j, r, h), point(j, r, top), material);
                }
            }
        }
    }
    for r in [-8, 8] {
        if style == STAYS {
            // Fan stays on the Huangpu. Each anchor joins the nearer pylon.
            for j in (12..len - 12).step_by(7) {
                let base = if j < len / 2 { left } else { right };
                strut(w, point(base, r, top - 1), point(j, r, deck[j] + 1), STEEL);
            }
            continue;
        }
        let cable = if style == GATE { VERMILION } else { STEEL };
        let mid = deck[len / 2] + 6;
        let mut prev = point(12, r, deck[12] + 1);
        for i in 13..len - 12 {
            let y = if i < left || i > right {
                let t = i.min(len - 1 - i) - 12;
                let h = deck[i] + 1;
                h + (top - h) * t as i32 / (left - 12) as i32
            } else {
                // Uniform deck loading gives a parabolic suspension cable.
                let t = i as i32 * 2 - left as i32 - right as i32;
                mid + (top - mid) * t * t / (span * span) as i32
            };
            let next = point(i, r, y);
            strut(w, prev, next, cable);
            if i % 6 == 0 {
                strut(w, point(i, r, deck[i]), next, cable)
            }
            if style == BROOKLYN && i % 11 == 0 {
                strut(
                    w,
                    point(if i < len / 2 { left } else { right }, r, top - 2),
                    point(i, r, deck[i] + 1),
                    STEEL,
                );
            }
            prev = next;
        }
    }
}

#[test]
fn harbors_have_open_routes_level_lots_and_a_skiff_channel() {
    for city in 1..=4 {
        let mut w = W::blank(1, 10);
        let sites = lay(&mut w, city, false, false);
        let start = sites[0];
        let (x, z, yaw) = w.moor(start.x - 40, start.z);
        let (dx, dz) = match yaw {
            0 => D4[EAST],
            1571 => D4[SOUTH],
            3142 => D4[WEST],
            -1571 => D4[NORTH],
            _ => unreachable!(),
        };
        for t in -5..=60 {
            for d in -3..=3 {
                let k = w.k(x + dx * t - dz * d, z + dz * t + dx * d);
                assert!(w.wat[k] >= (3 * U) as i16 && w.level(k) == SEA * U);
            }
        }
        assert!(!w.town.pipes.is_empty());
        for &(a, b) in &w.town.pipes {
            assert_eq!(w.level(a), w.level(b));
            assert!(w.wat[a] > 0 && w.wat[b] > 0);
        }
        let mut reached = vec![false; sites.len()];
        reached[0] = true;
        for _ in 0..sites.len() {
            for route in &w.town.routes {
                if reached[route.from] || reached[route.to] {
                    reached[route.from] = true;
                    reached[route.to] = true;
                }
            }
        }
        assert!(reached.into_iter().all(|b| b));
        for route in &w.town.routes {
            for &k in &route.line {
                let (x, z) = w.xz(k);
                for (a, b) in [(0, 0), (3, 0), (-3, 0), (0, 3), (0, -3)] {
                    assert_eq!(w.route_blockage(w.k(x + a, z + b)), None, "city {city} at {x},{z}");
                }
            }
            for pair in route.line.windows(2) {
                let (x, z) = w.xz(pair[0]);
                let (a, b) = w.xz(pair[1]);
                assert!((x - a).abs() <= 1 && (z - b).abs() <= 1);
                assert!((w.ground(pair[0]) - w.ground(pair[1])).abs() <= U / 5);
            }
        }
        for s in sites {
            for z in (s.z - s.b + 24..s.z + s.b).step_by(48) {
                for x in (s.x - s.a + 24..s.x + s.a).step_by(48) {
                    for i in -14..=14 {
                        for j in -14..=14 {
                            let k = w.k(x + i, z + j);
                            assert_eq!(w.road(k), 8, "city {city} at {x},{z}");
                            assert_eq!(w.ground(k), s.y * U);
                        }
                    }
                }
            }
        }
    }
}
