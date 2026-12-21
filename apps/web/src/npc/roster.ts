import { fitOption, fitOptions, neutralFit } from "./fitness-size";
import { beltOptions, tierOptions, capeOptions, costumeOptions, festivalDefaults } from "./fitness-costume-book";
import { matchPrint, printDefaults, printOptions, solidPrint } from "./fitness-print-book";
import { activityOptions, inactive } from "./fitness-activity-book";
import { cutOptions, cutTops, cutBottoms } from "./fitness-cut-book";
import { layerOptions } from "./fitness-cloth-presets";
import { headwear, hatColors, hatMaterials, hatFits, hatBrims, hatTrims, hatScales } from "./fitness-headwear";
import { inkOptions, unmarked } from "./fitness-ink-presets";
import { bare, braceletOptions, jewelryOptions, necklaceOptions, piercingOptions, ringOptions, setOptions } from "./fitness-jewelry-presets";
import { stanceOptions } from "./fitness-kinetic-stance";
import { cosmetics, freshFace } from "./fitness-makeup-book";
import { canChooseBra, foundations, foundationTop, bras, briefs, firstBra, firstBrief, trims, braFor, lowerPanel } from "./fitness-underwear";
import { scenes, sceneSet } from "./fitness-scenes";
import { headMovements } from "./fitness-gesture";
import { tops, bottoms, trackerTop, patterns } from "./fitness-patterns";
import { shoes, shoeColors, soleColors, shoeMaterials, shoeLaces, heelHeights, soleStyles } from "./fitness-shoes";
import { cuts, generatedCuts, longWaveStyle, shavedStyle, thinningStyle,
  crestHeights, sideFades, grooming, hairTextures, dyeColors, dyePatterns, dyeAmounts } from "./fitness-hair";
import { recordings } from "./fitness-capture";

export const crosswinds=[0,1.5,3,4.8,-3,-4.8];

const development=["By build","Subtle","Moderate","Strong"];
export const shoeOptions={
  shoeColor:shoeColors,shoeAccent:shoeColors,shoeMaterial:shoeMaterials,
  soleColor:soleColors,soleStyle:soleStyles,lacing:shoeLaces,heelHeight:heelHeights,
};
export const hatOptions={headwear,hatColor:hatColors,hatAccent:hatColors,hatMaterial:hatMaterials,
  hatFit:hatFits,hatBrim:hatBrims,hatTrim:hatTrims,hatScale:hatScales};
export const layerDefaults={...neutralFit,...printDefaults,...festivalDefaults,sleeveVolume:0,legVolume:0,costumeTrim:0,hemLength:0,legLength:0,neckline:0,sleeveShape:0,outer:0,outerLength:0,fastening:0,
  outerFabric:0,outerPalette:0,bottomFabric:0,bottomPalette:0};
