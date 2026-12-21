import { MathUtils, Matrix4, Vector3, Vector4, type BufferAttribute, type InterleavedBufferAttribute, type SkinnedMesh } from "three";
import { toteContact } from "./fitness-hair-tote";
import type { Lock } from "./fitness-locks";
import type { RigPath } from "./fitness-inertia";

export type HairShell={bone:string;a:Vector3;b:Vector3;radius:number;patch?:boolean;throat?:number;occiput?:boolean};
type XYZ=[number,number,number];
type Positions=BufferAttribute|InterleavedBufferAttribute;

// Expand the nearest joint capsule to include the fitted shoulder,
// ear, or jaw. Use the actual edited vertices, since arm girth and ear
// prominence vary independently of the skeletal transforms.
function fitLimbs(surfaces:Positions[],hull:HairShell[]) {
  const limbs=hull.map(c=>{
    const d=c.b.clone().sub(c.a);
    return {c,d,inv:d.lengthSq()>1.e-10 ? 1/d.lengthSq() : 0,extra:0};
  });
  const head=limbs.filter(({c})=>c.bone==="Head");
  const side=(name:string)=>limbs.filter(({c})=>c.bone==="Neck" || c.bone.startsWith(name));
  const left=side("Left"),right=side("Right");
  let throat=0;
  for(let k=0;k<surfaces.length;k++) {
    const p=surfaces[k]!;
    for(let i=0;i<p.count;i++) {
      const y=p.getY(i);
      if(y<1.122 || y>1.673) continue;
      const x=p.getX(i),ax=Math.abs(x),z=p.getZ(i);
      // Measure the uncollared neck below the jaw on the skin alone.
      // At shoulder level the same capsule must also clear the collar.
      if(k===0 && y>1.521 && y<1.55 && ax<.088 && z>-.061 && z<.081)
        throat=Math.max(throat,ax);
      const face=y>1.538 && ax<.108;
      if(face && (k!==0 || z<.011)) continue;
      if(!face && (ax>.41 || z> (ax>.339 ? .18 : .114) || z<-.101 ||
        (ax<.174 && y<1.441) || (ax<.213 && y<1.323))) continue;
      const candidates=face ? head : x>0 ? left : right;
      let gap=.039,best=-1;
      for(let j=0;j<candidates.length;j++) {
        const {c,d,inv}=candidates[j]!;
        const vx=x-c.a.x,vy=y-c.a.y,vz=z-c.a.z;
        const u=MathUtils.clamp((vx*d.x+vy*d.y+vz*d.z)*inv,0,1);
        const r=Math.sqrt((vx-u*d.x)**2+(vy-u*d.y)**2+(vz-u*d.z)**2);
        const margin=r-c.radius;
        if(margin<gap) {best=j;gap=margin;}
        if(gap<0) break;
      }
      if(best>=0 && gap>0) {
        const fit=candidates[best]!;
        fit.extra=Math.max(fit.extra,gap);
      }
    }
  }
  for(const {c,extra} of limbs) {
    const limit=c.bone==="Head" ? .008 : c.bone==="Neck" ? .016 : .026;
    c.radius+=Math.min(limit,extra);
    if(c.bone==="Neck" && throat>.032)
      c.throat=MathUtils.clamp(throat+.0029,.051,c.radius);
  }
}

// Chin-length hair can fit closer to the neck above the collar.
// Keep the lower sphere at its full radius and let the upper neck
// follow the measured skin. Both surfaces move on the same bone.
export function jawClearance(hull:HairShell[],locks:readonly Lock[]) {
  const neck=hull.find(c=>c.throat);
  if(!neck || !neck.throat || neck.throat>=neck.radius) return hull;
  const out=hull.slice(),k=hull.indexOf(neck);
  // An ear-sized capsule extended over the rear of the skull can
  // contain the last pinned vertex. That makes the first free link
  // double back towards the crown. Keep the front at its full size
  // and fit the rear sphere inside the anchored sections.
  const i=out.findIndex(c=>c.occiput);
  if(i>=0) {
    const head=out[i]!;
    let room=head.radius;
    for(const {kind,pin,rest} of locks) if(kind==="fall")
      room=Math.min(room,rest[pin]!.distanceTo(head.a)-.006);
    if(room<head.radius) {
      out[i]={...head,a:head.b};
      out.push({...head,b:head.a,radius:Math.max(.045,room)});
    }
  }
  const mid=neck.a.clone().lerp(neck.b,.472);
  out[k]={...neck,b:neck.a};
  out.push({...neck,a:mid,b:mid,radius:MathUtils.lerp(neck.radius,neck.throat,.577)},
    {...neck,a:mid,radius:neck.throat});
  return out;
}

