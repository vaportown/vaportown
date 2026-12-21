// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { project } from "./coordinates";
import { roomCode } from "./room-lights";
import { beacon, type BuildingLights, type BuildingLight } from "./night-buildings";
import { Blocks, frame, masonry, type Point } from "./mesh";

type Sample = (x: number, z: number) => number;
const sandstone = 0xc7b9aa, orange = 0xc6492d, steel = 0x85959f, pearl = 0xe5ecea;
const mix = (a: number, b: number, t: number) => a + (b-a)*t;

// Square-section struts share the indexed tile builder with the rest of the
// city. Use geometry for cables so their width follows distance and zoom.
export function beam(b: Blocks, a: Point, c: Point, size: number, ink: number) {
  const axis = new T.Vector3(c[0]-a[0], c[1]-a[1], c[2]-a[2]).normalize();
  const u = Math.abs(axis.y) > 0.99 ? new T.Vector3(1,0,0) : new T.Vector3(0,1,0);
  u.cross(axis).normalize().multiplyScalar(size/2);
  const v = new T.Vector3().crossVectors(axis,u);
  const p = (o: Point, s: number, t: number): Point =>
    [o[0]+s*u.x+t*v.x, o[1]+s*u.y+t*v.y, o[2]+s*u.z+t*v.z];
  const A=p(a,1,1), B=p(a,1,-1), C=p(a,-1,-1), D=p(a,-1,1);
  const E=p(c,1,1), F=p(c,1,-1), G=p(c,-1,-1), H=p(c,-1,1);
  b.quad(A,B,F,E,ink);
  b.quad(B,C,G,F,ink);
  b.quad(C,D,H,G,ink);
  b.quad(D,A,E,H,ink);
}

// Centreline controls from the same 2025 TIGER/Line data as roads.py.
// Arc distance drives the deck, the suspension system and vehicle elevation.
// Average the tangents at bends to keep adjoining cross sections coincident.
function alignment(points: [number, number][], elevation: (s: number) => number) {
  return alignmentMeters(points.map(([lon,lat])=>project(lon,lat)),elevation);
}
export function alignmentMeters(points:{x:number;z:number}[], elevation:(s:number)=>number) {
  let length = 0;
  const line = points.map(({x,z}, i) => {
    const p = points[Math.max(i-1,0)]!;
    const q = points[Math.min(i+1,points.length-1)]!;
    length += Math.hypot(x-p.x,z-p.z);
    const d = Math.hypot(q.x-p.x,q.z-p.z);
    return { x,z,s:length,u:(q.x-p.x)/d,v:(q.z-p.z)/d };
  });
  function pose(s: number) {
    let i = 1;
    while (i < line.length - 1 && s > line[i]!.s) i++;
    const a=line[i-1]!, c=line[i]!;
    const t=(s-a.s)/(c.s-a.s);
    return { x:mix(a.x,c.x,t), z:mix(a.z,c.z,t), u:mix(a.u,c.u,t), v:mix(a.v,c.v,t) };
  }
  function at(s: number, y: number, side = 0): Point {
    const { x,z,u,v } = pose(s);
    return [x-v*side,y,z+u*side];
  }
  function height(x: number, z: number, margin: number) {
    let best=margin*margin, result: number | undefined;
    for (let i=1; i<line.length; i++) {
      const a=line[i-1]!, c=line[i]!, dx=c.x-a.x, dz=c.z-a.z;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
      const d=(x-a.x-t*dx)**2+(z-a.z-t*dz)**2;
      if (d<best) { best=d; result=elevation(mix(a.s,c.s,t)); }
    }
    return result;
  }
  return { length, pose, at, elevation, height };
}
type Span = ReturnType<typeof alignment>;

// https://www.goldengate.org/bridge/history-research/statistics-data/design-construction-stats/
// Span lengths in metres are 343 + 1280 + 343, with 27 m overall width.
const gate = alignment([
  [-122.476152,37.807751], [-122.476765,37.808390], [-122.476993,37.808660],
  [-122.477215,37.809029], [-122.477346,37.809363], [-122.477437,37.809768],
  [-122.479151,37.825425], [-122.479386,37.827218], [-122.479558,37.828786],
], s => 75 - 13*(Math.max(0,483-s)/483)**2 - 21*(Math.max(0,s-1763)/611)**2);

