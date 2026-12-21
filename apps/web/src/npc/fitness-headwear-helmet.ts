import { Vector3 } from "three";
import { hatPart as part, type HatPattern } from "./fitness-headwear-pattern";
import { crownForm } from "./fitness-headwear-shell";

const {cos,sin,PI,abs}=Math;
const tau=PI*2;

function neckGuard(m:HatPattern) {
  const {cord,panel,frame:f,bead}=m;
  const lamellar=f.id===24;
  const count=lamellar ? 5 : 1;
  const start=lamellar ? .993 : 1.127;
  for(let i=0;i<count;i++) {
    const plate=(s:number,t:number,d:number)=>{
      const a=start+(tau-2*start)*t;
      const back=Math.max(0,-cos(a));
      const u=(i+s)/count;
      const radius=f.radius(a)+d+6.581+(lamellar ? 39.53 : 9.73)*u+
        back*(lamellar ? 18.76 : 58.87)*u**1.7;
      const edge=10.58-(lamellar ? 73.88 : 47.61)*u+17.31*back*u;
      const q=f.at(a,radius,edge+3.07*sin(s*PI));
      q.y+=lamellar ? 4.31*sin(PI*s) : 9.73*back*u;
      return q;
    };
    const width=lamellar ? 17.33 : 62.31;
    const role=lamellar && i%2 ? part.band : part.crown;
    panel(role,(s,t)=>plate(s,t,1.171),{rows:8,cols:72,width,length:491,shade:1-i*.041});
    panel(part.lining,(s,t)=>plate(s,t,-1.261),{rows:4,cols:72,width,length:491,reverse:true});
    cord(part.foil,t=>plate(1,t,-.034),1.583,67);
    for(const v of [0,1]) cord(part.foil,t=>plate(t,v,0),1.417,12);
    const n=lamellar ? 15 : 10;
    for(let i=0;i<=n;i++) {
      const t=.027+.946*i/n;
      if(lamellar && i%2===1) {
        for(const side of [-.006,.006]) cord(part.rope,s=>plate(s,t+side,2.376),.933,8);
      } else bead(part.stud,plate(.666,t,1.3),1.96);
    }
  }
}

function bowl(m:HatPattern) {
  const {cord,frame:f,bead,panel}=m;
  const form=crownForm(m);
  const lamellar=f.id===24;
  if(lamellar) {
    for(let i=0;i<14;i++) {
      const a=tau*i/14;
      cord(i%2===0 ? part.foil : part.crown,t=>form(a,.136+.837*t,.57),1.48,26,1.83);
      if(m.quality) for(let j=0;j<4;j++) bead(part.stud,form(a,.188+.152*j,2.06),2.019);
    }
    bead(part.foil,form(0,1,2.53),18.2,5.42,18.2);
    bead(part.band,form(0,1,7.31),10.3,4.31,10.3);
    const anchor=form(0,.246,4.81);
    for(const sign of [-1,1]) {
      const horn=(s:number,t:number,d:number)=>{
        const v=anchor.clone();
        const flare=1-t;
        v.x+=sign*(100.63*t+16.36*(s-.5)*flare+23.67*sin(PI*t));
        v.y+=86.92*t**1.69+18.38*(s-.5)*flare-8.1*sin(PI*t);
        v.z+=d+4.76*(s-.5)-23.83*t;
        return v;
      };
      for(const dir of [-1,1])
        panel(part.stud,(s,t)=>horn(s,t,dir*1.81),{rows:5,cols:34,width:17.99,length:131,reverse:dir<0});
      for(const seam of [0,1]) cord(part.foil,t=>horn(seam,t,0),1.78,24);
    }
    bead(part.foil,anchor,18.92,17.34,7.13);
    anchor.z+=6.34;
    bead(part.jewel,anchor,10.61,9.67,5.73);
  } else {
    const ridge=(x:number,t:number)=>{
      const a=t>.5 ? PI : 0;
      const q=form(a,1-.952*abs(2*t-1),-1.21);
      q.x+=12.21*x;
      q.y+=10.23*(1-abs(x))*sin(PI*t);
      return q;
    };
    panel(part.crown,(u,v)=>ridge(2*u-1,v),{rows:10,cols:59,width:23,length:287});
    cord(part.edge,t=>ridge(0,t),1.584,62);
    for(let i=0;i<23;i++) bead(part.stud,form(tau*i/23,.13,.47),1.91);
  }
  neckGuard(m);
}

