import { MathUtils } from "three";
import { cutTops, cutBottoms, firstCutTop, firstCutBottom, type CutShape } from "./fitness-cut-book";
import type { Profile } from "./roster";

// Pattern indices refer to the two small atlases in npc-wardrobe.mjs.
// Jackets and trousers from a set can be worn separately.
export type Cut="jacket"|"shirt"|"tee"|"one-piece"|"dress"|"trousers"|"shorts"|"skirt";
export type Pattern={name:string;panel:number;cut:Cut;turnedWaist?:true;shape?:CutShape;hem?:number;waisted?:boolean};
export const firstTop=6,firstBottom=5;
export const tops:Pattern[]=[
  {name:"Double-breasted jacket",panel:0,cut:"jacket"},
  {name:"Suit jacket and tie",panel:2,cut:"jacket"},
  {name:"Dinner jacket",panel:3,cut:"jacket"},
  {name:"Field coat",panel:4,cut:"jacket"},
  {name:"Denim overalls",panel:5,cut:"one-piece"},
  {name:"Striped dress shirt",panel:6,cut:"shirt"},
  {name:"Tucked blouse",panel:7,cut:"shirt"},
  {name:"Cable-knit sweater",panel:8,cut:"shirt"},
  {name:"Piqué polo",panel:9,cut:"tee"},
  {name:"Crewneck tee",panel:10,cut:"tee"},
  {name:"Halter dress",panel:12,cut:"dress"},
  {name:"Floral dress",panel:13,cut:"dress"},
  {name:"Shift dress",panel:15,cut:"dress"},
];
// The tracker is a separate cut of the training garment. It has no
// texture-atlas panel. Keep the indices of the other tops unchanged.
export const trackerTop=firstTop+tops.length;
// Front edge and rear drop of the rib band, in the pattern's metres.
export const trackerHem={front:1.184,side:.006,drop:.023,width:.027};
export const supportHem={front:1.154,side:.012,width:.037};
const smooth=MathUtils.smoothstep;
export function chestHem(x:number,z:number,tracker:boolean) {
  return tracker ?
    trackerHem.front+trackerHem.side*smooth(x,.038,.138)-trackerHem.drop*(1-smooth(z,-.035,.065)) :
    supportHem.front+supportHem.side*smooth(x,.06,.16);
}
export function bandLine(x:number,z:number,tracker:boolean) {
  return chestHem(x,z,tracker)+.5*((tracker ? trackerHem : supportHem).width+.007*smooth(x,.05,.14));
}
export const bottoms:Pattern[]=[
  {name:"Suit trousers",panel:0,cut:"trousers"},
  {name:"Straight trousers",panel:2,cut:"trousers"},
  {name:"Jeans",panel:4,cut:"trousers"},
  {name:"Cargo pants",panel:11,cut:"trousers"},
  {name:"Wide-leg pants",panel:16,cut:"trousers",turnedWaist:true},
  {name:"Denim shorts",panel:17,cut:"shorts"},
  {name:"Pencil skirt",panel:7,cut:"skirt"},
  {name:"Full skirt",panel:14,cut:"skirt",turnedWaist:true},
];

export function goredSkirt(shape?:CutShape) {
  return shape==="kilt" || shape==="pleat";
}

type Pair={top:number;bottom:number;hemLength?:number};
export function waistedSet(p:Pair) {
  const top=cutTops[p.top-firstCutTop]?.shape;
  const skirt=cutBottoms[p.bottom-firstCutBottom]?.shape;
  return top==="bodice" && !p.hemLength && goredSkirt(skirt);
}

// The fitted bodice raises the line of the stay. On ordinary
// separates keep the full skirt's original front rise and rear pitch.
export const skirtRise=(p:Pair)=>waistedSet(p) ? 1.100 : 1.078;

export function patterns(p:Pick<Profile,"top"|"bottom"> & {hemLength?:number;legLength?:number}) {
  let top=tops[p.top-firstTop]??cutTops[p.top-firstCutTop];
  const complete=top?.cut==="dress" || top?.cut==="one-piece";
  let bottom=complete ? undefined : bottoms[p.bottom-firstBottom]??cutBottoms[p.bottom-firstCutBottom];
  if(top && (top.shape==="kurta" || top.shape==="obi" || top.shape==="shawl" || top.shape==="gambeson"))
    top={...top,hem:1.002};
  if(top?.shape==="bodice") top={...top,hem:1.043,waisted:waistedSet(p)};
  if(top && !complete && p.hemLength)
    top={...top,hem:[0,1.114,1.014,.922,.81,.691][p.hemLength]!};
  // The shorts pattern stops at the upper thigh. Draw a longer pair
  // from the uninterrupted denim trouser with the same leg grade.
  if(bottom?.cut==="shorts" && p.legLength) bottom={...bottom,panel:4,cut:"trousers"};
  return {top,bottom,complete};
}
