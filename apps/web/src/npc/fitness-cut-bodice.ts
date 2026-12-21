import { MathUtils, Vector3, type BufferGeometry, type Skeleton } from "three";
import { torso } from "./fitness-sew-bodice";
import { waistedSet } from "./fitness-patterns";
import type { Envelope } from "./fitness-envelope";
import type { Profile } from "./roster";

const {smoothstep:smooth,lerp,clamp}=MathUtils;
const {abs,max,min,exp}=Math;
const bell=(x:number)=>exp(-x*x);

// A soft corner rolls into the strap on both sides of the portrait
// neckline. The lower front line follows the clavicles. Use the same
// distance on the unstretched pattern for the opening and facing.
export function neckFacing(x:number,y:number,z:number) {
  const front=smooth(z,-.047,.047);
  const side=abs(x)-.104;
  const centre=lerp(1.396,1.349,front)+.014*smooth(abs(x),.008,.123)-y;
  const arc=.057;
  return max(side,centre)+max(0,arc-abs(side-centre))**2/(4*arc);
}

// The dart closes on the form. It is part of the panel, so the seam
// ends move with the waist and cannot come away from the garment.
export function closeDarts(g:BufferGeometry,body:BufferGeometry,skeleton:Skeleton,p:Profile,hem:number,contact:Envelope) {
  const pos=g.getAttribute("position"),tape=g.getAttribute("trimPin");
  const loft=[1,.81,1.23,1.52][p.ease]!;
  const measure=torso(body,skeleton,.83*loft);
  const q=new Vector3(),normal=new Vector3();
  const tucked=waistedSet(p);
  for(let i=0;i<pos.count;i++) {
    q.fromBufferAttribute(pos,i);
    const {x,y,z}=q,side=abs(x);
    const depth=p.neckline ? .08 : neckFacing(x,y,z);
    const strap=1-smooth(depth,.003,.042);
    const front=smooth(z,.053,.098);
    const chest=smooth(y,1.118,1.232)*(1-smooth(y,1.296,1.391));
    const inset=side-(.143+.026*(1-smooth(y,1.26,1.403)));
    const shoulder=smooth(y,1.236,1.311);
    const opening=smooth(-tape.getW(i),.03,.78);
    const sleeve=lerp(-.051,max(.024,inset),opening);
    const seam=lerp(sleeve,inset,shoulder);
    const panel=(1-smooth(seam,-.043,.012))*(1-.87*smooth(side,.134,.197)*smooth(y,1.22,1.307));
    const width=lerp(.068,.083,smooth(y,1.074,1.251));
    const dart=side-width;
    tape.setY(i,seam);
    tape.setZ(i,depth);
    if(!panel || y<.995 || y>1.447 && !strap) continue;
    const band=measure(q);
    if(!band) continue;
    const margin=.0077*loft+.0024*front*chest-.0021*strap;
    const stay=1-smooth(y-hem,.024,.066);
    const join=.00128*bell((y-hem-.031)/.0046);
    const nip=.0014*bell(dart/.0063)*(1-smooth(y,1.176,1.24))*front;
    const amount=(.884+.1*strap)*panel*smooth(y,.995,1.054)*(1-smooth(y,1.363,1.447));
    const facing=tucked ? -.0059*stay : .0063*stay;
    const shift=amount*clamp(band.offset+margin+facing+join-nip,-.029,.019);
    q.x+=band.ux*shift;
    q.z+=band.uz*shift;
    if(strap && y>1.317) {
      const gap=contact(q,normal);
      const seamRoom=.0029+.0014*smooth(depth,.001,.009)+.00068*bell((depth-.007)/.0026);
      if(Number.isFinite(gap)) q.addScaledVector(normal,clamp(seamRoom-gap,-.014,.006)*strap);
    }
    pos.setXYZ(i,q.x,q.y,q.z);
  }
  pos.needsUpdate=true;
}

