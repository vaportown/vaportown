import * as T from "three";
import { footChart, footWeights, shapeFoot } from "./fitness-foot-shape";
import type { Profile } from "./roster";

const {smoothstep:smooth,lerp}=T.MathUtils;
type Edge={points:T.Vector3[];center:T.Vector3};
const openings=new WeakMap<T.BufferGeometry,Edge[]>();

// Recover the open curves of each fitted last. Ignore texture seams,
// which share positions but have independent UVs. The highest opening
// on each foot is either the top of a sock, a boot shaft, or a flat.
export function shoeOpenings(g:T.BufferGeometry) {
  const cached=openings.get(g);
  if(cached) return cached;
  const bands=perimeters(g);
  openings.set(g,bands);
  return bands;
}

const welds=new WeakMap<T.BufferGeometry,Uint32Array>();
function lastVertices(g:T.BufferGeometry) {
  const cached=welds.get(g);
  if(cached) return cached;
  const p=g.getAttribute("position"),ids=new Map<string,number>();
  const rep=Uint32Array.from({length:p.count},(_,i)=>{
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(n=>Math.round(n*1.e5)).join(",");
    const prior=ids.get(key);
    if(prior!==undefined) return prior;
    ids.set(key,i);
    return i;
  });
  welds.set(g,rep);
  return rep;
}

// The leather upper narrows into a toe box across very few rings. Round the
// upper without moving the support points, sharing all split edges.
export function roundCap(g:T.BufferGeometry,panels:Uint8Array,boot:boolean) {
  const p=g.getAttribute("position"),ix=g.index!,rep=lastVertices(g);
  const active=new Map<number,{gain:number;ring:Set<number>}>();
  const delta=new Float32Array(3*p.count);
  for(let i=0;i<rep.length;i++) {
    if(i!==rep[i] || panels[i]) continue;
    const z=p.getZ(i),h=p.getY(i);
    const rise=boot ? smooth(h,-.008,.003) : smooth(h,.0002,.007);
    const gain=.518*smooth(z,.112,.198)*rise*(1-smooth(h,.041,.069));
    if(gain) active.set(i,{gain,ring:new Set()});
  }
  for(let k=0;k<ix.count;k+=3) for(let j=0;j<3;j++) {
    const a=rep[ix.getX(k+j)]!,b=rep[ix.getX(k+(j+1)%3)]!;
    if(a===b) continue;
    active.get(a)?.ring.add(b);
    active.get(b)?.ring.add(a);
  }
  for(let pass=0;pass<8;pass++) {
    for(const [i,{gain,ring}] of active) {
      let x=0,y=0,z=0;
      for(const j of ring) {
        x+=p.getX(j)-p.getX(i);
        y+=p.getY(j)-p.getY(i);
        z+=p.getZ(j)-p.getZ(i);
      }
      const w=gain/Math.max(1,ring.size);
      delta[3*i]=w*x;delta[3*i+1]=w*y;delta[3*i+2]=w*z;
    }
    for(const i of active.keys())
      p.setXYZ(i,p.getX(i)+delta[3*i]!,p.getY(i)+delta[3*i+1]!,p.getZ(i)+delta[3*i+2]!);
  }
  for(let i=0;i<rep.length;i++) {
    const j=rep[i]!;
    if(i!==j && active.has(j)) p.setXYZ(i,p.getX(j),p.getY(j),p.getZ(j));
  }
}

// The two sides of a UV seam on the upper share a curvature, including
// through the boot hinge. Keep the cut between leather and rubber crisp.
export function joinUpper(g:T.BufferGeometry,panels:Uint8Array) {
  const rep=lastVertices(g),normals=g.getAttribute("normal");
  const d=new T.Vector3(),e=new T.Vector3(),sums=new Map<number,T.Vector3>();
  const joined:number[]=[];
  for(let i=0;i<rep.length;i++) {
    const j=rep[i]!;
    if(i===j || panels[i] || panels[j]) continue;
    d.fromBufferAttribute(normals,i);
    e.fromBufferAttribute(normals,j);
    if(d.dot(e)<.35) continue;
    if(!sums.has(j)) {
      sums.set(j,e.clone());
      joined.push(j);
    }
    sums.get(j)!.add(d);
    joined.push(i);
  }
  for(const n of sums.values()) n.normalize();
  for(const i of joined) {
    const n=sums.get(rep[i]!)!;
    normals.setXYZ(i,n.x,n.y,n.z);
  }
}

