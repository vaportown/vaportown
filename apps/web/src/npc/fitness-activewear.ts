import { thongEdge, braFor, lowerPanel, supportFit, fittedBottom, underwearCut, type Underwear } from "./fitness-underwear";
import { shapeFront, tapeWidths } from "./fitness-sew-underwear";
import { seatWaist } from "./fitness-kinetic-waist";
import { knitMesh, curveKnit } from "./fitness-knit-mesh";
import { bindingDepth } from "./fitness-binding-contact";
import { braHardware } from "./fitness-bra-hardware";
import { strapContact } from "./fitness-strap";
import { turnBinding } from "./fitness-sew-binding";
import { fitJersey } from "./fitness-sew-jersey";
import { envelope } from "./fitness-envelope";
import type { garmentSurface } from "./fitness-surface";
import * as T from "three";
import { collarKey } from "./fitness-garment-key";
import { bodyKey } from "./fitness-physique";
import { patterns, chestHem, trackerTop } from "./fitness-patterns";
import { trackerPocket } from "./fitness-tracker";
import { jointGradients } from "./fitness-joint-light";
import { knit } from "./fitness-fabric-knit";
import { segmentField, segmentSource, type bindContours } from "./fitness-layers";
import type { Training } from "./fitness-body";
import type { Profile } from "./roster";

export { supportFit } from "./fitness-underwear";
const smooth=T.MathUtils.smoothstep;
type Sample={source:number;a:number;b:number;t:number};
type Edge=[number,number];

// The two patterns live in the neutral rig's coordinates. A cut through
// an edge records its barycentric position. Fit and pose can then change
// without the waistband sliding over the abdomen or straps migrating.
function distance(x:number,y:number,z:number,top:boolean,singlet=false,tracker=false) {
  x=Math.abs(x);
  if(!top) {
    const waist=1.042-.014*smooth(x,.018,.162)-.005*smooth(z,.05,.115);
    const hem=.638+.032*(1-smooth(x,.037,.119));
    return Math.min(waist-y,y-hem);
  }
  const front=smooth(z,-.035,.065);
  const rise=smooth(y,1.29,1.456);

  if(tracker) {
    // Leave the abdomen free and carry the pocket between the blades.
    // The shoulder bridges widen toward the rear yoke.
    const width=T.MathUtils.lerp(.054+.014*front,.066,smooth(y,1.363,1.478));
    const neck=Math.hypot(x,Math.min(0,y-1.435)*width/(.037+.048*front))-width;
    const arm=.195-.073*smooth(y,1.206,1.427)-.008*(1-front)*Math.sin(Math.PI*rise);
    const hem=chestHem(x,z,true);
    return Math.min(neck,arm-x,y-hem,1.515-y);
  }
  if(singlet) {
    // Drop armholes lower than the support top. Keep the shoulder
    // bridges broad and cut a shallow, curved hem over the waist.
    const width=T.MathUtils.lerp(.062+.007*front,.064,smooth(y,1.35,1.485));
    const neck=Math.hypot(x,Math.min(0,y-1.432)*width/(.058+.042*front))-width;
    const outer=.226-.103*smooth(y,1.185,1.429)-.012*(1-front)*Math.sin(Math.PI*rise);
    const hem=.975+.014*smooth(x,.032,.151)-.009*(1-front);
    return Math.min(neck,outer-x,y-hem,1.515-y);
  }
  const width=T.MathUtils.lerp(.033+.039*front,.068,smooth(y,1.396,1.463));
  const height=.081-.009*front;
  const neck=Math.hypot(x,Math.min(0,y-1.411)*width/height)-width;
  const outer=.179-.068*smooth(y,1.248,1.414)-.021*(1-front)*Math.sin(Math.PI*rise);
  const under=chestHem(x,z,false);
  return Math.min(neck,outer-x,y-under,1.515-y);
}

