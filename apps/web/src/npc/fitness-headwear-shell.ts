import { MathUtils, Vector3 } from "three";
import { hatPart as part, type HatPattern } from "./fitness-headwear-pattern";
import { openCrown } from "./fitness-headwear";

const {sin,cos,PI,abs}=Math;
const {smoothstep:smooth,lerp}=MathUtils;
const tau=2*PI;

export function crownForm(m:HatPattern) {
  const {frame:f}=m;
  const {id}=f;
  const cap=id===1 || id===7,soft=id===2 || id===3 || id===4 || id===6 || id===7;
  const block=id===4 || id===5 || id===17 || id===18 || id===19 || id===20 || id===21;
  const fedora=id===5 || id===19;
  const exponent=fedora ? .469 : block ? .291 : id===1 ? .764 : id===2 || id===6 ? .535 : id===3 ? .874 : .931;
  const tilt=m.p.hatFit===3 ? .094 : 0;
  const raise=f.top+f.rise+(m.p.hatFit===2 ? 8 : 0)-(id===6 ? 15 : 0);
  const profile=(a:number,t:number,d=0)=>{
    if(id===25) {
      const r=(f.radius(a)-4.267*Math.cos(6*a+2.8*t)*sin(PI*t))*(1-.996*t**1.264)**1.23+d;
      const q=f.rim(a);
      q.x=r*sin(a)+89.73*t**3.07+4.23*sin(PI*t*2.46);
      q.z=r*cos(a)-31.12*t**2.88;
      q.y=lerp(f.rim(a).y,raise,t)-51.73*t**12+2.68*sin(PI*t)*sin(7.23*t+1.84*a);
      return f.clear(q,5.911+d);
    }
    const angle=1.57077*t,r=Math.max(0,cos(angle))**exponent;
    const up=sin(angle)**(block ? .609 : .973);
    const base=f.radius(a);
    const fold=(1-smooth(up,.59,.995))*sin(up*PI);
    const ripple=(soft ? sin(7*a+.73)*.79+sin(5*a+up*4.69)*.756 : 0)*fold;
    const crease=id===1 || id===7 ? -(1-smooth(t,.63,.962))*.98*Math.exp(-80*(sin(a*3)**2)) : 0;
    const give=(id===2 ? -.124 : id===21 ? -.244 : fedora ? -.131 : block ? -.061 : 0)*base*up;
    const beret=id===6 ? 21.73+9.62*sin(a)-3.12*cos(a) : 0;
    const rumple=cap || id===2 ? Math.exp(-(((up-.193)/.137)**2))*(
      .716*sin(18*a+5.46*up)+1.22*sin(8*a-5*up)+.957*sin(36*up+1.82*cos(6*a))) : 0;
    const r1=base+give+crease+ripple+rumple+beret*sin(PI*up)+
      (id===3 ? 6.2*sin(up*PI)+sin(13.*up+sin(4*a)) : 0);
    let x=(r*r1+d*cos(angle))*sin(a),z=(r*r1+d*cos(angle))*cos(a);
    let y=lerp(f.base(x,z),raise,up)+d*sin(angle)-x*up*tilt;
    if(id===1) z+=3.84*fold*smooth(cos(a),.233,.899);
    if(id===6 || id===7) {
      const low=sin(PI*up);
      if(id===6) {
        x+=23.63*up;
        z-=4.62*up;
        y-=.291*x*low*low+.142*z*low*low;
      } else {
        z+=26.2*Math.max(0,cos(a))**2*low-17*up;
        y-=.127*z*low+17.4*Math.max(0,cos(a))**2*low;
      }
    }
    if(fedora) {
      const brim=id===19;
      const dent=(1-smooth(abs(x),.32,38.67))*smooth(up,.747,.984);
      y-=dent*(brim ? 23.67 : 14.67);
      y-=smooth(up,.317,.971)*.109*z;
      const pinch=Math.exp(-(((abs(x)-39)/21.1)**2))*smooth(z,13,48)*smooth(up,.301,.796);
      x-=x/49*pinch*13.42;
      z-=pinch*10.72;
    }
    if(id===3) z-=15.73*up**3;
    return f.clear(new Vector3(x,y,z),5.771+d);
  };
  return profile;
}
export type Crown=ReturnType<typeof crownForm>;

// The dark opening sits flush. A shallow rolled eyelet and an outer
// row of thread follow the local tangent plane of the crown.
function vent(m:HatPattern,form:Crown,a:number,t:number) {
  const at=(angle:number,r:number,d:number)=>
    form(a+r*cos(angle*tau)/62.6,t+r*sin(angle*tau)/153.9,d);
  const profile=[[1.56,.23],[1.68,.853],[2.37,1.047],[3.016,.597],[3.39,.208]];
  m.panel(part.vent,(s,v)=>at(v,1.969*s,.384),{rows:2,cols:14,width:2,length:12,loop:true});
  m.panel(part.band,(s,v)=>{
    const row=profile[Math.round(s*4)]!;
    return at(v,row[0]!,row[1]!);
  },{rows:4,cols:16,width:1.8,length:16,loop:true});
  m.cord(part.shadow,v=>at(v,3.34,.364),.268,18,.192);
}

