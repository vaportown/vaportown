import { MathUtils, Vector3 } from "three";
import { hatPart as part, type HatPattern } from "./fitness-headwear-pattern";
import { crownForm } from "./fitness-headwear-shell";

const {sin,cos,abs,PI}=Math;
const {smoothstep:smooth,lerp}=MathUtils;
const tau=2*PI;
type Band={width:number;face:(s:number,a:number)=>Vector3};

function circlet(m:HatPattern,band:Band) {
  const {cord,panel,bead,frame:f}=m;
  const crown=f.id===11;
  const contour=(a:number)=>.5+.5*cos((crown ? 8 : 12)*a);
  if(crown) {
    const arch=(u:number,v:number,h:number)=>{
      const a=tau*v,high=contour(a);
      const y=band.width-1.6+u*(7.32+25.74*high**2+12.29*Math.max(0,cos(a))**8);
      return f.rim(a,y,.313+2.51*u+1.15*sin(PI*u)+h);
    };
    panel(part.crown,(u,v)=>arch(u,v,1.23),{rows:6,cols:160,loop:true,width:36});
    panel(part.lining,(u,v)=>arch(u,v,-1.2),{rows:5,cols:160,loop:true,width:36,reverse:true});
    cord(part.foil,t=>arch(1,t,0),1.563,160);
    cord(part.edge,t=>arch(.542,t,1.22),1.132,160);
    for(let i=0;i<8;i++) {
      const q=arch(1,i/8,0);
      bead(part.stud,q,3.734);
      bead(part.jewel,arch(.676,i/8,1.736),3.94,6.86,4.014,.97,8);
    }
  } else {
    for(const side of [-1,1]) cord(part.foil,t=>{
      const a=tau*t;
      const h=.5+.5*side*sin(12*a);
      return f.rim(a,band.width-2.8+10.14*h+7.7*Math.max(0,cos(a))**8,
        .366+1.41*side*cos(12*a));
    },1.159,194);
  }
}

// Cross two folded lengths through a gathered keeper. The compressed
// lower edges and the overlap stay inside a common knot.
function tieKnot(m:HatPattern,c:Vector3,scale:number) {
  m.bead(part.crown,c,14.42*scale,13.91*scale,14.017*scale,.84);
  for(const sign of [-1,1]) {
    const band=(s:number,t:number)=>{
      const a=tau*t;
      const cross=(s-.5)*13.72;
      const fold=.84*sin(3.82*PI*s+1.274*cos(a));
      const r=14.48+fold-.482*abs(cross);
      const x=r*cos(a);
      const y=.39*sign*x+cross+1.37*sign;
      return c.clone().addScaledVector(new Vector3(x,y,(r+1.78*sign)*sin(a)),scale);
    };
    m.panel(sign>0 ? part.crown : part.band,band,{rows:10,cols:27,loop:true,width:12.81,length:87.1});
    m.cord(part.edge,t=>band(.989,t),.77,28);
  }
}

// The two cloth ends leave the knot behind the ear. Their sewn tips
// have independent lengths. Head pitch and wind act at display time.
function scarf(m:HatPattern,band:Band) {
  const {frame:f,cord,bead,panel}=m;
  const a=PI+.413;
  const at=(s:number,angle:number,d:number)=>{
    const knot=cos(angle-a);
    const y=band.width*.641+s*(23.16-11.4*knot**8)+8.12*sin(angle-.55)-7.46*knot**6;
    return f.clear(f.rim(angle,y,d+3.724*sin(s*PI)+.831*sin(3*PI*s+1.463*angle)),4.69);
  };
  panel(part.crown,(s,t)=>at(s,t*tau,1.337),{rows:8,cols:82,width:21,loop:true});
  cord(part.edge,t=>at(1,t*tau,1.641),.842,91);
  const q=at(.434,a,14.913);
  tieKnot(m,q,.984);
  for(const side of [-1,1]) {
    const chart=(s:number,t:number)=>{
      const height=55.41+6.11*side;
      const width=13.8+24.26*sin(PI*s)**.818;
      const bend=.37*side+.749*sin(3.02*s+side);
      const x=side*(3.73+18.6*s)+width*(t-.5)*cos(bend);
      const y=-(height+side*(t-.5)*17.29)*s;
      const z=-5.4-34.21*Math.sin(2.32*s)-width*(t-.5)*sin(bend)-4.06*sin(tau*t+2.41*s);
      return q.clone().add(new Vector3(x,y,z));
    };
    panel(part.tail,chart,{rows:15,cols:12,width:86,length:34});
  }
}

