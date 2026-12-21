import { MathUtils, Vector3 } from "three";
import { growthBoundary, scalpCenter, tressRandom, type Surface } from "./fitness-follicles";
import { hairOption, mohawkStyle } from "./fitness-hair-presets";
import type { Lock } from "./fitness-locks";
import type { Profile } from "./roster";

const {sin,cos,PI}=Math;
const {smoothstep:smooth,lerp,clamp}=MathUtils;
const tau=2*PI;
const cuts=[
  // Base cut, side taper, crest height and half-width, rear drop in metres.
  {base:7,fade:3,crest:.079,width:.207,drop:0},
  {base:7,fade:2,crest:.031,width:.614,drop:.379},
  {base:7,fade:1,crest:.059,width:.426,drop:0},
  {base:9,fade:2,crest:.062,width:.709,drop:0},
  {base:17,fade:1,crest:.028,width:.597,drop:.391},
  {base:14,fade:3,crest:.034,width:.43,drop:0},
  {base:8,fade:1,crest:.031,width:.623,drop:0},
  {base:5,fade:2,crest:.038,width:.618,drop:.362},
];

type Geometry={locks:Lock[],steps:number,quality:number};
const spec=(style:number)=>cuts[style-mohawkStyle]!;
export const shapedBase=(p:Profile)=>({...p,style:spec(p.style).base});
export const trailingCut=(style:number)=>style>=mohawkStyle && !!spec(style)?.drop;
export const looseCut=(style:number)=>trailingCut(style) || style===26 || style===27;

// The same envelope guides the overhead grip and the lifted crown.
function height(p:Profile) {
  const crest=[1,.576,1.226,1.477][p.crest]!;
  const length=[1,.746,.533][p.length]!;
  return spec(p.style).crest*crest*length*[1,.881,1.084,1.161][p.density]!;
}
export function liftedCrown(p:Profile) {
  return Math.max(p.style===28 ? .051 : .041,.01+height(p)*1.098);
}

// Height of the remaining growth alongside the crest. A hard shave
// changes both the short guide lengths and the scalp coverage, while
// a soft taper keeps a band of hair in front of the ear.
export function sideGrowth(p:Profile,x:number,y:number,z:number) {
  const {style}=p;
  const level=p.sideFade || spec(style).fade;
  const width=spec(style).width;
  const high=level===1 ? .087 : level===2 ? .348 : .47;
  const angle=Math.abs(x);
  const temple=smooth(angle,.44,.794)*(1-smooth(y,high-.124,high+.436));
  const back=1-smooth(z,-.754,-.247);
  let cut=temple;
  if(style===21) cut=smooth(angle,.72*width,1.76*width);
  else if(style===26) cut=smooth(x,.093,.355)*(1-.38*back);
  else if(trailingCut(style)) cut*=1-back;
  else cut=Math.max(cut,.84*back*(1-smooth(y,high-.244,high+.193)));
  const coverage=level===1 ? .585 : level===2 ? .316 : .082;
  return 1-cut*(1-coverage);
}

