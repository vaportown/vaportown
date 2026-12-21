// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import fc from "fast-check";
import * as T from "three";
import { Buildings } from "../../apps/web/src/island/region/buildings.ts";
import { Controls } from "../../apps/web/src/island/region/controls.ts";
import { project } from "../../apps/web/src/island/region/coordinates.ts";
import { deckHeight, landmarks } from "../../apps/web/src/island/region/landmarks.ts";
import { Roads } from "../../apps/web/src/island/region/roads.ts";

const packed = readFileSync(new URL("../../apps/web/public/world-data/buildings-v1.bin", import.meta.url));
const data = new Uint8Array(gunzipSync(packed)).buffer;
const city = Buildings.decode(data);
const roads = Roads.decode(new Uint8Array(gunzipSync(readFileSync(
  new URL("../../apps/web/public/world-data/roads-v1.bin", import.meta.url)
))).buffer);

test("surveyed parcels locate City Hall, the Ferry Building, and distinct downtown towers", () => {
  assert.ok(packed.length < 12_000_000);
  assert.equal(city.count, 177251);
  for (const [lon, lat, id, height] of [
    [-122.4192, 37.7792, 41, 26.41],
    [-122.39365, 37.79555, 58, 15.17],
    [-122.402777, 37.795203, 687, 67.78],
    [-122.403758, 37.792108, 769, 218.4],
    [-122.49, 37.75, 146542, 5.55],
  ] as const) {
    const p = project(lon, lat);
    const building = city.nearest(p.x,p.z);
    assert.equal(building?.id,id);
    assert.equal(building.height,height);
    assert.ok(building.outline.length >= 6);
  }
  assert.ok(city.query(1400,-3600,3600,-1350).length > 500); // Treasure Island
  assert.ok(city.query(2600,-1349,3600,-350).length > 70); // Yerba Buena
});

test("closing either side of a tile boundary never loses or duplicates a footprint", () => {
  fc.assert(fc.property(fc.integer({min:-35,max:2}), fc.integer({min:0,max:38}),
    fc.integer({min:1,max:230}), (column,row,radius) => {
      const x=column*256,z=row*256;
      const all=city.query(x-radius,z-radius,x+radius,z+radius);
      const split=[...city.query(x-radius,z-radius,x,z+radius),...city.query(x,z-radius,x+radius,z+radius)];
      const ids=new Set(all.map(b=>b.id));
      assert.equal(ids.size,all.length);
      assert.deepEqual(ids,new Set(split.map(b=>b.id)));
      for (const b of all) {
        assert.ok(b.minX<=x+radius && b.maxX>=x-radius && b.minZ<=z+radius && b.maxZ>=z-radius);
        assert.ok(b.height>0);
      }
    }), {seed:687});
});

test("a courtyard remains outdoors and collapsed rings or interrupted downloads are rejected", () => {
  // One ten metre square with a four metre square courtyard.
  const sample=new Uint16Array([
    0x4653,0x3142,1,0, 7,0,300,2,0,0,
    4,0,0,80,0,80,80,0,80,
    4,24,24,24,56,56,56,56,24,
  ]).buffer;
  const lot=Buildings.decode(sample);
  assert.equal(lot.nearest(1,1,0)?.id,7);
  assert.equal(lot.nearest(5,5,1.99),undefined);
  assert.equal(lot.nearest(5,5,2)?.holes?.length,1);
  assert.equal(lot.nearest(12,12,2),undefined);
  assert.equal(lot.nearest(5,5,NaN),undefined);
  for (let end=0;end<sample.byteLength;end++) assert.throws(()=>Buildings.decode(sample.slice(0,end)),/Invalid/);
  new DataView(sample).setUint16(26,0,true);
  assert.throws(()=>Buildings.decode(sample),/Invalid/);
  fc.assert(fc.property(fc.uint8Array({maxLength:512}), bytes => {
    try { Buildings.decode(new Uint8Array(bytes).buffer); }
    catch (e) { assert.match(String(e),/Invalid San Francisco/); }
  }));
});

test("the bridge decks follow TIGER approaches and all five structures have finite geometry", () => {
  const group=landmarks(()=>0);
  assert.equal(group.children.length,5);
  let triangles=0;
  for (const child of group.children) {
    const mesh=child as T.Mesh<T.BufferGeometry,T.Material>;
    assert.ok(mesh.isMesh);
    const geometry=mesh.geometry;
    triangles+=geometry.index!.count/3;
    assert.ok(geometry.attributes.position!.array.every(Number.isFinite));
    assert.ok(geometry.attributes.normal!.array.every(Number.isFinite));
    geometry.computeBoundingBox();
    if (mesh.name==="Sutro Tower") assert.equal(geometry.boundingBox!.max.y,298);
    if (mesh.name==="Transamerica Pyramid") assert.equal(geometry.boundingBox!.max.y,259);
    geometry.dispose();
    mesh.material.dispose();
  }
  assert.ok(triangles<80_000);
  let samples=0;
  for (const r of roads.query(-7200,-3400,6500,1300)) {
    if (r.name!=="Bay Bridge" && r.name!=="Golden Gate Bridge") continue;
    for (const f of [0,0.5,1]) {
      const h=deckHeight(r.name,r.x1+f*(r.x2-r.x1),r.z1+f*(r.z2-r.z1));
      assert.ok(h && h>=3 && h<=76);
      samples++;
    }
  }
  assert.ok(samples>250);
  assert.equal(deckHeight("Bay Bridge",0,0),undefined);
});

