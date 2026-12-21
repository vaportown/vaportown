// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { BridgeGrades, type BridgeGrade } from "./bridge-grade";
import type { Road, RoadsSource } from "./roads";

// Coordinates are local metres. TIGER stores quarter-metres, and projecting a
// vector tile can perturb the last digits of an otherwise shared endpoint.
export const nodeKey = (x:number,z:number) => Math.round(x*100)*67108864 + Math.round(z*100);
export const sidewalk = (r:Road) => !r.bridge && (r.kind==="arterial" || r.kind==="street");
export const pavement = (w:number) => .62+1.23*Math.max(0,Math.min(1,w-2));

export interface Station {
  x:number; z:number; u:number; v:number; w:number;
}

interface Arm extends Station {
  road:Road;
  length:number;
}

function arm(r:Road, back=false):Arm {
  const dx = r.x2-r.x1, dz = r.z2-r.z1, length = Math.hypot(dx,dz);
  const k = (back ? -1 : 1)/(length || 1);
  return {road:r,x:back?r.x2:r.x1,z:back?r.z2:r.z1,u:dx*k,v:dz*k,w:r.width/2,length};
}

const along = (a:Station,d:number) => ({x:a.x+a.u*d,z:a.z+a.v*d,u:a.u,v:a.v,w:a.w});

export interface Join {
  arm:Arm;
  cut:number;
  radius:number;
  angle:number;
  width:number;
  trim:number;
  next?:Station;
  closed?:boolean;
  landing?:boolean;
  cross?:Road;
}

const arc = (j:Join) => Math.abs(j.angle)*j.radius;

function section(j:Join,d:number) {
  const a = j.arm;
  const turn = j.angle-Math.sign(j.angle)*d/j.radius;
  const c = Math.cos(turn), s = Math.sin(turn);
  const forward = j.cut-j.radius*Math.abs(s), side = Math.sign(turn)*j.radius*(1-c);
  return {
    x:a.x+a.u*forward-a.v*side, z:a.z+a.v*forward+a.u*side,
    u:a.u*c+a.v*s, v:a.v*c-a.u*s,
    w:a.w+(j.width-a.w)*Math.max(0,1-d/arc(j)),
  };
}

// Each link owns half of the circular fillet at either end. Splitting at
// the angle bisector gives both meshes the same tangent and cross section,
// even if opposite sides are loaded at different levels of detail.
export class RoadPath {
  readonly length:number;
  constructor(readonly start:Join,readonly end:Join,readonly grade?:BridgeGrade) {
    this.length = start.arm.length-start.cut-end.cut+arc(start)+arc(end);
  }

  at(s:number):Station {
    if(s<arc(this.start)) return section(this.start,Math.max(0,s));
    const back = this.length-s;
    if(back<arc(this.end)) {
      const p = section(this.end,Math.max(0,back));
      p.u *= -1; p.v *= -1;
      return p;
    }
    const p=along(this.start.arm,this.start.cut+s-arc(this.start));
    const reach=Math.min(14,this.length*.45);
    if(!this.start.cut && s<reach)p.w+=(this.start.width-p.w)*(1-s/reach);
    if(!this.end.cut && back<reach)p.w+=(this.end.width-p.w)*(1-back/reach);
    return p;
  }

  // Invert the centreline for a car or deck-edge point. On an arc the
  // radial angle gives the station independently of the lane offset.
  fraction(x:number,z:number){
    const distance=(j:Join)=>{
      const {arm:a,radius,cut,angle}=j,dx=x-a.x,dz=z-a.z;
      const u=dx*a.u+dz*a.v;
      if(!radius || u>=cut)return arc(j)+u-cut;
      const v=dz*a.u-dx*a.v;
      return arc(j)-radius*Math.atan2(cut-u,radius-Math.sign(angle)*v);
    };
    const d=distance(this.start);
    const s=d<this.length-arc(this.end)?d:this.length-distance(this.end);
    return Math.min(1,Math.max(0,(s-this.start.trim)/(this.length-this.start.trim-this.end.trim)));
  }

