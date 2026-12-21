import * as T from "three";
import { garmentSurface, skinPatch } from "./fitness-surface";
import { handContours,handTone } from "./fitness-palms";
import { handprint } from "./fitness-handprint";
import { onPalms } from "./fitness-hand-floor";
import type { LapMap } from "./fitness-hand-support";
import { gripField } from "./fitness-hand-contact";
import { handle, handContact } from "./fitness-hands";
import { atWrist } from "./fitness-forearm";
import type { wristMotion } from "./fitness-wrist";
import { handPalette } from "./fitness-hand-rig";
import { nails } from "./fitness-nails";
import { nailBed } from "./fitness-nail-bed";
import { jointGradients } from "./fitness-joint-light";
import { fingerWeights } from "./fitness-finger-weights";
import { fingerLight } from "./fitness-fingertips";
import type { Profile } from "./roster";

const digits=["Thumb","Index","Middle","Ring","Pinky"];
// Metres along the distal phalanx to the tip, then nail half-width
// and transverse centre offset. Both hands share the mirrored topology.
const ends=[.0289,.0272,.0266,.0276,.02087];
const plates=[.0065,.0054,.00566,.00524,.00401];
const centres=[.0029,-.0004,-.00067,.00106,.00064];
const smooth=T.MathUtils.smoothstep;

type Frame=ReturnType<typeof frames>[number];
function frames(skin:T.SkinnedMesh) {
  const {bones,boneInverses}=skin.skeleton;
  return ["LeftHand","RightHand"].map((name,h)=>{
    const id=(key:string)=>bones.findIndex(b=>b.name===name+key);
    const rest=(key:string)=>new T.Vector3().setFromMatrixPosition(boneInverses[id(key)]!.clone().invert());
    const along=rest("Middle1").sub(rest("")).normalize();
    const across=rest("Pinky1").sub(rest("Index1")).projectOnPlane(along).normalize();
    const side=h ? -1 : 1;
    const dorsal=along.clone().cross(across).multiplyScalar(side);
    const hand=bones[id("")]!;
    const palm=along.clone().transformDirection(boneInverses[id("")]!);
    const chains=digits.map((digit,i)=>{
      const joints=[1,2,3].map(k=>rest(digit+k));
      const segments=joints.map((position,k)=>{
        const direction=joints[Math.min(k+1,2)]!.clone().sub(joints[Math.min(k,1)]!);
        const length=k===2 ? ends[i]! : direction.length();
        direction.normalize();
        const guide=i ? dorsal : dorsal.clone().multiplyScalar(.38).sub(across);
        const transverse=guide.clone().cross(direction).normalize().multiplyScalar(side);
        const upper=direction.clone().cross(transverse).multiplyScalar(side);
        const index=id(digit+(k+1));
        return {position,direction,length,transverse,upper,index,
          local:direction.clone().transformDirection(boneInverses[index]!),bone:bones[index]!};
      });
      return {segments,i,bend:new T.Vector3()};
    });
    return {index:id(""),hand,palm,chains};
  });
}

