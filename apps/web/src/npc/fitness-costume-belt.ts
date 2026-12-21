import { MathUtils } from "three";
import { frontAngle, type Drafting } from "./fitness-cut-draft";
import { waistHeight } from "./fitness-costume-book";
import type { Profile } from "./roster";

const {sin,cos,abs,min,max,PI,sign,pow}=Math;
const {lerp,smoothstep:smooth}=MathUtils;
const tau=2*PI;
const square=(x:number,k:number)=>sign(x)*pow(abs(x),k);

// Finish indices are constant within a sheet. This keeps the facets
// of a stone and the edge of the setting independent under filtering.
export const gilt=1,accent=2,lining=3,silver=4,leather=5,inlay=6,enamel=7,pearl=8;
export type WaistPoint={a:number;h:number;d:number};

export function medallion(d:Drafting,p:WaistPoint,r:number,finish:number,height=1,motion=.18) {
  const rings=[.01,.57,.81,.97,1,.98,.8,.01];
  const dome=[.48,.45,.34,.17,0,-.09,-.15,-.19];
  d.sheet(r>.01 ? 24 : 10,7,tau*r,2*r,(u,v)=>{
    const i=Math.round(v*7),angle=tau*u;
    return {a:p.a+r*rings[i]!*cos(angle)/.149,h:p.h+r*rings[i]!*sin(angle)*height,
      d:p.d+dome[i]!*min(.012,r),tone:1.07-.21*v,metal:finish,motion,rim:1};
  },false);
}

function ring(d:Drafting,p:WaistPoint,rx:number,ry:number,r:number,finish:number,corner=1,tilt=0) {
  const c=cos(tilt),s=sin(tilt);
  d.sheet(40,8,PI*(rx+ry),tau*r,(u,v)=>{
    const a=tau*u,t=tau*v;
    const x=rx*square(cos(a),corner)+r*cos(a)*cos(t);
    const y=ry*square(sin(a),corner)+r*sin(a)*cos(t);
    return {a:p.a+(c*x-s*y)/.15,h:p.h+c*y+s*x,d:p.d+r*sin(t),
      rim:1,metal:finish,motion:.18};
  },false);
}

function rose(d:Drafting,p:WaistPoint,r:number,n:number,metal:number,tip:number) {
  for(let i=0;i<n;i++) d.sheet(5,6,r*.5,r,(u,v)=>{
    const t=tau*(i+.41*(2*u-1)*(.46+.54*sin(PI*v)))/n;
    const length=r*(.42+.58*v)*(1-tip*v*abs(2*u-1));
    return {a:p.a+length*sin(t)/.154,h:p.h+length*cos(t),d:p.d+.002*sin(u*PI)+.003*v,
      rim:1,metal,motion:.17,tone:.76+.32*sin(PI*u)};
  },false);
}

function buckle(d:Drafting,p:WaistPoint,style:number,width:number) {
  const r=MathUtils.clamp(.49*width,.014,.037);
  const a=p.a;
  switch(style) {
    case 2:
      ring(d,p,r*1.37,r+.003,.00266,gilt,.32);
      d.sheet(7,3,.038,.004,(u,v)=>({a:a+lerp(-1.39,.28,u)*r/.15,h:p.h+.004*(v-.5),
        d:p.d+.0023+.0015*sin(PI*v),rim:1,motion:.16,metal:gilt}));
      break;
    case 3:
      ring(d,p,r*1.26,r,.0035,gilt);
      ring(d,p,r*.993,r*.77,.00129,silver);
      medallion(d,p,r*.61,inlay);
      break;
    case 4:
      rose(d,p,1.58*r,18,gilt,.36);
      ring(d,{...p,d:p.d+.0045},r*.698,r*.696,.00256,silver);
      medallion(d,{...p,d:p.d+.006},.61*r,inlay);
      break;
    case 5:
      medallion(d,p,r*1.03,gilt);
      ring(d,{...p,d:p.d+.005},r*.918,.853*r,.0027,gilt);
      medallion(d,{...p,d:p.d+.006},r*.714,inlay);
      for(let i=0;i<12;i++) medallion(d,{a:p.a+r*.903*sin(i*tau/12)/.15,h:p.h+.864*r*cos(i*tau/12),
        d:p.d+.0082},min(.00237,r*.11),pearl);
      break;
    case 6:
      for(const sign of [-1,1]) d.sheet(24,8,.17,.073,(u,v)=>{
        const reach=sin(PI*u);
        return {a:a+sign*(.022+.523*reach),h:p.h+(.5-v)*(.019+.053*reach)+.012*reach*reach,
          d:p.d+.036*sin(tau*u)*reach+.025*reach-.002*cos(4*PI*v),motion:.244,
          tone:u<.5 ? 1 : .69,metal:accent};
      });
      d.sheet(8,9,.029,.04,(u,v)=>({a:a+.101*(2*u-1),h:p.h+.022*(1-2*v),
        d:p.d+.019+.005*sin(u*PI)-.002*cos(PI*4*u),metal:accent,motion:.15}));
      break;
    case 7:
      for(const side of [-1,1]) for(const tilt of [-1,1])
        ring(d,{...p,a:a+side*.143,h:p.h+tilt*.0095},.021,.008,.0026,accent,1,.432*tilt*side);
      medallion(d,{...p,d:p.d+.005},.0102,gilt);
      break;
    case 8:
      for(const sign of [-1,1]) {
        ring(d,{...p,h:p.h+sign*.011},.025,.006,.0019,lining,.64);
        d.sheet(14,6,.041,.017,(u,v)=>({a:a+.122*(1-2*u),h:p.h+sign*.011+.003*cos(v*tau),
          d:p.d+.0038+.003*sin(v*tau),rim:1,metal:gilt,motion:.19}),false);
      }
      break;
    case 9:
      for(let j=0;j<3;j++) d.sheet(15,9,.073,.077,(u,v)=>{
        const w=2*u-1;
        return {a:a+w*(.241-j*.041),h:p.h+.037-j*.006-v*(.086-.013*j-.023*abs(w)),
          d:p.d+.004+j*.003-.003*w*w,metal:[gilt,leather,silver][j]!,rim:1,motion:.177};
      });
  }
}