function perimeters(g:T.BufferGeometry,selected?:(i:number)=>boolean) {
  const p=g.getAttribute("position"),ix=g.index!,rep=lastVertices(g);
  const border=new Set<number>();
  for(let k=0;k<ix.count;k+=3) for(let j=0;j<3;j++) {
    if(selected && !selected(ix.getX(k))) continue;
    const a=rep[ix.getX(k+j)]!,b=rep[ix.getX(k+(j+1)%3)]!;
    if(a===b) continue;
    const key=Math.min(a,b)*p.count+Math.max(a,b);
    if(!border.delete(key)) border.add(key);
  }
  const adjacent=new Map<number,number[]>();
  const add=(a:number,b:number)=>{
    if(!adjacent.has(a)) adjacent.set(a,[]);
    adjacent.get(a)!.push(b);
  };
  for(const k of border) {
    const a=Math.floor(k/p.count),b=k%p.count;
    add(a,b);
    add(b,a);
  }
  const bands:Edge[]=[];
  for(const start of adjacent.keys()) {
    const points:T.Vector3[]=[];
    let i=start;
    for(;;) {
      points.push(new T.Vector3().fromBufferAttribute(p,i));
      const links=adjacent.get(i)!;
      adjacent.delete(i);
      const next=links.find(k=>adjacent.has(k));
      if(next===undefined) break;
      i=next;
    }
    if(points.length<12) continue;
    const center=new T.Vector3();
    for(const point of points) center.add(point);
    center.multiplyScalar(1/points.length);
    let area=0;
    for(let j=0;j<points.length;j++) {
      const a=points[j]!,b=points[(j+1)%points.length]!;
      area+=a.x*b.z-a.z*b.x;
    }
    if(area<0) points.reverse();
    bands.push({points,center});
  }
  return bands.sort((a,b)=>b.center.y-a.center.y);
}

// An open shoe reveals the instep. Ease it into the actual collar, using
// a horizontal ray at every skin sample to preserve the asymmetric vamp.
// Transfer the same metatarsal bend to the skin inside the toe box.
export function flatLining(source:T.BufferGeometry,rig:T.Skeleton) {
  const g=source.clone();
  footChart(g);
  footWeights(g,rig);
  const p=g.getAttribute("position"),rest=g.getAttribute("headRest");
  const joints=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const raw=weights.array.slice(),bones=joints.array.slice();
  const normal=g.getAttribute("normal"),input=source.getAttribute("normal");
  const ids=["Left","Right"].map(side=>["Foot","ToeBase","Leg"].map(k=>rig.bones.findIndex(b=>b.name===side+k)));
  function fit(profile:Profile,shoe:T.BufferGeometry) {
    const rings=shoeOpenings(shoe);
    p.array.set(source.getAttribute("position").array);
    weights.array.set(raw);
    joints.array.set(bones);
    shapeFoot(g,profile);
    const bands=[rings.find(b=>b.center.x>0),rings.find(b=>b.center.x<0)];
    for(let i=0;i<p.count;i++) {
      const h=rest.getY(i);
      if(h>.094) continue;
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const side=Number(x<0),ring=bands[side];
      if(!ring) continue;
      const {points,center}=ring;
      const dx=x-center.x,dz=z-center.z;
      const length=Math.hypot(dx,dz);
      if(length<.001) continue;
      let radius=Infinity,top=0;
      for(let j=0;j<points.length;j++) {
        const a=points[j]!,b=points[(j+1)%points.length]!;
        const u=a.x-center.x,v=a.z-center.z;
        const s=b.x-a.x,t=b.z-a.z;
        const det=dx*t-dz*s;
        if(Math.abs(det)<1.e-10) continue;
        const f=(u*dz-v*dx)/det,at=(u*t-v*s)*length/det;
        if(f<0 || f>1 || at<0 || at>=radius) continue;
        radius=at;
        top=lerp(a.y,b.y,f);
      }
      if(!Number.isFinite(radius)) continue;
      const amount=(1-smooth(y-top,.002,.026))*(1-smooth(z,.142,.172))*(1-smooth(h,.078,.094));
      const reach=Math.max(.001,radius-.00188);
      const scale=lerp(1,Math.min(1,reach/length),amount);
      const roof=smooth(z,.102,.147)*smooth(y,.001,.031);
      const cap=.032+.003*profile.sex+.024*(1-smooth(z,.114,.157));
      p.setXYZ(i,center.x+scale*dx,lerp(y,Math.min(y,cap),roof),center.z+scale*dz);
      const blend=1-smooth(h,.055,.089);
      if(!blend) continue;
      const [foot,toe,shin]=ids[side]!;
      const bend=smooth(p.getZ(i),.104,.172)*(1-smooth(y,.055,.119));
      const shaft=smooth(y,.071,.124)*(1-bend);
      let leg=0,digit=0;
      for(let j=0;j<4;j++) {
        const id=joints.getComponent(i,j);
        if(id===toe) digit+=weights.getComponent(i,j);
        if(id===shin) leg+=weights.getComponent(i,j);
      }
      leg=lerp(leg,shaft,blend);
      digit=lerp(digit,bend,blend);
      joints.setXYZW(i,foot!,toe!,shin!,0);
      weights.setXYZW(i,1-digit-leg,digit,leg,0);
    }
    g.computeVertexNormals();
    const blended=new T.Vector3(),original=new T.Vector3();
    for(let i=0;i<rest.count;i++) if(rest.getY(i)>.075) {
      const w=smooth(rest.getY(i),.075,.112);
      blended.fromBufferAttribute(normal,i).lerp(original.fromBufferAttribute(input,i),w).normalize();
      normal.setXYZ(i,blended.x,blended.y,blended.z);
    }
    p.needsUpdate=normal.needsUpdate=weights.needsUpdate=true;
    if(source.hasAttribute("covered")) g.setAttribute("covered",source.getAttribute("covered"));
    return g;
  }
  return {fit};
}