export const traits = {
  ...stanceOptions,...fitOptions,...beltOptions,...tierOptions,...capeOptions,...costumeOptions,...printOptions,...activityOptions,...hatOptions,...cutOptions,...layerOptions,
  ...jewelryOptions,...inkOptions,...cosmetics,
  deltoids:development,arms:development,pectorals:development,back:development,
  core:development,quads:development,calves:development,
  intersections:["Shallow arc","Staggered","Wide arch","Reverse arc"],
  navel:["Oval","Round","Hooded","Narrow"],
  adiposity:["By volume","Low","Moderate","High","Full"],
  surface:["Clothed","Anatomy diagram"],
  sex:["Woman","Man"],
  stature:["Short","Mid-height","Tall"],
  build:["Lean","Athletic","Power"],
  frame:["Hip-led","Balanced","Shoulder-led"],
  face:["Oval","Angular","Round","Heart","Long","Square","Diamond","Tapered"],
  age:["Young adult","Adult","Mature","Older adult"],
  forehead:["Natural","Rounded","Sloping","Broad"],
  tip:["Natural","Upturned","Downturned","Round","Narrow"],
  nostrils:["Natural","Narrow","Wide","Raised","Lowered"],
  philtrum:["Natural","Defined","Shallow"],
  corners:["Natural","Raised","Lowered","Dimpled"],
  orbit:["Natural","Deep-set","Prominent"],
  opening:["Natural","Wide","Narrow","Rounded"],
  chin:["Natural","Short","Long","Cleft"],
  bridge:["Natural","Concave","Convex","Low","Straight"],
  eyelids:["Natural","Hooded","Uptilted","Downturned","Inner fold"],
  brows:["Natural","Angled","Low","Arched"],
  browHair:["Natural","Fine","Full","Feathered","Tapered"],
  lashes:["Natural","Short","Straight","Curled","Defined"],
  ears:["Natural","Small","Long lobes","Prominent"],
  asymmetry:["Symmetric","Subtle","Moderate","Distinct"],
  skin:["Light","Medium","Deep","Fair","Warm tan","Olive","Umber","Ebony"],
  nails:["Natural","Clear","Cranberry","Clay","Ink"],
  freckles:["None","Light","Scattered","Dense"],
  beard:["None","Shadow","Stubble","Heavy stubble"],
  lines:["Subtle","Smooth","Defined","Deep"],
  gaze:["Natural","Steady","Look left","Look right","Look at camera","Look down","Look up"],
  eye:["Brown","Hazel","Blue","Deep brown","Olive","Slate","Green","Amber"],
  pupil:["Medium","Small","Large"],
  hair:["Espresso","Copper","Honey","Black","Chestnut","Ash brown","Silver","Platinum"],
  length:["Long","Mid","Short"],
  crest:crestHeights,sideFade:sideFades,hairTexture:hairTextures,grooming,
  dye:dyeColors,dyePattern:dyePatterns,dyeAmount:dyeAmounts,
  style:["Ponytail","Plait","Coil bun","Waves","Loose curls","Tight curls",...cuts,...generatedCuts],
  definition:["Soft","Defined","Strong"],
  expression:["Neutral","Half smile","Smile","Attentive","Wry smile","Concerned","Focused","Surprised"],
  ratio:["Longer shin","Standard","Longer thigh"],
  footwear:shoes,...shoeOptions,
  top:["Tee","Zip jacket","Sports bra","Button-down","High-vis vest","Polo",...tops.map(t=>t.name),"Tracker vest",...bras.map(t=>t.name),...cutTops.map(t=>t.name)],
  sleeves:["Short","Above elbow","Three-quarter","Wrist"],
  bottom:["Leggings","Layered shorts","Spandex shorts","Chinos","Work trousers",...bottoms.map(t=>t.name),...briefs.map(t=>t.name),...cutBottoms.map(t=>t.name)],
  trim:trims,bra:foundations,
  wind:crosswinds.map(w=>w===0 ? "Still air" : Math.abs(w)+" m/s "+(w>0 ? "right" : "left")),
  ease:["Regular","Close","Relaxed","Loose"],
  glasses:["None","Smoke","Amber","Midnight","Tortoise","Wire"],
  chest:["Default","Slightly fuller","Fuller","Fullest"],
  waist:["Default","Slightly fuller","Fuller","Fullest"],
  hips:["Default","Slightly fuller","Fuller","Fullest"],
  thighs:["Default","Slightly fuller","Fuller","Fullest"],
  support:["By outfit","Light","Medium","Firm"],
  damping:["Default","Slow","Fast","Very fast"],
  softness:["Off","Low","Medium","High"],
  volume:["Base","Full waist","Full hips","Torso + thighs"],
  jaw:["Natural","Tapered","Broad","Prominent chin"],
  cheeks:["Natural","High","Full","Hollow"],
  spacing:["Natural","Close","Wide","Wider"],
  lips:["Natural","Fine","Full","Wide","Cupid’s bow"],
  nose:["Default","Narrow","Broad","Projected"],
  density:["Default","Sleek","Volume","Full"],
  headMotion:headMovements,
  gesture:["Follow activity","Relaxed","Spread fingers","Fist","Open and close","Point"],
  motion:[recordings.walk,"Squat","Arm raise","Calf raise","Squat pulse","Elbow bend","Chair","Sit on heels","Hero","Cat-cow","Tabletop",...Object.values(recordings).slice(1)],
};
export const movements=["walk","squat","raise","calf","pulse","curl","chair","heels","hero","cat","table",...Object.keys(recordings).slice(1)];
// Show gait, work, and exercise examples in the opening lineup. The
// following sets include every remaining action without repeating a row.
const order=["walk","talk","raise","pickup","run","squat","idle","jump","carry",
  "explain","listen","scan","hoist","curl","calf","pulse","chair","heels",
  "shrug","lean","hero","cat","table","brisk","sprint","backwards"]
  .map(key=>movements.indexOf(key));
