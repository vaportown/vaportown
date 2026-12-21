import * as T from "three";
import type { Profile } from "./roster";
import { adiposity } from "./fitness-physique";
import { digits, tendonAxis } from "./fitness-foot-shape";

const {smoothstep:smooth,clamp}=T.MathUtils;
const bell=(x:number)=>Math.exp(-x*x);

// Shape derivatives in the same frame as the resting toe chart. A
// heel pad widens transversely as it flattens. At toe-off a lifted
// arch, moving metatarsal heads and the Achilles have different axes.
function landmarks(g:T.BufferGeometry) {
  const p=g.getAttribute("headRest"),digitsAt=g.getAttribute("toePad");
  const array=()=>new Float32Array(p.count);
  const heelX=array(),heelZ=array(),ballX=array(),arch=array(),toeZ=array(),toeY=array();
  const lever=array(),point=array(),tendon=array(),anterior=array(),achilles=array(),roll=array();
  const bow=array(),malleolus=array(),padArea=array();
  const area=new Float64Array(10);
  // Use projected triangle area, so a seam or a denser row of
  // vertices cannot turn a grazing toe into a fully loaded one.
  const faces=g.index!;
  for(let i=0;i<faces.count;i+=3) {
    const a=faces.getX(i),b=faces.getX(i+1),c=faces.getX(i+2);
    if(digitsAt.getZ(a)<0 && digitsAt.getZ(b)<0 && digitsAt.getZ(c)<0) continue;
    const ax=p.getX(a),az=p.getZ(a);
    const share=Math.abs((p.getX(b)-ax)*(p.getZ(c)-az)-(p.getZ(b)-az)*(p.getX(c)-ax))/6;
    padArea[a]!+=share;
    padArea[b]!+=share;
    padArea[c]!+=share;
  }
  for(let i=0;i<p.count;i++) {
    const sign=Math.sign(p.getX(i)),x=Math.abs(p.getX(i)),h=p.getY(i),z=p.getZ(i);
    const off=x-.197;
    const soft=1-smooth(h,.003,.031);
    const heel=soft*(1-smooth(z,.013,.053));
    heelX[i]=sign*.00197*heel*clamp(off/.026,-1,1);
    heelZ[i]=.00153*heel*clamp((z+.007)/.032,-1,1);
    const pad=soft*smooth(z,.071,.127);
    ballX[i]=sign*.00146*pad*clamp(off/.042,-1,1);
    arch[i]=bell((z-.064)/.047)*(1-smooth(x,.164,.221))*(1-smooth(h,.045,.081));
    bow[i]=bell((z-.056-.13*off)/.037)*(1-smooth(h,.018,.052))*(.55+.45*smooth(off,-.014,.031));
    const ankle=smooth(h,.031,.065)*(1-smooth(h,.08,.109));
    anterior[i]=ankle*smooth(z,.04,.065)*bell((h+.17*off-.079)/.0084);
    // As the ankle points, the back of the enlarged heel otherwise
    // sweeps past the tendon and doubles back through the joint.
    point[i]=smooth(h,-.008,.043)*(1-smooth(h,.06,.107))*(1-smooth(z,-.02,.019));
    achilles[i]=ankle*(1-smooth(z,-.02,-.011))*bell(off/.0074);
    malleolus[i]=sign*ankle*bell((z-.014)/.023)*Math.tanh(off/.015);
    const dorsal=smooth(h,.015,.036)*smooth(z,.035,.081)*(1-smooth(z,.129,.158));
    if(dorsal) for(let k=0;k<digits.length;k++) {
      const d=digits[k]!;
      const center=tendonAxis(z,k,d.x,d.base);
      tendon[i]!+=dorsal*(1-.095*k)*bell((x-center)/.00335);
    }
    roll[i]=bell((z-.137+.013*smooth(x,.199,.244))/.021)*smooth(h,.01,.031);
    const id=digitsAt.getZ(i);
    if(id<0) continue;
    const v=digitsAt.getY(i),blend=digitsAt.getW(i),d=digits[id]!;
    // The proximal toe stays on the forefoot. The distal phalanx
    // rotates about the same joint that carries the transverse crease.
    const span=d.end-d.base;
    const weight=blend*(1-smooth(v,.45*span,.81*span));
    toeY[i]=weight*(h-(id===0 ? .0126 : .0096-.00038*id));
    toeZ[i]=weight*(.64*span-v);
    lever[i]=blend*(1-smooth(v,.36*span,.91*span));
    padArea[i]!*=lever[i]!*(1-smooth(h,.004,.0098));
    area[id+(sign<0 ? 5 : 0)]!+=padArea[i]!;
  }
  for(let i=0;i<p.count;i++) {
    const id=digitsAt.getZ(i);
    if(id<0 || !padArea[i]) continue;
    const digit=id+(p.getX(i)<0 ? 5 : 0);
    padArea[i]!/=Math.max(1e-9,area[digit]!);
  }
  // Compare the loaded area of each pad with the broad first toe.
  const relative=area.map((a,i)=>Math.sqrt(Math.min(1,a/Math.max(1e-9,area[i<5 ? 0 : 5]!))));
  return {padArea,relative,bow,lever,point,heelX,heelZ,ballX,arch,toeZ,toeY,tendon,anterior,achilles,roll,malleolus};
}

