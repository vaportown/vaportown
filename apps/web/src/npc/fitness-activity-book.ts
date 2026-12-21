import type { Profile } from "./roster";

export const activityOptions={
  action:["None","Hand-rolled cigarette","Filter cigarette","Vape","Chewing gum","Nicotine pouch","Glow stick","Light wand","Folding fan"],
  actionSide:["Left","Right"],
  actionTone:["By item","Graphite","Pearl","Copper","Teal","Poppy","Violet","Cobalt"],
  plume:["Natural","Off","Light","Dense"],
  fanLeaf:["Painted silk","Bamboo","Lace","Holographic"],
  fanOpen:["Flutter","Unfold","Open","Folded"],
  neckLight:["Off","Glow loop","Double loop","LED collar","Festival beads"],
  partyColor:["Ice","Lime","Aqua","Violet","Pink","Tangerine","Gold","Rainbow"],
  pulse:["Steady","Breathe","Chase","Alternating"],
};
export const inactive={action:0,actionSide:0,actionTone:0,plume:0,fanLeaf:0,fanOpen:0,neckLight:0,partyColor:0,pulse:0};

export function activityOption(key:keyof Profile,p:Profile) {
  if(!Object.hasOwn(activityOptions,key)) return true;
  if(p.surface) return false;
  if(key==="action" || key==="neckLight") return true;
  if(key==="partyColor" || key==="pulse")
    return p.neckLight>0 || p.action===6 || p.action===7 || (p.action===8 && p.fanLeaf===3)
      || p.leftWrist>=10 || p.rightWrist>=10;
  if(key==="fanLeaf" || key==="fanOpen") return p.action===8;
  if(!p.action) return false;
  if(key==="plume") return p.action<4;
  if(key==="actionTone") return p.action===3;
  return true;
}
