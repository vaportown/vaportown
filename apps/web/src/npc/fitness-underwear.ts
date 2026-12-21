import { MathUtils } from "three";
import { firstBottom, bottoms, trackerTop, patterns, bandLine } from "./fitness-patterns";
import type { Profile } from "./roster";

const {smoothstep:smooth,lerp}=MathUtils;

// Extend the wardrobe after the atlas and athletic garments. Each cut
// has a neutral chart in metres. Width is measured across the elastic.
// hold is the default fit of the upper band, take is the fraction removed
// from the relaxed circumference of the lower panel.
export const bras=[
  {kind:"contour",name:"Contour bra",hold:.68,width:.022,hem:1.166},
  {kind:"rib",name:"Ribbed bralette",hold:.45,width:.032,hem:1.155},
  {kind:"longline",name:"Longline bra",hold:.92,width:.044,hem:1.111},
  {kind:"bandeau",name:"Bandeau bra",hold:.73,width:.025,hem:1.161},
] as const;
export const briefs=[
  {kind:"classic",name:"Briefs",take:.062,width:.026,waist:.988,cover:.65},
  {kind:"high",name:"High-rise briefs",take:.071,width:.033,waist:1.057,cover:.83},
  {kind:"boxer",name:"Boxer briefs",take:.067,width:.036,waist:1.006,cover:.95},
  {kind:"trunk",name:"Trunks",take:.058,width:.032,waist:.978,cover:.84},
  {kind:"hipster",name:"Hipster briefs",take:.054,width:.019,waist:.967,cover:.74},
  {kind:"thong",name:"Thong with fit liner",take:.052,width:.016,waist:.982,cover:.34},
] as const;
export const trims=["By cut","Tonal","Contrast piping","Pointelle","Scalloped lace","Club stripes","Jacquard","Pin dots"];
export type Bra=typeof bras[number];
export type Brief=typeof briefs[number];
export type Underwear=Bra|Brief;
export const firstBra=trackerTop+1,firstBrief=firstBottom+bottoms.length;
export const braFor=(top:number):Bra|undefined=>bras[top-firstBra];
export const briefFor=(bottom:number):Brief|undefined=>briefs[bottom-firstBrief];
export const fittedTop=(top:number)=>top===2 || top===trackerTop || !!braFor(top);
export const fittedBottom=(bottom:number)=>bottom===2 || !!briefFor(bottom);

// Legacy layers use the same clearances and opaque backing as the sports
// knit. Keep the chosen cut for pattern grading, trim, and motion.
export function dressForm(p:Profile) {
  const top=fittedTop(p.top) ? 2 : p.top;
  const bottom=fittedBottom(p.bottom) ? 2 : p.bottom;
  return top===p.top && bottom===p.bottom ? p : {...p,top,bottom};
}

export function supportFit(p:Pick<Profile,"support"|"top">) {
  return [braFor(p.top)?.hold??.82,.38,.7,1][p.support]!;
}
// The fit layer controls the worn shape under a shirt or dress. It is
// independent of the visible cut, so switching the jacket does not
// overwrite the wearer's choice. Fitted tops supply their own support.
export const foundations=["Automatic",...bras.map(c=>c.name),"Sports bra","No bra"];
type Foundation=Pick<Profile,"sex"|"surface"|"top"|"bra">;
export function canChooseBra(p:Foundation) {
  return !p.surface && !p.sex && !fittedTop(p.top);
}
export function foundationTop(p:Foundation):number|undefined {
  if(p.surface) return;
  if(fittedTop(p.top)) return p.top===2 && p.sex ? undefined : p.top;
  if(p.sex || p.bra===6) return;
  if(p.bra===5) return 2;
  if(p.bra) return firstBra+p.bra-1;
  const top=patterns({top:p.top,bottom:0}).top;
  if(p.top===1 || top?.shape==="exo" || top?.shape==="flight") return 2;
  if(top?.panel===12) return firstBra+3;
  if(top?.shape==="bodice" || top?.shape==="gown") return firstBra+2;
  return firstBra;
}
export function supportLevel(p:Foundation & Pick<Profile,"support">) {
  const top=foundationTop(p);
  return top===undefined ? 0 : supportFit({top,support:p.support});
}

export function lowerPanel(p:Pick<Profile,"top"|"bottom">) {
  return patterns(p).complete ? undefined : briefFor(p.bottom);
}

export function ribEdge(cut:Bra,x:number,z:number) {
  const side=smooth(x,.038,.146);
  const rear=1-smooth(z,-.036,.05);
  if(cut.kind==="longline") return cut.hem+.015*side+.006*rear;
  return cut.hem+.008*side-(cut.kind==="rib" ? .016 : .009)*rear;
}
export function supportLine(top:number,x:number,z:number) {
  const cut=braFor(top);
  if(!cut) return bandLine(x,z,top===trackerTop);
  return cut.kind==="longline" ? 1.189+.009*smooth(x,.045,.152) :
    ribEdge(cut,x,z)+.5*cut.width;
}