export const names=[
  ["Ari","Liv","Mina","Zoe","Noa","Rae","Jules","Ivy","Tess"],
  ["Eli","Kai","Omar","Theo","Ravi","Jon","Max","Sam","Leo"],
];
export const casts=["Mixed","Women","Men"];
export type Profile = Record<keyof typeof traits,number>;

// The training tops have different cuts on the two rigs. Hair styles
// keep their profile index but read as a crop, a buzz cut and a bun.
const male:Partial<Record<keyof Profile,string[]>>={
  top:["Tee","Zip jacket","Training singlet",...traits.top.slice(3)],
  style:["Crop","Buzz cut","Man bun",...traits.style.slice(3)],
};
const shortLengths=["Grown out","Trimmed","Close"];
const growth=["Default","Sparse","Medium","Dense"];
export function label(key:keyof Profile,p:Profile) {
  if(key==="bra") {
    const id=foundationTop({...p,bra:0});
    return id===undefined ? foundations : ["Auto · "+traits.top[id]!,...foundations.slice(1)];
  }
  if(key==="length" && (p.style===thinningStyle || (p.sex && p.style===0) || (p.style>=6 && p.style<=10))) return shortLengths;
  if(key==="density" && (p.style===shavedStyle || p.style===thinningStyle)) return growth;
  return (p.sex ? male[key] : undefined)??traits[key];
}
export const nameOf=(index:number,p:Profile)=>names[p.sex]![index]!;

