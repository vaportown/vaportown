// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import fc from "fast-check";
import * as THREE from "three";
import { bayOffset, urbanInts, type View } from "../../apps/web/src/island/model.ts";
import { project } from "../../apps/web/src/island/region/coordinates.ts";
import { cartography, Earth } from "../../apps/web/src/island/region/earth.ts";
import { Growth, projectSite } from "../../apps/web/src/island/region/growth.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { Traffic, street } from "../../apps/web/src/island/region/streets.ts";
import type { Road, Roads } from "../../apps/web/src/island/region/roads.ts";
import { Terrain } from "../../apps/web/src/island/region/terrain.ts";

const data = readFileSync(new URL("../../apps/web/public/world-data/terrain-v1.bin", import.meta.url));
const terrain = Terrain.from(new Response(data));

test("3DEP ridgelines, piers, and islands stay above the surrounding Pacific and bay", async () => {
  const map = await terrain;
  const samples: [string, number, number, number, number][] = [
    ["Mount Diablo", -121.914, 37.882, 1100, 1180],
    ["Mount Tamalpais", -122.5965, 37.9235, 750, 790],
    ["Mount Hamilton", -121.6429, 37.3413, 1250, 1310],
    ["Twin Peaks", -122.4476, 37.7524, 240, 285],
    ["Pier 39", -122.4066, 37.8096, 1, 7],
    ["Ferry Building", -122.393, 37.7954, 1, 7],
    ["Alcatraz", -122.423, 37.827, 25, 45],
    ["Treasure Island", -122.37, 37.826, 1, 7],
    ["SFO", -122.383, 37.617, 1, 7],
    ["Beneath Golden Gate Bridge", -122.4783, 37.8199, -3, -1],
    ["Pacific", -123.2, 37.6, -3, -1],
    ["Bay", -122.35, 37.77, -3, -1],
  ];
  for (const [name, lon, lat, lo, hi] of samples) {
    const { x, z } = project(lon, lat);
    const h = map.height(x, z);
    assert.ok(h >= lo && h <= hi, name);
  }
  assert.ok(map.height(projectSite.x, projectSite.z) < 0);
});

test("all edges sample safely and the inset blend has no height discontinuity", async () => {
  const map = await terrain;
  for (const x of [-80000, 112000]) for (const z of [-104000, 120000]) {
    assert.ok(Number.isFinite(map.height(x, z)));
  }
  for (const outside of [NaN, Infinity, -Infinity, 200000]) assert.equal(map.height(outside, 0), -3);
  fc.assert(fc.property(
    fc.integer({min: -12000, max: 6000}), fc.integer({min: -4000, max: 12000}),
    (x,z) => {
      for (const u of [-12000,-11900,5900,6000]) {
        assert.ok(Math.abs(map.height(u-.001,z) - map.height(u+.001,z)) < .01);
      }
      for (const v of [-4000,-3900,11900,12000]) {
        assert.ok(Math.abs(map.height(x,v-.001) - map.height(x,v+.001)) < .01);
      }
    },
  ));
});

test("failed, truncated, and short terrain downloads never become a playable heightfield", async () => {
  await assert.rejects(Terrain.from(new Response(null, { status: 503 })));
  await assert.rejects(Terrain.from(new Response(data.subarray(0,256))));
  await assert.rejects(Terrain.from(new Response(gzipSync("x"))), /Incomplete/);
});

test("terrain rings meet edge for edge as a camera moves across a cell", async () => {
  const earth = new Earth(await terrain);
  for (const [x,z] of [[0,0],[11,-11],[24,11]] as const) {
    earth.update(x,z,300);
    // An edge shared by two triangles cancels. Only the four 64-segment
    // exterior sides should remain. Collinear T junctions fail this test.
    const edges = new Set<number>();
    for (const ring of earth.children.slice(0,2) as THREE.Mesh[]) {
      const g = ring.geometry, index = g.getIndex()!, p = g.getAttribute("position");
      const key = (i: number) => p.getX(i)*2 + 1000 + 2048 * (p.getZ(i)*2 + 1000);
      for (let i = 0; i < index.count; i+=3) {
        for (let j = 0; j < 3; j++) {
          const a = key(index.getX(i+j)), b = key(index.getX(i+(j+1)%3));
          const k = Math.min(a,b)*2**22 + Math.max(a,b);
          if (!edges.delete(k)) edges.add(k);
        }
      }
    }
    assert.equal(edges.size, 256);
  }
});

