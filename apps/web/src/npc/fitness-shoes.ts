import { registerShoe, shoeTrim, trimMaterial } from "./fitness-sole-trim";
import { joinUpper, roundCap } from "./fitness-foot-opening";
import { fitSoles, soleProfile } from "./fitness-contact";
import { recordings } from "./fitness-capture";
import { refineSurface } from "./fitness-surface";
import * as T from "three";
import { atlasShoes, upperTones, raisedCut, laceCut } from "./fitness-footwear";
import { wrapAllowance } from "./fitness-sole-last";
import { makePair } from "./fitness-sole-factory";
import { surfaceFinish } from "./fitness-sole-material";
import { shoeFinish, shoeDyes, laceThread } from "./fitness-sole-light";
import type { Collection, Mannequin } from "./fitness-wardrobe";
import type { Profile } from "./roster";

const smooth=T.MathUtils.smoothstep;
const sides=["Left","Right"];
const upper=["Leg","Foot","ToeBase"];
export { shoes, atlasShoes, madeShoes, bootCut, shoeColors, soleColors, soleStyles, shoeMaterials, shoeLaces, heelHeights, shoeOption } from "./fitness-footwear";

// A single rigid foot joint would lever the whole sole off the floor.
// Keep the heel on the foot and progressively transfer the toe box to
// the toe joint. Only the collar of the upper follows the shin.
function last(g:T.BufferGeometry,skeleton:T.Skeleton,id:number,male:boolean) {
  const p=g.getAttribute("position");
  const joints=sides.map(side=>upper.map(j=>skeleton.bones.findIndex(b=>b.name===side+j)));
  const boot=id===4,flat=id===5;
  const panel=registerShoe(g);
  const heel=[-.019,-.019,-.014,-.014,-.021,-.009][id]!;
  // Establish a heel plane and a ball plane on the registered shoe. The
  // raised nose, arch, and tread keep their authored curvature.
  const sole=[0,.148].map(center=>{
    let y=Infinity;
    for(let i=0;i<p.count;i++) if(Math.abs(p.getZ(i)-center)<.023) y=Math.min(y,p.getY(i));
    if(!Number.isFinite(y)) throw Error("Missing outsole");
    return y;
  });
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i);
    let z=p.getZ(i);
    let y=p.getY(i);
    const align=heel-T.MathUtils.lerp(sole[0]!,sole[1]!,smooth(z,-.006,.15));
    const grade=Math.abs(x)-.196;
    const roll=(id<4 ? -.074 : boot ? .039 : .014)*grade;
    y+=(align+roll)*(1-smooth(y,.006,.092));
    if(boot) y+=.007*smooth(z,.169,.233)*(1-smooth(y,.028,.106));
    if(flat) {
      z+=(male ? .0035 : -.005)*(1-smooth(z,-.03,.009));
      const vamp=smooth(z,.092,.135)*(1-smooth(z,.157,.21))*smooth(y,.006,.034);
      z-=.009*vamp;
      y+=(male ? .0092 : .0055)*vamp;
    }
    const height=y;
    if(male) {
      z+=(z-.155)*.109*(1-smooth(y,.047,boot || flat ? .163 : .088));
      y+=.006*smooth(y,.006,.076);
    }
    // Grade the cuff around the shin. Preserve the order of its courses
    // when shortening the sock so the upper band cannot fold through it.
    const sock=panel[i]===1 ? smooth(height,.093,.131) : 0;
    y=T.MathUtils.lerp(y,.092+.51*(height-.092),panel[i]===1 ? smooth(height,.082,.146) : 0);
    const side=Math.sign(x);
    const width=1+(flat ? .064 : .023)+(male ? .055 : 0)+
      (male && flat ? .032*smooth(y,.006,.027) : 0);
    const inflate=width*(1-smooth(y,.063,.15))+smooth(y,.063,.15)*(male ? 1.16 : 1.07);
    const center=side*(.194-.112*Math.max(0,y-.091));
    let X=center+(x-center)*inflate;
    if(male && flat) X+=side*.004*smooth(y,.005,.036);
    if(sock) {
      const a=Math.atan2((p.getZ(i)-.018)*.84,Math.abs(x)-.196+.093*(height-.093));
      const cuff=smooth(height,.15,.19);
      const cx=.194-.09*(y-.13)+(male ? .002 : 0);
      const cz=male ? .027 : .021;
      const crease=(y-.113-.005*Math.cos(a)-.003*Math.sin(3*a+.3))/.00655;
      const wrinkle=.00186*Math.exp(-crease*crease)-.00117*Math.exp(-1.34*(crease-1.13)**2);
      X=T.MathUtils.lerp(X,side*(cx+(.033+.003*cuff+wrinkle)*Math.cos(a)),sock);
      z=T.MathUtils.lerp(z,cz+((male ? .046 : .042)+.003*cuff+wrinkle)*Math.sin(a),sock);
    }
    if(boot) {
      const top=smooth(y,.116,.196);
      X-=side*.0027*top;
      z+=.0067*top*(.55+.45*smooth(z,-.012,.038));
    }
    p.setXYZ(i,X,y,z);
  }
  function rig(g:T.BufferGeometry) {
    const p=g.getAttribute("position");
    const ix=new T.Uint16BufferAttribute(new Uint16Array(p.count*4),4);
    const w=new T.BufferAttribute(new Float32Array(p.count*4),4);
    g.setAttribute("skinIndex",ix);
    g.setAttribute("skinWeight",w);
    for(let i=0;i<p.count;i++) {
      const [shin,foot,toe]=joints[Number(p.getX(i)<0)]!;
      const y=p.getY(i);
      const bend=smooth(p.getZ(i),.104,.172)*(1-smooth(y,.055,.119));
      // The front of the shin retains ankle weight above the cuff.
      // Match that gradient or the skin passes through the sock during
      // plantar flexion, especially on the shorter registered foot.
      const joint=T.MathUtils.clamp((male ? .174 : .222)+1.83*(.156-y),.054,.318);
      const ankle=joint*(.56+.44*smooth(p.getZ(i),-.02,.064))*smooth(y,.091,.14);
      const shaft=smooth(y,boot ? .055 : .071,boot ? .135 : .124)*(1-bend)*(1-ankle);
      ix.setXYZW(i,foot!,toe!,shin!,0);
      w.setXYZW(i,1-shaft-bend,bend,shaft,0);
    }
    g.computeVertexNormals();
  }
  if(id>=2 && id<=4) roundCap(g,panel,boot);
  rig(g);
  joinUpper(g,panel);
  const seam=shoeTrim(g,id);
  rig(seam);
  const trim=id<4 ? laceUp(g,id) : undefined;
  if(trim) rig(trim);
  return {seam,trim};
}

