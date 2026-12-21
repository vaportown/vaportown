import { MathUtils } from "three";
import { type Drafting, frontAngle } from "./fitness-cut-draft";
import { accent, lining, pearl, gilt, silver, medallion } from "./fitness-costume-belt";
import type { Profile } from "./roster";

const {cos,sin,abs,min,max,PI}=Math;
const {smoothstep:smooth,lerp}=MathUtils;
const tau=2*PI;
const byCut=[0,.154,.241,.296,.206,.104,.158,.147,.177,.197,.155];
const shape=[0,.079,.154,.239,.324,.431];
type Hem={a:number;h:number;d:number;motion:number};

// Use several smaller yarns per tassel. A turned hem is a separate
// strip above the knots. Their free tips take more of the sheet motion.
function knots(d:Drafting,p:Profile,edge:(u:number)=>Hem) {
  const n=[0,56,28,36,37,46][p.fringe]!;
  const length=[.036,.067,.106][p.fringeLength]!;
  for(let i=0;i<n;i++) {
    const {a,h,d:offset,motion}=edge((i+.5)/n);
    const brush=p.fringe===2;
    const run=length*(.955+.056*cos(3.47*i));
    const wire=brush ? 4 : p.fringe===4 ? 2 : 1;
    for(let j=0;j<wire;j++) d.sheet(5,7,.01,run,(u,v)=>{
      const fall=brush ? smooth(v,.21,1) : v;
      const tie=brush ? (j-1.5)*.027*fall : p.fringe===4 ? .086*(2*j-1)*sin(PI*v) : 0;
      const radius=brush ? .00183+.0013*fall : p.fringe===4 ? .00123 : .00171;
      const tilt=.028*sin(7*a+1.9)*(v*v);
      return {a:a+tilt+tie+radius*cos(tau*u)/.153,h:h+.001-run*v,
        d:offset+.0016+radius*sin(tau*u)+.008*fall+.003*sin(11*a)*v,
        rim:1,metal:p.fringe===5 ? gilt : i%2 ? lining : accent,motion:motion+.29*v};
    },false);
    if(!brush && p.fringe!==1) for(const v of p.fringe===3 ? [.39,.69,.97] : [.994]) {
      const a0=a+.028*sin(7*a+1.9)*v*v;
      medallion(d,{a:a0,h:h+.001-run*v,d:offset+.003+.008*v+.003*sin(11*a)*v},
        p.fringe===4 ? .00374 : .00445,i%3 ? pearl : gilt,p.fringe===5 ? 1.53 : 1,motion+.29*v);
    }
    if(brush) medallion(d,{a,h:h-.009,d:offset+.0032},.00568,gilt,1.3,motion);
  }
  return length;
}

export function cape(d:Drafting,p:Profile) {
  const style=p.capelet;
  if(!style) return 1.49;
  const drop=shape[p.capeDrop] || byCut[style]!;
  const width=[1,.59,.787,1.25,1.56][p.capeSpread]!;
  const stiff=style>=6 && style<=9;
  const top=style===5 ? 1.528 : 1.487;
  let end=top;
  function panel(u:number,v:number,layer=0) {
    const angle=tau*u,a=frontAngle(angle);
    const side=abs(sin(a)),face=.5+.5*cos(a);
    const esc=style===2 || style===3;
    // The hand exits at the side. Lead each front hem diagonally
    // up to that point, retaining the greater length at the back.
    const slit=smooth(side,.68,1);
    const opening=style===5 ? 0 : slit*max(.009,drop-.154);
    const scallop=style===10 ? -.02*cos(13*a) : 0;
    const seam=style===3 ? .274*sin(a-.46) : style===2 ? .313*side : 0;
    const shoulder=1-.46*layer;
    const depth=max(.042,(drop*(1-seam)+scallop-opening)*shoulder);
    const high=top-.061*face+.016*side+.006*layer;
    const h=high-depth*v;
    const t=smooth(v,0,1);
    const folds=style===5 ? cos(52*a) : .8*cos(13*a+.718*v)+.21*sin(24*a-.437*v);
    const radius=style===5 ? .086*width :
      (.016+.062*side**4+.017*Number(esc))*width;
    const motion=.024+(stiff ? .31 : .954)*v;
    const depthOut=.009+.005*layer+v*radius+.006*layer*t;
    const relief=style===5 ? .012 : stiff ? .0022 : .0068;
    end=min(end,h);
    return {a:angle,h,d:depthOut+folds*t*relief,metal:layer ? accent : 0,
      tone:1-.089*t*(1-folds),rim:min(v,1-v)*depth,motion};
  }
  if(stiff && style!==9) {
    const n=style===8 ? 32 : style===6 ? 18 : 23;
    d.sheet(112,9,.91,.058,(u,v)=>{
      const q=panel(u,v*.424);
      return {...q,d:.007+.018*v,metal:accent,rim:.057*min(v,1-v)};
    });
    for(let i=0;i<n;i++) {
      const center=i/n,theta=tau*center;
      const reach=style===6 ? .116*abs(sin(theta))**5 : style===8 ? .053 : .086;
      const finish=style===7 ? gilt : style===6 ? i%3 ? silver : gilt : i%2 ? accent : 0;
      d.sheet(12,16,1.064/n,drop,(u,v)=>{
        const x=2*u-1;
        const cut=style===8 ? .58+.42*Math.sqrt(max(0,1-x*x)) : 1-.381*abs(x);
        const q=panel(center+.476*x/n,v*cut);
        const lift=reach*width*cut*v**1.437;
        return {...q,h:q.h+lift*(style===6 ? .95 : .89),
          d:q.d+lift+.007*(1-x*x)+.001*sin(4*PI*v),metal:finish,
          tone:1.092-.397*abs(x),motion:q.motion*(style===8 ? 2 : .678),
          rim:min(min(u,1-u)*1.064/n,(1-v)*drop)};
      });
    }
  } else {
    const layers=style===4 ? 2 : style===9 ? 3 : 1;
    for(let i=0;i<layers;i++) d.sheet(style===5 ? 312 : 144,max(12,Math.ceil(drop/.011)),1.02,drop,(u,v)=>{
      const q=panel(u,v,style===9 ? i*.56 : i);
      if(style===9) return {...q,metal:i%2 ? silver : gilt};
      return q;
    });
  }
  if(style===2) for(const [offset,depth,metal] of [[.631,.034,accent],[.754,.007,lining],[.812,.009,accent],
      [.903,.012,accent],[.98,.006,lining]] as const) {
    d.sheet(152,4,1.19,depth,(u,v)=>{
      const q=panel(u,offset+(v-.5)*depth/drop);
      return {...q,d:q.d+.0024,metal,rim:1};
    });
  }
  if(p.fringe) end-=knots(d,p,u=>panel(u,1));
  return max(.61,end);
}
