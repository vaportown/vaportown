// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Fit CC0 MakeHuman hm08 accessories onto the same registered surface as
// scripts/npc-body.mjs. The mesh is in metres, with Y up, before skinning.
// https://github.com/makehumancommunity/mpfb2/blob/232321450cb8f1090efb30dd70465c6749dc94d6/docs/fileformats/mhclo.md
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { strFromU8 } from "fflate";
import { parseAsset } from "../apps/web/src/npc/fitness-data.ts";
import { output, reference } from "./npc-assets.mjs";

const triples=(p,i)=>[p.getX(i),p.getY(i),p.getZ(i)];
const sum=(terms,get)=>terms.reduce((n,[id,w])=>n+w*get(id),0);
const axes=[0,1,2];
const distance=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;

export async function mannequin(folder) {
  const obj=readFileSync(join(folder,"base.obj"));
  assert.equal(createHash("sha256").update(obj).digest("hex"),"8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c");
  const {skin,ids,base}=await reference(folder);
  const data=parseAsset(Uint8Array.from(gunzipSync(readFileSync(new URL("training.bin",output)))).buffer,"npc-training-1");
  const get=name=>data.blocks.get(name);
  const raw=obj.toString("utf8").split(/\r?\n/);
  const rest=raw.filter(line=>line.startsWith("v ")).map(line=>line.trim().split(/\s+/).slice(1).map(Number));
  const ix=skin.index.array,vertices=ids.map(id=>({base:id}));
  for(let i=0;i<ix.length;i+=3) base.seen(vertices[ix[i]],vertices[ix[i+1]],vertices[ix[i+2]]);
  const missing=new Set(base.missing().map(q=>q.join()));
  const restored=new Map();
  let body=false;
  for(const line of raw) {
    if(line.startsWith("g ")) body=line.trim()==="g body";
    if(!body || !line.startsWith("f ")) continue;
    const tokens=line.trim().split(/\s+/).slice(1);
    const ids=tokens.map(v=>Number(v.split("/")[0])-1);
    if(missing.has(ids.join())) tokens.forEach((token,i)=>restored.set(token,ids[i]));
  }
  assert.equal(restored.size,data.vertices);
  assert.equal(ids.length,data.skin);
  const order=ids.concat([...restored.values()]);
  const index=new Map(order.map((id,i)=>[id,i]));
  const points=ids.map((_,i)=>triples(skin.attributes.position,i));
  for(let i=0;i<data.vertices;i++) points.push(axes.map(k=>get("position")[i*3+k]));
  const sex=order.map((_,i)=>axes.map(k=>(i<data.skin ? get("skinMorph")[i*9+k] :
    get("bodyMorph")[(i-data.skin)*9+k])/data.unit));
  // The auxiliary garment cages have no triangles on the rendered skin.
  // Interpolate registration error, retaining each helper's stand-off.
  const cells=new Map(),size=.034;
  const cell=v=>Math.floor(v/size);
  for(const [id,i] of index) {
    const k=base.points[id].map(cell).join();
    if(!cells.has(k)) cells.set(k,[]);
    cells.get(k).push(i);
  }
  const anchors=new Map();
  const fit=id=>{
    if(index.has(id)) return [[index.get(id),1]];
    if(anchors.has(id)) return anchors.get(id);
    const p=base.points[id],[x,y,z]=p.map(cell);
    const near=[];
    for(let r=1;r<=8;r++) {
      near.length=0;
      for(let i=x-r;i<=x+r;i++) for(let j=y-r;j<=y+r;j++) for(let k=z-r;k<=z+r;k++)
        for(const v of cells.get([i,j,k].join())??[])
          near.push([v,distance(base.points[order[v]],p)]);
      near.sort((a,b)=>a[1]-b[1]);
      if(near.length>=4 && near[3][1]<(r*size)**2) break;
    }
    assert.ok(near.length>=4,"Unregistered helper "+id);
    const weighted=near.slice(0,4).map(([i,d])=>[i,1/(d+.000001)]);
    const total=sum(weighted,()=>1);
    const terms=weighted.map(([i,w])=>[i,w/total]);
    anchors.set(id,terms);
    return terms;
  };
  const fitted=new Map();
  const lookup=(id,male)=>{
    assert.ok(Number.isInteger(id) && rest[id],"Invalid MakeHuman vertex");
    if(!fitted.has(id)) {
      const terms=fit(id);
      const female=axes.map(k=>base.points[id][k]+sum(terms,i=>points[i][k]-base.points[order[i]][k]));
      const other=axes.map(k=>female[k]+sum(terms,i=>sex[i][k]));
      fitted.set(id,[female,other]);
    }
    return fitted.get(id)[Number(male)];
  };
  return {lookup,fit,rest,points,sex,skin:data.skin,order};
}

