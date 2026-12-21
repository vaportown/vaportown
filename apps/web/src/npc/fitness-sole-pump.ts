import { MathUtils, Vector3 } from "three";
import { piece, type Maker } from "./fitness-sole-pattern";
import { piping } from "./fitness-sole-quarter";

const {PI,sin,cos,abs}=Math;
const {lerp,smoothstep:smooth}=MathUtils;
const tau=2*PI;

// Both low and raised cuts follow the same opening above the toe
// joints. The arch displacement is applied once by the shared last.
function pumpSurface(last:Maker["last"]) {
  const {id,pointed,flat,bed,mid,back,toe}=last;
  const sling=id===30 || id===33;
  const bow=id===34;
  const reach=pointed ? 151 : bow ? 145 : 148;
  const quarter=sling ? .329 : .5;
  function surface(u:number,v:number,d=0) {
    const foot=last.edge(v*quarter,1.64);
    const w=foot.z;
    const t=(w-back)/(toe-back);
    const front=smooth(w,91,203);
    const heel=1-smooth(w,-11,27);
    const flank=foot.x-mid(w);
    const z=lerp(back+8,reach,t);
    const seat=lerp(w,z,lerp(u,smooth(u,.187,1),front));
    const shrink=1-(.19+.072*front)*u;
    const x=mid(seat)+flank*shrink;
    const y=lerp(32.1,flat ? 59 : 64,heel)+
      smooth(t,.634,.984)*(flat ? 13.81 : 17.23)+(pointed ? -.08 : .03)*flank;
    const lift=lerp(u,.427*smooth(u,0,.528)+.573*u,front);
    const base=bed(foot.x,w)+.31;
    const height=lerp(base,y,lift)+1.11*sin(u*PI);
    const side=Math.sin(quarter*v*tau);
    return foot.set(x+d*side,height+d*.871*front,seat+d*(.92-lift)*cos(quarter*v*tau));
  }
  return {surface,quarter,sling,bow};
}

// Trace the inside of the rolled edge on the graded last before adding
// the heel. A slingback has a bare rear heel, so only seat the
// lower pad below the strap. The exposed ankle remains at full girth.
export function pumpOpening(last:Maker["last"]) {
  const {surface,quarter}=pumpSurface(last);
  return Array.from({length:95},(_,i)=>{
    const v=(i/94-.5)/quarter;
    const p=surface(1,v);
    if(Math.abs(v)>1) p.y=lerp(p.y,22.7,smooth(Math.abs(v),1,1.32));
    return last.grade(p);
  });
}

export function pump(m:Maker) {
  const {last}=m;
  const {id,back}=last;
  const {surface,quarter,sling,bow}=pumpSurface(last);
  const cap=id===33 || bow;
  const layers=(s:number,t:number)=>surface(s,2*t-1);
  m.grid(18,94,piece.upper,layers,{loop:!sling,reverse:true});
  const across=(u:number,v:number)=>surface(u,2*v-1);
  const rolled=[[-.044,0],[.064,1.14],[-1.13,2.08],[-3.082,1.68],
    [-4.74,.44],[-7.72,-1.34],[-10.77,-2.97],[-16,-6.14]];
  m.grid(rolled.length-1,94,piece.edge,(s,t)=>{
    const p=across(1,t),f=quarter*(2*t-1)*tau;
    const [inset,rise]=rolled[Math.round(s*(rolled.length-1))]!;
    return p.add(new Vector3(inset!*sin(f),rise!,inset!*cos(f)));
  },{loop:!sling});
  if(cap) {
    m.grid(11,42,piece.accent,(u,v)=>surface(.714*u,(2*v-1)*.153/quarter,1.42));
    piping(m,piece.edge,t=>surface(.704,(2*t-1)*.153/quarter,1.648),.833,42);
  }
  if(sling) {
    const start=surface(.73,1),stop=surface(.73,-1);
    const heelBand=(s:number,t:number,d:number)=>{
      const a=PI*t;
      const x=lerp(stop.x,start.x,.5+.5*cos(a));
      const side=sin(a);
      const z=lerp(start.z,back+(last.sex ? 11.43 : 9.61),side)-side*d;
      const h=lerp(29.8,47.22,side)+(s-.5)*14.91;
      return new Vector3(x+cos(a)*(6.18*side+d),h,z);
    };
    m.grid(5,44,piece.upper,(s,t)=>heelBand(s,t,2.74),{uv:[15,188]});
    m.grid(5,44,piece.lining,(s,t)=>heelBand(s,t,-.69),{reverse:true});
    for(const side of [0,1]) {
      m.grid(2,44,piece.edge,(s,t)=>heelBand(side,t,lerp(-.69,2.74,s)));
      piping(m,piece.seam,t=>heelBand(lerp(.144,.856,side),t,2.86),.317,43);
      m.stud(heelBand(.5,side,3.05),piece.brass,1.34,3.57,3.56);
    }
  }
  if(bow) {
    const center=surface(.843,0,2.88);
    for(const side of [-1,1]) {
      const path=Array.from({length:16},(_,i)=>{
        const a=tau*i/15;
        return center.clone().add(new Vector3(side*(1.9+10.75*(1-cos(a))),.86+sin(a),6.28*sin(a)-.63));
      });
      m.cord(path,piece.accent,2.47,1.21,29,false,8);
      const end=center.clone().add(new Vector3(12*side,.43,13.11));
      m.cord([center,center.clone().lerp(end,.43).add(new Vector3(0,3,0)),end],piece.accent,2.911,.83,14);
    }
    m.stud(center,piece.accent,4.33,3.81,3.4);
  }
  if(id===27 || id===28 || id===29) {
    panelPiping(m,t=>surface(.946,2*t-1,.719));
  }
}

function panelPiping(m:Maker,at:(s:number)=>Vector3) {
  piping(m,piece.accent,at,.877,92);
  piping(m,piece.seam,t=>at(t).add(new Vector3(0,-1.64,0)),.353,92);
}