// A longitudinal coordinate advances by one at each finger joint.
// Project onto the curved centre line in rest space. Map the same
// coordinates to each copy of a vertex along a UV seam.
const lift=(i:number,t:number)=>i===0 ? .0022+.0052*t : .0039+.0008*t;
function chart(g:T.BufferGeometry,frame:Frame[]) {
  const p=g.getAttribute("headRest");
  const index=g.getAttribute("skinIndex"),weight=g.getAttribute("skinWeight");
  const field=new T.BufferAttribute(new Float32Array(4*p.count),4);
  const position=new T.Vector3(),r=new T.Vector3();
  for(let n=0;n<p.count;n++) {
    position.fromBufferAttribute(p,n);
    const h=position.x>0 ? 0 : 1;
    let maximum=0;
    field.setXYZW(n,-1,0,0,-1);
    for(const {segments,i} of frame[h]!.chains) {
      let influence=0;
      const first=segments[0]!;
      for(let k=0;k<4;k++) {
        const j=index.getComponent(n,k);
        if(j===first.index || j===segments[1]!.index || j===segments[2]!.index)
          influence+=weight.getComponent(n,k);
      }
      if(influence<=maximum) continue;
      maximum=influence;
      let nearest=Infinity;
      for(let k=0;k<3;k++) {
        const segment=segments[k]!;
        r.subVectors(position,segment.position);
        const t=r.dot(segment.direction)/segment.length;
        const u=T.MathUtils.clamp(t,k===0 ? -.45 : 0,1);
        const distance=r.addScaledVector(segment.direction,-u*segment.length).lengthSq();
        if(distance>=nearest) continue;
        nearest=distance;
        const lateral=(r.dot(segment.transverse)-centres[i]!)/plates[i]!;
        // Align the bed to the terminal phalanx without folding the sides
        // of the nail onto the fingertip or into the soft pad.
        const height=(r.dot(segment.upper)+lift(i,u))/plates[i]!;
        field.setXYZW(n,k===0 ? Math.max(t,-.5) : k+u,lateral,height,i+5*h);
      }
    }
    // Each segment starts its own taper. At an interphalangeal joint
    // their two heights disagree by as much as 5.2 mm on the thumb.
    // Evaluate both in the shared joint frame. Only the signed height
    // blends, keeping the nail and the longitudinal chart registered.
    const t=field.getX(n),joint=Math.round(t);
    if((joint!==1 && joint!==2) || Math.abs(t-joint)>=.328)continue;
    const i=field.getW(n)%5,segments=frame[h]!.chains[i]!.segments;
    const a=segments[joint-1]!,b=segments[joint]!;
    r.subVectors(position,b.position);
    const left=T.MathUtils.clamp(1+r.dot(a.direction)/a.length,0,1);
    const right=T.MathUtils.clamp(r.dot(b.direction)/b.length,0,1);
    const before=r.dot(a.upper)+lift(i,left),after=r.dot(b.upper)+lift(i,right);
    field.setZ(n,T.MathUtils.lerp(before,after,smooth(t-joint,-.328,.328))/plates[i]!);
  }
  g.setAttribute("phalange",field);
}

function flexion(frame:Frame[]) {
  const parent=new T.Vector3(),current=new T.Vector3();
  return ()=>{
    for(const {hand,palm,chains} of frame) for(const {bend,segments} of chains) {
      parent.copy(palm).transformDirection(hand.matrixWorld);
      for(let k=0;k<3;k++) {
        const {bone,local}=segments[k]!;
        current.copy(local).transformDirection(bone.matrixWorld);
        const dot=T.MathUtils.clamp(parent.dot(current),-1,1);
        bend.setComponent(k,smooth(1-dot,.012,1.23));
        parent.copy(current);
      }
    }
  };
}

