import { type BufferGeometry, MathUtils } from "three";
import { drafting, frontAngle, type Drafting } from "./fitness-cut-draft";
import { type CutShape } from "./fitness-cut-book";
import { patterns } from "./fitness-patterns";
import { bib, breastplate, closeFront, harness } from "./fitness-cut-style";
import { wrapDress } from "./fitness-cut-wrap";
import { sewCollar } from "./fitness-cut-collar";
import type { Profile } from "./roster";

const {PI,cos,sin,abs,min,max}=Math;
const {smoothstep:smooth,lerp}=MathUtils;
const tau=2*PI;

const neck:Partial<Record<CutShape,number>>={
  camp:3,shawl:4,sailor:5,kurta:2,obi:6,gambeson:2,
  flight:2,exo:2,orbit:2,caftan:1,
};
const length:Partial<Record<CutShape,number>>={
  camp:.944,shawl:.823,sailor:.977,kurta:.624,obi:.857,gambeson:.761,cutaway:.654,
  belted:.819,flight:.961,exo:.952,orbit:.953,caftan:.798,
  apron:.659,gown:.964,wrap:.784,cascade:.992,
};

export function details(p:Profile) {
  const {top}=patterns(p);
  if(!top) return false;
  const s=top.shape;
  return !!(p.neckline || top.hem && top.hem<.91 || s && length[s]);
}

function longHem(d:Drafting,end:number,shape:CutShape|undefined,base:number) {
  // Draft from the waist. The liner and the overhanging skirt of a coat
  // then have room to move independently when the wearer sits down.
  const coat=shape==="cutaway",kurta=shape==="kurta",quilt=shape==="gambeson";
  const sideSplit=kurta || shape==="obi" || quilt;
  const high=coat ? 1.114 : shape==="obi" ? 1.078 : 1.063;
  const gap=coat ? .332 : shape==="shawl" ? .102 : 0;
  d.sheet(86,28,.982,high-end,(u,v)=>{
    // Put a closed panel's join at the back. Returning and piping
    // both sides of a UV cut would draw a false centre-front opening.
    const a=gap ? lerp(gap,tau-gap,u) : (u-.5)*tau;
    const s=abs(frontAngle(a));
    const side=abs(PI/2-s);
    const edge=coat ? lerp(1.015,end,smooth(s,.369,2.096)) : end;
    const h=lerp(high,edge,v);
    const split=sideSplit ? max(h-end-min(.188,.56*(high-end)),
      .16*side-.015*v*v) : 1;
    const vent=coat ? max(h-.924,.16*(PI-s)-.018*v) : 1;
    const crest=.5+.5*cos(14*a+v+.679*sin(4*a));
    const ease=quilt ? .002+.0038*crest : v*(.003+.009*crest+.004*sin(23*a-.89*v));
    const depth=base-.001+.012*smooth(v,0,.29)+ease;
    const join=gap ? 1 : smooth(high-h,0,.088);
    const vertical=gap ? .982*min(u,1-u) : 1;
    return {a,h,d:depth-.0021*(1-join),clip:min(split,vent),tone:lerp(1,.966,join),
      rim:min(vertical,gap ? high-h : 1,h-edge,split,vent),motion:.21+.79*join};
  },gap ? true : "loop");
}

function placket(d:Drafting,h:number,end:number,base:number,braid=false) {
  if(end>=h-.026) return;
  const width=braid ? .034 : .039;
  let sweep=0;
  d.sheet(14,Math.ceil((h-end)/.009),width,h-end,(u,v)=>{
    const y=lerp(h,end,v);
    if(u===0) sweep=width/d.radius(0,y,base);
    const fold=.00145*sin(PI*u);
    const trim=braid ? (.5+.5*cos(tau*(3*u+1.57*sin(v*68)*.07))) : 0;
    return {a:sweep*(u-.5),h:y,d:base+fold+.00118*trim,
      tone:.87+.287*trim,metal:.103*trim,motion:.264};
  });
}

function obi(d:Drafting,base:number) {
  // Double-wrapped sash above the hip. Separate turned ends of the
  // cloth fold out from the knot at the centre back.
  d.waist(1.082,.148,base+.011,.675);
  d.waist(1.093,.021,base+.016,1.44);
  for(const sign of [-1,1]) {
    d.sheet(16,12,.119,.109,(u,v)=>{
      const x=sign>0 ? u : 1-u;
      return {a:PI+sign*(.037+.777*x),h:1.073+(.5-v)*(.049+.082*x),
        d:base+.021+.037*sin(PI*x)*(.61+.39*sin(PI*v))+.004*sin(v*11+.82*x),
        tone:.882,motion:.49};
    });
    d.sheet(8,15,.066,.135,(u,v)=>({a:PI+sign*(.195+.28*v)+.417*(u-.5),
      h:1.09-.148*v-.021*u,d:base+.016+.019*sin(PI*v),tone:.743,motion:.78}));
  }
  d.sheet(11,12,.061,.08,(u,v)=>({a:PI+.44*(u-.5),h:1.116-.082*v,
    d:base+.036+.0126*sin(PI*u),tone:1.114,motion:.265}));
}

