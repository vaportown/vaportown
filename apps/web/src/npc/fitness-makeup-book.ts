import type { Profile } from "./roster";

const shades=[
  ["Pearl",0xf6eeeb],["Champagne",0xffdc88],["Copper",0xde8243],["Rose",0xe686a3],
  ["Orchid",0xb579e6],["Sapphire",0x3053c6],["Teal",0x0cc1af],["Lime",0xc6f757],
  ["Cerise",0xed285d],["Citrine",0xf8af07],["Ice",0x83ccec],["Graphite",0x393542],
  ["Bronze",0xbf7e56],["Ink",0x171320],
] as const;
const pigments=shades.map(s=>s[0] as string);
const rouges=[
  ["Natural",0],["Sheer gloss",0],["Tea rose",0x9b4846],["Nude pink",0xb46969],
  ["Crimson",0x9e1025],["Brick",0x852a20],["Red orange",0xce3928],["Berry",0x75203c],
  ["Plum",0x541830],["Espresso",0x4b2425],["Black cherry",0x320f1e],["Midnight",0x15131f],
  ["Orchid",0x91376e],["Poppy",0xfa3658],
] as const;

export const cosmetics={
  lipColor:rouges.map(r=>r[0] as string),lipFinish:["Satin","Stain","Matte","Lacquer","Shimmer"],
  shadowColor:["None",...pigments],liner:["None","Fine","Wing","Graphic","Smudged"],
  glitter:["None","Cheekbones","Under eyes","Temples","Bridge","Upper lids","Freckles","Eye mask","Falling stars","Diagonal"],
  glitterColor:pigments,glitterFinish:["Metallic","Iridescent","Luminous","Pearlescent","Pigment"],
  glitterSize:["Mixed","Dust","Fine","Flakes","Chunky"],
  glitterAmount:["Scattered","Trace","Light","Dense","Full"],
  faceGems:["None","Tear drops","Brow arch","Sun crest","Temple fans","Constellation","Eye frame","Star shower","Forehead chain"],
  jewelColor:["Match glitter",...pigments],jewelScale:["Standard","Fine","Bold","Large"],
  makeupSide:["Both","Left","Right","Offset"],
};
export type Makeup=Record<keyof typeof cosmetics,number>;
export const freshFace=Object.fromEntries(Object.keys(cosmetics).map(k=>[k,0])) as Makeup;
export const shade=(id:number)=>shades[id]![1];
export const rouge=(id:number)=>rouges[id]![1];

export function makeupVisible(key:keyof Profile,p:Profile) {
  if(!Object.hasOwn(cosmetics,key)) return true;
  if(p.surface) return false;
  if(key==="lipFinish") return p.lipColor>=2;
  if(key==="makeupSide") return !!(p.glitter || p.faceGems);
  if(key==="jewelColor" || key==="jewelScale") return !!p.faceGems;
  if(key==="glitterColor") return !!(p.glitter || (p.faceGems && !p.jewelColor));
  if(key.startsWith("glitter") && key!=="glitter") return !!p.glitter;
  return true;
}