type Design={cut:Underwear;male:boolean;overlay?:boolean};
export function cutPanel(sources:T.BufferGeometry[],top:boolean,singlet=false,tracker=false,design?:Design) {
  const {cut,male=false,overlay=false}=design??{};
  const points:T.Vector3[]=[],samples:Sample[]=[],indices:number[]=[],distances:number[]=[];
  const ids=new Map<string,number>();
  const p=new T.Vector3(),q=new T.Vector3();
  sources.forEach((g,source)=>{
    const pos=g.getAttribute("position"),ix=g.index!;
    const narrow=cut?.kind==="contour" || cut?.kind==="rib";
    const boundary=(neckline?:boolean)=>Float32Array.from({length:pos.count},(_,i)=>{
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      if(!cut) return distance(x,y,z,top,singlet,tracker);
      if(overlay && "waist" in cut) return thongEdge(cut,x,y,z);
      return underwearCut(cut,male,x,y,z,neckline);
    });
    // A single shoulder triangle can span the entire width of a narrow
    // strap. Clip against the neck and arm separately so that either
    // boundary may cut the same edge, even with both ends outside.
    const outer=narrow ? boundary(false) : undefined;
    const neck=narrow ? boundary(true) : undefined;
    const d=outer && neck ? outer.map((v,i)=>Math.min(v,neck[i]!)) : boundary();
    // Snap a cut close to a panel vertex. A short edge over the
    // shoulder can collapse twice more when subdividing the strap.
    for(let i=0;i<d.length;i++) {
      if(Math.abs(d[i]!)>=(top && pos.getY(i)>1.371 ? .00122 : .00025)) continue;
      if(outer && neck) {
        if(outer[i]!<neck[i]!) outer[i]=0;
        else neck[i]=0;
      }
      d[i]=0;
    }
    function emit(a:number,b=a,t=a===b ? 0 : d[a]!/(d[a]!-d[b]!)) {
      p.fromBufferAttribute(pos,a).lerp(q.fromBufferAttribute(pos,b),t);
      const key=[p.x,p.y,p.z].map(v=>Math.round(v*1e5)).join(",");
      if(!ids.has(key)) {
        ids.set(key,points.length);
        points.push(p.clone());
        samples.push({source,a,b,t});
        distances.push(a===b ? Math.max(0,d[a]!) : 0);
      }
      return ids.get(key)!;
    }
    const face:number[]=[];
    for(let i=0;i<ix.count;i+=3) {
      if(!narrow && d[ix.getX(i)]!<0 && d[ix.getX(i+1)]!<0 && d[ix.getX(i+2)]!<0) continue;
      face.length=0;
      for(let j=0;j<3;j++) {
        const a=ix.getX(i+j),b=ix.getX(i+(j+1)%3);
        if(d[a]!>=0) face.push(emit(a));
        if(outer && neck) {
          if((outer[a]!<0 && outer[b]!<0) || (neck[a]!<0 && neck[b]!<0)) continue;
          let lo=0,hi=1;
          for(const edge of [neck,outer]) {
            if(edge[a]!<0) lo=Math.max(lo,edge[a]!/(edge[a]!-edge[b]!));
            if(edge[b]!<0) hi=Math.min(hi,edge[a]!/(edge[a]!-edge[b]!));
          }
          if(lo>=hi) continue;
          if(lo>0) face.push(emit(a,b,lo));
          if(hi<1) face.push(emit(a,b,hi));
        } else if((d[a]!>=0)!==(d[b]!>=0)) face.push(emit(a,b));
      }
      for(let j=2;j<face.length;j++) {
        const a=face[0]!,b=face[j-1]!,c=face[j]!;
        if(a!==b && b!==c && c!==a) indices.push(a,b,c);
      }
    }
  });
  const ring=points.map(()=>new Set<number>()),border=new Map<number,Edge>();
  for(let i=0;i<indices.length;i+=3) for(let k=0;k<3;k++) {
    const a=indices[i+k]!,b=indices[i+(k+1)%3]!;
    ring[a]!.add(b);
    ring[b]!.add(a);
    const key=Math.min(a,b)*points.length+Math.max(a,b);
    if(border.has(key)) border.delete(key);
    else border.set(key,[a,b]);
  }
  const edges=[...border.values()];
  return {samples,indices,points,distances,ring,edges,top,singlet,tracker,cut,overlay};
}

type Panel=ReturnType<typeof cutPanel>;
type Field=ReturnType<typeof bindContours>;
type Piece=ReturnType<typeof fittedPanel>;

