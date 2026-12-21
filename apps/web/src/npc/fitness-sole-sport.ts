import { MathUtils } from "three";
import type { Profile } from "./roster";
import { fastening } from "./fitness-sole-laces";
import { eyelet, panel, piping, quarter, type Upper } from "./fitness-sole-quarter";
import { piece, type Maker } from "./fitness-sole-pattern";

const {lerp,smoothstep:smooth}=MathUtils;
const {sin,PI}=Math;

function guard(m:Maker,q:Upper) {
  const {canvas,id}=m.last;
  const half=canvas ? .173 : id===18 ? .174 : .21;
  const crest=(t:number)=>.482-.218*t*t-.14*smooth(t,.78,1);
  panel(m,q,canvas ? piece.toe : piece.upper,(s,t)=>{
    const f=2*t-1;
    const top=crest(Math.abs(f))-(canvas ? .091 : .073);
    return [lerp(.006,top,s),half*f];
  },canvas ? 2.97 : 1.471,!canvas,11,46);
  const path=(t:number,h:number)=>{
    const f=2*t-1;
    return q.at(crest(Math.abs(f))-(canvas ? .091 : .073)-.012,h+half*f,canvas ? 2.77 : 1.461);
  };
  piping(m,canvas ? piece.toe : piece.seam,t=>path(t,0),canvas ? .902 : .454,47);
  if(canvas) {
    panel(m,q,piece.toe,(s,t)=>[.117*s,.154*(2*t-1)],3.547,false,4,46);
    piping(m,piece.edge,t=>q.at(.129,.156*(2*t-1),3.11),.611,48,.74);
  }
}

function tabs(m:Maker,q:Upper,style:number) {
  const rear=style===16 || style===13;
  panel(m,q,rear ? piece.accent : piece.upper,(s,t)=>{
    const v=.369+.262*t;
    const low=rear ? .67+.07*sin(PI*t) : .053;
    const high=rear ? .969 : .421+.279*sin(t*PI);
    return [lerp(low,high,s),v];
  },1.61,true,9,32);
  if(style===12 || style===36 || style===25) {
    const path=(s:number,t:number)=>{
      const r=.011*(2*t-1);
      const u=lerp(.387,.953,s);
      const p=q.at(u,.5+r,2.97);
      p.y+=smooth(s,.783,1)*24;
      p.z-=sin(PI*s)*7.4;
      return p;
    };
    m.grid(17,5,piece.accent,path,{uv:[72,12]});
    for(const t of [0,1]) piping(m,piece.seam,s=>path(s,t),.411,17);
    // The pull tape doubles back over the padded heel rim.
    m.grid(10,5,piece.accent,(u,v)=>{
      const p=path(1,v);
      p.y-=21.7*smooth(u,.129,1);
      p.z+=12.4*smooth(u,.014,.878);
      return p;
    });
  }
}

function canvasStitch(m:Maker,q:Upper) {
  const {extra}=q;
  for(const side of [-1,1]) {
    const edge=(s:number,t:number)=>[lerp(.023,q.end-.033,t),
      side*(.163+.033*s+.083*(1-t)**2-.057*t)] as [number,number];
    panel(m,q,piece.upper,edge,1.54,true,5,32);
    for(const off of [.019,.028]) piping(m,piece.seam,t=>{
      const [u,v]=edge(.4,t);
      return q.at(u,v+side*off,.51);
    },.366,38);
    for(const t of [.239,.277]) eyelet(m,q,.241,side*t,3.19,1.94);
    if(extra) {
      piping(m,piece.seam,t=>q.at(q.end-.069,side*lerp(.136,.494,t),.71),.41,37);
      piping(m,piece.seam,t=>q.at(lerp(.091,q.end-.038,t),.5+side*.021,.49),.381,44);
    }
  }
}

function court(m:Maker,q:Upper) {
  for(const side of [-1,1]) {
    // A field of small perforations sits between the two stitched
    // quarters. It follows the local curve of the leather.
    for(let row=0;row<3;row++) for(let k=0;k<8;k++) {
      const u=.22+.195*row+.029*k,v=side*(.163+.017*k+.004*row);
      eyelet(m,q,u,v,1.42,.58,0);
    }
    panel(m,q,piece.upper,(s,t)=>[lerp(.022,.941,t),side*(.348-.064*t+.032*s)],1.674);
    piping(m,piece.seam,t=>q.at(.165+.18*t,side*(.116+.193*t),.54));
    piping(m,piece.seam,t=>q.at(.114+.098*t,side*(.128+.173*t),.58));
  }
}

function quarters(m:Maker,q:Upper) {
  const {id}=m.last;
  for(const side of [-1,1]) {
    if(id===17) {
      for(const k of [0,1]) panel(m,q,piece.accent,(s,t)=>{
        const a=k===0 ? .121+.222*t : .284-.131*t;
        return [lerp(.052,.85,t),side*(a+.031*s+.022*sin(PI*t))];
      },2.186+k*1.469,false,5,23);
    } else if(id===18) {
      panel(m,q,piece.accent,(s,t)=>[.41+.191*sin(t*PI*1.68+.19)+.22*t+.133*s,
        side*(.168+.219*t)],1.87,false,6,29);
      panel(m,q,piece.upper,(s,t)=>[.12+.679*t,side*(.308+.13*s-.102*t)],1.19);
    } else if(id===13) {
      panel(m,q,piece.upper,(s,t)=>[.072+.763*t,side*(.22+.145*s-.096*t)],1.318);
      panel(m,q,piece.accent,(s,t)=>[.211+.444*t+.196*s,
        side*(.182+.202*t+.038*sin(t*PI)-.03*s)],2.716,true,8,24);
    } else {
      const n=id===36 ? 6 : 4;
      for(let i=0;i<n;i++) panel(m,q,i%3===1 ? piece.accent : piece.upper,(s,t)=>{
        const from=.216+i*.036,to=.122+.031*i;
        return [lerp(.092,.489+i*.076,t),side*(lerp(from,to,t)+.009*sin(t*PI)+s*(id===36 ? .0097 : .016))];
      },1.631,false,4,16);
      panel(m,q,piece.accent,(s,t)=>[.137+.338*t+.124*s,
        side*(.142+.235*t-.024*sin(PI*t))],3.073,false,6,33);
    }
  }
}

export function trainer(m:Maker,p:Profile) {
  const {id,canvas}=m.last;
  const q=quarter(m);
  if(id!==16 && id!==36) guard(m,q);
  if(!canvas) tabs(m,q,id);
  if(canvas) canvasStitch(m,q);
  else if(id===16) court(m,q);
  else quarters(m,q);
  fastening(m,q,p);
}
