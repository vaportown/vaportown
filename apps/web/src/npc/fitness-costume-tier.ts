import { type BufferGeometry, MathUtils } from "three";
import { type Drafting, frontAngle } from "./fitness-cut-draft";
import { beltWidth, accent, gilt, lining, medallion, pearl, silver } from "./fitness-costume-belt";
import { waistHeight } from "./fitness-costume-book";
import type { CutChart } from "./fitness-cut-chart";
import type { Profile } from "./roster";

const {cos,sin,min,max,abs,PI,sqrt}=Math;
const {smoothstep:smooth,lerp}=MathUtils;
const tau=2*PI;
const lengths=[0,.149,.31,.265,.24,.208,.285,.212,.372,.355,.202];
const levels=[0,1,3,1,2,1,2,1,1,1,3];
const steps=[0,.075,.135,.19,.25,.303,.369];
const spreads=[1,.43,.78,1.13,1.54];
const trim=[1,2,3,4,2,3,1,4,3,4,2];
export function tierFinish(p:Profile) {
  return p.tierEdge || trim[p.peplum]!;
}

// Leave a seam allowance above the waist and one course below
// the edge of the belt before the pleats can open.
function stayDepth(p:Profile) {
  const belt=beltWidth(p);
  if(!belt) return .018;
  const edge=p.waistPiece===2 ? belt*1.13 : p.waistPiece===6 ? belt*.589 :
    p.waistPiece===8 || p.waistPiece===9 ? .026 : belt*.5;
  return edge+.021;
}

// The shirt and skirt slide under the same waist stay. Transferring
// their full motion to its two edges can pull a lower row above the
// row sewn over it. Keep the pressure that pushes the band outwards,
// and release the restriction gradually as the panels flare.
export function waistStay(p:Profile,plan:{geometry:BufferGeometry;waistCount:number},
    chart:CutChart,axis:Float32Array):CutChart {
  if(!p.peplum) return chart;
  const hold=max(.027,stayDepth(p)),release=hold+.049;
  const map=plan.geometry.getAttribute("chart"),points:number[]=[],strength:number[]=[];
  for(let i=0;i<plan.waistCount;i++) {
    const d=abs(map.getY(i)-waistHeight(p,map.getX(i)));
    if(d>=release) continue;
    points.push(i*3);
    strength.push(1-smooth(d,hold,release));
  }
  return {anchor:chart.anchor,updates() {
    const update=chart.updates();
    return delta=>{
      update(delta);
      for(let i=0;i<points.length;i++) {
        const j=points[i]!,gain=strength[i]!;
        const pressure=max(0,delta[j]!*axis[j]!+delta[j+2]!*axis[j+2]!);
        delta[j]=lerp(delta[j]!,pressure*axis[j]!,gain);
        delta[j+1]=delta[j+1]!*(1-gain);
        delta[j+2]=lerp(delta[j+2]!,pressure*axis[j+2]!,gain);
      }
    };
  }};
}

