import { MathUtils, Vector3, type BufferGeometry } from "three";
import { press } from "./fitness-sew-press";
import type { Envelope } from "./fitness-envelope";
import type { Pattern } from "./fitness-patterns";
import type { Profile } from "./roster";

const smooth=MathUtils.smoothstep;
type Cell={near:number[];mass:number};

// Every panel point samples the same eight corners through all contact
// iterations. Store the xyz offsets and interpolation weights contiguously
// for the two solvers. Keep insertion order when joining adjacent cells.
export function deformationField(cell:number,at:Uint32Array,mix:Float32Array|Float64Array) {
  const nodes:Cell[]=[],index=new Map<number,number>();
  const sides=[1,-1,128,-128,16384,-16384];
  function get(key:number) {
    let id=index.get(key);
    if(id===undefined) {
      id=nodes.length;
      index.set(key,id);
      const near:number[]=[];
      nodes.push({near,mass:0});
      for(const side of sides) {
        const other=index.get(key+side);
        if(other!==undefined) {
          near.push(other);
          nodes[other]!.near.push(id);
        }
      }
    }
    return id;
  }
  function bind(v:Vector3,point:number) {
    const x=v.x/cell,y=v.y/cell,z=v.z/cell;
    const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z);
    let entry=8*point,sum=0;
    for(let i=a;i<=a+1;i++) for(let j=b;j<=b+1;j++) for(let k=c;k<=c+1;k++) {
      const weight=(1-Math.abs(x-i))*(1-Math.abs(y-j))*(1-Math.abs(z-k));
      const id=get(i+128*(j+128*k));
      at[entry]=3*id;
      mix[entry++]=weight;
      nodes[id]!.mass+=weight;
      sum+=weight*weight;
    }
    return sum;
  }
  return {nodes,bind};
}


// Fit the whole outfit through a common three-dimensional deformation
// field. A button and the fabric beneath it occupy different panels but
// sample nearly the same displacement, even when the lining touches skin.
export function fitPanels(g:BufferGeometry,body:Envelope,pattern:Pattern,p:Profile,lower:boolean,
  layer?:Envelope) {
  const pos=g.getAttribute("position");
  const at=new Uint32Array(8*pos.count),mix=new Float64Array(at.length);
  const {nodes,bind}=deformationField(.042,at,mix);
  const contacts:number[]=[],load=new Float64Array(5*pos.count);
  const v=new Vector3(),normal=new Vector3();
  const jacket=pattern.cut==="jacket",pants=pattern.cut==="trousers";
  const step=[0,-.0035,.008,.018][p.ease]!;
  const n=new Vector3();
  for(let i=0;i<pos.count;i++) {
    v.fromBufferAttribute(pos,i);
    const side=Math.abs(v.x);
    const d=body(v,n);
    const interior=1-smooth(side,.123,.19);
    const chest=interior*smooth(v.z,.056,.13)*smooth(v.y,1.114,1.236)*(1-smooth(v.y,1.34,1.422));
    const seat=(1-smooth(v.z,-.127,.016))*smooth(v.y,.757,.863)*(1-smooth(v.y,.958,1.064));
    const cuff=1-smooth(v.y,.106,.29);
    const lap=smooth(v.y,.807,.921)*(1-smooth(v.y,1.046,1.126))*(1-smooth(side,.215,.322));
    const waist=lower ? -.001*lap : .005*lap;
    const exposed=smooth(v.y,.04,.13)*(1-smooth(v.y,1.327,1.48));
    const give=step*exposed*(1-.63*lap);
    const joint=smooth(v.y,.32,.42)*(1-smooth(v.y,.535,.63));
    const thigh=smooth(v.y,.55,.625)*(1-smooth(v.y,.796,.904));
    const loose=pattern.cut==="one-piece" || pants;
    const shell=pattern.cut==="shorts" ? .012 : pattern.cut==="skirt" ? .0115 : .008;
    const target=(jacket ? .009 : loose ? .011 : shell)+.007*chest+.005*seat+waist+.003*cuff
      +(loose ? .006*joint+.004*thigh : 0);
    let push=target-d+give;
    if(!lower && ![7,10].includes(pattern.panel) && layer && lap>0.) push=Math.max(push,target+.009*lap-d+give);
    if(give>0 && d<.039) push=Math.max(push,.83*give);
    if(layer && lap>.02) {
      const space=layer(v,normal);
      if(space<.005 && normal.dot(n)>-.2) {
        const move=Math.min(.032,.005-space)*lap;
        if(move>push) {
          n.copy(normal);
          push=move;
        }
      }
    }
    const sum=bind(v,i);
    if(push>0) {
      contacts.push(i);
      load[5*i]=n.x;
      load[5*i+1]=n.y;
      load[5*i+2]=n.z;
      load[5*i+3]=Math.min(.033,push);
      load[5*i+4]=sum;
    }
  }
  const shift=new Float64Array(3*nodes.length),tmp=new Float64Array(shift.length);
  const move=new Vector3();
  function evaluate(index:number) {
    let x=0,y=0,z=0;
    for(let k=8*index;k<8*index+8;k++) {
      const q=at[k]!,w=mix[k]!;
      x+=shift[q]!*w;
      y+=shift[q+1]!*w;
      z+=shift[q+2]!*w;
    }
    return move.set(x,y,z);
  }
  // Project half-space inequalities on the eight controls with minimum
  // squared change, alternating their order to avoid a directional bias.
  for(let pass=0;pass<9;pass++) {
    if(pass>0 && pass<8) {
      for(let i=0;i<nodes.length;i++) {
        const near=nodes[i]!.near;
        let x=0,y=0,z=0;
        for(const j of near) {
          x+=shift[3*j]!;
          y+=shift[3*j+1]!;
          z+=shift[3*j+2]!;
        }
        const scale=1/Math.max(1,near.length);
        tmp[3*i]=x*scale;
        tmp[3*i+1]=y*scale;
        tmp[3*i+2]=z*scale;
      }
      for(let i=0;i<shift.length;i++) shift[i]=shift[i]!+(tmp[i]!-shift[i]!)*.55;
    }
    contacts.reverse();
    for(const i of contacts) {
      n.set(load[5*i]!,load[5*i+1]!,load[5*i+2]!);
      const deficit=load[5*i+3]!-n.dot(evaluate(i));
      if(deficit<=0) continue;
      const sum=load[5*i+4]!;
      for(let k=8*i;k<8*i+8;k++) {
        const q=at[k]!,change=mix[k]!*deficit/sum;
        shift[q]=shift[q]!+n.x*change;
        shift[q+1]=shift[q+1]!+n.y*change;
        shift[q+2]=shift[q+2]!+n.z*change;
      }
    }
  }
  for(let i=0;i<pos.count;i++) {
    v.fromBufferAttribute(pos,i).add(evaluate(i));
    pos.setXYZ(i,v.x,v.y,v.z);
  }
  if(!lower && (pattern.cut==="tee" || pattern.cut==="shirt")) drapeFront(pos,p.ease);
  if(!lower && jacket && g.index) {
    const points=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i));
    const front=press(points,g.index.array,[1,.74,1.24,1.48][p.ease]!,.45,true);
    points.forEach((v,i)=>{
      front(v);
      const drop=smooth(v.y,.984,1.094)*(1-smooth(v.y,1.141,1.264));
      const side=smooth(Math.abs(v.x),.069,.142)*(1-smooth(Math.abs(v.x),.178,.23));
      v.x+=Math.sign(v.x)*.009*side*drop;
      pos.setXYZ(i,v.x,v.y,v.z);
    });
  }
  pos.needsUpdate=true;
  g.computeVertexNormals();
}

