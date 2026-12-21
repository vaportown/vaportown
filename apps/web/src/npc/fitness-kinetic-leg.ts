import { MathUtils, Matrix3, Matrix4, Vector3, type SkinnedMesh } from "three";
import { legInfluence } from "./fitness-kinetic-influence";
import { thighShare } from "./fitness-kinetic-adductors";
import { kneeWidth, patellaSpan } from "./fitness-knee-light";
import { fittedBottom } from "./fitness-underwear";
import { patterns } from "./fitness-patterns";
import type { Profile } from "./roster";
import type { bindContours } from "./fitness-layers";

type Field=ReturnType<typeof bindContours>;
const smooth=MathUtils.smoothstep,clamp=MathUtils.clamp;
const bell=(x:number)=>Math.exp(-x*x);

function ribbon(distance:number,width:number) {
  const t=(distance-.0025)/width;
  return bell(t)-(bell((t-1.94)/1.5)+bell((t+1.94)/1.5))/3;
}

type Outfit=Pick<Profile,"top"|"bottom"|"surface">;
const show=()=>true,hide=()=>false;

// Match the fragment cuts on the thigh. The sport shorts and jacket
// inherit a complete copy of the suit, even below their visible hems.
// Keep triangles that straddle a cut by testing all three corners.
export function legCoverage(mesh:SkinnedMesh,profile:Outfit):(i:number)=>boolean {
  if(!mesh.visible) return hide;
  const {top,bottom,complete}=patterns(profile);
  const g=mesh.geometry,p=g.getAttribute("position"),uv=g.getAttribute("uv");
  const base=!complete && !bottom && !fittedBottom(profile.bottom);
  if(mesh.name==="Skin surface" || mesh.name==="Knee surface" || mesh.name==="Training body") {
    if(profile.surface) return show;
    if(base) return hide;
    const cover=g.getAttribute("covered");
    return cover ? i=>cover.getX(i)<=.95 : show;
  }
  if(profile.surface) return hide;
  if(mesh.name==="Shorts") {
    if(!base) return hide;
    if(profile.bottom===1) return i=>uv.getY(i)>=.431 && p.getY(i)>=.694+.032*smooth(Math.abs(p.getX(i)),.143,.21);
    return profile.bottom>=3 ? show : hide;
  }
  if(mesh.name==="Compression shorts" || mesh.name==="Thong") return !complete && fittedBottom(profile.bottom) ? show : hide;
  if(mesh.name==="Lower garment") return bottom ? show : hide;
  if(mesh.name==="Upper garment") return top ? show : hide;
  if(mesh.name.includes("casualsuit")) {
    if(!base) return hide;
    return profile.bottom<=1 ? i=>uv.getY(i)>=.431 : show;
  }
  return hide;
}

