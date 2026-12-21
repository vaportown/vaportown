// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Road } from "./roads";
import type { RoadPath } from "./road-surface";
import type { TerrainSource } from "./terrain";

type End={x:number;z:number;ground?:boolean};
type Landing={height:number;ground:boolean};
type Span={a:End;b:End;length:number;terrain?:TerrainSource;first?:Landing;last?:Landing};
const length=(r:Road)=>Math.hypot(r.x2-r.x1,r.z2-r.z1);
const key=(r:Road)=>[r.x1,r.z1,r.x2,r.z2].join(",");
const abutment=(p:End,t:TerrainSource):Landing=>{
  const y=t.height(p.x,p.z);
  // A tile can stop in the middle of the water. Do not ramp down there.
  const ground=p.ground??y>=.7;
  return {height:Math.max(.7,y),ground};
};

// One continuous vertical alignment and pier schedule per crossing. The
// horizontal path has circular fillets, so map fractional progress on each
// link to the surveyed chainage. Adjacent links meet at the same station.
export class BridgeGrade {
  constructor(private span:Span,private from:number,private to:number,
    readonly blocked:(x:number,z:number)=>boolean){}

  height(t:TerrainSource,path:RoadPath,k:number,x:number,z:number) {
    const span=this.span;
    if(t!==span.terrain){
      span.terrain=t;
      span.first=abutment(span.a,t);
      span.last=abutment(span.b,t);
    }
    const a=span.first!,b=span.last!,length=span.length;
    const s=k<=0?this.from:k>=1?this.to:this.from+k*(this.to-this.from),back=length-s;
    const ground=Math.max(.7,t.height(x,z));
    // Carry the bank-to-bank grade across the void. A smooth crown adds
    // up to 6.4 m clearance on long spans. Its contribution to grade is
    // bounded at 8% between ground connections.
    const d=a.ground && b.ground ? s*back/Math.hypot(s,back) :
      a.ground?s:b.ground?back:Infinity;
    const rise=6.4*Math.sin(Math.min(Math.PI/2,d/(a.ground===b.ground?80:Math.min(80,length*2/Math.PI))));
    const bank=a.height+(b.height-a.height)*s/length;
    // Carry only the landing's crossfall onto the deck. Sampling that
    // slope one metre farther out could sample the river bed instead.
    if(d===0)return ground;
    const fade=Math.min(12,Math.abs(this.from-this.to)*.5);
    let camber=0;
    if(Math.min(s,back)<fade){
      const end=s<back?0:length;
      if((end===0?a:b).ground && (this.from===end || this.to===end)){
        const low=path.start.trim,high=path.length-path.end.trim;
        const edge=path.at(this.from===end?low:high),p=path.at(low+(high-low)*k);
        const side=(z-p.z)*p.u-(x-p.x)*p.v;
        const cross=Math.max(.7,t.height(edge.x-edge.v*side,edge.z+edge.u*side));
        camber=(cross-(end===0?a:b).height)*(1-Math.min(s,back)/fade);
      }
    }
    return Math.max(ground,bank+camber+rise);
  }

  // Half-open ownership avoids doubled columns at shared endpoints.
  piers(place:(k:number)=>void){
    const bays=Math.max(1,Math.round(this.span.length/34)),step=this.span.length/bays;
    const low=Math.min(this.from,this.to),high=Math.max(this.from,this.to);
    for(let i=Math.max(1,Math.ceil(low/step));i<bays && i*step<high;i++)
      place((i*step-this.from)/(this.to-this.from));
  }
}

export class BridgeGrades {
  private grades=new Map<string,BridgeGrade>();
  constructor(private connected:(x:number,z:number)=>Road[],
    private blocked:(x:number,z:number)=>boolean){}

  grade(r:Road){
    const id=key(r);
    if(this.grades.has(id))return this.grades.get(id)!;
    // Vector tiles split roads at tile boundaries and every 100 metres.
    // Trace either direction, irrespective of way name or stored winding.
    const links=[{id,from:0,to:length(r),length:length(r)}],seen=new Set([id]);
    const trace=(dir:number)=>{
      let road=r,s=dir<0?0:length(r),back=dir<0;
      for(;;){
        const x=back?road.x1:road.x2,z=back?road.z1:road.z2;
        const peers=this.connected(x,z).filter(q=>(q.kind==="path")===(r.kind==="path") &&
          key(q)!==key(road) && length(q)>.01);
        if(!peers.length)return {x,z,s};
        if(peers.length!==1 || !peers[0]!.bridge)
          return {x,z,s,ground:peers.some(p=>!p.bridge)};
        road=peers[0]!;
        const id=key(road);
        // Bound graph work for a closed loop or a malformed tile.
        if(seen.has(id) || seen.size>=512)return {x,z,s,ground:false};
        seen.add(id);
        back=Math.hypot(x-road.x2,z-road.z2)<.02;
        const end=s+dir*length(road);
        links.push({id,from:back?end:s,to:back?s:end,length:length(road)});
        s=end;
      }
    };
    const a=trace(-1),b=trace(1);
    // Canonicalize order before summing lengths. A pier exactly on a
    // seam must have the same owner when the next tile starts at the far end.
    const reverse=a.x>b.x || (a.x===b.x && a.z>b.z);
    const span={a:reverse?b:a,b:reverse?a:b,length:0};
    links.sort((p,q)=>(reverse?-1:1)*((p.from+p.to)-(q.from+q.to)));
    for(const l of links) {
      const start=span.length;
      span.length+=l.length;
      const forward=(l.to>l.from)!==reverse;
      this.grades.set(l.id,new BridgeGrade(span,forward?start:span.length,forward?span.length:start,this.blocked));
    }
    return this.grades.get(id)!;
  }
}