const side=()=>({
  v:new T.Vector4(),rest:0,low:0,back:0,ball:0,offset:0,reach:0,floor:0,dorsal:0,slope:0,scale:1,release:0,tuck:0,
  toes:digits.map(()=>({low:0,load:0,drop:0,splay:0,sin:0,cos:0,lift:0})),
});

// Resolve each digit against the plane. Flexion is driven by foot
// orientation in swing, then by local clearance as the pads load.
// Avoid planting the outer toes when support is on the medial side.
function toePressure(s:ReturnType<typeof side>) {
  const down=smooth(-s.slope,.13,.94),lift=smooth(s.slope,-.09,.48);
  const folded=s.dorsal*s.reach;
  for(let id=0;id<s.toes.length;id++) {
    const toe=s.toes[id]!;
    const gap=toe.low+s.offset-s.floor;
    const load=s.reach*(1-smooth(gap,.0048,.0102));
    const loose=id===0 ? .042+.065*down-.124*lift
      : .071+.018*id+(.103+.021*id)*down-.049*lift;
    const grip=.026+.006*id+.044*s.v.z;
    const curl=(loose+(grip-loose)*load)*(1-folded)+folded*(.014+.012*id);
    toe.sin=Math.sin(curl);
    toe.cos=Math.cos(curl)-1;
    toe.splay=(id-1.8)*.000408*load*(1-.56*s.dorsal);
    toe.drop=load*clamp(gap-.00145,0,.00253)*(1-s.dorsal);
    toe.load=load;
    toe.lift=0;
  }
}