// Carry the front panel across hollows in the fitted surface. Bound
// the slope as it falls from the chest, with a tighter curve across
// the weft. The contact fit above remains a lower bound. Work on a
// shared grid to keep seams and adjacent UV islands together.
function drapeFront(pos:ReturnType<BufferGeometry["getAttribute"]>,ease:number) {
  const stride=21,rows=17,step=.017;
  const grid=new Float32Array(stride*rows);
  const points:number[]=[];
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(y<1.043 || y>1.414 || Math.abs(x)>.193 || z<.058) continue;
    points.push(i);
    const a=Math.round(x/step)+10,b=Math.round((y-1.106)/step);
    if(a<0 || a>=stride || b<0 || b>=rows) continue;
    grid[a+b*stride]=Math.max(grid[a+b*stride]!,z);
  }
  const fall=[.235,.38,.154,.096][ease]!;
  const span=[.317,.247,.383,.454][ease]!;
  // Take the maximum in two passes. Separation along the grain and
  // across it are independent, so the two passes give the same bound.
  const width=grid.slice();
  for(let i=0;i<grid.length;i++) for(let j=-(i%stride);j<stride-i%stride;j++)
    width[i]=Math.max(width[i]!,grid[i+j]!-(j*step)**2/span);
  const loft=width.slice();
  for(let i=0;i<width.length;i++) for(let j=-Math.floor(i/stride);j<rows-Math.floor(i/stride);j++) {
    const h=j*step;
    loft[i]=Math.max(loft[i]!,width[i+j*stride]!-Math.abs(h)*(h<0 ? .52 : fall)-h*h/.52);
  }
  for(const i of points) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const u=MathUtils.clamp(x/step+10,0,stride-1.0001);
    const v=MathUtils.clamp((y-1.106)/step,0,rows-1.0001);
    const j=Math.floor(u)+Math.floor(v)*stride;
    const at=(k:number)=>MathUtils.lerp(loft[k]!,loft[k+1]!,u-Math.floor(u));
    const target=MathUtils.lerp(at(j),at(j+stride),v-Math.floor(v));
    const gain=smooth(z,.066,.129)*(1-smooth(Math.abs(x),.111,.19))
      *smooth(y,1.043,1.169)*(1-smooth(y,1.314,1.41));
    pos.setZ(i,z+.88*gain*Math.min(.041,Math.max(0,target-z-.003)));
  }
}
