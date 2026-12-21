import type { Profile } from "./roster";
import type { FabricLayer } from "./fitness-fabric-presets";

// The block, repeat, palette, and process are independent. Block sizes
// below are square repeat lengths in mm, before rotation and scaling.
export const printFamilies=[
  ["Stripes and checks",[
    ["Chalk stripe",52],["Bengal stripe",78],["Mariner stripe",124],["Club stripe",172],
    ["Windowpane",74],["Gingham",62],["Tartan",156],["Glen check",124],
    ["Houndstooth",65],["Argyle",172],["Buffalo check",122],["Herringbone",66],
  ]],
  ["Geometry",[
    ["Polka dots",86],["Confetti",186],["Harlequin",172],["Chevron",103],
    ["Interlocking rings",122],["Hemp leaves",136],["Eight-point stars",154],["Scalloped waves",158],
    ["Folding fans",242],["Meander",86],["Stepped diamonds",179],["Deco rays",155],
  ]],
  ["Botanical",[
    ["Ditsy flowers",159],["Wild roses",268],["Peonies",352],["Island foliage",436],
    ["Daisies",204],["Poppies",279],["Climbing vines",243],["Fleur-de-lis",185],
    ["Paisley",249],["Damask",289],["Rose trellis",232],["Fern fronds",288],
  ]],
  ["Resist and dye",[
    ["Ikat diamonds",295],["Wax resist",239],["Tie-dye rings",412],["Indigo stitch",164],
    ["Marbled dye",485],["Ombre",624],["Ink wash",443],["Dip dye",287],
  ]],
  ["Wildlife and terrain",[
    ["Zebra",380],["Tiger",367],["Leopard",234],["Scales",144],["Woodland",481],
    ["Pixel camouflage",395],["Contours",432],["Cloud banks",384],
  ]],
  ["Symbols and fantasy",[
    ["Star chart",417],["Night sky",221],["Sun and moon",274],["Dragon scales",208],
    ["Snow crystals",217],["Knotwork",156],["Orbital",339],["Circuit board",241],
    ["Neon grid",268],["Festival sparks",239],["Cross-stitch",213],["Op art",297],
  ]],
] as const;
const blocks:[string,number][]=[];
for(const [,group] of printFamilies) for(const [name,mm] of group) blocks.push([name,mm]);
export const blockWidth=(id:number)=>blocks[id-1]![1]*.001;
const palettes=[
  ["Tonal",0,0,0],["Ink and ivory",0x201f2b,0xf9ead2,0x8f8182],
  ["Porcelain",0x123973,0x448bc0,0xf4f5ec],["Lacquer",0xb92020,0x27232b,0xe3aa51],
  ["Jade",0x20665e,0xe29a33,0xe6efdb],["Conservatory",0xb33054,0x203f33,0xf4b1a2],
  ["Winter",0xe6f3f8,0x8dc6e9,0x376ba8],["Orchard",0xe5791c,0x325034,0xe4d175],
  ["Charcoal",0x1f1f2b,0x525467,0x9599a8],["Fawn",0x22191d,0x924724,0xffd88a],
  ["Dusk",0x583677,0xc87465,0xc7b2de],["Coast",0x173958,0xef5445,0xfaf4db],
  ["Copper",0x894437,0xe1a367,0x44252a],["Sage",0x637048,0xd4caa1,0x29342e],
  ["Petal",0xf2a7c7,0xfff2e9,0x8b426c],["Festival",0xfe227b,0x04f9db,0xdfea3e],
  ["Ultraviolet",0x8470f9,0xec62ff,0x56ddfe],["Solar",0xfad666,0xff742a,0xfdf2c6],
  ["Gold",0xe7b347,0xa4611a,0xffeda8],["Platinum",0xe6ecef,0x887e8d,0xbcbfd2],
  ["Black",0x100f13,0x201e22,0x343037],["White",0xfdf9ee,0xe2ddd3,0xfffaf4],
  ["Pomegranate",0xab1634,0x531728,0xe57968],
] as const;
export const printPalette=(id:number)=>palettes[id]!;
export const repeatWidths=[1,.25,.5,.75,1.5,2,3,4];
export const angles=[0,15,30,45,60,90,135,180,-90,-45,-30,-15];
export const weights=[1,.18,.36,.55,.78];
const units=["By cut",...blocks.map(b=>b[0]),"Solid"];
export const solidPrint=units.length-1;
export const printFields={
  "":units,
  Color:palettes.map(k=>k[0] as string),
  Scale:["Natural","Quarter","Half","Three quarters","1.5×","Double","Triple","4×"],
  Angle:angles.map(v=>v+"°"),
  Repeat:["Straight","Half-drop","Brick","Mirror","Quarter turns","Diamond"],
  Finish:["Printed","Woven","Embroidery","Foil","Reflective","Sequins","Luminous","Discharge"],
  Strength:["Full","Faint","Soft","Medium","Strong"],
  Seed:Array.from({length:16},(_,i)=>String(i+1)),
};
export type PrintField=keyof typeof printFields;
export const printed={top:"print",bottom:"bottomPrint",outer:"outerPrint"} as const;
export type LayerKey=typeof printed[FabricLayer];
type PrintKey=`${LayerKey}${PrintField}`;
export const printSlots=Object.values(printed).flatMap(id=>
  (Object.keys(printFields) as PrintField[]).map(k=>[`${id}${k}` as PrintKey,printFields[k]] as const));
export const matchPrint=solidPrint+1;
const linked=[...units,"Match top"];
export const printOptions={
  ...Object.fromEntries(printSlots) as Record<PrintKey,string[]>,
  bottomPrint:linked,outerPrint:linked,
};
export function printAt(p:Profile,layer:FabricLayer) {
  const slot=printed[layer];
  const id=p[slot]===matchPrint ? printed.top : slot;
  const pattern=p[id];
  const key=(field:PrintField)=>p[`${id}${field}` as PrintKey];
  return {pattern,active:pattern>0 && pattern<solidPrint,color:key("Color"),scale:key("Scale"),
    repeat:key("Repeat"),angle:key("Angle"),finish:key("Finish"),weight:key("Strength"),seed:key("Seed")};
}
export const printDefaults=Object.fromEntries(printSlots.map(([k])=>[k,0])) as Record<PrintKey,number>;