export function proxy(files,path,model) {
  const source=strFromU8(files[path]);
  const dir=path.slice(0,path.lastIndexOf("/")+1);
  const field=key=>{
    const row=source.match(new RegExp("^"+key+"[ \\t]+(.+)$","m"));
    assert.ok(row,"Missing "+key+" in "+path);
    return row[1].trim();
  };
  assert.match(source.slice(0,1600),/CC[ -]?0/i,"Requires a CC0 source: "+path);
  const mesh=files[dir+field("obj_file")];
  const mat=files[dir+field("material")];
  assert.ok(mat && mesh,"Incomplete asset "+path);
  const material=strFromU8(mat);
  const maps={};
  for(const match of material.matchAll(/^(\w+)Texture[ \t]+(.+)$/gm)) {
    const name=match[2].trim();
    if(files[dir+name]) maps[match[1]]=files[dir+name];
  }
  const scale=[false,true].map(male=>["x","y","z"].map((axis,k)=>{
    const [i,j,d]=field(axis+"_scale").split(/\s+/).map(Number);
    const factor=Math.abs(model.lookup(i,male)[k]-model.lookup(j,male)[k])/d;
    assert.ok(factor>.035 && factor<.25,"Invalid "+axis+" scale for "+path);
    return factor;
  }));
  const rows=[];
  let inside=false;
  for(const line of source.split(/\r?\n/)) {
    const text=line.trim();
    if(/^verts\b/.test(text)) {inside=true;continue;}
    if(!inside) continue;
    if(/^(delete_verts|weights|faceNumbers|tex|end)\b/.test(text)) break;
    if(!/^\d/.test(text)) continue;
    const row=text.split(/\s+/).map(Number);
    if(row.length===1) rows.push([[row[0]],[1],[0,0,0]]);
    else {
      assert.ok(row.length===9 && row.every(Number.isFinite),"Unexpected fit entry in "+path);
      const w=row.slice(3,6),total=w.reduce((a,b)=>a+b,0);
      assert.ok(Math.abs(total-1)<.001);
      rows.push([row.slice(0,3),w.map(v=>v/total),row.slice(6)]);
    }
  }
  const bind=rows.map(([ids,weights,delta])=>{
    const terms=ids.map((id,j)=>[id,weights[j]]);
    const point=male=>axes.map(k=>sum(terms,id=>model.lookup(id,male)[k])+scale[Number(male)][k]*delta[k]);
    const f=point(false),m=point(true);
    const links=new Map();
    for(const [id,w] of terms) for(const [i,q] of model.fit(id)) links.set(i,(links.get(i)??0)+w*q);
    const sorted=[...links].filter(([,w])=>w>0).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const norm=sum(sorted,()=>1);
    assert.ok(norm>.05);
    return {f,m,links:sorted.map(([i,w])=>[i,w/norm])};
  });
  const positions=[],tex=[],faces=[],uv=[],ids=[],seen=new Map();
  function vertex(token) {
    if(seen.has(token)) return seen.get(token);
    const [vi,ti]=token.split("/").map(n=>Number(n)-1);
    assert.ok(bind[vi] && tex[ti],"Unknown face corner in "+path);
    const v=ids.length;
    ids.push(vi);
    const [u,t]=tex[ti];
    uv.push(u,1-t);
    seen.set(token,v);
    return v;
  }
  for(const line of strFromU8(mesh).split(/\r?\n/)) {
    const [tag,...parts]=line.trim().split(/\s+/);
    if(tag==="v") positions.push(parts.map(Number));
    if(tag==="vt") tex.push(parts.map(Number));
    if(tag==="f") {
      const poly=parts.map(vertex);
      for(let i=2;i<poly.length;i++) faces.push(poly[0],poly[i-1],poly[i]);
    }
  }
  assert.equal(positions.length,bind.length,path);
  assert.ok(ids.length<65536 && faces.length && uv.every(Number.isFinite));
  return {bind,positions,rows,tex,faces,uv,ids,maps,material};
}