// Each row is a complete stature x build grid. Across three rows the
// independent linear forms mod 3 cover every pair of three-level traits.
// Apparel bottoms and sex cycle through each group outside that design.
export function profile(index:number,row:number,cast=0):Profile {
  const a=index%3, b=(Math.floor(index/3)+a)%3, c=row;
  const sex=cast===0 ? (index+Math.floor(index/2)+row)%2 : cast-1;
  const pick=(values:number[],step:number)=>values[(index+step*row)%values.length]!;
  return {
    adiposity:0,deltoids:0,arms:0,pectorals:0,back:0,core:0,quads:0,calves:0,
    stance:0,stanceArm:0,stanceSide:0,stanceWeight:0,
    ...inactive,...layerDefaults,fringeLength:(a+b)%3,
    headwear:0,hatColor:0,hatAccent:0,hatMaterial:0,hatFit:0,hatBrim:0,hatTrim:0,hatScale:0,
    ...bare,...unmarked,...freshFace,nails:0,freckles:0,beard:0,lines:0,
    crest:0,sideFade:0,hairTexture:0,grooming:0,dye:0,dyePattern:0,dyeAmount:0,
    intersections:pick([0,1,0,2,3,1,0,2,0],2),navel:pick([0,2,0,1,3,2,0,1,0],4),
    forehead:pick([0,0,3,1,2,1,0,3,2],2),tip:pick([0,1,3,2,4,0,0,3,1],4),
    nostrils:pick([0,2,1,3,0,4,3,0,2],2),philtrum:(a+2*c)%3,corners:pick([0,1,0,2,3,0,3,2,1],5),
    orbit:(a+b+c)%3,opening:pick([0,0,2,1,3,0,2,1,3],7),
    age:pick([0,1,0,2,0,1,3,0,1],5),chin:0,ears:0,
    bridge:pick([0,4,1,3,2,0,1,0,3],4),eyelids:pick([0,2,1,0,3,2,0,4,1],5),
    lashes:0,browHair:0,brows:pick([0,2,1,3,2,0,0,1,2],2),asymmetry:1+(index+row)%3,
    headMotion:0,gesture:0,wind:0,ease:0,chest:0,waist:0,hips:0,thighs:0,support:0,damping:0,
    sleeves:0,gaze:0,pupil:(b+2*c)%3,surface:0,jaw:0,cheeks:0,spacing:0,lips:0,
    fabric:0,glasses:0,trim:0,bra:0,softness:2,volume:0,nose:0,density:0,
    stature:a,build:b,frame:(a+2*b)%3,face:pick([0,3,5,6,1,4,2,7,3],2),
    skin:pick([0,5,2,1,4,7,3,6,1],4),eye:pick([0,5,3,2,1,0,4,6,7],2),hair:pick([4,0,3,1,5,4,6,3,0],4),
    length:(a+c)%3,top:(b+c)%3,bottom:(index+2*row+2)%3,
    sex,style:pick(sex ? [7,8,6,1,10,9,7,2,6] : [0,14,2,16,13,15,11,0,12],2),definition:(a+2*b+c)%3,expression:(a+2*b+2*c)%3,
    ratio:(c+1)%3,
    footwear:(index+c)%2,shoeColor:0,shoeAccent:0,soleColor:0,shoeMaterial:0,soleStyle:0,lacing:0,heelHeight:0,
    palette:(index+row*4)%9,motion:order[(index+row*9)%order.length]!,
  };
}

export function sample(motion:string,cycle:number) {
  const wave=.5-.5*Math.cos(cycle*Math.PI*2);
  if(motion==="squat") return 83*wave;
  // Start with the arms clear of the hips and keep the overhead endpoint.
  if(motion==="raise") return 10+128*wave;
  if(motion==="curl") return 114*wave;
  return 100*(cycle-Math.floor(cycle));
}

// Each preset changes clothing and accessories together. All body,
// hair, motion, and weather controls stay with the selected person.
export const outfits:Record<string,Partial<Profile>>={
  "Business suit":{top:6,bottom:5,fabric:7,palette:12,footwear:3},
  "Jacket and tie":{top:7,bottom:6,fabric:4,palette:12,footwear:3},
  "Black tie":{top:8,bottom:6,fabric:1,palette:12,footwear:4},
  "Field work":{top:9,bottom:8,fabric:6,palette:12,footwear:5,glasses:1},
  "Overalls":{top:10,bottom:7,fabric:4,palette:12,footwear:5},
  "Hi-vis":{top:4,bottom:4,fabric:6,palette:11,sleeves:3,footwear:5},
  "Office":{top:12,bottom:11,fabric:4,palette:12,footwear:6,glasses:5},
  "Polo and jeans":{top:14,bottom:7,fabric:0,palette:2,footwear:2},
  "Courtside":{top:15,bottom:10,fabric:2,palette:9,footwear:1,glasses:3},
  "Long skirt":{top:13,bottom:12,fabric:0,palette:12,footwear:5},
  "Floral dress":{top:17,bottom:2,fabric:0,palette:12,footwear:6},
  "Halter dress":{top:16,bottom:2,fabric:1,palette:3,footwear:6},
  "Shift dress":{top:18,bottom:2,fabric:5,palette:5,footwear:6,glasses:4},
  "Puff-sleeve dress":{top:43,bottom:25,fabric:17,palette:28,bottomPalette:29,footwear:31,
    sleeveVolume:2,legLength:1,legVolume:2},
  "Pleated midi":{top:43,bottom:28,fabric:28,palette:27,footwear:30,legLength:3,legVolume:2},
  "Crepe wrap":{top:40,fabric:28,palette:19,footwear:30,legLength:3},
  "Linen separates":{top:24,bottom:19,fabric:5,palette:15,bottomPalette:17,footwear:19},
  "Knit and slacks":{top:13,bottom:5,fabric:30,palette:16,bottomFabric:8,bottomPalette:6,footwear:35},
  "Track":{top:1,bottom:1,sleeves:0,palette:2,fabric:0,footwear:1},
  "Training":{top:0,bottom:0,sleeves:0,palette:6,fabric:0,footwear:1},
  "Field test":{top:trackerTop,bottom:2,palette:9,fabric:0,footwear:1},
  "Contour set":{top:firstBra,bottom:firstBrief,palette:8,fabric:1,footwear:0},
  "Ribbed set":{top:firstBra+1,bottom:firstBrief+4,palette:3,fabric:0,footwear:0},
  "Longline set":{top:firstBra+2,bottom:firstBrief+1,palette:0,fabric:2,footwear:0},
  "Bandeau and thong":{top:firstBra+3,bottom:firstBrief+5,palette:2,fabric:1,footwear:0},
  "Boxer set":{top:2,bottom:firstBrief+2,palette:9,fabric:0,footwear:0},
};
export function dress(source:Profile,name:string):Profile {
  if(!Object.hasOwn(outfits,name)) throw Error("Unknown outfit");
  return {...source,...layerDefaults,surface:0,glasses:0,sleeves:0,ease:0,...outfits[name]};
}