function ties(d:Drafting,p:WaistPoint,id:number) {
  const length=[0,.112,.201,.318,.264][id]!;
  for(const sign of [-1,1]) {
    const w=sign>0 ? .053 : .039;
    d.sheet(8,24,w,length,(u,v)=>{
      const x=(u-.5)*w;
      const cut=id===4 ? .027*(1-abs(u*2-1)) : .018*u;
      return {a:p.a+(x+sign*(.023+.074*v+.01*sin(6*v)))/.154,
        h:p.h-(length*(sign>0 ? .852 : 1)-cut)*v,d:p.d+.013+.012*sin(PI*v)+.006*cos(7*v+4*u),
        metal:sign<0 ? accent : lining,motion:.16+.84*v};
    });
  }
  return p.h-length;
}

function linkedBelt(d:Drafting,p:Profile,style:number,unit:number) {
  const beads=style===9;
  const loops=beads ? 76 : 30;
  for(let row=0;row<2;row++) for(let i=0;i<loops;i++) {
    const a=tau*(i+.473*row)/loops;
    const sag=(row ? .044 : .017)*cos(a)**2;
    const point={a,h:waistHeight(p,a)+unit*(.5-row)-sag,d:.012+row*.002};
    if(beads) medallion(d,point,unit*(i%6===0 ? .442 : .356),i%6 ? pearl : gilt);
    else {
      const r=unit*(i%2 ? .69 : .892);
      ring(d,point,r,r*.761,.0018,gilt,1,.273*sin(a*2));
      if(!(i%3)) medallion(d,point,r*.59,i%2 ? inlay : silver);
    }
  }
  return 0;
}

const widths=[0,.032,.024,.067,.082,.113,.145,.055,.045,.023,.017];
export function beltWidth(p:Profile) {
  return widths[p.waistPiece]!*[1,.67,.89,1.26,1.55][p.beltWidth]!;
}
export function belt(d:Drafting,p:Profile) {
  const kind=p.waistPiece;
  if(!kind) return 1.48;
  const angle=[0,.798,-.798,PI][p.claspPlace]!;
  const byCut=widths[kind]!;
  const width=beltWidth(p);
  const clasp=p.clasp || [1,2,2,6,1,7,8,2,3,5,7][kind]!;
  const base=.0117+(p.peplum ? .006 : 0);
  let end=waistHeight(p,angle)-width;
  if(kind===8 || kind===9) {
    linkedBelt(d,p,kind,(kind===8 ? .022 : .017)*(.73+.27*width/byCut));
    end-=.056;
  } else if(kind===10) {
    for(let i=0;i<3;i++) d.sheet(168,6,1.018,tau*.004,(u,v)=>{
      const a=tau*u,turn=tau*i/3+23*a;
      return {a,h:waistHeight(p,a)+width*(.347*sin(turn)+.217*cos(tau*v)),
        d:base+width*(.35+.321*cos(turn)+.217*sin(tau*v)),rim:1,metal:i ? accent : lining,motion:.1};
    },false);
  } else {
    const wrap=kind===5 || kind===3,folded=wrap || kind===4;
    const rows=folded ? 24 : 10;
    for(let strip=0;strip<(kind===2 ? 2 : 1);strip++) d.sheet(120,rows,.983,width,(u,v)=>{
      const a=tau*u;
      const taper=kind===6 ? 1+.167*cos(2*a) : 1;
      const h=waistHeight(p,a)+width*taper*(.5-v+(kind===2 ? (strip-.5)*1.26 : 0));
      const folds=kind===4 ? .0028*cos(8*PI*v) : .0023*sin(6*PI*v+2.17*cos(a))+.0014*sin(11*PI*v+sin(3*a));
      const rib=kind===6 ? .0027*pow(abs(cos(9*a)),10) : 0;
      const dip=wrap ? .011*sin(a)*sin(PI*v) : 0;
      const metal=kind===7 || kind<=2 || kind===6 ? leather : kind===4 ? accent : 0;
      return {a,h:h+dip,d:base+.0017*sin(PI*v)+rib+(folded ? folds : 0),
        rim:width*min(v,1-v),tone:.965+(folded ? 52*folds : 0),motion:.073,metal};
    });
    if(kind===5) {
      for(const s of [-1,1]) d.sheet(112,4,1,.014,(u,v)=>{
        const a=tau*u;
        return {a,h:waistHeight(p,a)+s*.008*sin(a)+.005*(2*v-1),d:base+.0066,motion:.094,metal:s>0 ? lining : accent};
      });
    }
    if(kind===1 || kind===2 || kind===7) for(const offset of [-1,1]) {
      const a=angle+.424*offset;
      d.sheet(5,9,.013,width+.009,(u,v)=>({a:a+.096*(u-.5),h:waistHeight(p,a)+(width+.009)*(.5-v),
        d:base+.0034+.002*sin(PI*v),metal:leather,motion:.094}));
      if(kind===7) d.pocket(a+.39*offset,waistHeight(p,a)+.011,base+.019,.084,.097);
    }
  }
  const pin={a:frontAngle(angle),h:waistHeight(p,angle),d:base+.012};
  if(p.ribbon) end=min(end,ties(d,pin,p.ribbon));
  buckle(d,pin,clasp,width);
  return max(.6,end);
}
