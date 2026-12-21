import { fabrics } from "./fitness-fabric-presets";

export type Layer="top"|"bottom"|"outer";
const kits=[
  ["Forest",0x28654e,0x163b34],["Clay",0xc15b3c,0x492f31],["Marine",0x4d78ac,0x203b61],
  ["Berry",0xba5375,0x582a48],["Saffron",0xe6a632,0x353643],["Graphite",0x434456,0x222632],
  ["Lagoon",0x319497,0x104754],["Coral",0xe97562,0x732d40],["Plum",0x845683,0x392841],
  ["Oxford",0xc4d6ea,0x2e394c],["Sand",0xfff4df,0x95795a],["Slate",0x4c6274,0x212835],
  ["Original",0x493d42,0x25252c],["Black",0x272426,0x201f21],["White",0xf9f9f7,0xf2f4f2],
  ["Ivory",0xfbeed4,0xeee0c9],["Flax",0xc5ab87,0xc4aa8d],["Cognac",0x8d5838,0x794b33],
  ["Scarlet",0xd72e27,0xb82829],["Wine",0x751f36,0x631830],["Tangerine",0xf28335,0xe56520],
  ["Citrine",0xfedd45,0xfcd036],["Lime",0xbfee39,0x8fc937],["Pine",0x145743,0x0e4032],
  ["Olive",0x636844,0x52573b],["Teal",0x097d80,0x086467],["Ice blue",0xa8d7e0,0x8fbecc],
  ["Indigo",0x273674,0x202959],["Ultramarine",0x3055ca,0x2a49be],["Violet",0x603a97,0x472e72],
  ["Lilac",0xb69ce1,0x9d88d1],["Blush",0xf5b6bd,0xe8a7af],["Magenta",0xdb2881,0xb61866],
  ["Pewter",0x85868c,0x656871],["Old gold",0xc6a367,0xa98046],
  ["Midnight",0x101d31,0x101d31],
] as const;
export const palettes=kits.map(k=>k[0] as string);
export const toneAt=(p:{palette:number;bottomPalette?:number;outerPalette?:number},layer:Layer)=>{
  const override=layer==="bottom" ? p.bottomPalette : layer==="outer" ? p.outerPalette : 0;
  return kits[override ? override-1 : p.palette]![layer==="bottom" && !override ? 2 : 1];
};

const cloth=fabrics.map(f=>f.name);
const nextFabric=["Match outfit",...cloth],nextColor=["Match outfit",...palettes];
export const layerOptions={
  palette:palettes,fabric:cloth,bottomPalette:nextColor,bottomFabric:nextFabric,
  outerPalette:nextColor,outerFabric:nextFabric,
};