// Keep the balanced exercise groups intact. The three dressed casts
// pair outfits with the takes they need, including floor and box grips.
type Styling=[string,string,Partial<Profile>?];
const collections:Styling[][]=[
  [
    ["Polo and jeans","walk",{glasses:4,definition:2,palette:7}],
    ["Jacket and tie","talk",{style:9,beard:1}],
    ["Track","raise",{sleeves:3,footwear:1,palette:2}],
    ["Overalls","pickup",{style:13}],
    ["Courtside","run",{style:2,glasses:0}],
    ["Field work","squat",{glasses:0}],
    ["Business suit","scan",{hair:6,age:3,glasses:5}],
    ["Floral dress","idle",{style:14,wind:1}],
    ["Hi-vis","carry",{style:0}],
  ],[
    ["Office","talk",{style:14}],
    ["Jacket and tie","brisk",{style:8}],
    ["Business suit","idle",{beard:2}],
    ["Shift dress","scan",{style:15}],
    ["Long skirt","walk",{style:13}],
    ["Polo and jeans","backwards",{glasses:5}],
    ["Black tie","talk",{style:9}],
    ["Business suit","brisk",{style:7}],
    ["Office","carry",{style:11,bottom:9}],
  ],[
    ["Field work","carry",{style:13}],
    ["Hi-vis","hoist",{glasses:5}],
    ["Overalls","brisk",{palette:2}],
    ["Field work","pickup",{glasses:0}],
    ["Polo and jeans","backwards",{bottom:8,footwear:5}],
    ["Overalls","talk",{glasses:5}],
    ["Hi-vis","scan",{sleeves:2}],
    ["Field work","raise",{glasses:0,style:0}],
    ["Overalls","squat",{hair:0,style:7}],
  ],
];
// Keep scene links at set 6. These portraits pair each stature and
// build once, with separate choices for the wearer and the outfit.
export const lookbookSet=7;
const lookbook:Styling[]=[
  ["Puff-sleeve dress","idle",{stature:1,build:1,frame:1,definition:1,face:3,skin:5,hair:4,style:16,length:1,
    age:1,expression:1,palette:25,bottomPalette:26,fabric:28,stance:2,stanceArm:1,sleeveVolume:1,
    shoeColor:1,leftEar:8,rightEar:8,metal:1,lipColor:7,nails:1,gaze:4}],
  ["Jacket and tie","idle",{stature:2,build:1,frame:1,face:3,skin:5,hair:0,style:0,length:1,expression:0,
    fabric:7,stance:2,stanceArm:1,shoeColor:1,gaze:4,eye:0,tip:0,ease:1,age:1,
    palette:35,print:solidPrint,bottom:19,bottomPalette:36,bottomPrint:solidPrint}],
  ["Polo and jeans","idle",{stature:2,build:0,frame:1,skin:6,hair:3,style:7,stance:2,stanceArm:1,
    bottom:19,bottomFabric:8,fabric:9,palette:9,bottomPalette:36,print:solidPrint,bottomPrint:solidPrint,
    ease:1,footwear:19,shoeColor:8,leftWrist:9,gaze:1,age:2,expression:0,glasses:4}],
  ["Pleated midi","idle",{stature:1,build:0,frame:1,skin:1,hair:0,style:14,stance:2,stanceSide:1,
    stanceArm:1,shoeColor:9,age:1,lipColor:7,leftEar:4,rightEar:4,metal:1,nails:2,gaze:4,eye:3,
    expression:0,legVolume:1,sleeveShape:1,sleeveVolume:1,palette:35,bottomPalette:36}],
  ["Puff-sleeve dress","idle",{stature:0,build:1,skin:4,hair:0,style:2,fabric:17,palette:14,
    bottomPalette:15,print:30,printColor:22,printScale:6,printSeed:11,bottomPrint:matchPrint,
    stance:2,stanceArm:1,legVolume:3,chestEase:3,waistEase:3,shoeColor:1,lipColor:7,age:1,
    expression:0,gaze:4,eye:1,metal:1,leftEar:8,rightEar:8,leftWrist:1}],
  ["Knit and slacks","idle",{stature:0,build:2,skin:1,hair:5,style:0,length:1,stance:2,
    stanceArm:1,shoeColor:1,age:2,glasses:4,face:4,expression:1,ease:2,waistEase:3,hipEase:4,
    bottomPalette:14,bottomPrint:solidPrint}],
  ["Black tie","idle",{stature:1,build:2,skin:7,hair:0,style:10,stance:2,shoeColor:1,
    bottom:5,fabric:7,hipEase:4,waistEase:2,bottomPalette:14,bottomPrint:solidPrint,
    stanceSide:1,stanceArm:1,expression:1,gaze:4,eye:3}],
  ["Crepe wrap","idle",{stature:2,build:2,frame:2,skin:2,hair:3,style:5,age:1,stance:2,
    definition:1,lipColor:7,shoeColor:1,leftEar:5,rightEar:5,leftWrist:1,metal:1,gaze:4,eye:3}],
  ["Office","idle",{stature:0,build:0,frame:1,skin:0,style:11,length:2,hair:6,age:3,glasses:4,
    palette:15,bottomPalette:14,bottom:19,bottomPrint:solidPrint,footwear:27,shoeColor:1,
    stance:3,stanceArm:1,leftWrist:9,eye:1}],
];
export function castMember(index:number,set:number,cast:number) {
  const scene=set===sceneSet ? scenes[index] : undefined;
  if(scene) {
    const person=dress(profile(index,0,cast),scene.outfit);
    return {...person,...scene.person,motion:movements.indexOf(scene.action)};
  }
  const entry=(set===lookbookSet ? lookbook : collections[set-3])?.[index];
  if(!entry) return profile(index,set,cast);
  const [name,motion,options]=entry;
  const base=profile(index,0,cast);
  return {...dress(base,name),...options,motion:movements.indexOf(motion)};
}

