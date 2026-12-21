import { poloFace, poloSlots } from "./fitness-sew-polo";
import { BufferAttribute, type BufferGeometry, Matrix3, Matrix4, type Skeleton, Vector3, Vector4 } from "three";
import { panelContact, seamBinding } from "./fitness-sew-surface";

type Hit=NonNullable<ReturnType<ReturnType<typeof panelContact>>>;
type Points=ReturnType<BufferGeometry["getAttribute"]>;

// The source suit buttons have disconnected fronts, sides and backs.
// Resolve those islands once. Group their centres in millimetres rather
// than assuming an ordering in the atlas or a particular body size.
function fasteners(g:BufferGeometry) {
  const p=g.getAttribute("position"),ix=g.index!.array;
  const links=Uint32Array.from({length:p.count},(_,i)=>i);
  function root(id:number) {
    while(id!==links[id]) {
      links[id]=links[links[id]!]!;
      id=links[id]!;
    }
    return id;
  }
  for(let i=0;i<ix.length;i+=3) {
    const a=root(ix[i]!);
    links[root(ix[i+1]!)]=a;
    links[root(ix[i+2]!)]=a;
  }
  const parts=new Map<number,number[]>();
  for(let i=0;i<p.count;i++) {
    const j=root(i);
    if(!parts.has(j)) parts.set(j,[]);
    parts.get(j)!.push(i);
  }
  const disks:Array<{ids:number[];center:Vector3}>=[];
  const a=new Vector3(),b=new Vector3(),q=new Vector3();
  for(const ids of parts.values()) {
    a.setScalar(Infinity);b.setScalar(-Infinity);
    for(const i of ids) {
      q.fromBufferAttribute(p,i);
      a.min(q);b.max(q);
    }
    if(a.z<.052 || a.y<.89 || b.y>1.252 || b.x>.14 || a.x<-.14 || a.distanceTo(b)>.072) continue;
    const center=a.clone().lerp(b,.5);
    const pair=disks.find(d=>d.center.distanceToSquared(center)<.031**2);
    if(pair) pair.ids.push(...ids);
    else disks.push({center,ids});
  }
  return disks.filter(d=>d.ids.length>=152).slice(0,4);
}

// A hard closure attaches at one point, unlike a sewn patch. Follow a
// small cross on the moving jacket to recover the local tangent plane.
// Give the disc a shank, relieved face, turned rim and bevel. Every
// vertex samples the same skin weights so it stays rigid under pressure.
const profile=[
  [.57,.0038,0],[.68,.00425,-.63],[.782,.0051,-.57],[.91,.00525,.16],
  [.987,.00477,.825],[1,.0034,1],[.95,.00172,.68],[.71,.00146,.05],
] as const;

function point(hit:Hit,p:Points,out:Vector3) {
  const {i,j,k,weights:{x,y,z}}=hit;
  return out.set(p.getX(i)*x+p.getX(j)*y+p.getX(k)*z,
    p.getY(i)*x+p.getY(j)*y+p.getY(k)*z,
    p.getZ(i)*x+p.getZ(j)*y+p.getZ(k)*z);
}

function mounting(p:Points,sample:ReturnType<typeof panelContact>,center:Vector3,size:number) {
  const forward=new Vector3(0,0,1);
  const hit=(x:number,y:number)=>sample(new Vector3(center.x+x*size,center.y+y*size,center.z),forward);
  const at=hit(0,0);
  if(!at) return;
  const left=hit(-1,0),right=hit(1,0),up=hit(0,1),down=hit(0,-1);
  const u=new Vector3(),v=new Vector3(),w=new Vector3(),origin=new Vector3(),a=new Vector3();
  function update() {
    point(at!,p,origin);
    if(left && right) point(right,p,u).sub(point(left,p,a));
    else u.set(1,0,0);
    if(up && down) point(up,p,v).sub(point(down,p,a));
    else v.set(0,1,0);
    if(u.lengthSq()<1.e-8 || v.lengthSq()<1.e-8 || w.crossVectors(u,v).lengthSq()<1.e-12) {
      u.set(1,0,0);
      w.set(0,0,1);
    }
    u.normalize();w.normalize();
    v.crossVectors(w,u);
  }
  return {at,origin,u,v,w,update};
}

