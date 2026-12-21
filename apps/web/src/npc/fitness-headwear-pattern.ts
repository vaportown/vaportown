import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import { scalpCenter } from "./fitness-follicles";
import type { HatFrame } from "./fitness-headwear-fit";
import type { Profile } from "./roster";

const {sin,cos,abs,PI}=Math;
const tau=PI*2;
export const hatPart={
  crown:0,edge:1,band:2,lining:3,stitch:4,vent:5,stud:6,jewel:7,rope:8,shadow:9,
  peak:10,foil:11,light:12,tail:13,
};

type Chart=(u:number,v:number)=>Vector3;
type Panel={rows?:number;cols?:number;length?:number;width?:number;reverse?:boolean;loop?:boolean;shade?:number};
type Ring=(t:number)=>Vector3;

export function hatPattern(frame:HatFrame,p:Profile,quality:number) {
  const positions:number[]=[],uv:number[]=[],index:number[]=[],seams:number[]=[];
  const detail=quality===2 ? 1 : quality===1 ? .794 : .461;
  const steps=(n:number)=>n<9 ? n : Math.max(5,Math.round(n*detail));
  function panel(role:number,f:Chart,o:Panel={}) {
    const rows=steps(o.rows??4),cols=steps(o.cols??86),n=cols+1;
    const length=o.length??frame.arc,width=o.width??13;
    const base=positions.length/3;
    for(let j=0;j<=rows;j++) {
      if(o.loop) seams.push(base+j*n,base+j*n+cols);
      for(let i=0;i<=cols;i++) {
        const u=j/rows,v=i/cols;
        const point=f(u,v);
        positions.push(.001*point.x,.001*point.y+scalpCenter.y,.001*point.z+scalpCenter.z);
        uv.push(width*u,length*v,role,o.shade??1);
        if(i===cols || j===rows) continue;
        const a=base+j*n+i,b=a+n,d=a+1,c=b+1;
        if(o.reverse) index.push(a,b,d,d,b,c);
        else index.push(a,d,b,d,c,b);
      }
    }
  }
  // A radial frame keeps the flat face of a cord against the hat. Thread and binding share a measured arc-length coordinate.
  function cord(role:number,curve:Ring,r:number,divide=64,depth=r,shade=1) {
    const n=steps(divide);
    const paths=Array.from({length:n+1},(_,i)=>curve(i/n));
    const loop=paths[0]!.distanceToSquared(paths[n]!)<.0001;
    const length=paths.reduce((v,pt,i)=>v+(i ? pt.distanceTo(paths[i-1]!) : 0),0);
    const axes=paths.map((pt,i)=>{
      const a=paths[i===0 ? loop ? n-1 : 0 : i-1]!;
      const b=paths[i===n ? loop ? 1 : n : i+1]!;
      const t=b.clone().sub(a).normalize();
      const normal=pt.clone().normalize();
      if(abs(t.dot(normal))>.963) normal.set(0,1,0);
      if(abs(t.dot(normal))>.963) normal.set(1,0,0);
      normal.addScaledVector(t,-t.dot(normal)).normalize();
      return {normal,cross:new Vector3().crossVectors(t,normal)};
    });
    panel(role,(u,v)=>{
      const i=Math.round(v*n),{normal,cross}=axes[i]!;
      return paths[i]!.clone().addScaledVector(normal,depth*cos(tau*u)).addScaledVector(cross,r*sin(tau*u));
    },{rows:quality ? r>1.2 ? 8 : 5 : 4,cols:divide,length,width:r*tau,loop,shade});
  }
  function bead(role:number,c:Vector3,x:number,y=x,z=x,shade=1,segments=14) {
    panel(role,(u,v)=>{
      const a=tau*v,b=PI*(u-.5);
      return c.clone().add(new Vector3(x*sin(a)*cos(b),y*sin(b),z*cos(a)*cos(b)));
    },{rows:quality ? 8 : 5,cols:segments,width:y*PI,length:x*tau,loop:true,shade});
  }
  function finish() {
    const mesh=new BufferGeometry();
    mesh.setAttribute("position",new Float32BufferAttribute(positions,3));
    mesh.setAttribute("hatChart",new Float32BufferAttribute(uv,4));
    mesh.setIndex(index);
    mesh.computeVertexNormals();
    const v=new Vector3(),u=new Vector3(),normal=mesh.getAttribute("normal");
    for(let i=0;i<seams.length;i+=2) {
      const a=seams[i]!,b=seams[i+1]!;
      v.fromBufferAttribute(normal,a).add(u.fromBufferAttribute(normal,b)).normalize();
      normal.setXYZ(a,v.x,v.y,v.z);
      normal.setXYZ(b,v.x,v.y,v.z);
    }
    return mesh;
  }
  return {p,frame,quality,panel,cord,bead,finish};
}
export type HatPattern=ReturnType<typeof hatPattern>;