// Smooth over concavities between contact points. Projection is a
// one-sided obstacle in the normal direction. This keeps fabric in
// tension above a groove, with no artificial stitch at the UV seam.
function relax(panel:Panel,anchors:T.Vector3[],normal:T.Vector3[],clearance:Float32Array,support:number) {
  const count=anchors.length;
  let height=clearance.slice(),out=new Float32Array(count);
  const n=new T.Vector3(),delta=new T.Vector3();
  for(let step=0;step<(panel.top ? 12 : 6);step++) {
    for(let i=0;i<count;i++) {
      const neighbors=panel.ring[i]!;
      const a=anchors[i]!,axis=normal[i]!;
      let sum=0,total=0;
      for(const j of neighbors) {
        delta.subVectors(anchors[j]!,a);
        const weight=1/Math.max(.003,delta.length());
        const gap=delta.addScaledVector(normal[j]!,height[j]!).dot(axis);
        total+=weight;
        sum+=weight*gap;
      }
      const target=clearance[i]!,rim=smooth(panel.distances[i]!,.001,.018);
      const bulge=T.MathUtils.clamp(sum/(total||1)-target,0,.022);
      out[i]=T.MathUtils.lerp(height[i]!,target+bulge*rim*support,.81);
    }
    [height,out]=[out,height];
  }
  for(let i=0;i<count;i++) {
    const point=anchors[i]!;
    n.copy(normal[i]!).multiplyScalar(height[i]!);
    // Contact between the legs limits lateral clearance. Keep vertical
    // clearance across the gusset, even along its line of symmetry.
    if(!panel.top && point.y<.887) {
      const amount=smooth(Math.abs(point.x),.002,.028);
      const compression=(1-amount)*(1-smooth(point.y,.835,.887));
      const close=.2*Math.abs(point.x);
      n.x=T.MathUtils.lerp(n.x,T.MathUtils.clamp(n.x,-close,close),compression);
      n.y*=1-.38*compression;
      n.z*=1-.48*compression;
    }
    point.add(n);
  }
}

// When a tightly spaced pair of vertices lies over a hollow, even a
// small change of normal can collapse a whole course of knit. Limit
// compression in the tangent plane of the underlying triangle. Project
// the three vertices together, keeping the centroid of the patch fixed.
function preserveArea(triangles:number[],reference:T.Vector3[],points:T.Vector3[]) {
  const n=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),w=new T.Vector3();
  for(let pass=0;pass<4;pass++) {
    let changed=0;
    for(let i=0;i<triangles.length;i+=3) {
      const a=triangles[i]!,b=triangles[i+1]!,c=triangles[i+2]!;
      const r=reference[a]!;
      n.subVectors(reference[b]!,r).cross(v.subVectors(reference[c]!,r));
      const p=points[a]!,q=points[b]!,s=points[c]!;
      u.subVectors(q,p);
      v.subVectors(s,p);
      const deficit=.38*n.lengthSq()-w.crossVectors(u,v).dot(n);
      if(deficit<=0) continue;
      // The gradient of signed area at a vertex is perpendicular to
      // its opposite edge. The three gradients sum to zero.
      w.subVectors(q,s).cross(n);
      u.cross(n).negate();
      v.cross(n);
      const step=deficit/Math.max(1.e-26,u.lengthSq()+v.lengthSq()+w.lengthSq());
      p.addScaledVector(w,step);
      q.addScaledVector(v,step);
      s.addScaledVector(u,step);
      if(deficit>.0001*n.lengthSq()) changed++;
    }
    if(!changed) break;
  }
}

