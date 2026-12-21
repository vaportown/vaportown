import { crestPressure } from "./fitness-elastic";
import { trapeziusHeight } from "./fitness-trapezius";
import { BufferGeometry, type BufferAttribute, MathUtils, Triangle, Matrix4, Vector3, type Vector4, type Object3D, type SkinnedMesh } from "three";
import { contactPalette } from "./fitness-contact-palette";
import { fittedTop } from "./fitness-underwear";
import { patterns } from "./fitness-patterns";
import type { Profile } from "./roster";

type Travel={sample(point:Vector3,out:Vector3):Vector3};
type Support={elastic?:{value:Vector4};breath:Travel;tissue:{surface:Travel};shoulders:{drive:{value:readonly Vector3[]}}};
type Sheet={
  skin:SkinnedMesh;geometry:BufferGeometry;ids:Set<number>;cache:Map<number,Probe>;
  pose?:ReturnType<typeof contactPalette>;read?:ReturnType<ReturnType<typeof contactPalette>>;
};
type Probe={
  id:number;stamp:number;base:Vector3;point:Vector3;delta:Vector3;
  band?:{axis:Vector3;distance:number;gain:number;strap:BufferAttribute|undefined};
};
type Patch={sheet:Sheet;i:number;j:number;k:number;area?:{
  a:Probe;b:Probe;c:Probe;triangle:Triangle;stamp:number;query:number;
}};
type Site={patch:Patch;s:number;t:number;r:number;stamp:number;delta:Vector3};

const {abs,hypot,atan2,sin,cos,min,max,PI}=Math;
const {clamp,smoothstep}=MathUtils;
const columns=96,rows=83,step=.005,top=1.536,pole=.015,join=.085;
// Tilt the ray upward around the nape and shoulders. A horizontal
// ray can leave the side of the neck and land on a distant shoulder
// at almost the same height, making the fitted arc kink and double back.
export function incline(theta:number) {
  const turn=abs(theta);
  return 1.1*smoothstep(turn,.54,1.48)*(1-smoothstep(turn,1.97,2.95));
}
const pitch=columns/(2*PI);
const cell=(x:number,y:number)=>y*columns+(x+2*columns)%columns;

