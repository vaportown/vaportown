import { MathUtils, Vector3 } from "three";
import { crownDensity, templeFade, shavedStyle, thinningStyle, growthBoundary, longWaveStyle, partLine, scalpLine, scalpCenter, tressRandom, type Surface } from "./fitness-follicles";
import type { Profile } from "./roster";
import { openCrown } from "./fitness-headwear";
import { mountedRolls } from "./fitness-headwear-style";
import { hatAllowance, tieHeight } from "./fitness-headwear-fit";
import { mohawkStyle } from "./fitness-hair-presets";
import { finish, liftedCrown, looseCut, shapedBase, styleHair } from "./fitness-hair-styles";

const {smoothstep:smooth,lerp,clamp}=MathUtils;
const pi=Math.PI;
const tau=pi*2;
const {sin,cos}=Math;

export type LockKind="sweep"|"stubble"|"curl"|"fall"|"fringe"|"tail"|"plait"|"knot"|"wisp";
export interface Lock {
  kind:LockKind;
  rest:Vector3[];
  // The first unbound section starts after this sample. The zero
  // derivative at the root follows the comb or the hair tie. A guide
  // pinned through its final sample is drawn tight into the elastic.
  pin:number;
  radius:number;
  dye:number;
  grain:number;
  frizz:number;
  wave:number;
  memory?:number;
  exposure?:number;
  // Rotate high-frequency curl with the moving centreline.
  transport?:number;
  // A stray section still collides with the cheek but needs no core.
  fine?:boolean;
  // Radius of a single strand in sparse areas without a solid core.
  fibreRadius?:number;
  // The amount of alignment left by the finishing comb, from 0 to 1.
  polish?:number;
}

// Lift a combed path over the measured scalp. Interpolating radial directions
// keeps the strand outside the skull when it crosses from one side to the other.
function shell(surface:Surface,a:Vector3,b:Vector3,t:number,height:number,raise=0,sweep=0) {
  const ang=Math.acos(clamp(a.dot(b),-.9999,.9999));
  const axis=a.clone().multiplyScalar(sin(ang*(1-t))).addScaledVector(b,sin(ang*t)).normalize();
  if(raise || sweep) {axis.x+=sweep;axis.y+=raise;axis.normalize();}
  return surface(Math.atan2(axis.x,axis.z),Math.acos(clamp(axis.y,-1,1)),height);
}

// Round authored bends before the distance constraints are captured.
// Pin the two endpoints so smoothing cannot move a follicle or a tie.
function soften(path:Vector3[],passes:number) {
  const prev=new Vector3(),cur=new Vector3();
  for(let k=0;k<passes;k++) {
    prev.copy(path[0]!);
    for(let j=1;j<path.length-1;j++) {
      cur.copy(path[j]!);
      path[j]!.multiplyScalar(.48).addScaledVector(prev,.26).addScaledVector(path[j+1]!,.26);
      prev.copy(cur);
    }
  }
  return path;
}

// Ease a combed strand along the hairline as it approaches the ear.
// A straight sweep at the temple can otherwise cross several millimetres
// of bare skin below the part, especially on a closely cropped side.
function rim(surface:Surface,rest:Vector3[],border:(a:number)=>number,grain:number,pulled:boolean,curl:boolean) {
  const cap=rest.length-1,first=new Vector3(),d=new Vector3();
  const reserve=curl ? .016+.018*grain : .027+.08*grain;
  let raised=false;
  for(let j=1;j<=cap;j++) {
    const p=rest[j]!;
    if(p.y>1.753) continue;
    const t=j/cap;
    if(pulled && t>.54) break;
    d.subVectors(p,scalpCenter);
    const u=Math.atan2(d.x,d.z);
    if(pulled && Math.abs(u)>2.42) continue;
    const b=Math.atan2(Math.hypot(d.x,d.z),d.y);
    const edge=border(u);
    const over=b-edge+reserve;
    if(over<=0) continue;
    const damp=pulled ? 1-smooth(t,.35,.54) : 1;
    const lift=p.distanceTo(scalpCenter)-surface(u,b,0,first).distanceTo(scalpCenter);
    const shift=damp*smooth(t,0,.178)*over*over/(over+.46*reserve);
    surface(u,b-shift,lift,p);
    raised=true;
  }
  return raised;
}

function nearLift(a:number,o:number,sign:number) {
  return .00324*sin(8.5*a+4.65*o)+.00137*cos(9.*a+1.47*sign)-.0031*(1.-smooth(o,0,.07));
}

function dir(u:number,v:number) {
  return new Vector3(sin(u)*sin(v),cos(v),cos(u)*sin(v));
}

// The swept fringe fans out from a whorl high on the occiput. A
// constant comb vector projected onto a sphere places its singularity
// at the temple and exposes a bare disc. Rotate the radial flow as
// it approaches the crown and trail it down on both sides.
const whorl=new Vector3(.208,.798,-.564).normalize();
function fringeFlow(normal:Vector3) {
  const spin=lerp(-normal.x,1.064,smooth(normal.y,.208,.802))+
    1.71*smooth(whorl.dot(normal),.824,.976);
  const swirl=new Vector3().crossVectors(normal,whorl);
  return normal.clone().multiplyScalar(normal.dot(whorl)).sub(whorl).addScaledVector(swirl,spin).normalize();
}

const loftByDensity=[0,-.002,.003,.006] as const;
// Conservative radial extents in metres for the frontal cap. These
// include the outer follower radius and are shared with overhead
// object placement. Looping curls lose loft as their length decreases.
const crown=[.014,.015,.013,.034,.064,.042,.025,.025,.031,.024,.067,.034,.033,.014,.032,.033,.032,.034,.038,.001,.019];
export function crownAllowance(p:Profile) {
  if(p.surface!==0) return 0;
  const hat=hatAllowance(p);
  if(hat && !openCrown(p.headwear)) return hat;
  return Math.max(hat,uncoveredCrown(p));
}

function uncoveredCrown(p:Profile) {
  if(p.style>=mohawkStyle) return liftedCrown(p);
  if(p.sex && p.style===1) return .009;
  if(p.style===shavedStyle) return crown[shavedStyle]!;
  const i=p.sex && p.style===0 ? 7 : p.style;
  const drop=i===3 ? .004 : i===4 || i===10 ? .01 : i===5 ? .006 : 0;
  return crown[i]!+loftByDensity[p.density]!-drop*p.length;
}

// A side part moves the first follicles towards a receding temple.
// Use the local hairline as a soft limit before tracing the comb over
// the skull. Clamping every root to one angle leaves a painted ridge.
function partRoot(x:number,z:number,sex:number) {
  const p=new Vector3(x,Math.sqrt(Math.max(0,1-x*x-z*z)),z).normalize();
  if(z<=.55) return p;
  const a=Math.atan2(x,z),b=Math.acos(p.y);
  const excess=b+.067-scalpLine(a,sex);
  return excess>0 ? dir(a,b-excess*excess/(excess+.051)) : p;
}

// Group the contour and phase by position around the part. Space
// turns in metres so layers ending at different heights share a
// broad bend but finish at different points on that bend.
function wavePattern(a:number,o:number,phase:number,drift:number,exposed:number) {
  const family=17*a+.69*sin(a*7)+.18*phase;
  const roll=sin(8*a+.17*phase)+.52*cos(4*a);
  const level=.058*exposed+.032*sin(family)+.016*cos(33*a+.174*phase);
  return {
    family,
    level:.091+level+.038*(1-smooth(o,-.008,.318))+.057*Math.abs(sin(a))**1.43+.023*drift,
    amplitude:(.0186+.0048*cos(family)+.0028*roll)*(1+.316*exposed),
    cycles:4.61+.55*roll+.106*drift,
    start:.762*roll+.146*drift+.113*phase,
    hook:1.21*Math.sign(a)*(1-smooth(o,.817,.974))+.421*sin(26*a+.3*phase),
    memory:2.487+.53*roll+.288*drift,
    pigment:.942+.162*sin(family)+.127*roll,
  };
}

// Only unbound fringes and longer cuts ask the collision solver to
// fit the face, shoulders and clothing. The rest use the scalp grid.
export function needsHairContact(p:Profile) {
  return looseCut(p.style) || p.style===8 || (p.style>=11 && p.style<=longWaveStyle) || (!p.sex && p.style<2);
}

export function comb(surface:Surface,profile:Profile,quality:number) {
  const source=profile.style>=mohawkStyle ? shapedBase(profile) : profile;
  const shape=combBase(surface,source,quality);
  styleHair(shape,surface,profile);
  mountedRolls(shape,surface,profile);
  return shape;
}

