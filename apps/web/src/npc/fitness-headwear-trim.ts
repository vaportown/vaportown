import { Vector3 } from "three";
import { hatPart as part, type HatPattern } from "./fitness-headwear-pattern";

const {sin,cos,PI}=Math,tau=2*PI;
type Band={width:number;face:(s:number,a:number)=>Vector3};

function knot(m:HatPattern,b:Band,a:number) {
  const {panel,cord}=m;
  const origin=b.face(.54,a);
  const out=new Vector3(sin(a),0,cos(a));
  const side=new Vector3(cos(a),0,-sin(a));
  const at=(x:number,y:number,z:number)=>{
    const v=origin.clone().addScaledVector(side,x).addScaledVector(out,z);
    v.y+=y;
    return v;
  };
  for(const sign of [-1,1]) {
    // The loop turns back through itself behind a narrow keeper.
    const bow=(u:number,t:number)=>{
      const span=Math.pow(Math.max(0,sin(t*PI)),.777);
      const x=sign*(3+(24.2+2.12*sign)*span);
      const y=(sign*2.14-1.07)*span+(u-.5)*(9.83+12.9*span)+.85*sin(PI*t);
      const z=4.34+3.83*sin(t*tau)+.913*sin(tau*u+1.44*t)-4.18*span*span;
      return at(x,y,z);
    };
    panel(part.band,bow,{rows:7,cols:29,width:17,length:62});
    for(const edge of [0,1]) cord(part.edge,t=>bow(edge,t),.644,26);
    const fold=(u:number,t:number)=>at(sign*(6+t*(12+13.4*u)),
      1.72-(6.46+u*4.7+2.34*sign)*t+3.96*u,
      3.48+2.86*sin(7.31*t+sign)-1.74*sin(PI*u)-1.77*t*t);
    panel(part.band,fold,{rows:5,cols:19,width:18,length:48,shade:.91});
    cord(part.edge,t=>fold(t,1),.491,11);
  }
  panel(part.edge,(u,v)=>at(10.3*(u-.5),8.14*sin(tau*v),5.14+4.7*cos(tau*v)-1.33*sin(PI*u)),
    {rows:6,cols:21,width:10.3,length:42,loop:true});
}

function jewel(m:HatPattern,b:Band,a:number,size:number,stamp=false) {
  const {cord,panel,bead,quality}=m;
  const center=b.face(.5,a);
  const out=new Vector3(sin(a),0,cos(a));
  center.addScaledVector(out,2.17);
  const left=new Vector3(cos(a),0,-sin(a));
  const form=(t:number,r:number,d:number)=>{
    const v=center.clone().addScaledVector(out,d).addScaledVector(left,r*cos(tau*t));
    v.y+=1.188*r*sin(tau*t);
    return v;
  };
  const n=stamp ? 32 : 14;
  panel(part.stud,(u,v)=>form(v,size*(1-u),.856+1.21*u),{rows:3,cols:n,width:size,length:tau*size,loop:true});
  cord(part.stud,t=>form(t,size,.819),.42+.095*size,n);
  if(quality || stamp) cord(part.stud,t=>form(t,size*.721,1.64),.41+.055*size,n);
  panel(part.jewel,(u,v)=>form(v,.68*size*(1-u**2),1.112+.417*size*sin(u*PI*.5)),
    {rows:4,cols:stamp ? 12 : 7,width:size,length:tau*size*.68,loop:true});
  if(stamp && quality) for(let i=0;i<14;i++)
    bead(part.stud,form(i/14,size*.904,2.27),1.117,1.13,1.147,.927,8);
}

export function trimHat(m:HatPattern,b:Band) {
  const {hatTrim:trim,headwear:id}=m.p;
  const ribbon=trim===4 || !trim && (id===4 || id===16 || id===22);
  const brooch=trim===5 || !trim && (id===6 || id===14 || id===19 || id===20 || id===25);
  const gems=trim===7 || !trim && (id===10 || id===11);
  if(ribbon) knot(m,b,-1.218);
  if(brooch) jewel(m,b,id===14 ? .008 : -.897,9.47,true);
  if(gems) for(let i=0;i<16;i++) jewel(m,b,i*tau/16,i===0 ? 8.19 : i%2 ? 2.9 : 4.611);
}