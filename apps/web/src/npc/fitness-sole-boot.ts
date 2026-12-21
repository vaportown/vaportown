import { MathUtils } from "three";
import { fastening } from "./fitness-sole-laces";
import { piece, type Maker } from "./fitness-sole-pattern";
import { eyelet, panel, piping, quarter, type Upper } from "./fitness-sole-quarter";
import type { Profile } from "./roster";

const {PI,sin,cos,abs,sign}=Math;
const {lerp,smoothstep:smooth}=MathUtils;
const tau=2*PI;

function pull(m:Maker,q:Upper,side:number) {
  const base=side===0 ? .5 : 0;
  const width=side===0 ? .021 : .058;
  function tape(u:number,v:number) {
    const s=sin(PI*u);
    const p=q.at(q.end-.139+.134*s,base+width*(v-.5),.935);
    p.y+=smooth(s,.57,1)*17;
    p.z+=(side===0 ? -1 : 1)*(5.6*cos(PI*u)-3.68);
    return p;
  }
  m.grid(19,6,piece.accent,tape,{uv:[94,17]});
  for(const k of [.089,.911]) piping(m,piece.seam,t=>tape(t,k),.459,35);
}

function cuff(m:Maker,q:Upper,fur:boolean) {
  const {extra}=q;
  const spread=fur ? .225 : .348;
  const start=q.end-extra*spread;
  const profile=fur ? [
    [0,1],[-.018,5.4],[-.021,9.1],[.016,13.8],[.133,15.6],[.439,14.55],
    [.817,14.97],[.964,14.06],[1,10.51],[1,5.13],[1,-.96],[1,-5.91],[.891,-9.41],
  ] : [
    [0,.5],[-.018,2.4],[.023,4.58],[.146,6.72],[.484,7.64],
    [.813,7.13],[.963,4.94],[1,1.05],[1,-3.76],[.914,-6.68],
  ];
  const surface=(s:number,t:number)=>{
    const [u,d]=profile[Math.round(s*(profile.length-1))]!;
    const wrinkle=.47*sin(47*tau*t+5.1*s)+.52*sin(23*tau*t-9.4*s);
    const raised=fur && u!>.931 ? 5.73*sin(PI*s) : 0;
    const sides=fur ? 1 : 1-smooth(abs(t-.5),.294,.37);
    const relief=lerp(-.92,d!+(fur ? 1.75 : .376)*wrinkle,sides);
    const p=q.at(lerp(start,q.end,u!),t,relief);
    p.y+=raised+(fur ? 1.33 : .341)*wrinkle;
    return p;
  };
  m.grid(profile.length-1,fur ? 142 : 88,fur ? piece.fleece : piece.accent,surface,
    {loop:true,uv:[64,360]});
  if(!fur) return;
  // Irregular tufts rise from the crown of the turned cuff. Each
  // curl has two buried ends and a narrower free arch.
  for(let i=0;i<121;i++) {
    const a=i/121+.0034*sin(i*487.613);
    const h=2.61+1.52*sin(7.63*i)+.75*cos(i*65.137);
    const c=surface(8/12,a);
    const d=surface(8/12,a+.0086).sub(c);
    const n=q.normal(q.end,a).multiplyScalar(2.77);
    const turn=.3*sin(54.67*i);
    const arc=Array.from({length:5},(_,j)=>{
      const u=j*.25;
      const p=c.clone().addScaledVector(d,u).addScaledVector(n,sin(PI*u+turn));
      p.y+=h*sin(PI*u)-.67;
      return p;
    });
    m.cord(arc,piece.fleece,.814,.737,5,false,4);
  }
}

function buckle(m:Maker,q:Upper) {
  const at=.863;
  const strap=(s:number,t:number,d:number)=>q.at(at+s*.175+.083*cos(t*tau),t,d);
  m.grid(8,98,piece.upper,(s,t)=>strap(s,t,2.62),{loop:true});
  for(const i of [.06,.93]) piping(m,piece.seam,t=>strap(i,t,2.857),.41,84);
  const power=(x:number)=>sign(x)*abs(x)**.323;
  const frame=Array.from({length:31},(_,i)=>{
    const v=i*tau/31;
    return strap(.5+.614*power(cos(v)),.361+.037*power(sin(v)),4.18);
  });
  m.cord(frame,piece.brass,1.49,1.42,37,true,8);
  piping(m,piece.brass,t=>strap(.5,.339+.049*t,5.36),1.12,9);
  m.grid(4,13,piece.accent,(s,t)=>strap(.116+.769*s,.364+t*.109,5.67+1.43*sin(t*tau)));
}

