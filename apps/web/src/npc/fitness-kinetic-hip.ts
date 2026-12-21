import type { Stance } from "./fitness-kinetic-support";
import { softLimit } from "./fitness-kinetic-load";
import { pelvicVolume, volumeGLSL } from "./fitness-kinetic-volume";
import { seatConstraint, seatGLSL, seatShift } from "./fitness-tissue-seat";
import type { Profile } from "./roster";
import { closureGLSL, kneeClosure } from "./fitness-kinetic-knee";
import { medialContact, medialGLSL, panelContact, thighShare } from "./fitness-kinetic-adductors";
import { MathUtils, Matrix4, Vector3, Vector4, type SkinnedMesh } from "three";

const smooth=MathUtils.smoothstep,clamp=MathUtils.clamp;
const count=25,start=.615,dy=.03,dx=.067;
const cols=[-.1675,-.1005,-.0335,.0335,.1005,.1675];
type MotionField={sample(p:Vector3,out:Vector3):Vector3};
type Site={x:number;y:number;z:number;influence:number[]};
const weights=()=>new Array<number>(6).fill(0);

// Register six sagittal profiles on the front of the fitted torso and
// thighs. Intersect the triangles in the XY plane so the profiles do
// not depend on the density of vertices or on the clothing tessellation.
function lattice(mesh:SkinnedMesh,names:number[]) {
  const g=mesh.geometry,ix=g.index!,p=g.getAttribute("position");
  const ids=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
  const sites=cols.map(x=>Array.from({length:count},(_,i):Site=>({x,y:start+dy*i,z:0,influence:weights()})));
  for(let i=0;i<ix.count;i+=3) {
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    const ay=p.getY(a),by=p.getY(b),cy=p.getY(c);
    const lo=Math.max(0,Math.ceil((Math.min(ay,by,cy)-start)/dy));
    const hi=Math.min(count-1,Math.floor((Math.max(ay,by,cy)-start)/dy));
    if(lo>hi) continue;
    const az=p.getZ(a),bz=p.getZ(b),cz=p.getZ(c);
    if(Math.max(az,bz,cz)<.018) continue;
    const ax=p.getX(a),bx=p.getX(b),cx=p.getX(c),d=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
    if(Math.abs(d)<1e-10) continue;
    const left=Math.max(0,Math.ceil((Math.min(ax,bx,cx)-cols[0]!)/dx));
    const right=Math.min(5,Math.floor((Math.max(ax,bx,cx)-cols[0]!)/dx));
    for(let j=left;j<=right;j++) for(let k=lo;k<=hi;k++){
      const s=sites[j]![k]!;
      const u=((s.x-ax)*(cy-ay)-(s.y-ay)*(cx-ax))/d,v=((bx-ax)*(s.y-ay)-(by-ay)*(s.x-ax))/d;
      if(u<0 || v<0 || u+v>1) continue;
      const z=az*(1-u-v)+bz*u+cz*v;
      if(z<=s.z) continue;
      s.z=z;
      s.influence.fill(0);
      for(const id of [a,b,c]) {
        const f=id===a ? 1-u-v : id===b ? u : v;
        for(let h=0;h<4;h++) {
          const joint=names.indexOf(ids.getComponent(id,h));
          if(joint>=0)s.influence[joint]=s.influence[joint]!+f*w.getComponent(id,h);
        }
      }
    }
  }
  return sites;
}

