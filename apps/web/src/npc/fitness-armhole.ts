import { MathUtils, Vector3, type BufferGeometry, type Skeleton } from "three";
import type { Pattern } from "./fitness-patterns";

const smooth=MathUtils.smoothstep;

// Bound the change of shoulder rotation per metre along the fabric.
// Adjacent cloth vertices may have attachments on opposite sides of
// a fold in the reference pose. Relax along the connected panel so
// a raised sleeve cannot take a nearby chest pocket along with it.
export function armhole(g:BufferGeometry,skeleton:Skeleton,pattern:Pattern) {
  if(!["jacket","tee","shirt"].includes(pattern.cut)) return;
  const p=g.getAttribute("position"),index=g.getAttribute("skinIndex"),loads=g.getAttribute("skinWeight");
  const find=(name:string)=>skeleton.bones.findIndex(b=>b.name===name);
  const slots=["Left","Right"].map(side=>[find("Spine2"),find(side+"Shoulder"),find(side+"Arm")]);
  const weld=new Map<string,number>();
  const rep=new Int32Array(p.count).fill(-1);
  const rows=[];
  const points:Vector3[]=[],fan:Set<number>[]=[];
  const field:Vector3[]=[],fixed:Vector3[]=[];
  const freedom:number[]=[];
  for(let i=0;i<p.count;i++) {
    const x=Math.abs(p.getX(i)),y=p.getY(i);
    if(x<.071 || x>.375 || y<1.12 || y>1.515) continue;
    const bones=slots[Number(p.getX(i)<0)]!;
    const u=(x-.181)*.67-(y-1.398)*.742;
    const gain=smooth(x,.076,.131)*smooth(y,1.135,1.227)*(1-smooth(y,1.422,1.51))
      *(1-smooth(u,.161,.232))*(1-smooth(x,.302,.37));
    let extra=0,other=0;
    const v=new Vector3();
    for(let k=0;k<4;k++) {
      const b=index.getComponent(i,k),w=loads.getComponent(i,k);
      const j=bones.indexOf(b);
      if(j>=0) v.setComponent(j,v.getComponent(j)+w);
      else if(w && !extra) {extra=w;other=b;}
      else if(w) {extra=1;break;}
    }
    if(extra>.99) continue;
    const key=[p.getX(i),y,p.getZ(i)].map(q=>Math.round(q*1e5)).join("/");
    const row=weld.get(key)??field.length;
    if(row===field.length) {
      weld.set(key,row);
      points.push(new Vector3().fromBufferAttribute(p,i));
      fan.push(new Set());
      field.push(v.divideScalar(1-extra));
      fixed.push(v.clone());
      freedom.push(gain*smooth(1-extra,0,.85));
    }
    rep[i]=row;
    rows.push({i,row,bones,other,extra});
  }
  const short=pattern.cut==="tee";
  const slope=short ? 8.6 : 6.2;
  const links:number[]=[];
  const ix=g.index!.array;
  const a=new Vector3(),b=new Vector3();
  for(let i=0;i<ix.length;i++) {
    const j=ix[i]!,k=ix[i-i%3+(i+1)%3]!;
    const s=rep[j]!,t=rep[k]!;
    if(s<0 || t<0 || s===t) continue;
    const d=a.fromBufferAttribute(p,j).distanceTo(b.fromBufferAttribute(p,k));
    fan[s]!.add(t);
    fan[t]!.add(s);
    links.push(s,t,(.004+slope*d)**2);
  }
  // The two panels meet in a deep fold below the sleeve. If every
  // incident edge leaves an isolated tip in the same direction, bring
  // the tip towards the ring. Keep ordinary creases and hems intact.
  const relief=new Float32Array(points.length);
  for(const [j,ring] of fan.entries()) {
    const apex=points[j]!;
    if(ring.size<5 || Math.abs(apex.x)>.247 || Math.abs(apex.z-.022)>.093 ||
       apex.y<1.2 || apex.y>1.365) continue;
    a.setScalar(0);
    for(const k of ring) a.add(b.subVectors(points[k]!,apex));
    const depth=a.length()/ring.size;
    a.normalize();
    let gap=Infinity;
    for(const k of ring) gap=Math.min(gap,a.dot(b.subVectors(points[k]!,apex)));
    if(gap>.002) {
      const alpha=smooth(gap,.002,.005);
      apex.addScaledVector(a,Math.min(.014,.86*depth*alpha));
      relief[j]=Math.max(relief[j]!,alpha);
      for(const k of ring) relief[k]=Math.max(relief[k]!,.79*alpha);
    }
  }
  // Diffuse attachment noise over the seam before limiting gradients.
  const sums=field.map(()=>new Vector3()),mass=new Float32Array(field.length);
  for(let pass=0;pass<3;pass++) {
    sums.forEach(v=>v.setScalar(0));
    mass.fill(0);
    for(let i=0;i<links.length;i+=3) {
      const s=links[i]!,t=links[i+1]!,w=1/Math.sqrt(links[i+2]!);
      sums[s]!.addScaledVector(field[t]!,w);
      sums[t]!.addScaledVector(field[s]!,w);
      mass[s]=mass[s]!+w;
      mass[t]=mass[t]!+w;
    }
    for(let j=0;j<field.length;j++) if(mass[j])
      field[j]!.lerp(sums[j]!.divideScalar(mass[j]!),freedom[j]!*.69);
  }
  for(let pass=0;pass<11;pass++) {
    const step=pass%2 ? -3 : 3;
    for(let i=step<0 ? links.length-3 : 0;i>=0 && i<links.length;i+=step) {
      const j=links[i]!,k=links[i+1]!,limit=links[i+2]!;
      const src=field[j]!,dst=field[k]!;
      const d2=src.distanceToSquared(dst);
      if(d2<=limit) continue;
      a.subVectors(dst,src).multiplyScalar(.47*(1-Math.sqrt(limit/d2)));
      src.addScaledVector(a,freedom[j]!);
      dst.addScaledVector(a,-freedom[k]!);
    }
    for(let j=0;j<field.length;j++) {
      const base=fixed[j]!,w=field[j]!;
      const d=base.distanceTo(w);
      if(d) w.lerp(base,Math.max(.022,1-(short ? .17 : .317)*freedom[j]!/d));
    }
  }
  const core=relief.slice();
  for(let j=0;j<core.length;j++) if(core[j]) for(const k of fan[j]!)
    relief[k]=Math.max(relief[k]!,.33*core[j]!);
  const neighbourhood=[...relief.keys()].filter(j=>relief[j]);
  // Let both position and attachment converge in a narrow band. A
  // position-only repair leaves the original point when the arm rises.
  for(let pass=0;pass<4;pass++) {
    for(const values of [points,field]) {
      for(const j of neighbourhood) {
        const mean=sums[j]!.setScalar(0);
        for(const k of fan[j]!) mean.add(values[k]!);
        mean.divideScalar(fan[j]!.size);
      }
      for(const j of neighbourhood)
        values[j]!.lerp(sums[j]!,.75*relief[j]!);
    }
  }
  // Let the lower end of the sleeve follow the arm instead of the
  // spine when the two move apart. Work on the relaxed weights, then
  // keep the same slope bound across the short returned coat seams.
  if(!short) for(let i=0;i<points.length;i++) {
    const v=field[i]!,p=points[i]!;
    if(v.z<=.36) continue;
    const x=Math.abs(p.x),h=.669*(x-.181)-.743*(p.y-1.398);
    const r=.743*(x-.181)+.669*(p.y-1.398);
    const follow=smooth(h,.061,.144)*smooth(x,.16,.223)*smooth(v.z,.36,.72)
      *(1-smooth(Math.hypot(r,p.z-.02),.099,.142))*(1-smooth(h,.174,.226));
    v.z+=(v.x+v.y)*follow;
    v.x*=1-follow;
    v.y*=1-follow;
  }
  if(pattern.panel===4) {
    // A field coat has folded courses shorter than one millimetre
    // meeting long underarm panels. Spread attachment error along
    // connected rows only, preserving the front and back of each fold.
    const crease:number[]=[];
    for(let i=0;i<links.length;i+=3) {
      const j=links[i]!,k=links[i+1]!,v=points[j]!;
      if(Math.abs(v.x)<.114 || Math.abs(v.x)>.326 || Math.abs(v.z-.007)>.141 ||
          v.y<1.192 || v.y>1.406) continue;
      const d=v.distanceTo(points[k]!);
      if(d<.049) crease.push(j,k,Math.min(.128,.00073+4.78*d));
    }
    // Finish on the short links. Enforcing a long edge last can
    // undo the local correction at the turned underarm seam.
    for(let pass=0;pass<31;pass++) {
      const tolerance=pass<22 ? Infinity : .116*.742**(pass-22);
      for(let i=0;i<crease.length;i+=3) {
        const j=crease[i]!,k=crease[i+1]!,limit=crease[i+2]!;
        if(limit>tolerance) continue;
        const src=field[j]!,dst=field[k]!,d=src.distanceToSquared(dst);
        if(d<=limit*limit) continue;
        a.subVectors(dst,src).multiplyScalar(.493*(1-limit/Math.sqrt(d)));
        src.add(a);
        dst.sub(a);
      }
    }
  }
  for(const {i,row,bones,extra,other} of rows) {
    const apex=points[row]!;
    p.setXYZ(i,apex.x,apex.y,apex.z);
    const v=field[row]!,d=(1-extra)/(v.x+v.y+v.z);
    index.setXYZW(i,bones[0]!,bones[1]!,bones[2]!,other);
    loads.setXYZW(i,d*v.x,d*v.y,d*v.z,extra);
  }
  p.needsUpdate=index.needsUpdate=loads.needsUpdate=true;
}