// Previews are independent copies. Committing a choice changes only the
// selected profile, even when the same rig slots are used for the trio.
export function alternatives(source:Profile,mode:string) {
  const layer=source.top===1 || source.top>=3 || source.bottom===1 || source.bottom>=3;
  const shell=layer ? {} : {top:1};
  const option=(name:string,change:Partial<Profile>)=>({
    name,profile:{...source,...change,surface:0},
  });
  switch(mode) {
    case "business":
    case "factory":
    case "dresses":{
      const choices=mode==="business" ? ["Business suit","Jacket and tie","Office"] :
        mode==="factory" ? ["Overalls","Field work","Hi-vis"] : ["Shift dress","Floral dress","Halter dress"];
      return choices.map(name=>({name,profile:dress(source,name)}));
    }
    case "wind":{
      const cut=patterns(source);
      const p=cut.top || cut.bottom ? source : dress(source,"Long skirt");
      return [4,0,2].map(wind=>option(traits.wind[wind]!,{...p,wind}));
    }
    case "trim":{
      const cut=braFor(source.top) || lowerPanel(source) ? {} : {top:firstBra,bottom:firstBrief};
      return [3,4,6].map(trim=>option(traits.trim[trim]!,{...cut,trim}));
    }
    case "color":{
      const hair=source.style===shavedStyle ? {style:longWaveStyle} : {};
      return [3,4,7].map(dyePattern=>option(traits.dyePattern[dyePattern]!,{
        ...hair,dyePattern,dye:source.dye || 11,
      }));
    }
    case "piercings":{
      const ears={leftNose:0,rightNose:0,leftBrow:0,rightBrow:0,septum:0,rightEar:0,rightHelix:0};
      return [
        option("Climbers",{...ears,leftEar:10,leftHelix:1}),
        option("Drops",{...ears,leftEar:9,leftHelix:3,rightEar:9}),
        option("Hoops",{...ears,leftEar:5,leftHelix:4,rightHelix:1,leftNose:3,rightBrow:1,septum:2}),
      ];
    }
    case "jewelry":return [
      option("Pearl",{...bare,leftEar:8,necklace:7,neckLength:1,gem:10,leftRing:4,rightWrist:5}),
      option("Gold",{...bare,metal:1,leftEar:7,necklace:3,neckGauge:2,pendant:4,rightWrist:9,leftWrist:2,
        rightIndex:3,leftRing:5,leftMiddle:1}),
      option("Onyx",{...bare,metal:5,finish:1,gem:7,necklace:2,pendant:6,neckGauge:2,leftEar:4,
        leftHelix:2,leftWrist:8,rightWrist:6,rightThumb:1,rightRing:3}),
    ];
    case "tattoos":{
      const cut={top:2,ink:3,inkFlow:0};
      return [
        option("Koi",{...cut,inkArt:0,inkPalette:4,inkLine:0}),
        option("Garden",{...cut,inkArt:4,inkPalette:6,inkLine:1,inkFlow:1}),
        option("Mandala",{...cut,inkArt:5,inkPalette:1,inkLine:4}),
      ];
    }
    case "shoes":return [
      option("Low tops",{footwear:14,shoeColor:1,soleColor:2}),
      option("Boots",{footwear:23,shoeColor:7,soleColor:7}),
      option("Heels",{footwear:28,shoeColor:1,soleColor:8}),
    ];
    case "foundation":{
      if(!canChooseBra(source)) return [];
      // Applying the automatic choice keeps it automatic on the next
      // outfit. A fixed underlayer stays available in its own preview.
      const bra=source.bra===6 || source.bra===2 ? 0 : source.bra;
      const names=label("bra",source);
      return [6,2,bra].map(value=>option(names[value]!,{bra:value}));
    }
    case "sizing":return fitOption("waistEase",source) ? [1,0,4].map(size=>option(fitOptions.waistEase[size]!,{
      chestEase:fitOption("chestEase",source) ? size : source.chestEase,
      waistEase:size,
      hipEase:fitOption("hipEase",source) ? size : source.hipEase,
    })) : [];
    case "bras":return bras.slice(0,3).map((cut,i)=>option(cut.name,{top:firstBra+i}));
    case "briefs":
    case "shorts":{
      // A one-piece outfit hides the lower cut. Restore the fitted top
      // in all three slots so the comparison changes only the bottom.
      const top=patterns(source).complete ? 2 : source.top;
      const picks=mode==="briefs" ? [0,1,4] : [2,3,5];
      return picks.map(i=>option(briefs[i]!.name,{top,bottom:firstBrief+i}));
    }
    case "wardrobe":return [
      option("Office",{top:3,bottom:3,sleeves:3,palette:9,fabric:4,footwear:3}),
      option("Workshop",{top:4,bottom:4,sleeves:3,palette:11,fabric:6,footwear:5}),
      option("Training",{top:1,bottom:1,sleeves:0,palette:2,fabric:0,footwear:1}),
    ];
    case "physique":return [0,1,2].map(build=>option(traits.build[build]!,{
      build,definition:build===0 ? 1 : 2,frame:1,volume:0,adiposity:0,chest:0,waist:0,hips:0,thighs:0,
      deltoids:0,arms:0,pectorals:0,back:0,core:0,quads:0,calves:0,
    }));
    case "distribution":return [1,3,4].map(adiposity=>option(traits.adiposity[adiposity]!,{adiposity}));
    case "hair":return [14,source.style===longWaveStyle ? longWaveStyle : 12,13]
      .map(style=>option(traits.style[style]!,{style}));
    case "ease":return [1,0,3].map(ease=>option(traits.ease[ease]!,{...shell,ease}));
    case "fabric":return [0,1,4].map(fabric=>option(traits.fabric[fabric]!,{...shell,fabric}));
    case "weave":return [5,2,3].map(fabric=>option(traits.fabric[fabric]!,{...shell,fabric}));
    case "damping":return [1,0,3].map(damping=>option(traits.damping[damping]!,{
      damping,softness:source.softness || 2,
    }));
    default:return [];
  }
}

