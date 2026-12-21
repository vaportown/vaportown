import { stanceAvailable } from "./fitness-kinetic-stance";
import { getFabricIndex } from "./fitness-fabric-presets";
import { groundTrack, supportTransfer, type GroundFrame, type GroundTrack } from "./fitness-kinetic-support";
import { tissueTransition } from "./fitness-tissue-transition";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import { seatSupport } from "./fitness-tissue-seat";
import { tissueSurface } from "./fitness-tissue-field";
import { periodicPair, periodicTissue, type Tie } from "./fitness-dynamics";
import { frameAt, gravityLoad, materialFrame, tissueSites } from "./fitness-tissue";
import { alignFlight, drift, flightPath, type Flight, type flightModel } from "./fitness-flight";
import { type Impact, impactDuration, impactTravel, impactAttenuation } from "./fitness-impact";
import type { armContact, ReachTrack } from "./fitness-reach";
import type { FootPlacement } from "./fitness-capture";
import { Matrix4, Quaternion, Vector3, type Object3D, type SkinnedMesh } from "three";
import { cycleSeconds, fabrics, running, walking } from "./fitness-motion";
import { actorScale, adiposity, strengths } from "./fitness-physique";
import { baseLoad, periodicSpring, type Mode } from "./fitness-oscillator";
import { fittedTop, supportLevel } from "./fitness-underwear";
import { sample, type Profile } from "./roster";

const frames=96;

// Use the same restraint that fits the rest shape. A concealed band
// transmits shear through its own interlock, independent of a loose
// shirt or coat. A visible fitted panel uses its selected fabric.
// These ratios describe the preview's spring model. Displacement,
// speed and relative phase are distinct observables during running
// (PMID 20686995 and PMCID PMC11392946).
function chestPanel(p:Profile) {
  const level=p.sex ? 0 : supportLevel(p);
  if(level>0) {
    const low=.38,middle=.7;
    const restraint=level<middle ? 1-.15*(level-low)/(middle-low) : .85-.184*(level-middle)/(1-middle);
    const tension=.22+.73*(level-low)/(1-low);
    return {restraint,tension,inner:!fittedTop(p.top)};
  }
  // A manual tissue setting remains available even without a band.
  // It controls the response at the chest and adds no hidden mesh.
  const close=p.ease===1 && !p.surface;
  const pressure=close ? .047/fabrics[getFabricIndex(p,"top")]!.loft : 0;
  const choice=p.surface ? 0 : p.support;
  return {
    restraint:[1-pressure,1,.85,.666][choice]!,
    tension:[close ? .11 : 0,.08,.56,.95][choice]!,
    inner:false,
  };
}

type Drive={gravity:Vector3[];frame:Quaternion[];center:Vector3;spread:Vector3};
const drivers=new WeakMap<Vector3[][],Drive[]>();
const tracks=new Map<string,Vector3[][]>();
export type RigPath={ground?:GroundTrack;reach?:ReachTrack;flight?:Flight;distance:number;frames:Matrix4[][];indices:Map<string,number>};
const poses=new WeakMap<Vector3[][],RigPath>();
export const posesFor=(path?:Vector3[][])=>path ? poses.get(path) : undefined;

// Hair, clothes, and tissue sample the same unscaled, unrotated pose as
// the wearer. Different bodies, soles, and leg ratios can move the joints.
type Fit={reach:ReturnType<typeof armContact>;footing:FootPlacement|undefined;balance?:ReturnType<typeof flightModel>};