export function handSurface(skin:T.SkinnedMesh,model:T.Object3D,tone:{value:T.Vector4},wrists:ReturnType<typeof wristMotion>,knuckles?:T.Texture) {
  const material=skin.material as T.MeshStandardMaterial;
  const frame=frames(skin),update=flexion(frame);
  const contact=gripField(skin);
  let grips:T.Object3D|undefined;
  let dirty=true,profile:Profile|undefined;
  // Partition after the face so their ranges remain independent. Faces
  // are grouped at the end of the original range, hands at its start.
  function build() {
    const bind=skin.geometry.getAttribute("headRest");
    const {base,source,rep,copy,rim,ids,show}=skinPatch(skin,(_,i)=>
      atWrist(bind.getX(i),bind.getY(i),bind.getZ(i)),undefined,true);
    show(false);
    const free=(i:number)=>!rim.has(rep[i]!);
    // Generate the adaptive stencils in bind pose on every profile.
    const sourcePosition=source.getAttribute("position") as T.BufferAttribute;
    sourcePosition.array.set(source.getAttribute("headRest").array);
    const first=garmentSurface(source,()=>.74,(_,i)=>free(i) ? 1 : 0);
    for(const name of ["baseCut","headRest"]) first.interpolate(name);
    const surface=garmentSurface(first.geometry,()=>.69,(p,i)=>{
      if(i<ids.length && !free(i)) return 0;
      const u=.42652*(Math.abs(p.getX(i))-.48022)-.50324*(p.getY(i)-1.07843)+.75155*(p.getZ(i)-.19063);
      return smooth(u,-.068,-.023);
    });
    for(const name of ["baseCut","headRest"]) surface.interpolate(name);
    const g=surface.geometry;
    g.setAttribute("lidFit",new T.BufferAttribute(new Float32Array(g.getAttribute("position").count*3),3));
    chart(g,frame);
    const sculpt=handContours(g);
    const beds=frame.flatMap((f,h)=>f.chains.map(({segments,i})=>
      nailBed(g,i+5*h,segments[2]!,plates[i]!,centres[i]!)));
    const settle=fingerWeights(g,surface.weld,frame);
    const bend=frame.flatMap(f=>f.chains.map(c=>c.bend));
    const palette=handPalette(skin,g,bend);
    const gradients=jointGradients(g,surface.weld,"hand");
    const m=material.clone();
    m.color=material.color;
    m.customProgramCacheKey=()=>"fitness-hands";
    m.onBeforeCompile=(shader,renderer)=>{
      material.onBeforeCompile(shader,renderer);
      fingerLight(shader,bend,knuckles);
      palette.bind(shader);
      contact.bind(shader);
    };
    const mesh=new T.SkinnedMesh(g,m);
    mesh.name="Hand surface";
    const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    depth.customProgramCacheKey=()=>"fitness-hands-depth";
    depth.onBeforeCompile=shader=>{
      wrists.bind(shader,true);
      fingerLight(shader,bend,knuckles,true);
      palette.bind(shader);
      contact.bind(shader);
    };
    mesh.customDepthMaterial=depth;
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.bind(skin.skeleton,skin.bindMatrix);
    skin.parent!.add(mesh);
    mesh.updateMatrixWorld(true);
    const tips=nails(mesh,beds,tone);
    let previous:ReturnType<typeof handTone>|undefined;
    const last=new Float32Array(sourcePosition.array.length);
    function refit(current:Profile) {
      tips.apply(current);
      copy("position",3);
      if(base.hasAttribute("covered")) {
        copy("covered",1);
        first.interpolate("covered");
        surface.interpolate("covered");
      }
      // A change of coat, fabric, or nail finish can leave the hand
      // unchanged. Check the fitted vertices as well as pad thickness.
      const next=handTone(current);
      const shape=sourcePosition.array;
      if(previous?.fat!==next.fat || previous.definition!==next.definition ||
          !last.every((x,i)=>x===shape[i])) {
        first.update();
        surface.update();
        sculpt(next);
        tips.refit();
        settle();
        palette.remap();
        surface.normals(g);
        gradients();
        last.set(shape);
        previous=next;
      }
      const normal=g.getAttribute("normal"),baseNormal=base.getAttribute("normal");
      for(let i=0;i<ids.length;i++) if(!free(i)) {
        const j=ids[i]!;
        const pos=base.getAttribute("position");
        g.getAttribute("position").setXYZ(i,pos.getX(j),pos.getY(j),pos.getZ(j));
        normal.setXYZ(i,baseNormal.getX(j),baseNormal.getY(j),baseNormal.getZ(j));
      }
      normal.needsUpdate=true;
    }
    let stamp:ReturnType<typeof handprint>|undefined;
    return {show,mesh,refit,palette,tips,imprint:(draw:Parameters<ReturnType<typeof handprint>>[0])=>{
      if(mesh.visible) (stamp??=handprint(mesh))(draw);
    }};
  }
  let high:ReturnType<typeof build>|undefined;
  return {
    get mesh(){return high?.mesh.visible ? high.mesh : undefined;},
    imprint:(draw:Parameters<ReturnType<typeof handprint>>[0])=>high?.imprint(draw),
    fit(p:Profile) {
      profile=p;
      dirty=true;
    },
    move(active:boolean,motion:string,rest?:(mesh:T.SkinnedMesh)=>LapMap) {
      // The portrait range was restored by portraitSurface.move before
      // this call. Only single-body inspection needs the extra triangles.
      if(!active) {
        if(high) high.mesh.visible=false;
        return;
      }
      const {show,mesh,refit,palette,tips}=high??=build();
      show(true);
      mesh.visible=true;
      if(dirty && profile) {refit(profile);dirty=false;}
      contact.lap(rest?.(mesh));
      update();
      palette.sample();
      const holding=handContact(motion)==="grip";
      if(holding && !grips) grips=model.getObjectByName(handle.name);
      const floor=contact.set(holding ? grips : undefined,onPalms(motion) ? model.parent : undefined);
      tips.move(holding ? grips : undefined,floor);
    },
  };
}