// Cut each tier from the same stay. Shorter tiers travel over the
// longer ones, with increasing radial allowance for the turned edges.
export function overskirt(d:Drafting,p:Profile,ends:number[]=[]) {
  const kind=p.peplum;
  if(!kind) return 1.47;
  const count=p.tierCount || levels[kind]!;
  const length=steps[p.tierLength] || lengths[kind]!;
  const full=spreads[p.tierSpread]!;
  const metal=kind===7;
  const split=kind===8 || kind===9;
  const plate=metal || kind===3 || kind===4 || kind===10;
  const pieces=plate ? kind===4 ? 14 : kind===10 ? 18 : kind===3 ? 12 : 10 : 1;
  const edge=tierFinish(p);
  // Extend the backing on short flounces instead of folding their
  // entire free edge under a wide belt.
  const stay=stayDepth(p);
  const backed=(length:number)=>max(length,stay+.43*length);
  let end=1.48;
  const seam=waistHeight(p,0);
  ends.push(d.count);
  for(let k=0;k<count;k++) {
    const q=count===1 ? 0 : k/(count-1);
    const drop=length*(1-.54*q);
    const height=backed(drop);
    const bands=kind===5 ? 32 : kind===1 ? 16 : kind===6 ? 7 : kind===2 ? 12 : 10;
    const flare=(metal ? .072 : .213)*full*min(drop,.28);
    const tone=kind===2 ? [0,lining,0][k]! : 0;
    for(let panel=0;panel<pieces;panel++) {
      const angle=tau*(panel+.5*(k%2))/pieces;
      const finish=kind===4 && (panel+k)%2 ? accent : kind===10 && k%2 ? lining :
        kind===7 ? panel%2 ? silver : gilt : tone;
      const half=PI/pieces;
      const materialWidth=.98/pieces*(1+min(.56,1.79*flare));
      function point(u:number,v:number) {
        const across=u*2-1;
        let a=tau*u;
        if(plate) {
          const narrowed=kind===7 ? 1-.113*v : kind===10 ? 1-.29*smooth(v,.68,1) : 1;
          a=angle+half*across*narrowed;
          if(kind===4) a+=.304*v**1.37;
        }
        if(split) {
          const vent=kind===8 ? .328+.391*v : 1.12+1.14*v;
          a=lerp(vent,tau-vent,u);
        }
        const front=abs(frontAngle(a));
        const top=waistHeight(p,a)+.009-.002*k;
        const cut=kind===3 ? .63+.37*(1-abs(across)) :
          kind===7 ? 1-.14*smooth(abs(across),.68,1) :
          kind===10 || kind===4 ? .756+.244*sqrt(max(0,1-across*across)) :
          kind===6 ? .57+.43*abs(cos(2*a+.465*k)) :
          kind===8 ? .49+.51*smooth(front,.514,2.881) :
          kind===9 ? .75+.25*sin(PI*u) : 1;
        const hem=kind===2 ? -.018*cos(12*a+.83*k) : kind===9 ? -.024*cos(4*PI*u) :
          kind===1 ? .007*sin(8*a) : !plate ? .004*sin(7*a-.664*k) : 0;
        const length=min(backed(drop*cut+hem),top-.603);
        const h=top-v*length;
        const free=max(0,(v*length-stay)/(length-stay));
        const bend=free**1.176;
        const pleat=bands*a+.42*sin(a*4-.56*v)+.19*k;
        const fold=kind===5 ? .78*Math.asin(.978*sin(pleat)) :
          plate ? .65*cos(PI*across) : .8*cos(pleat)+.21*cos(2*pleat-.678);
        const take=smooth(free,0,.36);
        const loosen=(.0085+.016*q+.004*full)*take;
        const opening=plate ? .016+.028*q : .005+.012*q;
        const radius=.0048+.0034*k+loosen+opening*bend+
          flare*bend*(1+(metal ? .08 : .239)*fold)+.003*fold*take;
        const motion=(metal ? .217 : .977)*smooth(free,0,.91);
        const sideEdge=split || plate ? materialWidth*min(u,1-u) : 1;
        const point={a,h,d:radius,motion,rim:min((1-v)*length,sideEdge),
          tone:1-.094*(1-fold)*take,metal:finish};
        end=min(end,h);
        return point;
      }
      d.sheet(plate ? 14 : kind===5 ? 288 : 184,max(10,Math.ceil(height/.012)),materialWidth,height,point);
      if(edge===6) {
        const n=plate ? 3 : 54;
        for(let j=0;j<n;j++) {
          const pin=point((j+.5)/n,1-.009/height);
          medallion(d,{...pin,d:pin.d+.0015},.00285,pearl,1,pin.motion);
        }
      }
    }
    ends.push(d.count);
  }
  // Secure the upper cut edge even when the wearer removes the belt.
  if(!p.waistPiece) d.sheet(112,5,.963,.02,(u,v)=>{
    const a=tau*u;
    return {a,h:waistHeight(p,a)+.011-.023*v,d:.0175+.002*v,motion:.057,rim:.02*min(v,1-v),metal:accent};
  });
  return MathUtils.clamp(min(seam-.031,end),.596,1.13);
}
