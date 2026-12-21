import { MathUtils, Vector3 } from "three";
import { hatProfile } from "./fitness-headwear";
import { rollFrame } from "./fitness-headwear-style";
import { hatPart as part, type HatPattern } from "./fitness-headwear-pattern";

const {sin,cos,PI}=Math;
const {lerp}=MathUtils;
const tau=2*PI;

// A rolled gold hoop carries alternate long and short rays. Each
// ray is a pressed diamond in section with a raised centre ridge.
// A second ring inside the first supports the roots of the spokes.
function halo(m:HatPattern,petals:boolean) {
  const {panel,cord,bead,frame:f,quality,p}=m;
  const [w,h]=hatProfile(p);
  const y=p.hatFit===1 ? -6.4 : p.hatFit===2 ? 9 : 0;
  const ring=(a:number,r:number,t=0,d=0)=>{
    const x=w*(r*sin(a)+t*cos(a));
    const height=h*(r*cos(a)-t*sin(a))*(cos(a)<0 ? .877 : 1);
    return new Vector3(x,y+height+(p.hatFit===3 ? .132*x : 0),
      -123+d+(p.hatFit===4 ? -.268 : .033)*height);
  };
  for(const r of [123,136]) cord(part.foil,u=>ring(u*tau,r),r===136 ? 2.36 : 1.37,129);
  for(const side of [-1,1]) {
    // Two curved temple arms transfer the hoop's weight to the band.
    const start=f.rim(side*2.087,6,2),end=ring(side*1.71,134);
    const stay=(t:number)=>{
      const v=start.clone().lerp(end,t);
      v.x+=side*21.3*sin(t*PI);
      return v;
    };
    cord(part.crown,stay,3.41,24);
    bead(part.stud,start,4.96);
    bead(part.jewel,end,4.37);
  }
  const n=petals ? 12 : 14,step=PI/(n*1.681);
  for(let i=-n;i<=n;i++) {
    const a=i*step,long=i%2===0;
    const tip=long ? petals ? 185 : 195 : petals ? 173 : 166;
    const base=long ? 113.7 : 120.4;
    const width=long ? petals ? 13.63 : 6.95 : petals ? 11.38 : 5.21;
    const form=(s:number,t:number)=>{
      const r=lerp(base,tip,s);
      const wave=petals ? (.184+.843*sin(PI*s)**.681)*(1-.17*s) :
        .039+(s<.234 ? .28+.72*s/.234 : (1-s)/.766);
      const flank=width*wave*sin(t*tau);
      const crest=(petals ? -2.71*wave+2.6*(flank/width)**2 : .39*wave)*cos(t*tau);
      const back=petals ? 6.21*sin(PI*s) : 1.87*sin(PI*s);
      const relief=petals ? 1.1*cos(t*tau) : 2.64*wave*cos(t*tau);
      return ring(a,r,flank,back+crest+relief);
    };
    panel(part.crown,form,{rows:petals ? 14 : 8,cols:petals ? 13 : 4,
      width:tip-base,length:width*2.35,loop:true,shade:long ? 1 : .811});
    if(quality || long) cord(part.foil,u=>form(.064+.824*u,0),petals ? .647 : .412,13);
    bead(long ? part.jewel : part.stud,ring(a,130,0,3.5),long ? 3.42 : 2.27);
  }
  for(let i=0;i<17;i++) {
    const a=lerp(PI*.611,PI*1.389,i/16);
    cord(part.crown,s=>ring(a,123+13*s,3.53*sin(PI*s)),1.08,6);
  }
}

// Cup each petal along its centre vein and curl the tip. The shorter
// inner whorl alternates with the outer row, so the head is readable
// in a rear three-quarter view as well as straight on.
function rosette(m:HatPattern,c:Vector3,n:Vector3,r:number,seed:number,large:boolean) {
  const {panel,bead,cord,quality}=m;
  const left=new Vector3(n.z,0,-n.x).normalize();
  const up=new Vector3().crossVectors(n,left);
  const at=(x:number,y:number,z:number)=>
    c.clone().addScaledVector(left,x).addScaledVector(up,y).addScaledVector(n,z);
  const petals=large ? 8 : 7;
  for(const k of quality || large ? [0,1] : [0]) {
    const length=r*(k ? .742 : 1);
    for(let j=0;j<petals;j++) {
      const a=(j+.5*k)*tau/petals+seed+.094*sin(3.31*j+seed);
      const size=length*(.948+.057*cos(j*2.47+3*seed));
      const form=(u:number,v:number)=>{
        const s=2*v-1;
        const wid=size*(.085+.321*sin(PI*u)**.618);
        const dx=wid*s;
        const dy=size*(.053+.986*u-.102*u*s*s);
        const wave=sin(PI*u);
        const fold=size*(.104*wave*s*s+.052*sin(4*PI*s)*wave*.238-.122*wave+.294*u*u);
        const depth=r*(.133*k+.038*cos(6.*j)*u)+fold+dx*(.097*cos(a)+.069);
        return at(dx*cos(a)+dy*sin(a),dy*cos(a)-dx*sin(a),depth);
      };
      panel(part.crown,form,{rows:large ? 13 : 8,cols:large ? 9 : 6,
        width:size,length:.814*size,shade:.881+.119*sin(j*6.781+seed)+.132*k});
      if(large && quality) cord(part.edge,t=>form(.128+.724*t,.5),.284,15,.327,.692);
    }
  }
  bead(part.band,at(0,0,.143*r),r*.271,r*.258,r*.211,1,18);
  const nDots=large ? 41 : 11;
  if(quality || large) for(let i=0;i<nDots;i++) {
    const t=(i+.5)/nDots,q=2.39996*i+seed;
    const w=.237*r*Math.sqrt(t);
    const bud=at(w*cos(q),w*sin(q),r*(.337-.074*t));
    bead(i%4 ? part.foil : part.stud,bud,r*.042,r*.043,r*.041,1,6);
  }
}