  // Always include the exact tangent points, crosswalk edges, and seams.
  samples(detail:number) {
    const a = this.start.trim, b = this.length-this.end.trim;
    const samples = [a];
    const span = (to:number,turn=0) => {
      const from = samples[samples.length-1]!, distance = to-from;
      const count = Math.ceil(Math.max(distance/(detail===2 ? 3 : detail ? 6 : 18),
        Math.abs(turn)/(detail===2 ? .135 : detail ? .22 : .42)));
      for(let i=1;i<=count;i++) samples.push(i===count ? to : from+distance*i/count);
    };
    if(!detail) {
      span(b,Math.abs(this.start.angle)+Math.abs(this.end.angle));
      return samples;
    }
    const zebra = b-a-arc(this.start)-arc(this.end)>12;
    if(arc(this.start)) span(arc(this.start),this.start.angle);
    else if(zebra && a) span(a+2.7);
    if(arc(this.end)) span(this.length-arc(this.end));
    else if(zebra && this.end.trim) span(b-2.7);
    span(b,this.end.angle);
    return samples;
  }
}

// Some line layers run straight through a crossing without a vertex.
// Split at-grade links before deciding which endpoints need a fillet.
// Sweep on x and reject disjoint z intervals before solving the lines.
function crossings(roads:Road[]) {
  const spans=roads.filter(r=>!r.bridge &&
    (r.kind==="street" || r.kind==="arterial" || r.kind==="service"))
    .sort((a,b)=>a.x1-b.x1);
  const cuts=new Map<Road,number[]>();
  function split(r:Road,t:number) {
    if(t<=.00001 || t>=.99999) return;
    const list=cuts.get(r);
    if(list) list.push(t); else cuts.set(r,[t]);
  }
  for(let i=0;i<spans.length;i++) {
    const a=spans[i]!, dx=a.x2-a.x1, dz=a.z2-a.z1;
    // Bound work even if a malformed tile stacks all of its links.
    for(let j=i+1;j<spans.length && j<=i+512;j++) {
      const b=spans[j]!;
      if(b.x1>a.x2) break;
      if(Math.max(b.z1,b.z2)<Math.min(a.z1,a.z2) || Math.min(b.z1,b.z2)>Math.max(a.z1,a.z2)) continue;
      const u=b.x2-b.x1, v=b.z2-b.z1, det=dx*v-dz*u;
      if(Math.abs(det)<.0001) continue;
      const x=b.x1-a.x1, z=b.z1-a.z1;
      const t=(x*v-z*u)/det, k=(x*dz-z*dx)/det;
      if(t< -1e-8 || t>1+1e-8 || k< -1e-8 || k>1+1e-8) continue;
      split(a,t); split(b,k);
    }
  }
  const result=new Map<Road,Road[]>();
  for(const [r,times] of cuts) {
    const parts:Road[]=[];
    let {x1,z1}=r;
    for(const t of times.sort((a,b)=>a-b)) {
      const x2=r.x1+t*(r.x2-r.x1), z2=r.z1+t*(r.z2-r.z1);
      if(Math.hypot(x2-x1,z2-z1)<.03 || Math.hypot(r.x2-x2,r.z2-z2)<.03) continue;
      parts.push({...r,x1,z1,x2,z2});
      x1=x2; z1=z2;
    }
    parts.push({...r,x1,z1});
    result.set(r,parts);
  }
  return result;
}

