import { MathUtils } from "three";
import { drafting, frontAngle, type Drafting } from "./fitness-cut-draft";
import type { Profile } from "./roster";

const {PI,cos,sin,abs,hypot,min,max,exp}=Math;
const {smoothstep:smooth,lerp}=MathUtils;
const tau=2*PI,bell=(x:number)=>exp(-x*x);

export function bib(d:Drafting,end:number,top=.017) {
  const tie=max(1.067,end+.015),height=1.325-end;
  const half=(h:number)=>.49+1.01*(1-smooth(h,tie-.039,1.31));
  // The ties take the strain at the waist. Ease the front into the
  // tape across several centimetres on either side, then release it
  // towards the hem. The two pockets share this same support.
  function panel(a:number,h:number) {
    const x=min(1,max(0,.5+.5*a/half(h)));
    const v=(1.325-h)/height;
    const taut=1-smooth(abs(h-tie),.015,.092);
    const fold=.0052*sin(tau*x)*v+.0034*cos(4*tau*x+v)*smooth(tie-h,.012,.112);
    const motion=.24+.76*smooth(tie-h,.016,.137);
    return {a,h,d:lerp(top+fold,.0049,taut),motion};
  }
  d.sheet(52,43,.521,height,(u,v)=>{
    const h=lerp(1.325,end,v),a=(2*u-1)*half(h);
    const lift=.012*smooth(abs(2*u-1),.857,1)*v**3;
    return panel(a,h+lift);
  });
  // Both straps run beneath the top corners of the bib. Measure
  // their width at the neck as well as on the broader shoulders.
  for(const sign of [-1,1]) {
    let span=0;
    d.sheet(6,42,.025,.39,(u,v)=>{
      const a=sign*lerp(.344,PI,1-v**1.625);
      const h=lerp(1.493,1.289,v**4);
      if(!u) span=.025/d.radius(a,h,top);
      return {a:a+(u-.5)*span,h,d:top+.0012-.0043*smooth(v,.912,1),
        tone:.914,motion:.23};
    });
  }
  d.sheet(92,8,1.05,.031,(u,v)=>{
    const a=tau*(u-.5),sewn=1-smooth(abs(a),1.31,1.773);
    const h=tie+.031*(.5-v)+.0017*cos(2*a+.29);
    const depth=.0048+.0042*sewn+.0011*sin(v*PI)+.00048*cos(3*tau*v-.94*sin(a));
    return {a,h,d:depth,tone:.897,rim:.031*min(v,1-v),motion:.24};
  },"loop");
  if(end>=.9) return;
  for(const sign of [-1,1]) {
    const length=min(.132,tie-end-.06);
    const center=sign*.352;
    const width=min(.636,.112/d.radius(center,tie-.088,top));
    d.sheet(16,16,.112,length,(u,v)=>{
      const a=center+width*(u-.5);
      const corner=smooth(abs(2*u-1),.68,1);
      const h=tie-.041-v*length+.009*corner*v**5;
      const support=panel(a,h);
      const turn=.00147*bell((v-.051)/.037);
      const volume=.0038*sin(PI*u)**2*(1-v*v);
      const tuck=1-smooth(v,.066,.091);
      return {...support,d:support.d+.0043+turn+volume,tone:1.013-.064*tuck};
    });
    // A narrow back tie turns downward from each side of the knot.
    d.sheet(7,18,.026,.149,(u,v)=>{
      const a=PI+sign*(.053+.28*v+.125*sin(1.38*PI*v))+.159*(u-.5);
      const h=tie-.007-v*(sign>0 ? .149 : .116)+sign*.007*(u-.5);
      return {a,h,d:.009+.008*sin(.78*PI*v)+.0021*sin(2*PI*u+.9*v),
        tone:.933,motion:.226+.73*v};
    });
  }
  d.sheet(10,9,.043,.034,(u,v)=>({
    a:PI+.235*(u-.5),h:tie+.034*(.5-v),
    d:.013+.0061*sin(PI*v)+.0022*abs(2*u-1),tone:1.047,motion:.23,
  }));
}