// Press the gathered edges along their actual seams. The UV cut can
// duplicate one edge several times. Accumulate on the welded surface
// so the sleeves keep their shape on both sides of the split.
export function pressGathers(g:BufferGeometry,weld:ArrayLike<number>) {
  const pin=g.getAttribute("trimPin"),pos=g.getAttribute("position");
  const ix=g.index!.array;
  const active:number[]=[];
  const gain=new Float32Array(pos.count);
  const lap=new Float32Array(4*pos.count);
  for(let i=0;i<pos.count;i++) {
    const band=smooth(pin.getY(i),-.009,.025);
    const press=smooth(pin.getX(i),.021,.052)*(1-smooth(pin.getX(i),.12,.16));
    const amount=band*(.181+.263*press);
    if(!amount) continue;
    active.push(i);
    gain[weld[i]!]=amount;
  }
  const sum=(i:number,j:number,k:number)=>{
    const id=weld[i]!;
    if(!gain[id]) return;
    const at=4*id;
    lap[at]!+=pos.getX(j)+pos.getX(k);
    lap[at+1]!+=pos.getY(j)+pos.getY(k);
    lap[at+2]!+=pos.getZ(j)+pos.getZ(k);
    lap[at+3]!+=2;
  };
  for(let pass=0;pass<3;pass++) {
    lap.fill(0);
    for(let i=0;i<ix.length;i+=3) {
      const a=ix[i]!,b=ix[i+1]!,c=ix[i+2]!;
      sum(a,b,c);sum(b,c,a);sum(c,a,b);
    }
    for(const i of active) {
      const id=weld[i]!,k=4*id,n=lap[k+3]!;
      if(!n) continue;
      const strength=gain[id]!;
      pos.setXYZ(i,lerp(pos.getX(i),lap[k]!/n,strength),lerp(pos.getY(i),lap[k+1]!/n,strength),
        lerp(pos.getZ(i),lap[k+2]!/n,strength));
    }
  }
  pos.needsUpdate=true;
}
// A clipping plane intersects adjacent triangles at unequal
// intervals. Press along the open edge and ease the movement into the
// next courses. Smoothing into the interior alone would pull short
// edge segments unevenly and scallop the neckline.
export function finishOpening(g:BufferGeometry,weld:ArrayLike<number>,contact:Envelope) {
  const pos=g.getAttribute("position"),pin=g.getAttribute("trimPin");
  const ix=g.index!.array,n=pos.count;
  const pairs=new Map<number,number>();
  const active:number[]=[],arcs:number[]=[];
  const mask=new Uint8Array(n),edge=new Uint8Array(n);
  for(let i=0;i<n;i++) {
    if(pos.getY(i)<1.287 || abs(pos.getX(i))>.17 || pin.getZ(i)>.069) continue;
    mask[weld[i]!]=1;
    active.push(i);
  }
  if(!active.length) return;
  for(let j=0;j<ix.length;j++) {
    const a=weld[ix[j]!]!,b=weld[ix[j%3===2 ? j-2 : j+1]!]!;
    if(a===b || !mask[a] || !mask[b]) continue;
    const key=n*min(a,b)+max(a,b);
    if(!pairs.delete(key)) {
      pairs.set(key,a*n+b);
      arcs.push(a,b);
    }
  }
  const left=new Int32Array(n).fill(-1),right=left.slice();
  const rim:number[]=[];
  for(const tag of pairs.values()) {
    const i=Math.floor(tag/n),j=tag-i*n;
    left[j]=i;
    right[i]=j;
    rim.push(i);
    edge[i]=1;
  }
  const work=new Float32Array(n*3),delta=work.slice(),distance=new Float32Array(n).fill(.09);
  const a=new Vector3(),b=new Vector3(),q=new Vector3(),normal=new Vector3();
  for(const i of rim) {
    q.fromBufferAttribute(pos,i).toArray(work,3*i);
    distance[i]=0;
  }
  for(let pass=0;pass<7;pass++) {
    for(const i of rim) {
      if(left[i]===-1 || right[i]===-1) continue;
      q.fromArray(work,3*i);
      a.fromArray(work,3*left[i]!);
      b.fromArray(work,3*right[i]!);
      const da=q.distanceTo(a),db=q.distanceTo(b);
      const u=lerp(.5,da/max(da+db,.00001),.78);
      q.lerp(a.lerp(b,u),.623).toArray(delta,3*i);
    }
    for(const i of rim) if(delta[3*i+1]!>1.25)
      q.fromArray(delta,3*i).toArray(work,3*i);
  }
  for(const i of rim) {
    q.fromArray(work,3*i);
    const gap=contact(q,normal);
    const crest=smooth(q.y,1.391,1.457);
    if(Number.isFinite(gap)) q.addScaledVector(normal,clamp(lerp(.0056,.0026,crest)-gap,-.004,.0048));
    q.sub(a.fromBufferAttribute(pos,i)).clampLength(0,.007).toArray(delta,3*i);
  }
  const count=new Uint8Array(n);
  for(let pass=0;pass<5;pass++) {
    work.fill(0);
    count.fill(0);
    for(let j=0;j<arcs.length;j+=2) {
      const k=arcs[j]!,l=arcs[j+1]!;
      const d=a.fromBufferAttribute(pos,k).distanceTo(b.fromBufferAttribute(pos,l));
      for(let side=0;side<2;side++) {
        const i=side ? l : k,u=side ? k : l;
        if(edge[i]) continue;
        distance[i]=min(distance[i]!,distance[u]!+d);
        count[i]!++;
        for(let v=0;v<3;v++) work[3*i+v]!+=delta[3*u+v]!;
      }
    }
    for(const i of active) {
      const k=weld[i]!;
      if(!count[k]) continue;
      for(let v=0;v<3;v++) delta[3*k+v]=.865*work[3*k+v]!/count[k]!;
    }
  }
  for(const i of active) {
    const k=weld[i]!;
    q.fromBufferAttribute(pos,i).add(a.fromArray(delta,3*k));
    pos.setXYZ(i,q.x,q.y,q.z);
    pin.setZ(i,distance[k]!);
  }
  pos.needsUpdate=true;
}
