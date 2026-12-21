// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Road } from "./roads";

const suffixes:Record<string,string>={
  street:"st",avenue:"ave",boulevard:"blvd",road:"rd",way:"way",lane:"ln",
  place:"pl",court:"ct",drive:"dr",terrace:"ter",highway:"hwy",
};
function canonical(name:string){
  return name.toLowerCase().replaceAll(".","").replace(/[a-z]+$/,s=>Object.hasOwn(suffixes,s)?suffixes[s]!:s);
}

// Bay roads are surveyed by TIGER, whose All Roads records omit one-way
// status. Only copy a direction if both quarters of the link match the
// same named, parallel street. A divided road with conflicting candidates
// or an edge of partial map coverage must keep its original behavior.
export function matchDirections(vectors:readonly Road[]){
  const streets=new Map<string,Road[]>();
  for(const r of vectors){
    if(!r.name || r.bridge || (r.kind!=="street" && r.kind!=="arterial"))continue;
    const key=canonical(r.name);
    let group=streets.get(key);
    if(!group)streets.set(key,group=[]);
    if(group.length<193)group.push(r);
  }
  return (r:Road):Road=>{
    if(!r.name || r.bridge || r.oneway || (r.kind!=="street" && r.kind!=="arterial"))return r;
    const group=streets.get(canonical(r.name));
    if(!group || group.length>192)return r;
    const dx=r.x2-r.x1,dz=r.z2-r.z1,len2=dx*dx+dz*dz;
    let dir:1|-1|undefined,first=false,last=false;
    for(const line of group){
      const u=line.x2-line.x1,v=line.z2-line.z1,size=u*u+v*v;
      const dot=u*dx+v*dz;
      if(dot*dot<.94*len2*size || !size)continue;
      for(const t of [.25,.75]){
        const x=r.x1+t*dx-line.x1,z=r.z1+t*dz-line.z1;
        const h=(u*x+v*z)/size;
        if(h<0 || h>1 || (x-u*h)**2+(z-v*h)**2>7**2)continue;
        if(!line.oneway || line.noCars)return r;
        const sign=(dot>0?line.oneway:-line.oneway)>0?1:-1;
        if(dir && dir!==sign)return r;
        dir=sign;
        if(t<.5)first=true;else last=true;
      }
    }
    return dir && first && last?{...r,oneway:dir}:r;
  };
}