function sash(d:Drafting,depth:number) {
  for(const side of [0,1]) d.sheet(11,47,.11,.597,(u,v)=>{
    const angle=lerp(1.29,-PI/2,smooth(v,0,1));
    const a=(side ? PI-angle : angle)+(2*u-1)*.27;
    const lift=(2*u-1)*.039*sin(PI*v)*(side ? 1 : -1);
    const h=lerp(1.487,1.006,v)+lift;
    return {a,h,d:depth+.0058*sin(PI*u)+.0016*sin(4*PI*u+1.64*sin(5.6*v)),motion:.44};
  });
  d.button(-1.341,1.054,depth+.008,.014);
}

export function harness(d:Drafting,depth:number) {
  for(const sign of [-1,1]) for(const rear of [0,1]) {
    d.sheet(7,45,.046,.509,(u,v)=>{
      const h=lerp(1.492,.981,v);
      const t=1.487-.694*smooth(v,0,.346)+.197*smooth(v,.51,.92);
      return {a:sign*(rear ? PI-t : t)+.134*(2*u-1),h,d:depth+.0033*sin(PI*u),motion:.3};
    });
    if(!rear) d.hardware(1.313,depth+.005,sign*.795);
  }
  d.sheet(29,6,.281,.033,(u,v)=>({a:1.04*(2*u-1),h:1.234-.033*v,d:depth+.006,motion:.42}));
  d.hardware(1.217,depth+.008);
  d.waist(.995,.061,depth+.004);
  for(const sign of [-1,1]) d.pocket(sign*.83,1.032,depth+.011,.088,.125,true);
}

export function breastplate(d:Drafting,depth:number) {
  // The faulds articulate below the lowest fixed chest plate.
  for(let i=0;i<4;i++) d.sheet(50,7,.58,.072,(u,v)=>{
    const a=2.09*(2*u-1),front=cos(.74*a);
    return {a,h:1.129-.049*i-.058*v-.018*front,
      d:depth+.004+.0055*(1-v)+.004*front,tone:1.042-.058*i,metal:.63,motion:.235};
  });
  for(const sign of [-1,1]) {
    d.sheet(12,21,.167,.293,(u,v)=>{
      const h=1.389-.289*v-.032*u;
      const a=(sign>0 ? u : 1-u)*.917+.091;
      const t=sign*a;
      return {a:t,h,d:depth+.009+.013*sin(PI*v)*(.75+.25*cos(PI*u)),
        clip:.17*(.9-hypot(u-.5,1.72*(v-.5))),metal:.72,tone:1.13,motion:.21};
    });
    for(const h of [1.291,1.14,.98]) d.button(sign*.983,h,depth+.015,.0046);
  }
}

export function closeFront(d:Drafting,fastening:number,end:number,depth:number,neck:number) {
  if(fastening<2) return;
  if(fastening===4) {
    const h=max(1.044,end+.041);
    d.waist(h,.055,depth+.013);
    d.hardware(h,depth+.016);
    return;
  }
  const zip=fastening===5;
  const run=neck-end;
  if(run<.036) return;
  if(zip) {
    d.sheet(6,23,.021,run,(u,v)=>({a:(2*u-1)*.064,h:neck-run*v,
      d:depth+.009+.0018*bell((u-.5)/.167),tone:.55,metal:.68,rim:.02}));
    const count=Math.min(149,Math.ceil(run/.0054));
    for(let i=0;i<count;i++) d.sheet(2,1,.006,.0025,(u,v)=>({
      a:.052*(u-(i%2)),h:neck-run*(i+.27+.45*v)/count,d:depth+.012,tone:.96,metal:1,rim:1,
    }),false);
    d.sheet(2,4,.008,.038,(u,v)=>({a:(u-.5)*.065+.029*v,h:neck-.006-.038*v,d:depth+.015+.004*v,tone:1,metal:1}));
    d.button(0,neck-.007,depth+.013,.0068);
    return;
  }
  const count=max(1,Math.floor((run-.041)/(fastening===3 ? .062 : .082))+1);
  for(let i=0;i<count;i++) {
    const h=lerp(neck-.033,end+.035,count===1 ? .5 : i/(count-1));
    if(fastening===3) {
      for(const sign of [-1,1]) d.sheet(34,4,.132,.003,(u,v)=>{
        const a=sign*(.147-.12*cos(tau*u));
        return {a,h:h+.009*sin(tau*u)+.0025*(2*v-1),d:depth+.009+.0012*sin(PI*v),tone:1.4,rim:1};
      });
      d.button(0,h,depth+.009,.0079,.865,.53);
    } else if(fastening===6) {
      for(const sign of [-1,1]) d.button(sign*(.20+.105*(h-end)/run),h,depth+.008,.0082);
    } else d.button(.021,h,depth+.008,.0069);
  }
}