function rig() {
  const window = new EventTarget();
  const ownerDocument=Object.assign(new EventTarget(),{defaultView:window,querySelector:()=>null});
  const canvas=Object.assign(new EventTarget(),{ownerDocument,style:{},clientHeight:640,
    setPointerCapture:()=>{},hasPointerCapture:()=>false}) as unknown as HTMLCanvasElement;
  const camera=new T.PerspectiveCamera(50,1);
  const control=new Controls(canvas,camera,{height:()=>5},roads,city);
  return {control,window,canvas,camera};
}

test("inactive, canceled, blurred, and disposed inputs cannot leave the camera moving", () => {
  const {control,window,canvas}=rig();
  const key=()=>window.dispatchEvent(Object.assign(new Event("keydown"),{code:"KeyW"}));
  const point=(type:string,x:number)=>canvas.dispatchEvent(Object.assign(new Event(type),
    {clientX:x,clientY:50,button:0,pointerId:1}));
  control.active=false;
  key();
  control.active=true;
  control.update(0.1);
  assert.equal(control.z,0);
  key();
  control.update(0.1);
  assert.ok(control.z<0);
  const z=control.z;
  window.dispatchEvent(new Event("blur"));
  point("pointerdown",15);
  point("pointercancel",15);
  point("pointermove",150);
  control.update(0.1);
  assert.equal(control.x,0);
  assert.equal(control.z,z);
  control.dispose();
  key();
  control.update(0.1);
  assert.equal(control.z,z);
});

test("cruise follows a street over multiple junctions and clears a tower without vertical drift", () => {
  const {control,camera}=rig();
  Object.assign(control,{x:-331,z:876-20*Math.cos(.2),range:20,pitch:.2,yaw:0,y:5});
  control.update(0.016);
  // Even a stationary atlas arrival must clear the tower on frame one.
  // The removed office tour used to bypass this check until orbit began.
  assert.ok(camera.position.y>=223);
  const arrival=camera.position.clone();
  control.orbiting=true;
  control.update(0);
  assert.ok(camera.position.y>=223);
  const first=camera.position.clone();
  assert.ok(first.distanceTo(arrival)<.001);
  for (let k=0;k<60;k++) control.update(0);
  assert.ok(camera.position.distanceTo(first)<0.001);
  Object.assign(control,{x:-1100,z:3500,range:130,y:8,cruising:true});
  for (let k=0;k<600;k++) {
    control.update(1/30);
    assert.ok(Number.isFinite(camera.position.y) && camera.position.y>5);
    if (k%30===0) assert.ok(roads.nearest(control.x,control.z,25));
  }
  assert.ok(control.cruising);
  assert.ok(Math.hypot(control.x+1100,control.z-3500)>100);
  control.orbiting=true;
  assert.ok(!control.cruising);
  control.dispose();
});

test("pinch, twist, and repeated zoom maintain a finite camera at the map boundary", () => {
  const {control,canvas,camera}=rig();
  Object.assign(control,{x:112000,z:120000,y:8,range:22,pitch:0.12});
  const point=(type:string,id:number,x:number,y:number)=>canvas.dispatchEvent(Object.assign(new Event(type),
    {pointerId:id,button:0,clientX:x,clientY:y}));
  point("pointerdown",1,80,210);
  point("pointerdown",2,220,210);
  point("pointermove",1,80,180);
  point("pointermove",2,250,230);
  assert.ok(control.range<22 && control.yaw!==0);
  point("pointermove",2,80,180);
  point("pointercancel",1,80,180);
  for (let i=0;i<100;i++) {
    canvas.dispatchEvent(Object.assign(new Event("wheel"),{deltaY:-100,deltaMode:0}));
    control.update(1/30);
  }
  assert.ok(control.x<=112000 && control.z<=120000);
  assert.ok(camera.position.y>5 && camera.projectionMatrix.elements.every(Number.isFinite));
  const closest=camera.position.clone();
  for (let k=0;k<100;k++) control.update(1/30);
  assert.ok(camera.position.distanceTo(closest)<1e-6);
  control.dispose();
});
