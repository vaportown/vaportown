import { gauge } from "./fitness-jewelry-size";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { metal,gem,cutStone } from "./fitness-jewelry";
import type { ringAt } from "./fitness-jewelry-presets";

export type Setting=ReturnType<typeof ringAt>;
export type Oval={x:number;y:number};
export const tau=2*Math.PI;

// Parts are drafted in millimetres. Z follows the phalanx, Y points out
// of the back of the hand. The band encloses the measured asymmetric
// section all the way round, including the flatter inside of the hand.
export function station(oval:Oval,angle:number,rise=0,z=0) {
  const s=Math.sin(angle),c=Math.cos(angle);
  const a=Math.atan2(oval.y*s,oval.x*c);
  return new T.Matrix4().makeRotationZ(-a)
    .setPosition(oval.x*s+rise*Math.sin(a),oval.y*c+rise*Math.cos(a),z);
}

const round=(x:number,p:number)=>Math.sign(x)*Math.pow(Math.abs(x),p);

type Profile={
  width:number; depth:number; center?:number; offset?:number; power?:number;
  start?:number; span?:number; count?:number; steps?:number;
  shape?:(angle:number,point:T.Vector3)=>void;
};
// A section with rounded edges produces two separate edge reflections.
// Duplicate the seam for the metal grain coordinates, matching normals
// across the duplicate vertices. Open cuffs have flat cut ends.
export function sweep(oval:Oval,s:Profile) {
  const span=s.span??tau,closed=span===tau,steps=s.steps??12,n=s.count??64;
  const pitch=steps+1,start=s.start??-Math.PI,power=s.power??.62;
  const v:number[]=[],uv:number[]=[],indices:number[]=[];
  const q=new T.Vector3(),r=new T.Vector3();
  for(let i=0;i<=n;i++) {
    const a=start+span*i/n;
    for(let j=0;j<=steps;j++) {
      const b=tau*(j%steps)/steps;
      const d=s.depth*.5*(1+round(Math.cos(b),power))+(s.offset??0);
      const z=s.width*.5*round(Math.sin(b),power)+(s.center??0);
      q.set(oval.x+d,oval.y+d,z);
      s.shape?.(a,q);
      v.push(q.x*Math.sin(a),q.y*Math.cos(a),q.z);
      uv.push(i/n,j/steps);
      if(i===n || j===steps)continue;
      const k=i*pitch+j;
      indices.push(k,k+1,k+pitch,k+1,k+1+pitch,k+pitch);
    }
  }
  if(!closed) for(const i of [0,n]) {
    const first=v.length/3;
    for(let j=0;j<steps;j++) {
      q.fromArray(v,3*(i*pitch+j));
      v.push(q.x,q.y,q.z);
      uv.push(i/n,j/steps);
      if(j>=2) !i ? indices.push(first,first+j,first+j-1) : indices.push(first,first+j-1,first+j);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(v,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const normal=g.getAttribute("normal");
  function join(i:number,j:number) {
    q.fromBufferAttribute(normal,i).add(r.fromBufferAttribute(normal,j)).normalize();
    normal.setXYZ(i,q.x,q.y,q.z);
    normal.setXYZ(j,q.x,q.y,q.z);
  }
  for(let i=0;i<=n;i++) join(i*pitch,i*pitch+steps);
  if(closed)for(let j=0;j<=steps;j++)join(j,n*pitch+j);
  return g;
}

// Merge the small prongs, links, and stones within one independently
// moving piece. Materials and geometry belong only to this piece.
export function workshop(config:Setting,name:string) {
  const parts=new Map<string,T.BufferGeometry[]>();
  function add(g:T.BufferGeometry,key="metal",m?:T.Matrix4) {
    if(m)g.applyMatrix4(m);
    if(!g.index)g.setIndex(Array.from({length:g.getAttribute("position").count},(_,i)=>i));
    if(!parts.has(key))parts.set(key,[]);
    parts.get(key)!.push(g);
  }
  function block(w:number,h:number,l:number,bevel:number) {
    return new RoundedBoxGeometry(w,h,l,2,bevel);
  }
  function ball(radius:number,x:number,y:number,z:number,key="metal",m?:T.Matrix4,detail=10) {
    add(new T.SphereGeometry(radius,detail,Math.ceil(detail*.7)).translate(x,y,z),key,m);
  }
  function seat(m:T.Matrix4,r:number,cut=0,prongs=0) {
    // The stone's girdle rests above the mounting. The tips of the
    // prongs overlap its crown rather than floating outside the stone.
    const cab=config.gem>=8;
    const shape=cab ? 5 : cut;
    add(cutStone(shape).scale(r,r,r),"gem",m);
    const scale=shape===2 ? .735 : 1;
    const base=new T.CylinderGeometry(r*(prongs ? .84 : 1.139),.69*r,.64*r,24)
      .translate(0,-.373*r,0).scale(scale,1,1);
    add(base,"metal",m);
    add(new T.TorusGeometry(r*(prongs ? .78 : 1.016),r*(prongs ? .108 : .136),6,28)
      .rotateX(Math.PI/2).translate(0,(prongs ? -.225 : -.02)*r,0).scale(scale,1,1),"metal",m);
    for(let j=0;j<prongs;j++) {
      const a=tau*(j+.5)/prongs;
      const x=r*scale*Math.cos(a),z=r*Math.sin(a);
      add(new T.CylinderGeometry(.088*r,.126*r,.669*r,8).rotateZ(-.24).rotateY(-a)
        .translate(.913*x,-.16*r,.913*z),"metal",m);
      ball(.121*r,.958*x,.145*r,.958*z,"metal",m);
    }
  }
  function finish(extra:Record<string,()=>T.Material>={}) {
    const group=new T.Group();
    group.name=name;
    for(const [key,values] of parts) {
      const material=key==="metal" ? metal(config.metal,config.finish)
        : key==="gem" ? gem(config.gem) : extra[key]!();
      const geometry=values.length===1 ? values[0]! : mergeGeometries(values);
      if(values.length>1)for(const source of values)source.dispose();
      const mesh=new T.Mesh(geometry,material);
      mesh.name=name+" "+key;
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    return group;
  }
  return {add,block,ball,seat,finish};
}

export function ringGeometry(name:string,config:Setting,oval:Oval) {
  const {add,block,ball,seat,finish}=workshop(config,name);
  const k=gauge(config.size),style=config.style;
  const size=Math.min(1.12,oval.x/9.3),d=1.1+.19*k;
  const band=(w:number,depth=d,center=0,power=.62,offset=0)=>
    add(sweep(oval,{width:w,depth,center,power,offset}));
  if(style===1) band(3.8*k,d,0,.55);
  if(style===2) {
    const gap=1.81*k;
    for(const s of [-1,1]) band(1.35*k,d,s*gap,.93);
    band(1.94*k,d*1.16);
    for(let i=-6;i<=6;i++) {
      const a=i*.191;
      ball(.44*k,0,0,0,"metal",station(oval,a,d*1.16));
    }
  }
  if(style===3) {
    const w=3.16*k,z=(5.18+4.81*k)*size,t=4.5*size;
    add(sweep(oval,{width:w,depth:d,power:.51,shape:(a,p)=>{
      const q=Math.pow(Math.max(0,Math.cos(a)),4);
      p.z*=1+q*(z/w-1);
      p.y+=(p.y-oval.y)*1.21*q;
    }}));
    add(block(2*t+1.15,2.14,z+.85,1.03).translate(0,oval.y+2.21,0));
    add(block(2*t,.74,z-.09,.36).translate(0,oval.y+3.19,0),"gem");
    for(const s of [-1,1])
      add(block(.34,.43,z-.81,.151).translate(s*(t+.07),oval.y+3.4,0));
  }
  if(style===4 || style===5) {
    const halo=style===5,r=(halo ? 2.673 : 3.109)*Math.sqrt(k)*size;
    const y=oval.y+.81+.868*r;
    band((halo ? 2.11 : 1.97)*k);
    for(const s of [-1,1]) {
      add(sweep(oval,{width:1.88*k,depth:.8,start:-.95,span:1.9,count:24,offset:.67,
        shape:(a,p)=>{const q=Math.cos(1.65*a);p.z+=s*q*r*.6;p.y+=r*.39*q;}}));
      for(let j=0;j<3;j++) seat(station(oval,s*(.535+.188*j),1.69),.699*size);
    }
    seat(new T.Matrix4().makeTranslation(0,y,0),r,0,halo ? 4 : 6);
    if(halo) {
      const radius=r*1.385;
      add(new T.TorusGeometry(radius,.58,8,44).rotateX(Math.PI/2).translate(0,y-.878,0));
      for(let i=0;i<14;i++) {
        const a=i*tau/14;
        seat(new T.Matrix4().makeTranslation(radius*Math.cos(a),y-.24,radius*Math.sin(a)),r*.254);
      }
    }
  }
  if(style===6) {
    const r=1.028*Math.sqrt(k);
    band(2.64*r,1.57);
    const count=Math.floor(2.78*(oval.x+1.62)/(2.4*r));
    for(let i=0;i<count;i++)seat(station(oval,2.78*(i/(count-1)-.5),1.68),r);
  }
  if(style===7) for(const s of [-1,1]) {
    add(sweep(oval,{width:1.67*k,depth:1.22,shape:(a,p)=>{
      p.z+=s*2.22*k*Math.sin(a+.26);
      const shift=.71*(1+s*Math.cos(a+.26));
      p.x+=shift;p.y+=shift;
    }}));
  }
  if(style===8) {
    const width=4.55*k;
    band(width,1.11);
    for(const s of [-1,1])band(.78,1.43,s*(width*.5-.18),.91);
    for(let j=0;j<48;j++)
      add(new T.CylinderGeometry(.39,.39,width-.58,7).rotateX(1.57).rotateY(.27),
        "metal",station(oval,j*tau/48,1.14));
  }
  if(style===9) {
    const gap=.365;
    add(sweep(oval,{width:1.89*k,depth:1.5,start:gap,span:tau-2*gap,shape:(a,p)=>{p.z+=1.18*Math.cos(.5*a);}}));
    for(const s of [-1,1]) {
      const a=gap*s;
      const m=station(oval,a,2.02,1.18*s);
      ball(1.74,0,-.43,0,"metal",m);
      seat(station(oval,a,3.16,1.18*s),1.55*Math.sqrt(k));
    }
  }
  return finish();
}