// A post-skin contact correction. In each section, n points from
// the femur toward the spine, and b follows the fold out of the body.
// Separate opposing samples along n where they overlap in b. Bending
// and lateral expansion are approximations, not a material fit.
export function hipContact() {
  const contact=medialContact(),fold={sample:trunk},knee=kneeClosure(),pressure={sample};
  const panels=panelContact(contact.band);
  const table=new Float32Array(count*12);
  // Three rows contribute to a quadratic sample. Frames with the
  // thigh clear of the abdomen usually leave the distal rows empty.
  let first=.5,last=count-1.5;
  function extent() {
    let i=0,j=table.length-1;
    while(i<=j && !table[i]) i++;
    while(j>=i && !table[j]) j--;
    first=Math.floor(i/12)-1.5;
    last=Math.floor(j/12)+1.5;
  }
  const basis=new Matrix4(),flank=new Vector4(0,0,0,0);
  const seat=seatConstraint(basis);
  const active=[0,0];
  let body:SkinnedMesh,sites:Site[][],names:number[];
  const local=new Matrix4(),mats=Array.from({length:10},()=>new Matrix4());
  const upper=new Vector3(),origin=new Vector3(),across=new Vector3();
  const a=new Vector3(),b=new Vector3(),v=new Vector3(),q=new Vector3();
  const dirs=[new Vector3(),new Vector3()],radial=[new Vector3(),new Vector3()];
  const volume=pelvicVolume(dirs,radial,across);
  const line=()=>new Float64Array(count);
  const height=line(),depth=line(),lift=line(),e=line(),scratch=line();
  const legIds=[0,1],knees=legIds.map(()=>new Vector3());
  const support=[0,0],heel=new Vector3();
  const rest=new Vector3(),expanded=new Vector3(),delta=new Vector3();
  let surface:MotionField|undefined,breath:MotionField|undefined;
  function fit(mesh:SkinnedMesh,tissue?:MotionField,ribs?:MotionField,suit?:SkinnedMesh,detail=mesh,profile?:Profile,panel?:SkinnedMesh) {
    surface=tissue;
    breath=ribs;
    body=mesh;
    const id=(s:string)=>body.skeleton.bones.findIndex(b=>b.name===s);
    names=["RightUpLeg","LeftUpLeg","Hips","Spine","Spine1","Spine2"].map(id);
    legIds[0]=id("RightLeg");
    legIds[1]=id("LeftLeg");
    sites=lattice(mesh,names);
    names.push(...legIds);
    contact.fit(mesh,names,surface,suit);
    names.push(id("RightFoot"),id("LeftFoot"));
    panels.fit(panel,names);
    seat.fit(mesh,names,tissue ? profile : undefined);
    volume.fit(mesh,names,!!(tissue && profile));
    knee.fit(mesh,names,detail);
  }
  function move(roll:Vector4,ground=-(body?.parent?.position.y??0),stance?:Stance) {
    flank.w=0;
    if(!body) return;
    const rig=body.skeleton;
    local.copy(body.bindMatrixInverse);
    function point(id:number,o:Vector3){
      return o.setFromMatrixPosition(rig.bones[id]!.matrixWorld).applyMatrix4(local);
    }
    point(names[2]!,origin);
    point(names[4]!,upper).sub(origin).normalize();
    point(names[1]!,a);point(names[0]!,b);
    across.subVectors(a,b).normalize();
    upper.addScaledVector(across,-across.dot(upper)).normalize();
    for(let i=0;i<2;i++) {
      const lower=point(legIds[i]!,knees[i]!);
      const kneeling=1-smooth(lower.y-ground,.116,.241);
      lower.sub(i ? a : b);
      lower.addScaledVector(across,-across.dot(lower)).normalize();
      active[i]=smooth(Math.PI-upper.angleTo(lower),.48,1.45);
      const d=dirs[i]!.subVectors(upper,lower).normalize();
      const f=radial[i]!.crossVectors(across,d).normalize();
      d.toArray(basis.elements,i*8);
      f.toArray(basis.elements,i*8+4);
      // In the bisector frame this projection is the sine of half
      // the signed flexion angle. A trailing leg retains its fold.
      const flex=lower.dot(f);
      basis.elements[i*4+3]=1-smooth(flex,.064,.704);
      // A bent leg in flight bears little weight. Use foot height to
      // distinguish it from a supported bend, and pelvis-to-heel
      // separation for the transfer onto the shins in kneeling poses.
      point(names[8+i]!,heel);
      const planted=1-smooth(heel.y-ground,.093,.189);
      const bulk=smooth(basis.elements[11],.08,.191);
      const gap=(i ? a : b).distanceTo(heel);
      const seated=1-smooth(gap,.16+.036*bulk,.276+.058*bulk);
      const bend=smooth(flex,.092,.645);
      let drive=.6*planted*bend;
      if(stance?.weight) {
        // Seat sites are ordered right then left. A planted hip
        // stabilizes the pelvis even with the knee nearly straight.
        const activity=stance.effort.getComponent(1-i);
        const force=stance.load.getComponent(1-i);
        const pressure=(.29+.3*bend)*activity+.17*bend*(1-Math.exp(-force));
        drive+=stance.weight*(pressure-drive);
      }
      support[i]=kneeling*seated+(1-kneeling)*drive;
    }

    for(let i=0;i<names.length;i++) {
      const id=names[i]!;
      mats[i]!.multiplyMatrices(local,rig.bones[id]!.matrixWorld).multiply(rig.boneInverses[id]!).multiply(body.bindMatrix);
    }
    if(active[0] || active[1]) solve(roll);
    volume.move(mats,upper,roll);
    seat.move(mats,roll,support,surface,volume);
    contact.move(across,origin,knees,mats,fold,roll);
    knee.move(mats,roll,point,pressure,surface,ground);
    panels.move(mats,roll,knee,pressure,surface);
  }
  function solve(roll:Vector4) {
    let flux=0;
    for(let j=0;j<cols.length;j++) {
      const i=j<3 ? 0 : 1;
      const d=dirs[i]!,f=radial[i]!;
      const row=sites[j]!;
      height.fill(0);depth.fill(0);lift.fill(0); e.fill(0);
      let pressure=0;
      for(let k=0;k<count;k++) {
        const {x,y,z,influence:w}=row[k]!;
        if(!z)continue;
        const leg=w[0]!+w[1]!,frac=thighShare(y,z,roll,w[1]!,w[0]!);
        // Follow the render order. Inhalation expands the material before
        // the blended joint rotation. Inertial motion is in posed space.
        rest.set(x,y,z);
        expanded.copy(rest);
        if(breath && y>.963) expanded.add(breath.sample(rest,delta));
        v.setScalar(0);
        let total=0;
        for(let t=0;t<6;t++) {
          if(!w[t])continue;
          const weight=w[t]!*(t<2 ? frac/Math.max(.0001,leg) : (1-frac)/Math.max(.0001,1-leg));
          v.addScaledVector(q.copy(expanded).applyMatrix4(mats[t]!),weight);
          total+=weight;
        }
        if(total<.01) continue;
        v.divideScalar(total).sub(origin);
        if(surface) v.add(surface.sample(rest,delta));
        height[k]=v.dot(d);depth[k]=v.dot(f);
      }
      const activation=active[i]!;
      for(let k=0;k<count;k++) {
        pressure=Math.max(pressure,smooth(row[k]!.z,.14,.265));
      }
      // Project unilateral thigh / lower trunk constraints. Tangential
      // relaxation spreads each impulse to its two material neighbors.
      // Start at rest on every seek, including reverse playback.
      // The lateral pair also carries the seam allowance beyond the
      // last sample. Include that clearance before fading at the flank.
      const seam=(j===0 || j===5) ? smooth(activation,.72,1)*pressure*.78 : 0;
      for(let pass=0;pass<4;pass++) {
        for(let lo=2;lo<=9;lo++) {
          if(!row[lo]!.z)continue;
          for(let hi=10;hi<=21;hi++) {
            if(!row[hi]!.z || hi-lo<3) continue;
            const margin=(.019+.019*seam)*smooth(hi-lo,2,7);
            const gap=height[hi]!-height[lo]!+lift[hi]!-lift[lo]!;
            if(gap>=margin)continue;
            const cross=1-smooth(Math.abs(depth[hi]!-depth[lo]!),.012+.008*seam,.044+.021*seam);
            const load=.46*cross*(margin-gap)*activation;
            lift[lo]=lift[lo]!-load;
            lift[hi]=lift[hi]!+load;
          }
        }
        scratch.set(lift);
        for(let k=1;k<count-1;k++)lift[k]=.5*scratch[k]!+.25*(scratch[k-1]!+scratch[k+1]!);
      }
      // Round the lower abdominal turn as the spine and thigh close.
      // Smooth the two coordinates independently in the moving frame.
      for(let k=9;k<=19;k++) {
        if(!depth[k-2] || !depth[k+2] || !depth[k]) continue;
        const a=.78*activation*pressure*smooth(k,10,12)*(1-smooth(k,15,17));
        lift[k]=lift[k]!+a*(.5*(height[k-2]!+height[k+2]!)-height[k]!);
        e[k]=a*(.5*(depth[k-2]!+depth[k+2]!)-depth[k]!);
      }
      // Limit local compression along the lower trunk, where the
      // spine and pelvis can fold a short span back on itself. Use
      // a chord of the upper panel as its current tangent. Equal and
      // opposite pair shifts keep the centre of the span stationary.
      if(activation>.42 && pressure>0 && depth[10] && depth[17]) {
        const dh=height[17]!-height[10]!+lift[17]!-lift[10]!;
        const dz=depth[17]!-depth[10]!+e[17]!-e[10]!;
        const n=Math.max(.024,Math.hypot(dh,dz));
        const u=dh/n,v=dz/n;
        const gain=.42*smooth(activation,.42,1)*pressure;
        for(let pass=0;pass<5;pass++) for(let j=0;j<9;j++) {
          const k=pass%2===0 ? 9+j : 17-j;
          if(!depth[k] || !depth[k+1])continue;
          const span=u*(height[k+1]!-height[k]!+lift[k+1]!-lift[k]!)
            +v*(depth[k+1]!-depth[k]!+e[k+1]!-e[k]!);
          const target=.015*smooth(k,8,12)*(1-smooth(k,14,18));
          const d=Math.max(0,target-span)*gain;
          lift[k]=lift[k]!-u*d;
          lift[k+1]=lift[k+1]!+u*d;
          e[k]=e[k]!-v*d;
          e[k+1]=e[k+1]!+v*d;
        }
      }
      // The anterior surface can double back during a downward impact.
      // Enforce a minimum axial span along the spine as well as the
      // chord. Carry the reaction up the abdomen, then release it
      // across the lower ribs instead of pressing back into the thigh.
      if(activation>.42 && pressure>0) {
        const u=upper.dot(d),v=upper.dot(f);
        const gain=smooth(activation,.42,1)*pressure;
        let needed=0;
        for(let k=11;k<22;k++) {
          if(!depth[k] || !depth[k+1]) {needed=0;continue;}
          const span=u*(height[k+1]!-height[k]!+lift[k+1]!-lift[k]!)
            +v*(depth[k+1]!-depth[k]!+e[k+1]!-e[k]!);
          const target=.36*dy*smooth(k,10,12)*(1-smooth(k,16,21));
          const delta=Math.max(needed*(.9-.37*smooth(k,18,22)),(target-span)*gain);
          needed=Math.min(dy,delta);
          lift[k+1]=lift[k+1]!+u*needed;
          e[k+1]=e[k+1]!+v*needed;
        }
      }
      // Sweep the sagittal ribbon. The midpoint area change per
      // sample is dN * deltaB - dB * deltaN, integrated across X.
      const offset=4*(i ? j-3 : 2-j)+2*i;
      for(let k=0;k<count;k++) {
        table[k*12+offset]=lift[k]!;
        table[k*12+offset+1]=e[k]!;
        if(!depth[k-1] || !depth[k] || !depth[k+1]) continue;
        const dz=depth[k+1]!-depth[k-1]!+.5*(e[k+1]!-e[k-1]!);
        const dh=height[k+1]!-height[k-1]!+.5*(lift[k+1]!-lift[k-1]!);
        flux+=.5*dx*(dh*e[k]!-dz*lift[k]!);
      }
    }
    // Redistribute swept volume over an estimated 0.116 m² of flank
    // area. Keep the response linear until the last 3 mm of travel.
    const travel=-flux/.116;
    const bulge=Math.sign(travel)*softLimit(Math.abs(travel),.008,.003);
    extent();
    flank.set(across.x*bulge,across.y*bulge,across.z*bulge,1);
  }
  function trunk(p:Vector3,out:Vector3) {
    out.setScalar(0);
    const v=(p.y-start)/dy;
    const taper=1-smooth(Math.abs(p.x),.194,.27);
    if(!flank.w || v<=.5 || v>=count-1.5 || !taper) return out;
    const side=smooth(p.y,.68,.842)*(1-smooth(p.y,1.096,1.26))*smooth(Math.abs(p.x),.033,.163);
    out.set(flank.x,flank.y,flank.z).multiplyScalar(Math.sign(p.x)*side*(1-smooth(p.z,.097,.194)));
    if(p.z>.03 && v>first && v<last) {
      const end=smooth(v,.5,2.5)*(1-smooth(v,count-4.5,count-1.5));
      const t=clamp((p.x-cols[0]!)/dx,0,5);
      const i=Math.min(4,Math.floor(t)),k=Math.round(v),u=v-k;
      const w=smooth(p.z,.03,.11)*end;
      const before=.5*(.5-u)**2,after=.5*(.5+u)**2;
      const middle=1-before-after;
      for(let j=i;j<=i+1;j++) {
        const gain=w*(1-Math.abs(t-j)),side=j<3 ? 0 : 1;
        const m=12*k+4*(side ? j-3 : 2-j)+2*side;
        const n=before*table[m-12]!+after*table[m+12]!+middle*table[m]!;
        const d=before*table[m-11]!+after*table[m+13]!+middle*table[m+1]!;
        out.addScaledVector(dirs[side]!,gain*n).addScaledVector(radial[side]!,gain*d);
      }
    }
    return out.multiplyScalar(taper);
  }
  function sample(p:Vector3,out:Vector3) {
    return volume.sample(p,seatShift(p,contact.shift(p,trunk(p,out)),basis,seat.balance));
  }
  return {fit,move,sample,table,basis,flank,band:contact.band,knee,seatBalance:seat.balance,expansion:volume.amount};
}