function links(ids:number[],segments:number,faces:number[]) {
  const count=profile.length*segments;
  const back=ids[count+1]!,front=ids[count]!;
  for(let i=0;i<segments;i++) {
    const j=(i+1)%segments;
    faces.push(front,ids[i]!,ids[j]!);
    for(let k=0;k<count-segments;k+=segments) {
      faces.push(ids[k+i]!,ids[k+i+segments]!,ids[k+j]!,
        ids[k+j]!,ids[k+i+segments]!,ids[k+j+segments]!);
    }
    faces.push(back,ids[count-segments+j]!,ids[count-segments+i]!);
  }
}

export { profile as buttonProfile, point as buttonPoint, mounting as buttonMount, links as buttonFaces };

// The dress shirts have buttons printed in their diffuse map. Fit
// real closures along the overlapping fronts. Stop at the open V, so
// resizing a collar cannot leave a button suspended over the throat.
function shirtSlots(g:BufferGeometry,id:number) {
  const p=g.getAttribute("position"),cut=g.getAttribute("panelCut");
  const tag=(i:number)=>Math.round(cut.getW(i));
  const forward=new Vector3(0,0,1),at=new Vector3();
  const disks:Array<{ids:number[];center:Vector3}>=[];
  const size=profile.length*16+2;
  let first=p.count;
  function reserve(center:Vector3,ids:number[]=[]) {
    while(ids.length<size) ids.push(first++);
    disks.push({ids,center});
  }
  if(id===9) poloSlots(g,reserve);
  else {
    const sample=panelContact(g,p,.885,1.423,.089,id===4 ? i=>tag(i)===5 : undefined);
    for(let i=0;i<(id===7 ? 6 : 7);i++) {
      const y=id===4 ? .963+.064*i : id===6 ? .966+.062*i : 1.059+.052*i;
      const hit=sample(at.set(.001,y,id===4 ? .218 : .2),forward);
      if(hit && hit.point.z>.061) reserve(hit.point);
    }
  }
  if(id===4) {
    // The four patch flaps are centred in their individual cut
    // coordinates. Find the closest triangle to the intended snap
    // and sample inside it to avoid an ambiguous shared edge.
    const ix=g.index!,nearest=[Infinity,Infinity,Infinity,Infinity],centers:Vector3[]=[];
    for(let j=0;j<ix.count;j+=3) {
      const i=ix.getX(j);
      if(tag(i)!==6) continue;
      const slot=Number(p.getX(i)>0)+2*Number(p.getY(i)>1.124);
      let x=0,y=0;
      for(let k=0;k<3;k++) {
        x+=cut.getX(ix.getX(j+k));
        y+=cut.getY(ix.getX(j+k));
      }
      const d=x*x+y*y;
      if(d>=nearest[slot]!) continue;
      nearest[slot]=d;
      const center=new Vector3();
      for(let k=0;k<3;k++) center.add(at.fromBufferAttribute(p,ix.getX(j+k)));
      centers[slot]=center.divideScalar(3);
    }
    for(const center of centers) if(center) reserve(center);
  }
  if(!disks.length) return disks;
  for(const name of Object.keys(g.attributes)) {
    const attr=g.getAttribute(name) as BufferAttribute;
    const ArrayType=attr.array.constructor as {new(length:number):typeof attr.array};
    const array=new ArrayType(first*attr.itemSize);
    array.set(attr.array);
    g.setAttribute(name,new BufferAttribute(array,attr.itemSize,attr.normalized).setUsage(attr.usage));
  }
  return disks;
}

