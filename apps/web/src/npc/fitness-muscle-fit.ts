import { MathUtils, Ray, Triangle, Vector3, type BufferGeometry } from "three";
import { bootCut } from "./fitness-footwear";
import { fabrics, getFabricIndex } from "./fitness-fabric-presets";
import type { Profile } from "./roster";

type Contact={foot:boolean;id:number;i:number;j:number;k:number;weight:Vector3;normal:Vector3;blend:number};
const contacts=new WeakMap<object,Contact[]>();
const smooth=MathUtils.smoothstep;
const bell=(a:number)=>Math.exp(-a*a);

// Bind the compression layer to the same triangle on the resting leg
// through all build changes. Relax chart coordinates before projecting
// so that deep trouser folds do not become creases on a straight knee.
function registerLeg(suit:BufferGeometry,body:BufferGeometry,skin:BufferGeometry) {
  const p=suit.getAttribute("position"),ix=suit.index!;
  const ids=new Map<string,number>();
  const vertices:Vector3[]=[],ring:Set<number>[]=[];
  const rep=Array.from({length:p.count},(_,i)=>{
    const v=new Vector3().fromBufferAttribute(p,i);
    const key=v.toArray().map(x=>Math.round(x*1e5)).join(",");
    if(!ids.has(key)) {
      ids.set(key,vertices.length);
      vertices.push(v);
      ring.push(new Set());
    }
    return ids.get(key)!;
  });
  for(let i=0;i<ix.count;i+=3) for(let j=0;j<3;j++) {
    const a=rep[ix.getX(i+j)]!,b=rep[ix.getX(i+(j+1)%3)]!;
    ring[a]!.add(b);
    ring[b]!.add(a);
  }
  let chart=vertices;
  for(let step=0;step<3;step++) chart=vertices.map((p,i)=>{
    const q=new Vector3(),near=ring[i]!;
    if(!near.size) return p;
    for(const j of near) q.add(chart[j]!);
    return q.divideScalar(near.size).lerp(p,.44);
  });
  const bin=(y:number)=>Math.floor(y*64);
  // The ankle crosses the junction between the two source meshes.
  // Register against both, keeping the source identity of every hit.
  type Slice={foot:boolean;t:number};
  const slices=new Map<number,Slice[]>();
  for(const [g,foot] of [[body,false],[skin,true]] as const) {
    const source=g.getAttribute("position"),tri=g.index!;
    for(let t=0;t<tri.count;t+=3) {
      const y0=source.getY(tri.getX(t));
      if(foot && y0>.21) continue;
      const y1=source.getY(tri.getX(t+1)),y2=source.getY(tri.getX(t+2));
      const item={foot,t};
      for(let h=bin(Math.min(y0,y1,y2));h<=bin(Math.max(y0,y1,y2));h++) {
        if(!slices.has(h)) slices.set(h,[]);
        slices.get(h)!.push(item);
      }
    }
  }
  const ray=new Ray(),face=new Triangle(),hit=new Vector3();
  const result:Contact[]=[];
  rep.forEach((id,index)=>{
    const y=vertices[id]!.y;
    const blend=1-smooth(y,.795,.859);
    if(!blend) return;
    // Follow the taper above the malleoli instead of the original
    // open trouser cuff. Keep the lower rim over the exposed ankle.
    const q=chart[id]!;
    const hem=.109+.31*(y-.084)-.007*smooth(q.z,.003,.055);
    const h=y>.16 ? q.y : Math.max(q.y,hem);
    const offset=.151-.1*(h-.513)-.03*bell((h-.687)/.159)+.009*bell((h-.34)/.109);
    const depth=.047-.052*Math.abs(h-.51)+.006*bell((h-.67)/.087)-.022*bell((h-.342)/.111);
    ray.origin.set(Math.sign(q.x)*offset,h,depth);
    ray.direction.set(q.x-ray.origin.x,0,q.z-depth).normalize();
    const weight=new Vector3(),normal=new Vector3();
    let hitFoot=false,first=-1,min=Infinity;
    for(const {t:k,foot} of slices.get(bin(h))??[]) {
      const g=foot ? skin : body;
      const source=g.getAttribute("position"),tri=g.index!;
      face.a.fromBufferAttribute(source,tri.getX(k));
      face.b.fromBufferAttribute(source,tri.getX(k+1));
      face.c.fromBufferAttribute(source,tri.getX(k+2));
      if(!ray.intersectTriangle(face.a,face.b,face.c,false,hit)) continue;
      const d=ray.origin.distanceToSquared(hit);
      if(d>=min) continue;
      first=k;
      hitFoot=foot;
      min=d;
      face.getBarycoord(hit,weight);
      face.getNormal(normal);
      if(normal.dot(ray.direction)<0) normal.negate();
      normal.lerp(ray.direction,.65-.57*smooth(q.z,.005,.054)*(1-smooth(y,.10,.15))).normalize();
    }
    const tri=(hitFoot ? skin : body).index!;
    if(first>=0) result.push({foot:hitFoot,id:index,i:tri.getX(first),j:tri.getX(first+1),k:tri.getX(first+2),weight,normal,blend});
  });
  return result;
}

