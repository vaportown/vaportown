// The wearer has a default metal and stone. A local choice of zero
// inherits that finish even after a later change to the whole set.
export const metals=["Silver","Gold","Rose gold","Platinum","Titanium","Black steel","Copper","Brass","Oxidized silver","Steel"];
export const gems=["Diamond","Emerald","Sapphire","Ruby","Amethyst","Citrine","Rose quartz","Onyx","Turquoise","Opal","Pearl"];
const matchMetal=["Match set",...metals],matchGem=["Match set",...gems];
const finishes=["Polished","Brushed","Hammered","Satin"];
const bands=["None","Comfort band","Stacked bands","Signet","Solitaire","Halo","Pavé","Crossover","Ribbed","Open ends"];
const bracelets=["None","Bangle","Bangle stack","Cuff","Curb chain","Tennis","Beads","Woven cord","Wrap","Watch","Glow tube","Layered lights","LED cuff"];
const widths=["Medium","Slim","Bold","Wide"];
export const fingers=["leftThumb","leftIndex","leftMiddle","leftRing","leftPinky",
  "rightThumb","rightIndex","rightMiddle","rightRing","rightPinky"] as const;
export const wrists=["leftWrist","rightWrist"] as const;
type Site=typeof fingers[number]|typeof wrists[number];

function settings<T extends Site>(sites:readonly T[],styles:string[]) {
  const result={} as Record<`${T}${""|"Metal"|"Gem"|"Size"}`,string[]>;
  for(const name of sites) Object.assign(result,{
    [name]:styles,[name+"Metal"]:matchMetal,[name+"Gem"]:matchGem,[name+"Size"]:widths,
  });
  return result;
}
export const ringOptions=settings(fingers,bands);
export const braceletOptions=settings(wrists,bracelets);
export const necklaceOptions={
  necklace:["None","Cable","Curb","Figaro","Rope","Snake","Tennis","Pearls","Collar","Double chain"],
  neckLength:["Choker","Collarbone","Princess","Matinee","Opera"],
  neckGauge:["Medium","Fine","Bold","Heavy"],
  pendant:["None","Bezel","Teardrop","Heart","Medallion","Locket","Tag","Star"],
  neckMetal:matchMetal,neckGem:matchGem,
};
const lobes=["None","Bead","Gem stud","Twin studs","Sleeper","Hoop","Wide hoop","Pavé hoop","Pearl drop","Teardrop","Climber","Stud and hoop"];
const helix=["None","Stud","Pair of studs","Ring","Double ring","Ear cuff"];
const nostril=["None","Bead","Gem stud","Ring","Double ring"];
const brow=["None","Barbell","Gem barbell","Ring","Twin rings"];
export const piercingOptions={
  leftEar:lobes,rightEar:["Match left",...lobes],
  leftHelix:helix,rightHelix:["Match left",...helix],
  leftNose:nostril,rightNose:nostril,septum:["None","Seam ring","Captive bead","Horseshoe","Gem hoop"],
  leftBrow:brow,rightBrow:brow,
  piercingSize:["Standard","Fine","Large","Statement"],piercingMetal:matchMetal,piercingGem:matchGem,
};
export const setOptions={metal:metals,finish:finishes,gem:gems};
export const jewelryOptions={...setOptions,...ringOptions,...braceletOptions,...necklaceOptions,...piercingOptions};
export type Jewelry=Record<keyof typeof jewelryOptions,number>;
export const bare=Object.fromEntries(Object.keys(jewelryOptions).map(key=>[key,key==="neckLength" ? 2 : 0])) as Jewelry;

export function materials(p:Pick<Jewelry,"metal"|"finish"|"gem">,metal:number,gem:number) {
  return {metal:metal ? metal-1 : p.metal,gem:gem ? gem-1 : p.gem,finish:p.finish};
}
function piece(p:Jewelry,name:Site) {
  return {
    ...materials(p,p[`${name}Metal`],p[`${name}Gem`]),
    style:p[name],size:p[`${name}Size`],
  };
}
export const ringAt=(p:Jewelry,side:number,digit:number)=>piece(p,fingers[5*side+digit]!);
export const braceletAt=(p:Jewelry,side:number)=>piece(p,wrists[side]!);
export const piercingAt=(p:Jewelry)=>materials(p,p.piercingMetal,p.piercingGem);
export function earAt(p:Jewelry,side:number) {
  return {
    lobe:!side || p.rightEar===0 ? p.leftEar : p.rightEar-1,
    helix:!side || p.rightHelix===0 ? p.leftHelix : p.rightHelix-1,
    nose:side ? p.rightNose : p.leftNose,brow:side ? p.rightBrow : p.leftBrow,
  };
}
export function pierced(p:Jewelry) {
  return !!(p.leftEar || p.rightEar>1 || p.leftHelix || p.rightHelix>1 || p.leftNose || p.rightNose ||
    p.leftBrow || p.rightBrow || p.septum);
}
export const necklaceAt=(p:Jewelry)=>materials(p,p.neckMetal,p.neckGem);