// Packed per row as three vec4 samples. XY and ZW hold (n,b)
// displacement for the negative and positive sides respectively.
export const hipGLSL=`
  uniform vec4 hipSamples[${count*3}],hipFlank;
  uniform mat4 hipBasis;
  vec4 hipColumn(int i,vec3 w) {
    return hipSamples[i-3]*w.x+hipSamples[i]*w.y+hipSamples[i+3]*w.z;
  }
  vec3 foldCorrection(vec3 p) {
    float v=(p.y-${start})/${dy};
    float x=abs(p.x);
    if(hipFlank.w<.5 || v<=.5 || v>=${count-1.5} || x>=.27) return vec3(0.);
    float side=smoothstep(.68,.842,p.y)*(1.-smoothstep(1.096,1.26,p.y))*smoothstep(.033,.163,x);
    vec3 offset=hipFlank.xyz*sign(p.x)*side*(1.-smoothstep(.097,.194,p.z));
    if(p.z>.03) {
      float t=clamp(x/${dx}-.5,0.,2.);
      int col=t<1. ? 0 : 1;
      float row=floor(v+.5),u=v-row;
      float a=.5*(.5-u)*(.5-u),b=.5*(.5+u)*(.5+u);
      vec3 w=vec3(a,1.-a-b,b);
      int i=3*int(row)+col;
      vec4 q=mix(hipColumn(i,w),hipColumn(i+1,w),t-float(col));
      float positive=clamp(p.x/${dx}+.5,0.,1.);
      float falloff=smoothstep(.5,2.5,v)*(1.-smoothstep(${count-4.5},${count-1.5},v));
      offset+=(hipBasis*(q*vec4(vec2(1.-positive),vec2(positive)))).xyz*falloff*smoothstep(.03,.11,p.z);
    }
    return offset*(1.-smoothstep(.194,.27,x));
  }
  ${volumeGLSL}
  ${seatGLSL}
  ${medialGLSL}
  ${closureGLSL}
  vec3 hipCorrection(vec3 p) {
    return foldCorrection(p)+medialShift(p)+seatShift(p)+pelvicShift(p);
  }
`;