// Copy the interpolation of the contacting skin triangles into the
// base garment before subdivision. The ankle then follows plantar
// flexion continuously without dragging the back hem through the heel.
function ankleWeights(suit:BufferGeometry,body:BufferGeometry,skin:BufferGeometry,samples:Contact[]) {
  const ids=suit.getAttribute("skinIndex"),weights=suit.getAttribute("skinWeight"),pos=suit.getAttribute("position");
  for(const {foot,id,i,j,k,weight} of samples) {
    const h=pos.getY(id);
    if(h>.202) continue;
    const blend=smooth(h,.151,.202);
    const g=foot ? skin : body;
    const joints=g.getAttribute("skinIndex"),values=g.getAttribute("skinWeight");
    const influence=new Map<number,number>();
    for(let c=0;c<4;c++) {
      const bone=ids.getComponent(id,c);
      influence.set(bone,(influence.get(bone)??0)+blend*weights.getComponent(id,c));
      for(const [v,f] of [[i,weight.x],[j,weight.y],[k,weight.z]] as const) {
        const joint=joints.getComponent(v,c);
        influence.set(joint,(influence.get(joint)??0)+(1-blend)*f*values.getComponent(v,c));
      }
    }
    const ranked=[...influence].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=ranked.reduce((sum,r)=>sum+r[1],0);
    for(let c=0;c<4;c++) {
      ids.setComponent(id,c,ranked[c]?.[0]??0);
      weights.setComponent(id,c,(ranked[c]?.[1]??0)/total);
    }
  }
}

export function leggingFit(training:object,suit:BufferGeometry,body:BufferGeometry,skin:BufferGeometry) {
  if(!contacts.has(training)) contacts.set(training,registerLeg(suit,body,skin));
  const samples=contacts.get(training)!;
  ankleWeights(suit,body,skin,samples);
  const p=suit.getAttribute("position");
  const a=new Vector3(),b=new Vector3();
  return (profile:Profile)=>{
    if(profile.bottom!==0 && profile.bottom!==1) return;
    const gap=.0032+.0015*fabrics[getFabricIndex(profile,"bottom")]!.loft+[0,-.001,.002,.004][profile.ease]!;
    for(const {foot,id,i,j,k,weight,normal,blend} of samples) {
      const source=(foot ? skin : body).getAttribute("position");
      a.fromBufferAttribute(source,i).multiplyScalar(weight.x)
        .addScaledVector(b.fromBufferAttribute(source,j),weight.y)
        .addScaledVector(b.fromBufferAttribute(source,k),weight.z)
        .addScaledVector(normal,MathUtils.lerp(.004+.0007*profile.sex,gap,smooth(a.y,.113,.203))
          +.0011*bell((a.y-.344)/.107)+.0024*smooth(a.y,.585,.74))
        .lerp(b.fromBufferAttribute(p,id),1-blend);
      p.setXYZ(id,a.x,a.y,a.z);
    }
    p.needsUpdate=true;
  };
}