function combBase(surface:Surface,profile:Profile,quality:number) {
  const {sex,style,density,length}=profile;
  const cut=style-6;
  const high=quality===2,small=quality===0;
  const quantity=small ? .202 : high ? 1 : .55;
  const longWaves=style===longWaveStyle;
  const straight=cut===6;
  const loose=straight || longWaves;
  const layers=Math.round((loose ? 396 : 446)*quantity);
  const knit=cut===7 || (!sex && style===1);
  const coil=style===4 || style===5 || style===10;
  const fringe=cut===9 || cut===11;
  const waved=cut===10 || cut===11;
  const bob=cut===5 || cut===8 || cut===9 || waved;
  const pressed=finish(profile);
  const polished=bob ? pressed*([waved ? .853 : .968,1,.456,.64][profile.hairTexture]??.853) : 0;
  const shaved=style===shavedStyle,thin=style===thinningStyle;
  const short=sex && style<2 || style>=3 && style<=10 || shaved || thin;
  const buzz=!!sex && style===1;
  const crop=!!sex && style===0;
  const swept=style===8 || cut===5 || cut===7;
  const pulled=style<3 && !short || knit;
  const pony=!sex && style===0;
  const volume=loftByDensity[density]!;
  const steps=shaved ? 4 : knit ? [20,35,50][quality]! :
    loose ? [18,22,36][quality]! : coil ? [9,14,22][quality]! :
    waved ? [12,23,36][quality]! : style===2 ? [11,19,28][quality]! : short ? [8,14,20][quality]! : [10,19,29][quality]!;
  const fallPasses=straight ? high ? 5 : 3 : high ? 3 : 2;
  const locks:Lock[]=[];
  const border=growthBoundary(profile);
  // Let the crop sweep past its follicles onto the forehead. Holding
  // the entire strand inside the growth line folds the fringe back on
  // itself. It needs the original limit at the temples and ears.
  const trim=.046*length,fringeLine=1.069-trim;
  const cutLine=crop ? (a:number)=>lerp(fringeLine+.107,border(a),smooth(Math.abs(a),.43,.816)) : border;
  const random=tressRandom(514109+style*733+sex*419+profile.face*809);
  const varied=()=>random()*2-1;
  const add=(kind:LockKind,radius:number,pin:number,frizz:number,fn:(t:number)=>Vector3,memory=1)=>{
    const grain=random(),dye=.807+.274*random()+.11*grain;
    const rest=Array.from({length:steps+1},(_,j)=>fn(j/steps));
    if(kind==="fall" || kind==="sweep" || kind==="fringe" || kind==="wisp")
      soften(rest,small ? 1 : kind==="fall" ? fallPasses : high ? 4 : 2);
    if(!shaved && (pulled || short) && (kind==="sweep" || kind==="stubble" || (kind==="curl" && style!==4))) {
      const raised=rim(surface,rest,cutLine,grain,pulled && pin>.6,kind==="curl");
      // Blend the turn into the helix where it clears the temple.
      if(raised && kind==="curl") {
        const a=new Vector3(),b=new Vector3();
        soften(rest,2);
        const reverse=(v:Vector3,j:number)=>j>0 && j<steps &&
          a.subVectors(v,rest[j-1]!).dot(b.subVectors(rest[j+1]!,v))<0;
        if(rest.some(reverse)) for(let j=1;j<steps;j++) {
          const guide=a.copy(rest[0]!).lerp(rest[steps]!,j/steps);
          rest[j]!.lerp(guide,.571);
        }
      }
    }
    locks.push({kind,radius:radius/Math.sqrt(quantity),rest,
      pin:pin===1 ? steps : Math.min(steps-2,Math.max(0,Math.floor(pin*steps))),grain,dye,frizz,wave:random()*tau,memory});
  };
  // The occiput moves with the edited skull. Fit the bun an elastic's
  // thickness above this skull rather than around a fixed world point.
  const tie=style===2 ? surface(pi-.021,1.416,.00845+.43*volume) :
    knit && cut===7 ? new Vector3(-.004,1.57,-.075) : new Vector3(.003,1.699,-.073-.009*sex);
  if(profile.headwear) tieHeight(profile,tie);
  const hairline=(a:number)=>border(a)+.024*varied();

  if(shaved) {
    // A close shave leaves short anchored ends. Keep the exposed scalp
    // between them and preserve the variation in local follicle angles.
    const count=[1,.643,1.159,1.372][density]!;
    const n=Math.round(quantity*count*(small ? 1270 : high ? 5344 : 4131));
    for(let i=0;i<n;i++) {
      const a=i*2.399963%tau-pi+.014*varied();
      const b=Math.acos(1-1.83*(i+.5+.348*varied())/n);
      const depth=border(a)-b;
      if(depth<.073*random()) continue;
      const shadow=.431+.569*smooth(depth,.046,.336);
      const height=(.000173+.00034*random())*shadow*(.54+.46*count);
      const sweep=.00187*varied(),slip=.00247*varied();
      add("stubble",.000486,1,.000015,t=>surface(a+sweep*t,b+slip*t,-.000133+height*t));
    }
    return {steps,locks,quality};
  }

  const retention=thin ? crownDensity(profile) : undefined;

  // Pulled styles gather in layers at the nape or crown. Paths start
  // along the temples and neck as well as the visible forehead.
  if(pulled) {
    // A rear helmet guard lowers the tie as far as a nape plait.
    // Route those roots over the skull before sweeping them down.
    const lowPull=cut===7 || tie.y<scalpCenter.y-.014;
    // Draw more, narrower lanes round the hairline for close views.
    const lanes=high ? 1.76 : small ? 1 : 1.37;
    const n=Math.round(617*quantity*lanes);
    const goal=tie.clone().sub(scalpCenter).normalize();
    for(let i=0;i<n;i++) {
      const a=(i+.296+.409*random())/n*tau-pi;
      const b=hairline(a)-random()*.049;
      const temple=smooth(Math.abs(a),.551,1.18)*(1-smooth(Math.abs(a),1.244,2.37));
      const root=dir(a,b);
      // The low plait starts on the far side of the head. Direct
      // interpolation would take the central part below the jaw.
      // Put both waypoints over the crown before releasing at the tie.
      const rear=smooth(-cos(a),.075,.87),front=smooth(cos(a),-.22,.89);
      const lead=lowPull ? new Vector3(.97*sin(a),.13+.88*front,-.21)
        .lerp(root.clone().lerp(goal,.291),rear).normalize() : root;
      const exit=lowPull ? new Vector3(.706*sin(a),-.148+.668*front,-.85)
        .lerp(root.clone().lerp(goal,.714),rear).normalize() : goal;
      const lane=varied()*.0062*(1-.526*pressed);
      const height=.0022+.00127*random()+volume*.46+(.00074*cos(12.*a)+.00053*sin(21*a))*(1-.829*pressed);
      const bias=varied()*.00077;
      const part=.18*Math.max(0,cos(a))*(lowPull ? 1 : .27);
      const reach=(.029+.052*rear)*random()+(.356-.11*rear)*random()**6*(1-.594*pressed);
      const width=(.00154+.00091*random())*(.742+.247*front)/Math.sqrt(lanes);
      const rhythm=sin(27*a+2.62*rear)+.58*sin(47*a);
      // Gather a disc of hair into the elastic. Collapsing all of the
      // ends onto the centre exposes a hole when looking up the tie.
      const bundle=new Vector3(tie.x+lane,tie.y+bias,tie.z+.002);
      if(style===2) {
        const radius=.0087+.386*lane+.31*volume;
        bundle.x=tie.x+radius*sin(a);
        bundle.y=tie.y+radius*cos(a)+bias;
        bundle.z=tie.z-.172*radius*cos(a);
      } else if(pony || knit) {
        bundle.x=tie.x+.0091*sin(a)+.412*lane;
        bundle.y+=.0031*cos(a)-.003;
        bundle.z+=.0066*cos(a);
      }
      add("sweep",width,1,.00053,t=>{
        const u=t*(1-reach)+reach;
        const crown=sin(u*pi);
        const sweep=.00051*rhythm*sin(6.53*u+1.2*a)+bias*.69*sin(12.16*u);
        const lay=pressed*(1.-smooth(u,.264,.613))*front;
        const loft=(height+(.00264+sweep+.00133*pressed)*crown+
          .00386*lay*sin(pi*Math.min(1.,u/.732)))*smooth(t,-.019,.176)-.00117;
        let p:Vector3;
        if(lowPull) {
          const v=1-u;
          const direction=root.clone().multiplyScalar(v*v*v)
            .addScaledVector(lead,3*v*v*u).addScaledVector(exit,3*v*u*u).addScaledVector(goal,u*u*u);
          direction.x+=part*.28*sin(tau*u)+lane*crown;
          direction.normalize();
          p=surface(Math.atan2(direction.x,direction.z),Math.acos(direction.y),loft+.0011*crown);
        } else {
          const rise=crown*(1.-u)*temple*(.267+lane*17);
          // Sweep the drawn section off centre over the crown. Keep
          // the tilt below the temple so the ear remains exposed.
          const over=lay*sin(pi*Math.min(1.,u/.724))*(.326+.066*sin(a*2+.463));
          p=shell(surface,root,goal,u,loft,rise,over);
          // The pull fans adjacent rows into small curved sections.
          // Leave the root, back of the ear, and elastic undisturbed.
          const skew=crown*(1-smooth(u,.431,.761))*smooth(t,0,.148)*front;
          const strand=(.00312*sin(21.*a+4.3*u)+.00177*cos(49.*a-7.8*u))*(1-.739*pressed);
          p.x+=lane*crown*.54+.04*part*sin(tau*u)+skew*cos(a)*strand;
          p.z-=skew*sin(a)*strand;
          p.y+=(bias+sweep)*crown+skew*(lane*.18+.00083*sin(7.*u+25.1*a));
        }
        const pull=smooth(u,lowPull ? .743 : .69,1);
        return p.lerp(bundle,pull);
      });
    }
  }

  // Alternate the three crossings of a plait. The lobes keep the
  // figure-eight section while the central braid carries its weight.
  if(knit || pony) {
    const drop=(cut===7 ? .438 : pony ? .344 : .327)*[1,.785,.59][length]!;
    const n=Math.round((knit ? 54 : 99)*quantity);
    for(let i=0;i<n;i++) {
      const a=i*2.39996;
      const r=Math.sqrt((i+.5)/n);
      const side=(i%3)*tau/3;
      const drift=varied(),layer=random(),phase=random()*tau;
      const tail=drop*(knit ? 1-.012*r :
        1-(.149-.066*pressed)*r-(.056-.017*pressed)*layer);
      const h=cos(a)*r,w=sin(a)*r;
      add(knit ? "plait" : "tail",knit ? .00451 : .00543,.053,knit ? .00134 : .00171,t=>{
        const sweep=sin(pi*t);
        const y=tie.y-tail*t+.017*sin(3.2*t)+(knit ? .017*(r-.4)*smooth(t,.929,1) : 0);
        const z=tie.z-(cut===7 ? .027 : .056)*sin(t*pi*.86)-.023*t;
        const pitch=t*(cut===7 ? 4.74 : 3.64)*tau;
        const fade=(1.-.401*t)*(1.-.51*smooth(t,.78,.94));
        if(knit) {
          // Offset the three crossings together and twist each small
          // section through the lobes before the elastic closes it.
          const s=lerp(.23,1,smooth(t,.031,.116))*(1.-smooth(t,.815,.907));
          const angle=side+pitch+.237*sin(9.8*t)+.112*sin(26*t)+.059*drift;
          const spread=fade*s*(1.+.084*sin(18.3*t+side)+.068*cos(35.1*t));
          const end=.01*smooth(t,.928,1);
          const twist=1.72*t+.39*sin(angle);
          const offset=.0106*fade+end;
          const along=w*cos(twist)-h*sin(twist),across=w*sin(twist)+h*cos(twist);
          return new Vector3(tie.x+.0176*spread*sin(angle)+offset*along+.0019*drift*sweep,
            y+.0013*drift*sweep,z+.0082*spread*sin(2*angle)+offset*across+.012*Math.max(0,t-.89)*drift);
        }
        const width=.012+(.024-.0096*pressed)*smooth(t,.03,.42)+(.009-.005*pressed)*sweep;
        const curl=pressed*smooth(t,.546,.847);
        const family=.843*side+.096*phase;
        const twist=.391*pressed*t;
        const left=w*cos(twist)-h*sin(twist),back=w*sin(twist)+h*cos(twist);
        const driftX=t*(1-.674*pressed)*(.009*sin(2.9*t+phase)+.011*drift*t);
        const driftZ=.009*sin(5.8*t+phase)*t*(1-.627*pressed);
        return new Vector3(tie.x+left*width+driftX+.0089*curl*sin(9.34*t+family),
          y-.006*drift*t,z+back*width*.82+driftZ+.0068*curl*cos(9.47*t+family));
      });
    }
    if(pony) {
      // Wind a section from below the ponytail diagonally around
      // the elastic. Its axis follows the first bound length of the
      // actual tail, including any displacement by a hat.
      const base=locks.length-n;
      const center=new Vector3(),direction=new Vector3();
      for(let k=base;k<locks.length;k++) {
        center.add(locks[k]!.rest[0]!);
        direction.add(locks[k]!.rest[1]!);
      }
      center.divideScalar(n);
      direction.divideScalar(n).sub(center).normalize();
      const first=new Vector3(1,0,0).projectOnPlane(direction).normalize();
      const cross=new Vector3().crossVectors(direction,first);
      const windings=Math.ceil(47*quantity);
      const near=Math.floor(.937*steps);
      for(let k=0;k<windings;k++) {
        const lane=(k+random())/windings-.5;
        const entry=locks[Math.min(base-1,Math.floor((.224+.117*lane)*base))]!.rest;
        const start=entry[near]!;
        const angle=pi*.85+.201*lane+.037*varied();
        const radius=.0151+.00038*pressed+.0004*varied();
        const tilt=.0087*lane;
        add("knot",.00132,1,.000191,t=>{
          const u=smooth(t,.029,.979);
          const a=angle+tau*(1.275*u);
          const drop=.0003+.0079*u+tilt-.0012*cos(a);
          const r=radius*smooth(t,.032,.19)*(1.-.351*smooth(t,.841,1));
          const p=center.clone().addScaledVector(first,r*cos(a))
            .addScaledVector(cross,r*sin(a)).addScaledVector(direction,drop);
          return t<.169 ? start.clone().lerp(p,smooth(t,0,.169)) : p;
        });
      }
    }
  }

  if(style===2) {
    const n=Math.ceil(quantity*165),gathered=locks.length;
    for(let i=0;i<n;i++) {
      const angle=i*2.39996;
      const layer=random();
      const spread=.015+.01*layer+.64*volume;
      const twist=.457+.216*varied();
      const offset=.005*varied();
      const drift=.42*varied();
      // Begin each twist inside an actual sweep. The first few
      // millimetres follow its gathered end, then flare outwards.
      const j=Math.floor(gathered*MathUtils.euclideanModulo(.75-angle/tau,1));
      const stem=locks[j]!.rest,root=stem[steps]!;
      const shoulder=stem[Math.floor(.925*steps)]!;
      add("knot",.00368,.78,.0011,t=>{
        const u=Math.max(0,(t-.097)/.903);
        const a=angle+u*twist*tau+drift*sin(u*pi);
        const b=u*tau-pi*.5;
        const r=.019+spread*cos(b)+.0037*sin(3*a)*sin(pi*t);
        const x=r*cos(a),y=.94*r*sin(a);
        const z=-.027-spread*sin(b)-.004*sin(2*a)*sin(pi*t);
        const coiled=new Vector3(tie.x+x+.003*sin(b),tie.y+y+.228*z+offset,tie.z+z-.228*y);
        if(t>=.19) return coiled;
        return shoulder.clone().lerp(root,smooth(t,0,.084)).lerp(coiled,smooth(t,.075,.19));
      });
    }
  }


  // Short cuts grow from a stratified distribution of roots. At the
  // temples the direction turns downwards, leaving the ears clear.
  if(short) {
    const fade=thin || style===7 || crop;
    const trimScale=buzz ? 1 : 1-length*.164;
    const projected=new Vector3();
    // Uniform solid angles avoid a sparse patch on the occipital
    // prominence despite a much lower hairline there than at the brow.
    const n=Math.round(quantity*(coil ? style===10 ? 2390 : 2030 : buzz ? 2720 : thin ? 2380 : 1770));
    for(let i=0;i<n;i++) {
      const a=(i*2.399963+varied()*(buzz ? .012 : .048))%tau-pi;
      const polar=Math.acos(1-1.86*(i+.5+.29*varied())/n);
      const b=buzz ? Math.max(.001,polar+.009*varied()) : polar;
      const edge=hairline(a);
      if(b>edge) continue;
      const cover=retention?.(a,b)??1;
      if(cover<1 && random()>.031+.969*cover**.84) continue;
      const transition=smooth(Math.abs(a),.602,1.021)*(1-smooth(Math.abs(a),1.5,2.52));
      const nape=smooth(Math.abs(a),1.51,2.089);
      const soft=lerp(transition,.968,nape);
      const taper=lerp(1,.131+.869*smooth(edge-b,.026,fade ? .479 : .39),soft);
      const normal=dir(a,b);
      const top=smooth(normal.y,.07,.87);
      const front=smooth(normal.z,.04,.79);
      const side=smooth(Math.abs(normal.x),.57,.97);
      const factor=(.84+.32*random())*trimScale*(.471+.529*cover);
      const crest=(.62+.38*top)*(.9+.22*front);
      const layer=random(),q=random()*tau;
      const root=surface(a,b,-.0012);
      const partition=normal.x>.318-.102*normal.z ? 1 : -1;
      const flow=smooth(normal.z,-.54,.46)*smooth(normal.y,-.02,.6);
      const direction=style===8 || thin ? fringeFlow(normal) : new Vector3(
        style===9 ? lerp(.241*top,partition*(.75+.196*top),flow) : .59*top+.15*varied(),
        lerp(-1,.69,Math.max(top,front)),style===9 ? -.79-.28*top : -.98
      ).projectOnPlane(normal).normalize();
      if(crop) {
        // Brush away from the crown. The same field carries the top
        // forwards into the fringe, the sides down over the temples,
        // and the back down to the short tapered nape.
        const whorlDot=normal.dot(whorl);
        const tuft=.091*sin(19.83*normal.x+3.71*normal.z)+.048*sin(8.16*b+3.37*a);
        direction.copy(normal).multiplyScalar(whorlDot).sub(whorl)
          .addScaledVector(new Vector3().crossVectors(normal,whorl),
            .133*top+1.121*smooth(whorlDot,.771,.992)+tuft+.106*sin(q)).normalize();
      }
      const across=new Vector3().crossVectors(normal,direction).normalize();
      const spread=varied();
      if(thin && random()>.984*smooth(cover,.766,1)*smooth(b,.736,1.433)*(1-smooth(normal.z,.215,.498))) {
        // Shorter fine hairs remain between the fuller lengths, each
        // following the local comb with its own drape and pigment.
        const length=Math.min((.097+.338*cover+.145*random())*factor,.028+.87*(edge-b));
        const destination=normal.clone().addScaledVector(direction,length)
          .addScaledVector(across,.147*spread*length).normalize();
        const lift=(.00193+.00551*cover)*(.33+.81*random());
        add("wisp",.000649+.00102*cover,.265,.000172+.000187*cover,t=>{
          const arc=sin(pi*t);
          const d=normal.clone().lerp(destination,t)
            .addScaledVector(across,.019*arc*spread).normalize();
          return surface(Math.atan2(d.x,d.z),Math.acos(clamp(d.y,-1,1)),
            -.00037+lift*(.43*t+.736*arc));
        });
        locks.at(-1)!.fibreRadius=.000024+.000012*cover;
        continue;
      }
      if(buzz) {
        const skew=.472*spread+.192*sin(11*normal.x+6.14*normal.z);
        direction.applyAxisAngle(normal,skew);
        across.crossVectors(normal,direction);
      }
      const crown=smooth(.89*top+.66*front-.24*side,.04,.81);
      if(style===3) {
        // Advect the wave along the scalp instead of extending from a
        // tangent plane. Adjacent roots share its crest and trough.
        const crest=((.009+.018*crown)*factor+volume)*taper;
        const swell=3.71*normal.x+1.6*normal.z+.35*spread;
        const span=Math.min((.36+.47*crown)*factor,Math.max(.052,edge-b+.057));
        add("sweep",.0035*taper,.33,.00126*taper,t=>{
          const phase=swell+8.1*t;
          const delta=span*t;
          const v=normal.clone().multiplyScalar(cos(delta)).addScaledVector(direction,sin(delta))
            .addScaledVector(across,(.087*sin(phase)+.041*spread)*sin(pi*t)).normalize();
          const h=crest*(.44*t+(.594+.214*cos(phase))*sin(pi*t))-.00116;
          return surface(Math.atan2(v.x,v.z),Math.acos(clamp(v.y,-1,1)),h);
        });
      } else if(coil) {
        const afro=style===10,ring=style===4;
        const fade=lerp(ring ? .55 : .132,1,smooth(edge-b,.0,.34))*taper;
        const crestFactor=afro ? .037+.015*crown : ring ? .013+.025*crown : .006+.022*crown;
        const loose=ring && b>edge-.133 && front>.54 && normal.x<.34+.18*spread && layer<.76;
        if(loose) {
          // A few ringlets grow forwards instead of joining the sweep.
          direction.set(.58*spread,-1,-.219).projectOnPlane(normal).normalize();
          across.crossVectors(normal,direction);
        }
        const liftBias=loose ? .54+.16*layer : afro ? .975+.046*normal.x : .94+.14*normal.x;
        const height=(crestFactor*factor+volume)*fade*liftBias*(.75+.25*smooth(normal.y,-.56,.25));
        // Coarser guides sample fewer turns. Open their radius slightly
        // to preserve the ratio of arc length to visible length.
        const widthScale=afro ? (high ? .00396 : small ? .00451 : .00419) : ring ? .00854 : .00441;
        const scale=fade*widthScale*factor*crest*(.82+.38*layer);
        const size=Math.min(.86*height+.00039*fade,scale);
        const turns=afro ? 2.337+.523*spread : ring ? 1.243+.298*spread : 1.879+.364*spread;
        const count=Math.min(turns,steps*.14);
        const drift=afro ? .009 : loose ? .021+.037*layer : ring ? .036 : .019;
        const run=drift*fade*factor*(.84+.188*spread);
        // Advance along the growth axis and curl in its normal plane.
        // A loop tilted along the comb can double back at the tip.
        const axis=Math.sqrt(height*height+run*run);
        const radial=run/axis,along=height/axis;
        const width=(loose ? .00143 : ring ? .00241 : .00219)*(.203+.797*fade);
        const contour=1-smooth(height,.007,.019);
        add("curl",width,.24,.00143*(.218+.782*fade),t=>{
          const phase=q+t*count*tau+.234*sin(layer*tau+t*5.78);
          const bend=sin(phase*.476+.77*layer)*(.13+.084*layer);
          const radius=size*(.118*t+.875*sin(t*2.22))*(1+bend);
          const x=sin(phase)*radius,z=cos(phase)*radius;
          const rise=height*(.482*t+.552*sin((loose ? 2.33 : 1.93)*t));
          const point=root.clone().addScaledVector(normal,rise-radial*z)
            .addScaledVector(direction,run*t+along*z)
            .addScaledVector(across,1.185*x+spread*.003*t*fade);
          if(contour>0) {
            // At the nape the skin curves up into the first turn.
            // Carry the short coil along the measured contour there.
            projected.subVectors(point,scalpCenter).normalize();
            const u=Math.atan2(projected.x,projected.z),v=Math.acos(clamp(projected.y,-1,1));
            const lift=Math.max(.29*rise,rise-radial*z)+.00088*t-.00026;
            point.lerp(surface(u,v,lift,projected),contour);
          }
          return point;
        });
        // Fine curls break up the first row of ringlets and the
        // clipped contour without an opaque centre at each root.
        const curl=locks.at(-1)!;
        curl.memory=(ring ? 1.19 : 1.91)+.43*(1-fade);
        if(loose ? layer<.26 : height<.0035 || edge-b<(ring ? .026 : .046)) curl.fine=true;
      } else {
        const f=(thin ? .51 : 1)*clamp(top*.78+front*.54-.42*side,0,1);
        const length=buzz ? .0079 : crop ? lerp(.01,.044,f) : thin ? lerp(.019,.036,f) : fade ? lerp(.016,.061,f) : style===8 ? .094 :
          style===9 ? partition===1 ? .045 : .092 : .068;
        const distance=length*factor*lerp(.47,1,smooth(edge-b,.012,.135))*taper;
        // Cut the short underlayer just above the longer fringe.
        // A thick tuft extending below it can cut through the forehead.
        const brush=crop ? 1-smooth(Math.abs(a),.41,.737) : 0;
        const reach=lerp(.74*(edge-b)+.041,.836*Math.max(.036,fringeLine-b-.019),brush);
        const sweep=Math.min(direction.y<0 ? reach : 1,distance*(7.8+3.42*random()));
        const loft=(thin ? (.198+.386*cover) : 1)*(buzz ? .00347*smooth(edge-b,-.159,.176) : lerp(fade ? .004 : .009,style===9 ?
          (partition===1 ? .0076 : .014) : .018,f)+volume)*(.56+.73*layer)*taper;
        const bend=style===9 ? .23 : crop ? .31+.058*sin(11.4*a+5.7*b) : .41;
        const u=normal.clone().addScaledVector(direction,sweep)
          .addScaledVector(across,Math.min(.116,.298*sweep)*spread).normalize();
        const end=style===8 ? .73 : crop ? .413+.146*sin(q) : .572;
        const height=crop ? Math.min(.0024+.026*sweep,
          loft*(.626+.207*top+.106*sin(17.3*normal.x+8.62*b))) : loft;
        const cropped=buzz || fade && taper<.83;
        add(cropped ? "stubble" : "sweep",(buzz ? .00178 : .0024+.00099*random())*taper*(thin ? .079+.662*cover**2 : 1),.38,cropped ? .00032 : .00118*taper,t=>{
          const tip=t*(.86+.2*layer);
          const v=normal.clone().lerp(u,tip)
            .addScaledVector(across,Math.min(.056,.15*sweep)*spread*sin(pi*t)).normalize();
          const az=Math.atan2(v.x,v.z);
          const pole=Math.acos(clamp(v.y,-1,1));
          const lift=height*(end*t+(1.-bend)*sin(t*pi))-(cropped ? .00012 : .00135);
          const p=surface(az,pole,lift);
          p.x+=.001*spread*t*t*side;
          return p;
        });
        if(brush>.3 && b>fringeLine-.041) {
          const short=locks.at(-1)!;
          short.fine=true;
          short.radius*=.38;
          short.frizz*=.46;
        }
      }
    }
  }

  if(crop) {
    // Give the brush cut its own broken edge across the forehead.
    // Scissor-cut sections end together, with a shorter tip at either
    // temple and a few fine hairs crossing the cut line.
    const n=Math.round(191*quantity);
    for(let i=0;i<n;i++) {
      const lane=(i+random())/n;
      const a=1.53*(lane-.5),side=smooth(Math.abs(a),.354,.769);
      const grain=varied(),drift=varied(),band=sin(19.1*a+.33*sin(12*a));
      const span=(.368+.133*grain)*(1-.255*side);
      const edge=lerp(fringeLine,border(a)-.022,side)-.013*drift+.015*band;
      const turn=.106+.057*band+.036*drift-.088*side*Math.sign(a);
      const crest=(.0081+.0019*grain+.00126*band+.431*volume)*(1-.446*side)*(1-.124*length);
      add("sweep",.00209+.00034*drift,.413,.000564,t=>{
        const arc=sin(pi*t);
        const u=a+(1-t)*turn+.028*arc*grain;
        const b=edge-(span-trim*(1-side))*(1-t)-.021*arc*drift;
        const lift=-.00094+crest*(.543*t+(.61+.149*drift)*arc);
        return surface(u,b,lift);
      });
      if(i%6===2) locks.at(-1)!.fine=true;
    }
  }

  if(retention && !small) {
    const n=Math.round((high ? 3660 : 2436)*quantity);
    for(let i=0;i<n;i++) {
      const a=i*2.399963%tau-pi+.042*varied();
      const b=Math.acos(1-1.08*(i+.5+.261*varied())/n);
      const cover=retention(a,b);
      if(b>border(a)-.008 || cover>.993 || random()>.014+.986*cover**.746) continue;
      const base=dir(a,b),lift=.00143+.00296*random();
      const curl=varied(),pitch=.067+.826*varied();
      const span=Math.min((.107+.325*random())*(1-.132*length),.019+.842*(border(a)-b));
      const flow=fringeFlow(base).applyAxisAngle(base,pitch*.413);
      const normal=new Vector3().crossVectors(flow,base).normalize();
      add("wisp",.000863+.00121*random(),.412,.000226,t=>{
        const bend=sin(t*pi),u=span*t;
        const d=base.clone().multiplyScalar(cos(u)).addScaledVector(flow,sin(u))
          .addScaledVector(normal,.031*curl*bend).normalize();
        return surface(Math.atan2(d.x,d.z),Math.acos(clamp(d.y,-1,1)),
          -.000379+lift*(.71*bend+.55*t));
      });
      locks.at(-1)!.fibreRadius=.000019+.000014*cover;
    }
  }

  // Hairs on each side of the part run over the crown before being
  // released near the ear. Front layers pass ahead of the shoulder,
  // back layers behind. Each layer keeps its own terminal curl.
  if(!short && !pulled) {
    const n=layers;
    const fraction=loose ? .39 : .625;
    for(let i=0;i<n;i++) {
      const sign=i%2===0 ? -1 : 1;
      const o=(Math.floor(i/2)+random())/Math.ceil(n*.5);
      const a=sign*lerp(fringe ? .8 : .778-.056*sign,pi,o);
      const layer=random();
      const border=smooth(o,.0,.096);
      const start=lerp(.814,-.452,o)+(.013+.085*o)*varied();
      const rootX=partLine(style,o)+sign*(.0013+.024*varied());
      const source=partRoot(rootX,start,sex);
      const axis=1.535+.05*varied();
      const end=dir(a,axis);
      const slope=dir(a,.91+.09*varied());
      const spring=source.clone().addScaledVector(slope,.45).add(
        new Vector3(sign*.252*(1-o),.096,.089*(1-o)-.277*o)).normalize();
      const phase=random()*tau,drift=varied();
      const h=.0028+volume+layer*.0075+.0018*sin(28.*a)*(1-.539*polished)+
        nearLift(a,o,sign)*(1.-smooth(o,.11,.61));
      const capture=longWaves ? .21+.069*sign : .235;
      const shoulder=o<capture+.021*drift;
      const near=1.-smooth(o,.024,.49);
      const back=1.-near;
      const shift=(cut===8 ? .086*near : .031*near);
      const transition=random()<.37 && Math.abs(o-(longWaves ? capture : .24))<.078;
      const feather=smooth(layer,.62,1)*(.072+.064*cos(a*14+phase*.28));
      const hem=(loose ? transition ? 1.445+.043*drift : 1.022+.115*near+.035*drift-.047*layer+feather :
        cut===8 ? 1.588-shift-.014*layer+.006*drift :
        1.549-shift*.55-.01*layer+.006*drift);
      // Each layer shares a slow change in direction with the hairs
      // around it. Shorter sections cross the longer ones rather than
      // starting every lock in a separate parallel lane down the back.
      const lay=loose ? smooth(o,.407,.823) : 0;
      const across=sin(a),phase1=9.36*across+.66*sin(14.2*across+.57);
      const phase2=17.25*across+.357*phase+.473*drift;
      const combAngle=straight ? 9.5*a+.306*cos(17.16*a)+.114*phase : 0;
      const stroke=straight ? .671*sin(combAngle)+.329*cos(21*a+.21*phase) : 0;
      const exposed=smooth(layer,.51,.951);
      const edge=loose && !shoulder && !transition ?
        .066*across**2+.057*exposed*(1+.59*sin(phase1))+.013*cos(phase2) : 0;
      const fan=cos(11.28*a+.399*phase)+.49*sin(17.84*a-.27*phase);
      const flick=(cut===8 ? .014+.007*near : .009);
      // Face-framing layers meet the jaw, collar and longer sections
      // at different heights. Leave the back hem independent of them.
      const frame=loose && shoulder && !transition ? 1-smooth(o,.02,.182) : 0;
      const borderTip=frame*(.149*(1-border)+.111*exposed+.042*fan+.032);
      const layerTip=loose ? edge+borderTip : .0052*sin(9*a+5.*phase)+.0037*cos(7.*a)+
        .021*Math.max(0,layer-.34)**1.25+.014*(drift*.5+.5)**6+
        (waved ? 0 : flick*(.78*fan+.41*exposed+.19*drift));
      const wave=longWaves ? wavePattern(a,o,phase,drift,exposed) : undefined;
      // Adjacent locks on a bob turn together. The lower sections
      // tuck under the nape, the exposed tips break into smaller arcs.
      const roll=loose ? 0 : 14.1*a+.604*cos(a*8.33)+.143*phase;
      const fanOut=loose ? 0 : .57*sin(roll)+.43*cos(27.31*a+.184*phase);
      const perimeter=loose ? 0 : ((waved ? .0111 : .0069)*fanOut-.0024-
        .0062*(1-smooth(layer,.028,.621))+.0085*exposed+.0047*drift);
      const contour=straight && shoulder && !transition ? .51+.49*sin(8.14*a+.23*phase+.56*sign) : 0;
      const endHeight=wave && !transition ? hem+wave.level+.044*frame : hem+layerTip+perimeter+
        (straight && !transition ? .018*stroke+.013*cos(11.4*a)*exposed+(.027+.046*exposed)*contour : 0);
      // A graduated bob is cut on a continuous sloping hem. Make
      // the outward layers rise only a few millimetres above it.
      const graduate=smooth(o,.206,1.067);
      const score=.627*fanOut+.283*sin(5.77*a)+.09*drift;
      const line=1.521+.042*graduate+.0041*score+.0035*exposed+.0021*drift;
      // Place the blunt edge on a plane rising towards the nape.
      // A height ramp in angular coordinates rounds it off in profile.
      const rake=clamp((.748-cos(a))/1.748,0,1);
      const edgeLine=(cut===8 ? 1.496+.076*rake : 1.516+.024*rake)+
        .00136*score+.0011*drift+.00118*exposed;
      const tip=waved ? lerp(endHeight,line,.347+.637*polished) :
        bob ? lerp(endHeight,edgeLine,polished) : endHeight;
      const settle=lerp(tip,1.644,length*(loose ? .217 : .173));
      const offset=lerp(.0,.108,Math.pow(random(),4))*smooth(o,-.017,.32);
      const radius=(loose ? (transition ? .00348 : .00644)*(.87+.28*layer) : .00486)*(.51+.49*border);
      const anchor=surface(a,axis,h+(longWaves ? .014 : .007)+(loose ? 0 : .0028+.003*fanOut));
      const bend=1.+1.02*layer;
      const lockWave=waved ? a*10.+phase*.168 : phase+sin(a*7);
      // Short lengths between the front and back layers sit close to
      // the ear. Keep their curve shallow over the shoulder crest.
      const leading=loose ? (transition ? .36 : 1)*(.66+.385*exposed)*(.819+.181*lay+.124*frame) : 0;
      // Neighbouring comb paths drift together before splitting near
      // the tips. Give each layer a slightly different strand direction.
      const sweep=9.74*a+.617*cos(11*a)+.28*phase+.86*exposed;
      const hemTurn=23.29*a+.23*phase+.96*drift;
      const split=!loose && !waved ? .63+.39*exposed : 0;
      // Release the shorter face layers early enough to wrap around
      // a raised arm without a sharp bend above the temple.
      const pin=(!loose ? .584+.148*polished : shoulder && wave ? .559 : .69)*fraction;
      const frizz=waved ? .0018 : wave ? .00177 : .0012;
      const memory=wave ? wave.memory : waved ? 4.51+2.17*polished+.38*fanOut : loose ?
        .944+.173*drift+.133*exposed : 1.94+.36*fan+.291*drift+2.817*polished;
      add("fall",radius,pin,frizz,t=>{
        const body=leading*smooth(t,.046,.217);
        const flow=body*(.071*sin(11.8*t+phase1)+.044*cos(20.9*t+phase2)+
          .039*drift*sin(29.1*t+phase*.61)+.068*sin(8.7*t+3*across));
        const ridge=body*(.00294*cos(phase2+17.42*t)+.00268*sin(phase1+8.69*t));
        if(t<fraction) {
          const u=t/fraction,s=u*(1-offset)+offset;
          const r=1-s;
          const control=source.clone().multiplyScalar(r*r*r)
            .addScaledVector(spring,3*r*r*s).addScaledVector(slope,3*r*s*s)
            .addScaledVector(end,s*s*s).normalize();
          // A brush flattens short tangles near the part without
          // changing the shape of the waves released at the ear.
          const rootComb=loose ? pressed*(1.-smooth(t,.063,.176)) : 0;
          const bloom=(.00233*sin(11.3*a+6.6*s+.174*phase)+.00129*drift*sin(8.1*s+.29*a))*(1-.62*rootComb);
          // Start each lock at the same scalp site for every texture.
          // Layer height and side drift emerge above that root.
          const emerge=smooth(u,0,.196);
          const lift=-.00088+emerge*(h+(.0087+(1-.68*polished)*bloom)*sin(pi*u)+.0077*u);
          const x=Math.atan2(control.x,control.z);
          // Trace the first few layers along the irregular hairline.
          // A geodesic between offset part and temple otherwise leaves
          // a triangle of upright stubble exposed over the forehead.
          let pole=Math.acos(control.y);
          if(!fringe && o<.125 && u<.648) {
            const skew=.16+.84*smooth(Math.abs(source.x),.082,.287);
            const band=skew*(1-smooth(o,0,.125))*(1-smooth(Math.abs(x),.504,.817));
            const target=scalpLine(x,sex)-.023-.014*layer-.02*drift;
            pole+=clamp(target-pole,0,.167)*band*smooth(u,0,.134)*(1-smooth(u,.341,.648));
          }
          const fold=sin(pi*Math.min(1.,u/(loose ? .696 : .943)))*(.32+.68*exposed)*
            (loose ? 1-.664*rootComb : (waved ? .88 : .57)*(1-.714*polished));
          const swivel=fold*(.114*cos(sweep+t*12.5)+.037*sin(hemTurn+t*19.1));
          pole+=fold*(.064*sin(phase2+t*14.2)+.043*cos(phase1+t*17.4))*smooth(o,-.008,.129);
          const crest=longWaves ? .0081*smooth(u,.23,.951) : straight ?
            (.0028*sin(combAngle+6.4*u)+.0018*cos(combAngle*.661+9.55*u))*sin(pi*u) :
            smooth(u,.212,.972)*(.004+(1-.71*polished)*(.0038*fanOut+.0032*cos(roll+10.1*u)));
          const sweepWave=wave ? (.007*cos(s*10.48+wave.start)+.0029*sin(s*17.54+wave.family))*sin(pi*s) : 0;
          const p=surface(x-flow+swivel,pole,lift+ridge+.00234*fold*sin(hemTurn+11.1*u)+crest+emerge*sweepWave*(1-.673*rootComb));
          const release=emerge*sin(pi*s);
          p.z+=(.0023+.0031*drift-.0019*(1.-border))*near*release;
          p.y+=(.0019+.0035*drift-.0016*(1.-border))*near*release;
          p.x+=(1-.65*polished-.59*rootComb)*.0023*sin(5.2*s+phase+.163*a)*release;
          return p;
        }
        const s=(t-fraction)/(1-fraction);
        const u=smooth(s,0,1);
        const y=lerp(anchor.y,settle,s);
        const sway=Math.sin(lockWave+s*(loose ? 6.2 : 3.41));
        const nape=smooth(o,.782,.991);
        let x=anchor.x+sign*.009*sin(s*pi*.93)*(1-nape);
        let z=anchor.z-.007*sin(s*pi);
        if(loose) {
          const fall=smooth(1.637-y,0,.249);
          const lower=smooth(1.4-y,0,.37);
          const width=shoulder ? .054+.034*layer+.047*smooth(o,.054,.24) :
            Math.sin(Math.abs(a))*(.113+.036*layer)*(transition ? .786 : 1);
          const side=sign*width*(1-.15*lower)+.027*sway*lower;
          const spread=shoulder ? .155+.026*layer : -.109-.034*layer;
          x=lerp(x,side,fall);
          z=lerp(z,spread,fall)-.012*lower+.012*sway*u;
          if(transition) z=lerp(z,shoulder ? .105 : -.076,smooth(1.627-y,0,.169));
          x+=sign*.011*drift*s+.0074*sin(19*a+5.32*s+phase*.21)*fall;
          if(shoulder) {
            const flick=frame*smooth(s,.23,.98);
            x+=flick*(.016*sin(7.*s+sweep)+.008*drift);
            z+=.028*sin(pi*fall)+flick*(.014*cos(s*6.3+hemTurn)-.018*exposed);
          }
          // Adjacent sections pick up a common S bend. Vary the
          // pitch across the lower layers so the long curtain opens
          // into separate lengths under a running head or a crosswind.
          const looseEnd=smooth(s,.02,.587)*(.39+.61*exposed)*(transition ? .38 : 1);
          const swing=s*.98+.137*sin(1.68*s+phase2)+.199*drift;
          const widthWave=.0162*sin(6.86*swing+.48*phase1)+.0087*cos(13.38*s+hemTurn);
          const round=.0199*cos(8.295*s+6.45*a+.544*phase1)+.0117*sin(11.12*swing+hemTurn);
          x+=flow*(.103+.051*fall)+looseEnd*widthWave;
          z+=looseEnd*round-ridge*(1+.82*fall);
          // Neighbouring ends retain a slight turn after a brush.
          // Keep the bend shallow above the shoulder or on short layers.
          const curl=smooth(s,.573,.916)*smooth(anchor.y-settle,.358,.587);
          const edge=hemTurn*.78+sin(phase1*.62)+.65*exposed;
          const tip=20.76*s+edge+.38*drift;
          x+=curl*(.0088*sin(tip)+.0069*sin(13.36*s+.41*phase1));
          z+=curl*(.00675*cos(tip)+.00512*sin(15.24*s+edge));
          if(straight) {
            // A brushed section keeps a broad bend from the comb, with
            // shorter turns at the hem. Overlap the central layers at
            // the nape as the lengths on either side sweep apart.
            const spread=smooth(s,.003,.548)*(transition ? .288 : .565+.49*exposed);
            const nape=smooth(o,.722,.947);
            const strokePhase=combAngle*.817+.73*stroke+.224*drift;
            const side=.018*sin(5.571*s+.214*phase1)+.0085*cos(11.17*s+combAngle);
            const arc=.013*cos(5.3*s+strokePhase)+.0082*sin(9.84*s+.461*phase2);
            x+=spread*(side+arc*cos(a))+nape*fall*(.012*cos(4.47*s+.31)-.0089*sign);
            z+=spread*(arc*sin(a)+.0082*stroke-.0132*nape);
            const hem=smooth(s,.686,1)*smooth(anchor.y-settle,.231,.571);
            x+=hem*(.0121*cos(combAngle+.48)+.0095*sin(8.96*s+.14*phase2));
            z+=hem*(.0077*sin(strokePhase)-.0098*cos(combAngle+.95));
            if(contour) {
              // The lengths framing the face separate below the collar.
              // A few shorter sections turn away from the chest.
              const bend=smooth(s,.237,.873)*(.51+.49*contour);
              const turn=strokePhase+.71*contour+7.1*s;
              x+=sign*bend*(.0143*cos(turn)+hem*(.0174*stroke+.0098));
              z+=bend*(.0126*sin(turn)+hem*(.0184*contour+.0081*stroke));
            }
          }
          if(wave) {
            const span=anchor.y-y;
            const turn=span*wave.cycles*tau+wave.start;
            const bend=turn+.294*sin(.59*turn+.68*phase1);
            const pitch=wave.hook+.183*cos(phase2+turn*.42);
            // Leave clearance in front of the eyes and let the
            // rear sections overlap below the occipital part.
            const release=smooth(span,shoulder ? .091 : .013,shoulder ? .231 : .126);
            const center=smooth(o,.754,.983);
            const strength=wave.amplitude*release*(transition ? .31 : 1-.283*center);
            const ring=strength*(1.+.303*sin(.447*turn+wave.family));
            const dx=sin(bend)+.192*cos(1.78*bend+.14*wave.family);
            const dz=.738*cos(bend)+.121*sin(2.38*bend+phase2);
            x+=ring*(cos(pitch)*dx+sin(pitch)*dz)+sign*(.013-.025*center)*fall;
            z+=ring*(-sin(pitch)*dx+cos(pitch)*dz)+(shoulder ? .004 : -.018)*fall;
          }
        } else {
          const turn=waved ? .022 : .005;
          const fold=smooth(s,.51,1);
          x+=.0046*sway*u+sign*.007*drift*u-.003*sign*nape*u;
          x-=turn*fold*sin(a);
          z-=turn*fold*cos(a);
          z+=.0065*drift*s+.008*sin(phase*2.+s*3.4)*u;
          if(split) {
            const flick=smooth(s,.12,.92);
            const curl=.0068*sin(4.67*s+sweep)+.0052*cos(7.11*s+hemTurn);
            const tilt=split*(.0095*sin(sweep+1.94*s)*u+.0088*cos(hemTurn+2.46*s)*flick);
            const bloom=split*(curl*flick+.0034*drift*u);
            x+=tilt*cos(a)+bloom*sin(a);
            z+=bloom*cos(a)-tilt*sin(a);
          }
          const free=smooth(s,.006,.51);
          // Overlap the nape at the centre so the shorter layers can
          // bend away without exposing a gap above a bright collar.
          const rear=smooth(o,.414,.856)*smooth(s,.034,.863);
          x+=rear*(.0078*sin(3.52*s+.752)+.0058*fanOut-.012*sign);
          z-=rear*(.0086+.0042*fanOut);
          const arc=roll+.477*cos(6.33*a)+.17*drift;
          const turnAt=smooth(s,.433+.167*fanOut,1);
          const towards=(.012+.007*cos(roll)+.004*exposed)*turnAt;
          const radial=(waved ? .0092 : .0061)*sin(pi*s)*(1+.547*fanOut)-.73*towards;
          const lateral=(.0077*cos(arc+2.378*s)+.0048*fanOut)*free;
          x+=radial*sin(a)+lateral*cos(a);
          z+=radial*cos(a)-lateral*sin(a);
          if(waved) {
            const r=free*(.742+.312*exposed);
            const curl=.616*lockWave+.174*roll+7.36*s+.67*sin(roll+3.1*s);
            z+=bend*.0105*cos(curl)*r;
            x+=sign*bend*.0094*sin(curl)*r*(1-.74*nape);
          }
        }
        if(waved) {
          // Press a broad S through neighbouring sections. Reference
          // each bend to the hem so the wave sits below the eye and
          // turns under the jaw, a little higher towards the nape.
          const phase=7.44*s-.614+.334*score+.173*sign+.093*drift;
          const roll=smooth(s,0,.346);
          const turn=-.00907*sin(phase)-.0111*smooth(s,.701,1);
          const internal=lerp(.691,1.121,layer);
          const radial=(turn*internal+.00487*score+.0037*drift)*roll;
          const lateral=sign*(.0069*sin(phase-.531)+.0036*score)*roll;
          const under=smooth(o,.468,.977)*smooth(s,.014,.907);
          const width=radial+.0012*roll-.004*under;
          // The shorter inner graduation rests behind the jaw, with
          // the face-framing layer only slightly farther forward.
          const cheek=smooth(o,.128,.319)*(1-smooth(o,.437,.749));
          const tuck=(.0199+.0152*cheek*(1-.81*layer))*Math.abs(sin(a))*smooth(s,.196,.932);
          const xx=anchor.x+width*sin(a)+lateral*cos(a)-(.0042*under+tuck)*sign;
          const zz=anchor.z+width*cos(a)-lateral*sin(a)+.0043*under;
          const dress=.312+.688*polished;
          x=lerp(x,xx,dress);
          z=lerp(z,zz,dress);
        } else if(bob && polished) {
          // Carry the weight line round the jaw in a single arc.
          // Shorter interior sections tuck inward a little earlier.
          const turn=smooth(s,.37+.227*layer,1.04);
          const neck=smooth(o,.156,.361)*(1.-smooth(o,.587,.888));
          const radius=.0043*sin(pi*s)-(.0257+.0121*neck)*turn;
          const arc=.00227*score*sin(pi*s)+.0034*drift*u;
          const xx=anchor.x+radius*sin(a)+arc*cos(a);
          const zz=anchor.z+radius*cos(a)*.635-arc*sin(a)-.0041*sin(pi*s);
          x=lerp(x,xx,polished);
          z=lerp(z,zz,polished);
        }
        x+=near*sign*.006*sin(s*pi)*(1-.614*polished);
        z-=(back*.004)*s;
        return new Vector3(x,y,z);
      },memory);
      // Pigment and root depth vary by section. The layer underneath
      // catches less skylight and reads through the moving surface.
      const bundle=locks.at(-1)!;
      bundle.dye*=loose ? .743+.438*exposed+.154*fan : .876+.213*exposed+.126*fan;
      if(straight) {
        bundle.dye*=.97+.153*stroke+.093*cos(combAngle*.487);
        bundle.frizz*=.81+.21*bundle.grain;
        bundle.transport=.671;
      }
      if(wave) {
        bundle.dye*=wave.pigment;
        bundle.frizz*=.678+.205*bundle.grain;
        bundle.transport=.94;
      }
      if(loose) bundle.exposure=clamp(.693+.461*exposed+.132*fan+.086*drift,.59,1.19);
      if(split) bundle.frizz*=.794+.23*fan+.213*exposed;
      if(!loose) {
        bundle.dye*=.962+.171*fanOut+.072*sin(roll+1.8);
        bundle.transport=waved ? .862 : .592+.245*polished;
        bundle.polish=polished;
        bundle.frizz*=1-.762*polished;
        bundle.dye=lerp(bundle.dye,.821+.149*exposed+.081*score+.09*layer,.772*polished);
      }
    }
  }

  if(fringe || style===8 || cut===7) {
    const braid=cut===7;
    const n=Math.round(quantity*(fringe ? 159 : braid ? 95 : 127));
    for(let i=0;i<n;i++) {
      const u=(i+random())/n,r=varied();
      const start=fringe ? (u-.5)*1.235 : .52+.12*u+.055*r;
      const end=fringe ? (u-.5)*1.702 : braid ? -.96+.894*u : -.999+1.15*u;
      const layer=random();
      const fan=sin(21.7*u+1.17)+.51*sin(53.*u+.83*layer);
      const breakAt=sin(38.2*u+.73*layer)+.51*cos(73.*u+.92*r);
      const edge=fringe ? 1.481+.061*r+.122*(2*u-1)**2+.033*breakAt+.067*(u-.5) :
        braid ? 1.204-.216*u+.024*r : 1.461-.333*u+.064*r;
      const lift=(braid ? .0049 : fringe ? .0081 : .011)+(braid ? .0035 : .009)*layer+.51*volume;
      const radius=fringe ? .00366 : braid ? .00288 : .0046;
      add("fringe",radius,.47,.00098,t=>{
        const v=fringe ? t : 1.-(1.-t)**1.36;
        const a=lerp(start,end,v);
        const b=lerp(.36+.225*layer,edge,t);
        const bound=braid ? .54 : waved ? .47 : .76;
        const p=surface(a,b,-.001+lift*smooth(t,0,.425)*(bound+.417*sin(pi*t)));
        p.x+=t*t*.0051*r;
        if(fringe) {
          const slip=smooth(t,.16,.93);
          p.x+=slip*(.0034*fan+.0049*sin(4.63*u+.84*t))-.0056*sin(t*pi);
          p.z+=slip*(.0028*breakAt+.0017*cos(7.*t+fan));
        }
        p.z+=(waved ? .0115 : braid ? .0013 : .0038)*sin(pi*t);
        p.z+=(fringe ? .0031 : .00082)*t*t*(1-r);
        return p;
      });
    }
  }

  // Stagger each row behind the one below it. Near the ear most
  // secondary lengths turn across the temple instead of continuing
  // vertically or folding back onto the top of the sideburn.
  if(pulled || short && !buzz && !thin) {
    const n=Math.round((pulled ? 223 : 256)*quantity);
    for(let i=0;i<n;i++) {
      const a=lerp(-1.052,1.052,(i+random())/n);
      const temple=smooth(Math.abs(a),.429,.908);
      const top=1-temple;
      const depth=random()**1.47;
      const b=border(a)-.017-.011*varied()-(.167+.137*temple)*depth;
      const reach=random(),turn=varied(),wave=varied();
      const slope=pulled ? .236*sin(a)+.079*wave+.387*pressed*top : style===8 || style===9 ? -.24 : .19;
      const bearing=a+slope*top+.079*turn;
      const lift=(pulled ? .00272-.00114*pressed : .00371)*(.49+.88*reach)*(1.-.43*temple);
      const span=(pulled ? .407 : .284)*(.36+.83*reach);
      const root=dir(a,b);
      const toward=sin(a)*temple*(pulled ? .343 : .153+.135*reach);
      const dest=dir(bearing+toward,b-span*lerp(.258,1.,top));
      const width=(.00046+.000499*reach)*(.65+.65*depth)*(1.-.382*temple);
      add("sweep",width,.46,.00034,t=>{
        const p=shell(surface,root,dest,crop ? 1-t : t,lift*sin(2.64*t)-.00064);
        const bend=turn*(.00176+.00114*reach)*sin(t*pi);
        p.x+=bend*cos(a);
        p.y+=(.00178*wave+.00093*turn)*sin(t*pi);
        p.z-=bend*sin(a);
        return p;
      });
      if(random()<.32+.726*temple) locks.at(-1)!.fine=true;
    }
  }

  // Broken growth along the frontal hairline. Some strands sweep
  // out of the part, others fold back above the temple and ear.
  if(!short && !pulled) {
    const part=swept ? .375 : cut===8 ? -.119 : .032;
    const n=Math.round(quantity*(fringe ? 61 : 194));
    for(let i=0;i<n;i++) {
      const a=lerp(-1.25,1.25,(i+random())/n);
      const side=a<part ? -1 : 1;
      const depth=random(),drift=varied();
      const b=hairline(a)-.011-.146*depth;
      const near=1-smooth(Math.abs(a),.82,1.24);
      const start=dir(a,b);
      const angle=a+side*(.35+.21*depth)*near;
      const next=dir(angle,b-.21+.13*drift);
      const lift=.00185+.0035*depth;
      const curl=.0037*varied();
      const span=(.028+.063*depth)*smooth(Math.abs(a),.58,1.23);
      const free=span>.018 && random()<.14;
      add(free ? "fringe" : "sweep",.00039+.00061*random(),.41,.00055,t=>{
        const p=shell(surface,start,next,t,(-.001+lift*sin(2.69*t)));
        p.y+=curl*sin(pi*t);
        if(free) {
          p.y-=span*t*t*t;
          p.x+=side*(.0032*sin(pi*t)+.008*t*t);
          p.z+=.009*drift*t*t;
        } else {
          p.x+=side*.0027*t*t*near;
          p.y+=.0034*t*(1-near);
        }
        return p;
      });
    }
  }

  // Short, irregular growth at the skin boundary. Blend these into
  // the comb with narrow, independently moving threads at close range.
  if(high && !thin) for(let i=0;i<129;i++) {
    const a=lerp(-1.32,1.32,(i+random())/129);
    const brushed=!short && !pulled;
    // Transitional hairs start in a narrow, uneven band on the
    // forehead. Move their arcs and leave the follicles on the scalp.
    const b=border(a)+.006+.005*sin(a*33)+.006*varied()-(buzz ? .031 : .022)*random()**1.59;
    const side=Math.sign(a),drift=varied(),q=random();
    const spin=brushed ? (.116+.155*q)*Math.sign(a-partLine(style,0))+.094*drift :
      (.014+.167*q)*side+.044*drift;
    const rise=(.11+.179*random())*(buzz ? .27 : brushed ? .817 : .872);
    add("wisp",.00081,.265,.00033,t=>{
      const u=a+(buzz ? .425 : 1)*(t*spin+.033*drift*sin(t*pi));
      const curl=.019*q*sin(t*pi)+.005*drift*sin(t*tau);
      return surface(u,b-t*rise+curl,(.00196+.00048*drift)*sin(pi*t)-.00034);
    });
  }

  // Small coiling fibres emerge below the longer locks at the
  // forehead. Follow the scalp at first, then open above the edge.
  if(coil && !small) {
    const count=Math.round(quantity*(style===4 ? 194 : 273));
    for(let i=0;i<count;i++) {
      const a=lerp(-1.38,1.38,(i+random())/count),sign=Math.sign(a);
      const b=border(a)-.001-.161*random()**2;
      const lift=.0019+.0047*random();
      const turn=.076*sign+.108*varied(),q=tau*random();
      const pitch=.111+.153*random(),ring=pitch*(.059+.042*random());
      add("wisp",.000736,.272,.000235,t=>{
        const arc=sin(2.76*t);
        const phase=q+t*7.73;
        const u=a+t*turn+ring*cos(phase)*arc;
        const v=b-t*pitch+ring*sin(phase)*arc;
        return surface(u,v,lift*(.521*arc+.618*t)-.00034);
      });
      locks.at(-1)!.dye*=.81+.126*random();
    }
  }

  // Fine hairs break up the perimeter. Their tips respond more readily
  // to wind, but share the growth direction of the neighbouring locks.
  for(let i=0,n=small ? 9 : Math.round(quantity*(short ? 115 : 173));i<n;i++) {
    const a=(i+.47*random())/n*tau-pi;
    const b=hairline(a)-.032;
    if(retention && random()>retention(a,b)*smooth(Math.abs(a),.315,.836)) continue;
    const fringe=smooth(Math.abs(a),.42,.94);
    const edge=cos(a);
    const side=sin(a);
    const span=(.022+.036*random())*(buzz ? .19 : short ? .52 : 1);
    const drift=varied(),loft=.004*random();
    const rooted=dir(a,b-.012);
    const target=dir(a+side*(buzz ? .08 : .25),b-(buzz ? .092 : .36));
    const looseEnd=random()<.139 && fringe>.48 && !buzz;
    if(looseEnd && (short || pulled) && Math.abs(a)<1.72) {
      // A loose end at the temple turns down from the hairline. A
      // downward offset on an upward sweep folds it back into a hook.
      const turn=.103*side+.054*drift;
      const drop=Math.min(.212,span*3.94)*(.43+.57*fringe);
      const lift=(.0019+loft)*(.62+.28*fringe);
      add("wisp",.000582,.23,.000282,t=>{
        const arc=sin(t*pi);
        const angle=a+t*turn+.027*drift*arc;
        const polar=b-.012+t*drop-.023*arc;
        return surface(angle,polar,-.00041+lift*(.61*arc+.58*t));
      });
      continue;
    }
    add("wisp",.00115,.23,.00088,t=>{
      const p=shell(surface,rooted,target,.86*t,(loft+.0018)*(buzz ? .426 : 1)*sin(pi*t)-.0014);
      if(looseEnd && a<1.72 && a> -1.72) {
        p.x+=side*span*t*.145;
        p.y-=span*t*t*t;
        p.z+=edge*span*t*.17+.011*drift*t;
      } else {
        p.z+=edge*(buzz ? .0012 : .003)*t;
        p.y+=(buzz ? .0015 : .0052)*t*drift;
      }
      return p;
    });
  }
  if(!small) {
    // A sideburn grows towards the ear. The longest fibres follow its
    // front edge, with shorter rooted hairs closing the temporal notch.
    const cropped=buzz;
    const count=Math.round(quantity*(cropped ? 61 : short ? 159 : 143));
    for(let i=0;i<count;i++) {
      const sign=i%2 ? 1 : -1;
      const lane=(i+random())/count;
      const a=1.019+.273*lane+.02*varied();
      const depth=random();
      const b=border(sign*a)-.016-.248*depth;
      const tip=border(sign*1.172)+(sex ? .276 : .128)-.219*(lane-.51)**2+.098*varied();
      const stop=cropped ? Math.min(b+.104,lerp(b,tip,.204+.048*random())) : lerp(b,tip,.487+.578*random());
      const target=1.036+.274*lane+.018*varied();
      const loft=(cropped ? .00104 : short ? .00217 : .00311)*(.615+.71*random());
      const curl=(.023+.051*varied())*(cropped ? .382 : 1);
      const pitch=.017*varied(),roll=.021*varied();
      add("wisp",.00064+.000361*random(),.23,.000251,t=>{
        const arc=sin(t*pi);
        const q=a+(target-a)*(cropped ? .46 : 1)*t+curl*arc+roll*sin(t*tau);
        const h=lerp(b,stop,t)+arc*pitch;
        return surface(sign*q,h,-.00036+loft*(.5*t+.586*arc));
      });
    }
    // The dense edge of a haircut ends above the sideburn. Scatter
    // individual hairs below it, starting lower near the ear than
    // toward the cheek. Their short lengths vary independently of
    // the depth of the underlying fade.
    if(short) {
      const count=Math.ceil(quantity*(cropped ? 307 : sex ? 286 : 161));
      for(let i=0;i<count;i++) {
        const side=i%2 ? 1 : -1;
        const lane=.5*(varied()+varied());
        const azimuth=side*(1.164+.165*lane+.011*varied());
        const drop=(sex ? .34 : .222)*(.92-.66*lane*lane)+.066*lane;
        const f=random()**1.46;
        const base=border(azimuth)+templeFade(azimuth,sex)+drop*f-.119*random();
        const h=(.00091+.000647*random())*(1-.283*f);
        const span=(cropped ? .025+.054*random() : .044+.104*random())*(1-.281*f);
        const sweep=side*(.004+.032*varied()-.026*lane);
        const bend=.013*varied();
        add("wisp",.000642+.000322*random(),.36,.000121,t=>{
          const arc=sin(pi*t);
          return surface(azimuth+t*sweep+bend*arc,base+t*span,-.00019+h*(.61*t+.591*arc));
        });
        const line=locks.at(-1)!;
        line.fibreRadius=.000022+.000011*(1-f);
        line.dye*=.73+.196*random();
      }
    }
    if((short || pulled) && !buzz) {
      // At the temple, short hairs between the forelock and the ear
      // grow downward. Do not extend the dense side part across this
      // hollow as a row of horizontal sweeps.
      const count=Math.round(quantity*(short ? 288 : 157));
      for(let k=0;k<count;k++) {
        const sign=k%2 ? 1 : -1;
        const a=sign*(.738+.899*(k+random())/count);
        const pitch=varied(),bend=varied(),shade=random();
        const reach=smooth(Math.abs(a),.749,1.112);
        const depth=.013+.314*random()**.86;
        const start=border(a)+templeFade(a,sex)-depth;
        const length=Math.min(depth+.016,(.027+.173*shade)*(.48+.52*reach));
        const turn=(.061*sign+.052*pitch)*reach;
        const lift=(.00133+.00176*random())*(.64+.63*shade);
        add("wisp",.00081+.00038*shade,.45,.00017,t=>{
          const v=sin(t*pi);
          return surface(a+t*turn+.024*v*bend,start+t*length+.023*pitch*v,
            -.00031+lift*(.55*t+.48*v));
        });
      }
    }
    if(pulled || short) {
      // A clipped transition above the ear. Start the short hairs at
      // different depths, comb them along the lower edge, then lift
      // into the larger mass before the back edge of the pinna.
      const n=Math.ceil(quantity*(pulled ? 178 : 156));
      for(let i=0;i<n;i++) {
        const side=i%2===0 ? 1 : -1;
        const a=side*lerp(1.034,2.39,(i+random())/n);
        const depth=.013+.168*random()**1.6;
        const pitch=varied();
        const angle=side*(cropped ? .038 : .14+.195*random());
        const h=(cropped ? .0013 : .00257)*(.73+.58*random());
        const lift=(cropped ? .051 : .19)*random();
        add("wisp",.00079,.331,.00031,t=>{
          const q=a+angle*t+.021*sin(pi*t)*pitch;
          const curl=(.063*t+.039*sin(pi*t))*pitch;
          const v=border(q)+templeFade(q,sex)-depth-t*lift+curl*(cropped ? .422 : 1);
          return surface(q,v,h*sin(2.51*t)-.00041);
        });
      }
    }
    if(pulled) {
      // Unbound hairs at the hairline take a shallow curved path,
      // leaving the tightly drawn upper layers in front of the ear.
      const n=Math.round(quantity*94);
      for(let i=0;i<n;i++) {
        const sign=i%2 ? 1 : -1;
        const lane=i/n,drift=varied();
        const u=sign*(.77+.48*lane+.029*drift);
        const edge=border(u);
        const origin=edge-.058-.097*random();
        const angle=sign*(.13+.12*random());
        const curve=.088*varied();
        const span=.085+.073*random();
        const height=.00123+.00147*random();
        add("wisp",.00062,.303,.00025,t=>{
          const a=u+angle*t;
          const b=lerp(origin,border(a)-.041,t)+sin(t*pi)*curve-.51*t*t*span;
          return surface(a,b,-.00047+height*sin(2.85*t));
        });
      }
    }
    if(short || pulled) {
      // The close-cut nape needs many independent short tips. Give
      // each follicle its own direction instead of carrying a full
      // clump into the last few millimetres of the fade.
      const n=Math.ceil(quantity*(short ? 298 : 345));
      for(let i=0;i<n;i++) {
        const a=lerp(1.784,tau-1.784,(i+random())/n);
        const finish=.179*random()**1.81+(cropped ? .021 : pulled ? .078 : .048)*varied();
        const span=(cropped ? .059 : .182)*(.48+.76*random());
        const depth=finish+span;
        const curl=varied();
        const yaw=(.071*sin(a)+.086*curl)*(cropped ? .24 : 1);
        const h=(cropped ? .00099 : .00191)*(.67+.51*random());
        if(pulled) {
          // On a drawn style short nape growth brushes upwards into
          // the larger gathering. Delicate sweeps between the bundles
          // keep the first thick section from forming a row of teeth.
          const q=border(a)-finish*.491;
          const tail=sin(a)*(.259+.061*curl);
          const headed=border(a+tail)-span-.064;
          add(i%3 ? "wisp" : "sweep",.00056,.54,.00018,t=>{
            const lift=sin(pi*t);
            const theta=a+tail*t+.026*lift*curl;
            return surface(theta,lerp(q,headed,t),-.00059+h*(.692*lift+.66*t));
          });
          continue;
        }
        const beta=border(a)-depth;
        const boundary=border(a+yaw)-finish;
        add("wisp",.00079,.48,.00024,t=>{
          const q=a+yaw*t+.016*sin(pi*t)*curl;
          return surface(q,lerp(beta,boundary,t),-.00034+h*sin(2.214*t));
        });
      }
    }
    if(!short && !pulled && !fringe) {
      // Individual arcs cross the edge of the part. A few release
      // towards the face before flowing in with the side layers.
      const n=Math.round(91*quantity);
      for(let i=0;i<n;i++) {
        const sign=i%2 ? 1 : -1;
        const o=.485*random()**1.42;
        const z=.814-1.266*o+.018*varied();
        const x=partLine(style,o)+.032*varied();
        const first=partRoot(x,z,sex);
        const a=sign*(.78+.79*o+.076*varied());
        const last=dir(a,.79+.36*random());
        const lift=(.0061+.0098*random()+volume*.56)*(1-.25*pressed);
        const toss=.006*varied();
        add("wisp",.00114,.327,.00077,t=>{
          const strand=shell(surface,first,last,t*(.88+.12*t),-.0009+lift*sin(t*2.93));
          strand.z+=toss*sin(t*pi);
          return strand;
        });
      }
    }
  }
  if(!short && !pulled && !small) {
    // Release light sections along the cheekbone. The front layer
    // ends above its neighbours and springs out around the jaw. These
    // share the contact solve with the longer layers over the shoulder.
    const n=Math.round((fringe ? 17 : 28)*quantity);
    for(let i=0;i<n;i++) {
      const sign=i%2 ? 1 : -1;
      const lane=(i+random())/n;
      const tress=sign*.676+.745*lane;
      const a=sign*(.759+.32*lane+.042*varied()+(fringe ? .039 : 0));
      const start=.803-.084*lane+.011*varied();
      const x=partLine(style,.07*lane)+.062*sign+.034*varied();
      const root=partRoot(x,start,sex);
      const edge=1.466+.034*varied();
      const upper=dir(a,edge);
      const crown=dir(.52*a,.769+.088*lane);
      const lift=.0067+.0073*random()+volume;
      const phase=varied()*.352+5.37*tress;
      const arc=.0069+.0041*varied();
      const end=surface(a,edge,lift);
      const bottom=(.087+.049*lane+.037*random())*(1-.107*length);
      const inward=.005+.007*varied();
      const turn=.012+.009*varied();
      const join=.603+.038*cos(phase);
      add("fall",.00023+.00061*random(),.423,.00087,t=>{
        if(t<=join) {
          const u=t/join,r=1-u;
          const dir=root.clone().multiplyScalar(r*r).addScaledVector(crown,2*r*u)
            .addScaledVector(upper,u*u).normalize();
          const height=-.001+(lift+.001)*smooth(u,0,.341)+arc*sin(pi*u);
          return surface(Math.atan2(dir.x,dir.z),Math.acos(dir.y),height);
        }
        const u=(t-join)/(1-join);
        const bend=sin(u*pi);
        const flick=smooth(u,.36,1);
        return new Vector3(
          end.x+sign*(arc*bend-inward*flick+.005*sin(phase+5.9*u)*u),
          end.y-bottom*u,
          end.z+.004*bend-turn*flick+.007*cos(phase+5.9*u)*u
        );
      },loose ? 3.72 : waved ? 2.67 : 2.14);
      locks.at(-1)!.fine=true;
    }
  }
  // When long lengths are drawn back, a strip of shorter hairs
  // behind the temples grows parallel to the pull. Carry it under
  // the main section so light cannot show through the gathered edge.
  if(pulled && !small) {
    const n=Math.ceil(quantity*88);
    for(let i=0;i<n;i++) {
      const sign=i%2===0 ? -1 : 1;
      const a=sign*(.799+.631*(i+random())/n);
      const from=border(a)-.038-.226*random();
      const sweep=sign*(.278+.419*random());
      const crest=.00182+.00147*random(),bend=.062*varied();
      const tip=1.021+.267*random();
      add("sweep",.00058+.00045*random(),.56,.00046,t=>{
        const v=lerp(from,tip,t)+bend*sin(t*pi);
        return surface(a+sweep*t,v,-.00118+crest*sin(t*2.73));
      });
    }
  }
  // Grow shorter locks inside the whorl. Straight tangents on the
  // surrounding arcs leave an exposed star where they turn away from
  // the centre. Let these roots curl into the longer neighbouring arcs.
  if(style===8) {
    const n=Math.ceil(quantity*81);
    const x=new Vector3(1,0,0).projectOnPlane(whorl).normalize();
    const y=new Vector3().crossVectors(x,whorl);
    for(let i=0;i<n;i++) {
      const angle=i*2.39996+.224*varied();
      const source=.009+.145*random()**1.54;
      const reach=(.259+.334*random())*(1-.16*length);
      const turn=2.78+.548*varied(),twist=.79+.14*varied();
      const loft=.00537+.00581*random()+volume*.65;
      const drift=.022*varied();
      add("sweep",.00077+.00096*random(),.377,.00077,t=>{
        const phase=angle+t*(turn-t*twist);
        const r=source+reach*t+drift*sin(t*pi);
        const d=whorl.clone().addScaledVector(x,r*cos(phase)).addScaledVector(y,r*sin(phase)).normalize();
        return surface(Math.atan2(d.x,d.z),Math.acos(d.y),loft*sin(t*2.65)-.00107);
      });
    }
  }
  // Shorter lengths emerge along both sides of a part. They cross the
  // comb paths at different pitches, lift in the middle, and tuck back
  // under them before the section reaches the ear.
  if(!small && !short && !pulled && !fringe) {
    const n=Math.ceil((loose ? 207 : 145)*quantity);
    for(let i=0;i<n;i++) {
      const sign=i%2 ? 1 : -1;
      const lane=.795*((i+random())/n)**1.106;
      const guide=locks[2*Math.floor(.5*lane*layers)+i%2]!;
      const span=steps*(loose ? .39 : .625)*(.351+.569*random());
      const part=partLine(style,lane)+sign*(-.015+.083*random()**1.84);
      const source=partRoot(part,lerp(.811,-.452,lane)+.028*varied(),sex);
      const spanZ=.013+.058*random(),bend=.013+.046*random();
      const tilt=varied(),wave=random()*tau,shade=random();
      const raise=.00127+.0038*random(),fall=.0033+.0089*random();
      add("wisp",.00037+.00061*random(),.69,.00029,t=>{
        const at=t*span,j=Math.floor(at);
        const p=guide.rest[j]!.clone().lerp(guide.rest[j+1]!,at-j).sub(scalpCenter);
        const distance=p.length();
        p.divideScalar(distance);
        const a=Math.atan2(p.x,p.z),v=Math.acos(clamp(p.y,-1,1));
        const height=distance-surface(a,v).distanceTo(scalpCenter);
        p.lerp(source,1-smooth(t,0,.314));
        const arch=sin(pi*t);
        const turn=wave+(2.2+1.32*shade)*t;
        p.z+=arch*(spanZ*sin(turn)+.052*tilt);
        p.y+=arch*bend*cos(turn+.743);
        p.x+=arch*sign*.031*sin(turn*1.63);
        p.normalize();
        const peak=Math.min(.018,Math.max(.0028,height)+raise*arch*(1-.671*pressed));
        const lift=-.00103+smooth(t,0,.232)*(peak-fall*smooth(t,.583,1));
        return surface(Math.atan2(p.x,p.z),Math.acos(clamp(p.y,-1,1)),lift);
      });
      locks.at(-1)!.dye*=.621+.389*shade;
    }
  }
  // The short, pale hairs under the part grow around the temple in
  // shallow arcs. Give them a little slip where they leave the scalp
  // and keep the lowest tips in front of the ear.
  if(!small && !short && !pulled && !fringe) {
    const n=Math.round(quantity*211);
    for(let i=0;i<n;i++) {
      const side=i%2 ? 1 : -1;
      const lane=(i+random())/n;
      const start=side*(.041+1.089*lane);
      const end=side*Math.min(1.236,Math.abs(start)+.064+.226*random());
      const b=border(start)-.034-.155*random();
      const tip=border(end)+.023+.066*varied()+.061*lane;
      const arc=.01+.029*random(),lift=.0018+.0027*random();
      const turn=.026*varied();
      add("wisp",.00057,.46,.000193,t=>{
        const wave=sin(t*pi);
        const azimuth=lerp(start,end,t)+side*arc*wave;
        const polar=lerp(b,tip,t*(1.21-.21*t))+turn*wave;
        return surface(azimuth,polar,-.0006+lift*sin(t*2.58));
      });
    }
  }
  // A sparse set of short curls separates from the denser silhouette.
  // Grow each from a nearby follicle and give the free loop its own
  // bending response. Keep the top below the clearance used for a lift.
  if(!small && (style===10 || style===5)) {
    const pool=locks.length,maxLift=crownAllowance(profile)-.0024;
    const turn=new Vector3();
    for(let i=0;i<pool;i++) {
      const parent=locks[i]!;
      if(parent.kind!=="curl" || parent.fine || random()>(high ? .179 : .108)) continue;
      const start=parent.rest[0]!,end=parent.rest[steps]!;
      const up=start.clone().sub(scalpCenter).normalize();
      const a=Math.atan2(up.x,up.z),b=Math.acos(up.y);
      const lift=turn.subVectors(end,start).dot(up);
      if(lift<(style===10 ? .021 : .013) || b>border(a)-.238) continue;
      const depth=Math.min(maxLift,lift*(1.134+.194*random()));
      if(depth<lift+.001) continue;
      const root=surface(a+.012*varied(),b+.01*varied(),-.00052);
      const side=dir(a+pi*.5,pi*.5),sweep=new Vector3().crossVectors(side,up);
      const phase=tau*random(),frequency=tau*(1.37+.612*random());
      const radius=(.0037+.0024*random())*(style===10 ? 1 : .777);
      const run=turn.addScaledVector(up,-lift).multiplyScalar(.417+.213*random());
      add("wisp",.000611,.19,.000249,t=>{
        const q=phase+frequency*t;
        const scale=radius*sin(2.16*t);
        const reach=depth*(.476*t+.571*sin(1.934*t));
        return root.clone().addScaledVector(up,reach).addScaledVector(run,t)
          .addScaledVector(side,scale*cos(q)).addScaledVector(sweep,.85*scale*sin(q));
      },.73);
    }
  }
  return {steps,locks,quality};
}

export type Groom=ReturnType<typeof comb>;
