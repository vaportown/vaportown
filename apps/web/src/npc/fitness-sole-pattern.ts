import { BufferAttribute, BufferGeometry, CatmullRomCurve3, MathUtils, Vector3, type Skeleton } from "three";
import { seatFoot, type ShoeLast } from "./fitness-sole-last";

const {smoothstep:smooth}=MathUtils;
const {sin,cos,PI}=Math;
const tau=2*PI;

export const piece={
  upper:0,accent:1,wall:2,sole:3,bed:4,cork:5,pad:6,steel:7,brass:8,lace:9,
  fleece:10,net:11,toe:12,seam:13,foam:14,inner:15,tread:16,edge:17,lining:18,
};

type Shape=(u:number,v:number)=>Vector3;
type Surface={loop?:boolean;reverse?:boolean;shade?:number;uv?:[number,number];level?:boolean;flex?:((u:number)=>number)|undefined};

// Build one foot and mirror its winding. The upper and outsole share
// a vertex format, palette and draw call, including through the toe
// hinge. Millimetre chart coordinates keep stitch lengths independent
// of the number of rows in each pattern.
export function pattern(last:ShoeLast) {
  const positions:number[]=[],chart:number[]=[],index:number[]=[],hinge:number[]=[];
  function grid(rows:number,cols:number,id:number,point:Shape,o:Surface={}) {
    const base=positions.length/3;
    const loop=!!o.loop,n=cols+(loop ? 0 : 1);
    const [du,dv]=o.uv??[1,1];
    for(let j=0;j<=rows;j++) for(let i=0;i<n;i++) {
      const u=j/rows,v=i/cols;
      const p=last.grade(point(u,v));
      hinge.push(p.y,p.z);
      if(!o.level) seatFoot(p,last.drop,o.flex?.(u));
      positions.push((p.x+196)*.001,p.y*.001,p.z*.001);
      chart.push(u*du,v*dv,id,o.shade??1);
      if(j===rows || i>=cols) continue;
      const a=base+j*n+i,b=a+n,d=a+(i+1===n ? 1-n : 1),c=d+n;
      if(o.reverse) index.push(a,d,b,d,c,b);
      else index.push(a,b,d,d,b,c);
    }
  }
  // Parallel transport keeps a flat tape from spinning as it turns
  // around an eyelet. Round cord uses the same sweep at unit aspect.
  function cord(path:Vector3[],id:number,width:number,depth=width,divisions=path.length*2,
                closed=false,sides=7,axis?:Vector3,shade=1) {
    const curve=new CatmullRomCurve3(path,closed);
    const length=curve.getLength();
    let previous=-1;
    const p=new Vector3(),t=new Vector3(),n=axis?.clone()??new Vector3(0,1,0),b=new Vector3();
    grid(divisions,sides,id,(u,v)=>{
      if(u!==previous) {
        previous=u;
        curve.getPoint(u,p);
        curve.getTangent(u,t);
        if(Math.abs(n.dot(t))>.995) {
          if(Math.abs(t.x)<.8) n.set(1,0,0);
          else n.set(0,0,1);
        }
        n.addScaledVector(t,-n.dot(t)).normalize();
        b.crossVectors(n,t);
      }
      return p.clone().addScaledVector(n,depth*cos(v*tau)).addScaledVector(b,width*sin(v*tau));
    },{loop:true,uv:[length,width*tau],shade});
  }
  function stud(c:Vector3,id:number,rx:number,ry=rx,rz=ry,shade=1) {
    grid(7,12,id,(u,v)=>{
      const a=tau*v,b=PI*(u-.5);
      return new Vector3(c.x+rx*sin(a)*cos(b),c.y+ry*sin(b),c.z+rz*cos(a)*cos(b));
    },{loop:true,reverse:true,shade});
  }
  function geometry(skeleton:Skeleton) {
    const g=new BufferGeometry(),count=positions.length/3;
    const mirrored=new Float32Array(count*6),indices=new Uint16Array(count*8);
    const tex=new Float32Array(count*8),weights=new Float32Array(count*8);
    const faces=new (2*count>65535 ? Uint32Array : Uint16Array)(index.length*2);
    faces.set(index);
    for(let i=0;i<index.length;i+=3) {
      faces[index.length+i]=count+index[i]!;
      faces[index.length+i+1]=count+index[i+2]!;
      faces[index.length+i+2]=count+index[i+1]!;
    }
    for(const [k,side] of ["Left","Right"].entries()) {
      const bone=(joint:string)=>skeleton.bones.findIndex(b=>b.name===side+joint);
      const foot=bone("Foot"),shin=bone("Leg"),toe=bone("ToeBase");
      tex.set(chart,4*k*count);
      for(let i=0;i<count;i++) {
        const at=k*count+i;
        const x=positions[3*i]!,h=hinge[2*i+0]!,z=hinge[2*i+1]!;
        mirrored[3*at]=x*(1-2*k);
        mirrored[3*at+1]=positions[3*i+1]!;
        mirrored[3*at+2]=positions[3*i+2]!;
        const pivot=136-18*smooth(x,.197,.237);
        const bend=last.open ? smooth(z,pivot-34,pivot+23)*(1-smooth(h,54,111)) :
          smooth(z,103,173)*(1-smooth(h,55,119));
        const front=smooth(z,12,62);
        const rim=.847-.121*front;
        const sleeve=rim*smooth(h,32+9*front,139+7*front)+(1-rim)*smooth(h,111,292);
        const heel=smooth(h,46,137)*(1-smooth(z,21,86));
        const shaft=MathUtils.lerp(heel,sleeve,smooth(h,54,111))*(1-bend);
        indices[4*at]=foot;
        indices[4*at+1]=toe;
        indices[4*at+2]=shin;
        weights[4*at]=1-shaft-bend;
        weights[4*at+1]=bend;
        weights[4*at+2]=shaft;
      }
    }
    g.setAttribute("position",new BufferAttribute(mirrored,3));
    g.setAttribute("lastChart",new BufferAttribute(tex,4));
    g.setAttribute("skinIndex",new BufferAttribute(indices,4));
    g.setAttribute("skinWeight",new BufferAttribute(weights,4));
    g.setIndex(new BufferAttribute(faces,1));
    g.computeVertexNormals();
    return g;
  }
  return {last,grid,cord,stud,geometry};
}
export type Maker=ReturnType<typeof pattern>;