// Reuse the slots of the detached source buttons. This keeps a complete
// jacket in one draw call, including when several people are on screen.
export function sewButtons(g:BufferGeometry,shadows:Vector4[],radius:number,skeleton:Skeleton,shirt=0) {
  const disks=shirt ? shirtSlots(g,shirt) : fasteners(g);
  if(!disks.length) return;
  const p=g.getAttribute("position"),n=g.getAttribute("normal"),rest=g.getAttribute("cutPosition");
  const chart=g.getAttribute("panelCut");
  const before=g.index!.array,buttons=new Uint8Array(p.count);
  for(const d of disks) for(const id of d.ids) buttons[id]=1;
  const faces:number[]=[];
  for(let i=0;i<before.length;i+=3) if(!buttons[before[i]!]) faces.push(before[i]!,before[i+1]!,before[i+2]!);
  g.setIndex(faces);
  const field=shirt===4;
  const tabs=field ? panelContact(g,p,.94,1.397,.302,i=>Math.round(chart.getW(i))===6) : undefined;
  const sample=shirt===9 ? poloFace(g) : shirt ? panelContact(g,p,.885,1.423,.089,field ? i=>Math.round(chart.getW(i))===5 : undefined)
    : panelContact(g,p,.813,1.313,.204);
  const stitch=seamBinding(g,g);
  const pins:Array<()=>void>=[];
  const q=new Vector3(),s=new Vector3();
  const bones=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const {bones:rig,boneInverses}=skeleton,hip=rig.findIndex(b=>b.name==="Hips");
  const frame=new Matrix4(),pose=new Matrix4(),blend=new Matrix3(),axes=new Matrix3();
  function compensate(index:number,u:Vector3,v:Vector3,w:Vector3) {
    // Averaging two rotations shortens a vector. Remove that strain
    // only within each rigid disc, keeping its shank pinned to the
    // elastic panel and preserving the actor's overall scale.
    blend.elements.fill(0);
    for(let i=0;i<4;i++) {
      const b=bones.getComponent(index,i),load=weights.getComponent(index,i);
      if(!load) continue;
      pose.multiplyMatrices(frame,rig[b]!.matrixWorld).multiply(boneInverses[b]!);
      axes.setFromMatrix4(pose);
      for(let j=0;j<9;j++) blend.elements[j]=blend.elements[j]!+axes.elements[j]!*load;
    }
    if(blend.determinant()<.42) return;
    u.applyMatrix3(blend).normalize();
    v.applyMatrix3(blend);
    w.crossVectors(u,v).normalize();
    v.crossVectors(w,u);
    blend.invert();
    u.applyMatrix3(blend);v.applyMatrix3(blend);w.applyMatrix3(blend);
  }
  for(const {ids,center} of disks) {
    const snap=field && Math.abs(center.x)>.044;
    const size=snap ? .00665 : radius;
    const pin=mounting(p,snap ? tabs! : sample,center,size);
    if(!pin) {
      // Some edits put the centre outside the facing. Preserve that
      // button as authored rather than leaving an empty hole.
      for(const id of ids) buttons[id]=2;
      continue;
    }
    const {origin,u,v,w,at}=pin;
    const thickness=snap ? .78 : shirt ? .595 : 1;
    const segments=Math.min(36,Math.floor((ids.length-2)/profile.length));
    const count=segments*profile.length;
    if(!snap) shadows[pins.length]!.set(at.point.x,at.point.y,at.point.z,size);
    links(ids,segments,faces);
    const xy=new Float32Array(segments*2);
    for(let i=0;i<segments;i++) {
      xy[i*2]=Math.cos(i*Math.PI*2/segments);
      xy[i*2+1]=Math.sin(i*Math.PI*2/segments);
    }
    for(const name of ["proximity","segmentOffset"]) {
      const attribute=g.getAttribute(name);
      if(!attribute) continue;
      point(at,attribute,q);
      for(const id of ids) attribute.setXYZ(id,q.x,q.y,q.z);
    }
    for(let k=0;k<ids.length;k++) {
      const id=ids[k]!,r=k<count ? profile[Math.floor(k/segments)]![0] : 0;
      chart.setXYZ(id,xy[(k%segments)*2]!*r,xy[(k%segments)*2+1]!*r,snap ? -2 : -1);
      if(shirt) {
        if(shirt===9) chart.setW(id,0);
        const uv=g.getAttribute("uv");
        uv.setXY(id,uv.getX(at.i),uv.getY(at.i));
      }
      stitch.transfer(at);
      stitch.write(id);
    }
    function update(posed=true) {
      pin!.update();
      if(posed) compensate(ids[0]!,u,v,w);
      for(let k=0;k<count+2;k++) {
        const id=ids[k]!;
        const middle=k===count;
        const index=Math.floor(k/segments);
        const relief=k<count ? profile[index]![1] : middle ? .00381 : .00045;
        const slope=k<count ? profile[index]![2] : 0;
        const normal=(index<6 || middle ? 1 : -1)*Math.sqrt(1-slope*slope);
        const x=xy[k%segments*2]!,y=xy[k%segments*2+1]!;
        s.copy(u).multiplyScalar(x*slope).addScaledVector(v,y*slope).addScaledVector(w,normal);
        q.copy(origin).addScaledVector(u,size*chart.getX(id)).addScaledVector(v,size*chart.getY(id)).addScaledVector(w,relief*thickness);
        p.setXYZ(id,q.x,q.y,q.z);
        s.normalize();
        n.setXYZ(id,s.x,s.y,s.z);
      }
    }
    update(false);
    pins.push(update);
    for(let k=0;k<ids.length;k++) {
      const id=ids[k]!;
      if(k>=count+2) p.setXYZ(id,origin.x,origin.y,origin.z);
      rest.setXYZ(id,p.getX(id),p.getY(id),p.getZ(id));
    }
  }
  for(let i=0;i<before.length;i+=3) if(buttons[before[i]!]===2)
    faces.push(before[i]!,before[i+1]!,before[i+2]!);
  g.setIndex(faces);
  stitch.update();
  return ()=>{
    frame.multiplyMatrices(rig[hip]!.matrixWorld,boneInverses[hip]!).invert();
    for(const update of pins) update();
    p.needsUpdate=n.needsUpdate=true;
  };
}

