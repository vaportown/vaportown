import { MathUtils } from "three";
import type { Profile } from "./roster";
import { fastening } from "./fitness-sole-laces";
import { piece, type Maker } from "./fitness-sole-pattern";
import { eyelet, panel, piping, quarter, type Upper } from "./fitness-sole-quarter";

const {lerp}=MathUtils;
const {PI,sin,cos,abs,sign}=Math;

// One rolled seam follows the toe apron, turning back to meet both
// quarters. A boat shoe uses a heavier thread and round leather cord.
function moccasin(m:Maker,q:Upper,boat:boolean) {
  const curve=(t:number)=>{
    const a=2*t-1;
    const start=boat ? .347 : .368;
    return start+.427*abs(a)**3.1;
  };
  panel(m,q,piece.upper,(s,t)=>[lerp(curve(t),.914,s),.155*(2*t-1)],1.64,false,14,28);
  const along=(t:number,d:number)=>q.at(curve(t),.155*(2*t-1),d);
  piping(m,piece.upper,t=>along(t,1.68),boat ? 2.42 : 2.01,51,1.14);
  piping(m,boat ? piece.lace : piece.seam,t=>along(t,3.81),.68,60);
  if(boat) {
    const span=(t:number)=>.173+.654*t;
    panel(m,q,piece.upper,(s,t)=>[.687+.249*s,span(t)],1.94,true,8,46);
    for(let k=0;k<=12;k++) eyelet(m,q,.818,span(k/12),2.38,2.36,piece.brass);
    for(let i=0;i<6;i++) {
      const cord=Array.from({length:10},(_,k)=>{
        const t=k/9;
        return q.at(.818+.016*sin(PI*t),span((2*i+t)/12),1.87+2.51*sin(PI*t));
      });
      m.cord(cord,piece.accent,1.79,1.33,16);
    }
    return;
  }
  const bridge=(u:number,v:number)=>{
    const t=abs(2*v-1);
    return .562+.252*u-.231*t*t;
  };
  // Split the saddle around a narrow slot. The edge returns below
  // the bridge at the opening, where its shadow remains visible.
  const rail=(s:number,t:number)=>q.at(bridge(s,t),.397*(t-.5),4.94-.61*cos(t*2*PI));
  for(const [u0,u1,v0,v1] of [[0,.429,0,1],[.57,1,0,1],[.429,.57,0,.37],[.429,.57,.63,1]] as const) {
    m.grid(5,28,piece.accent,(s,t)=>rail(lerp(u0,u1,s),lerp(v0,v1,t)));
  }
  for(const f of [.027,.965]) piping(m,piece.seam,t=>rail(f,t),.468,40);
  for(const f of [.426,.571]) piping(m,piece.edge,t=>rail(f,lerp(.37,.63,t)),.61,11);
}

function brogue(m:Maker,q:Upper) {
  const span=(s:number)=>.537-.274*sin(PI*s)**.87-.33*s**3;
  panel(m,q,piece.upper,(s,t)=>[lerp(.001,span(abs(2*t-1)),s),.284*(2*t-1)],1.869,true,13,52);
  for(const side of [-1,1]) {
    piping(m,piece.accent,t=>q.at(span(t),side*.284*t,1.527),.667,42);
    for(let i=0;i<29;i++) {
      const t=(i+.559)/29;
      eyelet(m,q,span(t)-.049,side*.284*t,i%2 ? .85 : 1.42,2.17,0);
    }
    for(const offset of [.0,.091]) {
      panel(m,q,piece.upper,(s,t)=>[lerp(.03,.916,t),side*(.208+.027*s+offset-.023*sin(t*PI))],1.59);
    }
    for(let i=0;i<15;i++) {
      const t=i/15;
      eyelet(m,q,.069+.802*t,side*(.311-.023*sin(t*PI)),1.14,1.87,0);
    }
  }
}

function monk(m:Maker,q:Upper) {
  // Two leather tongues pass through separate brass frames. The
  // frame and pin follow the surface all the way around the corner.
  for(const a of [.613,.839]) {
    const band=(s:number,t:number,d:number)=>{
      const u=a+.172*(s-.5)-.227*t*t;
      return q.at(u,.206*t,d);
    };
    m.grid(7,40,piece.upper,(s,t)=>band(s,2*t-1,3.15));
    for(const side of [0,1]) piping(m,piece.seam,t=>band(side,2*t-1,3.31),.515,32);
    const power=(x:number)=>sign(x)*abs(x)**.318;
    const frame=Array.from({length:28},(_,i)=>{
      const angle=PI*i/14;
      return band(.5+.608*power(cos(angle)),.764+.137*power(sin(angle)),4.21);
    });
    m.cord(frame,piece.brass,1.302,1.349,42,true,8);
    m.grid(5,9,piece.accent,(u,v)=>band(.095+.81*u,.761+.236*v,4.87+1.69*sin(v*PI)));
    piping(m,piece.brass,t=>band(.5,.54+.247*t,5.84),.931,13);
    for(let i=0;i<3;i++) m.stud(band(.5,.324+.092*i,3.424),piece.inner,1.114,.715,1.186);
  }
}

export function dressShoe(m:Maker,p:Profile) {
  const q=quarter(m),id=m.last.id;
  if(id===19 || id===20) moccasin(m,q,id===20);
  if(id===22) monk(m,q);
  if(id===21) brogue(m,q);
  if(id===20 || id===21) fastening(m,q,p);
  panel(m,q,piece.upper,(s,t)=>[.029+(.48+.24*sin(PI*t))*s,.369+t*.262],1.436);
  piping(m,piece.seam,t=>q.at(.049,t,.31),.427,96);
}
