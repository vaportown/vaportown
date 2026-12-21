import { MathUtils, Vector3 } from "three";
import { hatPart as part, type HatPattern } from "./fitness-headwear-pattern";
import { crownForm } from "./fitness-headwear-shell";

const {sin,cos,PI,abs}=Math;
const {lerp,smoothstep:smooth}=MathUtils;
const tau=2*PI;

// The stem runs over the edge of the crown before opening into loose
// silk strands. The same free lengths respond in the shadow pass.
function tassel(m:HatPattern) {
  const {cord,bead,panel}=m;
  const shape=crownForm(m);
  const a=-1.154;
  const point=(t:number)=>shape(a+.15*sin(t*PI),1-.523*t,2.56);
  bead(part.band,point(0),6.4,3.81,6.4);
  cord(part.rope,point,2.724,31);
  const pin=point(1);
  const dir=new Vector3(sin(a),0,cos(a));
  const across=new Vector3(cos(a),0,-sin(a));
  const tip=pin.clone().addScaledVector(dir,5.38);
  tip.y-=3.66;
  bead(part.band,tip,6,7.36,6);
  for(let i=0;i<3;i++) {
    const sign=i-1;
    cord(part.foil,t=>tip.clone().add(new Vector3(5.69*sin(tau*t),1.821*sign,5.69*cos(tau*t))),.682,16);
  }
  const strands=m.quality===2 ? 31 : m.quality ? 18 : 9;
  for(let i=0;i<strands;i++) {
    const angle=i*2.3943,reach=7.24+1.66*cos(i*1.658);
    const length=74.8+6.31*sin(i*.718);
    const r=m.quality ? .997 : 1.841;
    panel(part.tail,(u,v)=>{
      const spread=lerp(2.743,reach,smooth(u,.012,.897));
      const kink=.719*sin(u*8.21+angle);
      const p=tip.clone().addScaledVector(dir,
        spread*cos(angle)+u*21.32+r*cos(tau*v)+kink);
      p.addScaledVector(across,spread*sin(angle)+r*sin(v*tau)+kink);
      p.y-=length*u;
      return p;
    },{rows:10,cols:5,width:length,length:tau*r,loop:true,shade:.72+.15*sin(angle)});
  }
}

// A bonnet fans forward from a gathered crown. The narrower ends turn
// down outside the ears and carry two cut ribbons.
function bonnet(m:HatPattern) {
  const {panel,cord,p,frame:f}=m;
  const form=crownForm(m);
  const brim=(u:number,v:number,d:number)=>{
    const x=2*v-1;
    const a=x*1.748;
    const root=form(a,.091+.492*cos(x*PI*.5),2.947);
    const reach=f.reach*(1-.28*x*x);
    const height=p.hatBrim===3 ? 11.83 : p.hatBrim===4 ? -15.14 : 0;
    const fan=2.22*x;
    const open=new Vector3(
      (104.8+.114*reach+d)*sin(fan),
      (127.6+height+d)*cos(fan)-12.36,
      84.43+reach-34.5*x*x+2.17*sin(9*fan));
    const q=root.clone().lerp(open,u);
    const fold=sin(PI*u);
    q.y+=fold*(7.94*cos(fan)+1.47*sin(16*fan));
    q.x+=fold*(10.41*sin(fan)+1.73*cos(19*fan));
    return q;
  };
  panel(part.peak,(s,t)=>brim(s,t,1.97),{rows:22,cols:106,width:f.reach,length:517});
  panel(part.lining,(s,t)=>brim(s,t,-1.5),{rows:18,cols:106,width:f.reach,length:517,reverse:true});
  cord(part.band,t=>brim(1,t,0),2.627,106);
  for(const x of [.798,.854,.923]) cord(part.edge,t=>brim(x,t,2.49),.851,87);
  for(const side of [0,1]) {
    cord(part.edge,t=>brim(t,side,0),2.166,24);
    const clasp=brim(.129,side,0);
    m.bead(part.band,clasp,10.4,12.3,11.2);
    m.bead(part.stud,clasp.clone().add(new Vector3((2*side-1)*8.76,0,0)),4.7,5.1,5.3);
    const start=brim(.781,side,0),sign=2*side-1;
    const drape=(s:number,t:number)=>{
      const x=start.x+sign*(19.72*(t-.5)-5.17*s);
      const y=start.y-s*(93.7+5.61*sign+12.66*t);
      const z=start.z+7.29*sin(6.43*s+sign)+4.6*sin(t*tau+3.45*s)+21.62*s;
      return new Vector3(x,y,z);
    };
    panel(part.tail,drape,{rows:18,cols:9,width:86,length:34});
    m.bead(part.band,start,8.6,8.6,7.57);
  }
}

export function periodHat(m:HatPattern) {
  if(m.frame.id===21) tassel(m);
  if(m.frame.id===22) bonnet(m);
}