// An elastic gore with vertical knit ribs spans the ankle crease.
function gore(m:Maker,q:Upper,side:number) {
  const mask=(s:number,t:number):[number,number]=>{
    const border=1-(2*t-1)**2;
    const u=lerp(.961-.094*border,q.end-.037,s);
    return [u,side*(.298+.119*t+.018*(1-s))];
  };
  panel(m,q,piece.accent,mask,2.431,false,14,36);
  for(let j=1;j<21;j++) {
    const t=j/21;
    piping(m,piece.net,u=>q.at(...mask(u,t),2.58),.359,13,.57);
  }
  for(const t of [0,1]) piping(m,piece.seam,s=>q.at(...mask(s,t),2.659));
  piping(m,piece.seam,t=>q.at(...mask(0,t),2.18));
}

// Fold the facing back over the shaft. Move the stitch lines with the
// lower edge so the scallops keep an even border in profile.
function facing(m:Maker,q:Upper,western:boolean) {
  const roll=[[0,.49],[-.014,1.92],[.007,3.82],[.093,4.32],[.37,4.61],[.72,5.49],
    [.94,5.72],[.994,4.55],[1,2.19],[1,-.414]];
  const at=(t:number,v:number,offset:number)=>{
    const a=tau*v;
    const border=western ? .161+.037*cos(4*a)+.019*sin(8*a) : .206+.032*cos(2*a);
    return q.at(q.end-border*(1-t),v,offset);
  };
  m.grid(roll.length-1,118,western ? piece.upper : piece.accent,(u,v)=>{
    const [t,d]=roll[Math.round(u*(roll.length-1))]!;
    return at(t!,v,d!);
  },{loop:true,uv:[34,428],reverse:true});
  for(const h of [.052,.843]) piping(m,western ? piece.accent : piece.brass,
    v=>at(h,v,h>.5 ? 5.61 : 4.12),western ? .89 : 1.02,111);
  piping(m,piece.seam,v=>at(.154,v,4.49),.352,119);
}

function parade(m:Maker,q:Upper) {
  // Two darts meet at a narrow point on the vamp. The contrasting
  // braid follows the outer edge and disappears under the turned cuff.
  const tongue=(u:number,v:number):[number,number]=>{
    const s=2*v-1;
    const width=.033+.231*u**.73;
    return [lerp(.657+.517*abs(s),q.end-.123,u),s*width];
  };
  panel(m,q,piece.accent,tongue,1.916,false,31,44);
  for(const side of [0,1]) {
    const sign=side ? 1 : -1;
    piping(m,piece.brass,u=>q.at(...tongue(u,side),2.1),1.14,42);
    piping(m,piece.seam,u=>q.at(...tongue(u,.017+.966*side),2.357),.32,41);
    piping(m,piece.edge,u=>q.at(lerp(.233,q.end-.148,u),.5+.011*sign,.49),.67,39);
    const seam=(u:number,d:number)=>q.at(lerp(.933,q.end-.226,u),sign*(.291+.045*u),d);
    for(let i=0;i<6;i++) {
      const u=.102+.159*i;
      const c=seam(u,1.479);
      m.stud(c,piece.brass,3.182,5.184,5.184);
      const center=seam(u,4.321);
      m.stud(center,piece.accent,.871,2.437,2.437);
    }
    for(const off of [-1,1]) piping(m,piece.seam,u=>q.at(
      lerp(.936,q.end-.131,u),sign*(.294+.044*u+.0143*off),.61),.387,42);
  }
  facing(m,q,false);
}