export function footingFor(fit:Fit,path?:Vector3[][]) {
  const rig=posesFor(path);
  return drift(fit.reach.contact(fit.footing,rig?.reach?.clearance,rig?.reach?.opening),rig?.flight);
}
export function settlePose(model:Object3D,fit:Fit,rig:RigPath|undefined,t:number) {
  fit.reach.apply(rig?.reach,t);
  if(fit.balance && rig?.flight) alignFlight(model,fit.balance,rig.flight,t);
}
export function pathFor(model:Object3D,pose:(motion:string,value:number,amplitude:number,shift:number,footing?:FootPlacement)=>void,
  motion:string,shift:number,distance=0,fit?:Fit,seconds=0,
  gesture?:{key:number;apply:(phase:number,duration?:number)=>void},playback=seconds || cycleSeconds,
  oral?:{key:string;apply:(phase:number)=>void}) {
  const balance=seconds>0 && (running(motion) || motion==="jump") ? fit?.balance : undefined;
  // When one leg supports more of the trunk, the straighter knee
  // carries more load despite bending less. Sample both support
  // patches on the fitted shoes, as during double support in gait.
  const shifted=stanceAvailable(motion) && fit?.reach.contact(fit.footing)?.stance?.id;
  const ground=seconds>0 && (balance || walking(motion) || motion==="carry" || shifted) ? fit?.balance : undefined;
  const face=motion==="hoist" ? [fit?.balance?.face,fit?.reach.crown] :
    motion==="chair" ? fit?.balance?.face : ground?.face;
  // Flight is reconstructed at capture speed. A manual playback
  // duration can change the head trajectory independently of flight.
  const key=[motion,shift,distance,fit?.reach.key,gesture?.key,gesture && playback,
    ground?.height,face,ground && seconds,oral?.key].join(":");
  const cached=tracks.get(key);
  if(cached) {
    tracks.delete(key);
    tracks.set(key,cached);
    return cached;
  }
  const at=(phase:number,contact=fit?.footing)=>{
    const result=pose(motion,sample(motion,phase),.86,shift,contact);
    gesture?.apply(phase,playback);
    return result;
  };
  const reach=fit?.reach.capture(motion,frames,at,fit.footing);
  const skin=model.getObjectsByProperty("isSkinnedMesh",true)[0] as SkinnedMesh;
  const {bones,boneInverses}=skin.skeleton;
  // Keep a shared palette of bind-to-studio transforms, including the
  // moving pelvis. Exclude the fingers, eyes, jaw, and rigid accessories.
  const ids=bones.flatMap((b,i)=>/^(Hips|Spine[12]?|Head|Neck|(Left|Right)(UpLeg|Leg|Foot|ToeBase|Shoulder|Arm|ForeArm|Hand|Breast|Buttock))$/.test(b.name) ? [i] : []);
  const palette:RigPath={distance,indices:new Map(ids.map((id,i)=>[bones[id]!.name,i])),frames:[]};
  if(reach) palette.reach=reach;
  const place=(phase:number,contact?:FootPlacement)=>{
    at(phase,contact);
    if(fit) settlePose(model,fit,palette,phase);
    oral?.apply(phase);
  };
  const support=fit?.reach.contact(fit.footing,reach?.clearance,reach?.opening);
  if(balance) palette.flight=flightPath(frames,seconds,running(motion),balance,support,place);
  const contact=drift(support,palette.flight);
  const sole=ground?.feet(palette.indices,fit?.footing?.rise!==undefined);
  const states:GroundFrame[]=[];
  const path=tissueSites.map(()=>[] as Vector3[]);
  const drives:Drive[]=tissueSites.map(({center},i)=>({
    gravity:[],frame:[],center:(fit?.balance?.mounts[i]??center).clone(),
    spread:fit?.balance?.spread[i]!.clone()??new Vector3(1,1,1),
  }));
  const sites=tissueSites.map(({name,pelvis},i)=>({
    index:palette.indices.get(name)!,mix:pelvis,point:drives[i]!.center,
  }));
  const tmp=new Vector3(),hip=new Quaternion();
  const pelvis=palette.indices.get("Hips")!;
  for(let f=0;f<frames;f++) {
    place(f/frames,contact);
    palette.frames.push(ids.map(i=>new Matrix4().multiplyMatrices(bones[i]!.matrixWorld,boneInverses[i]!)));
    const row=palette.frames[f]!;
    if(ground && sole) states.push({center:ground.center(),...sole(row)});
    hip.setFromRotationMatrix(row[pelvis]!).normalize();
    sites.forEach(({index,mix,point},i)=>{
      const p=point.clone().applyMatrix4(row[index]!);
      if(mix) p.lerp(tmp.copy(point).applyMatrix4(row[pelvis]!),mix);
      const q=materialFrame(i,row[index]!,hip);
      path[i]!.push(p);
      drives[i]!.frame.push(q);
      drives[i]!.gravity.push(gravityLoad(i,q,new Vector3()));
    });
  }
  if(ground) palette.ground=groundTrack(states,seconds,ground.height,fit?.footing?.rise??0,distance);
  drivers.set(path,drives);
  poses.set(path,palette);
  // Retain recent comparisons without accumulating a palette for every
  // combination of body measurements and clothing.
  if(tracks.size>=32) tracks.delete(tracks.keys().next().value!);
  tracks.set(key,path);
  return path;
}

