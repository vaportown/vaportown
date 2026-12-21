import { MathUtils, type BufferGeometry, type SkinnedMesh } from "three";

const smooth=MathUtils.smoothstep;
type Site={ids:number[];x:number;y:number;z:number;band:number;near:Map<number,number>};
const patches=new WeakMap<BufferGeometry,Site[]>();

// Share a rest-pose stencil between the bone binding and the shape edits.
// UV splits have one neighbourhood. The moving part of the stencil begins
// above the last ring shared with the torso, which ends at 1.4756 m.
function collar(geometry:BufferGeometry) {
  const cached=patches.get(geometry);
  if(cached) return cached;
  const p=geometry.getAttribute("position"),ix=geometry.index;
  const sites=new Map<string,number>(),rows:Site[]=[];
  const id=new Int32Array(p.count).fill(-1);
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i),x=p.getX(i);
    if(y<1.415 || y>1.581 || Math.abs(x)>.115) continue;
    const z=p.getZ(i),key=[x,y,z].map(v=>Math.round(v*1e5)).join(",");
    const found=sites.get(key);
    if(found!==undefined) {
      rows[found]!.ids.push(i);
      id[i]=found;
      continue;
    }
    sites.set(key,id[i]=rows.length);
    const band=smooth(y,1.476,1.498)*(1-smooth(y,1.539,1.561))*(1-smooth(Math.abs(x),.064,.087));
    rows.push({ids:[i],x,y,z,band,near:new Map()});
  }
  function link(a:number,b:number) {
    const u=rows[a]!,v=rows[b]!;
    if(a===b || u.near.has(b) || !(u.band || v.band)) return;
    const w=1/(.001+Math.hypot(u.x-v.x,u.y-v.y,u.z-v.z));
    if(u.band) u.near.set(b,w);
    if(v.band) v.near.set(a,w);
  }
  if(ix) for(let k=0;k<ix.count;k+=3) {
    const a=id[ix.getX(k)]!,b=id[ix.getX(k+1)]!,c=id[ix.getX(k+2)]!;
    if(a<0 || b<0 || c<0) continue;
    link(a,b);link(b,c);link(c,a);
  }
  for(const {near} of rows) {
    let sum=0;
    for(const w of near.values()) sum+=w;
    for(const [i,w] of near) near.set(i,w/sum);
  }
  patches.set(geometry,rows);
  return rows;
}

function filter(rows:Site[],size:number,steps:number,strength:(s:Site)=>number) {
  const gain=rows.map(strength);
  const next=new Float64Array(size*rows.length);
  return (values:Float64Array)=>{
    next.set(values);
    for(let step=0;step<steps;step++) {
      for(let i=0;i<rows.length;i++) {
        const near=rows[i]!.near,g=gain[i]!;
        if(!g || !near.size) continue;
        const a=i*size;
        for(let b=a;b<a+size;b++) next[b]=values[b]!*(1-g);
        for(const [j,w] of near) for(let b=0;b<size;b++)
          next[a+b]=next[a+b]!+g*w*values[j*size+b]!;
      }
      values.set(next);
    }
  };
}

// The clavicle binding replaces the weights on the shoulder. Crossfade
// into the original weights and share the rotation over short edges.
// An abrupt handoff can turn two rows inside out when the head turns.
export function neckBinding(mesh:SkinnedMesh) {
  const geometry=mesh.geometry;
  const joint=geometry.getAttribute("skinIndex"),weight=geometry.getAttribute("skinWeight");
  const bone=(name:string)=>mesh.skeleton.bones.findIndex(b=>b.name===name);
  const head=bone("Head"),jaw=bone("Jaw"),spine=bone("Spine2");
  const shoulders=[bone("LeftShoulder"),bone("RightShoulder")];
  if(Math.min(head,jaw,spine,...shoulders)<0) return;
  const rows=collar(geometry);
  const palette=[head,jaw,spine,...shoulders,bone("Neck"),bone("LeftArm"),bone("RightArm")];
  for(const {ids} of rows) for(let k=0;k<4;k++) {
    const b=joint.getComponent(ids[0]!,k);
    if(!palette.includes(b)) palette.push(b);
  }
  const size=palette.length,values=new Float64Array(rows.length*size);
  const mix=rows.map(({x,y})=>Math.max(1-smooth(Math.abs(x),.04,.087),smooth(y,1.464,1.510))*smooth(y,1.419,1.462));
  function read(r:number,i:number,scale:number) {
    for(let k=0;k<4;k++) {
      const b=r*size+palette.indexOf(joint.getComponent(i,k));
      values[b]=values[b]!+weight.getComponent(i,k)*scale;
    }
  }
  rows.forEach(({ids},r)=>read(r,ids[0]!,mix[r]!));
  return ()=>{
    rows.forEach(({ids},r)=>read(r,ids[0]!,1-mix[r]!));
    filter(rows,size,2,s=>s.band*.62)(values);
    // Keep four influences. On the nape transfer jaw weight to the
    // skull. Under the chin give the small shoulder contribution to the
    // trunk, leaving room for the working jaw.
    const order=palette.map((_,i)=>i);
    rows.forEach(({ids,x,y,z,band},r)=>{
      if(!band && (!mix[r] || y>1.515 || Math.abs(x)<.04)) return;
      const base=r*size;
      function transfer(from:number,to:number,share:number) {
        const a=base+palette.indexOf(from),b=base+palette.indexOf(to);
        const amount=values[a]!*share;
        values[a]=values[a]!-amount;
        values[b]=values[b]!+amount;
      }
      transfer(jaw,head,band*(1-smooth(z,.053,.076)));
      for(const arm of shoulders) transfer(arm,spine,band*smooth(z,.026,.053));
      order.sort((a,b)=>values[base+b]!-values[base+a]! || palette[a]!-palette[b]!);
      let total=0;
      for(let k=0;k<4;k++) total+=values[base+order[k]!]!;
      if(!total) return;
      for(const i of ids) for(let k=0;k<4;k++) {
        const b=order[k]!;
        joint.setComponent(i,k,palette[b]!);
        weight.setComponent(i,k,values[base+b]!/total);
      }
    });
  };
}

// Smooth only displacements. This lets the separate face and trunk
// sculpts meet under the chin without blunting the neutral jaw.
export function neckProfile(geometry:BufferGeometry) {
  const rows=collar(geometry),p=geometry.getAttribute("position");
  const values=new Float64Array(3*rows.length);
  const apply=filter(rows,3,5,({band,z})=>band*.64*smooth(z,.005,.024)*(1-smooth(z,.089,.113)));
  return ()=>{
    rows.forEach(({ids,x,y,z},r)=>{
      const i=ids[0]!;
      values[3*r]=p.getX(i)-x;
      values[3*r+1]=p.getY(i)-y;
      values[3*r+2]=p.getZ(i)-z;
    });
    apply(values);
    rows.forEach(({ids,x,y,z,band},r)=>{
      if(band && z>.005 && z<.113) for(const i of ids)
        p.setXYZ(i,x+values[3*r]!,y+values[3*r+1]!,z+values[3*r+2]!);
    });
  };
}