// Lay the paired rows of boot stitching on the outside of the folds.
// Each line returns at the ankle to form a long tapered leaf.
function westernBoot(m:Maker,q:Upper) {
  const yoke=(s:number,t:number):[number,number]=>{
    const x=t*2-1;
    return [lerp(.348+.212*(1-x*x),1.057+.274*(1-x*x),s),.336*x];
  };
  panel(m,q,piece.upper,yoke,1.76,false,22,52);
  piping(m,piece.accent,t=>q.at(...yoke(1,t),1.981),1.23,72);
  for(const side of [-1,1]) {
    for(const i of [0,1]) {
      piping(m,piece.accent,t=>q.at(...yoke(.873-.064*i,t),1.96),.573,72);
      for(const j of [0,1,2]) {
        const sweep=(t:number)=>{
          const q1=sin(PI*t);
          const u=lerp(1.328,q.end-.132-.076*j,t);
          const v=.19+.056*j+.026*t+q1*(i===0 ? .038 : -.006);
          return q.at(u,side*v,.872);
        };
        piping(m,piece.accent,sweep,.732,42,.839+(.14*j));
      }
    }
    const center=side*.354;
    piping(m,piece.accent,t=>q.at(lerp(.132,q.end-.076,t),center,1.17),1.342,58);
    // Cut the pull loop as a doubled strip, with both ends riveted
    // to the shaft and a curved return extending above its edge.
    const loop=(s:number,t:number)=>{
      const arc=sin(PI*s),lip=cos(PI*s);
      const crown=1-.23*smooth(arc,.79,.996);
      const p=q.at(q.end-.313*(1-arc),center+.031*crown*(t-.5),5.6+5.4*lip);
      p.y+=(18.4+5.9*sin(PI*t))*smooth(arc,.714,1);
      return p;
    };
    m.grid(26,6,piece.upper,loop,{uv:[138,24]});
    for(const s of [.082,.918]) piping(m,piece.accent,t=>loop(t,s),.863,38);
    m.stud(loop(.034,.5),piece.brass,2.19,4.64,4.64);
  }
  facing(m,q,true);
}

function shell(m:Maker,q:Upper) {
  const id=m.last.id;
  const safety=id===23 || id===25;
  const shearling=id===24;
  panel(m,q,id===25 ? piece.toe : piece.upper,(s,t)=>{
    const arch=sin(PI*t);
    return [lerp(.023,.538-.172*arch,s),.347+.306*t];
  },1.91,true,7,31);
  if(id===37) return parade(m,q);
  if(id===38) return westernBoot(m,q);
  if(id===35) {
    for(const side of [-1,1]) gore(m,q,side);
    pull(m,q,0);
    pull(m,q,1);
    return;
  }
  if(id===26) {
    buckle(m,q);
    panel(m,q,piece.accent,(s,t)=>[q.end-.188+.151*s,t],1.73,true,7,84);
    for(const side of [-1,1]) piping(m,piece.seam,t=>q.at(lerp(.36,q.end-.141,t),.5+.017*side,.61));
    return;
  }
  cuff(m,q,shearling);
  for(const sign of [-1,1]) {
    const low=sign*.348;
    if(shearling) {
      const along=(s:number,t:number)=>q.at(lerp(.032,q.end-.106,s),low+.027*(t-.5),2.06);
      m.grid(22,4,piece.upper,along);
      piping(m,piece.edge,s=>along(s,.5),1.739,35,1.75);
      piping(m,piece.seam,s=>along(s,.674),.83,31);
      piping(m,piece.seam,t=>q.at(.282+.514*sin(PI*t*.662),low*(1-t),1.08),.866,39);
    }
    if(safety) {
      panel(m,q,piece.upper,(s,t)=>[.134+.817*t,sign*(.137+.211*s+.023*sin(t*PI))],1.633);
      if(id===25) {
        for(let k=0;k<3;k++) panel(m,q,k===1 ? piece.accent : piece.upper,
          (s,t)=>[.074+.669*t,sign*(.236+.052*k-.104*t+.024*s)],2.781,false,5,19);
      }
      for(let k=0;k<2;k++) eyelet(m,q,.327+.067*k,sign*(.181+.024*k),2.104,2.456,piece.brass);
    }
  }
  if(safety) {
    const across=(t:number)=>.439-.203*(2*t-1)**2;
    panel(m,q,id===25 ? piece.toe : piece.upper,(s,t)=>[s*across(t),.196*(2*t-1)],2.04,true,12,36);
    pull(m,q,0);
  }
}

export function boot(m:Maker,p:Profile) {
  const q=quarter(m);
  shell(m,q);
  if(m.last.id===23 || m.last.id===25) fastening(m,q,p);
}