// A stocking, an upper and an outsole may occupy the same height
// around an ankle. Keep the scan's separate panels through grading,
// including where the cuff and the tongue sit on top of one another.
const components=new WeakMap<T.BufferGeometry,Uint8Array>();
export function shoePanels(g:T.BufferGeometry) {
  const prior=components.get(g);
  if(prior) return prior;
  const p=g.getAttribute("position"),ix=g.index!;
  const parent=Int32Array.from({length:p.count},(_,i)=>i);
  const root=(j:number)=>{
    while(parent[j]!==j) {
      parent[j]=parent[parent[j]!]!;
      j=parent[j]!;
    }
    return j;
  };
  for(let j=0;j<ix.count;j+=3) {
    const r=root(ix.getX(j));
    parent[root(ix.getX(j+1))]=r;
    parent[root(ix.getX(j+2))]=r;
  }
  const size=new Int32Array(p.count),upper=[0,0],peak=[0,0];
  for(let i=0;i<p.count;i++) {
    const r=root(i),side=Number(p.getX(i)<0);
    const n=++size[r]!;
    if(n>peak[side]!) {upper[side]=r;peak[side]=n;}
  }
  const top=new Float32Array(p.count);
  for(let i=0;i<p.count;i++) {
    const r=root(i);
    top[r]=Math.max(top[r]!,p.getY(i));
  }
  const panel=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++) {
    const r=root(i);
    if(r!==upper[Number(p.getX(i)<0)]) panel[i]=top[r]!>.129 && size[r]!>60 ? 1 : top[r]!<.048 ? 2 : 3;
  }
  components.set(g,panel);
  return panel;
}

// The upper and the sole meet at matching geometric edges on different
// texture islands. Follow the outer edge of the upper to lay in the welt.
export function soleSeams(g:T.BufferGeometry) {
  const panels=shoePanels(g);
  const rims=perimeters(g,i=>!panels[i]);
  return rims.filter(({points})=>{
    let front=-Infinity,rear=Infinity;
    for(const {z} of points) {front=Math.max(front,z);rear=Math.min(rear,z);}
    return rear<.02 && front>.167;
  });
}
