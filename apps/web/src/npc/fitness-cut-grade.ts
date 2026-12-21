import { type BufferGeometry, MathUtils, Vector3 } from "three";
import { bandAt, sections } from "./fitness-sew";
import { clipLine } from "./fitness-cut-edge";
import type { Pattern } from "./fitness-patterns";
import { daywear } from "./fitness-wardrobe";
import { neckFacing } from "./fitness-cut-bodice";
import type { Profile } from "./roster";

const {smoothstep:smooth,clamp,lerp}=MathUtils;
const {max,min,abs,atan2,sin,cos,exp,hypot}=Math;
const bell=(x:number)=>exp(-x*x);

// Distances above the floor of the canonical pattern, before stature
// and leg proportions are applied by the rig.
export function legEdge(pattern:Pattern|undefined,p:Profile) {
  if(!pattern) return 0;
  const shape=pattern.shape;
  const divided=pattern.cut==="trousers" || pattern.cut==="one-piece";
  const full=divided ? .073 : .124;
  if(p.legLength) return [0,shape==="breeches" ? .629 : divided ? .678 : .634,.495,.315,.183,full][p.legLength]!;
  switch(shape) {
    case "crop": return .253;
    case "jump":
    case "lowrise": return .347;
    case "breeches": return .449;
    case "gather": return .137;
    case "divided": return .166;
    case "kilt": return .473;
    case "sarong": return .263;
    case "bias": return .355;
    case "trumpet": return .241;
    case "pleat": return .18;
    case "caftan": return .151;
    case "apron": return .412;
    case "gown": return .112;
    case "wrap": return .357;
    case "cascade": return .43;
    default: return 0;
  }
}

export function cutEdge(g:BufferGeometry,pattern:Pattern,p:Profile) {
  const pos=g.getAttribute("position");
  if(pattern.cut==="trousers" || pattern.cut==="one-piece") {
    const hem=legEdge(pattern,p);
    if(hem>.15) return clipLine(g,i=>pos.getY(i)-hem);
  } else if(pattern.hem && pattern.hem>.935) {
    // The sleeve passes the side seam well outside the lower torso.
    const hem=pattern.hem;
    const portrait=pattern.shape==="bodice" && !p.neckline;
    return clipLine(g,i=>{
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const end=y-hem+.29*smooth(abs(x),.258,.344);
      return portrait ? min(end,neckFacing(x,y,z)) : end;
    });
  }
  return g;
}

// The shared dress has a deep, doubled-back pleat over one knee.
// Open that fold along its material grain before grading the wrap.
// A width measured in x would keep the two walls pressed together.
function spreadWrap(g:BufferGeometry,hem:number) {
  const pos=g.getAttribute("position"),uv=g.getAttribute("uv");
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(y>=.955 || z<.042) continue;
    const grain=(uv.getX(i)*daywear.columns)%1;
    const front=smooth(grain,.256,.328)*(1-smooth(grain,.446,.505));
    const pull=front*smooth(z,.042,.082)*(1-smooth(y,.716,.955));
    if(!pull) continue;
    const f=clamp((.955-y)/(.955-hem),0,1);
    const across=(grain-.389)*lerp(1.12,1.56,f);
    const fall=.167+.072*f-.94*across*across;
    const fold=(.006+.008*f)*sin(53*across+.52*f);
    pos.setXYZ(i,lerp(x,across,.76*pull),y,lerp(z,fall+fold,.79*pull));
  }
}