function winged(m:HatPattern) {
  const {panel,bead,cord,frame:f}=m;
  for(const side of [-1,1]) {
    const pin=f.rim(side*1.364,9.71,6.13);
    for(let i=0;i<5;i++) {
      const feather=(u:number,t:number,d:number)=>{
        const reach=(115-i*11)*t;
        const width=13.4*(u-.5)*sin(.146+PI*.947*t)**.643;
        return pin.clone().add(new Vector3(
          side*(2.93+39.7*t+3.617*i+d+1.96*sin(PI*u)),
          reach*(1-.116*i)+width,
          width-5.73*i-t*(30.86+i*17.62)-7.76*sin(PI*t)));
      };
      for(const d of [-1,1]) panel(i%2 ? part.edge : part.foil,(u,v)=>feather(u,v,d),
        {rows:6,cols:22,width:13,length:118,reverse:d<0});
      cord(part.foil,t=>feather(.439,t,1.32),1.14,19);
    }
    bead(part.foil,pin,11.33,21.87,19.74);
    pin.x+=9.61*side;
    bead(part.jewel,pin,5.71,12.3,12.3);
  }
}

function instrument(m:HatPattern) {
  const {frame:f,bead,panel,cord}=m;
  const full=f.id===28,form=crownForm(m);
  if(full) {
    // A raised shield leaves the face and eyewear unobstructed.
    const shield=(u:number,v:number,d:number)=>{
      const a=(2*v-1)*1.179;
      return form(a,.107+u*(.586-.186*abs(2*v-1)**2),d+8.42+6.572*sin(PI*u));
    };
    panel(part.jewel,(s,t)=>shield(s,t,0),{rows:18,cols:62,width:85,length:236});
    for(const side of [0,1]) {
      cord(part.vent,t=>shield(t,side,0),3.54,18);
      cord(part.vent,t=>shield(side,t,0),3.54,63);
    }
  } else {
    const strip=(s:number,t:number,d:number)=>{
      const angle=(t-.5)*2.69;
      return f.rim(angle,4.91+15.56*s-6.74*Math.exp(-angle*angle*48),13.64+d);
    };
    panel(part.vent,(u,v)=>strip(u,v,0),{rows:7,cols:63,width:15.6,length:194});
    for(const y of [0,1]) cord(part.foil,t=>strip(y,t,0),2.51,56);
    cord(part.light,t=>strip(.413,t,.81),1.91,62);
  }
  for(const side of [-1,1]) {
    const pin=f.rim(side*1.427,full ? -12.61 : 11.62,9.63);
    const tall=full ? 49.16 : 18.65;
    bead(part.vent,pin,13.69,tall,29.32);
    pin.x+=side*8.23;
    bead(part.crown,pin,11.97,tall*.857,24.83);
    pin.x+=side*8.21;
    bead(part.foil,pin,7.42,tall*.631,19.83);
    for(let i=0;i<3;i++) {
      const v=pin.clone().add(new Vector3(7.12*side,(i-1)*4.41,0));
      bead(i===0 ? part.light : part.vent,v,1.47,1.19,8.21);
    }
  }
}

export function helmet(m:HatPattern) {
  const id=m.p.headwear;
  if(id===23 || id===24) bowl(m);
  if(id===26) winged(m);
  if(id===27 || id===28) instrument(m);
}