// Sample in posed mesh coordinates, as with applyBoneTransform. Prepare
// after the fitted field and cloth have moved. The evaluator tracks the
// current geometry so changes to the cut do not require a new palette.
export function legEvaluator(mesh:SkinnedMesh,field:Field,profile?:Outfit) {
  const graded=profile && patterns(profile);
  const panel=mesh.name==="Lower garment" ? graded?.bottom : mesh.name==="Upper garment" ? graded?.top : undefined;
  const free=panel?.cut==="dress" || panel?.cut==="skirt";
  const wrap=!panel || panel.cut==="trousers" || panel.cut==="one-piece";
  const shorts=mesh.name==="Shorts";
  const palette=mesh.skeleton.bones.map(()=>new Matrix4());
  const direction=palette.map(()=>new Vector3());
  const rest=new Vector3(),ref=new Vector3(),atlas=new Vector3(),tmp=new Vector3();
  const local=new Vector3(),shift=new Vector3(),origin=new Vector3(),delta=new Vector3();
  const rotation=new Matrix3(),ids=new Array<number>(4),weights=new Array<number>(4);
  const roll=field.roll.value;
  let g=mesh.geometry;
  const materialField=legInfluence(field);
  function prepare() {
    g=mesh.geometry;
    first=-1;
    materialField.prepare(g);
    const rig=mesh.skeleton;
    for(let i=0;i<rig.bones.length;i++) {
      const joint=palette[i]!;
      joint.multiplyMatrices(mesh.bindMatrixInverse,rig.bones[i]!.matrixWorld)
        .multiply(rig.boneInverses[i]!).multiply(mesh.bindMatrix);
      direction[i]!.setFromMatrixColumn(joint,2).normalize();
    }
  }
  function distribute(r:Vector3,mass:number[]) {
    if(r.y<=.666 || r.y>=1.114) return;
    let left=0,right=0;
    for(let k=0;k<4;k++) {
      if(ids[k]===roll.x) left+=mass[k]!;
      if(ids[k]===roll.y) right+=mass[k]!;
    }
    const leg=left+right;
    if(leg<=0) return;
    const share=thighShare(r.y,r.z,roll,left,right);
    const limb=share/Math.max(.0001,leg),hip=(1-share)/Math.max(.0001,1-leg);
    let sum=0;
    for(let k=0;k<4;k++) {
      const id=ids[k]!;
      mass[k]=mass[k]!*(id===roll.x || id===roll.y ? limb : hip);
      sum+=mass[k]!;
    }
    if(sum>0) for(let k=0;k<4;k++) mass[k]=mass[k]!/sum;
  }
  function blend(i:number) {
    const bone=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
    for(let k=0;k<4;k++) {
      ids[k]=bone.getComponent(i,k);
      weights[k]=w.getComponent(i,k);
    }
    distribute(rest,weights);
    const a=rotation.elements,b=palette[ids[0]!]!.elements,f=weights[0]!;
    a[0]=f*b[0];a[1]=f*b[1];a[2]=f*b[2];
    a[3]=f*b[4];a[4]=f*b[5];a[5]=f*b[6];
    a[6]=f*b[8];a[7]=f*b[9];a[8]=f*b[10];
    origin.set(f*b[12],f*b[13],f*b[14]);
    for(let k=1;k<4;k++) {
      const amount=weights[k]!;
      if(!amount) continue;
      const t=palette[ids[k]!]!.elements;
      a[0]+=amount*t[0];a[1]+=amount*t[1];a[2]+=amount*t[2];
      a[3]+=amount*t[4];a[4]+=amount*t[5];a[5]+=amount*t[6];
      a[6]+=amount*t[8];a[7]+=amount*t[9];a[8]+=amount*t[10];
      origin.x+=amount*t[12];origin.y+=amount*t[13];origin.z+=amount*t[14];
    }
  }
  let first=-1,second=-1,angle=0,sine=0,ratio=0;
  function arc(r:Vector3,out:Vector3,dw=0) {
    const h=r.y;
    if(h<=.355 || h>=.672 || !weights[0] || !weights[1]) return;
    const radius=patellaSpan(r.z);
    if(!radius) return;
    const a=direction[ids[0]!]!,b=direction[ids[1]!]!;
    if(ids[0]!==first || ids[1]!==second) {
      first=ids[0]!;second=ids[1]!;
      angle=Math.acos(clamp(a.dot(b),-.99999,.99999));
      sine=Math.sin(angle);
      ratio=.45+.19*smooth(angle,.48,1.58);
    }
    const track=bell((h-.515)/.055)*bell((Math.abs(r.x)-.136)/.042);
    const turn=clamp(weights[1]+dw+.62*(ratio-.5)*track,0,1);
    const span=radius*(1-smooth(Math.abs(h-.514),.127,.154));
    out.addScaledVector(a,span*(Math.sin((1-turn)*angle)/sine-weights[0]+dw))
      .addScaledVector(b,span*(Math.sin(turn*angle)/sine-weights[1]-dw));
  }
  // Carry the facing of a turned hem and the compression mark under it
  // along the same two tangents as trunkLight. Their direction changes
  // substantially at deep flexion even when the rest normal is smooth.
  const u=new Vector3(),v=new Vector3(),a=new Vector3(),b=new Vector3(),normal=new Vector3();
  const at=new Vector3(),p=new Vector3(),q=new Vector3(),base=new Vector3(),near=new Vector3();
  const point=new Vector3(),arcShift=new Vector3(),material=new Vector3(),change=new Vector3();
  const lengthShift=new Vector3(),face=new Vector3();
  const trial=new Array<number>(4),bias=new Vector3();
  function tangent(i:number,axis:Vector3,axisField:"jointX"|"jointY",out:Vector3) {
    const step=.00064;
    at.copy(rest).addScaledVector(axis,step);
    const w=g.getAttribute("skinWeight");
    change.fromBufferAttribute(g.getAttribute(axisField),i);
    trial[0]=w.getX(i)-step*(change.x+change.y+change.z);
    trial[1]=w.getY(i)+step*change.x;
    trial[2]=w.getZ(i)+step*change.y;
    trial[3]=w.getW(i)+step*change.z;
    distribute(at,trial);
    const site=i+g.getAttribute("position").count*(axisField==="jointX" ? 1 : 2);
    materialField.sample(site,at,atlas,out);
    out.add(at).add(lengthShift).sub(material).applyMatrix3(rotation);
    out.add(field.hinge.sample(at,q)).add(materialField.tissue(site,at,q)).sub(bias);
    for(let k=1;k<4;k++) {
      const diff=trial[k]!-weights[k]!;
      if(diff) out.addScaledVector(q.copy(material).applyMatrix4(palette[ids[k]!]!).sub(base),diff);
    }
    out.divideScalar(step);
  }
  function transport(axis:Vector3,out:Vector3,gain:number) {
    const step=.00052;
    at.copy(rest).addScaledVector(axis,step);
    p.copy(point).addScaledVector(out,step);
    field.hinge.knee.sample(at,p,q);
    out.addScaledVector(q.sub(near),gain/step);
    const h=point.y+near.y-field.ground.value;
    if(rest.y>.31 && rest.y<.673 && h<.014) out.y*=Math.exp((h-.014)/.013);
  }
  // Differentiate the same curved blend used at the patella. The
  // pressure at the back of the hem depends on its deformed normal.
  function kneeTangent(axis:Vector3,out:Vector3) {
    const step=.000002;
    const side=rest.x>0 ? 0 : 1;
    const levels=field.frames.bendHeight.value[side]!,leg=field.frames.bendAxis.value[side]!;
    at.copy(rest).addScaledVector(axis,step);
    const w=kneeWidth(rest.z),next=kneeWidth(at.z);
    const dw=smooth(rest.y-levels.x,-w,w)-smooth(at.y-levels.x,-next,next);
    const length=axis.y*step*(rest.y>levels.x ? levels.y : levels.z);
    out.copy(axis).multiplyScalar(step).addScaledVector(leg,(length-dw)*field.shift.value).applyMatrix3(rotation);
    p.copy(rest).add(lengthShift);
    q.copy(p).applyMatrix4(palette[ids[1]!]!).sub(p.applyMatrix4(palette[ids[0]!]!));
    out.addScaledVector(q,dw);
    arc(at,q.setScalar(0),dw);
    out.add(q.sub(arcShift)).divideScalar(step);
  }
  function contactAxis(i:number,face:Vector3,tape:boolean) {
    const h=rest.y,gradient=g.getAttribute("jointX");
    normal.copy(face).applyMatrix3(rotation);
    if(tape) normal.normalize();
    const top=h>.633 && gradient?.getW(i)===-3;
    if(!top && tape) return normal;
    if(Math.abs(face.y)>.85) u.set(1,0,0); else u.set(0,1,0);
    u.cross(face).normalize();
    v.crossVectors(face,u);

    point.copy(material).applyMatrix3(rotation).add(origin).add(arcShift).add(bias);
    const gain=tape && delta.lengthSq()>0 ? .22 : 1;
    const loaded=field.hinge.knee.frames[rest.x>0 ? 1 : 0]!.elements[3]>0;
    if(loaded) field.hinge.knee.sample(rest,point,near);
    if(!tape && h<.671) {
      a.copy(u).applyMatrix3(rotation);
      b.copy(v).applyMatrix3(rotation);
      const bent=weights[0] && weights[1];
      if(bent) {
        kneeTangent(u,a);
        kneeTangent(v,b);
      }
      if(loaded) {
        transport(u,a,1);
        transport(v,b,1);
      }
      if((bent || loaded) && q.crossVectors(a,b).lengthSq()>.00001) normal.copy(q).normalize();
    }
    if(top) {
      base.copy(material).applyMatrix4(palette[ids[0]!]!);
      tangent(i,u,"jointX",a);
      tangent(i,v,"jointY",b);
      if(loaded) {
        transport(u,a,gain);
        transport(v,b,gain);
      }
      if(q.crossVectors(a,b).lengthSq()>.00001) normal.lerp(q.normalize(),smooth(h,.633,.671));
    }
    return normal.normalize();
  }
  function pose(i:number,out:Vector3) {
    rest.fromBufferAttribute(g.getAttribute("position"),i);
    const h=rest.y,cut=g.getAttribute("cutPosition");
    if(cut) ref.fromBufferAttribute(cut,i);
    else ref.copy(rest);
    blend(i);
    const proximity=g.getAttribute("proximity"),length=g.getAttribute("segmentOffset");
    if(proximity) atlas.fromBufferAttribute(proximity,i);
    else atlas.setScalar(0);
    materialField.sample(i,rest,atlas,local);
    local.add(rest);
    if(length && field.shift.value) lengthShift.fromBufferAttribute(length,i).multiplyScalar(field.shift.value);
    else lengthShift.setScalar(0);
    material.copy(local.add(lengthShift));
    const band=g.getAttribute("baseCut");
    const elastic=field.elastic.value;
    const d=band && elastic.y>0 ? band.getY(i) : 1;
    const hem=Math.abs(d)<.075 && h>.53 && h<.78;
    if(hem) {
      face.fromBufferAttribute(g.getAttribute("normal"),i);
      const grip=.68+.22*elastic.w;
      const press=.001*smooth(h,.56,.621)*grip*ribbon(d,.015+.004*elastic.w);
      local.addScaledVector(face,-press);
    }
    const drape=g.getAttribute("draped"),motion=g.getAttribute("clothDelta");
    const ease=shorts ? (1-.93*smooth(h,.947,1.012))*(1-smooth(h,.991,1.016)) : 1;
    if(drape) local.addScaledVector(tmp.fromBufferAttribute(drape,i),ease);
    if(ref.y>.963) local.add(field.breath.sample(ref,tmp));
    out.copy(local).applyMatrix3(rotation).add(origin);
    if(drape && motion) out.addScaledVector(tmp.fromBufferAttribute(motion,i),ease);
    if(wrap) {
      arc(rest,arcShift.setScalar(0));
      out.add(arcShift);
    }
    // Retain the centre sample for both differentials under a tight hem.
    out.add(field.hinge.sample(ref,bias));
    const tape=g.getAttribute("bindingDelta");
    if(tape) {
      delta.fromBufferAttribute(tape,i);
      local.copy(ref).addScaledVector(delta,-.78);
      tmp.copy(out).addScaledVector(delta.applyMatrix3(rotation),-.78);
    } else {
      local.copy(ref);
      tmp.copy(out);
    }
    out.add(field.hinge.knee.sample(local,tmp,delta));
    // Beyond the hip a flowing garment carries its own simulated
    // motion. Fade the body correction using the sewn rest height.
    if(free) {
      const release=smooth(ref.y,.76,.928)-1;
      out.addScaledVector(bias,release).addScaledVector(delta,release);
    }
    const height=out.y-field.ground.value;
    if(wrap && (panel || h>.31) && h<.673 && height<.014)
      out.y=field.ground.value+.001+.013*Math.exp((height-.014)/.013);
    out.addScaledVector(materialField.tissue(i,ref,shift),free ? smooth(ref.y,.72,.928) : 1);
    bias.add(shift);

    if(hem && rest.z<.076) {
      const rear=1-smooth(rest.z,.006,.076),inside=1-smooth(Math.abs(rest.x),.068,.142);
      const press=1-(rest.x>0 ? roll.z : roll.w);
      const fold=field.hinge.knee.frames[rest.x>0 ? 1 : 0]!.elements[3];
      const release=smooth(h,.53,.596)*(1-smooth(h,.712,.78));
      const load=Math.max(fold,.65*press)*rear*(.00077+.00137*inside)*release*ribbon(d,.017);
      if(load) out.addScaledVector(contactAxis(i,face,false),-load);
    }

    // The turned edge of a compression panel has a small outward
    // allowance. Transport its backing direction with the joint blend.
    const pattern=g.getAttribute("pattern"),lining=g.getAttribute("lining");
    if(pattern && lining) {
      const x=pattern.getX(i),y=pattern.getY(i),z=pattern.getZ(i);
      const press=1-(x>0 ? roll.z : roll.w);
      const front=smooth(z,.044,.121),rear=1-smooth(z,.003,.075);
      const fold=field.hinge.knee.frames[x>0 ? 1 : 0]!.elements[3];
      const leg=smooth(y,.66,.723)*(1-smooth(y,.816,.889));
      const ease=rear*Math.max(press*.67,fold)*(1-smooth(y,.661,.733));
      const rim=1-smooth(y,.651,.704);
      const give=press*front*(.00128*leg+.00048*rim)+.00088*ease;
      if(give) {
        if(tape) delta.fromBufferAttribute(tape,i);
        else delta.setScalar(0);
        out.addScaledVector(contactAxis(i,face.fromBufferAttribute(lining,i),true),give);
      }
    }
    return out;
  }
  return {prepare,pose};
}
