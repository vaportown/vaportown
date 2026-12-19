export const traits = {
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
  kit:["Training set","Shorts over tights","Zip jacket"],
  palette:["Forest","Clay","Marine","Berry","Saffron","Graphite","Lagoon","Coral","Plum"],
  motion:["Walk","Squat","Arm raise","Calf raise","Squat pulse","Elbow bend","Chair","Sit on heels","Hero","Cat-cow","Tabletop"],
};
export const movements=["walk","squat","raise","calf","pulse","curl","chair","heels","hero","cat","table"];
export const names=["Ari","Liv","Mina","Zoe","Noa","Rae","Jules","Ivy","Tess"];
export type Profile = Record<keyof typeof traits,number>;

// Each row is a complete stature x build grid. Across three rows the
// independent linear forms mod 3 cover every pair of three-level traits.
export function profile(index:number,row:number):Profile {
  const a=index%3, b=(Math.floor(index/3)+a)%3, c=row;
  return {
    stature:a,build:b,frame:(a+2*b)%3,face:(a+b)%3,
    skin:(a+b+c)%3,eye:(b+2*c)%3,hair:(a+2*c)%3,
    length:(a+c)%3,kit:(b+c)%3,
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