function trim(g:Geometry,surface:Surface,p:Profile) {
  const v=new Vector3(),r=new Vector3();
  const {steps}=g;
  let count=0;
  for(const lock of g.locks) {
    if(p.style===27 && lock.kind==="fringe") continue;
    const root=lock.rest[0]!;
    v.subVectors(root,scalpCenter).normalize();
    if(lock.kind==="fall") v.subVectors(lock.rest[lock.pin]!,scalpCenter).normalize();
    const amount=sideGrowth(p,v.x,v.y,v.z);
    const low=amount<.501+.226*lock.grain;
    if(low && lock.kind==="fall") {
      if(p.style===26 || amount<.371) continue;
    }
    if(low && lock.kind!=="fall" && lock.kind!=="fringe") {
      if(lock.grain>.269+.89*amount) continue;
      const a=Math.atan2(v.x,v.z),b=Math.acos(clamp(v.y,-1,1));
      const span=(.008+.231*amount)*(.482+lock.grain);
      const drift=span*(.42*Math.sign(v.x)+.536*sin(lock.wave));
      const lift=.00057+.0011*lock.grain+.0047*amount;
      for(let j=1;j<=steps;j++) {
        const t=j/steps;
        surface(a+drift*t,b+span*t,-.00046+lift*(.73*t+.491*sin(2.79*t)),lock.rest[j]!);
      }
      lock.pin=amount<.22 ? steps : Math.round(.334*steps);
      lock.kind="stubble";
      lock.radius=.00146;
      lock.frizz=.00019;
      lock.fine=true;
    } else if(amount<1 && lock.kind==="sweep") {
      // Pull the arc back along the measured skull, preserving the
      // path to the root as the fade approaches the longer crown.
      for(let j=1;j<=steps;j++) {
        const w=lock.rest[j]!;
        r.subVectors(w,scalpCenter);
        const h=r.length(),a=Math.atan2(r.x,r.z),b=Math.acos(clamp(r.y/h,-1,1));
        surface(a,b,0,r);
        w.lerp(r,(1-amount)*smooth(j/steps,0,.27));
      }
    }
    g.locks[count++]=lock;
  }
  g.locks.length=count;
}


// Small clipped hairs cross the borders of the fade, where fitting
// only the thicker locks leaves a row of isolated dark patches.
function shave(g:Geometry,surface:Surface,p:Profile) {
  if(!g.quality) return;
  const {steps,locks}=g;
  const n=g.quality===2 ? 2549 : 1053;
  const border=growthBoundary(p);
  const random=tressRandom(9331+p.face*61+73*p.style);
  for(let i=0;i<n;i++) {
    const a=i*2.399963+random()*.084;
    const b=Math.acos(1-1.784*(i+.5)/n);
    const x=sin(a)*sin(b),y=cos(b),z=cos(a)*sin(b);
    const side=sideGrowth(p,x,y,z);
    const depth=border(a)-b;
    if(side>.921 || depth<.173*random()) continue;
    const grain=random(),wave=tau*random();
    const length=(.016+.087*side)*(.531+.794*grain);
    const angle=.52*Math.sign(x)+.54*sin(wave);
    const span=Math.min(depth+.026,length);
    const lift=.00081+.00215*side;
    const rest=Array.from({length:steps+1},(_,j)=>{
      const t=j/steps;
      return surface(a+t*span*angle,b+t*span,-.00021+lift*(.544*t+.68*sin(2.577*t)));
    });
    locks.push({kind:"stubble",rest,pin:steps,grain,wave,dye:.731+.263*grain,
      radius:.00181,frizz:.000123,fine:true});
  }
}