export function springPath(path:Vector3[],omega:number,decay:number,duration=cycleSeconds) {
  const curve=periodicSpring(baseLoad(path,duration),{omega,decay},duration);
  return path.map((_,i)=>curve(i/frames,new Vector3()));
}

// Two illustrative modes per region. The slow mode carries the bulk of
// the displacement. The shorter, more damped mode responds to footfalls.
// Preset blends do not measure a person's mass or material properties.
export function dynamics(p:Profile) {
  const fat=adiposity(p),muscle=strengths(p);
  const waist=Number(p.volume===1 || p.volume===3),hips=Number(p.volume>=2);
  const chest=(p.sex ? .24 : .77)+.29*fat+.09*waist+.129*p.chest;
  const belly=.34+.69*fat+.3*waist+.145*p.waist;
  const hip=.49+.56*fat+.18*hips+.109*p.hips;
  const leg=.32+.54*fat+.08*p.thighs;
  const arm=.21+.41*fat,calf=.21+.32*fat;
  const support=chestPanel(p).restraint;
  const compression=1-.13*seatSupport(p);
  const settling=[5.8,3.8,8.7,12.2][p.damping]!;
  function region(mass:number,tone:number,rate:number,high:number,share:number,limit:number,restraint=1,ratio=1.18,axis:"y"|"z"="z") {
    const stiffness=(1+.16*tone+.04*p.definition)/Math.sqrt((.61+.45*mass)*restraint);
    const decay=settling*(1+.24*tone+.18*share)/restraint;
    const gain=p.softness/3*mass*restraint*(1-.21*tone-.064*p.definition);
    return {
      primary:{omega:rate*stiffness,decay},
      axis,compression:{omega:rate*stiffness*ratio,decay:decay*ratio},
      secondary:{omega:high*stiffness,decay:1.95*decay+3.8},
      share,limit,gain,
    };
  }
  // Support reduces motion by different amounts in each plane
  // (Milligan, The Effect of Breast Support on Running Biomechanics,
  // table 5). The panel-normal mode is stiffer than tangential shear.
  const upper=region(chest,muscle.pectorals,18.7,66,.13,.031,support,1.7);
  upper.gain*=1.18;
  const core=region(belly,muscle.abdominals,22,72,.15,.032);
  const seat=region(hip,.38*muscle.quads,24,74,.18,.029,compression,1.25);
  const thigh=region(leg,muscle.quads,31,88,.29,.022,compression,1.16,"y");
  const biceps=region(arm,muscle.biceps,34,85,.24,.016,1,1.17,"y");
  const lower=region(calf,muscle.calves,39,95,.36,.013,p.bottom===0 ? .94 : 1,1.22,"y");
  return [upper,core,seat,seat,thigh,thigh,upper,biceps,biceps,lower,lower];
}

// A fitted panel transmits tension between sites on opposite sides of
// the wearer. Across the bridge, opening the gap stretches the weft.
// Relative vertical travel shears the panel. Keep a loose layer free.
// Support changes coordination during gait (PMCID PMC11392946). These
// are bounded visual coefficients, not a fit to a measured garment.
export function textileTies(p:Profile,springs:ReturnType<typeof dynamics>) {
  const ties:{left:number;right:number;tie:Tie}[]=[];
  function attach(left:number,right:number,tension:number,fabric:number) {
    if(tension<=0) return;
    const material=fabrics[fabric]!.response;
    const across=material.weft/(material.weft+380);
    const shear=material.bias/(material.bias+46);
    const loss=material.loss/(material.loss+1.3);
    const {omega,decay}=springs[left]!.primary;
    const k=omega*omega+decay*decay;
    const linear=new Vector3(.19+.32*across,.08+.24*shear,.12+.21*shear).multiplyScalar(tension*k);
    const drag=new Vector3(1,.74,.8).multiplyScalar(tension*(.11+.19*loss)*Math.sqrt(k));
    ties.push({left,right,tie:{linear,drag}});
  }
  const {tension,inner}=chestPanel(p);
  const interlock=12;
  attach(0,6,tension,inner ? interlock : getFabricIndex(p,"top"));
  attach(2,3,.36*seatSupport(p),getFabricIndex(p,"bottom"));
  return ties;
}

