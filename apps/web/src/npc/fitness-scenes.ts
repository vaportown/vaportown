import type { Profile } from "./roster";
import type { Lighting } from "./fitness-set";

// Separate roster slots let people revisit a shot without overwriting
// the profiles in the exercise, office, or workshop groups.
export const sceneSet=6;
type Scene={
  id:string;
  title:string;
  view:"face"|"one";
  action:string;
  outfit:string;
  lighting:Lighting;
  yaw:number;
  phase:number;
  person:Partial<Profile>;
  aperture?:number;
  pulse?:number;
};

const defaults:Partial<Profile>={
  skin:5,style:16,hair:4,face:3,eye:1,age:1,length:1,
  expression:1,definition:1,stature:1,build:1,ratio:1,frame:1,
  asymmetry:1,bridge:0,eyelids:0,brows:0,pupil:0,forehead:0,
  orbit:0,opening:0,nostrils:0,tip:0,corners:0,philtrum:0,
};
const curls={...defaults,skin:2,style:5,eye:3,hair:0,expression:0};
export const scenes:readonly Scene[]=[
  {id:"interview",title:"Interview",view:"face",action:"talk",outfit:"Business suit",
    lighting:"hall",yaw:.085,phase:.224,aperture:4,person:{...defaults,gaze:4}},
  {id:"platform",title:"Box carry",view:"one",action:"carry",outfit:"Hi-vis",
    lighting:"factory",yaw:1.04,phase:.525,person:curls},
  {id:"turn",title:"Head turn",view:"face",action:"scan",outfit:"Jacket and tie",
    lighting:"plaza",yaw:-.19,phase:.119,aperture:4,person:{...curls,headMotion:1,fabric:4,palette:11}},
  {id:"sprint",title:"Running stride",view:"one",action:"run",outfit:"Courtside",
    lighting:"path",yaw:1.14,phase:.475,person:{...defaults,style:0,hair:1,skin:4,face:0,age:0,
      build:0,glasses:0,frame:0,definition:2,expression:6,eye:4,wind:1}},
  {id:"wind",title:"Crosswind",view:"one",action:"walk",outfit:"Floral dress",
    lighting:"hall",yaw:-.36,phase:.21,person:{...defaults,skin:6,face:7,eye:0,style:12,hair:3,length:0,
      expression:4,wind:5,stature:2,build:0,nails:2}},
  {id:"recovery",title:"Impact recovery",view:"one",action:"squat",outfit:"Track",
    lighting:"window",yaw:.84,phase:.492,pulse:.104,
    person:{...curls,skin:1,hair:3,age:2,face:5,style:7,volume:3,build:2,waist:1,beard:2,softness:3}},
  {id:"reach",title:"Overhead reach",view:"one",action:"raise",outfit:"Training",
    lighting:"studio",yaw:.32,phase:.49,person:{...curls,skin:7,hair:3,style:10,build:2,
      definition:2,face:6,frame:2,expression:6,stature:2}},
  {id:"portrait",title:"Window light",view:"face",action:"idle",outfit:"Office",
    lighting:"window",yaw:-.28,phase:.132,aperture:5.6,person:{...defaults,skin:0,face:4,hair:6,style:14,
      glasses:5,age:3,eye:5,freckles:1,lines:2,gaze:4}},
  {id:"lift",title:"Overhead lift",view:"one",action:"hoist",outfit:"Field work",
    lighting:"factory",yaw:1.43,phase:.277,person:{...defaults,skin:1,face:1,eye:0,style:13,hair:0,
      expression:6,age:2,build:2,stature:0,glasses:0}},
];

export function sceneParams(index:number) {
  const s=scenes[index]!;
  const params=new URLSearchParams({
    view:s.view,set:String(sceneSet),person:String(index),phase:String(s.phase),
    yaw:String(s.yaw),lighting:s.lighting,
  });
  if(s.aperture) {
    params.set("lens","85");
    params.set("aperture",String(s.aperture));
  }
  if(s.pulse) {
    params.set("impact",s.pulse+","+s.phase);
    params.set("kick",".75");
    params.set("direction","0");
  }
  return params;
}