// Map the warp length from hip to floor. A short cut taken from a
// long flared panel loses some sweep. A longer cut gains walking ease.
export function gradeSkirt(g:BufferGeometry,body:BufferGeometry,pattern:Pattern,p:Profile) {
  const goal=legEdge(pattern,p);
  if(!goal && !p.legVolume) return;
  const pos=g.getAttribute("position"),shape=pattern.shape;
  let hem=1;
  for(let i=0;i<pos.count;i++) hem=min(hem,pos.getY(i));
  if(shape==="wrap") spreadWrap(g,hem);
  const hip=.909;
  const total=max(.09,hip-hem);
  const scale=goal ? clamp((hip-goal)/total,.22,3.1) : 1;
  const prior=hem<.3;
  const flare=prior ? .124 : .071;
  const trim=shape==="sarong" ? .025 : 0;
  const fullness=[0,-.028,.029,.074,.128][p.legVolume]??0;
  const width=flare*(goal ? hem-goal : 0)-trim+fullness;
  const reference=bandAt(sections(body.getAttribute("position"),body.index!.array,.712,.884,.027,0,.025));
  const sample=new Vector3();
  const close=shape==="sarong" ? .57 : .51*smooth(goal,.391,.678);
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)-.025;
    if(y>=hip) continue;
    const r=hypot(x,z),a=atan2(x,z);
    if(r<.065) continue;
    const f=clamp((hip-y)/total,0,1);
    // Ease the change of pitch at the stationary waistband. This
    // monotone map cannot reverse the grain even for the shortest cut.
    const blend=1-(1-f)**3;
    const length=total*(scale-1)*f*(.81+.19*blend);
    let drop=0,room=width*f;
    const rear=smooth(abs(a),.58,1.36);
    const roomAtHem=clamp((.72-goal)/.29,.18,1)*clamp((goal-.069)/.134,.18,1);
    const crease=(freq:number)=>.75*sin(freq*a)-.25*sin(freq*2*a);
    if(shape==="gown") {
      drop=(.021-.042*rear)*roomAtHem;
      room+=.052*f*f+.017*f*rear+.016*f*crease(14);
    } else if(shape==="caftan") {
      room+=.024*f+.013*f*crease(10);
    } else if(shape==="wrap" || shape==="sarong") {
      const seam=a-.65+.54*f;
      drop=-.058*bell(seam/.49)*roomAtHem;
      room+=(.017*bell(seam/.162)+.012*bell((seam-.22)/.081))*(.39+.61*f);
    } else if(shape==="cascade") {
      drop=.147*cos(a)*roomAtHem;
      room+=.049*f+.017*f*crease(13);
    } else if(shape==="bias") {
      drop=.118*sin(a-.22)*roomAtHem;
      room+=.019*f*crease(16);
    } else if(shape==="trumpet") {
      const fan=smooth(f,.47,.992);
      room+=fan*(.109+.018*crease(11));
    }
    // Width reductions stop at the measured hip and fade in below
    // the seat. Leave the lower folds free for the contact solver.
    const offset=room*smooth(f,0,.225);
    const guide=close && reference(sample.set(x,max(.724,y-length),z+.025));
    const radiusAtHip=guide ? guide.radius+.041+.012*f : r;
    const excess=close*max(0,r+width*f-radiusAtHip)*smooth(f,.026,.47);
    const radius=max(.102,r+max(-.173,offset-excess));
    pos.setXYZ(i,x*radius/r,y-length+drop*f*f,.025+z*radius/r);
  }
  pos.needsUpdate=true;
}