// Buttonholes shade the facing beneath the disc. Use fitted coordinates
// for this contact so it follows the fabric rather than the camera.
export const closureFinish=`
  bool button=materialPanel.z<-.5;
  if(button) {
    vec2 q=materialPanel.xy;
    float r=length(q);
    float aa=max(.017,min(.18,fwidth(r)*.65));
    float pin=length(abs(q)-vec2(.154));
    float holes=1.-smoothstep(.086-aa,.108+aa,pin);
    float stitches=1.-smoothstep(.023-aa*.33,.057+aa*.33,
      length(vec2(abs(q.x)-.154,max(0.,abs(q.y)-.161))));
    float veins=.5+.5*sin(q.x*15.+sin(q.y*4.+q.x)*2.);
    vec3 horn=mix(vec3(.012,.010,.012),vec3(.077,.043,.025),veins*veins);
    horn*=.86+.25*smoothstep(.54,.78,r);
    vec3 yarn=vec3(.14,.111,.083);
    if(abs(tailoring.z)>.25) {
      horn=vec3(.764,.748,.686)*(.83+.19*veins+.11*smoothstep(.58,.91,r));
      yarn=vec3(.43,.412,.356);
    }
    diffuseColor=vec4(mix(horn*(1.-.94*holes),yarn,stitches),1.);
    wrinkle=-holes*.00074+stitches*.00052;
    if(materialPanel.z< -1.5) {
      float rim=1.-smoothstep(.021,.043+aa,abs(r-.729));
      float face=1.-smoothstep(.4,.91,r);
      vec3 bronze=mix(vec3(.113,.098,.075),vec3(.24,.212,.18),face);
      diffuseColor.rgb=bronze*(1.-.73*rim+.034*veins);
      wrinkle=.000416*face-.00024*rim;
    }
    bump=0.;
  } else if(buttons[0].w>0. && clothRest.z>.07 && abs(clothRest.x)<.17 && clothRest.y<(tailoring.z==.375 ? 1.488 : 1.384)) {
    for(int i=0;i<7;i++) {
      vec3 d=clothRest-buttons[i].xyz;
      float r=buttons[i].w;
      float gap=length(d.xy+vec2(.0002,.0016));
      float hole=length(vec2(max(0.,abs(d.x)-r),d.y));
      float contact=(1.-smoothstep(.38*r,1.48*r+.0001,gap))*(1.-smoothstep(.007,.024,abs(d.z)));
      float line=(1.-smoothstep(.00052,.0018,hole))*step(.001,r)*(1.-smoothstep(.008,.024,abs(d.z)));
      diffuseColor.rgb*=1.-.52*contact-.21*line;
      wrinkle-=.0017*contact+.00032*line;
    }
  }
`;
