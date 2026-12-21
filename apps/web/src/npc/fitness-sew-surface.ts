import {
  type BufferGeometry, Float32BufferAttribute, Ray, Triangle, Uint16BufferAttribute, Vector3,
} from "three";

type Position=ReturnType<BufferGeometry["getAttribute"]>;
type Hit={i:number;j:number;k:number;weights:Vector3;point:Vector3};

// Ray contact against the edited shirt in bind space. The barycentric
// coordinates transfer the same three skinning samples to a sewn detail.
export function panelContact(geometry:BufferGeometry,position:Position,low:number,high:number,width:number,include?:(i:number)=>boolean) {
  const faces=geometry.index!;
  const points:Vector3[]=[];
  const all:number[]=[];
  const rows=Array.from({length:32},()=>[] as number[]);
  const slice=(y:number)=>Math.max(0,Math.min(31,Math.floor((y-low)*32/(high-low))));
  for(let i=0;i<position.count;i++) if(position.getY(i)>low && position.getY(i)<high && Math.abs(position.getX(i))<width && (!include || include(i)))
    points[i]=new Vector3().fromBufferAttribute(position,i);
  for(let n=0;n<faces.count;n+=3) {
    const i=faces.getX(n),j=faces.getX(n+1),k=faces.getX(n+2);
    const a=points[i],b=points[j],c=points[k];
    if(!a || !b || !c) continue;
    all.push(i,j,k);
    // Horizontal fitting rays never leave the cross-section at
    // their starting height. Keep triangle order within each slab
    // so a shared edge chooses the same anchor as the full mesh.
    const first=slice(Math.min(a.y,b.y,c.y)-1e-8);
    const last=slice(Math.max(a.y,b.y,c.y)+1e-8);
    for(let r=first;r<=last;r++) rows[r]!.push(i,j,k);
  }
  const ray=new Ray(),q=new Vector3();
  return (p:Vector3,normal:Vector3) => {
    ray.origin.copy(p).addScaledVector(normal,.12);
    ray.direction.copy(normal).negate();
    const triangles=normal.y===0 ? (rows[slice(p.y)]??all) : all;
    let nearest=.25,hit:Hit|undefined;
    for(let n=0;n<triangles.length;n+=3) {
      const i=triangles[n]!,j=triangles[n+1]!,k=triangles[n+2]!;
      const a=points[i]!,b=points[j]!,c=points[k]!;
      if(!ray.intersectTriangle(a,b,c,false,q)) continue;
      const d=q.distanceTo(ray.origin);
      if(d>=nearest) continue;
      const weights=Triangle.getBarycoord(q,a,b,c,new Vector3());
      if(weights) {
        nearest=d;
        hit={i,j,k,weights,point:q.clone()};
      }
    }
    return hit;
  };
}

export function seamBinding(target:BufferGeometry,source:BufferGeometry) {
  const ids=source.getAttribute("skinIndex"),coefficients=source.getAttribute("skinWeight");
  const n=target.getAttribute("position").count;
  const bones=source===target ? ids : new Uint16BufferAttribute(new Uint16Array(4*n),4);
  const weights=source===target ? coefficients : new Float32BufferAttribute(new Float32Array(4*n),4);
  if(source!==target) {
    target.setAttribute("skinIndex",bones);
    target.setAttribute("skinWeight",weights);
  }
  const row=new Map<number,number>();
  function bone(i:number,w:number) {
    if(w>0) row.set(i,(row.get(i)??0)+w);
  }
  function anchor(i:number,w:number) {
    for(let k=0;k<4;k++) bone(ids.getComponent(i,k),coefficients.getComponent(i,k)*w);
  }
  function transfer(hit:Hit,w=1) {
    anchor(hit.i,w*hit.weights.x);
    anchor(hit.j,w*hit.weights.y);
    anchor(hit.k,w*hit.weights.z);
  }
  function write(index:number) {
    const best=Array.from(row).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const sum=best.reduce((s,p)=>s+p[1],0);
    for(let k=0;k<4;k++) {
      bones.setComponent(index,k,best[k]?.[0]??0);
      weights.setComponent(index,k,best[k] ? best[k]![1]/sum : 0);
    }
    row.clear();
  }
  function update() {weights.needsUpdate=bones.needsUpdate=true;}
  return {anchor,transfer,bone,write,update};
}

// Collect just the open edges above the shoulders. Weld UV duplicates,
// otherwise a texture boundary on the back can masquerade as a neckline.
export function neckline(geometry:BufferGeometry) {
  const p=geometry.getAttribute("position"),ix=geometry.index!;
  const rep=new Map<string,number>();
  const unique=new Uint32Array(p.count);
  for(let i=0;i<p.count;i++) if(p.getY(i)>1.37 && Math.abs(p.getX(i))<.15) {
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e5)).join(",");
    if(!rep.has(key)) rep.set(key,i);
    unique[i]=rep.get(key)!+1;
  }
  const count=new Map<number,number>();
  for(let i=0;i<ix.count;i+=3) for(let j=0;j<3;j++) {
    const a=unique[ix.getX(i+j)]!-1,b=unique[ix.getX(i+(j+1)%3)]!-1;
    if(a<0 || b<0) continue;
    const key=Math.min(a,b)*p.count+Math.max(a,b);
    count.set(key,(count.get(key)??0)+1);
  }
  const rim=new Set<number>();
  for(const [key,n] of count) if(n===1) {
    rim.add(Math.floor(key/p.count));
    rim.add(key%p.count);
  }
  const angle=(i:number)=>Math.atan2(p.getX(i),p.getZ(i)-.03);
  const sorted=Array.from(rim).sort((a,b)=>angle(a)-angle(b));
  const start=sorted.reduce((a,b)=>Math.abs(angle(a))<Math.abs(angle(b)) ? a : b);
  const first=sorted.indexOf(start);
  return sorted.slice(first).concat(sorted.slice(0,first));
}