type Silhouette={kind:number;end:number;fastening:number;depth:number};
function bodice(d:Drafting,form:Silhouette) {
  const {kind,end,fastening,depth}=form;
  const bolero=kind===2,wrap=kind===3,tabard=kind===5,cape=kind===6,plate=kind===8;
  const surcoat=kind===7,closed=fastening!==1;
  const neck=wrap ? 1.348 : bolero ? 1.339 : cape ? 1.396 : plate || tabard ? 1.413 : 1.253;
  const loose=cape || tabard || surcoat;
  const panel=(u:number,v:number)=>{
    const crossing=wrap ? -.771*smooth(v,.02,.661) : fastening===6 ? -.397 : -.052;
    const gap=closed ? crossing : .104+.234*v*v+(bolero ? .229 : 0);
    const a=lerp(gap,tau-gap,u);
    const centre=min(u,1-u)*tau;
    const front=abs(frontAngle(a)),side=abs(PI/2-front);
    const top=lerp(neck,1.484,smooth(centre,-.14,.891))+.008*smooth(front,1.73,2.91);
    const lift=(bolero ? .067 : cape ? .142 : .014)*(1-smooth(front,0,1.21));
    const h=lerp(top,end+lift,v);
    const hole=.118*(hypot(side/(cape ? .518 : .618),(h-1.276)/(cape ? .112 : .153))-1);
    const openSeam=tabard ? .19*(side-.415*(1-smooth(h,1.085,1.303))) : 1;
    const split=surcoat ? max(h-.881,.158*(front-.034)-.032*(1-smooth(h,end,.875))) : 1;
    const overlap=u<.5 ? .0032*(1-smooth(centre,.06,-crossing+.25)) : 0;
    const hem=max(0,v-.29);
    const crease=(cos(15*a+.9*h)+.516*sin(23*a+.76*sin(9*h)))*.0047*hem;
    const ease=loose ? .008+.021*hem : .003*hem;
    const lay=cape ? (.041*sin(PI*v*.62)+.034*v)*smooth(front,.57,1.943) : 0;
    return {a,h,clip:min(hole,openSeam,split),d:depth+overlap+ease+lay+crease,
      tone:1,metal:plate ? .43 : 0,motion:plate ? .172 : 1};
  };
  d.sheet(88,42,.993,1.49-end,panel);
  if(plate) breastplate(d,depth);
  if(!loose && !plate && !bolero && !wrap && end<.971) {
    for(const sign of [-1,1]) d.pocket(sign*.852,1.056,depth+.009,.099,min(.102,1.044-end),false);
  }
  if(wrap) {
    // The wearer's left facing laps over the right and meets the tie.
    d.sheet(7,32,.038,.436,(u,v)=>{
      const q=panel(.044*u,v);
      return {...q,d:q.d+.0038,tone:.76};
    });
  }
  closeFront(d,fastening,end+.013,depth,neck);
}

export function outerPattern(p:Profile,chart?:Parameters<typeof drafting>[0]) {
  const d=drafting(chart),kind=p.outer;
  const end=p.outerLength && kind<=7 ? [0,1.142,1.013,.892,.707][p.outerLength]! :
    [0,.932,1.13,.827,.671,.719,.944,.691,.944,.94,.976][kind]!;
  const fastening=[1,2,3,5,6,7].includes(kind) && p.fastening ? p.fastening : [0,2,1,4,0,0,1,3,0,0,0][kind]!;
  const depth=.0112+[0,-.0018,.0039,.008][p.ease]!;
  if(kind===4) bib(d,end,depth);
  else if(kind===9) harness(d,depth);
  else if(kind===10) sash(d,depth);
  else bodice(d,{kind,end,fastening,depth});
  return {geometry:d.build(),end,free:kind===6 || kind===7 || kind===5,open:fastening===1,depth};
}