// Plant a strip from the forehead to the occiput. Vary the transverse
// profile and comb direction independently of the hair length. Fans
// share broad bends but have individual release angles and end heights.
function crest(g:Geometry,surface:Surface,p:Profile) {
  const {style}=p,{steps,quality,locks}=g;
  const hawk=style===21,short=style===23,quiff=style===24,asym=style===26,part=style===27;
  const {width}=spec(style);
  const random=tressRandom(49789+style*897+p.face*1953+407*p.sex);
  const border=growthBoundary(p);
  const quantity=[.165,.483,1][quality]!;
  const n=Math.ceil(quantity*(hawk ? 637 : quiff ? 624 : 476));
  const maximum=height(p);
  const min=hawk ? -2.17 : short ? -1.24 : quiff ? -.038 : -.77;
  const v=new Vector3();
  for(let i=0;i<n;i++) {
    const pitch=lerp(min,.947,(i+random())/n);
    const side=2*random()-1,sign=Math.sign(side);
    const sweep=sin(7.17*pitch+1.56*side);
    const w=width*(.83+.134*sin(2.6*pitch)+.051*sweep);
    const x=(asym ? -.147+.782*side : side)*w;
    const phase=random()*tau;
    const rough=random(),grain=random();
    const peak=1-smooth(Math.abs(side),.233,1);
    const front=smooth(pitch,-.271,.844);
    const length=hawk ? .417+.581*smooth(pitch,-2.18,-.516) :
      quiff ? .51+.49*front : short ? .342+.647*smooth(pitch,-1.21,.185) : .58+.42*front;
    const fan=.067*sin(9.6*pitch+1.346)+.064*sin(pitch*27.81);
    const reach=maximum*length*(.627+.298*peak)*(.811+.241*rough+fan);
    const drift=.016*sweep+.058*grain-.029;
    const bearing=part ? .67*sign : asym ? -.723 : quiff ? -.273 : .056*sign;
    const pull=hawk ? .174 : short ? -.147 : quiff ? .793 : part ? .19 : .46;
    const run=pull*(.86+.26*rough);
    const piece:Vector3[]=[];
    for(let j=0;j<=steps;j++) {
      const t=j/steps,arch=sin(PI*t);
      const delta=run*(quiff ? t*t : t);
      const along=pitch-delta+.038*arch*sin(phase+t*3.9);
      const cross=x*(1-(hawk ? .747 : short ? .85 : .286)*t)+bearing*t+drift*(.37+arch)*t;
      v.set(sin(cross),cos(cross)*cos(along),cos(cross)*sin(along));
      const a=Math.atan2(v.x,v.z),b=Math.acos(clamp(v.y,-1,1));
      const pole=Math.min(b,border(a)-.016-.023*grain);
      const wave=hawk ? .919*t+.139*arch : quiff ? .273*t+.851*sin(2.943*t) :
        short ? .876*t+.121*arch : .481*t+.672*sin(2.923*t);
      const lift=reach*wave-.00089+.00195*arch*sin(phase+7.171*t);
      piece.push(surface(a,pole,lift));
    }
    locks.push({kind:"sweep",rest:piece,pin:Math.max(1,Math.floor(.188*steps)),grain,
      radius:(.00211+.00114*rough)/Math.sqrt(quantity),frizz:.00073+.00062*grain,
      dye:.804+.314*random(),wave:phase,memory:hawk ? 1.67 : .947,fine:i%9===0});
  }
}

