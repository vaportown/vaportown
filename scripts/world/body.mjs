// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The clothed TalkingHead export still has the hm08 UVs. These identify
// the exact missing quads without fitting anything to the suit itself.
// Only the CC0 graphical assets from MPFB are used. See README.md.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

const assets = [
  ["base.obj", "8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c"],
  ["weights.mixamo.json", "4561be4d7c0093d70e3dba4fbacbbbb6d66781573779fb12a0509cefa181b8ae"],
];
const miraTargets = [
  ["african-female-young.target.gz", "1147ae55ecb0f66bade3f45176b3af187e265878322db172ad1090e9f3108e84", 1 / 3],
  ["asian-female-young.target.gz", "ee17da733288434e5b6fa120497f1fa6e72bf7faad5d694b0431d7275139170d", 1 / 3],
  ["caucasian-female-young.target.gz", "e9d6212373ac5f1e2c596fa145e363385f4d169c3c6c88ede3bab93b681af041", 1 / 3],
  [
    "female-young-averagemuscle-averageweight-maxcup-averagefirmness.target.gz",
    "70e67e082034a80cb6a88abac95d6e11d305f769c98f2d70374dea97fa98c604",
    0.46,
  ],
  ["buttocks-volume-incr.target.gz", "44d10afed96b0c29df25d7abe8c2e2f9eb50ad6c1906e2de7ab91612b39177e9", 0.48],
];
const theoTargets = [
  ["african-male-young.target.gz", "05ed84d6df36e788cdfa8da0be15376850524b960cf2f17f3e592b9cf7d21c85", 1 / 3],
  ["asian-male-young.target.gz", "0928ed8b9f08f60afb9884cf9e9f33a939ed3a85d7f136de9ccc88a76981d6d7", 1 / 3],
  ["caucasian-male-young.target.gz", "ffe69537e53148edff2776204ba48cf3bf1f3cbc72966592c8a562ab80b07333", 1 / 3],
];
const key = (u, v) => Math.round(u * 1e6) * 1000001 + Math.round(v * 1e6);
const face = (a, b, c) => [a, b, c].sort((x, y) => x - y).join();

export function bodyReference(folder) {
  function read([file, hash]) {
    const data = readFileSync(join(folder, file));
    assert.equal(createHash("sha256").update(data).digest("hex"), hash, file);
    return (file.endsWith(".gz") ? gunzipSync(data) : data).toString();
  }
  const [base, rig] = assets.map(read);
  const positions = [],
    uv = [],
    lookup = new Map(),
    body = [];
  let surface = false;
  for (const line of base.split(/\r?\n/)) {
    const [kind, ...fields] = line.trim().split(/\s+/);
    if (kind === "v") positions.push(fields.map(Number));
    if (kind === "vt") uv.push(fields.map(Number));
    if (kind === "g") surface = fields[0] === "body";
    if (kind === "f" && surface)
      body.push(
        fields.map((part) => {
          const [v, t] = part.split("/").map((x) => Number(x) - 1);
          lookup.set(key(...uv[t]), v);
          return v;
        }),
      );
  }
  // Combining targets can move the two sides of the back seam through
  // each other. Keep each off-center point on its original side, at least
  // 1 mm from the midline or its original distance if already closer.
  const lateralScale = 0.114;
  const lateral = positions.map(([x]) => x * lateralScale);
  const male = positions.map((p) => [...p]);
  for (const [target, files] of [
    [positions, miraTargets],
    [male, theoTargets],
  ])
    for (const source of files) {
      const text = read(source),
        weight = source[2];
      for (const line of text.split("\n")) {
        if (!/^\d/.test(line)) continue;
        const [id, ...d] = line.split(/\s+/).map(Number);
        for (let j = 0; j < 3; j++) target[id][j] += d[j] * weight;
      }
    }
  // MPFB's adult reference is in decimetres. Align its torso and leg
  // lengths to Mira's existing rig before matching the exposed rings.
  const points = positions.map(([x, y, z], i) => {
    const side = Math.sign(lateral[i]);
    const limit = Math.min(Math.abs(lateral[i]), 0.001);
    const offset = x * lateralScale;
    const fitted = side && offset * side < limit ? side * limit : offset;
    return [fitted, 0.925 + (y < 0 ? 0.1145 : 0.1085) * y, 0.1105 * z];
  });
  const influences = points.map(() => new Map());
  for (const [name, weights] of Object.entries(JSON.parse(rig).weights)) {
    const bone = name.slice("mixamorig:".length);
    for (const [id, w] of weights) influences[id].set(bone, w);
  }
  const exposed = new Map(),
    present = new Set();
  return {
    points,
    // Align the second torso to the same shoulders, hip height and arm rings.
    male: male.map(([x, y, z]) => [x * 0.106, 0.925 + (y - 1.1) * 0.1085, z * 0.108 + 0.009]),
    influences,
    exposed,
    bind(v, u, t) {
      const id = lookup.get(key(u, 1 - t));
      assert.ok(id !== undefined, "Unrecognized body UV");
      v.base = id;
      exposed.set(id, v);
    },
    seen(a, b, c) {
      present.add(face(a.base, b.base, c.base));
    },
    missing() {
      const quads = [];
      for (const q of body) {
        let matches = 0;
        for (let i = 0; i < 4; i++) if (present.delete(face(...q.filter((_, k) => k !== i)))) matches++;
        assert.ok(matches === 0 || matches === 2);
        if (!matches) quads.push(q);
      }
      assert.equal(present.size, 0);
      assert.equal(quads.length, 2688);
      const vertices = new Set(quads.flat());
      assert.equal(vertices.size, 2746);
      assert.equal([...vertices].filter((i) => exposed.has(i)).length, 122);
      return quads;
    },
  };
}