// Tuck the hem inside the measured collar of a boot or sock. A motion
// that removes footwear must restore the same exposed hem exactly,
// including after scrubbing. Only upload vertices on a visibility change.
export function ankleCuff(g:BufferGeometry,normals:(g:BufferGeometry)=>void) {
  const pos=g.getAttribute("position");
  const rows:{id:number;x:number;z:number;insideX:number;insideZ:number}[]=[];
  let covered=false;
  return {
    fit(p:Profile,shoe?:BufferGeometry) {
      covered=false;
      rows.length=0;
      const boot=bootCut(p.footwear);
      if(!shoe || p.surface || (!boot && (p.footwear<1 || p.footwear>4)) || p.bottom>1)return;
      const last=shoe.getAttribute("position");
      let rim=0;
      for(let i=0;i<last.count;i++) rim=Math.max(rim,last.getY(i));
      // A riding boot can be twice as wide at the upper calf as it
      // is at the ankle. Reconstruct successive levels of each shaft
      // from its own sections. Overlapping bins cover sparse seams.
      const tall=boot && rim>.211;
      // The pile extends beyond the shearling's structural shaft.
      // Reserve its thickness when tucking a wide calf into the boot.
      // Decorative trim enlarges the bound of the flared western boot.
      const shrink=p.footwear===24 ? .368 : p.footwear===38 ? .37 : .39;
      const start=tall ? .116 : rim-.011;
      const count=tall ? Math.ceil((rim-.011-start)/.012) : 0;
      const step=count ? (rim-.011-start)/count : .012;
      const sides=[1,-1].map(side=>{
        const levels=Array.from({length:count+1},()=>({
          lo:Infinity,hi:-Infinity,back:Infinity,front:-Infinity,cx:0,cz:0,rx:0,rz:0,
        }));
        for(let i=0;i<last.count;i++) {
          const x=last.getX(i),z=last.getZ(i),h=last.getY(i);
          if(side*x<0 || h<start-.011)continue;
          const k=(h-start)/step;
          for(let j=Math.max(0,Math.ceil(k-.011/step));j<=Math.min(count,k+.011/step);j++) {
            const row=levels[j]!;
            row.lo=Math.min(row.lo,x);
            row.hi=Math.max(row.hi,x);
            row.back=Math.min(row.back,z);
            row.front=Math.max(row.front,z);
          }
        }
        let valid=0;
        for(let j=0;j<levels.length;j++) {
          const row=levels[j]!;
          row.cx=.5*(row.lo+row.hi);
          row.cz=.5*(row.front+row.back);
          row.rx=shrink*(row.hi-row.lo);
          row.rz=shrink*(row.front-row.back);
          if(row.rx<.01 || row.rz<.01)continue;
          // Bridge a gap between widely spaced rows of a straight boot.
          for(let k=valid;k<j;k++) {
            const from=levels[valid-1]??row;
            const f=(k+1-valid)/(j+1-valid),fill=levels[k]!;
            fill.cx=MathUtils.lerp(from.cx,row.cx,f);
            fill.cz=MathUtils.lerp(from.cz,row.cz,f);
            fill.rx=MathUtils.lerp(from.rx,row.rx,f);
            fill.rz=MathUtils.lerp(from.rz,row.rz,f);
          }
          valid=j+1;
        }
        if(valid)for(let j=valid;j<=count;j++)levels[j]=levels[valid-1]!;
        return levels;
      });
      for(let i=0;i<pos.count;i++) {
        const h=pos.getY(i);
        if(h>rim+.037) continue;
        const x=pos.getX(i),z=pos.getZ(i);
        const levels=sides[x>0 ? 0 : 1]!;
        const u=MathUtils.clamp((h-start)/step,0,count),j=Math.floor(u),r=u-j;
        const a=levels[j]!,b=levels[j+1]??a;
        if(a.rx<.01 || a.rz<.01)continue;
        const cx=MathUtils.lerp(a.cx,b.cx,r),cz=MathUtils.lerp(a.cz,b.cz,r);
        const rx=MathUtils.lerp(a.rx,b.rx,r),rz=MathUtils.lerp(a.rz,b.rz,r);
        const radius=Math.hypot((x-cx)/rx,(z-cz)/rz);
        const scale=MathUtils.lerp((1+radius**8)**(-.125),1,smooth(h,rim-.006,rim+.037));
        // The front ankle crease rotates closer to the sock than the
        // static collar radius predicts during plantar flexion.
        const fold=boot ? 0 : .003*smooth((z-cz)/rz,.18,.82)*
          (1-smooth(h,rim-.032,rim-.008));
        rows.push({id:i,x,z,insideX:cx+scale*(x-cx),insideZ:cz+scale*(z-cz)-fold});
      }
    },
    cover(shod:number) {
      if(!rows.length || covered===(shod>.03)) return;
      covered=shod>.03;
      for(const {id,x,z,insideX,insideZ} of rows) {
        pos.setX(id,covered ? insideX : x);
        pos.setZ(id,covered ? insideZ : z);
      }
      pos.needsUpdate=true;
      normals(g);
    },
  };
}