// A small pouch occupies only the middle of the back. Fit its outer
// skin in horizontal rows, filling gaps even on a two-triangle flap.
// Keep these contacts out of the whole-torso drape profile.
function fitPocket(points:Positions,hull:HairShell[]) {
  let lo=Infinity,hi=-Infinity,left=Infinity,right=-Infinity;
  for(let i=0;i<points.count;i++) {
    const x=points.getX(i),y=points.getY(i);
    lo=Math.min(lo,y);hi=Math.max(hi,y);
    left=Math.min(left,x);right=Math.max(right,x);
  }
  if(!(hi>lo && right>left)) return;
  const rows=Math.min(12,Math.ceil((hi-lo)/.019));
  const step=(hi-lo)/rows;
  const radius=.024,inset=Math.min(.006,.5*(right-left));
  const depth=new Float64Array(rows+1).fill(Infinity);
  for(let i=0;i<points.count;i++) {
    const j=Math.round((points.getY(i)-lo)/step);
    depth[j]=Math.min(depth[j]!,points.getZ(i));
  }
  let before=0,after=0;
  for(let j=0;j<=rows;j++) {
    if(Number.isFinite(depth[j])) before=j;
    after=Math.max(after,j);
    while(after<rows && !Number.isFinite(depth[after])) after++;
    const outer=after===before ? depth[j]! :
      MathUtils.lerp(depth[before]!,depth[after]!,(j-before)/(after-before));
    const y=lo+step*j,z=outer+radius-.007;
    hull.push({bone:"Spine2",patch:true,radius,a:new Vector3(left+inset,y,z),b:new Vector3(right-inset,y,z)});
  }
}

// Fit horizontal bands to the current skin and the outside layer of
// clothing. Keeping both the near and far wall allows long sections to
// drape in front of one shoulder and behind the other.
export function combEnvelope(surfaces:SkinnedMesh[],margin:number,upper?:Positions,pocket?:Positions,training=!!pocket) {
  const points=surfaces.map(mesh=>mesh.geometry.getAttribute("position"));
  // The leggings share a mesh with a loose jersey. The shader hides
  // the jersey above the waistband in both training cuts. Keeping it
  // in the envelope leaves the tips floating above a fitted top.
  const suit=training ? surfaces.find(mesh=>mesh.geometry.hasAttribute("sleeveFrame")) : undefined;
  const hidden=suit?.geometry.getAttribute("position");
  if(upper) points.push(upper);
  // Reserve space for panel motion and the small valleys between
  // adjacent round supports at mid-back.
  const cover=upper ? Math.max(.014,margin) : margin;
  const hull:HairShell[]=[];
  const add=(bone:string,r:number,a:XYZ,b:XYZ=a)=>hull.push({bone,radius:r,a:new Vector3(...a),b:new Vector3(...b)});
  add("Head",.076,[0,1.665,.037],[0,1.658,.071]);
  hull.at(-1)!.occiput=true;
  add("Head",.066,[0,1.615,.052],[0,1.617,.085]);
  add("Head",.041,[0,1.581,.042],[0,1.576,.10]);
  add("Head",.026,[0,1.626,.143],[0,1.608,.148]);
  add("Head",.029,[-.034,1.662,.128],[.034,1.662,.128]);
  add("Head",.031,[-.019,1.572,.122],[.019,1.572,.122]);
  for(const side of [-1,1]) {
    add("Head",.018,[side*.078,1.612,.061],[side*.079,1.64,.054]);
    add("Head",.017,[side*.076,1.612,.042],[side*.077,1.644,.038]);
    add("Head",.025,[side*.043,1.606,.106],[side*.046,1.566,.098]);
    const name=side===1 ? "Left" : "Right";
    add(name+"Arm",.073+margin,[side*.182,1.393,.021],[side*.246,1.332,.023]);
    add(name+"Arm",.058+margin,[side*.243,1.333,.023],[side*.345,1.217,.022]);
    add(name+"ForeArm",.052+margin,[side*.351,1.209,.023],[side*.403,1.153,.089]);
    add(name+"ForeArm",.042+margin,[side*.391,1.165,.081],[side*.48,1.078,.19]);
    // Fitted to the skinned palm and fingers in open, relaxed, and
    // running grips. A wrist-to-thumb proxy occupied the gap between
    // the swinging hand and the sternum during the run.
    add(name+"Hand",.048,[side*.484,1.046,.230],[side*.509,.989,.291]);
    add(name+"Shoulder",.071+margin,[side*.059,1.412,.012],[side*.176,1.398,.018]);
    add(name+"Shoulder",.042+margin,[side*.037,1.47,.013],[side*.079,1.444,.012]);
  }
  add("Neck",.062,[0,1.462,.008],[0,1.557,.028]);
  fitLimbs(hidden ? points.filter(p=>p!==hidden) : points,hull);
  const samples=Array.from({length:9},(_,i)=>({low:1,high:-1,span:0,y:1.414-.057*i}));
  for(const p of points) {
    for(let i=0;i<p.count;i++) {
      const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
      if(x>.165 || y<.927 || y>1.442 || p===hidden && y>1.025) continue;
      const band=samples[Math.round((1.414-y)/.057)];
      if(!band) continue;
      band.low=Math.min(z,band.low);
      band.high=Math.max(z,band.high);
      band.span=Math.max(x,band.span);
    }
  }
  // Folded lapels already stand clear of the shirt. In the narrow
  // passage under a swinging wrist use the sewn outer surface itself.
  // A second panel allowance would close the passage entirely.
  const chest=Math.max(samples[0]!.high,samples[1]!.high,samples[2]!.high);
  const loft=upper ? MathUtils.smoothstep(chest,.196,.229) : 0;
  for(const c of hull) {
    if(!c.bone.endsWith("ForeArm") || Math.abs(c.b.x)<.45) continue;
    // Use the narrower cuff at the distal end of the forearm.
    c.radius-=loft*Math.min(.011,Math.max(0,c.radius-.042));
  }
  for(const {low,high,span,y} of samples) {
    if(low>high) continue;
    const bone=y>1.263 ? "Spine2" : y>1.132 ? "Spine1" : y>1.035 ? "Spine" : "Hips";
    const r=Math.min(.076,(high-low)*.5);
    const x=Math.max(.012,span-r*.72);
    add(bone,r+cover,[-x,y,low+r],[x,y,low+r]);
    add(bone,r+cover-.013*loft,[-x,y,high-r],[x,y,high-r]);
  }
  if(pocket) fitPocket(pocket,hull);
  return hull;
}