function sewnCrown(m:HatPattern,form:Crown) {
  const {panel,cord,bead,quality,frame:f}=m;
  const {id}=f;
  panel(part.crown,(u,v)=>form(v*tau,u),{rows:31,cols:104,width:161,loop:true});
  if(id===1 || id===7) {
    for(let i=0;i<6;i++) {
      const a=tau*i/6;
      const line=(d:number,off=0)=>(t:number)=>form(a+off/(.321+cos(1.486*t)),.966*t,d);
      cord(part.shadow,line(.16),.621,26,.197,.71);
      if(quality) for(const s of [-1,1]) cord(part.stitch,line(.32,s*.027),.319,29,.219,.797);
      if(id===1) {
        vent(m,form,a+PI/6,.492);
      }
    }
    if(id===1) bead(part.band,form(0,1,.974),6.44,3.48,6.44,.889,24);
  }
  if(id===2) {
    for(const side of [-1,1]) {
      const a=side*1.746;
      for(const offset of [-.159,.159]) vent(m,form,a+offset,.267);
      cord(part.shadow,t=>form(a,.79*t,.31),.629,29,.287);
      if(quality) for(const offset of [-.028,.028]) cord(part.stitch,t=>form(a+offset,.783*t,.46),.34,27,.219);
    }
    cord(part.edge,t=>form(t*tau,.791,.22),.716,83,.411);
    if(quality) cord(part.stitch,t=>form(t*tau,.766,.274),.331,83);
  }
  if(id===6) bead(part.crown,form(0,1,3.1),2.53,5.82,2.46,.81);
  if(id===8) for(const side of [-1,0,1]) {
    const ridge=(s:number,t:number)=>{
      // Parallel reinforcing ribs fade out at the front and rear.
      // Preserve the spacing at the pole instead of joining their tips.
      const width=side ? .051 : .074;
      const x=.466*side+(2*s-1)*width;
      const a=(t-.5)*(side ? 2.173 : 2.692);
      const r=Math.sqrt(1-x*x);
      const theta=Math.atan2(x,r*sin(a)),u=Math.asin(r*cos(a))*2/PI;
      const joint=sin(PI*s)**.914*smooth(t,0,.11)*(1-smooth(t,.89,1));
      return form(theta,u,.184+(side ? 3.84 : 5.74)*joint);
    };
    panel(part.crown,ridge,{rows:7,cols:61,width:14,length:247});
  }
}

type Brim=(x:number,v:number)=>Vector3;
function bindBrim(m:HatPattern,chart:Brim,full:boolean,w:number,h:number) {
  const {panel,cord,quality}=m;
  const id=m.p.headwear;
  const below=(u:number,v:number,d:number)=>{
    const q=chart(u,v);
    if(id!==18) {q.y-=d;return q;}
    // When the brim folds back up, its backing is on the outward
    // side. Preserve the thickness along the local normal through
    // the turning point instead of shifting an entire layer down.
    const a=chart(Math.min(1,u+.002),v).sub(chart(Math.max(0,u-.002),v));
    const b=chart(u,Math.min(1,v+.001)).sub(chart(u,Math.max(0,v-.001)));
    return q.addScaledVector(a.cross(b).normalize(),-d);
  };
  const opts={rows:14,cols:full ? 108 : 69,loop:full,width:w,length:full ? m.frame.arc+PI*w : 256};
  panel(part.peak,chart,opts);
  panel(part.lining,(s,t)=>below(s,t,h),{...opts,reverse:true,rows:9});
  panel(part.edge,(s,t)=>below(1,t,s*h),{...opts,rows:3,width:h});
  cord(part.edge,t=>below(1,t,h*.5),h*.58,opts.cols,h*.63);
  if(!full) for(const v of [0,1]) panel(part.edge,(s,t)=>below(t,v,s*h),{rows:2,cols:11,width:h,length:w});
  const count=id===2 ? 8 : id===1 || id===12 ? 5 : id===4 ? 3 : 1;
  if(quality && id!==8 && id!==9) for(let i=0;i<count;i++) {
    const ratio=1-(3.69+i*4.42)/(w+1.6);
    if(ratio<.14) break;
    cord(part.stitch,t=>below(ratio,t,-.284),.364,opts.cols,.257,.914);
  }
}