// https://mtc.ca.gov/operations/programs-projects/bridges/san-francisco-oakland-bay-bridge
// https://files.mtc.ca.gov/library/pub/non/29641.pdf
// The paired double-deck suspension spans meet a single concrete anchorage.
// The east span separates into parallel carriageways at Yerba Buena Island.
const west = alignment([
  [-122.387894,37.788801], [-122.385122,37.791393], [-122.38349,37.792911],
  [-122.369284,37.805833], [-122.368338,37.806792], [-122.367389,37.807745],
  [-122.366129,37.809047], [-122.364899,37.810269],
], s => 75 - 35 * (Math.max(0,840-s)/840)**2 - 18 * (Math.min(1,Math.max(0,s-2330)/720))**2);

const east = alignment([
  [-122.364899,37.810269], [-122.364185,37.810866], [-122.363223,37.812065],
  [-122.362149,37.813024], [-122.361054,37.813808], [-122.359588,37.814714],
  [-122.358132,37.815564], [-122.355328,37.817149], [-122.354027,37.817845],
  [-122.352827,37.818337], [-122.35177,37.818655], [-122.349681,37.819041],
  [-122.340941,37.820292], [-122.33211,37.821585], [-122.32998,37.821811],
  [-122.328223,37.821945],
], s => 57 + 12*Math.sin(Math.PI/2 * Math.min(1,s/860)) - 65*Math.max(0,(s-860)/2740)**1.35);

// Map tiles also contain the suspension towers and central anchorage
// as building polygons, including split fragments on either side of a
// deck. These locations are far from the approach buildings on land.
// Arc distances in metres from the centreline origin, in order from
// anchorage to tower, tower, and anchorage. The two chains share a pier.
// Fit the western alignment to the five OpenStreetMap support footprints.
const gateChain=[[140,483,1763,2106]] as const;
const bayChains=[[0,284,988,1368],[1368,1746,2450,2804]] as const;
const supports=[...gateChain.flatMap(([,a,c])=>[gate.pose(a),gate.pose(c)]),
  ...bayChains.flatMap(([,a,c])=>[west.pose(a),west.pose(c)]),
  west.pose(bayChains[1][0]),east.pose(855)];
export function bridgeSupport(x:number,z:number){
  return supports.some(p=>(x-p.x)**2+(z-p.z)**2<55**2);
}

export function deckHeight(name: string,x: number,z: number): number | undefined {
  if (name === "Golden Gate Bridge") return gate.height(x,z,17);
  if (name === "Bay Bridge") return west.height(x,z,17) ?? east.height(x,z,40);
  return undefined;
}