// Cylindrical at the neck. In front, the rays turn parallel once
// they reach the upper chest so a long chain can fall vertically.
// Each sample retains its supporting triangle for the life of the cut.
export function necklaceSupport(model:Object3D,skin:SkinnedMesh,body:SkinnedMesh,field:Support,p:Profile,relaxed?:BufferAttribute) {
  const sites:Array<Site|undefined>=new Array(columns*rows),sheets:Sheet[]=[];
  const spine=skin.skeleton.bones.findIndex(b=>b.name==="Spine2");
  const frame=new Matrix4(),inverse=new Matrix4(),temp=new Matrix4();
  const sample=new Vector3(),shift=new Vector3();
  const arm=model.getObjectByName("Arm surface") as SkinnedMesh|undefined;
  const upper=model.getObjectByName("Upper garment") as SkinnedMesh|undefined;
  const clothes=!!patterns(p).top;
  const tee=!clothes && !fittedTop(p.top);
  const collar=clothes && [6,7,8,9,11,12,14].includes(p.top) || tee && p.top>=3;
  const seat=collar ? .085 : .071;
  function add(mesh:SkinnedMesh|undefined,layer=false,extra=0,drape?:BufferAttribute) {
    if(!mesh?.isSkinnedMesh || !mesh.geometry.getAttribute("skinWeight")) return;
    // The shirt and zip jacket apply ease before skinning and the
    // moving folds after it. Share their fitted attribute in the palette.
    const source=mesh.geometry;
    const g=drape ? new BufferGeometry().setAttribute("position",drape)
      .setAttribute("skinIndex",source.getAttribute("skinIndex"))
      .setAttribute("skinWeight",source.getAttribute("skinWeight")) : source;
    const position=g.getAttribute("position"),ix=source.index?.array;
    if(!position || !ix) return;
    const sheet:Sheet={skin:mesh,geometry:g,ids:new Set(),cache:new Map()};
    sheets.push(sheet);
    const points=g.getAttribute("cutPosition")??position;
    const n=points.count,u=new Float32Array(n),v=new Float32Array(n),r=new Float32Array(n);
    for(let i=0;i<n;i++) {
      const x=points.getX(i),y=points.getY(i),z=points.getZ(i)-pole;
      if(abs(x)>.174 || y<1.106 || y>(layer ? 1.57 : 1.55)) continue;
      // Exclude the chin, cheeks and folded lower arms.
      if(!layer && y>1.505 && z>.088 || y<1.395 && z<.014 || abs(x)>.139 && y<1.42) continue;
      const turn=atan2(x,min(join,z)),depth=hypot(x,z);
      u[i]=turn*pitch;
      v[i]=(top-y+incline(turn)*(depth-seat))/step;
      r[i]=depth+extra;
    }
    for(let m=0;m<ix.length;m+=3) {
      const i=ix[m]!,j=ix[m+1]!,k=ix[m+2]!;
      if(!r[i] || !r[j] || !r[k]) continue;
      const x=u[i]!,y=v[i]!,dy=v[j]!-y,ey=v[k]!-y;
      let dx=u[j]!-x,ex=u[k]!-x;
      dx-=columns*Math.round(dx/columns);
      ex-=columns*Math.round(ex/columns);
      const d=dx*ey-dy*ex;
      if(abs(d)<1.e-8 || abs(dx)>14 || abs(ex)>14) continue;
      const left=Math.ceil(x+min(0,dx,ex)),right=x+max(0,dx,ex);
      const lo=max(0,Math.ceil(y+min(0,dy,ey))),hi=min(rows-1,y+max(0,dy,ey));
      let patch:Patch|undefined;
      for(let row=lo;row<=hi;row++) for(let col=left;col<=right;col++) {
        const s=((col-x)*ey-(row-y)*ex)/d,t=((row-y)*dx-(col-x)*dy)/d;
        if(s<0 || t<0 || s+t>1) continue;
        const radius=r[i]!+(r[j]!-r[i]!)*s+(r[k]!-r[i]!)*t;
        const bin=cell(col,row);
        if((sites[bin]?.r??0)>=radius) continue;
        patch??={sheet,i,j,k};
        sites[bin]={patch,s,t,r:radius,stamp:0,delta:new Vector3()};
      }
    }
    // A lapel point or the sharp edge of a collar can fall between
    // adjacent rays. Include its tip at the nearest support station.
    const edge=mesh.name==="Collar" ? 1.42 : .53;
    if(layer) for(let i=0;i<n;i++) if(r[i]) {
      const x=u[i]!,y=v[i]!,a=Math.floor(x),b=Math.floor(y);
      let patch:Patch|undefined;
      for(let m=0;m<4;m++) {
        const col=a+(m&1),row=b+(m>>1);
        if(row<0 || row>=rows) continue;
        const bin=cell(col,row);
        const s=sites[bin]?.r??0;
        const d=(col-x)**2+(row-y)**2;
        if(d>edge) continue;
        const outer=r[i]!-.00029-.0025*d;
        if(outer<=s+.003) continue;
        patch??={sheet,i,j:i,k:i};
        sites[bin]={patch,s:0,t:0,r:outer,stamp:0,delta:new Vector3()};
      }
    }
  }
  add(skin);
  add(arm);
  add(body);
  if(clothes) add(upper,true,.0003);
  else if(tee) {
    add(model.getObjectByName("Humanfemale_casualsuit01") as SkinnedMesh,true,.002);
    for(const name of ["Jacket","Collar"]) {
      const piece=model.getObjectByName(name) as SkinnedMesh|undefined;
      if(piece?.visible) add(piece,true,name==="Collar" ? .0012 : .0006,name==="Jacket" ? relaxed : undefined);
    }
  } else for(const name of ["Training top","Training singlet","Tracker vest"]) {
    const piece=model.getObjectByName(name) as SkinnedMesh|undefined;
    if(piece?.visible) add(piece,true,.0007);
  }
  for(const name of ["Cut details","Outer garment","Costume panels"]) {
    const piece=model.getObjectByName(name) as SkinnedMesh|undefined;
    if(piece?.visible) add(piece,true,.00042);
  }
  for(const pt of sites) if(pt) {
    const {sheet,i,j,k}=pt.patch;
    sheet.ids.add(i);sheet.ids.add(j);sheet.ids.add(k);
  }
  for(const sheet of sheets) if(sheet.ids.size)
    sheet.pose=contactPalette(sheet.geometry,sheet.skin,sheet.ids);
  const lookup=sites.slice();
  // Extend open edges only into adjacent bins. This also bridges
  // submillimetre cracks at a turned lapel or the centre placket.
  for(let pass=0;pass<4;pass++) {
    const copy=lookup.slice();
    for(let y=0;y<rows;y++) for(let x=0;x<columns;x++) {
      const id=cell(x,y);
      lookup[id]??=copy[id-columns]??copy[id+columns]??copy[cell(x+1,y)]??copy[cell(x-1,y)];
    }
  }
  let stamp=0;
  function update() {
    const {bones,boneInverses}=skin.skeleton;
    frame.multiplyMatrices(skin.bindMatrixInverse,bones[spine]!.matrixWorld).multiply(boneInverses[spine]!).multiply(skin.bindMatrix);
    inverse.copy(frame).invert();
    temp.copy(inverse).setPosition(0,0,0);
    stamp++;
    for(const sheet of sheets) if(sheet.pose) sheet.read=sheet.pose(sheet.skin);
  }
  // Both the bracketing rays and the pressure pass visit adjacent
  // faces. Skin each distinct corner at most once per pose. Populate
  // only corners reached by the current cut and necklace length.
  function probe(sheet:Sheet,id:number) {
    let slot=sheet.cache.get(id);
    if(!slot) {
      const g=sheet.geometry;
      const base=new Vector3().fromBufferAttribute(g.getAttribute("cutPosition")??g.getAttribute("position"),id);
      slot={id,stamp:-1,base,point:new Vector3(),delta:new Vector3()};
      if(base.y>=1.409 && field.elastic?.value.x) {
        const strap=g.getAttribute("strapSeat") as BufferAttribute|undefined;
        const cut=g.getAttribute("baseCut");
        const normal=g.getAttribute(strap ? "lining" : "normal");
        const gain=strap ? strap.getZ(id) : 1;
        if(gain && normal && (cut || strap)) {
          const distance=strap ? strap.getY(id) : cut!.getX(id);
          if(strap || abs(distance)<.074)
            slot.band={axis:new Vector3().fromBufferAttribute(normal,id),distance,gain,strap};
        }
      }
      sheet.cache.set(id,slot);
    }
    return slot;
  }
  function vertex(sheet:Sheet,slot:Probe) {
    if(slot.stamp===stamp) return;
    slot.stamp=stamp;
    const {id,base,point}=slot;
    sheet.read!(id,point);
    const drift=sheet.skin.geometry.getAttribute("clothDelta");
    if(drift) point.add(shift.fromBufferAttribute(drift,id));
    point.applyMatrix4(inverse);
    if(sheet.skin.name!=="Collar") {
      const lift=field.shoulders.drive.value[Number(base.x<0)]!.x;
      point.y+=trapeziusHeight(abs(base.x),base.y,base.z,lift);
    }
    if(base.z>.028 && base.y<1.451) {
      point.add(field.tissue.surface.sample(base,shift).applyMatrix4(temp));
      point.add(field.breath.sample(base,shift));
    }
    // The upper strap can move in either direction as the arm rises.
    // Compression reaches the facing, return and underlying skin alike.
    if(slot.band && field.elastic) {
      const {axis,distance,gain,strap}=slot.band;
      const pull=field.shoulders.drive.value[Number(base.x<0)]!;
      const pinch=crestPressure(base,distance,field.elastic.value,pull);
      point.addScaledVector(axis,gain*((strap?.getX(id)??0)-pinch));
    }
    slot.delta.subVectors(point,base);
  }
  function positioned(patch:Patch) {
    const {sheet}=patch;
    if(!patch.area) {
      const a=probe(sheet,patch.i),b=probe(sheet,patch.j),c=probe(sheet,patch.k);
      patch.area={a,b,c,triangle:new Triangle(a.point,b.point,c.point),stamp:-1,query:-1};
    }
    const face=patch.area;
    if(face.stamp!==stamp) {
      vertex(sheet,face.a);
      vertex(sheet,face.b);
      vertex(sheet,face.c);
      face.stamp=stamp;
    }
    return face;
  }
  function displace(pt:Site) {
    if(pt.stamp===stamp) return;
    pt.stamp=stamp;
    const {patch,s,t}=pt;
    const {a,b,c}=positioned(patch);
    pt.delta.copy(a.delta).multiplyScalar(1-s-t).addScaledVector(b.delta,s)
      .addScaledVector(c.delta,t).clampLength(0,.08);
  }
  function read(theta:number,h:number,out:Vector3,active=true) {
    const x=theta*pitch,y=clamp((top-h)/step,0,rows-1.001);
    const i=Math.floor(x),j=Math.floor(y),s=x-i,t=y-j;
    let radius=0;
    out.setScalar(0);
    for(let k=0;k<4;k++) {
      const pt=lookup[cell(i+(k&1),j+(k>>1))];
      const w=(k&1 ? s : 1-s)*(k&2 ? t : 1-t);
      radius+=w*(pt?.r??.065);
      if(active && pt) {
        displace(pt);
        out.addScaledVector(pt.delta,w);
      }
    }
    const cs=cos(theta);
    const side=sin(theta)*min(radius,join/max(.001,cs));
    out.x+=side;
    out.z+=pole+(cs<0 ? -1 : 1)*Math.sqrt(max(0,radius*radius-side*side));
    out.y+=h+incline(theta)*(radius-seat);
    return out;
  }
  // Around the nape a small air gap appears against the background.
  // Finish on the posed triangles, including steep shoulders where
  // two adjacent samples lie on different sides of a turned edge.
  const closest=new Vector3(),near=new Vector3();
  let query=0;
  function seatLink(theta:number,h:number,p:Vector3,axis:Vector3,r:number,out:Vector3) {
    const col=Math.round(theta*pitch),row=Math.round((top-h)/step);
    query++;
    let best=.019**2;
    for(let y=row-2;y<=row+2;y++) for(let x=col-2;x<=col+2;x++) {
      const pt=lookup[cell(x,y)];
      if(!pt || pt.patch.area?.query===query) continue;
      const face=positioned(pt.patch);
      face.query=query;
      if(face.a===face.b) near.copy(face.a.point);
      else face.triangle.closestPointToPoint(p,near);
      const d=p.distanceToSquared(near);
      if(d<best) {best=d;closest.copy(near);}
    }
    if(best>=.019**2) return out.setScalar(0);
    out.subVectors(p,closest).normalize();
    const dot=out.dot(axis);
    const clearance=Math.sqrt(best)*(dot<0 ? -1 : 1);
    out.lerp(axis,1-smoothstep(dot,.25,.89)).normalize();
    return out.multiplyScalar(clamp(r-clearance,-.0027,.0037));
  }
  const height=collar ? 1.512 : 1.502;
  // The upper edge of a broad trapezius may sit above the usual
  // shoulder line. Grade both sides before setting the chain length.
  let rise=height;
  for(const side of [-1,1]) for(let i=0;i<5;i++) {
    const h=height+(1.534-height)*i/4;
    const x=abs(read(side*1.57,h,sample,false).x);
    rise=max(rise,h+.001);
    if(x<(collar ? .105 : .087)) break;
  }
  return {read,update,frame,rise,collar,seatLink};
}