const lift=new Vector3(0,.44,0);
function impulse(mode:Mode,t:number) {
  return Math.exp(-mode.decay*t)*Math.sin(mode.omega*t)/mode.omega;
}

// An impact travels equally far to the two sites of a probe. Its
// common mode uses the original impulse. For different attachment
// velocities, the differential equation gains twice the bridge's
// stiffness and damping. Include the critical and overdamped limits.
function relativeImpulse(mode:Mode,linear:number,drag:number,t:number) {
  const d=mode.decay+2*drag;
  const w2=mode.omega**2+mode.decay**2+2*linear-d*d;
  if(Math.abs(w2)<1e-9) return t*Math.exp(-d*t);
  const w=Math.sqrt(Math.abs(w2));
  return w2>0 ? Math.exp(-d*t)*Math.sin(w*t)/w :
    (Math.exp((w-d)*t)-Math.exp((-w-d)*t))/(2*w);
}

export function inertia() {
  const surface=tissueSurface(),ground=supportTransfer();
  const offsets=tissueSites.map(()=>new Vector3());
  const strikes=tissueSites.map(()=>new Vector3());
  const angles=tissueSites.map(()=>new Quaternion());
  const temp=new Vector3(),scale=new Vector3(1,1,1),local=new Quaternion();
  let source:Vector3[][]|undefined;
  let period=cycleSeconds;
  let springs:ReturnType<typeof dynamics>=[];
  let ties:ReturnType<typeof textileTies>=[];
  type Curve=ReturnType<typeof periodicSpring>;
  let response:{a:Curve;b:Curve;brace:number[]|undefined;frame:Quaternion[]|undefined;path:Vector3[]}[]=[];

  let carry:ReturnType<typeof tissueTransition>;

  const hitFrames=new WeakMap<Impact,Quaternion[]>();
  let lastHits:readonly Impact[]|undefined;
  function addImpact(event:Impact,out=offsets,age=event.age) {
    const {velocity}=event;
    if(!(age>0 && age<impactDuration) || !Number.isFinite(velocity.lengthSq()+event.phase)) return;
    let strike=hitFrames.get(event);
    if(carry && !strike) {
      strike=carry.capture(event.phase);
      hitFrames.set(event,strike);
    }
    const u=Math.min(1,(impactDuration-age)/.28),fade=u*u*(3-2*u);
    springs.forEach(({primary,secondary,compression,axis,share},i)=>{
      const distance=impactTravel(event,i),t=age-distance/6.8;
      if(t<=0) return;
      const pass=impactAttenuation(distance);
      const frame=response[i]?.frame;
      // Capture the velocity in the attachment frame at the strike.
      // A turned limb carries the remaining deflection with it.
      temp.copy(velocity);
      if(frame) {
        if(strike) local.copy(strike[i]!);
        else frameAt(frame,event.phase,local);
        temp.multiply(scale).applyQuaternion(local.invert());
      }
      strikes[i]!.copy(temp);
      const value=impulse(primary,t),over=share*impulse(secondary,t)*Math.sqrt(pass);
      const amp=pass*fade,offset=out[i]!;
      offset.addScaledVector(temp,amp*((1-share)*value+over));
      offset[axis]+=temp[axis]*amp*(1-share)*(impulse(compression,t)-value);
    });
    for(const {left,right,tie} of ties) {
      const distance=impactTravel(event,left),t=age-distance/6.8;
      if(t<=0) continue;
      const {primary,compression,axis,share}=springs[left]!;
      temp.subVectors(strikes[left]!,strikes[right]!);
      if(temp.lengthSq()<1e-22) continue;
      const gain=.5*(1-share)*fade*impactAttenuation(distance);
      for(const k of ["x","y","z"] as const) {
        const mode=axis===k ? compression : primary;
        const change=relativeImpulse(mode,tie.linear[k],tie.drag[k],t)-impulse(mode,t);
        const amount=gain*temp[k]*change;
        out[left]![k]+=amount;
        out[right]![k]-=amount;
      }
    }
  }
  // A motion switch clears the separate impact clock. Transfer the
  // strike's remaining velocity into the transient instead of freezing
  // the visible deflection. Evaluate rarely, only on that switch.
  function strikeSpeed() {
    if(!lastHits?.length) return;
    const ahead=tissueSites.map(()=>new Vector3()),behind=tissueSites.map(()=>new Vector3());
    const h=.0002;
    for(const hit of lastHits) {
      addImpact(hit,ahead,hit.age+h);
      addImpact(hit,behind,hit.age-h);
    }
    return ahead.map((v,i)=>v.sub(behind[i]!).divideScalar(2*h));
  }
  return {
    offsets,surface,stance:ground.current,
    apply(p:Profile) {
      springs=dynamics(p);
      ground.read();
      ties=textileTies(p,springs);
      scale.set(...actorScale(p));
      carry=undefined;
      lastHits=undefined;
      source=undefined;
      response=[];
      surface.fit();
    },
    move(path:Vector3[][]|undefined,phase:number,impact:number|readonly Impact[],duration=cycleSeconds,transition?:TransitionTissue) {
      ground.read(posesFor(path)?.ground,phase,transition);
      const prior=response;
      const entering=transition && carry?.from!==transition.from;
      const speed=entering ? strikeSpeed() : undefined;
      if(!transition) carry=undefined;
      if(source!==path || period!==duration) {
        const drives=path && drivers.get(path);
        const activity=posesFor(path)?.ground?.brace;
        const inputs=path?.map((row,i)=>{
          const drive=drives?.[i],frame=drive?.frame;
          const load=baseLoad(row,duration,drive?.gravity,scale);
          if(frame) load.forEach((f,j)=>f.multiply(scale).applyQuaternion(local.copy(frame[j]!).invert()));
          return {load,frame,path:row,brace:activity?.[i]};
        })??[];
        const paired=new Map<number,Curve>();
        for(const {left,right,tie} of ties) {
          const l=inputs[left],r=inputs[right];
          if(!l || !r) continue;
          const [a,b]=periodicPair(l.load,r.load,springs[left]!,tie,duration,l.brace,r.brace);
          paired.set(left,a!);
          paired.set(right,b!);
        }
        const next=inputs.map(({load,frame,path,brace},i)=>{
          const s=springs[i]!;
          const a=paired.get(i)??periodicTissue(load,s,duration,brace);
          return {a,b:periodicSpring(load,s.secondary,duration),frame,path,brace};
        });
        surface.fit(drives?.map(d=>d.center),drives?.map(d=>d.spread));
        period=duration;
        source=path;
        response=next;
      }
      if(entering)
        carry=tissueTransition(prior,response,springs,ties,scale,transition,phase,duration,carry,speed);
      if(carry && transition) carry.age=transition.age;
      offsets.forEach((offset,i)=>{
        const pair=response[i],angle=angles[i]!;
        if(carry) {
          carry.sample(i,carry.age,offset,angle);
          return;
        }
        if(pair?.frame) frameAt(pair.frame,phase,angle);
        else angle.identity();
        if(!pair) {offset.setScalar(0);return;}
        const {share}=springs[i]!;
        pair.a(phase,offset);
        offset.lerp(pair.b(phase,temp),share);
      });
      lastHits=typeof impact!=="number" ? impact :
        impact>0 && impact<impactDuration ? [{age:impact,velocity:lift,phase}] : undefined;
      if(lastHits) for(const event of lastHits) addImpact(event);
      springs.forEach(({gain,limit},i)=>{
        // Smooth strain limiting leaves a continuous release at the peak.
        const offset=offsets[i]!.multiplyScalar(gain);
        const r2=offset.lengthSq()/(limit*limit);
        offset.multiplyScalar(1/Math.sqrt(Math.sqrt(1+r2*r2)));
        if(response[i]?.frame) offset.applyQuaternion(angles[i]!).divide(scale);
      });
      surface.move(offsets,angles);
    },
  };
}