// Sample the tongue after fitting the last. Each crossing has two layers,
// dipping through the upper at either end. A narrow flat cord is used on
// running shoes and a round waxed lace on leather shoes.
function laceUp(g:T.BufferGeometry,id:number) {
  const p=g.getAttribute("position"),ix=g.index!;
  const dress=id>=2,panels=g.getAttribute("shoePiece");
  const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0));
  const points:number[]=[],faces:number[]=[],weave:number[]=[];
  const left:number[]=[],right:number[]=[];
  const hit=new T.Vector3();
  const up=new T.Vector3(0,1,.79).normalize();
  // Only a small patch lies underneath the laces. Exclude soles and
  // clip against a projected triangle box before ray testing.
  const patch:{tri:T.Vector3[];box:T.Box3}[]=[];
  for(let j=0;j<ix.count;j+=3) {
    if(panels.getX(ix.getX(j))!==0) continue;
    const tri=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,ix.getX(j+k)));
    const box=new T.Box3().setFromPoints(tri);
    if(box.max.y>.047 && box.max.z>.071 && box.min.z<.142) patch.push({tri,box});
  }
  const over=(x:number,z:number,height:number)=>{
    ray.origin.set(x,.116,z);
    let y=-Infinity;
    for(const {tri,box} of patch) {
      if(x<box.min.x || x>box.max.x || z<box.min.z || z>box.max.z) continue;
      if(ray.intersectTriangle(tri[0]!,tri[1]!,tri[2]!,false,hit)) y=Math.max(y,hit.y);
    }
    if(!Number.isFinite(y)) throw Error("Missing shoe tongue");
    return new T.Vector3(x,y,z).addScaledVector(up,height);
  };
  const forward=new T.Vector3(0,-up.z,up.y);
  const cord=(controls:T.Vector3[],n:number,rim=false,tail=false,loop=false)=>{
    const curve=new T.CatmullRomCurve3(controls);
    const start=points.length/3;
    const width=rim ? .00057 : dress ? .00106 : .00217;
    const height=rim ? .00038 : dress ? .00098 : .00071;
    const previous=controls[0]!.clone();
    let run=0;
    for(let k=0;k<=n;k++) {
      const t=k/n;
      const center=curve.getPoint(t),tangent=curve.getTangent(t);
      run+=previous.distanceTo(center);
      previous.copy(center);
      const across=new T.Vector3().crossVectors(tangent,up).normalize();
      const normal=new T.Vector3().crossVectors(across,tangent);
      const aglet=tail && t>.79;
      const span=aglet ? width*.74 : width;
      // A loose end drapes tangentially on the sloping tongue. Both
      // ends of a tied loop are fixed. Tilt affects its free middle.
      const reach=tail ? t*t : loop ? .54*Math.sin(Math.PI*t)**2 : 0;
      const slide=reach*(dress ? .0036 : .0059);
      const dx=slide*(loop ? .17 : -.49)*Math.sign(center.x-controls[0]!.x);
      const dy=slide*(loop ? -.213 : -.596);
      const dz=slide*(loop ? .621 : .65);
      for(let l=0;l<8;l++) {
        const angle=Math.PI*l/4;
        const pt=center.clone().addScaledVector(across,span*Math.cos(angle))
          .addScaledVector(normal,(aglet ? height*1.18 : height)*Math.sin(angle));
        weave.push(run,span*Math.cos(angle),rim ? 1 : aglet ? 2 : 0);
        points.push(pt.x,pt.y,pt.z);
        (pt.x>0 ? left : right).push(dx,dy,dz);
        (pt.x>0 ? right : left).push(0,0,0);
        if(k>0) {
          const i=start+k*8+l,j=start+k*8+(l+1)%8;
          faces.push(i-8,i,j-8,i,j,j-8);
        }
      }
    }
  };
  for(const sign of [1,-1]) {
    const cx=(dress ? .196 : .191)*sign;
    const span=dress ? .012 : .023;
    const z=dress ? .083 : .086;
    const pitch=dress ? .009 : .011;
    const rows=dress ? 3 : 4;
    for(let k=0;k<=rows;k++) for(const cross of [1,-1]) {
      const eye=over(cx+sign*span*cross,z+pitch*k,.00036);
      const radius=dress ? .00176 : .00276;
      cord(Array.from({length:13},(_,i)=>{
        const angle=i*Math.PI/6;
        const v=eye.clone().addScaledVector(forward,radius*Math.sin(angle));
        v.x+=radius*Math.cos(angle);
        return v;
      }),12,true);
      if(k===rows) continue;
      const controls=Array.from({length:9},(_,i)=>{
        const t=i/8;
        const lift=i===0 || i===8 ? -.0011 : .00114+(cross===1 ? .00215 : .00013)*Math.sin(Math.PI*t);
        return over(cx+sign*span*cross*(1-2*t),z+pitch*(k+t),lift);
      });
      cord(controls,14);
    }
    const knot=over(cx,z+.003,.0057);
    cord(Array.from({length:14},(_,i)=>{
      const t=i/13,theta=2.29*Math.PI*t;
      const pt=knot.clone().addScaledVector(up,.0026*Math.sin(theta)).addScaledVector(forward,.00292*Math.cos(theta));
      pt.x+=sign*(t-.5)*.00465;
      return pt;
    }),18);
    for(const flank of [-1,1]) {
      const s=flank*sign;
      const loop=Array.from({length:11},(_,i)=>{
        const angle=Math.PI*.2*i;
        const reach=.5*(1-Math.cos(angle));
        const bias=.994-.15*s+.039*sign;
        return over(cx+s*(.001+.955*span*bias*reach),z+.002+
          .0087*Math.sin(angle)*(.63+.34*reach)+.00321*flank*reach,
          .0051+.0013*Math.sin(angle+flank)+.0012*(1-reach));
      });
      cord(loop,20,false,false,true);
      const end=Array.from({length:9},(_,i)=>over(cx+s*(.001+span*1.11*i/8),
        z+.003+(flank<0 ? .004 : .0033)*i+.002*Math.sin(i),.0042-.0011*Math.cos(i)));
      cord(end,14,false,true);
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geom.setAttribute("braid",new T.Float32BufferAttribute(weave,3));
  geom.setIndex(faces);
  geom.morphTargetsRelative=true;
  geom.morphAttributes.position=[new T.Float32BufferAttribute(left,3),new T.Float32BufferAttribute(right,3)];
  return geom;
}

// The procedural exercises have no ankle tracks. Compute their support
// plane after posing. Only the lowest part of the shoe can touch it.
function lowPoint(g:T.BufferGeometry,skeleton:T.Skeleton) {
  const p=g.getAttribute("position"),ix=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
  const controls=new Map<number,T.Matrix4>();
  const points:number[]=[];
  for(let i=0;i<p.count;i++) {
    if(p.getY(i)>.036) continue;
    points.push(i);
    for(let k=0;k<4;k++) if(w.getComponent(i,k)>0)
      if(!controls.has(ix.getComponent(i,k))) controls.set(ix.getComponent(i,k),new T.Matrix4());
  }
  return ()=>{
    for(const [i,m] of controls) m.multiplyMatrices(skeleton.bones[i]!.matrixWorld,skeleton.boneInverses[i]!);
    let lowest=Infinity;
    for(const i of points) {
      let height=0;
      for(let k=0;k<4;k++) {
        const weight=w.getComponent(i,k);
        if(!weight) continue;
        const m=controls.get(ix.getComponent(i,k))!.elements;
        height+=weight*(m[1]*p.getX(i)+m[5]*p.getY(i)+m[9]*p.getZ(i)+m[13]);
      }
      lowest=Math.min(lowest,height);
    }
    return lowest;
  };
}

type Pair={geometry:T.BufferGeometry;seam:T.BufferGeometry;trim:T.BufferGeometry|undefined;contact:ReturnType<typeof fitSoles>};
// Actors share the same immutable shoe patterns and toe pivots. Only
// skeleton transforms and materials are personal to the wearer.
const lasts=new WeakMap<Collection,Map<string,Pair>>();

type MadePair=ReturnType<typeof makePair>&{contact:ReturnType<typeof fitSoles>};
// An actor can visit hundreds of combinations. Keep a bounded shared
// cache. Recolouring never rebuilds the shoe or its support trajectory.
const made=new WeakMap<Collection,Map<string,MadePair>>();

export function shoeRack(skin:T.SkinnedMesh,fit:Mannequin,collection:Collection) {
  const material=new T.MeshPhysicalMaterial({map:collection.diffuse??null,side:T.DoubleSide,
    normalMap:collection.detail??null,roughnessMap:collection.detail??null});
  const paint=shoeDyes(),flex=shoeFinish(material,skin.skeleton,paint);
  let custom:ReturnType<typeof surfaceFinish>|undefined;
  if(!made.has(collection)) made.set(collection,new Map());
  const cache=made.get(collection)!;
  const mesh=new T.SkinnedMesh(new T.BufferGeometry(),material);
  mesh.name="Footwear";
  mesh.receiveShadow=mesh.castShadow=true;
  mesh.frustumCulled=false;
  mesh.visible=false;
  mesh.bind(skin.skeleton,skin.bindMatrix);
  skin.parent!.add(mesh);
  const thread=laceThread();
  const laces=new T.SkinnedMesh(new T.BufferGeometry(),thread);
  laces.name="Laces";
  laces.receiveShadow=laces.castShadow=true;
  laces.bind(skin.skeleton,skin.bindMatrix);
  laces.frustumCulled=false;
  mesh.add(laces);
  const edge=new T.SkinnedMesh(new T.BufferGeometry(),trimMaterial(paint));
  edge.name="Shoe lining";
  edge.bind(skin.skeleton,skin.bindMatrix);
  edge.frustumCulled=false;
  edge.castShadow=edge.receiveShadow=true;
  mesh.add(edge);
  const bare=soleProfile(skin.geometry,skin.skeleton,true);
  if(!lasts.has(collection)) lasts.set(collection,new Map());
  const pairs=lasts.get(collection)!;
  const rig=sides.flatMap(side=>upper.map(name=>{
    const i=skin.skeleton.bones.findIndex(b=>b.name===side+name);
    return [i,...skin.skeleton.boneInverses[i]!.elements].join(",");
  })).join("/");
  let contact:ReturnType<typeof fitSoles>|undefined,captured=false;
  let sole:(()=>number)|undefined;
  let key="",id=-1,mask=0;
  return {
    mesh,
    // The trajectory fitter samples an unscaled actor before the
    // display lift. Include the sole thickness in the support height.
    clearance:()=>id>=0 && contact && sole ? contact.rise+sole() : undefined,
    get footing() {return id>=0 ? contact?.fit : undefined;},
    apply(p:Profile) {
      id=p.surface ? -1 : p.footwear-1;
      mesh.visible=id>=0;
      if(!mesh.visible) return;
      if(id>=atlasShoes.length) {
        const finish=custom??=surfaceFinish(flex.flex);
        finish.apply(p);
        const cut=p.footwear;
        const choice=[id,p.sex,rig,raisedCut(cut) ? p.heelHeight : p.soleStyle,laceCut(cut) ? p.lacing : 0,wrapAllowance(p)].join("/");
        if(key===choice) return;
        let pair=cache.get(choice);
        if(!pair) {
          const built=makePair(skin.skeleton,p);
          pair={...built,contact:fitSoles(bare,soleProfile(built.geometry,skin.skeleton))};
          if(cache.size>=12) {
            const first=cache.keys().next().value!;
            cache.get(first)!.geometry.dispose();
            cache.delete(first);
          }
        }
        cache.delete(choice);
        cache.set(choice,pair);
        mesh.geometry=pair.geometry;
        mesh.material=finish.material;
        edge.visible=laces.visible=false;
        contact=pair.contact;
        sole=lowPoint(pair.geometry,skin.skeleton);
        mask=pair.mask;
        key=choice;
        return;
      }
      paint.apply(p);
      if(id<4) thread.color.setHex(upperTones[p.shoeAccent] || [0xcecbc0,0x304975,0x241914,0x733d24][id]!);
      const choice=[id,p.sex,rig].join("/");
      if(key===choice) return;
      // Grade a rigid last by foot length and width. Transferring local
      // heel and toe morphs separately crushes the back of the shoe.
      let pair=pairs.get(choice);
      if(!pair) {
        const base=fit.geometry(collection,id,p,true);
        let {geometry}=refineSurface(base,y=>.64+.36*smooth(y,.012,.052));
        // Add a row at the boot hinge and soften the cap where the
        // upper rolls into the welt. The support plane stays unchanged.
        if(id===4) geometry=refineSurface(geometry,()=>.84,(p,i)=>{
          const y=p.getY(i),z=p.getZ(i);
          const toe=smooth(z,.106,.144)*smooth(y,-.012,-.002);
          const cuff=smooth(y,.026,.045);
          return Math.max(toe,cuff);
        }).geometry;
        const finish=last(geometry,skin.skeleton,id,!!p.sex);
        pair={geometry,...finish,contact:fitSoles(bare,soleProfile(geometry,skin.skeleton))};
        pairs.set(choice,pair);
      }
      const {geometry:g,trim,seam}=pair;
      edge.geometry=seam;
      edge.visible=true;
      mesh.material=material;
      mask=id===5 ? .022 : id===4 ? .162 : .144;
      laces.visible=!!trim;
      if(trim) {
        laces.geometry=trim;
        laces.updateMorphTargets();
      }
      mesh.geometry=g;
      sole=lowPoint(g,skin.skeleton);
      contact=pair.contact;
      material.normalScale.setScalar(id<2 ? .076 : .126);
      material.roughness=[.95,.9,.60,.71,1.03,1][id]!;
      material.color.setScalar([1.07,1.1,1.24,1,1.42,1.46][id]!);
      key=choice;
    },
    show(motion:string,visible:boolean) {
      captured=Object.hasOwn(recordings,motion);
      mesh.visible=visible && id>=0;
      if(mesh.visible) flex(id,laces.visible ? laces.morphTargetInfluences : undefined);
      return mesh.visible ? mask : 0;
    },
    lift() {
      if(!mesh.visible || !sole) return 0;
      const m=skin.matrixWorld.elements;
      const scale=Math.hypot(m[1],m[5],m[9]);
      return Math.max(captured && contact ? contact.rise*scale : 0,-sole());
    },
  };
}