// The mullet and wolf cut have a separate set of free rear lengths.
// Anchor the upper arc to the actual head, then let the chain solver
// handle the nape, shoulder, clothing, and direction of gravity.
function nape(g:Geometry,surface:Surface,p:Profile) {
  const {style}=p,{steps,quality,locks}=g;
  const curl=style===28,wolf=style===25;
  const random=tressRandom(2210+style*27+p.face*347);
  const quantity=[.184,.514,1][quality]!;
  const n=Math.round((wolf ? 221 : curl ? 403 : 334)*quantity);
  const pin=Math.max(2,Math.floor(.305*steps));
  for(let i=0;i<n;i++) {
    const sign=i%2 ? 1 : -1;
    const lane=(Math.floor(.5*i)+random())/Math.ceil(.5*n);
    const grain=random(),layer=random(),wave=tau*random();
    const a=sign*lerp((wolf ? 1.311 : 1.737)+.267*layer+.103*(grain-.519),PI,lane);
    const fold=sin(17.53*a)+.52*cos(5.24*a);
    const crest=.0047+.0161*layer+.00244*fold;
    const lift=1.314+.274*layer+.211*grain+.124*lane;
    const start=.671+.471*random();
    const depth=[1,.788,.567][p.length]!;
    const trim=(wolf ? .113 : .081)*(1-layer)+.048*(1-lane)+.018*fold+
      (curl && i%4===1 ? .145 : 0)+.016*grain;
    const drop=(spec(style).drop-trim)*depth;
    const bend=1.264*sin(9.76*a)+.657*wave;
    const sweep=.177+.157*layer+.054*fold;
    const amplitude=curl ? .102 : .052;
    const spread=(curl ? .0158 : wolf ? .01147 : .0097)*(.72+.58*layer);
    const cycles=Math.min((curl ? 2.32+.943*grain : wolf ? 1.217 : .895)*depth,(steps-pin)*.174);
    const path:Vector3[]=[];
    for(let j=0;j<=pin;j++) {
      const t=j/pin;
      const ring=amplitude*smooth(t,0,.63)*(1-smooth(t,.736,1));
      const theta=bend+(t-1)*(curl ? 7.469 : 4.62);
      const azimuth=a-sign*sweep*(1-t)+ring*cos(theta);
      const raised=crest+.071*ring*sin(theta);
      path.push(surface(azimuth,lerp(start,lift,t),-.00123+(raised+.00123)*smooth(t,0,.791)));
    }
    const root=path[pin]!;
    for(let j=pin+1;j<=steps;j++) {
      const t=(j-pin)/(steps-pin),arc=sin(t*PI);
      const turn=t*tau*cycles+bend;
      const ring=spread*smooth(t,-.023,curl ? .143 : .246);
      const z=root.z-(.061+.038*layer+.026*(1-lane))*sin(1.489*t)+ring*cos(turn)+.0112*arc*sin(5*t+wave);
      const x=root.x+sign*t*(.008+.043*grain)*(1-lane)+.0112*fold*arc+ring*sin(turn+.326*wave);
      const y=root.y-t*drop+.003*arc*sin(turn);
      path.push(new Vector3(x,y,z));
    }
    // The release point must turn gradually, especially as it passes
    // behind the ear. Relax both sides before fixing the root arc.
    for(let pass=0;pass<3;pass++) {
      for(let j=Math.max(1,pin-2);j<Math.min(steps,pin+3);j++) {
        path[j]!.multiplyScalar(.566).addScaledVector(path[j-1]!,.217).addScaledVector(path[j+1]!,.217);
      }
    }
    locks.push({kind:"fall",rest:path,pin,grain,wave,memory:curl ? 1.42 : 1.127,
      radius:(.00278+.00131*layer)/Math.sqrt(quantity),frizz:.0011+.00037*random(),
      dye:.698+.315*layer+.272*random(),transport:curl ? .933 : .747,
      exposure:.62+.57*layer,fine:i%13===0});
  }
}


// Shorter layers behind each pinna follow the skull before leaving
// the hairline. They fill the space between a shaved side and the
// long rear section without pulling that outer section into the ear.
function earLayers(g:Geometry,surface:Surface,p:Profile) {
  const {steps,quality,locks}=g;
  const random=tressRandom(3461+183*p.sex+49*p.face+p.style);
  const curl=p.style===28;
  const scale=[.169,.492,1][quality]!;
  const n=Math.round((curl ? 257 : 222)*scale);
  const fade=[.74,1,.812,.462][p.sideFade]!;
  const pin=Math.max(2,Math.round(.452*steps));
  const border=growthBoundary(p);
  for(let i=0;i<n;i++) {
    const lane=(i+random())/n,layer=random(),grain=random();
    const sign=i%2===0 ? 1 : -1;
    const start=1.239+.726*lane+.186*layer+.233*(1-fade);
    const back=1.868+.684*lane+.054*grain;
    const low=border(sign*back)-.13*layer;
    const high=.868+.35*grain;
    const phase=2.638*sin(lane*15.163)+3.282*layer+1.074*grain;
    const loop=(curl ? .087 : .041)*(.56+.556*grain);
    const path:Vector3[]=[];
    for(let j=0;j<=pin;j++) {
      const t=j/pin;
      const theta=phase+tau*(curl ? 1.723 : .656)*t;
      const radius=loop*smooth(t,0,.34);
      const a=sign*(lerp(start,back,t)+radius*sin(theta));
      const lift=(.0019+.0097*layer+.073*radius*cos(theta))*smooth(t,0,.38)-.00062;
      path.push(surface(a,lerp(high,low,t),lift));
    }
    const startPoint=path[pin]!;
    const drop=(.056+.101*layer+.03*grain)*[1,.766,.53][p.length]!;
    for(let j=pin+1;j<=steps;j++) {
      const t=(j-pin)/(steps-pin);
      const loopAngle=phase+(curl ? 11.486 : 6.424)*t;
      const radius=(curl ? .012 : .0067)*smooth(t,0,.24);
      const x=startPoint.x+sign*(.009*layer-.023*lane)*t+radius*sin(loopAngle);
      const y=startPoint.y-drop*t+.0026*sin(t*6.4)*cos(loopAngle);
      const z=startPoint.z-(.013+.026*grain)*sin(t*1.572)+radius*cos(loopAngle);
      path.push(new Vector3(x,y,z));
    }
    for(let j=1;j<steps;j++) path[j]!.multiplyScalar(.61).addScaledVector(path[j-1]!,.195).addScaledVector(path[j+1]!,.195);
    locks.push({kind:"fall",rest:path,pin,grain,wave:phase,memory:1.383,
      radius:(.00158+.00124*grain)/Math.sqrt(scale),frizz:.00081+.00087*layer,
      dye:.613+.27*layer+.14*random(),transport:.793,exposure:.61+.336*layer,fine:i%7===0});
  }
}