function deck(b: Blocks, path: Span) {
  const { at, elevation, length } = path;
  const red=path===gate, split=path===east;
  const ink=red ? orange : split ? pearl : steel;
  const depth=red ? 7 : split ? 4 : 9;
  const steps=Math.ceil(length/16), step=length/steps;
  for (let i=0; i<steps; i++) {
    const s=i*step, t=(i+1)*step, y=elevation(s), h=elevation(t);
    // Flare the eastbound and westbound viaducts apart beyond the portal.
    const half = red ? 13.5 : 12;
    const spread = (d: number) => Math.min(1,d/370);
    const outer = (d: number) => split ? 12+21*spread(d) : half;
    const inner = (d: number) => split ? 8*spread(d) : 0;
    for (const side of [-1,1]) {
      const l=side*inner(s), r=side*outer(s), L=side*inner(t), R=side*outer(t);
      function ribbon(a: number, c: number, lift: number, color: number) {
        b.quad(at(s,y+lift,mix(l,r,a)),at(t,h+lift,mix(L,R,a)),
          at(t,h+lift,mix(L,R,c)),at(s,y+lift,mix(l,r,c)),color);
      }
      ribbon(0,1,0,0x515763);
      ribbon(0,1,-depth,split ? 0xc1c9c7 : 0x474c56);
      // Edge girder, shoulder and markings. Upper deck of the western span
      // is one way, so its central lane is uninterrupted.
      const edge=red ? 0.72 : 0.88;
      const lanes=red ? 3 : 5;
      if (red || split) ribbon(0,0.012,0.06,0xf6bd55);
      ribbon(edge,edge+0.015,0.06,0xdce1dc);
      for (let j=1; j<=(red ? 2 : split ? 4 : 2); j++) {
        const f=(red || split ? j : 2*j-1)*edge/lanes;
        b.quad(at(s,y+0.055,mix(l,r,f)),at(s+5,elevation(s+5)+0.055,mix(l,r,f)),
          at(s+5,elevation(s+5)+0.055,mix(l,r,f+0.011)),at(s,y+0.055,mix(l,r,f+0.011)),0xe6e5d9);
      }
      if (red) {
        ribbon(0.745,1,0.13,0xb7a18c);
        beam(b,at(s,y+.67,.74*r),at(t,h+.67,.74*R),.32,ink);
        beam(b,at(s,y+1.51,r),at(t,h+1.51,R),.20,ink);
        for(let j=0;j<4;j++){
          const d=mix(s,t,j/4),base=elevation(d);
          beam(b,at(d,base,r),at(d,base+1.51,r),.18,ink);
        }
      }else if(!split){
        ribbon(0,1,1-depth,0x464b52);
        ribbon(edge,edge+.015,1.06-depth,0xabaeab);
      }
      b.quad(at(s,y,r),at(t,h,R),at(t,h-(split ? depth : 1),R),at(s,y-(split ? depth : 1),r),ink);
      beam(b,at(s,y+0.9,r),at(t,h+0.9,R),0.42,ink);
      beam(b,at(s,y-0.2,r),at(s,y+1,r),0.45,ink);
      if (split) {
        b.quad(at(s,y,l),at(t,h,L),at(t,h-depth,L),at(s,y-depth,l),0xb6c1c4);
      } else {
        beam(b,at(s,y-depth,r),at(t,h-depth,R),0.9,ink);
        beam(b,at(s,y-(i%2 ? depth : 1),r),at(t,h-(i%2 ? 1 : depth),R),0.65,ink);
      }
    }
  }
}

function tower(b: Blocks, path: Span, s: number) {
  const {x,z,u,v}=path.pose(s), red=path===gate;
  const f=frame(b,x,0,z,u,v), y=path.elevation(s);
  const top=red ? 227 : 160, ink=red ? orange : steel;
  f.box(0,-6,0,red ? 37 : 26,14,red ? 54 : 46,sandstone);
  for (const side of [-1,1]) {
    const a=side*(red ? 16 : 14.5);
    f.box(0,8,a,red ? 15 : 9,y-8,red ? 8 : 6,ink);
    for (let i=0;i<3;i++) {
      const step=(top-y)/3;
      f.box(0,y+i*step,a,(red ? 11 : 8)-i,step,(red ? 6 : 5)-i*0.8,ink);
    }
    f.box(0,top,a,8,1.3,5,red ? 0x9f3827 : 0xd0d7dc);
    f.box(0,top+1.3,a,1,1.2,1,0xff6335);
    beacon(b,f.at(0,top+2.5,a),red?227:160);
  }
  f.box(0,y-14,0,12,4,34,ink);
  const panels=red ? 4 : 3;
  for (let i=0;i<panels;i++) {
    const a=y+12+i*(top-y-15)/panels, c=y+12+(i+1)*(top-y-15)/panels;
    f.box(0,c-2,0,6,4,31,ink);
    if (!red) for (const dir of [-1,1]) beam(b,f.at(0,a,dir*14),f.at(0,c,-dir*14),1.9,ink);
  }
  if (!red) for (const dir of [-1,1]) beam(b,f.at(0,8,dir*14),f.at(0,y-13,-dir*14),2,ink);
}