function fittedPanel(panel:Panel,sources:T.SkinnedMesh[],field:Field,color:T.Color,atlas:{value:number}) {
  const {top,samples}=panel;
  const fabric=knitMesh(panel);
  const {points,indices,distances,edges,splits}=fabric;
  const torso=sources[0]!;
  const geometry=new T.BufferGeometry();
  const faces=indices.slice();
  const tape=turnBinding(edges,points.length,faces);
  geometry.setIndex(faces);
  const count=points.length+tape.copies.length;
  const attribute=(name:string,size:number)=>{
    const a=new T.BufferAttribute(new Float32Array(count*size),size);
    geometry.setAttribute(name,a);
    return a;
  };
  const chart=attribute("knitCut",4),uv=attribute("uv",2);
  const pos=attribute("position",3),pattern=attribute("pattern",4),proximity=attribute("proximity",3);
  const joints=new T.Uint16BufferAttribute(new Uint16Array(count*4),4),weights=attribute("skinWeight",4);
  geometry.setAttribute("skinIndex",joints);
  const g=sources.map(s=>s.geometry);
  const pressed=bindingDepth(panel,fabric,g);
  const measure=panel.cut && tapeWidths(panel.cut,fabric,panel.overlay);
  const widths=measure && attribute("tapeWidth",2);
  const anchor=points.map(()=>new T.Vector3()),normal=points.map(()=>new T.Vector3());
  const clearance=new Float32Array(points.length),turn=clearance.slice();
  const reference=points.map(()=>new T.Vector3());
  const controls=anchor.slice(0,samples.length);
  const jointsAt=g.map(segmentSource),local=segmentSource(geometry);
  const list=points.map((_,i)=>i).concat(tape.copies);
  list.forEach((id,i)=>{
    const p=points[id]!;
    pattern.setXYZW(i,p.x,p.y,p.z,i>=points.length ? -.001 : distances[id]!);
    if(i>=points.length) {
      joints.copyAt(i,joints,id);
      weights.copyAt(i,weights,id);
      proximity.copyAt(i,proximity,id);
      return;
    }
    // Child vertices inherit skinning in joint space. Bone slots need
    // not have the same order on opposite sides of a joint.
    const sample=samples[id],pair=splits[id-samples.length];
    const a=sample ? sample.a : pair![0],b=sample ? sample.b : pair![1];
    const t=sample ? sample.t : .5;
    const base=sample ? g[sample.source]! : geometry;
    const {joint,ratio}=sample ? jointsAt[sample.source]! : local;
    if(a===b) for(let k=0;k<4;k++) {
      joints.setComponent(i,k,joint(a,k));
      weights.setComponent(i,k,ratio(a,k));
    } else {
      const influence=new Map<number,number>();
      for(const v of [a,b]) for(let k=0;k<4;k++) {
        const key=joint(v,k);
        influence.set(key,(influence.get(key)??0)+ratio(v,k)*(v===a ? 1-t : t));
      }
      const sorted=Array.from(influence).sort((a,b)=>b[1]-a[1]).slice(0,4);
      const total=sorted.reduce((s,x)=>s+x[1],0);
      sorted.forEach(([key,value],k)=>{
        joints.setComponent(i,k,key);
        weights.setComponent(i,k,value/total);
      });
    }
    const proximityMap=base.getAttribute("proximity");
    if(proximityMap) for(let k=0;k<3;k++) proximity.setComponent(i,k,
      T.MathUtils.lerp(proximityMap.getComponent(a,k),proximityMap.getComponent(b,k),t));
    if(sample) {
      const binding=1-smooth(distances[i]!,.004,.009);
      const elastic=panel.singlet ? 0 : top ? 1-smooth(p.y,1.18,1.227) : smooth(p.y,.949,1.025);
      // Folded tape supplies the raised roll. The body of the fabric
      // narrows toward the edge instead of flaring out under that tape.
      const saddle=1-smooth(p.y,.856,.927);
      const leg=panel.cut && !top ? .00031*saddle*binding*(1-smooth(Math.abs(p.x),.079,.158)) : 0;
      clearance[id]=panel.overlay ? .00216+.00067*saddle : leg+ (top ? .0032 : .0027)-(.00048+(top ? .00117 : .00082)*elastic)*binding;
    }
  });
  const {material,finish,depth}=knit(top,field,color,atlas,panel.singlet,panel.tracker,panel.cut,panel.overlay);
  // The cut panel shares its seams. Each folded binding row has
  // independent vertices and retains its own tangent plane.
  const bindingDelta=top ? undefined : new T.BufferAttribute(new Float32Array(3*count),3);
  if(bindingDelta) geometry.setAttribute("bindingDelta",bindingDelta);
  if(top) attribute("strapSeat",3);
  const lining=attribute("lining",3);
  const chartIds=Array.from({length:count},(_,i)=>i);
  let gradients:ReturnType<typeof jointGradients>|undefined;
  const mesh=new T.SkinnedMesh(geometry,material);
  mesh.name=panel.overlay ? "Thong" : panel.tracker ? "Tracker vest" : panel.singlet ? "Training singlet" : top ? "Training top" : "Compression shorts";
  if(panel.cut) mesh.geometry.name=panel.cut.kind==="thong" && !panel.overlay ? "Fit liner" : panel.cut.name;
  mesh.bind(torso.skeleton,torso.bindMatrix);
  mesh.receiveShadow=mesh.castShadow=true;
  mesh.customDepthMaterial=depth;
  mesh.frustumCulled=false;
  torso.parent!.add(mesh);
  const hardware=panel.cut?.kind==="contour" || panel.cut?.kind==="bandeau"
    ? braHardware(mesh,fabric,field,panel.cut.kind==="contour") : undefined;
  const q=new T.Vector3();
  return {
    mesh,hardware,
    straps:(arm:T.SkinnedMesh)=>strapContact(mesh,fabric,tape,arm,!!panel.cut),
    fit(support:number,profile:Profile,lower?:T.BufferGeometry) {
      finish(profile);
      samples.forEach(({source,a,b,t},id)=>{
        const p=g[source]!.getAttribute("position"),n=g[source]!.getAttribute("normal");
        anchor[id]!.fromBufferAttribute(p,a).lerp(q.fromBufferAttribute(p,b),t);
        reference[id]!.copy(anchor[id]!);
        const axis=normal[id]!.fromBufferAttribute(n,a).lerp(q.fromBufferAttribute(n,b),t).normalize();
        // Cloth bridges the navel and the short groove above the seat.
        // Extruding each side along skin normals can push the two halves
        // through each other, even before the wearer moves.
        const ref=points[id]!;
        const bridge=panel.singlet && ref.z>.084 ? 1-smooth(Math.abs(ref.y-1.071),.017,.057) :
          !top && ref.z<-.026 ? 1-smooth(Math.abs(ref.y-.895),.07,.111) : 0;
        if(bridge>0) {
          axis.x*=1-bridge*(1-smooth(Math.abs(ref.x),top ? .006 : .011,.023));
          axis.normalize();
        }
      });
      if(panel.overlay) {
        // Both layers share the same material registration. The inner
        // layer supplies the contact obstacle and the live grain map.
        const base=g[0]!.getAttribute("knitCut");
        samples.forEach(({a,b,t},i)=>{
          for(let k=0;k<4;k++) chart.setComponent(i,k,T.MathUtils.lerp(base.getComponent(a,k),base.getComponent(b,k),t));
        });
        relax(panel,controls,normal,clearance,.55);
      } else {
        relax(panel,controls,normal,clearance,top && !panel.singlet ? .7+.29*support : support);
        fitJersey(panel,controls,normal,chart,profile,support,lower);
      }
      chart.needsUpdate=true;
      for(let i=0;i<controls.length;i++) {
        const v=anchor[i]!;
        if(panel.cut && !panel.overlay) shapeFront(panel.cut,points[i]!,v,distances[i]!,!!profile.sex);
        if(!panel.singlet) {
          // Limit the bridge above folds according to the available
          // fabric. A loose singlet has its own ease allowance.
          const base=reference[i]!;
          q.subVectors(v,base);
          const cap=panel.cut && !top ? .0202 : .0131;
          if(q.lengthSq()>cap**2) v.copy(base).add(q.setLength(cap));
        }
      }
      // Taking up the back of a doubled waistband can draw the centre
      // stitch into a lumbar hollow. Project each control to the outside
      // of its fitted tangent plane before constructing the inner fold.
      if(!top) for(let i=0;i<controls.length;i++) {
        if(points[i]!.y<.918) continue;
        const axis=normal[i]!;
        const gap=q.subVectors(anchor[i]!,reference[i]!).dot(axis);
        const floor=Math.min(.00225,clearance[i]!);
        if(gap<floor) anchor[i]!.addScaledVector(axis,floor-gap);
      }
      // A pressed edge needs enough depth to turn the cloth. Keep
      // the lining under the final course even over a curved underarm.
      if(!panel.singlet) for(const [i] of panel.edges) {
        const depth=q.subVectors(anchor[i]!,reference[i]!).dot(normal[i]!);
        anchor[i]!.addScaledVector(normal[i]!,T.MathUtils.clamp(depth,.00196,.00434)-depth);
      }
      preserveArea(panel.indices,reference,anchor);
      curveKnit(fabric,reference,anchor,normal,chart,clearance);
      if(!top && !panel.overlay) seatWaist(reference,anchor,normal,distances);
      preserveArea(indices,reference,anchor);
      for(let i=0;i<anchor.length;i++) {
        const v=anchor[i]!;
        pos.setXYZ(i,v.x,v.y,v.z);
      }
      // The curved return follows the backing surface. Allow a little
      // more turn at the singlet hem where it overlaps another garment.
      for(const [i] of edges) {
        const d=q.subVectors(anchor[i]!,reference[i]!).dot(normal[i]!);
        const over=panel.singlet && points[i]!.y<1.09;
        turn[i]=!over ? pressed.depth(i,anchor[i]!,normal[i]!,d) :
          .00051+T.MathUtils.clamp(d-(over ? .00255 : 0),clearance[i]!,over ? .0048 : .0038);
        if(panel.cut && top) {
          const strap=smooth(points[i]!.y,1.318,1.36)*(1-smooth(points[i]!.y,1.394,1.432));
          turn[i]=Math.max(.00163,turn[i]!-.00055*strap);
        }
        if(panel.cut && !top) {
          // Keep the return inside the available thickness through a
          // fold. The near-side support can close during hip flexion.
          const inner=1-smooth(Math.abs(points[i]!.x),.077,.146);
          const seat=1-smooth(points[i]!.y,.817,.894);
          turn[i]=Math.max(.00162,turn[i]!-.00063*inner*seat);
        }
      }
      if(measure && widths) measure(anchor,pattern,chart,widths);
      tape.update(anchor,normal,turn,pos,chart);
      pressed.seat(pos,tape.last,normal,turn);
      if(bindingDelta) {
        for(let i=0;i<tape.copies.length;i++) {
          const id=points.length+i;
          q.fromBufferAttribute(pos,id).sub(anchor[tape.copies[i]!]!);
          bindingDelta.setXYZ(id,q.x,q.y,q.z);
        }
        bindingDelta.needsUpdate=true;
      }
      for(let i=0;i<count;i++) {
        uv.setXY(i,chart.getX(i),chart.getY(i));
      }
      uv.needsUpdate=true;
      pos.needsUpdate=true;
      geometry.computeVertexNormals();
      // Weld the lighting across short edges from the cut. The turned
      // rows have independent normals and keep the fabric thickness.
      const n=geometry.getAttribute("normal");
      for(let step=0;step<(top ? 3 : 1);step++) {
        for(let i=0;i<points.length;i++) {
          const near=fabric.ring[i]!,v=normal[i]!.setScalar(0);
          for(const j of near) v.add(q.fromBufferAttribute(n,j));
          v.addScaledVector(q.fromBufferAttribute(n,i),near.size*.66).normalize();
        }
        normal.forEach((v,i)=>n.setXYZ(i,v.x,v.y,v.z));
      }
      n.needsUpdate=true;
      segmentField(geometry,torso.skeleton,true);
      gradients??=jointGradients(geometry,chartIds,"trunk");
      gradients();
      const dx=geometry.getAttribute("jointX"),dy=geometry.getAttribute("jointY");
      for(let i=0;i<count;i++) {
        const id=list[i]!;
        lining.setXYZ(i,n.getX(id),n.getY(id),n.getZ(id));
        if(i===id) continue;
        dx.setXYZW(i,dx.getX(id),dx.getY(id),dx.getZ(id),dx.getW(id));
        dy.setXYZ(i,dy.getX(id),dy.getY(id),dy.getZ(id));
      }
      lining.needsUpdate=true;
      hardware?.fit();
    },
  };
}