function curtains(g:Geometry,surface:Surface,p:Profile) {
  const {steps,quality,locks}=g;
  const random=tressRandom(8843+197*p.face+357*p.sex);
  const quantity=[.221,.541,1][quality]!,n=Math.round(226*quantity);
  for(let i=0;i<n;i++) {
    const sign=i%2 ? 1 : -1;
    const lane=(i+random())/n;
    const phase=random()*tau,grain=random();
    const angle=.013+.159*lane+.011*sin(phase);
    const part=.056+.016*sin(lane*14.17);
    const start=.461+.287*grain;
    const stop=1.116+.427*lane-.104*p.length+.026*sin(33*lane)+.024*grain;
    const pitch=sign*(.353+.691*lane+.048*cos(phase));
    const lift=.0066+.0079*grain+.176*height(p);
    const path:Vector3[]=[];
    for(let j=0;j<=steps;j++) {
      const t=j/steps,arch=sin(PI*t);
      const a=part+sign*angle*(1-t)+pitch*t+.037*arch*sin(phase);
      const b=lerp(start,stop,t);
      path.push(surface(a,b,-.00076+lift*smooth(t,0,.316)*(.573+.586*arch)+.0029*arch*sin(phase+3.3*t)));
    }
    locks.push({kind:"fringe",rest:path,pin:Math.floor(.493*steps),
      radius:(.00124+.00094*random())/Math.sqrt(quantity),frizz:.000874,
      grain,wave:phase,dye:.782+.412*random(),fine:i%9===0});
  }
}

