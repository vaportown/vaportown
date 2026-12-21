import { MathUtils, Triangle, Vector3, type SkinnedMesh } from "three";
import { poloPressure } from "./fitness-sew-polo-pressure";
import { contactPalette } from "./fitness-contact-palette";

const {abs,max,min,floor}=Math;
const {smoothstep:smooth}=MathUtils;
const pitch=.019;
const cell=(x:number,y:number,z:number,step=pitch)=>floor(x/step)+128*(floor(y/step)+128*floor(z/step));
const around:number[]=[];
for(const i of [0,-1,1]) for(const j of [0,-1,1]) for(const k of [0,-1,1])
  around.push(i+128*(j+128*k));

// The sleeve cap and the arm inherit different rotations near the
// shoulder and elbow. A soft garment can also settle through the
// upper arm as gravity turns relative to the cloth. Sample both in
// the same moving frame before restoring the local wearing ease.
export function sleeveContact(mesh:SkinnedMesh,arm:SkinnedMesh,polo=false,gathered=false) {
  const g=mesh.geometry,p=g.getAttribute("position"),cut=g.getAttribute("cutPosition");
  const cuff=gathered ? g.getAttribute("trimPin") : undefined;
  const surface=arm.geometry,skin=surface.getAttribute("position"),ix=surface.index!.array;
  const grid=new Map<number,number[]>();
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),v=new Vector3(),n=new Vector3();
  const q=new Vector3(),delta=new Vector3(),triangle=new Triangle(a,b,c);
  const candidates=new Map<number,number>();
  const garment:number[]=[],gain:number[]=[];
  function sector(x:number,y:number) {
    const u=.669*(x-.181)-.743*(y-1.398);
    const r=.743*(x-.181)+.669*(y-1.398);
    return smooth(x,.188,.228)*smooth(u,-.056,.006)*(1-smooth(u,.255,.327))*smooth(r,-.091,-.042);
  }
  const distance=(x:number)=>((x/pitch-floor(x/pitch))-.5)**2;
  const bias=(i:number)=>distance(cut.getX(i))+distance(cut.getY(i))+distance(cut.getZ(i));
  for(let i=0;i<p.count;i++) {
    const x=cut.getX(i),y=cut.getY(i),z=cut.getZ(i);
    if(abs(x)<(cuff ? .135 : .188) || abs(x)>.461 || y<1.135) continue;
    // A gathered sleeve ends above the elbow. Its inner edge leaves
    // the shoulder sector when the arms reach forward. Follow the cut
    // around the full opening and taper into the loose gathers.
    const band=cuff ? smooth(-cuff.getW(i),.38,.9)*(1-smooth(cuff.getX(i),.055,.113)) : 0;
    const w=max(band,sector(abs(x),y));
    if(!w) continue;
    garment.push(i);
    gain.push(w);
    const k=cell(x,y,z),prior=candidates.get(k);
    if(prior===undefined || bias(i)<bias(prior)) candidates.set(k,i);
  }
  // Use the refined skin after the profile and its elbow weights
  // have been fitted. Keep the supporting triangle at each station.
  for(let j=0;j<ix.length;j+=3) {
    const i=ix[j]!;
    if(abs(skin.getX(i))<.135 || skin.getY(i)<1.084) continue;
    a.fromBufferAttribute(skin,i);
    b.fromBufferAttribute(skin,ix[j+1]!);
    c.fromBufferAttribute(skin,ix[j+2]!);
    q.copy(a).add(b).add(c).multiplyScalar(1/3);
    const radius=max(q.distanceToSquared(a),q.distanceToSquared(b),q.distanceToSquared(c));
    const k=cell(q.x,q.y,q.z,.038);
    let row=grid.get(k);
    if(!row) grid.set(k,row=[]);
    row.push(j,q.x,q.y,q.z,radius);
  }
  const stencil:number[]=[];
  for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++) for(let k=-2;k<=2;k++)
    stencil.push(i+128*(j+128*k));
  const source=new Set<number>(),shirt=new Set<number>();
  const ids:number[]=[],normals:number[]=[],weights:number[]=[],room:number[]=[];
  const index=new Map<number,number>();
  for(const [key,id] of candidates) {
    v.fromBufferAttribute(cut,id);
    let nearest=.028**2,face=-1;
    const center=cell(v.x,v.y,v.z,.038);
    for(const step of around) {
      const list=grid.get(center+step);
      if(!list) continue;
      for(let l=0;l<list.length;l+=5) {
        const x=v.x-list[l+1]!,y=v.y-list[l+2]!,z=v.z-list[l+3]!;
        if(x*x+y*y+z*z>2*(nearest+list[l+4]!)) continue;
        const k=list[l]!;
        a.fromBufferAttribute(skin,ix[k]!);
        b.fromBufferAttribute(skin,ix[k+1]!);
        c.fromBufferAttribute(skin,ix[k+2]!);
        triangle.closestPointToPoint(v,q);
        const d=v.distanceToSquared(q);
        if(d>=nearest) continue;
        nearest=d;
        face=k;
        delta.copy(q);
      }
    }
    if(face<0 || nearest<1.e-11) continue;
    const i=ix[face]!,j=ix[face+1]!,k=ix[face+2]!;
    a.fromBufferAttribute(skin,i);
    b.fromBufferAttribute(skin,j);
    c.fromBufferAttribute(skin,k);
    triangle.getNormal(n);
    v.sub(delta).normalize();
    if(n.dot(v)<.22 || !triangle.getBarycoord(delta,q)) continue;
    shirt.add(id);
    source.add(i);source.add(j);source.add(k);
    index.set(key,ids.length/4);
    ids.push(id,i,j,k);
    const ease=cuff ? smooth(-cuff.getW(id),.48,.9)*(1-smooth(cuff.getX(id),.048,.093)) : 0;
    room.push(.00565+.00326*ease);
    weights.push(q.x,q.y,q.z);
    normals.push(v.x,v.y,v.z);
  }
  const lift=polo ? poloPressure(mesh,arm,shirt,source) : undefined;
  const readSkin=contactPalette(surface,arm,source);
  const readCloth=contactPalette(g,mesh,shirt);
  const start=[0],links:number[]=[],penalty:number[]=[],axis:number[]=[];
  for(const i of garment) {
    a.fromBufferAttribute(cut,i);
    const key=cell(a.x,a.y,a.z);
    n.setScalar(0);
    for(const step of stencil) {
      const j=index.get(key+step);
      if(j===undefined) continue;
      const id=ids[j*4]!,r=a.distanceToSquared(b.fromBufferAttribute(cut,id));
      if(r>.038**2) continue;
      links.push(j);
      penalty.push((cuff ? 8.5 : 12.65)*r);
      n.addScaledVector(v.fromArray(normals,j*3),1/(.00018+r)**2);
    }
    start.push(links.length);
    n.normalize();
    axis.push(n.x,n.y,n.z);
  }
  const pressure=new Float32Array(ids.length/4);
  return ()=>{
    const skinPoint=readSkin(arm),clothPoint=readCloth(mesh);
    // Sliding up the arm changes the supporting section of the
    // biceps. Re-establish radial ease only after this displacement.
    lift?.(skinPoint,clothPoint);
    for(let j=0;j<pressure.length;j++) {
      const k=j*4;
      clothPoint(ids[k]!,v);
      skinPoint(ids[k+1]!,a);skinPoint(ids[k+2]!,b);skinPoint(ids[k+3]!,c);
      triangle.getNormal(n);
      delta.copy(a).multiplyScalar(weights[3*j]!).addScaledVector(b,weights[3*j+1]!).addScaledVector(c,weights[3*j+2]!);
      delta.sub(v);
      const depth=delta.dot(n);
      const t=delta.lengthSq()-depth*depth;
      // Offset the tangent plane for local curvature. A sleeve
      // sliding around a bend should glide over the arc, never
      // inflate against an extrapolated plane far from the arm.
      pressure[j]=min(.017,room[j]!+depth-5.1*t)*(1-smooth(t,.00048,.0022));
    }
    for(let j=0;j<garment.length;j++) {
      const i=garment[j]!;
      let amount=-.001;
      for(let k=start[j]!;k<start[j+1]!;k++)
        amount=max(amount,pressure[links[k]!]!-penalty[k]!);
      if(amount<=-.001) continue;
      amount=(amount>.001 ? amount : 250*(amount+.001)**2)*gain[j]!;
      v.fromBufferAttribute(p,i).addScaledVector(n.fromArray(axis,3*j),amount);
      p.setXYZ(i,v.x,v.y,v.z);
    }
  };
}
