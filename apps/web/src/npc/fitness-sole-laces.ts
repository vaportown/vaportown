import { MathUtils, Vector3 } from "three";
import type { Profile } from "./roster";
import { eyelet, panel, piping, type Upper } from "./fitness-sole-quarter";
import { piece, type Maker } from "./fitness-sole-pattern";

const {sin,cos,PI}=Math;
const {lerp,smoothstep:smooth}=MathUtils;

export function fastening(m:Maker,q:Upper,p:Profile) {
  const {id,boot,canvas}=m.last;
  const waxed=id===21 || id===20;
  const work=id===23 || id===25;
  const lacing=p.lacing || (work ? 3 : waxed ? 2 : id===36 ? 4 : 1);
  const rope=lacing===3,elastic=lacing===4,straight=lacing===2;
  const width=elastic ? 1.34 : rope ? waxed ? 1.43 : 1.72 : waxed ? 1.17 : id===18 ? 2.96 : 2.37;
  const depth=rope || elastic ? width : waxed ? .971 : .853;
  const rows=boot ? 8 : id===20 ? 3 : waxed ? 5 : 6;
  const first=id===20 ? .746 : waxed ? .571 : .45;
  const high=boot ? q.end-.071 : .891;
  const w=(u:number)=>{
    const t=smooth(u,.353,1);
    return lerp(waxed ? .053 : .071,waxed ? .085 : .135,t);
  };
  const tongue=id===18 ? 5.1 : id===36 ? .94 : 2.34;
  const span=high-first;
  const eye=(u:number,side:number)=>side*w(u);
  const top=(k:number)=>first+span*k/(rows-1);
  // The tongue is below both eyelet strips. Its shallow crown
  // lifts the laces away from the mesh between the rivets.
  panel(m,q,id===12 || id===36 ? piece.net : piece.upper,(s,t)=>{
    const u=lerp(first-.059,q.end-.004,s);
    return [u,(2*t-1)*(w(u)+.0075)];
  },tongue,true,18,17);
  for(const side of [-1,1]) {
    panel(m,q,id===13 ? piece.pad : piece.upper,(s,t)=>{
      const u=lerp(first-.032,q.end-.023,t);
      return [u,eye(u,side)+side*(s-.5)*.047];
    },tongue+1.57,true,7,22);
    for(let k=0;k<rows;k++) {
      const u=top(k);
      const ring=canvas || waxed || work ? work ? piece.brass : piece.steel : piece.edge;
      eyelet(m,q,u,eye(u,side),waxed ? 2.16 : 3.16,tongue+1.63,ring);
    }
  }
  const line=(u:number,v:number,h:number)=>q.at(u,v,tongue+h);
  for(let k=0;k<rows-1;k++) for(const side of [-1,1]) {
    if(straight && side<0) continue;
    const base=top(k),next=top(k+1);
    const controls=Array.from({length:11},(_,i)=>{
      const t=i/10;
      const u=straight ? base : lerp(base,next,t);
      const highPass=(side<0 && !straight ? 2.42*depth : 0);
      const loop=Math.min(1,5.1*Math.min(t,1-t));
      const h=lerp(.941,2.06+depth+highPass*sin(t*PI),loop);
      return line(u,eye(u,side)*(1-2*t),h);
    });
    m.cord(controls,piece.lace,width,depth,18,false,8,q.normal(base,0));
  }
  // Both ends pass through the final eyelets. Elastic shoes have a
  // captured toggle in place of the loops of a tied bow.
  const knot=q.at(high-.014,0,tongue+4.746);
  for(const side of [-1,1]) {
    const run=Array.from({length:8},(_,i)=>line(high-.014*i/7,eye(high,side)*(1-i/7),2.46+3.21*sin(PI*i/14)));
    m.cord(run,piece.lace,width,depth,14,false,7,q.normal(high,0));
  }
  if(elastic) {
    m.stud(knot,piece.inner,8.91,4.95,5.86);
    m.stud(knot.clone().addScaledVector(q.normal(high,0),3.71),piece.accent,5.7,1.97,2.33);
    return;
  }
  const axis=q.normal(high,0),across=q.point(high,.008).sub(q.point(high,-.008)).normalize();
  const along=axis.clone().cross(across);
  const scale=waxed ? .76 : id===18 ? 1.168 : 1;
  function at(x:number,y:number,z:number) {
    return knot.clone().addScaledVector(across,x*scale).addScaledVector(axis,y*scale).addScaledVector(along,z*scale);
  }
  for(const side of [-1,1]) {
    const loop=Array.from({length:16},(_,i)=>{
      const t=i/15,a=t*2*PI;
      const span=.5-.5*cos(a);
      const x=side*(1.68+(21.8+side*3.1)*span);
      const y=.753+(1.24+.87*side)*sin(t*PI)+1.17*sin(a);
      const z=(5.23+.61*side)*sin(a)-span*(1.76+side*2.26);
      return at(x,y,z);
    });
    m.cord(loop,piece.lace,width,depth,24,false,8,axis);
    const tail=Array.from({length:10},(_,i)=>{
      const t=i/9;
      return at(side*(2.73+19.46*t+5.64*sin(PI*t)),.776+2.37*sin(3.21*t)-2.83*t*t,
        -(23.3+side*6.14)*t-2.98*sin(PI*t));
    });
    m.cord(tail,piece.lace,width,depth,17,false,8,axis);
    const tip=tail[9]!,tangent=tip.clone().sub(tail[8]!).normalize();
    m.cord([tip,tip.clone().addScaledVector(tangent,6.47)],piece.edge,width*.86,depth,3,false,7,axis);
  }
  const tie=Array.from({length:22},(_,i)=>{
    const t=i/21-.5;
    return at(6.4*t,2.52*cos(10.521*t)+2.37,3.73*sin(10.521*t));
  });
  m.cord(tie,piece.lace,width,depth,31,false,8,axis);
  if(canvas) for(const side of [-1,1]) {
    piping(m,piece.seam,t=>q.at(lerp(first,high,t),side*(w(lerp(first,high,t))+.033),1.01));
  }
}
