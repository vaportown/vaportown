// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// node scripts/npc-hair.mjs MPFB_FOLDER SYSTEM_ASSETS_ZIP HAIR01_ZIP
// CC0 system hair and the Toigo bobs credited to MRT.
// https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
// https://files.makehumancommunity.org/asset_packs/hair01/hair01_cc0.zip
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import sharp from "sharp";
import { archive, output, systemHash, writeAsset } from "./npc-assets.mjs";
import { mannequin, proxy } from "./npc-mhclo.mjs";

const system=["short01","short02","short03","short04","afro01","bob02","long01","braid01"];
const cuts=["toigo_inverted_bob","toigo_blunt_bob_with_bangs","toigo_curled_under_bob","toigo_curled_under_bob_with_bangs"];
const model=await mannequin(process.argv[2]);
const unit=15000,blocks=[],tiles=[];
const width=768;
const clamp=v=>Math.max(0,Math.min(255,Math.round(v)));
const at=(x,y)=>Math.max(0,Math.min(width-1,y))*width+Math.max(0,Math.min(width-1,x));

// Structure tensors give an unoriented strand axis from the actual
// diffuse and alpha gradients. Encode double angles so opposite directions
// reinforce one another when the GPU filters neighbouring texels.
async function strands(source) {
  const data=await sharp(source).ensureAlpha().toColourspace("srgb").resize(width,width,{fit:"fill"}).raw().toBuffer();
  const n=width*width,values=new Float32Array(n),coverage=new Uint32Array(256);
  let covered=0;
  for(let i=0;i<n;i++) {
    const value=.28*data[i*4]+.65*data[i*4+1]+.07*data[i*4+2];
    values[i]=value;
    if(data[4*i+3]>100) {coverage[Math.round(value)]++;covered++;}
  }
  assert.ok(covered>n*.002);
  let ref=0,acc=0;
  while(acc<.59*covered) acc+=coverage[ref++];
  const a=new Float32Array(n),b=new Float32Array(n);
  const field=i=>values[i]*(.6+.4*data[4*i+3]/255)+data[4*i+3]*.37;
  for(let y=0;y<width;y++) for(let x=0;x<width;x++) {
    const dx=field(at(x+1,y))-field(at(x-1,y));
    const dy=field(at(x,y+1))-field(at(x,y-1));
    a[y*width+x]=dy*dy-dx*dx;
    b[y*width+x]=-2*dx*dy;
  }
  // Divide out broad baked illumination, weighted by opacity to avoid
  // black halos at card edges. Integral images keep this linear in pixels.
  const light=new Float64Array(n),coverageSum=new Float64Array(n);
  const tx=new Float32Array(n),ty=new Float32Array(n);
  const noise=new Float32Array(n);
  let seed=137;
  for(let y=0;y<width;y++) {
    let rowSum=0,rowCoverage=0;
    for(let x=0;x<width;x++) {
      const i=y*width+x;
      const alpha=data[i*4+3]/255;
      rowSum+=values[i]*alpha;
      rowCoverage+=alpha;
      light[i]=rowSum+(y ? light[i-width] : 0);
      coverageSum[i]=rowCoverage+(y ? coverageSum[i-width] : 0);
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      noise[i]=seed/4294967296-.5;
    }
  }
  for(let y=0;y<width;y++) for(let x=0;x<width;x++) {
    const i=y*width+x;
    let u=0,v=0;
    for(let j=-2;j<=2;j++) for(let k=-2;k<=2;k++) {
      const t=at(x+j,y+k);
      u+=a[t];v+=b[t];
    }
    const norm=Math.hypot(u,v)+.01;
    const angle=.5*Math.atan2(v,u);
    tx[i]=Math.cos(angle);ty[i]=Math.sin(angle);
    data[i*4+1]=clamp(127.5+127.5*u/norm);
    data[i*4+2]=clamp(127.5+127.5*v/norm);
  }
  // Line integral convolution of seeded noise along the unoriented
  // flow adds fibres without imposing a universal UV direction.
  for(let y=0;y<width;y++) for(let x=0;x<width;x++) {
    const i=y*width+x;
    if(!data[i*4+3]) continue;
    let streak=noise[i];
    for(const side of [-1,1]) {
      let a=x,b=y,dx=tx[i]*side,dy=ty[i]*side;
      for(let j=0;j<9;j++) {
        a+=dx;b+=dy;
        const k=at(Math.round(a),Math.round(b));
        streak+=noise[k];
        const sign=tx[k]*dx+ty[k]*dy<0 ? -1 : 1;
        dx=.78*dx+.22*tx[k]*sign;dy=.78*dy+.22*ty[k]*sign;
      }
    }
    const r=32;
    const box=v=>v[at(x+r,y+r)]-v[at(x-r,y+r)]-v[at(x+r,y-r)]+v[at(x-r,y-r)];
    const mean=(box(light)+ref*7)/(box(coverageSum)+7);
    const tone=((values[i]+14)/(14+.79*mean+.21*ref))**1.44;
    data[i*4]=clamp(90*Math.min(2.13,tone)*Math.max(.31,1+.224*streak));
  }
  return data;
}
for(const [path,hash,names] of [
  [process.argv[3],systemHash,system],
  [process.argv[4],"49445d69848a313ec41a9970f6a0fe4bcf925c9f1c6ef40a76f119c2e07940c9",cuts],
]) {
  const sources=archive(path,hash,file=>names.some(n=>file.startsWith("hair/"+n+"/")));
  for(const name of names) {
    const item=proxy(sources,"hair/"+name+"/"+name+".mhclo",model);
    const tile=tiles.length,positions=[];
    for(const id of item.ids) {
      const {f,m}=item.bind[id];
      positions.push(...f,...m.map((v,k)=>v-f[k]));
    }
    assert.ok(positions.every(v=>Number.isFinite(v) && Math.abs(v*unit)<32768));
    blocks.push(["cut:"+tile,Int16Array.from(positions,x=>Math.round(x*unit))],
      ["uv:"+tile,Uint16Array.from(item.uv,t=>Math.round(65535*Math.min(1,Math.max(0,t))))],
      ["index:"+tile,Uint16Array.from(item.faces)]);
    const input=await strands(item.maps.diffuse);
    // Stratified samples over physical card area. Anchor extra portrait
    // fibres only where the full resolution card is opaque. Store two
    // barycentric coordinates and the local texture direction per root.
    let seed=341;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const areas=[];
    let total=0;
    for(let j=0;j<item.faces.length;j+=3) {
      const p=k=>new Vector3().fromArray(item.bind[item.ids[item.faces[j+k]]].f);
      const a=p(0),b=p(1).sub(a),c=p(2).sub(a);
      total+=b.cross(c).length();
      areas.push(total);
    }
    assert.ok(total>0 && areas.length<65536);
    const samples=22400,sites=[];
    for(let i=0,j=0;i<samples;i++) {
      const target=(i+random())*total/samples;
      while(areas[j]<target) j++;
      const w=Math.sqrt(random()),a=Math.floor((1-w)*255),b=Math.floor(w*random()*255),c=255-a-b;
      const uv=(id,k)=>item.uv[item.faces[3*j+id]*2+k];
      const location=k=>Math.floor((a*uv(0,k)+b*uv(1,k)+c*uv(2,k))*width/255);
      const k=4*at(location(0),location(1));
      if(input[k+3]<139 || random()*255>input[k+3]) continue;
      const angle=Math.atan2(input[k+2]-127.5,input[k+1]-127.5);
      sites.push([j&255,j>>8,a,b,clamp(255*(.5+.5*angle/Math.PI)),input[k]]);
    }
    for(let i=sites.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      [sites[i],sites[j]]=[sites[j],sites[i]];
    }
    assert.ok(sites.length>500,"Sparse hair cards");
    blocks.push(["roots:"+tile,Uint8Array.from(sites.slice(0,4200).flat())]);
    tiles.push({input,raw:{width,height:width,channels:4},left:(tile%4)*width,top:Math.floor(tile/4)*width});
    console.log(tile,name,item.ids.length);
  }
}
const atlas=await sharp({create:{width:width*4,height:width*3,channels:4,background:{r:0,g:0,b:0,alpha:0}}})
  .composite(tiles).webp({quality:84,alphaQuality:88,smartSubsample:true,effort:5}).toBuffer();
writeFileSync(new URL("hair.webp",output),atlas);
writeAsset("hair.bin",{format:"npc-hair-1",vertices:tiles.length,skin:model.skin,unit},blocks);
console.log("hair.webp",atlas.length);