// A street index assigns one nominal width to every link, even when
// several short links describe a single hairpin. Recognize repeated
// switchbacks by their spacing and curvature. Keep branch points fixed,
// fit one lane between the bends, and coalesce adjacent samples of an
// apex before fitting the tangent arcs. Never move survey data in place.
function switchbacks(roads:Road[],links:Map<Road,Road[]>) {
  type Knot={x:number;z:number;arms:Arm[];fixed:boolean};
  const nodes=new Map<number,Knot>(), candidates=new Set<Road>();
  for(const r of roads) {
    if(r.kind!=="street" || r.bridge || links.has(r) || Math.hypot(r.x2-r.x1,r.z2-r.z1)>24) continue;
    candidates.add(r);
    for(const a of [arm(r),arm(r,true)]) {
      const k=nodeKey(a.x,a.z), n=nodes.get(k);
      if(n) n.arms.push(a);
      else nodes.set(k,{x:a.x,z:a.z,arms:[a],fixed:false});
    }
  }
  if(candidates.size<7) return;
  for(const r of roads) {
    if(candidates.has(r)) continue;
    const a=nodes.get(nodeKey(r.x1,r.z1)), b=nodes.get(nodeKey(r.x2,r.z2));
    if(a) a.fixed=true;
    if(b) b.fixed=true;
  }
  const from=(r:Road)=>nodes.get(nodeKey(r.x1,r.z1))!;
  const to=(r:Road)=>nodes.get(nodeKey(r.x2,r.z2))!;
  for(const first of candidates) {
    const chain=[first], knots=new Set<Knot>();
    candidates.delete(first);
    for(const r of chain) for(const p of [from(r),to(r)]) {
      if(knots.has(p)) continue;
      knots.add(p);
      if(!first.name && p.arms.length>2) {p.fixed=true;continue;}
      for(const a of p.arms) {
        if(a.road.name!==first.name) p.fixed=true;
        else if(candidates.delete(a.road)) chain.push(a.road);
      }
    }
    if(chain.length<7) continue;
    let elbows=0;
    for(const p of knots) {
      if(p.arms.length!==2) {p.fixed=true;continue;}
      const a=p.arms[0]!,b=p.arms[1]!;
      if(Math.min(a.length,b.length)<6.5 && a.u*b.u+a.v*b.v>-.87) elbows++;
    }
    if(elbows<5) continue;
    for(const start of knots) {
      const group=[start];
      knots.delete(start);
      for(const p of group) for(const a of p.arms) {
        if(a.road.name!==first.name || a.length>6.5) continue;
        const q=from(a.road)===p ? to(a.road) : from(a.road);
        if(knots.delete(q)) group.push(q);
      }
      if(group.length<2) continue;
      const ends=group.filter(p=>p.fixed);
      if(ends.length>1) continue;
      const x=ends[0]?.x ?? group.reduce((sum,p)=>sum+p.x,0)/group.length;
      const z=ends[0]?.z ?? group.reduce((sum,p)=>sum+p.z,0)/group.length;
      if(group.some(p=>Math.hypot(p.x-x,p.z-z)>6.5)) continue;
      for(const p of group) {p.x=x;p.z=z;}
    }
    for(const r of chain) {
      let a=from(r), b=to(r);
      const flip=a.x>b.x;
      if(flip) [a,b]=[b,a];
      const direction=flip && r.oneway?{oneway:r.oneway===1?-1 as const:1 as const}:{};
      links.set(r,Math.hypot(b.x-a.x,b.z-a.z)<.03 ? [] :
        [{...r,...direction,x1:a.x,z1:a.z,x2:b.x,z2:b.z,width:3.8}]);
    }
  }
}

export class RoadNetwork {
  private readonly links:Map<Road,Road[]>;
  private readonly grades:BridgeGrades;
  private readonly nodes = new Map<number,Arm[]>();
  constructor(roads:Road[],private readonly source?:RoadsSource,
    private readonly bounds?:[number,number,number,number]) {
    const local=source?[]:roads;
    this.grades=new BridgeGrades((x,z)=>this.arms(x,z).map(a=>a.road),(x,z)=>{
      const nearby=source?.query(x-18,z-18,x+18,z+18)??local;
      return nearby.some(r=>{
        if(r.bridge)return false;
        const dx=r.x2-r.x1,dz=r.z2-r.z1;
        const k=Math.min(1,Math.max(0,((x-r.x1)*dx+(z-r.z1)*dz)/(dx*dx+dz*dz||1)));
        return (x-r.x1-k*dx)**2+(z-r.z1-k*dz)**2<(r.width/2+3.5)**2;
      });
    });
    this.links=crossings(roads);
    switchbacks(roads,this.links);
    for(const original of roads) for(const r of this.sections(original)) {
      if(r.x1===r.x2 && r.z1===r.z2) continue;
      for(const a of [arm(r),arm(r,true)]) {
        const id = nodeKey(a.x,a.z), bucket = this.nodes.get(id);
        if(bucket) bucket.push(a);
        else this.nodes.set(id,[a]);
      }
    }
  }