// The limb palette is sampled before the display slot translates to
// its camera framing. The y row of the blended skinning transform is
// the ground normal in material coordinates, including actor scale.
export function footLoad(skin:T.SkinnedMesh,base:T.BufferGeometry,g:T.BufferGeometry) {
  const {bones,boneInverses}=skin.skeleton;
  const matrices=bones.map(()=>new T.Matrix4());
  const feet=[side(),side()];
  const groups=["Left","Right"].map(prefix=>["Foot","ToeBase","Leg"].map(joint=>
    bones.findIndex(b=>b.name===prefix+joint)));
  const p=g.getAttribute("position") as T.BufferAttribute,ref=g.getAttribute("headRest");
  const pads=g.getAttribute("toePad");
  const rest=new Float32Array(p.count*3);
  // Distal vertices have rigid toe weights. Cache the six joint
  // rows once per pose and reserve per-vertex rows for the blends.
  const axes=new Float32Array((p.count+bones.length)*4);
  const axis=new Int32Array(p.count);
  const weights=g.getAttribute("skinWeight"),joints=g.getAttribute("skinIndex");
  for(let i=0;i<p.count;i++) {
    axis[i]=4*i;
    for(let j=0;j<4;j++) if(weights.getComponent(i,j)===1) {
      axis[i]=4*(p.count+joints.getComponent(i,j));
      break;
    }
  }
  const map=landmarks(g);
  const tips=Array.from({length:10},():number[]=>[]);
  for(let i=0;i<p.count;i++) if(map.lever[i])
    tips[pads.getZ(i)+(ref.getX(i)<0 ? 5 : 0)]!.push(i);
  const signals=feet.map(s=>s.v),plantar=new T.Vector2(),contact=new Float32Array(10);
  let rise=0,depth=0,pad=0,instep=0,definition=1;
  const forward=new T.Vector3(),toe=new T.Vector3(),up=new T.Vector3(),shin=new T.Vector3();
  function measure(geom:T.BufferGeometry,positions:ArrayLike<number>,high:boolean) {
    const ids=geom.getAttribute("skinIndex").array,weights=geom.getAttribute("skinWeight").array;
    for(let i=0;i<positions.length/3;i++) {
      const h=positions[3*i+1]!;
      if(!high && h>.079) continue;
      const n=i*4,x=positions[3*i]!,z=positions[3*i+2]!,s=feet[x<0 ? 1 : 0]!;
      const row=high ? axis[i]! : n;
      let a=0,b=0,c=0,d=0;
      if(row!==n) {
        a=axes[row]!;b=axes[row+1]!;c=axes[row+2]!;d=axes[row+3]!;
      } else for(let j=n;j<n+4;j++) {
        const weight=weights[j]!;
        if(!weight) continue;
        const m=matrices[ids[j]!]!.elements;
        a+=weight*m[1];b+=weight*m[5];c+=weight*m[9];d+=weight*m[13];
      }
      const y=a*x+b*h+c*z+d;
      if(!high) {
        s.rest=Math.min(s.rest,y);
        continue;
      }
      if(row===n) {
        axes[n]=a;axes[n+1]=b;axes[n+2]=c;axes[n+3]=d;
      }
      s.low=Math.min(s.low,y);
      if(z<.032) s.back=Math.min(s.back,y);
      const id=pads.getZ(i);
      if(id>=0) s.toes[id]!.low=Math.min(s.toes[id]!.low,y);
      else if(z>.096) s.ball=Math.min(s.ball,y);
    }
  }
  // Scrubs and held poses often change the camera alone. The ground
  // row and the joint angles determine every support correction.
  const previous=new Float64Array(24);
  let valid=false;
  function pose() {
    let changed=!valid,n=0;
    for(let i=0;i<2;i++) {
      const ids=groups[i]!,s=feet[i]!;
      for(const id of ids) {
        const m=matrices[id]!.multiplyMatrices(bones[id]!.matrixWorld,boneInverses[id]!).multiply(skin.bindMatrix);
        let k=4*(p.count+id);
        for(let j=1;j<16;j+=4) {
          const y=m.elements[j]!;
          axes[k++]=y;
          if(previous[n]!==y) changed=true;
          previous[n++]=y;
        }
      }
      const foot=matrices[ids[0]!]!;
      forward.set(0,0,1).transformDirection(foot);
      up.set(0,1,0).transformDirection(foot);
      toe.set(0,0,1).transformDirection(matrices[ids[1]!]!);
      shin.set(0,1,0).transformDirection(matrices[ids[2]!]!);
      const pitch=forward.dot(shin),flex=smooth(-pitch,.169,.765);
      const curl=smooth(up.dot(toe),-.018,.598),angle=smooth(pitch,-.086,.604);
      // In deep plantarflexion the heel rotates further under the
      // tendon even as the superficial skin creases reach full depth.
      const tuck=smooth(-pitch,.765,.892);
      if(s.v.z!==curl || s.v.w!==angle || plantar.getComponent(i)!==flex || s.tuck!==tuck) changed=true;
      s.tuck=tuck;
      plantar.setComponent(i,flex);
      s.slope=toe.y;
      const m=matrices[ids[1]!]!.elements;
      s.scale=Math.hypot(m[1],m[5],m[9])||1;
      s.dorsal=1-smooth(m[5]/s.scale,-.56,.04);
      for(const link of s.toes) link.low=Infinity;
      s.v.z=curl;
      s.v.w=angle;
      s.back=s.ball=s.low=s.rest=Infinity;
    }
    if(!changed) return false;
    valid=true;
    measure(base,base.getAttribute("position").array,false);
    measure(g,rest,true);
    for(const s of feet) {
      // Preserve the clearance of the recorded gait in swing. A
      // smoothed sole should not acquire a new contact in midair.
      const ground=Math.max(0,s.rest-.00039);
      const settle=1-smooth(ground,.024,.055);
      s.floor=ground*settle*(1-s.dorsal);
      s.release=smooth(s.floor,.000135,.00184)*(1-s.dorsal);
      s.reach=1-smooth(ground,.001+.002*s.dorsal,.008+.013*s.dorsal);
      // A seated foot rests on its dorsum. Refer that contact to the
      // plane, avoiding an offset from the underside of the coarse toes.
      s.offset=clamp(ground*(1-s.tuck*s.dorsal)-s.low,-.018,.018)*settle;
      s.v.x=s.reach*(1-smooth(s.back+s.offset-s.floor,.002,.011));
      s.v.y=s.reach*(1-smooth(s.ball+s.offset-s.floor,.002,.011));
      toePressure(s);
    }
    contact.fill(0);
    const out=p.array;
    for(let i=0;i<p.count;i++) {
      const k=3*i,n=axis[i]!;
      let x=rest[k]!,y=rest[k+1]!,z=rest[k+2]!;
      const h=ref.getY(i),l=ref.getZ(i);
      if(h>.111) continue;
      const s=feet[x<0 ? 1 : 0]!,heel=s.v.x,ball=s.v.y,bend=s.v.z,shin=s.v.w;
      const point=map.point[i]!*(x<0 ? plantar.y : plantar.x);
      const drawn=point*s.tuck;
      const tension=ball*bend;
      const arch=.00365*tension-.00228*heel*ball;
      const release=.0049*(1-heel)*(1-.69*ball);
      x+=map.heelX[i]!*heel+map.ballX[i]!*ball+map.malleolus[i]!*.00113*shin;
      y+=map.bow[i]!*release+map.arch[i]!*arch-rise*(point+.56*drawn)+map.roll[i]!*.00133*bend
        +map.tendon[i]!*definition*(.00052*tension+.00024*shin);
      z+=depth*point+map.heelZ[i]!*heel-map.achilles[i]!*.00237*tension-map.anterior[i]!*.00158*shin;
      // Pull the pad forward before the tendon. Its deeper arc fades
      // out before the two joints share a row of skin.
      if(s.tuck && h<.095 && l<.051) {
        z+=drawn*pad*(1-smooth(h,.044,.089));
        z+=s.tuck*(.0023+1.53*pad)*bell((h-.009)/.023)*(1-smooth(l,-.026,.051));
      }
      let pressure=heel+(ball-heel)*smooth(l,.042,.102);
      let shift=0,lip=0;
      const id=pads.getZ(i);
      if(id>=0) {
        const joint=s.toes[id]!;
        const t=map.lever[i]!,u=map.toeY[i]!,v=map.toeZ[i]!;
        x+=Math.sign(x)*t*joint.splay;
        y+=u*joint.cos-v*joint.sin;
        z+=u*joint.sin+v*joint.cos;
        pressure+=(joint.load-pressure)*pads.getW(i);
        shift=t*joint.drop;
        // Protect the raised plate when resting on top of the foot.
        if(s.dorsal) lip=.000862*s.scale*s.dorsal*pads.getW(i)*smooth(h,.004,.012);
      }
      // As weight comes onto a pointed foot, let the metatarsals
      // settle together. Preserve toe and shin anchors at either end.
      if(s.tuck && s.dorsal && s.reach) {
        const length=l+.92*Math.max(0,Math.abs(ref.getX(i))-.203);
        const settle=smooth(length,.03,.101)*(1-smooth(length,.095,.204))*(1-smooth(h,.07,.109));
        shift+=instep*settle*s.tuck*s.dorsal*s.reach*s.scale;
      }
      const a=axes[n]!,b=axes[n+1]!,c=axes[n+2]!;
      const level=x*a+y*b+z*c+axes[n+3]!;
      if(level>.076 && !s.offset && !shift) {
        out[k]=x;out[k+1]=y;out[k+2]=z;
        continue;
      }
      const shifted=level-shift+s.offset*(1-smooth(level,.015,.069))*(1-smooth(h,.064,.106));
      // Compress the near-floor pads smoothly. The normal projection
      // remains valid even with a rotated ankle and mixed joint weights.
      const gap=Math.max(0,shifted-s.floor);
      let target=gap;
      if(pressure && gap<.024) target-=(1-s.release)*pressure*(.0041*(1-Math.exp(-gap/.0041)))*(1-smooth(gap,.006,.024));
      if(target<2*lip) target=lip+target*target/(4*lip);
      if(id>=0 && map.padArea[i]) contact[id+(x<0 ? 5 : 0)]!+=
        map.padArea[i]!*(1-smooth(target+s.floor,.00017,.00184));
      // In swing the captured clearance is a constraint on the
      // digit as a whole. Lift it from the joint so the underside
      // keeps its curvature even as the tip passes that height.
      if(id>=0 && s.release && shifted<s.floor && map.lever[i]) {
        const joint=s.toes[id]!,lever=map.lever[i]!;
        const lift=(s.floor-shifted)*s.release/Math.max(.56,lever);
        target-=lift*lever;
        joint.lift=Math.max(joint.lift,lift);
      }
      const delta=(target+s.floor-level)/Math.max(.35,a*a+b*b+c*c);
      out[k]=x+a*delta;
      out[k+1]=y+b*delta;
      out[k+2]=z+c*delta;
    }
    for(let i=0;i<contact.length;i++) {
      const s=feet[i<5 ? 0 : 1]!;
      const joint=s.toes[i%5]!;
      if(joint.lift) for(const j of tips[i]!) {
        const k=3*j,n=axis[j]!,a=axes[n]!,b=axes[n+1]!,c=axes[n+2]!;
        const delta=joint.lift*map.lever[j]!/Math.max(.35,a*a+b*b+c*c);
        out[k]!+=a*delta;
        out[k+1]!+=b*delta;
        out[k+2]!+=c*delta;
      }
      const load=joint.load*(1-s.dorsal);
      const compression=map.relative[i]!*smooth(contact[i]!,.012,.76);
      contact[i]=load*compression*(.158+.232*s.v.y+.382*s.v.z*(1-s.v.x));
    }
    p.needsUpdate=true;
    return true;
  }
  return {
    signals,plantar,contact,pose,
    fit(profile:Profile) {
      // Follow the grade of the calcaneus in shapeFoot. Blend out at
      // the ankle so the contact rig and the calf seam stay registered.
      rise=.0058+.0062*profile.sex;
      depth=.0013+.0108*profile.sex;
      pad=.0028+.00485*profile.sex;
      const fat=adiposity(profile);
      instep=.0138+.00185*profile.sex-.0015*fat;
      definition=(.72+.14*profile.definition)*(1-.55*fat);
      rest.set(p.array);
      valid=false;
    },
  };
}
