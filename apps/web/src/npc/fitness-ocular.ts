import * as T from "three";
import { lidArc, type eyelids } from "./fitness-lids";
import { eyeDirection } from "./fitness-gaze";
import { eyeLight } from "./fitness-eyes";
import { lidDepth } from "./fitness-tear";
import { eyeModel } from "./fitness-caustics";
import type { Profile } from "./roster";
import { softShadow } from "./fitness-light";

// Approximate anterior eye in bind metres. The sclera and cornea meet
// at the limbus. Extend the conjunctiva to the two canthi, where the
// captured horizontal opening exceeds the diameter of the globe.
const globe=eyeModel.globe*.001,cap=eyeModel.radius*.001;
const capOffset=eyeModel.centre*.001;
const apex=capOffset+cap;
const segments=45,rows=16,edgeRows=8;

type Lids=ReturnType<typeof eyelids>;
type Properties={skinRatio:{value:T.Color};iris:{value:T.Color};pupil:{value:number}};

export function ocularSurface(skin:T.SkinnedMesh,lids:Lids,properties:Properties) {
  const edgeCount=edgeRows+1;
  const surfaceCount=2*(segments+1)*(rows+1);
  const length=surfaceCount+4*(segments+1)*edgeCount;
  const g=new T.BufferGeometry(),triangles:number[]=[];
  const pos=new T.BufferAttribute(new Float32Array(3*length),3).setUsage(T.DynamicDrawUsage);
  const orbital=new T.BufferAttribute(new Float32Array(3*length),3).setUsage(T.DynamicDrawUsage);
  const normal=new T.BufferAttribute(new Float32Array(3*length),3).setUsage(T.DynamicDrawUsage);
  g.setAttribute("position",pos);
  g.setAttribute("normal",normal);
  g.setAttribute("orbital",orbital);
  const axis=lids.eyes.map(()=>new T.Vector3(0,0,1));
  const sockets=lids.eyes.map(eye=>({eye,centre:new T.Vector3()}));
  for(let j=0;j<2;j++) for(let u=0;u<segments;u++) for(let v=0;v<rows;v++) {
    const a=(j*(segments+1)+u)*(rows+1)+v,b=a+rows+1;
    // v increases from the lower margin to the upper.
    if(j===0) triangles.push(a,b,a+1,a+1,b,b+1);
    else triangles.push(a,a+1,b,a+1,b+1,b);
  }
  // Two rolled edges per aperture. The first vertex lies on the sclera
  // and the last sits under the adjacent skin. The wet margin therefore
  // has actual width in profile, including halfway through a blink.
  const film=new T.BufferAttribute(new Float32Array(length*3),3);
  g.setAttribute("margin",film);
  for(let j=0;j<4;j++) for(let u=0;u<=segments;u++) for(let v=0;v<=edgeRows;v++) {
    const i=surfaceCount+(j*(segments+1)+u)*edgeCount+v;
    film.setXYZ(i,u/segments,v/edgeRows,j%2+1);
    if(v===edgeRows || u===segments) continue;
    const b=i+edgeCount;
    if(j===1 || j===2) triangles.push(i,b,i+1,i+1,b,b+1);
    else triangles.push(i,i+1,b,i+1,b+1,b);
  }
  g.setIndex(triangles);
  const m=new T.MeshStandardMaterial({roughness:.62,metalness:0});
  const blink={value:0},identity={value:new T.Vector2()};
  m.customProgramCacheKey=()=>"fitness-cornea";
  m.onBeforeCompile=shader=>{
    softShadow(shader);
    Object.assign(shader.uniforms,lids.uniforms,{
      ocularTraits:identity,eyeSkin:properties.skinRatio,iris:properties.iris,pupil:properties.pupil,ocularAxis:{value:axis},eyeBlink:blink,
    });
    eyeLight(shader);
  };
  const mesh=new T.Mesh(g,m);
  mesh.name="Corneas and sclerae";
  mesh.frustumCulled=false;
  mesh.receiveShadow=true;
  const head=lids.uniforms.skull.value;
  skin.skeleton.bones[head]!.add(mesh);
  mesh.matrixAutoUpdate=false;
  mesh.matrix.copy(skin.skeleton.boneInverses[head]!);

  const upper=new T.Vector3(),lower=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
  const p=skin.geometry.getAttribute("position");
  const lens=new T.Vector3(),prior=new T.Vector3(),toHead=new T.Matrix4();
  let revision=-1,oldH=0,oldV=0,tracking=false;
  const profile=lidDepth(segments,rows,pos);
  function bind(face: T.BufferGeometry|undefined) {
    if(profile.bind(face)) revision=-1;
  }
  function fit(q:Profile) {
    revision=-1;
    identity.value.set(1.5+q.face*7.471+q.asymmetry*2.027+q.sex*4.953,q.age/3);
    // Bind the centre using the shaped, fully open socket. It must not
    // slide down with the moving lid or turn about the iris itself.
    for(const {eye,centre} of sockets) {
      a.fromBufferAttribute(p,eye.upper[4]!);
      b.fromBufferAttribute(p,eye.lower[4]!);
      centre.copy(a).lerp(b,.438);
      centre.x+=eye.sign*.00005;
      centre.z+=.00117-apex;
    }
  }
  function move(amount:number,horizontal:number,vertical:number,target?:T.Vector3) {
    if(target) {
      // The camera and the head have both been positioned for this
      // frame. Cancel the whole ancestor transform, including body scale.
      // Its bind transform is static. A new slot translation changes
      // the world matrix even when the local matrix stays untouched.
      mesh.matrixWorldNeedsUpdate=true;
      mesh.updateWorldMatrix(true,false);
      lens.copy(target).applyMatrix4(toHead.copy(mesh.matrixWorld).invert());
    }
    if(revision===lids.revision && oldH===horizontal && oldV===vertical &&
      tracking===!!target && (!target || lens.equals(prior)) && blink.value===amount) return;
    tracking=!!target;
    if(target) prior.copy(lens);
    revision=lids.revision;
    oldH=horizontal;
    oldV=vertical;
    blink.value=amount;
    let i=0;
    for(let e=0;e<2;e++) {
      const {eye,centre}=sockets[e]!;
      const side=eye.sign,ray=axis[e]!;
      const pitch=vertical-.093*amount;
      const yaw=.82*horizontal-.019*side;
      if(target) eyeDirection(ray,lens,centre,side,amount);
      else ray.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
      const cx=capOffset*ray.x,cy=capOffset*ray.y,cz=capOffset*ray.z;
      for(let u=0;u<=segments;u++) {
        const t=u/segments;
        lidArc(upper,eye.top,9*t);
        lidArc(lower,eye.bottom,9*t);
        const extend=.00076*(Math.pow(t,8)-Math.pow(1-t,8));
        const corner=T.MathUtils.smoothstep(Math.min(t,1-t),0,.16);
        const atX=(upper.x+lower.x)*.5+side*extend;
        const ceiling=upper.y+.00125;
        const floor=Math.min(lower.y-.00125,ceiling-.0007);
        for(let v=0;v<=rows;v++) {
          const f=v/rows;
          const x=atX-centre.x,y=T.MathUtils.lerp(floor,ceiling,f)-centre.y;
          const r2=x*x+y*y;
          const qx=x-cx,qy=y-cy;
          const sclera=Math.sqrt(Math.max(0,globe*globe-r2));
          const outer=cz+Math.sqrt(Math.max(0,cap*cap-qx*qx-qy*qy));
          const membrane=T.MathUtils.lerp(lower.z,upper.z,f)-centre.z;
          const fill=1-T.MathUtils.smoothstep(r2,.000048,.000144);
          const front=T.MathUtils.lerp(membrane-.00117,Math.max(sclera,outer),fill);
          const under=Math.min(ceiling-y-centre.y,y+centre.y-floor);
          const opening=corner*T.MathUtils.smoothstep(under,.00002,.00258);
          const z=T.MathUtils.lerp(membrane-.00322,front,opening);
          pos.setXYZ(i,centre.x+x,centre.y+y,centre.z+z);
          orbital.setXYZ(i,x,y,z);
          // Use the smooth scleral field for diffuse light. The tear film
          // is shaded separately on the refractive cap in the pixel shader.
          normal.setXYZ(i,x,y,Math.max(.005,z));
          i++;
        }
      }
    }
    profile.scan();
    for(let e=0;e<2;e++) {
      const {eye,centre}=sockets[e]!;
      const side=eye.sign;
      for(let u=0;u<=segments;u++) {
        const index=e*(segments+1)+u,start=index*(rows+1),x=pos.getX(start);
        const t=u/segments,corner=T.MathUtils.smoothstep(Math.min(t,1-t),0,.16);
        const floor=pos.getY(start),ceiling=pos.getY(start+rows);
        const available=ceiling-floor-.0025;
        const seal=corner*(1.-T.MathUtils.smoothstep(amount,.79,.98));
        const mid=profile.ready ? profile.aperture(index) : 0;
        const a=profile.ready ? profile.contact(index,-1,mid) : floor+.00178;
        const b=profile.ready ? profile.contact(index,1,mid) : ceiling-.00166;
        const open=seal*T.MathUtils.smoothstep(b-a,.00002,.00078);
        const visible=seal*T.MathUtils.smoothstep(b-a,.00001,.00044);
        for(let sideId=0;sideId<2;sideId++) {
          const above=sideId===1,sign=above ? 1 : -1;
          const y0=above ? b : a;
          const root=surfaceCount+((e*2+sideId)*(segments+1)+u)*edgeCount;
          // Target a quarter mm meniscus, with the trailing edge buried
          // in the rolled lid. https://pubmed.ncbi.nlm.nih.gov/17873764/
          const width=open*Math.max(0,Math.min(available*.29,(b-a)*.32,above ? .00019 : .00028));
          const trailing=open*(above ? .00054 : .00063);
          const atZ=profile.sclera(index,y0);
          const anchor=profile.ready ? profile.outer(index,y0+sign*trailing*.85) : atZ+.00063;
          const skinZ=T.MathUtils.clamp(anchor,atZ-.00035,atZ+.00185);
          for(let v=0;v<edgeCount;v++) {
            const l=v/edgeRows;
            const y=y0+sign*T.MathUtils.lerp(-width,trailing,l);
            const light=profile.sclera(index,y);
            const at=profile.ready ? profile.outer(index,y) : 0;
            const border=T.MathUtils.smoothstep(l,.16,.44);
            const bed=T.MathUtils.lerp(light,T.MathUtils.clamp(at,atZ-.00046,skinZ+.00039),border);
            const arch=T.MathUtils.lerp(atZ,skinZ,l)+.00012*Math.sin(Math.PI*l);
            const front=Math.max(light,at);
            const contour=Math.min(front+.000146,Math.max(front+.000056,arch));
            const bridge=T.MathUtils.smoothstep(l,0,.19)*(1.-T.MathUtils.smoothstep(l,.67,1));
            const z=T.MathUtils.lerp(Math.max(light,bed)-.00013,contour,visible*bridge);
            pos.setXYZ(root+v,x,y,z);
            orbital.setXYZ(root+v,x-centre.x,y-centre.y,z-centre.z);
            normal.setXYZ(root+v,side*(t-.53),sign*(l-.57),.57);
          }
        }
      }
    }
    pos.needsUpdate=orbital.needsUpdate=normal.needsUpdate=true;
  }
  return {mesh,fit,move,bind};
}
