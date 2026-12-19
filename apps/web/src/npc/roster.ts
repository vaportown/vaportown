export const traits = {
  sex:["Woman","Man"],
  stature:["Short","Mid-height","Tall"],
  build:["Lean","Athletic","Power"],
  frame:["Hip-led","Balanced","Shoulder-led"],
  face:["Oval","Angular","Round"],
  skin:["Light","Medium","Deep"],
  eye:["Brown","Hazel","Blue"],
  hair:["Espresso","Copper","Honey"],
  length:["Long","Mid","Short"],
  style:["Ponytail","Plait","Coil bun"],
  definition:["Soft","Defined","Strong"],
  expression:["Neutral","Half smile","Smile"],
  ratio:["Longer shin","Standard","Longer thigh"],
  footwear:["Barefoot","Trainers"],
  top:["Tee","Zip jacket","Sports bra"],
  bottom:["Leggings","Layered shorts","Spandex shorts"],
  palette:["Forest","Clay","Marine","Berry","Saffron","Graphite","Lagoon","Coral","Plum"],
  motion:["Walk","Squat","Arm raise","Calf raise","Squat pulse","Elbow bend","Chair","Sit on heels","Hero","Cat-cow","Tabletop"],
};
export const movements=["walk","squat","raise","calf","pulse","curl","chair","heels","hero","cat","table"];
export const names=[
  ["Ari","Liv","Mina","Zoe","Noa","Rae","Jules","Ivy","Tess"],
  ["Eli","Kai","Omar","Theo","Ravi","Jon","Max","Sam","Leo"],
];
export const casts=["Mixed","Women","Men"];
export type Profile = Record<keyof typeof traits,number>;

// Men choose between a bare chest and the same tee and jacket. Hair styles
// keep their profile index but read as a crop, a buzz cut and a bun.
const male:Partial<Record<keyof Profile,string[]>>={
  top:["Tee","Zip jacket","No top"],
  style:["Crop","Buzz cut","Man bun"],
};
export const label=(key:keyof Profile,p:Profile)=>(p.sex ? male[key] : undefined)??traits[key];
export const nameOf=(index:number,p:Profile)=>names[p.sex]![index]!;

// Each row is a complete stature x build grid. Across three rows the
// independent linear forms mod 3 cover every pair of three-level traits.
// Apparel bottoms and sex cycle through each group outside that design.
export function profile(index:number,row:number,cast=0):Profile {
  const a=index%3, b=(Math.floor(index/3)+a)%3, c=row;
  return {
    stature:a,build:b,frame:(a+2*b)%3,face:(a+b)%3,
    skin:(a+b+c)%3,eye:(b+2*c)%3,hair:(a+2*c)%3,
    length:(a+c)%3,top:(b+c)%3,bottom:(index+2*row+2)%3,
    sex:cast===0 ? (index+Math.floor(index/2)+row)%2 : cast-1,
    style:(a+b+2*c)%3,definition:(a+2*b+c)%3,expression:(a+2*b+2*c)%3,
    ratio:(c+1)%3,
    footwear:(index+c)%2,
    palette:(index+row*4)%9,motion:(index+row*4)%movements.length,
  };
}

export function sample(motion:string,cycle:number) {
  const wave=.5-.5*Math.cos(cycle*Math.PI*2);
  if(motion==="squat") return 83*wave;
  if(motion==="raise") return 138*wave;
  if(motion==="curl") return 114*wave;
  return 100*(cycle-Math.floor(cycle));
}
