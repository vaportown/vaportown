import type { Profile } from "./roster";

// The cut sets construction, not identity or occupation. Keep every
// independent control at zero until the wearer overrides the cut.
export const hatCuts=[
  "Peaked cap","Bucket hat","Watch cap","Sun hat","Felt fedora","Beret","Flat cap",
  "Hard hat","Riding helmet","Circlet","Crown","Sun visor","Tied scarf","Wrapped turban","Pleated headwrap",
  "Cloche","Boater","Tricorn","Western hat","Pillbox","Fez","Bonnet",
  "Sallet","Lamellar helmet","Pointed hat","Winged helm","Sensor visor","Flight helmet",
  "Sunburst","Petal halo","Blossom buns","Fluted crown","Sculpted rolls","Flower circlet",
];
export const headwear=["None",...hatCuts];

const byCut="By style";
const colours={
  Black:0x212022,Chalk:0xf1eee5,Sand:0xd6bc90,Flax:0xc3935c,
  Smoke:0x74767a,Slate:0x424550,Navy:0x243655,Indigo:0x35499d,Sky:0x85c5e9,
  Teal:0x208789,Pine:0x265447,Moss:0x768050,Olive:0x595a41,
  Saffron:0xe1a02f,Tangerine:0xd36029,Scarlet:0xb3232a,Claret:0x682235,
  Rust:0x844125,Walnut:0x57362c,Violet:0x6648a3,Lilac:0xb09ade,
  Blush:0xe7adae,Rose:0xb63e6a,Gold:0xc59652,Silver:0xbac4c8,
};
export const hatColors=[byCut,...Object.keys(colours)];
export const hatTones=[0,...Object.values(colours)];
export const hatMaterials=[byCut,"Cotton twill","Felt","Rib knit","Woven straw","Leather","Silk","Polymer","Brushed metal"];
export const hatScales=[byCut,"Compact","Wide","Tall","Grand"];
export const hatFits=[byCut,"Low","High","Tilted","Swept back"];
export const hatBrims=[byCut,"Short","Wide","Curled","Downturned"];
export const hatTrims=[byCut,"Narrow band","Double band","Piping","Ribbon","Brooch","Braided cord","Gems"];

export const openCrown=(id:number)=>id===10 || id===11 || id===12 || id===27 || id>=29;
export const hatRise=[0,14,21,32,29,42,24,16,28,15,0,48,0,9,36,76,18,34,37,48,28,61,33,29,47,159,67,0,33,
  96,96,52,116,93,49];

const reach=[0,70,48,0,93,58,0,36,45,36,0,0,78,0,0,0,32,55,86,94,0,0,65,22,34,69,39,0,49,0,0,0,0,0,0];

export function brimSpan(p:Profile) {
  const span=reach[p.headwear]!;
  return span*([1,.697,1.263,1.063,.968][p.hatBrim]??1);
}


// Horizontal extent of the widest measured profile for a cut, plus
// the change of brim length. Separate this from vertical clearance:
// a wide brim requires more space between faces than a high crown.
const span=[0,185,278,206,373,304,229,187,227,197,199,203,188,192,209,210,
  244,297,338,377,186,197,249,246,289,323,312,249,252,
  407,387,334,251,271,287];

// Scale only the motif. The band, fitted frame, and support straps
// keep their measurements on the scalp regardless of ornament size.
const scale=[[1,1],[.846,.837],[1.149,1],[1,1.165],[1.142,1.157]] as const;
export function hatProfile(p:Profile) {
  return p.headwear>=29 ? scale[p.hatScale]??scale[0] : scale[0];
}
export function hatWidth(p:Profile) {
  const id=p.headwear;
  if(!id || p.surface) return 0;
  const gain=id===18 ? 1.74 : id===2 || id===4 || id===5 || id===16 || id===17 || id===19 || id===25 ? 2 : 0;
  return .001*(span[id]!*hatProfile(p)[0]+gain*(brimSpan(p)-reach[id]!));
}

export function hatHeight(p:Profile,hair=0) {
  if(!p.headwear || p.surface) return 0;
  // Allow for details above the shell, including the tied fan,
  // mounted crest, cap button, and steel comb.
  const id=p.headwear;
  const detail=id===15 ? 49 : id===24 ? 27 : id===23 ? 12 : id===21 ? 7 : id===8 ? 6 : 0;
  const extra=id>=29 ? (100+hatRise[id]!)*(hatProfile(p)[1]-1) : 0;
  const h=(hatRise[id]!+detail+extra+(p.hatFit===2 ? 13 : 6))*.001;
  return openCrown(p.headwear) ? Math.max(h,hair) : h;
}

// Portrait framing also needs a margin for the turn of a wide brim
// and the way a downward-facing head projects towards the lens.
export function hatRoom(p:Profile,hair=0) {
  if(!p.headwear || p.surface) return 0;
  const wide=.021+Math.max(0,hatWidth(p)-.307)/1.16;
  if(p.headwear===26) return Math.max(.116,hair);
  if(p.headwear===18) return Math.max(wide+.041,hatHeight(p,hair));
  if(p.headwear===29 || p.headwear===30) return Math.max(wide,hatHeight(p,hair)+.035);
  const pitch=p.motion===17 ? .059 : p.motion===18 || p.headMotion===2 ? .021 : 0;
  return Math.max(wide,hatHeight(p,hair))+pitch;
}

const brims=[1,2,4,5,7,8,9,12,16,17,18,19,22,23,24,25,26,28];
export function hatOption(key:keyof Profile,p:Profile):boolean {
  if(p.surface) return false;
  if(key==="headwear") return true;
  const id=p.headwear;
  if(!id) return false;
  if(key==="hatScale") return id>=29;
  return key!=="hatBrim" || brims.includes(id);
}