// Share only neutral cuts across the lineup. A late selection must
// use the same shoulder and hip as a selection made on the first frame.
function gradeUnderwear(neutral:T.BufferGeometry[],male:T.BufferGeometry) {
  const [torso,arms]=neutral.map(g=>{
    const pos=g.getAttribute("position"),copy=new T.BufferAttribute(new Float32Array(3*pos.count),3);
    for(let i=0;i<pos.count;i++) copy.setXYZ(i,pos.getX(i),pos.getY(i),pos.getZ(i));
    return new T.BufferGeometry().setIndex(g.index).setAttribute("position",copy);
  });
  const patterns=new Map<string,{panel:Panel;distance:Float32Array[];overlay?:Panel}>();
  return (cut:Underwear,sex:number)=>{
    const top="hem" in cut;
    const maleHip=!top && !!sex;
    const key=cut.kind+Number(maleHip);
    let value=patterns.get(key);
    if(!value) {
      const graphs=top ? [torso!,arms!] : [maleHip ? male : torso!];
      const design={cut,male:maleHip};
      const panel=cutPanel(graphs,top,false,false,design);
      let overlay:Panel|undefined;
      if(cut.kind==="thong") {
        const chart=knitMesh(panel);
        const pos=new T.BufferAttribute(new Float32Array(3*chart.points.length),3);
        chart.points.forEach((p,i)=>pos.setXYZ(i,p.x,p.y,p.z));
        const base=new T.BufferGeometry().setIndex(chart.indices).setAttribute("position",pos);
        overlay=cutPanel([base],false,false,false,{...design,overlay:true});
      }
      const distance=graphs.map(g=>{
        const p=g.getAttribute("position");
        return Float32Array.from({length:p.count},(_,i)=>
          underwearCut(cut,maleHip,p.getX(i),p.getY(i),p.getZ(i)));
      });
      patterns.set(key,value=overlay ? {panel,distance,overlay} : {panel,distance});
    }
    return value;
  };
}

