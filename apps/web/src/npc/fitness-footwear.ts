import type { Profile } from "./roster";

// The first six pairs are registered against the outfit atlas. Keep
// their saved IDs stable when adding cuts generated from the foot last.
export const atlasShoes=["Trainers","Court shoes","Oxfords","Leather shoes","Ankle boots","Flats"];
export const madeShoes=[
  "Footbed sandals","Vented clogs","Pool slides","Trail sandals","Flip-flops",
  "Distance runners","Retro runners","Canvas low tops","Canvas high tops","Court lows","Track shoes","Skate shoes",
  "Penny loafers","Boat shoes","Wingtip brogues","Buckle shoes",
  "Work boots","Shearling boots","Hiking boots","Riding boots",
  "Block heels","Stilettos","Wedges","Slingbacks","Ankle-strap heels",
  "Leather sandals","Slingback flats","Ballet flats","Chelsea boots","Knit trainers",
  "Parade boots","Western boots","Wrap sandals",
];
export const shoes=["Barefoot",...atlasShoes,...madeShoes];

const byCut="By style";
const colours={
  Black:0x201f20,Chalk:0xf7f5ef,Ivory:0xe8dcc1,Pebble:0xb8b7b1,Graphite:0x515257,
  Tobacco:0x805136,Wheat:0xca9257,Chocolate:0x492f27,Oxblood:0x72292a,
  Scarlet:0xc31825,Coral:0xe5674b,Lemon:0xf3cd40,Moss:0x697245,Pine:0x255645,
  Teal:0x238d90,Navy:0x253553,Cobalt:0x325fc1,Sky:0x8bc8e5,Lilac:0xb39ade,
  Plum:0x71416d,Blush:0xe6a8a7,Magenta:0xd73e86,
};
const soles={
  Black:0x262524,Chalk:0xf4f1eb,Ivory:0xe5d6b6,Gum:0xb77b3f,Cork:0xbd9065,Smoke:0x5f6061,
  Brown:0x57382b,Red:0xca1522,Orange:0xf56c32,Lime:0xc9df43,Ice:0x91c5d6,Pink:0xe18ba5,
};
export const shoeColors=[byCut,...Object.keys(colours)];
export const soleColors=[byCut,...Object.keys(soles)];
export const upperTones=[0,...Object.values(colours)];
export const soleTones=[0,...Object.values(soles)];
export const soleStyles=[byCut,"Slim","Platform","Lugged"];
export const shoeMaterials=[byCut,"Smooth leather","Patent leather","Suede","Canvas","Knit","Moulded foam","Nubuck"];
export const shoeLaces=[byCut,"Crossed","Straight","Rope","Elastic"];
export const heelHeights=[byCut,"35 mm","55 mm","75 mm","95 mm"];

export const bootCut=(id:number)=>id===5 || id===15 || (id>=23 && id<=26) || id===35 || id===37 || id===38;
export const raisedCut=(id:number)=>(id>=27 && id<=31) || id===39;
export const sandalCut=(id:number)=>(id>=7 && id<=11) || id===31 || id===32 || id===39;
export const laceCut=(id:number)=>(id>=12 && id<=18) || id===20 || id===21 || id===23 || id===25 || id===36;

export function shoeOption(key:keyof Profile,p:Profile):boolean {
  const id=p.footwear;
  if(p.surface || !id) return false;
  if(key==="shoeColor" || key==="soleColor") return true;
  if(key==="shoeAccent") return id<=4 || id>atlasShoes.length;
  if(key==="shoeMaterial") return id>atlasShoes.length;
  if(key==="soleStyle") return id>atlasShoes.length && !raisedCut(id);
  if(key==="lacing") return laceCut(id);
  if(key==="heelHeight") return raisedCut(id);
  return true;
}