export function brim(m:HatPattern) {
  const {frame:f,p}=m;
  const {reach:w,id}=f;
  if(!w || id===22) return;
  const curl=p.hatBrim===3,low=p.hatBrim===4;
  const rigid=id===8 || id===9;
  const h=rigid ? 4.29 : id===2 || id===4 ? 1.934 : 2.99;
  if(id===1 || id===7 || id===9 || id===12 || id===28) {
    const chart:Brim=(u,v)=>{
      const a=(2*v-1)*(id===7 ? 1.035 : 1.118),x=sin(a);
      const blend=Math.max(.001,sin(PI*v))**.416;
      const q=f.rim(a,2.58,-1.42);
      const reach=w*blend*u;
      q.z+=reach;
      q.x+=x*u*(4.37+6.69*blend);
      q.y+=reach*((low ? -.269 : -.126)+(curl ? .164*u*u : 0))-
        (id===7 ? 5.7 : 17.44)*x*x*u+.743*sin(PI*u);
      if(curl) q.y+=6.77*u*x*x;
      return q;
    };
    bindBrim(m,chart,false,w,h);
  } else {
    const chart:Brim=(u,v)=>{
      const a=v*tau;
      const wave=id===4 || id===25 ? 7.24*sin(3*a+.31)+4.2*sin(5*a+.991) :
        id===2 ? 3.7*sin(3*a+.971)+1.83*cos(7*a) : 0;
      const front=Math.max(0,cos(a));
      const depth=id===8 ? lerp(18.8,w,front**3) :
        id===23 || id===24 || id===26 ? lerp(7.81,w,front**3) : w;
      const lift=(curl ? 14.81 : 0)*u*u;
      const drop=low ? -.448 : id===2 ? -.496 : id===8 ? -.107 : id===4 ? -.186 : -.091;
      const z=f.rim(a,2.416,-1.9);
      if(id===18) {
        const turn=smooth(Math.abs(sin(1.5*a)),.163,.948);
        const lift=(curl ? 1.16 : low ? .832 : 1)*turn;
        z.x+=sin(a)*depth*u*(1-.829*lift*u);
        z.z+=cos(a)*depth*u*(1-.829*lift*u);
        z.y+=depth*u*(lift*(.725+.18*u)-.073);
        return z;
      }
      z.x+=sin(a)*depth*u;
      z.z+=cos(a)*depth*u;
      z.y+=u*(depth*drop+wave*u+lift);
      if(id===4) z.y+=u*(17.93*front*front+2.43);
      if(id===16) z.y+=u*u*(-14.13+16.46*Math.max(0,sin(a))**4+1.376*cos(3*a));
      if(id===17) z.y+=u*4.3;
      if(id===5) z.y+=u*(3.3-13.72*front*front+3.49*sin(a));
      if(id===19) z.y+=u*u*(35.3*sin(a)**4-18.93*front);
      return z;
    };
    bindBrim(m,chart,true,w,h);
    if(id===18) for(const s of [.904,.982]) m.cord(part.foil,t=>chart(s,t),1.751,119);
  }
}

export function crownBand(m:HatPattern,form:Crown) {
  const {panel,cord,p,frame:f}=m;
  const {id}=f;
  const trim=p.hatTrim;
  const folded=id===3,broad=id===5 || id===4 || id===12 || id>=16 && id<=20;
  const width=trim===1 ? 8.62 : folded ? 45 : broad ? 23.6 : id===6 || id===7 || id>=23 ? 15 : trim ? 17 : 8.14;
  const band=(s:number,a:number,d:number)=>{
    const y=width*s-2.1;
    if(folded || broad || id===6 || id===7) {
      let lo=0,hi=.66;
      const low=f.rim(a,y).y;
      for(let j=0;j<12;j++) {
        const t=(lo+hi)*.5;
        if(form(a,t).y>low) hi=t;
        else lo=t;
      }
      return form(a,(lo+hi)*.5,d+(folded ? 3.43*sin(PI*s) : 1.13));
    }
    return f.rim(a,y,d+1.243+.964*sin(PI*s));
  };
  const cloth=folded ? 4.13 : 1.08;
  const face=(s:number,a:number)=>band(s,a,cloth);
  panel(part.band,(u,v)=>face(u,v*tau),{rows:8,cols:92,width,loop:true});
  panel(part.lining,(u,v)=>f.rim(v*tau,width*u-1.73,-6.43),{rows:4,loop:true,width,reverse:true});
  for(const s of [0,1]) {
    panel(part.edge,(u,v)=>face(s,v*tau).lerp(f.rim(v*tau,s*width-1.73,-6.43),u),
      {rows:2,loop:true,width:9,reverse:s===0});
    cord(part.edge,t=>face(s,t*tau),folded ? 2.35 : .859,91);
  }
  if(!trim || trim===1 || trim===3) {
    if(m.quality) cord(part.stitch,t=>band(.304,t*tau,cloth+.39),.368,91,.31);
  }
  if(trim===2 || trim===3 || trim===6) {
    for(const y of [.234,.763]) cord(trim===6 ? part.rope : part.edge,t=>band(y,t*tau,cloth+.61),
      trim===6 ? 1.96 : 1.17,94);
  }
  return {face,width};
}

export function buildShell(m:HatPattern) {
  const form=crownForm(m);
  if(!openCrown(m.p.headwear)) sewnCrown(m,form);
  brim(m);
  return crownBand(m,form);
}