function quilting(d:Drafting,end:number,base:number) {
  // Each vertical channel has two stitched troughs. Keep an unpadded
  // strip under the fastening to avoid hiding its folded loops.
  d.sheet(142,35,.967,1.457-end,(u,v)=>{
    const a=lerp(.099,tau-.099,u),s=abs(frontAngle(a));
    const top=1.421+.06*smooth(s,.61,1.698);
    const h=lerp(top,end,v);
    const side=abs(s-PI/2);
    const hole=.122*(Math.hypot(side/.622,(h-1.296)/.172)-1);
    const fold=.5-.5*cos(34*tau*u+.862*sin(v*4));
    const hump=smooth(fold,.06,.91);
    return {a,h,d:base+.008*hump+.006*smooth(v,.43,.83),clip:hole,
      tone:.804+.22*hump,motion:.468};
  });
}

function stomacher(d:Drafting,base:number) {
  d.sheet(32,26,.231,.303,(u,v)=>{
    const x=u-.5;
    const a=(1.319-.509*v)*x;
    const h=lerp(1.314+.152*x*x,1.005+.081*abs(x),v);
    const cord=.5+.5*cos(14*PI*x);
    return {a,h,d:base+.0041+.002*cord,tone:.754+.147*cord,motion:.235};
  });
  for(const sign of [-1,1]) {
    d.sheet(8,36,.024,.369,(u,v)=>({a:sign*(.613-.201*v)+.16*(u-.5),
      h:1.354-.302*v,d:base+.009+.0023*sin(PI*u),tone:1.46,metal:.318,motion:.235}));
    for(let j=0;j<6;j++) {
      d.button(sign*(.26-.022*j),1.294-.047*j,base+.009,.0048,1.35,.88);
      if(j===5) continue;
      d.sheet(15,4,.071,.006,(u,v)=>({a:sign*(.26-.022*j)*(2*u-1),
        h:1.294-.047*(j+u)-.006*(v-.5),
        d:base+.01+.0016*sin(PI*v)+.0016*sign,tone:1.507,metal:.24,motion:.235}));
    }
  }
}

function orbital(d:Drafting,base:number) {
  for(const sign of [-1,1]) {
    d.sheet(18,23,.146,.228,(u,v)=>{
      const x=sign>0 ? u : 1-u;
      return {a:sign*(.162+.89*x+.24*v),h:1.427-.204*v+.041*x,
        d:base+.009+.0046*sin(PI*x)*sin(PI*v),tone:1.179,metal:.36,motion:.193,
        clip:min(.12*(.891+.64*v-x),.13*(1.15-.294*x-v))};
    });
    for(let j=0;j<4;j++)
      d.sheet(15,3,.096,.011,(u,v)=>({a:sign*.793+.61*(u-.5),h:1.303-.017*j-.01*v+.029*sign*u,
        d:base+.017+.001*sin(PI*v),tone:.521,metal:.217,motion:.193}));
  }
}

export function upperPattern(p:Profile,chart?:Parameters<typeof drafting>[0],garment?:BufferGeometry) {
  const d=drafting(chart);
  const {top,complete}=patterns(p);
  const s=top?.shape;
  const end=p.hemLength && top?.hem || s && length[s] || top?.hem || .979;
  const free=end<.907 && !complete || s==="apron";
  const open=s==="cutaway" || s==="shawl";
  const depth=.0066;
  const collar=p.neckline || (s && neck[s]) || 0;
  if(s==="wrap") wrapDress(d,collar,depth);
  else sewCollar(d,collar,s,depth,garment);
  if(free && !complete && s!=="gambeson") longHem(d,end,s,depth);
  switch(s) {
    case "camp":
      d.pocket(.541,1.309,depth,.103,.108,false);
      placket(d,1.374,end,depth);
      closeFront(d,2,end+.01,depth,1.37);
      break;
    case "shawl":
      for(const sign of [-1,1]) d.pocket(sign*.79,1.104,depth+.009,.127,.127,false);
      break;
    case "sailor": d.waist(max(end+.03,.99),.048,depth,.753);break;
    case "kurta":
      placket(d,1.479,1.210,depth,true);
      for(let i=0;i<4;i++) d.button(0,1.436-.064*i,depth+.0054,.0054,1.082,.48);
      break;
    case "obi": obi(d,depth);break;
    case "gambeson":
      quilting(d,end,depth);
      placket(d,1.445,end,depth+.004);
      closeFront(d,3,end+.014,depth+.005,1.45);
      break;
    case "cutaway":
      for(const sign of [-1,1]) for(let j=0;j<6;j++)
        d.button(sign*(.362+.013*j),1.293-j*.046,depth+.006,.0086,1.312,.87);
      break;
    case "belted":
      d.waist(1.047,.046,depth+.005);
      d.hardware(1.047,depth+.009);
      break;
    case "flight": harness(d,depth);closeFront(d,5,end,depth,1.46);break;
    case "exo": breastplate(d,depth);orbital(d,depth+.008);break;
    case "orbit":
      orbital(d,depth);
      closeFront(d,5,end,depth+.002,1.46);
      d.waist(1.002,.042,depth);
      break;
    case "caftan":
      placket(d,1.397,.745,depth,true);
      closeFront(d,3,.796,depth,1.416);
      d.waist(1.041,.061,depth+.009,1.163);
      d.hardware(1.041,depth+.012);
      break;
    case "apron": bib(d,max(end,.638),depth+.003);break;
    case "gown": stomacher(d,depth);break;
    case "cascade":
      d.waist(1.053,.048,depth,.642);
      d.button(.49,1.054,depth+.006,.0162,1.203,.648);
      break;
  }
  return {geometry:d.build(),end,depth,open,free};
}
