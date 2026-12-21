import { MathUtils, Vector3 } from "three";
import { piece, type Maker } from "./fitness-sole-pattern";

const {sin,cos,atan2,PI,abs}=Math;
const {lerp,smoothstep:smooth}=MathUtils;
const tau=2*PI;

// The upper rolls over a wide toe and narrows around an elliptical
// opening. All overlays and eyelets are evaluated in this same chart.
// One lap starts at the toe and turns outwards around the heel.
export function quarter(m:Maker) {
  const {last}=m;
  const {id,boot,formal,canvas,shaft,edge,bed}=last;
  const shoe=id===17 ? -1.9 : id===18 ? 4.8 : id===12 ? 2.7 : 0;
  const padding=canvas ? 3.59 : formal ? 3.91 : id===18 ? 7.41 : 5.41;
  const extra=boot ? (shaft-85)/183 : 0;
  const end=1+extra;
  const rimX=boot ? id===24 ? 51 : 44.7 : 38.9+.34*padding;
  const rimZ=boot ? 53.65 : 51.84;
  const inset=canvas ? 2.06 : formal ? 4.91 : 3.22;
  function point(u:number,v:number) {
    const base=edge(v,inset);
    const a=atan2(1.342*(base.x-1.9),base.z-19);
    const flank=sin(a),forward=cos(a);
    const facing=smooth(forward,.147,.987);
    const throat=smooth(forward,.827,.997);
    const x=2.33+rimX*flank;
    const z=18.9+rimZ*forward+4.6*throat;
    const y=boot ? 84.9+6.34*facing : 68.4+8.89*forward*forward+9.86*facing+4.11*throat+shoe;
    if(u>1 && boot) {
      const t=(u-1)/extra;
      const festival=id===37 || id===38;
      const crown=id===38 ? 13.4*flank*flank-6.9 : id===37 ? 7.26*facing-4.3*flank*flank : 0;
      const h=lerp(y,shaft-7.31*flank*flank+2.15*facing+crown,t);
      const peak=smooth(h,134,286);
      const calf=id===26 || festival ? 20.8*peak : 10*peak;
      const fit=id===24 ? 7.3 : canvas ? -2.6 : 0;
      const creases=(.91*sin(16*t+4.1*flank)+.56*sin(23*t+8*forward))*smooth(t,0,.32)*(1-smooth(t,.67,.99));
      const ankleX=1.1-.066*(h-115);
      // A pressed calf on the parade boot, and an unlined western shaft
      // that breaks across the instep and hangs away from the leg.
      const flare=(id===38 ? 17.6 : id===37 ? 5.6 : 0)*smooth(t,.431,1);
      const drape=id===38 ? (3.18*sin(29*t+3.1*flank+forward)+
        1.91*sin(46*t-3.5*forward+flank))*smooth(t,.019,.182)*(1-smooth(t,.613,.95)) : 0;
      const radius=43+calf+fit+creases+flare+drape;
      const length=52.2+1.3*calf+.87*fit+creases+flare*.824+drape;
      const roll=smooth(t,0,.953);
      return base.set(lerp(x,ankleX+radius*flank,roll),h,lerp(z,21.7-8*peak+length*forward,roll));
    }
    const front=smooth(base.z,57,177);
    const t=lerp(u,.14*u+.86*smooth(u,.118,1),front);
    const yaw=sin(PI*u);
    const swell=(1.39+.12*shoe)*yaw;
    const rise=lerp(u,.178*smooth(u,0,.281)+.822*u**1.39,front);
    const height=.37+bed(base.x,base.z);
    const h=lerp(height,y,rise);
    const width=2.47*smooth(base.z,87,135)*(1-smooth(base.z,161,217));
    const dx=(swell+width*yaw)*flank;
    return base.set(lerp(base.x,x,t)+dx,h,lerp(base.z,z,t)+swell*forward);
  }
  function normal(u:number,v:number) {
    const a=point(Math.min(end,u+.002),v).sub(point(Math.max(0,u-.002),v));
    const b=point(u,v+.001).sub(point(u,v-.001));
    return b.cross(a).normalize();
  }
  function at(u:number,v:number,d=0) {
    const p=point(u,v);
    return d ? p.addScaledVector(normal(u,v),d) : p;
  }
  const ring=96;
  const role=id===12 || id===36 ? piece.net : piece.upper;
  // The collar and shaft meet on one shared course so that normals
  // and skin weights agree through the bend above the instep.
  const extension=Math.ceil(extra*(id===38 ? 47 : 26)),rows=24+extension;
  m.grid(rows,ring,role,(u,v)=>{
    const row=Math.round(u*rows);
    return point(row<=24 ? row/24 : 1+extra*(row-24)/extension,v);
  },{loop:true,reverse:true});
  // Roll the ankle seam and carry the lining inside the opening. The
  // edge continues below the narrowest ankle at maximum foot flexion.
  const fold=[[-.28,.61],[0,1.52],[.571,2.32],[1.24,2.61],[1.715,2.08],[1.91,.51],
    [2.45,-.76],[3.241,-3.16],[4.456,-8.61]];
  m.grid(fold.length-1,ring,id===24 ? piece.fleece : piece.edge,(u,v)=>{
    const [k,h]=fold[Math.round(u*(fold.length-1))]!;
    const p=point(end,v);
    const a=atan2(p.x-1,p.z-21);
    p.x-=padding*k!*sin(a);
    p.z-=padding*k!*cos(a);
    p.y+=h!*padding*.455;
    return p;
  },{loop:true,reverse:true});
  return {at,normal,end,extra,point};
}

