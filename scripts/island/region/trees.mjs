// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// node --import tsx scripts/island/region/trees.mjs [snapshot.json]
// San Francisco Public Works. Street tree inventory, PDDL.
// https://data.sf.gov/City-Infrastructure/San-Francisco-Street-Tree-Inventory/tkzw-k3nq
// Only request position, genus, and size. The asset number orders ties.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {gzipSync,gunzipSync} from "node:zlib";
import {project} from "../../../apps/web/src/island/region/coordinates.ts";
import {Roads} from "../../../apps/web/src/island/region/roads.ts";
import {RoadNetwork} from "../../../apps/web/src/island/region/road-surface.ts";
import {treeForms,blockSize,TreeSurvey} from "../../../apps/web/src/island/region/tree-survey.ts";

const url="https://data.sf.gov/resource/tkzw-k3nq.json?"+
  new URLSearchParams({$select:"treeid,latitude,longitude,species,mapdbh",$order:"treeid",$limit:"250000"});
const source=process.argv[2]?JSON.parse(readFileSync(process.argv[2],"utf8")):
  await (await fetch(url,{signal:AbortSignal.timeout(180000),redirect:"error"})).json();
assert.ok(Array.isArray(source) && source.length>100000 && source.length<250000);
const path="apps/web/public/world-data/";
const roads=Roads.decode(Uint8Array.from(gunzipSync(readFileSync(path+"roads-v1.bin"))).buffer);

// The renderer groups similar genera by branching habit and leaf colour.
function family(name){
  const genus=name?.split(" ")[0];
  switch(genus){
    case "Platanus":return "plane";
    case "Lophostemon":case "Tristaniopsis":case "Pittosporum":return "box";
    case "Ficus":return "fig";
    case "Corymbia":case "Eucalyptus":return "gum";
    case "Magnolia":return "magnolia";
    case "Prunus":return "plum";
    case "Olea":return "olive";
    case "Acacia":return "acacia";
    case "Ginkgo":return "ginkgo";
    case "Cupressus":return "cypress";
    case "Pinus":case "Sequoia":case "Cedrus":case "Picea":return "pine";
    case "Phoenix":return "date";
    case "Metrosideros":case "Callistemon":return "bottlebrush";
    case "Jacaranda":return "jacaranda";
    case "Quercus":return "oak";
    case "Pyrus":return "pear";
    case "Juniperus":case "Podocarpus":return "juniper";
    default:return /\bpalm\b/i.test(name)?"palm":"other";
  }
}

// Some reported positions land in traffic lanes on the TIGER network.
// Drop those observations instead of shifting them into someone’s yard.
function screenRoads(sites){
  const tile=p=>Math.floor(p.x/blockSize)+","+Math.floor(p.z/blockSize);
  for(const group of Object.values(Object.groupBy(sites,tile))){
    const x=Math.floor(group[0].x/blockSize)*blockSize;
    const z=Math.floor(group[0].z/blockSize)*blockSize;
    const bounds=[x-48,z-48,x+blockSize+48,z+blockSize+48];
    const local=roads.query(...bounds);
    const graph=new RoadNetwork(local,roads,bounds);
    function reserve(x1,z1,x2,z2,radius){
      const u=x2-x1,v=z2-z1;
      for(const p of group){
        const t=Math.max(0,Math.min(1,((p.x-x1)*u+(p.z-z1)*v)/(u*u+v*v||1)));
        if((p.x-x1-u*t)**2+(p.z-z1-v*t)**2<radius**2)p.blocked=true;
      }
    }
    for(const r of local){
      reserve(r.x1,r.z1,r.x2,r.z2,r.width*.5+.55);
      // Also check fitted corners and width transitions. A point outside
      // both straight segments can lie in the middle of their fillet.
      for(const link of graph.sections(r)){
        const path=graph.path(link);
        if(link===r && !path.start.angle && !path.end.angle &&
          path.start.width===r.width*.5 && path.end.width===r.width*.5)continue;
        const points=path.samples(2).map(s=>path.at(s));
        for(let k=1;k<points.length;k++){
          const a=points[k-1],b=points[k];
          reserve(a.x,a.z,b.x,b.z,Math.max(a.w,b.w)+.55);
        }
      }
    }
  }
}
const sites=[];
for(const {latitude,longitude,species,mapdbh,treeid} of source){
  if(!latitude || !longitude || /planting site|potential site|stump|shrub|basin|landscape plants/i.test(species))continue;
  const p=project(+longitude,+latitude);
  const x=Math.round(4*p.x)/4,z=Math.round(4*p.z)/4;
  if(!(x>=-11000 && x<5500 && z>=-5500 && z<11500))continue;
  const size=Number(mapdbh);
  sites.push({x,z,id:+treeid,form:treeForms.indexOf(family(species)),
    size:size>=1 && size<=100?Math.round(size):0});
}
// Coordinate accuracy varies. Reserve one root per two-metre neighbourhood,
// preferring a known family, then the larger reported trunk at a shared site.
screenRoads(sites);
sites.sort((a,b)=>Number(!a.form)-Number(!b.form) || b.size-a.size || a.id-b.id);
const taken=new Map(),cells=new Map();
const key=(x,z)=>x*65536+z;
function crowded(x,z){
  const i=Math.floor(x/2),j=Math.floor(z/2);
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
    for(const p of taken.get(key(a,b))??[])if((x-p.x)**2+(z-p.z)**2<4)return true;
  }
  const id=key(i,j);
  if(!taken.has(id))taken.set(id,[]);
  taken.get(id).push({x,z});
  return false;
}
let total=0;
for(const {x,z,form,size,blocked} of sites){
  if(blocked || crowded(x,z))continue;
  const i=Math.floor(x/blockSize),j=Math.floor(z/blockSize),id=key(i,j);
  if(!cells.has(id))cells.set(id,{i,j,records:[]});
  const u=(x-i*blockSize)*4,v=(z-j*blockSize)*4;
  assert.ok(form>=0 && form<32);
  cells.get(id).records.push((u|v<<10|form<<20|size<<25)>>>0);
  total++;
}
assert.ok(total>80000);
const raw=Buffer.alloc(8+4*(cells.size+total));
raw.write("SFT1");
let p=raw.writeUInt32LE(raw.length,4);
for(const {i,j,records} of [...cells.values()].sort((a,b)=>a.i-b.i || a.j-b.j)){
  raw.writeInt8(i,p);
  raw.writeInt8(j,p+1);
  p=raw.writeUInt16LE(records.length,p+2);
  records.sort((a,b)=>(a&0xfffff)-(b&0xfffff));
  for(const record of records)p=raw.writeUInt32LE(record,p);
}
assert.equal(p,raw.length);
assert.ok(TreeSurvey.decode(raw));
const output=gzipSync(raw,{level:9});
writeFileSync(path+"street-trees-sf-v1.bin",output);
console.log(source.length,"records",total,"sites",cells.size,"cells",output.length,"bytes");