  sections(road:Road) {return this.links.get(road) ?? [road];}

  private arms(x:number,z:number) {
    const id = nodeKey(x,z), bounds = this.bounds;
    let arms = this.nodes.get(id) ?? [];
    // Midpoint ownership permits a long Census road to end beyond the
    // padded tile. Query that node only, without growing every tile query.
    if(this.source && bounds && (x<bounds[0] || z<bounds[1] || x>bounds[2] || z>bounds[3])) {
      arms = [];
      for(const r of this.source.query(x-.02,z-.02,x+.02,z+.02)) {
        if(nodeKey(r.x1,r.z1)===id) arms.push(arm(r));
        else if(nodeKey(r.x2,r.z2)===id) arms.push(arm(r,true));
      }
    }
    return arms;
  }

  private join(a:Arm):Join {
    const arms=this.arms(a.x,a.z);
    const join:Join = {arm:a,cut:0,radius:0,angle:0,width:a.w,trim:0};
    let next:Arm|undefined, sweep=Infinity, widest=a.w, count=0;
    for(const p of arms) {
      if(!p.length || (a.road.kind==="path") !== (p.road.kind==="path")) continue;
      const angle = Math.atan2(a.u*p.v-a.v*p.u,a.u*p.u+a.v*p.v);
      if(Math.abs(angle)<.001) continue;
      if(p.road.bridge!==a.road.bridge)join.landing=true;
      widest = Math.max(widest,p.w);
      const delta = angle<0 ? angle+2*Math.PI : angle;
      if(delta<sweep) {next=p;sweep=delta;}
      count++;
      if(p.road.name && p.road.name!==a.road.name && sidewalk(p.road)) join.cross = p.road;
    }
    if(!next) return {...join,closed:true};
    if(count===1) {
      const angle = (Math.PI-sweep)/2;
      if(Math.abs(angle)<.00001){
        if(a.w===next.w)return join;
        if(a.road.bridge || next.road.bridge)return {...join,width:(a.w+next.w)/2};
      }
      const tangent = Math.tan(Math.abs(angle));
      const cut = Math.min(a.length*.48,next.length*.48,Math.max(9,Math.min(32,widest*5*tangent)));
      const radius = cut/Math.max(.00001,tangent);
      // A turn tighter than the inside curb would fold triangles over
      // themselves. Let the junction apron take over in this case.
      if(radius>widest+pavement(widest) && Math.abs(angle)>.00001) {
        return {...join,cut,radius,angle,width:(a.w+next.w)/2};
      }
    }
    const stop = (p:Arm) => {
      let reach=widest+pavement(widest)+.8;
      for(const b of arms) {
        if((p.road.kind==="path") !== (b.road.kind==="path")) continue;
        const cos=p.u*b.u+p.v*b.v, sin=Math.abs(p.u*b.v-p.v*b.u);
        if(cos>0 && sin>.001) reach=Math.max(reach,(b.w+pavement(b.w)+(p.w+pavement(p.w))*cos)/sin);
      }
      return Math.min(p.length*.48,reach);
    };
    join.trim = stop(a);
    join.next = along(next,stop(next));
    return join;
  }

  path(r:Road) {
    const profile=r.bridge && Math.hypot(r.x2-r.x1,r.z2-r.z1)>.01?this.grades.grade(r):undefined;
    return new RoadPath(this.join(arm(r)),this.join(arm(r,true)),profile);
  }
}