// A wrapped crown uses overlapping sloping courses. The crossing
// changes direction on opposite sides of the forehead, leaving the
// folded edges and their shadows visible against the layer beneath.
function wrap(m:HatPattern) {
  const {panel,cord,frame:f,quality}=m;
  const form=crownForm(m),high=f.id===15;
  const count=high ? 7 : 6;
  for(let i=0;i<count;i++) {
    const side=i%2 ? 1 : -1,level=i/count;
    const loop=(s:number,a:number,d:number)=>{
      const crossing=.63*side*cos(a*.5)**2*sin(a+.364)+.217*cos(2*a+i*.42)+.191*sin(a+.27);
      const lift=high ? .036*sin(a-.89) : .042*crossing;
      const t=.041+level*(high ? .478 : .543)+s*.156+lift+
        (high ? .04*level*cos(2*a) : .083*crossing);
      const fold=sin(PI*s);
      const swell=9.34+5.64*fold+.856*sin(s*4*PI+.74*cos(a)+i)+
        1.81*level+.847*cos(3*a+i*.47);
      const r=swell+2.93*crossing+d-3.47*s;
      const q=form(a,Math.max(.006,t),0);
      q.x+=sin(a)*r;
      q.z+=cos(a)*r;
      return q;
    };
    const role=i===count-1 || i===1 && high ? part.band : part.crown;
    panel(role,(s,t)=>loop(s,t*tau,0),{rows:10,cols:92,width:27,loop:true,shade:1-.037*(i%3)});
    cord(part.edge,t=>loop(.003,t*tau,.289),.812,93);
    if(quality && !(i%2)) cord(part.stitch,t=>loop(.098,t*tau,.464),.312,93);
  }
  if(!high) {
    for(const i of [0,1]) {
      const crown=(u:number,v:number)=>{
        const a=tau*v;
        const t=.591+.107*i+.174*u+.025*cos(2*a+i);
        const edge=i ? 1-smooth(u,.438,1) : 1;
        return form(a,t,edge*(2.54+2.31*sin(PI*u)+.439*cos(5*a)));
      };
      panel(part.crown,crown,{rows:8,cols:74,loop:true,width:26});
      cord(part.edge,t=>crown(0,t),.757,62);
    }
    return;
  }
  // One end folds into a pleated fan above the wrapped base.
  const side=-.924;
  const center=form(side,.582,11.8);
  const fan=(s:number,t:number,d:number)=>{
    const a=lerp(-1.31,1.439,t);
    const reach=s*(45.63+8.64*cos(a*2.1+.451)+7.71*sin(a));
    const pleat=sin(8*tau*t+.817*s);
    const x=sin(a)*reach+4.1*t;
    const y=cos(a)*reach+5.67*s*pleat;
    const z=9.17+16.2*s+7.73*s*pleat+d;
    return center.clone().add(new Vector3(cos(side)*x+sin(side)*z,y,-sin(side)*x+cos(side)*z));
  };
  panel(part.crown,(s,t)=>fan(s,t,0),{rows:13,cols:93,length:127,width:61});
  panel(part.band,(s,t)=>fan(s,t,-3.14),{rows:13,cols:93,length:127,width:61,reverse:true});
  cord(part.edge,t=>fan(1,t,-1.431),1.727,93);
  const knot=fan(.11,.5,1.71);
  tieKnot(m,knot,1.21);
}

export function wrappedHat(m:HatPattern,b:Band) {
  const id=m.p.headwear;
  if(id===10 || id===11) circlet(m,b);
  if(id===13) scarf(m,b);
  if(id===14 || id===15) wrap(m);
}