function controls<T extends Partial<typeof traits>>(catalog:T) {
  return Object.keys(catalog) as (keyof Profile)[];
}

export const sections: [string,(keyof Profile)[]][]=[
  ["Motion",["motion",...controls(stanceOptions),"headMotion","gesture","wind","softness","damping","support"]],
  ["Activities",controls(activityOptions)],
  ["Wardrobe",["top","bra","sleeves","bottom","fabric","trim","ease","palette","glasses"]],
  ["Sizing",controls(fitOptions)],
  ["Layers",["neckline","sleeveShape","sleeveVolume","hemLength","legLength","legVolume","bottomFabric","bottomPalette",
    "outer","outerLength","fastening","outerFabric","outerPalette"]],
  ["Belts",controls(beltOptions)],
  ["Skirt layers",controls(tierOptions)],
  ["Shoulder pieces",controls(capeOptions)],
  ["Costume",["costumeTrim",...controls(costumeOptions)]],
  ["Prints",controls(printOptions)],
  ["Headwear",controls(hatOptions)],
  ["Shoes",["footwear",...controls(shoeOptions)]],
  ["Body",["surface","sex","stature","build","frame","definition","ratio","volume","adiposity","chest","waist","hips","thighs"]],
  ["Muscle groups",["deltoids","arms","pectorals","back","core","intersections","navel","quads","calves"]],
  ["Face",["face","age","expression","jaw","chin","cheeks","forehead","lips","corners","philtrum","nose","bridge","tip","nostrils","ears","asymmetry"]],
  ["Eyes",["eye","pupil","spacing","orbit","opening","eyelids","lashes","brows","browHair","gaze"]],
  ["Skin",["skin","freckles","lines","nails"]],
  ["Makeup",controls(cosmetics)],
  ["Tattoos",controls(inkOptions)],
  ["Jewelry",controls(setOptions)],
  ["Piercings",controls(piercingOptions)],
  ["Rings",controls(ringOptions)],
  ["Bracelets",controls(braceletOptions)],
  ["Necklaces",controls(necklaceOptions)],
  ["Hair",["style","grooming","length","density","crest","sideFade","hairTexture","hair","dye","dyePattern","dyeAmount","beard"]],
];