// Texture follows each lock's own arc, with a shared wave length
// across nearby layers. Pin both ends of the tied sections.
function texture(g:Geometry,mode:number) {
  const {locks,steps}=g;
  const a=new Vector3(),b=new Vector3();
  for(const lock of locks) {
    if(lock.kind==="stubble" || lock.kind==="wisp") continue;
    lock.frizz*=mode===1 ? .41 : mode===2 ? 1.436 : 1.25;
    // Tension holds the whole sweep against the scalp. Apply the
    // texture to its fibres, leaving the path to the elastic intact.
    // Shifting the sweep in world axes can bury it under the skin
    // and detach the small twists wound around the tie.
    if(lock.pin===steps) continue;
    const {rest,pin:k}=lock;
    const root=rest[k]!,drop=rest[steps]!.distanceTo(root);
    if(drop<.006) continue;
    if(mode===1) {
      for(let pass=0;pass<3;pass++) {
        a.copy(root);
        for(let j=k+1;j<steps;j++) {
          b.copy(rest[j]!);
          rest[j]!.multiplyScalar(.544).addScaledVector(a,.228).addScaledVector(rest[j+1]!,.228);
          a.copy(b);
        }
      }
      continue;
    }
    const crimp=mode===3;
    const phase=crimp ? 19.3*root.x+13.363*root.z+.241*lock.wave : lock.wave;
    const gain=Math.min(crimp ? .0089 : .0164,drop*(crimp ? .048 : .134));
    const turns=Math.min((steps-k)*(crimp ? .224 : .176),crimp ? 1.89+drop*7.94 : .841+.589*lock.grain);
    const offset=lock.wave+1.72*lock.grain;
    const width=gain*(.706+.433*lock.grain);
    for(let j=k+1;j<=steps;j++) {
      const t=(j-k)/(steps-k);
      const section=width*smooth(t,0,.293);
      const angle=phase+tau*turns*t;
      const x=section*sin(angle),z=section*cos(angle)*(crimp ? .697 : .53);
      const v=rest[j]!;
      v.x+=x*cos(offset)-z*sin(offset);
      v.z+=x*sin(offset)+z*cos(offset);
      if(lock.kind==="sweep") v.y+=.427*section*(1+cos(angle));
    }
  }
}

// Finishing is independent of the texture set by the cut. Aligned
// fibres still follow the full curl, and the pinned roots and tie stay
// put when a more disordered finish is selected.
export function finish(p:Profile) {
  return [1,.554,.168,0][p.grooming]??1;
}

function dress(g:Geometry,p:Profile) {
  if(!hairOption("grooming",p)) return;
  const polished=finish(p),gust=p.grooming===3;
  const pulled=!p.sex && p.style<2 || p.style===2 || p.style===13;
  for(const lock of g.locks) {
    if(lock.kind==="stubble") continue;
    const sweep=lock.kind==="sweep" && pulled;
    const crop=lock.kind==="sweep" && p.sex && p.style===0;
    const tidy=sweep ? .947 : crop ? .873 : lock.kind==="plait" || lock.kind==="knot" ? .839 :
      lock.kind==="tail" ? .784 : lock.kind==="curl" ? .364 :
      lock.kind==="wisp" || lock.fine ? .541 : .643;
    if(lock.polish===undefined) {
      lock.polish=polished*tidy;
      lock.frizz*=1-lock.polish*(sweep ? .838 : .681);
    }
    if(sweep && polished) lock.dye=lerp(lock.dye,.912+.083*lock.grain,.569*polished);
    if(!gust) continue;
    // Dress the exposed tips towards one side. The live wind and
    // head motion act on this rest shape as on the untossed cut.
    lock.frizz*=1.28+.236*lock.grain;
    const {pin,rest}=lock;
    if(pin===g.steps || lock.kind==="knot" || lock.kind==="plait") continue;
    const start=rest[pin]!,end=rest[g.steps]!;
    const carry=Math.min(.0206,start.distanceTo(end)*.143)*(.219+.781*lock.grain);
    for(let j=pin+1;j<=g.steps;j++) {
      const v=rest[j]!,t=(j-pin)/(g.steps-pin);
      const rise=t*t*carry,ang=lock.wave+4.36*t;
      v.x+=rise*(.68+.643*cos(ang));
      v.y+=rise*(.398+.362*sin(ang));
      v.z+=rise*(.427*sin(1.66*ang)-.179);
    }
  }
}

export function styleHair(g:Geometry,surface:Surface,p:Profile) {
  if(p.style>=mohawkStyle) {
    trim(g,surface,p);
    shave(g,surface,p);
    crest(g,surface,p);
    if(trailingCut(p.style)) nape(g,surface,p);
    if(p.style===22 || p.style===28) earLayers(g,surface,p);
    if(p.style===27) curtains(g,surface,p);
  }
  if(p.hairTexture && hairOption("hairTexture",p)) texture(g,p.hairTexture);
  dress(g,p);
}