// Use each leg's actual shape, independent of stance and thigh width.
// Asymmetric break and fullness stay tied to the same station at the
// ankle, so a rolling shoe cannot pull the crease sideways.
export function gradeLegs(g:BufferGeometry,body:BufferGeometry,pattern:Pattern,p:Profile) {
  const shape=pattern.shape,edge=legEdge(pattern,p);
  if(!shape && !edge && !p.legVolume) return;
  const low=shape==="lowrise" || shape==="jump";
  const balloon=shape==="breeches" || low;
  const fullness=[0,-.017,.023,.051,.089][p.legVolume]??0;
  const pos=g.getAttribute("position"),point=new Vector3();
  const legs=[-1,1].map(sign=>bandAt(sections(body.getAttribute("position"),
    body.index!.array,.116,.773,.019,sign)));
  let cuff=.78;
  for(let i=0;i<pos.count;i++) cuff=min(cuff,pos.getY(i));
  const end=edge || cuff;
  const span=max(.084,.738-end);
  for(let i=0;i<pos.count;i++) {
    point.fromBufferAttribute(pos,i);
    const {x,y,z}=point;
    if(y>(balloon ? .947 : .79)) continue;
    const support=legs[Number(x>0)]!(point);
    if(!support) continue;
    const {ux,uz,offset}=support;
    const f=clamp((.738-y)/span,0,1),h=max(0,y-cuff);
    const a=atan2(ux,uz);
    let move=0;
    if(balloon) {
      const drop=clamp((.951-y)/(.951-cuff),0,1);
      const fullnessAt=smooth(drop,.015,.504)*(1-smooth(drop,.536,.991));
      const puff=smooth(h,.018,.117)*(.461+.539*fullnessAt)*(1-smooth(y,.769,.947));
      const gathered=.0058*sin(10*a+.67*f)*bell((h-.094)/.115);
      const bulk=(low ? .034 : .032)+fullness*(.942-.318*abs(uz));
      const opening=offset+.012+.0047*bell((h-.023)/.007)+.11*max(0,fullness);
      move=lerp(clamp(opening,-.042,.026),bulk+gathered,puff);
      move+=.004*smooth(h,.003,.029)*(1-smooth(h,.029,.045));
    } else if(shape==="flare") {
      const current=support.radius-offset;
      const kick=smooth(f,.298,1.184);
      const fold=.0067*cos(7*a+.59*f);
      const radius=.087+.023*f+.039*kick+fold+fullness*(.324+.179*kick);
      // The inner crease gains room only up to the body centre line.
      const freedom=ux*x<0 ? max(0,(abs(x)-.009)/abs(ux)) : .167;
      move=min(freedom,lerp(.004+.26*fullness,radius-current,smooth(f,.008,.632)));
    } else if(shape==="taper" || shape==="crop") {
      move=-.018*smooth(f,0,.84)+(shape==="crop" ? .0038*bell((h-.024)/.022) : 0);
    } else if(shape==="gather") {
      const at=smooth(h,.03,.112);
      const puff=.036*smooth(f,.015,.295);
      const fold=.008*sin(9*a+1.2*f)*bell((h-.091)/.123);
      move=lerp(-.038,puff+fold,at)+.0032*bell((h-.026)/.008);
    } else if(shape==="divided") {
      const pleat=sin(10*a-.18*sin(2.4*f));
      move=smooth(f,0,.57)*(.033+.012*pleat);
    } else if(shape==="utility" || shape==="flight" || shape==="exo") {
      const front=smooth(uz,0,.7);
      const plate=smooth(y,.372,.429)*(1-smooth(y,.556,.603));
      move=.005+.013*front*plate+.0055*bell((y-.586)/.012)+.004*bell((y-.393)/.011);
    }
    if(!balloon && shape!=="flare")
      move+=fullness*smooth(f,.068,.397)*(shape==="gather" ? smooth(h,.036,.096) : .722);
    if(edge) move+=(shape==="flare" ? .0015 : .0034)*bell((h-.009)/.009);
    const ease=smooth(abs(x),.003,.067)*(balloon ? 1-smooth(y,.831,.943) : 1-smooth(y,.682,.785));
    const room=max(move,min(.024,offset+.009));
    // Preserve the gap around the inseam when adding fullness. Drop
    // the saddle with its own grain, independent from the side seam.
    const bound=ux*x<0 ? max(0,(abs(x)-.0065)/abs(ux)) : 1;
    const take=ease*room;
    const r=take<=0 || bound>take+.028 ? take : max(0,min(bound,take)-max(0,.028-abs(bound-take))**2/.112);
    const saddle=low ? (1-smooth(abs(x),.009,.139))*smooth(y,cuff+.03,.786)*(1-smooth(y,.817,.945)) : 0;
    const drop=(.107+.239*max(0,fullness))*saddle;
    const depth=Math.tanh((z-.026)*24);
    const height=y+(edge && edge<.15 ? clamp(edge-cuff,-.061,.061)*(1-smooth(h,0,.23)) : 0);
    pos.setXYZ(i,x+ux*r,height-drop,z+uz*r+.179*drop*depth);
  }
  pos.needsUpdate=true;
}