function cables(b: Blocks, path: Span, start: number, end: number, anchor: "left"|"right"|"both") {
  const top=path===gate ? 227 : 160, ink=path===gate ? orange : path===east ? pearl : steel;
  const steps=Math.ceil((end-start)/15), {at,elevation}=path;
  for (const side of [-1,1]) {
    let prev: Point | undefined;
    for (let i=0;i<=steps;i++) {
      const t=i/steps, s=mix(start,end,t), y=elevation(s);
      const f=anchor==="left" ? t*t : anchor==="right" ? (1-t)**2 : (2*t-1)**2;
      const height=mix(y+(anchor==="both" ? 7 : 1),top,f);
      const d=side*(path===gate ? 15 : path===west ? 14 : 32);
      const p=at(s,height,path===east ? d*(1-f) : d);
      if (prev) beam(b,prev,p,path===gate ? 1.1 : 0.92,ink);
      if (i>0 && i<steps) beam(b,at(s,y-0.2,path===west ? side*12 : path===gate ? side*13 : d),p,0.28,ink);
      prev=p;
    }
  }
}

function suspension(b: Blocks,path: Span) {
  deck(b,path);
  const red=path===gate;
  const chains=red?gateChain:bayChains;
  for (const [origin,a,c,end] of chains) {
    tower(b,path,a);
    tower(b,path,c);
    cables(b,path,origin,a,"left");
    cables(b,path,a,c,"both");
    cables(b,path,c,end,"right");
  }
  for (const s of [chains[0][0],...chains.map(chain=>chain[3])]) {
    const {x,z,u,v}=path.pose(s), h=path.elevation(s);
    const f=frame(b,x,0,z,u,v);
    f.box(0,-5,0,36,h-4,33,sandstone);
    for (const d of [-16,16]) f.box(0,h-10,d,32,14,6,red ? orange : sandstone);
  }
}

function skyway(b: Blocks) {
  deck(b,east);
  const {x,z,u,v}=east.pose(855);
  const tower=frame(b,x,0,z,u,v);
  tower.box(0,-6,0,28,16,29,sandstone);
  for (const a of [-1,1]) for (const d of [-1,1]) {
    beam(b,tower.at(a*6,9,d*5),tower.at(a*2,160,d*2),3.8,pearl);
  }
  tower.box(0,159,0,10,2,10,pearl);
  beacon(b,tower.at(0,161,0),160);
  for (let y=18;y<155;y+=14) tower.box(0,y,0,14-y/25,1,12-y/35,pearl);
  cables(b,east,675,855,"left");
  cables(b,east,855,1240,"right");
  for (let s=115;s<east.length;s+=140) {
    if (s>675 && s<1220) continue;
    const p=east.pose(s), h=east.elevation(s);
    const f=frame(b,p.x,0,p.z,p.u,p.v);
    for (const d of [-1,1]) {
      const gap=d*(6+14*Math.min(1,s/370));
      f.box(0,-6,gap,10,h-2,7,0xb4b9b6);
      f.box(0,h-8,gap,10,4.1,18,pearl);
    }
  }
}

