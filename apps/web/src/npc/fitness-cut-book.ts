import { patterns, type Pattern } from "./fitness-patterns";
import type { Profile } from "./roster";

// Preserve the indices of the tracker and fitted underlayers. Each of
// the additional cuts has an opaque lining from the wardrobe atlas.
export const firstCutTop=24,firstCutBottom=19;
const upper=[
  {name:"Camp shirt",panel:10,cut:"tee",shape:"camp"},
  {name:"Puff-sleeve blouse",panel:7,cut:"shirt",shape:"puff"},
  {name:"Bell-sleeve blouse",panel:7,cut:"shirt",shape:"bell"},
  {name:"Shawl cardigan",panel:8,cut:"shirt",shape:"shawl"},
  {name:"Sailor top",panel:10,cut:"tee",shape:"sailor"},
  {name:"Stand-collar kurta",panel:8,cut:"shirt",shape:"kurta"},
  {name:"Obi wrap jacket",panel:8,cut:"shirt",shape:"obi"},
  {name:"Quilted gambeson",panel:8,cut:"shirt",shape:"gambeson"},
  {name:"Cutaway court coat",panel:2,cut:"jacket",shape:"cutaway"},
  {name:"Belted field jacket",panel:4,cut:"jacket",shape:"belted"},
  {name:"Flight suit",panel:5,cut:"one-piece",shape:"flight"},
  {name:"Plated exosuit",panel:5,cut:"one-piece",shape:"exo"},
  {name:"Orbital jacket",panel:8,cut:"shirt",shape:"orbit"},
  {name:"Caftan",panel:15,cut:"dress",shape:"caftan"},
  {name:"Apron dress",panel:15,cut:"dress",shape:"apron"},
  {name:"Court gown",panel:13,cut:"dress",shape:"gown"},
  {name:"Wrap dress",panel:13,cut:"dress",shape:"wrap"},
  {name:"High-low dress",panel:12,cut:"dress",shape:"cascade"},
  {name:"Balloon jumpsuit",panel:5,cut:"one-piece",shape:"jump"},
  {name:"Puff-sleeve bodice",panel:10,cut:"tee",shape:"bodice"},
] as const;
const lower=[
  {name:"Tapered slacks",panel:2,cut:"trousers",shape:"taper"},
  {name:"Flared trousers",panel:16,cut:"trousers",turnedWaist:true,shape:"flare"},
  {name:"Cropped trousers",panel:2,cut:"trousers",shape:"crop"},
  {name:"Gathered trousers",panel:16,cut:"trousers",turnedWaist:true,shape:"gather"},
  {name:"Pleated divided skirt",panel:16,cut:"trousers",turnedWaist:true,shape:"divided"},
  {name:"Knee breeches",panel:2,cut:"trousers",shape:"breeches"},
  {name:"Box-pleated kilt",panel:14,cut:"skirt",turnedWaist:true,shape:"kilt"},
  {name:"Wrap skirt",panel:14,cut:"skirt",turnedWaist:true,shape:"sarong"},
  {name:"Trumpet skirt",panel:7,cut:"skirt",shape:"trumpet"},
  {name:"Long pleated skirt",panel:14,cut:"skirt",turnedWaist:true,shape:"pleat"},
  {name:"Asymmetric skirt",panel:14,cut:"skirt",turnedWaist:true,shape:"bias"},
  {name:"Panelled utility pants",panel:11,cut:"trousers",shape:"utility"},
  {name:"Drop-crotch pants",panel:2,cut:"trousers",shape:"lowrise"},
] as const;
export type CutShape=(typeof upper[number]|typeof lower[number])["shape"];
export const cutTops:Pattern[]=[...upper],cutBottoms:Pattern[]=[...lower];

export const cutOptions={
  hemLength:["By cut","High waist","Waist","Hip","Longline","Thigh"],
  legLength:["By cut","Short","Knee","Mid-calf","Ankle","Full"],
  neckline:["By cut","Round band","Stand collar","Open lapel","Shawl collar","Sailor collar","Crossed bands"],
  sleeveShape:["By cut","Fitted","Straight","Puff","Bishop","Bell","Box","Lantern","High cuff"],
  sleeveVolume:["By cut","Slim","Full","Oversized","Sculptural"],
  legVolume:["By cut","Slim","Full","Oversized","Sculptural"],
  costumeTrim:["None","Contrast cuffs","Side stripe","Parade","Gilt band","Double braid"],
  outer:["None","Waistcoat","Bolero","Wrap","Bib apron","Tabard","Mantle","Surcoat","Cuirass","Utility harness","Broad sash"],
  outerLength:["By cut","Cropped","Waist","Hip","Thigh"],
  fastening:["By cut","Open","Buttons","Loop closures","Belt","Zip","Double-breasted"],
};

// A hidden edit has no effect on a cut that does not carry that piece.
export function cutOption(key:keyof Profile,p:Profile):boolean {
  const name:string=key;
  if(!Object.hasOwn(cutOptions,name) && name!=="outerFabric" && name!=="outerPalette") return true;
  if(p.surface) return false;
  const {top,bottom,complete}=patterns(p);
  const layer=p.outer;
  switch(name) {
    case "hemLength": return !!top && !complete;
    case "legLength": return complete || !!bottom;
    case "neckline": return !!top;
    case "sleeveShape":
    case "sleeveVolume": return !!top && (top.cut!=="dress" && top.cut!=="one-piece" || top.shape==="caftan" || top.shape==="gown");
    case "legVolume": return complete || !!bottom;
    case "costumeTrim": return !!top || !!bottom;
    case "outer": return true;
    case "outerLength": return layer>0 && layer<=7;
    case "fastening": return [1,2,3,5,6,7].includes(layer);
    default:return layer>0;
  }
}