// A signed distance to the scoop, wing, side and strap returns. The
// centre front and the back have different rises. Carry both boundaries
// across the shoulder at the same abscissa to avoid a twist in the tape.
function bodice(cut:Bra,x:number,y:number,z:number,neckline?:boolean) {
  const face=smooth(z,-.025,.102);
  const rear=1-face;
  const hem=ribEdge(cut,x,z);
  const wing=smooth(x,.113,.176);
  if(cut.kind==="bandeau") {
    const crown=1.327+.020*smooth(x,.014,.084)-.037*wing;
    const upper=lerp(1.282+.009*wing,crown,face);
    return Math.min(y-hem,upper-y,.179-x);
  }
  if(cut.kind==="longline") {
    const reach=smooth(y,1.278,1.446);
    const width=.072-.037*rear*(1-smooth(y,1.383,1.455));
    const scoop=Math.hypot(x,Math.min(0,y-1.413)*width/(.061+.012*face))-width;
    const outer=.18-.065*reach-.049*rear*Math.sin(Math.PI*reach);
    return Math.min(y-hem,scoop,outer-x,1.508-y);
  }
  const soft=cut.kind==="rib";
  const strap=soft ? .035 : .0195;
  const cross=smooth(y,1.355,1.45);
  const centre=lerp(soft ? .093-.024*rear : .101-.018*rear,soft ? .084 : .094,cross);
  const inner=centre-.5*strap;
  const apex=soft ? 1.292+.092*smooth(x,0,.103) : 1.273+.083*smooth(x,.003,.085);
  const back=(soft ? 1.262 : 1.225)+.026*smooth(x,.018,.14);
  const rim=lerp(back,apex,face);
  // Round the transition from the low wing into the strap. A box
  // corner here creates an abrupt change of tension at the back.
  const radius=lerp(soft ? .085 : .054,.032,face);
  const a=x-inner,b=rim-y;
  const neck=Math.max(a,b)+Math.max(0,radius-Math.abs(a-b))**2/(4*radius);
  const under=lerp(soft ? 1.26 : 1.235,soft ? 1.298 : 1.29,face);
  const pull=smooth(y,under,under+(soft ? .115 : .092));
  const outside=lerp(.179,centre+.5*strap,pull)-x;
  if(neckline!==undefined) return neckline ? neck : Math.min(y-hem,outside,1.513-y);
  return Math.min(y-hem,neck,outside,1.513-y);
}

export function waistEdge(cut:Brief,x:number,z:number) {
  const front=smooth(z,.049,.122),back=1-smooth(z,-.07,.003);
  const side=smooth(x,.04,.169);
  const high=cut.kind==="high";
  return cut.waist-(high ? .012 : -.006)*side+(high ? .005 : .013)*back-(high ? .006 : .014)*front;
}

// Grade each side of the gusset separately from the convex outside of
// the thigh. A horizontal slice here would make two extra cuffs. The
// rising front and the longer back meet on the outside seam.
function bottom(cut:Brief,x:number,y:number,z:number,male:boolean) {
  const crest=waistEdge(cut,x,z);
  const front=smooth(z,male ? .005 : -.023,male ? .114 : .095);
  const inside=1-smooth(x,.036,.119);
  const side=smooth(x,.128,.194);
  if(cut.kind==="boxer" || cut.kind==="trunk") {
    const hem=(cut.kind==="boxer" ? .689 : .757)+.023*inside+.005*side-.008*(1-front);
    return Math.min(crest-y,y-hem);
  }
  const low=cut.kind==="hipster" || cut.kind==="thong";
  const high=cut.kind==="high";
  const thigh=smooth(x,0,male ? .165 : .182);
  const slope=low ? .076 : high ? .139 : .119;
  const rise=(low ? .799 : .814)+slope*thigh;
  const arc=smooth(x,low ? .104 : .079,male ? .183 : .207);
  const seat=(low ? .789 : .812)+.006*inside+(low ? .069 : .107)*arc;
  const line=lerp(seat,rise,front);
  return Math.min(crest-y,y-line);
}
export function underwearCut(cut:Underwear,male:boolean,x:number,y:number,z:number,neckline?:boolean) {
  return "hem" in cut ? bodice(cut,Math.abs(x),y,z,neckline) : bottom(cut,Math.abs(x),y,z,male);
}


// The outer piece has its own three bindings. It is cut *on* the
// opaque liner, so every sample has a corresponding point on that
// moving surface including under the saddle and between the thighs.
export function thongEdge(cut:Brief,x:number,y:number,z:number) {
  const ax=Math.abs(x),depth=waistEdge(cut,ax,z)-y-.006;
  const front=smooth(z,-.019,.085);
  const width=lerp(.015+.068*smooth(y,.883,.995),
    .036+.104*smooth(y,.803,.978),front);
  const side=.023+.006*front-depth;
  const inward=width-ax;
  const turn=.034;
  const line=Math.max(side,inward)+Math.max(0,turn-Math.abs(side-inward))**2/(4*turn);
  return Math.min(depth,line,y-.814);
}