// Keep the current pair only. A comparison may cycle through every
// cut and body without retaining every actor's old GPU allocations.
function fittedSlot(sources:T.SkinnedMesh[],field:Field,color:T.Color,atlas:{value:number}) {
  let current:Panel|undefined,piece:Piece|undefined;
  return (panel?:Panel,liner?:T.SkinnedMesh)=>{
    if(current!==panel) {
      if(piece) {
        const {mesh}=piece;
        mesh.visible=false;
        mesh.removeFromParent();
        piece.hardware?.dispose();
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.customDepthMaterial?.dispose();
      }
      current=panel;
      piece=panel ? fittedPanel(panel,liner ? [liner] : sources,field,color,atlas) : undefined;
    }
    return piece;
  };
}

// The suit and the athletic panels use different meshes. Fit a
// jersey hem over the shorts, or a leggings band against the waist,
// by adjusting the horizontal clearance at the shared boundary.
export function fitWaist(suit:T.BufferGeometry,body:T.BufferGeometry,top:boolean) {
  const distance=envelope([body],.87,1.2);
  const p=suit.getAttribute("position"),v=new T.Vector3(),n=new T.Vector3();
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i);
    const gain=smooth(y,.948,.998)*(1-smooth(y,1.06,1.141));
    if(!gain) continue;
    const d=distance(v.fromBufferAttribute(p,i),n);
    const flat=n.x*n.x+n.z*n.z;
    if(flat<.34 || !Number.isFinite(d)) continue;
    const fit=top ? .0115 : .0036;
    const amount=gain*T.MathUtils.clamp((fit-d)/flat,-.023,.028);
    p.setX(i,v.x+n.x*amount);
    p.setZ(i,v.z+n.z*amount);
  }
  p.needsUpdate=true;
}