function blossoms(m:HatPattern) {
  const {frame:f,p,cord,bead}=m;
  for(let i=0;i<2;i++) {
    const {center,axis,left,up,angle,w,h}=rollFrame(p,i);
    const sign=i ? 1 : -1;
    const base=f.rim(angle,8,1);
    const c=center.clone().addScaledVector(axis,37.34).addScaledVector(up,5.11);
    cord(part.foil,u=>base.clone().lerp(center,u),1.87,19);
    const out=axis.clone().addScaledVector(left,.16*sign).normalize();
    rosette(m,c,out,49.61*Math.min(w,h),i*.718,true);
    const pin=c.clone().addScaledVector(up,-28.36*h).addScaledVector(left,sign*32.8*w);
    cord(part.foil,u=>c.clone().lerp(pin,u),1.19,12);
    bead(part.jewel,pin,6.06,7.13,5.73);
  }
}

function flowers(m:HatPattern) {
  const {p,frame:f}=m;
  const [w,h]=hatProfile(p);
  const n=11;
  for(let i=0;i<n;i++) {
    const a=i*tau/n;
    const c=f.rim(a,10+5.41*sin(6.83*i),4.714);
    const normal=new Vector3(sin(a),.281+.067*sin(i*17.47),cos(a)).normalize();
    const r=lerp(21,27,.5+.5*sin(4.167*i+1.08));
    rosette(m,c,normal,r*(.41*w+.59*h),2.39996*i,false);
  }
}

// A fluted, open-ended crown. The rim expands above the narrower
// headband, with a channelled return and a cabochon at each flute.
function fluted(m:HatPattern) {
  const {p,frame:f,panel,cord,bead}=m;
  const [w,h]=hatProfile(p);
  const n=12;
  const form=(a:number,t:number,d=0)=>{
    const wave=.5+.5*cos(n*a);
    const under=f.rim(a,9,1.17);
    const rim=lerp(under.length()*.87,97.1,.781);
    const r=lerp(f.radius(a),rim*w,t)-(9.14-6.37*wave)*sin(PI*t)+wave*(2.79+4.63*t)+d;
    const height=(185+24.53*wave)*h+(p.hatFit===2 ? 8 : p.hatFit===1 ? -7 : 0);
    return new Vector3(r*sin(a),lerp(under.y,height,t)+(p.hatFit===3 ? 9.16*sin(a)*t : 0),r*cos(a));
  };
  for(const side of [0,1]) panel(side ? part.lining : part.crown,(u,v)=>form(tau*v,u,-3.79*side),
    {rows:17,cols:152,width:201,loop:true,reverse:!!side});
  panel(part.foil,(u,v)=>form(tau*v,1,-3.79*u),{rows:3,cols:152,width:4,loop:true});
  for(const y of [.121,.894,1]) cord(part.foil,t=>form(t*tau,y,.38),y===1 ? 1.79 : 1.137,151);
  for(let i=0;i<n;i++) {
    const a=i*tau/n;
    cord(part.foil,t=>form(a,.121+.776*t,1.17),1.53,28);
    const c=form(a,.811,3.17);
    bead(part.stud,c,8.12,14.33,8.17);
    bead(part.jewel,form(a,.811,6.586),6.31,10.19,6.31);
  }
}

export function festival(m:HatPattern) {
  const id=m.frame.id;
  if(id===29 || id===30) halo(m,id===30);
  if(id===31) blossoms(m);
  if(id===32) fluted(m);
  if(id===33) {
    for(let i=0;i<8;i++) {
      const {angle}=rollFrame(m.p,i);
      // Tuck the supports into the hair and keep the exposed lobe
      // against the fitted scalp. Small rosettes finish each mount.
      const arch=(u:number,v:number)=>{
        const a=angle+.288*sin(PI*u);
        const h=4.34+11.2*u+sin(u*PI)*14.2;
        return m.frame.clear(m.frame.rim(a,h,3.44+v),4.83);
      };
      m.cord(part.crown,t=>arch(t,.88),1.61,19);
      m.cord(part.foil,t=>arch(t,2.31),.78,19);
      m.bead(part.stud,arch(.441,1.7),3.31,3.81,3.14);
    }
  }
  if(id===34) flowers(m);
}