type Capsule={round:boolean;a:Vector3;d:Vector3;inv:number;r:number;min:Vector3;max:Vector3};
const identity=new Matrix4();
function frame(mat:Matrix4,rig:RigPath,phase:number,name:string) {
  const ix=rig.indices.get(name)??rig.indices.get("Spine2");
  if(ix===undefined) return mat.identity();
  const f=(phase-Math.floor(phase))*rig.frames.length;
  const k=Math.floor(f)%rig.frames.length;
  const x=rig.frames[k]![ix]!.elements,y=rig.frames[(k+1)%rig.frames.length]![ix]!.elements;
  for(let j=0;j<16;j++) mat.elements[j]=x[j]!+(y[j]!-x[j]!)*(f-Math.floor(f));
  return mat;
}

export function combContact(shells:HairShell[]) {
  const skull=new Matrix4(),toChest=new Matrix4();
  // The floor stays horizontal in stage space. Carry its equation to
  // the moving scalp frame together with the direction of a slide.
  const up=new Vector3(),along=new Vector3(),floor=new Vector4(0,0,0,1);
  const skin=.0024;
  let low=false,raised=false;
  const names=[...new Set(shells.map(s=>s.bone))].filter(name=>name!=="Head");
  const transforms=names.map(name=>({name,matrix:new Matrix4()}));
  const relative=shells.map(s=>transforms.find(t=>t.name===s.bone)?.matrix??identity);
  const chest=transforms.find(t=>t.name==="Spine2")?.matrix??identity;
  const bands:{y:number;front:number;back:number}[]=[];
  for(const shell of shells) {
    if(shell.patch || (!shell.bone.startsWith("Spine") && shell.bone!=="Hips")) continue;
    const row=bands.at(-1),front=shell.a.z+shell.radius,back=shell.a.z-shell.radius;
    if(row && row.y===shell.a.y) {
      row.front=Math.max(row.front,front);
      row.back=Math.min(row.back,back);
    } else bands.push({y:shell.a.y,front,back});
  }
  const firstBand=bands[0];
  // Let the airflow press the front layers back toward a fitted
  // shirt without losing lateral friction. A projecting collar
  // meets the layer sooner and carries more of its motion.
  const loft=firstBand ? MathUtils.smoothstep(firstBand.front,.148,.193) : 0;
  const frontGrip=MathUtils.lerp(.5,1,loft);
  const thickness=firstBand ? firstBand.front-firstBand.back : 0;
  const rollStart=1.497+.12*MathUtils.smoothstep(thickness,.216,.307);
  // The third band measures how far the shirt or lapels stand
  // forward at the sternum. A deep chest narrows the passage under
  // the hand crossing the torso at speed.
  const handPass=.053*MathUtils.smoothstep(bands[2]?.front??0,.194,.244);
  const collar=new Vector3();
  const capsules:Capsule[]=shells.map(shell=>({
    round:/Arm|Neck|Shoulder|Hand/.test(shell.bone),
    a:new Vector3(),d:new Vector3(),inv:0,r:0,min:new Vector3(),max:new Vector3(),
  }));
  const armSides=["RightArm","LeftArm"].map(name=>({
    index:shells.findIndex(shell=>shell.bone===name),
    palm:shells.findIndex(shell=>shell.bone===name.replace("Arm","Hand")),
    elbow:shells.findIndex(shell=>shell.bone===name.replace("Arm","ForeArm")),
    arc:0,back:0,
    brace:0,reach:0,start:0,end:0,inner:0,wrist:0,
    lift:0,crest:0,depth:0,half:0,rim:0,
    base:new Vector3(),axis:new Vector3(),inv:0,
  }));
  const delta=new Vector3(),outward=new Vector3(),closest=new Vector3();
  // In the moving head frame only a few capsules overlap each yz
  // cell. Refit those bins once per pose instead of scanning the
  // torso and both arms for every point on every guide.
  const bins:Capsule[][]=[],used:Capsule[][]=[];
  const iy=(y:number)=>MathUtils.clamp(Math.floor(y*12),0,31);
  const iz=(z:number)=>MathUtils.clamp(Math.floor(z*12)+16,0,31);
  let surface:ReturnType<typeof toteContact>|undefined,lid:ReturnType<typeof toteContact>|undefined;
  function pose(rig:RigPath|undefined,phase:number,tote?:Matrix4) {
    lid=tote ? (surface??=toteContact()) : undefined;
    if(lid && tote) lid.set(tote);
    for(const bin of used) bin.length=0;
    used.length=0;
    if(rig) {
      const e=frame(skull,rig,phase,"Head").elements;
      up.set(e[1],e[5],e[9]);
      const inv=1/Math.max(1.e-9,up.length());
      up.multiplyScalar(inv);
      low=1.673*up.y+.054*up.z+e[13]*inv<.994;
      if(low) {
        floor.set(up.x,up.y,up.z,e[13]*inv);
        along.set(-e[2],-e[6],-e[10]).projectOnPlane(up).normalize();
      }
      skull.invert();
      for(const t of transforms) frame(t.matrix,rig,phase,t.name).premultiply(skull);
      toChest.copy(chest).invert();
    } else {
      low=false;
      for(const t of transforms) t.matrix.identity();
      toChest.identity();
    }
    for(let i=0;i<shells.length;i++) {
      const region=shells[i]!,capsule=capsules[i]!;
      const matrixLocal=relative[i]!;
      const {a,d,min,max}=capsule;
      a.copy(region.a).applyMatrix4(matrixLocal);
      d.copy(region.b).applyMatrix4(matrixLocal);
      min.copy(a).min(d).addScalar(-region.radius);
      max.copy(a).max(d).addScalar(region.radius);
      d.sub(a);
      if(lid && region.bone.startsWith("Spine")) lid.chest(a,d,region.radius);
      capsule.inv=d.lengthSq()>1.e-10 ? 1/d.lengthSq() : 0;
      capsule.r=region.radius;
      const y1=iy(max.y+.02),z1=iz(max.z+.02);
      for(let y=iy(min.y-.02);y<=y1;y++) for(let z=iz(min.z-.02);z<=z1;z++) {
        const bin=bins[y*32+z]??=[];
        if(!bin.length) used.push(bin);
        bin.push(capsule);
      }
    }
    // Measure the proximal upper arm in the thorax frame. The crest
    // moves far above the resting clavicle during an overhead lift.
    raised=false;
    const incline=rig ? -up.dot(delta.setFromMatrixColumn(chest,2)) : 0;
    const facing=low ? MathUtils.smoothstep(incline,.817,.95) : 0;
    const upright=1-MathUtils.smoothstep(incline,.608,.817);
    for(const side of armSides) {
      const arm=capsules[side.index];
      if(!arm) continue;
      delta.copy(arm.a).applyMatrix4(toChest);
      closest.copy(arm.a).add(arm.d).applyMatrix4(toChest);
      const high=Math.max(delta.y,closest.y);
      side.depth=.69*delta.z+.31*closest.z;
      side.rim=delta.y+arm.r;
      side.base.copy(delta);
      side.axis.subVectors(closest,delta);
      side.inv=1/Math.max(1.e-9,side.axis.x**2+side.axis.y**2);
      side.brace=side.arc=0;
      const palm=capsules[side.palm];
      if(facing && palm) {
        closest.copy(palm.a).applyMatrix4(toChest);
        side.brace=facing*MathUtils.smoothstep(closest.z,.327,.502);
        side.start=delta.y;
        side.end=closest.y-.043;
        side.reach=closest.z;
        side.inner=Math.abs(delta.x)-arm.r;
        side.wrist=Math.abs(closest.x)-palm.r;
      } else if(palm && side.elbow>=0) {
        // A forearm curling up in front of the torso reaches the
        // descending layer from below. Match its inner edge while
        // it points forward. A transverse swing can pass freely.
        const s=MathUtils.smoothstep,elbow=capsules[side.elbow]!;
        closest.copy(palm.a).applyMatrix4(toChest);
        outward.copy(elbow.a).applyMatrix4(toChest);
        side.back=outward.z;
        side.reach=closest.z-outward.z;
        side.start=outward.y;
        side.end=closest.y;
        side.inner=Math.abs(outward.x)-elbow.r;
        side.wrist=Math.abs(closest.x)-palm.r;
        side.arc=upright*s(side.reach,.144,.237)*s(closest.y,.951,1.119)*
          (1-s(Math.abs(outward.x-closest.x),.072,.173))*(1-s(outward.y,1.26,1.365));
      }
      side.lift=MathUtils.smoothstep(high,1.4,1.501)*(1-MathUtils.smoothstep(Math.abs(delta.z),.09,.205));
      if(!side.lift) continue;
      raised=true;
      side.crest=high+arm.r;
      side.half=arm.r+.039;
    }
  }
  // The clavicle joins the neck and shoulder capsules. Keep a long
  // section on its original side of this saddle until the section
  // clears the outer shoulder. Without the contact patch a coarse
  // link can cut straight through an armpit under a fast turn.
  function route(p:Vector3,side:number,rest?:Vector3,grip=0,fringe=0,bob=false) {
    if(!bands.length || !(side || (bob || raised) && fringe)) return 0;
    let pressure=0;
    collar.copy(p).applyMatrix4(toChest);
    // A rear section swept across the jaw must clear its original
    // side of the neck before returning to the back. At the midline,
    // projecting to the nearest shoulder can choose the opposite side.
    if(side<0 && rest && collar.z>-.072 && collar.y>1.392 && collar.y<1.703) {
      const s=MathUtils.smoothstep;
      const sign=Math.sign(rest.x),gap=.117-sign*collar.x;
      if(gap>0) {
        const onset=s(Math.abs(rest.x),.043,.085)*s(collar.z,-.072,.043);
        const push=onset*s(collar.y,1.392,1.512)*(1-s(collar.y,1.588,1.703));
        collar.x+=sign*push*gap;
        pressure=push*.809;
      }
    }
    // Guide the bend before the elbow reaches the hair. The returned
    // pressure also lets the short cheek lengths wrap around the arm
    // without forcing them down the front of the torso.
    const arm=armSides[collar.x>0 ? 1 : 0]!;
    if(bob && collar.y<1.62 && collar.y>1.388) {
      const s=MathUtils.smoothstep;
      const ax=Math.abs(collar.x),depth=Math.abs(collar.z-.029);
      // Keep chin-length ends outside the front of a broad shoulder.
      // Approach this patch gradually on the way down to the collar.
      if(fringe>0) {
        const carry=s(collar.z,-.016,.078)*s(collar.y,1.388,1.452)*(1-s(collar.y,arm.rim-.004,arm.rim+.054));
        const gap=.159-collar.z;
        if(carry && gap>0) {
          collar.z+=gap*carry;
          pressure=Math.max(pressure,carry*.53);
        }
      }
      // Only open the cheek lengths when they approach an actual
      // shoulder. A fixed plane here pushes a bob off the neck.
      const r=arm.rim-arm.base.y;
      const reach=(collar.x-arm.base.x)**2+(collar.z-arm.base.z)**2;
      const rim=arm.base.y+Math.sqrt(Math.max(0,r*r-reach));
      const near=1-s(collar.y,rim-.009,rim+.047);
      const move=s(ax,.024,.067)*(1-s(depth,.034,.093))*s(collar.y,1.388,1.49)*near;
      if(move && ax<.119) {
        collar.x+=Math.sign(collar.x)*move*(.119-ax);
        pressure=Math.max(pressure,.621*move);
      }
    }
    if(arm.lift && collar.y<arm.crest+.166 && collar.y>1.38) {
      const s=MathUtils.smoothstep;
      const across=Math.abs(collar.x);
      const onset=s(across,.042,.104)*(1-s(across,.217,.32));
      let carry=arm.lift*onset*s(collar.y,1.38,1.484)*(1-s(collar.y,arm.crest+.003,arm.crest+.166));
      let depth=arm.depth,half=arm.half;
      if(bob && carry) {
        // A bob can clear the arm on the way up. Use its actual
        // cross-section at this height. Pulling every end in front
        // of the elbow would bring an entire layer across the face.
        const x=collar.x-arm.base.x,y=collar.y-arm.base.y,d=arm.axis;
        const t=MathUtils.clamp((x*d.x+y*d.y)*arm.inv,0,1);
        const distance=(x-t*d.x)**2+(y-t*d.y)**2;
        const radius=half-.018;
        carry*=1-s(distance,(radius-.027)**2,(radius+.049)**2);
        half=Math.sqrt(Math.max(.0026,radius**2-distance));
        depth=arm.base.z+t*d.z;
      }
      pressure=Math.max(pressure,carry);
      if(carry) {
        collar.x-=Math.sign(collar.x)*.341*carry*Math.max(0,across-.101);
        const toward=side||fringe;
        collar.z+=carry*toward*Math.max(0,half+toward*(depth-collar.z));
      }
    }
    // Carry the bend into the upper links before the rising cuff
    // reaches the hair. Near the elbow an isolated closest-point
    // projection can flip a tip to the outside in a single step.
    if(side>0 && arm.arc && collar.z>arm.back) {
      const s=MathUtils.smoothstep;
      const t=MathUtils.clamp((collar.z-arm.back)/arm.reach,0,1);
      const near=collar.y-MathUtils.lerp(arm.start,arm.end,t);
      const inner=Math.max(.095,MathUtils.lerp(arm.inner,arm.wrist,t));
      const drift=Math.abs(collar.x)-inner;
      const carry=arm.arc*s(t,.033,.35)*s(near,-.248,-.124)*(1-s(near,.04,.24));
      if(carry && drift>0) {
        collar.x-=Math.sign(collar.x)*carry*drift;
        pressure=Math.max(pressure,.649*carry*s(drift,0,.022));
      }
    }
    // In a hands-and-knees pose a section falling between the arms
    // slides along the inner forearm. Carry this side of contact down
    // to the hand. The nearest-point projection alone can pick opposite
    // sides at the elbow and fling a tip across the wrist in a frame.
    if(side>0 && arm.brace && collar.z>.052) {
      const s=MathUtils.smoothstep;
      const t=MathUtils.clamp(collar.z/arm.reach,0,1);
      const center=MathUtils.lerp(arm.start,arm.end,t);
      const gap=Math.abs(collar.y-center);
      const fingers=s(collar.z,arm.reach-.131,arm.reach);
      const width=.105+.071*fingers;
      const carry=arm.brace*s(collar.z,.052,.197)*(1-s(gap,width,width+.108));
      const inside=MathUtils.lerp(arm.inner,arm.wrist,t)-.035;
      const drift=Math.abs(collar.x)-Math.max(.041,inside);
      pressure=Math.max(pressure,carry*.45*s(drift,-.085,0));
      if(carry && drift>0) {
        collar.x-=Math.sign(collar.x)*carry*drift;
        pressure=Math.max(pressure,carry*.566);
      }
    }
    if(side && grip && rest) {
      // Fast forward motion presses front sections against the chest.
      // Share some lateral motion with the shoulder before projection.
      // Rear lengths slide away from the back much more freely.
      // Outer front layers bunch toward the sternum as the swinging
      // upper arm closes the space beside the torso.
      collar.x+=grip*(rest.x-collar.x);
      if(side>0) {
        // Ease front lengths toward the inside before they meet the
        // wrist. The roots and the loose ends below the elbow stay free.
        const carry=handPass*(1-MathUtils.smoothstep(collar.y,1.436,1.557))*
          MathUtils.smoothstep(collar.y,1.013,1.222);
        const outer=Math.max(0,Math.abs(collar.x)-(.063-carry));
        collar.x-=grip*Math.sign(collar.x)*outer*outer/(outer+.023);
      }
      collar.y+=grip*(rest.y-collar.y);
      collar.z+=grip*(rest.z-collar.z)*(side>0 ? frontGrip : 1/3);
    }
    if(pressure || side && grip && rest) p.copy(collar).applyMatrix4(chest);
    if(!side) return pressure;
    const {x,y,z}=collar;
    const ax=Math.abs(x);
    if(y<1.073 || y>1.589 || ax>.245) return pressure;
    const s=MathUtils.smoothstep;
    const width=(1-s(ax,.157,.245))*s(y,1.073,1.226)*(1-s(y,1.488,1.589));
    const top=s(y,1.465,1.554);
    const first=bands[0]!;
    let rim:number;
    if(y>first.y) {
      // Start bending around the collar above the shoulder. Otherwise a
      // fitted jacket presents a step directly under the descending lock.
      const low=1-s(y,first.y,rollStart);
      rim=side>0 ? .066+(first.front-.066)*low-.042*top :
        .054+(-first.back-.054)*low-.047*top;
    } else {
      const k=Math.min(bands.length-1,Math.floor((first.y-y)/.057));
      const a=bands[k]!,b=bands[Math.min(k+1,bands.length-1)]!;
      const t=MathUtils.clamp((a.y-y)/.057,0,1);
      rim=side>0 ? MathUtils.lerp(a.front,b.front,t) : -MathUtils.lerp(a.back,b.back,t);
      rim-=.029*s(ax,.107,.197);
    }
    const depth=width*Math.max(0,rim-z*side)*side;
    if(depth===0) return pressure;
    const m=chest.elements;
    p.x+=m[8]*depth;
    p.y+=m[9]*depth;
    p.z+=m[10]*depth;
    return pressure;
  }

  // A descending section near a planted wrist needs a consistent
  // direction in which to slip before reaching the floor. At normal
  // incidence both signs of the tangent would be equally valid.
  function slide(p:Vector3,tangent:Vector3) {
    const height=up.dot(p)+floor.w;
    if(height>.134) return;
    collar.copy(p).applyMatrix4(toChest);
    const arm=armSides[collar.x>0 ? 1 : 0]!;
    if(!arm.brace || collar.z<.22) return;
    const load=arm.brace*(1-MathUtils.smoothstep(height,.017,.134));
    outward.setFromMatrixColumn(chest,1).projectOnPlane(up).normalize();
    const advance=.72*tangent.length()+tangent.dot(outward);
    if(advance>0) tangent.addScaledVector(outward,-load*advance);
  }

  // On the coarse time samples a compliant contact is preferable to
  // a discontinuous choice between opposite sides of a shoulder.
  // The dense, pose-specific pass below restores exact segment lengths.
  function support(p:Vector3,radius:number) {
    const group=bins[iy(p.y)*32+iz(p.z)];
    let friction=0;
    if(low) {
      const depth=skin+radius-floor.w-up.dot(p);
      if(depth>0) {
        p.addScaledVector(up,depth);
        friction=Math.min(1,depth*186);
      }
    }
    if(!group) return friction;
    for(let i=0;i<group.length;i++) {
      const {a,d,min,max,inv,r}=group[i]!;
      if(p.x<min.x-radius || p.x>max.x+radius) continue;
      const u=MathUtils.clamp(delta.subVectors(p,a).dot(d)*inv,0,1);
      const height=delta.addScaledVector(d,-u).lengthSq();
      const width=r+radius;
      if(height>=width*width || height<1.e-14) continue;
      const gap=Math.sqrt(height),push=width-gap;
      p.addScaledVector(delta,.889*push/gap);
      friction=Math.max(friction,Math.min(1,106*push));
    }
    return friction;
  }

  // At an arm pressed against the chest, successive one-capsule
  // projections can push a tip back inside a previous collider. For
  // this small set only, intersect the rest-length sphere with the
  // spheres along each capsule. The nearest admissible direction
  // lies on a rim or at the intersection of two rims.
  const normals=Array.from({length:shells.length+2},()=>new Vector3());
  const limit=new Float64Array(normals.length);
  const desired=new Vector3(),sample=new Vector3(),winner=new Vector3(),middle=new Vector3(),cross=new Vector3();
  function resolve(p:Vector3,parent:Vector3,length:number,radius:number,chord:number,final:boolean) {
    let n=0,violation=false;
    for(const {a,d,inv,r,round} of capsules) {
      const width=round ? Math.max(r+radius,Math.sqrt(r*r+chord)) : r+radius;
      const t=MathUtils.clamp(delta.subVectors(p,a).dot(d)*inv,0,1);
      const u=final ? MathUtils.clamp(closest.subVectors(parent,a).dot(d)*inv,0,1) : t;
      const normal=normals[n]!.subVectors(parent,a).addScaledVector(d,-u);
      const gap=normal.length();
      if(gap>width+length || gap<1.e-8) continue;
      if(delta.addScaledVector(d,-t).lengthSq()<width*width-1.e-8) violation=true;
      normal.divideScalar(gap);
      // Use the moving closest point first. The tangent plane at the
      // parent alone can force a sideways jump even for tiny overlaps.
      // Reserve it for a cylinder whose closest point keeps sliding.
      const bound=final ? (width-gap)/length : (width*width-gap*gap-length*length)/(2*length*gap);
      limit[n++]=MathUtils.clamp(bound,-1,1);
    }
    if(low) {
      const distance=skin+radius-floor.w;
      const bound=(distance-up.dot(parent))/length;
      if(bound>-1) {
        normals[n]!.copy(up);
        limit[n++]=Math.min(1,bound);
        if(up.dot(p)<distance-1.e-8) violation=true;
      }
    }
    if(lid) {
      const plane=normals[n]!;
      const bound=lid.bound(p,parent,length,radius,plane);
      if(bound>-1) {
        limit[n++]=bound;
        if(delta.subVectors(p,parent).dot(plane)<bound*length-1.e-8) violation=true;
      }
    }
    if(!violation) return false;
    desired.subVectors(p,parent).normalize();
    let score=-Infinity;
    const consider=()=>{
      let clearance=0;
      for(let k=0;k<n;k++) clearance=Math.min(clearance,sample.dot(normals[k]!)-limit[k]!);
      const fit=sample.dot(desired)+(clearance< -1.e-8 ? -3+46*clearance : 0);
      if(fit>score) {winner.copy(sample);score=fit;}
    };
    for(let i=0;i<n;i++) {
      const a=normals[i]!,u=limit[i]!;
      sample.copy(desired).addScaledVector(a,-desired.dot(a));
      if(sample.lengthSq()<1.e-9) {
        sample.set(Math.abs(a.y)>.7 ? 1 : 0,Math.abs(a.y)>.7 ? 0 : 1,0).projectOnPlane(a);
      }
      sample.normalize().multiplyScalar(Math.sqrt(1-u*u)).addScaledVector(a,u);
      consider();
      for(let j=0;j<i;j++) {
        const b=normals[j]!,v=limit[j]!,q=a.dot(b),s=1-q*q;
        if(s<1.e-8) continue;
        middle.copy(a).multiplyScalar((u-v*q)/s).addScaledVector(b,(v-u*q)/s);
        const z=1-middle.lengthSq();
        if(z<0) continue;
        cross.crossVectors(a,b).multiplyScalar(Math.sqrt(z/s));
        sample.copy(middle).add(cross);consider();
        sample.copy(middle).sub(cross);consider();
      }
    }
    p.copy(parent).addScaledVector(winner,length);
    return true;
  }

  // Project onto the allowed part of a segment's rest-length sphere.
  // A position-only push would stretch its parent when the head turns.
  function project(p:Vector3,prev:Vector3,length:number,radius:number,span=length) {
    if(length<1.e-8) return 0;
    // A segment of length L can cut up to L²/4 from the squared
    // distance to any point on the limb axis. Both endpoints reserve
    // that much for the longer of their two neighbouring segments.
    const chord=.25*span*span+.000012;
    const margin=Math.max(radius,chord/.084);
    let friction=0;
    for(let pass=0;pass<3;pass++) {
      let active=false;
      const group=margin>.02 ? capsules : bins[iy(p.y)*32+iz(p.z)];
      if(group) for(let k=0;k<group.length;k++) {
        const {a,d,min,max,inv,r,round}=group[k]!;
        if(p.y>max.y+margin || p.y<min.y-margin || p.x>max.x+margin || p.x<min.x-margin ||
          p.z>max.z+margin || p.z<min.z-margin) continue;
        const u=MathUtils.clamp(delta.subVectors(p,a).dot(d)*inv,0,1);
        closest.copy(a).addScaledVector(d,u);
        const core=r+radius,d2=p.distanceToSquared(closest);
        const width2=round ? Math.max(core*core,r*r+chord) : core*core;
        if(d2>=width2-1.e-9) continue;
        const dist=outward.subVectors(prev,closest).length();
        if(dist<1.e-9) outward.set(0,0,1);
        else outward.divideScalar(dist);
        const bound=MathUtils.clamp((width2-dist*dist-length*length)/(2*length*Math.max(dist,1.e-9)),-1,1);
        delta.subVectors(p,prev);
        delta.addScaledVector(outward,-delta.dot(outward));
        if(delta.lengthSq()<1.e-14) {
          delta.set(0,-1,0).addScaledVector(outward,outward.y);
          if(delta.lengthSq()<1.e-12) delta.set(1,0,0);
        }
        p.copy(prev).addScaledVector(outward,length*bound)
          .addScaledVector(delta.normalize(),length*Math.sqrt(1-bound*bound));
        friction=Math.max(friction,Math.min(1,(Math.sqrt(width2)-Math.sqrt(d2))/length));
        active=true;
      }
      if(low) {
        const height=skin+radius-floor.w;
        const depth=height-up.dot(p);
        if(depth>1.e-9) {
          // Slide on the circle cut by the floor through the segment's
          // length sphere. A vertical landing needs a tangent direction.
          const bound=MathUtils.clamp((height-up.dot(prev))/length,-1,1);
          delta.subVectors(p,prev).projectOnPlane(up);
          if(delta.lengthSq()<1.e-13) delta.copy(along);
          p.copy(prev).addScaledVector(up,length*bound)
            .addScaledVector(delta.normalize(),length*Math.sqrt(1-bound*bound));
          friction=Math.max(friction,Math.min(1,depth/length));
          active=true;
        }
      }
      if(lid) {
        const load=lid.project(p,prev,length,radius);
        if(load>0) {friction=Math.max(friction,load);active=true;}
      }
      if(!active) break;
      if(pass===2) for(let fit=0;fit<3;fit++) {
        if(!resolve(p,prev,length,radius,chord,fit===2)) break;
      }
    }
    return friction;
  }
  pose(undefined,0);
  return {pose,project,slide,support,route,loft,
    get lid(){return lid;},
    get floor(){return low ? floor : undefined;},
  };
}