test("a construction jump and rewind preserve completed geometry and bound the swarm", () => {
  const growth = new Growth(), urban = new Int32Array(urbanInts);
  const v = { urban, civic: { colonies: 4, drones: 200 } } as View;
  const count = () => growth.children.filter(m => m.visible && !(m as THREE.InstancedMesh).isInstancedMesh).length;
  const swarm = growth.children.find(m => (m as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
  for (const phase of [1,8,3,0,8]) {
    urban[bayOffset] = phase;
    growth.update(v, phase*10);
    assert.equal(count(), phase);
    assert.ok(swarm.count <= swarm.instanceMatrix.count);
    assert.equal(swarm.count > 0, phase > 0);
  }
  assert.equal(growth.children.length,9);
});

test("viaducts meet the landmark decks and skip the bridge spans", async () => {
  const t = await terrain, signs = new THREE.Group();
  for (const [name,x1,z1,x2,z2,y] of [
    ["I-80",1043,1271,1066,1243,40],
    ["I-80",6320,-2461,6516,-2480,3.68],
    ["State Rte 1",-6713,-863,-6666,-792,62],
    ["Redwood Hwy",-7017,-3391,-7000,-3198,54],
  ] as const) {
    const b = new Blocks();
    street(b,{name,x1,z1,x2,z2,width:13,kind:"motorway",bridge:false},t,1,signs);
    const p = b.geometry().getAttribute("position");
    assert.ok(p.array.every(Number.isFinite));
    assert.ok(p.array.some((a,i) => i%3===1 && Math.abs(a-y)<.25),name);
  }
  const b = new Blocks();
  street(b,{name:"Bay Bridge",x1:1066,z1:1243,x2:1260,z2:1015,width:24,kind:"motorway",bridge:true},t,1,signs);
  assert.equal(b.geometry().getAttribute("position").count,0);
});

test("street traffic follows a connected street, replenishes, and rests outside close views", async () => {
  const t = await terrain, {x,z} = project(-122.39709,37.7899);
  const road: Road = {name:"Mission St",x1:x,z1:z,x2:x+40,z2:z,width:8,kind:"street",bridge:false};
  const roads = {query: () => [road,{...road,x1:x+40,x2:x+160}]} as unknown as Roads;
  const b = new Blocks();
  street(b,road,t,2,new THREE.Group(),roads);
  assert.ok(b.geometry().getAttribute("position").array.every(Number.isFinite));
  const traffic = new Traffic(roads,t);
  const mesh = traffic.children[0] as THREE.InstancedMesh;
  traffic.update(x,z,120,0);
  const initial = mesh.instanceMatrix.array.slice();
  traffic.update(x,z,120,.2);
  assert.ok(mesh.count > 0 && mesh.count <= mesh.instanceMatrix.count);
  assert.notDeepEqual(mesh.instanceMatrix.array,initial);
  for (let i=1; i<=360; i++) traffic.update(x,z,120,i*.25);
  traffic.update(x,z,120,120);
  assert.ok(mesh.count > 0 && mesh.instanceMatrix.array.every(Number.isFinite));
  traffic.update(x,z,5000,125);
  assert.equal(traffic.visible,false);
});

test("the overview keeps shore, park, and street samples on the same metric grid", async () => {
  const t = await terrain;
  const step = 62.5;
  const road: Road = {
    name:"Test",width:8,bridge:false,kind:"street",
    x1:step/2,z1:1000+step/2,x2:step*2.5,z2:1000+step/2,
  };
  const roads = {query: () => [road]} as unknown as Roads;
  const atlas = cartography(t,roads);
  let next = atlas.next();
  while (!next.done) next = atlas.next();
  const {data,width} = next.value.image;
  const bytes = new Uint8Array(data.buffer,data.byteOffset,data.byteLength);
  function at(x:number,z:number,channel:number) {
    return bytes[4*(Math.floor((z+104000)/step)*width+Math.floor((x+80000)/step))+channel];
  }
  assert.equal(at(-3054,2625,1),255); // Alamo Square
  assert.equal(at(94,1031,2),120); // One cell of residential street
  assert.equal(at(94,1094,2),0);
  assert.equal(at(94,1031,3),255);
  assert.equal(at(4400,3329,3),0); // Open water
  next.value.dispose();
});