// Cutting the female pattern and then morphing its waistband to the
// male pelvis pulls the sides below the shirt. Transfer the reference
// shape through the same subdivision stencils before cutting each size.
const templates=new WeakMap<Training,{top:Panel;singlet:Panel;tracker:Panel[];bottom:Panel[];band:T.BufferAttribute[];grade:ReturnType<typeof gradeUnderwear>}>();
export function activewear(training:Training,surface:ReturnType<typeof garmentSurface>,
  torso:T.SkinnedMesh,skin:T.SkinnedMesh,field:Field,
  topColor:T.Color,bottomColor:T.Color,atlas:{value:number}) {
  const sources=[torso,skin],geometries=sources.map(m=>m.geometry);
  if(!templates.has(training)) {
    const top=cutPanel(geometries,true);
    const reference=surface.base.getAttribute("position").clone();
    const delta=training.blocks.get("bodyMorph")!;
    for(let i=0;i<reference.count;i++) for(let k=0;k<3;k++)
      reference.setComponent(i,k,reference.getComponent(i,k)+delta[9*i+k]!/training.unit);
    const position=torso.geometry.getAttribute("position").clone() as T.BufferAttribute;
    surface.offsets(reference,position);
    const male=new T.BufferGeometry().setIndex(torso.geometry.index).setAttribute("position",position);
    const bottom=[torso.geometry,male].map(g=>cutPanel([g],false));
    // Grade the singlet hem against the male hip. Transfer back to the
    // common shoulder cut before the split between torso and arm.
    const neutral=torso.geometry.getAttribute("position");
    const grade=(low:number,high:number)=>{
      const chart=position.clone();
      for(let i=0;i<chart.count;i++) {
        const blend=smooth(neutral.getY(i),low,high);
        for(let k=0;k<3;k++) chart.setComponent(i,k,T.MathUtils.lerp(
          position.getComponent(i,k),neutral.getComponent(i,k),blend));
      }
      return new T.BufferGeometry().setIndex(torso.geometry.index).setAttribute("position",chart);
    };
    const hem=grade(1.09,1.232);
    const singlet=cutPanel([hem,skin.geometry],true,true);
    // The vest seats at the lower ribs. A shared cut would lift the
    // centre panel over each side of the abdomen on the second rig.
    const rib=grade(1.211,1.316);
    const tracker=[torso.geometry,rib].map(g=>cutPanel([g,skin.geometry],true,false,true));
    const band=[...geometries,male,geometries[1]!,...geometries,male,geometries[1]!].map((g,k)=>{
      const p=g.getAttribute("position");
      const attr=new T.BufferAttribute(new Float32Array(p.count*2),2);
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const q=k===2 ? hem.getAttribute("position") : k===6 ? rib.getAttribute("position") : p;
        attr.setXY(i,distance(q.getX(i),q.getY(i),q.getZ(i),true,k===2 || k===3,k>=4),k%2===1 ? -1 : distance(x,y,z,false));
      }
      return attr;
    });
    templates.set(training,{top,singlet,tracker,bottom,band,grade:gradeUnderwear(geometries,male)});
  }
  const {top,singlet,tracker,bottom,band,grade}=templates.get(training)!;
  const upper=fittedSlot(sources,field,topColor,atlas);
  const lower=fittedSlot(sources,field,bottomColor,atlas);
  const overlay=fittedSlot(sources,field,bottomColor,atlas);
  const masks:T.BufferAttribute[]=[];
  const neck=collarKey(skin.geometry);
  geometries.forEach((g,i)=>g.setAttribute("baseCut",band[i]!));
  const sizes:Piece[]=[];
  let bra:Piece|undefined,jersey:Piece|undefined,vest:Piece|undefined,shorts:Piece|undefined,previous="";
  const vests:Piece[]=[],pockets:ReturnType<typeof trackerPocket>[]=[];
  let pocket:T.BufferAttribute|undefined;
  let pending:Piece|undefined,move:(()=>void)|undefined;
  function fit(p:Profile) {
    field.trim.value=p.trim;
    const tracked=p.top===trackerTop;
    const support=braFor(p.top),underwear=lowerPanel(p);
    const active=!p.surface && (p.top===2 || tracked);
    const showBra=active && !tracked && !p.sex;
    const showJersey=active && !tracked && !!p.sex;
    const showVest=active && tracked;
    const showShorts=!p.surface && p.bottom===2 && !patterns(p).complete;
    if(vest && vests[p.sex]!==vest) {
      vest.mesh.visible=false;
      vest.mesh.removeFromParent();
      vest=undefined;
    }
    if(vest) vest.mesh.visible=showVest;
    if(bra) bra.mesh.visible=showBra;
    if(jersey) jersey.mesh.visible=showJersey;
    if(shorts && sizes[p.sex]!==shorts) {
      shorts.mesh.visible=false;
      shorts.mesh.removeFromParent();
      shorts=undefined;
    }
    if(shorts) shorts.mesh.visible=showShorts;
    const key=[bodyKey(p),active || support ? neck() : 0,p.top,tracked,p.bottom,p.surface,p.support,p.sleeves,p.ease,p.fabric,p.bottomFabric].join(",");
    const fitKey=tracked ? key+","+p.stature : key;
    if(fitKey===previous) return pocket;
    previous=fitKey;
    pending=move=undefined;
    pocket=undefined;
    const start=(p.sex ? 2 : 0)+(tracked ? 4 : 0);
    const a=support && !p.surface ? grade(support,p.sex) : undefined;
    const b=underwear && !p.surface ? grade(underwear,p.sex) : undefined;
    for(let i=0;i<2;i++) {
      const shared=band[start+i]!;
      const x=a?.distance[i],y=b?.distance[i];
      if(!x && !y) {
        geometries[i]!.setAttribute("baseCut",shared);
        continue;
      }
      const mask=masks[i]??=shared.clone();
      for(let j=0;j<mask.count;j++) mask.setXY(j,x?.[j]??shared.getX(j),y?.[j]??shared.getY(j));
      mask.needsUpdate=true;
      geometries[i]!.setAttribute("baseCut",mask);
    }
    const braPanel=upper(a?.panel),briefPanel=lower(b?.panel);
    braPanel?.fit(supportFit(p),p);
    briefPanel?.fit(.82,p);
    overlay(b?.overlay,briefPanel?.mesh)?.fit(.74,p);
    if(showVest) {
      vest=vests[p.sex]??=fittedPanel(tracker[p.sex]!,sources,field,topColor,atlas);
      if(!vest.mesh.parent) torso.parent!.add(vest.mesh);
      vest.mesh.visible=true;
      vest.fit(supportFit(p),p);
      const fitPocket=pockets[p.sex]??=trackerPocket(vest.mesh,field,topColor);
      pocket=fitPocket(p);
    }
    if(showBra) {
      bra??=fittedPanel(top,sources,field,topColor,atlas);
      bra.fit(supportFit(p),p);
    }
    if(briefPanel && shorts) {
      shorts.mesh.removeFromParent();
      shorts=undefined;
    }
    if(showShorts) {
      shorts=sizes[p.sex]??=fittedPanel(bottom[p.sex]!,sources,field,bottomColor,atlas);
      if(!shorts.mesh.parent) torso.parent!.add(shorts.mesh);
      shorts.mesh.visible=true;
      shorts.fit(.82,p);
    }
    if(showJersey) {
      jersey??=fittedPanel(singlet,sources,field,topColor,atlas);
      const pants=torso.parent!.getObjectByName(p.bottom>=5 ? "Lower garment" : "Humanfemale_casualsuit01") as T.SkinnedMesh|undefined;
      jersey.fit(.95,p,fittedBottom(p.bottom) ? (briefPanel??shorts)!.mesh.geometry : pants?.geometry);
    }
    pending=showBra ? bra : showJersey ? jersey : showVest ? vest : braPanel;
    return pocket;
  }
  return {
    fit,
    straps(arm:T.SkinnedMesh) {
      if(pending) move=pending.straps(arm);
      pending=undefined;
    },
    move(){move?.();},
  };
}