export type Upper=ReturnType<typeof quarter>;

// Cut panels as offsets from the last. Run the double seam on the
// rolled edge so it follows the toe joint under flexion.
export function panel(m:Maker,q:Upper,role:number,uv:(s:number,t:number)=>[number,number],
                      rise=.99,border=true,rows=9,cols=30) {
  const surface=(s:number,t:number,d=0)=>{
    const [u,v]=uv(s,t);
    const seam=1-.429*(1-smooth(Math.min(s,t,1-s,1-t),0,.092));
    return q.at(u,v,rise*seam+d);
  };
  m.grid(rows,cols,role,(s,t)=>surface(s,t),{reverse:true,uv:[35,120]});
  if(!border) return;
  for(const side of [0,1]) {
    const a=side ? .958 : .042;
    const path=Array.from({length:21},(_,i)=>surface(a,i/20,.24));
    m.cord(path,piece.seam,.337,.283,34,false,5);
  }
}

export function piping(m:Maker,role:number,arc:(f:number)=>Vector3,radius=.44,steps=26,shade=1) {
  const path=Array.from({length:steps+1},(_,i)=>arc(i/steps));
  m.cord(path,role,radius,radius,steps,false,6,undefined,shade);
}

// An open eyelet has a dark recess and a rolled ring, aligned with
// the two tangent directions of the cut, even on a tilted vamp.
export function eyelet(m:Maker,q:Upper,u:number,v:number,r:number,depth:number,metal:number=piece.steel) {
  const center=q.at(u,v,depth);
  const up=q.normal(u,v);
  const x=q.point(u,v+.002).sub(q.point(u,v-.002)).normalize();
  const y=x.clone().cross(up);
  const p=(a:number,t:number,h:number)=>center.clone().addScaledVector(x,t*cos(a))
    .addScaledVector(y,t*sin(a)).addScaledVector(up,h);
  m.grid(2,12,piece.inner,(s,t)=>p(tau*t,s*r,0),{loop:true});
  if(!metal) return;
  m.grid(6,16,metal,(s,t)=>p(tau*t,r*(.856+.273*cos(s*tau)),r*(.111+.191*sin(s*tau))),{loop:true});
}