// https://transamericapyramid.com/transamerica-pyramid
// The axes, setback and centre follow DataSF footprint 687. Separate the
// structural arcade, 48-storey quartz shaft, service wings and hollow spire.
function pyramid(b: Blocks, sample: Sample) {
  const {x,z}=project(-122.402777,37.795174);
  const y=sample(x,z), u=Math.cos(0.165), v=-Math.sin(0.165);
  const f=frame(b,x,y,z,u,v), shell=0xf5e7d1, rib=0xd4c3ae;
  const home={id:687,x,z,height:259};
  b.paint(home,0,roomCode(home,"highrise",true));
  f.box(0,-3,0,53,3.5,53,0xc3b4a3);
  f.box(0,0,0,32,15,32,0x646c6f,true);
  const radius=(h: number) => 26.5*(259-h)/244;
  for (let j=0;j<4;j++) {
    const angle=j*Math.PI/2-0.165;
    const side=frame(b,x,y,z,Math.cos(angle),Math.sin(angle));
    for (let k=-3;k<3;k++) {
      const a=8.8*k;
      beam(b,side.at(a,0,25),side.at(a+4.4,15,25),1.65,shell);
      beam(b,side.at(a+8.8,0,25),side.at(a+4.4,15,25),1.65,shell);
    }
    // Recompute the number of window bays at each setback. The shared
    // facade shader filters individual panes as the camera pulls away.
    for (let i=0;i<11;i++) {
      const a=mix(15,196,i/11), c=mix(15,196,(i+1)/11);
      const l=radius(a), r=radius(c);
      b.quad(side.at(-l,a,l),side.at(-r,c,r),side.at(r,c,r),side.at(l,a,l),
        shell,Math.round((l+r)/2.25),4,i*4);
    }
    const d=radius(196);
    b.crown(side.at(-d,196,d),side.at(0,259,0),side.at(d,196,d),undefined,0xf0ede5);
    beam(b,side.at(-26.5,15,26.5),side.at(-d,196,d),0.85,rib);
    for (let k=-2;k<=2;k++) beam(b,side.at(k*2.9,196,d),side.at(0,258,0),0.35,0xd5cfbe);
  }
  for (const side of [-1,1]) {
    f.box(15.7*side,71,0,6,101,8,0xede0ca);
    f.box(15.7*side,172,0,6,3,8,0xaba597);
    f.box(18.8*side,73,0,0.25,98,2,0x989d9d);
  }
  f.box(0,258,0,0.8,1,0.8,0xff9459);
  beacon(b,f.at(0,259,0),687);
}

// https://www.sutrotower.com/about
// Three legs converge at the waist then flare out to the antenna platforms.
// Heights here are relative to the surveyed summit, in metres.
function sutro(b: Blocks,sample: Sample) {
  const {x,z}=project(-122.452892,37.75524), ground=sample(x,z);
  const red=0xd64d36, white=0xf3e7db;
  function leg(i: number,h: number): Point {
    const angle=2*Math.PI*i/3;
    const r=h<110 ? mix(31,9,h/110) : mix(9,29,(h-110)/118);
    return [x+r*Math.sin(angle),ground+h,z-r*Math.cos(angle)];
  }
  const decks=[0,31,70,110,148,188,228];
  for (let j=0;j<3;j++) {
    const p=leg(j,0);
    b.box(p[0],ground-18,p[2],8,20,8,sandstone);
    for (let k=1;k<decks.length;k++) {
      const a=decks[k-1]!, c=decks[k]!, ink=k%2 ? red : white;
      beam(b,leg(j,a),leg(j,c),3.2,ink);
      beam(b,leg(j,c),leg(j+1,c),2.6,ink);
      beam(b,leg(j,a),leg(j+1,c),0.9,ink);
      beam(b,leg(j,c),leg(j+1,a),0.9,ink);
    }
    const tip=leg(j,228);
    beacon(b,[tip[0],ground+298,tip[2]],298);
    b.box(tip[0],ground+226,tip[2],8,4,8,white);
    for (let i=0;i<7;i++) {
      const size=2.6-i*0.3;
      b.box(tip[0],ground+228+i*10,tip[2],size,10,size,i%2 ? white : red);
    }
    for (let k=0;k<4;k++) {
      const q=leg(j,104+7*k);
      b.box(...q,4,4,4,steel);
    }
  }
}

/** Each structure has a single indexed draw and an independent culling volume. */
export function landmarks(sample: Sample,lights?:BuildingLights): T.Group {
  const fixtures:BuildingLight[]=[];
  const group=new T.Group(), surface=masonry();
  function add(name: string, build: (b: Blocks) => void) {
    const blocks=new Blocks();
    build(blocks);
    fixtures.push(...blocks.lights);
    const mesh=new T.Mesh(blocks.geometry(),surface);
    mesh.name=name;
    group.add(mesh);
  }
  add("Golden Gate Bridge",b => suspension(b,gate));
  add("Bay Bridge west span",b => suspension(b,west));
  add("Bay Bridge east span",skyway);
  add("Transamerica Pyramid",b => pyramid(b,sample));
  add("Sutro Tower",b => sutro(b,sample));
  lights?.setTile("landmarks",fixtures);
  return group;
}
