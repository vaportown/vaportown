import { MathUtils, Vector3, type BufferGeometry } from "three";

const {clamp,lerp,smoothstep:smooth}=MathUtils;
const step=.012,columns=33,rows=39;
const count=columns*rows;
const column=(x:number)=>x/step+(columns-1)/2;
const row=(y:number)=>(y-.988)/step;

// A shirt spans the valleys of the chest, even before gravity or motion
// acts on it. Fit a smooth front to the edited contact surface. The grid
// is in metres so the fit does not depend on triangle or UV island size.
export function press(points:Vector3[],faces:ArrayLike<number>,loft:number,flex:number,canvas=false) {
  const surface=new Float32Array(count);
  // Sample the highest contact along each line of sight, including
  // triangles which were turned by an extreme body edit.
  for(let i=0;i<faces.length;i+=3) {
    const a=points[faces[i]!]!,b=points[faces[i+1]!]!,c=points[faces[i+2]!]!;
    if(a.z<.018 || a.y<.91 || a.y>1.51 || Math.abs(a.x)>.25) continue;
    const x=column(a.x),y=row(a.y);
    const ux=(b.x-a.x)/step,uy=(b.y-a.y)/step,vx=(c.x-a.x)/step,vy=(c.y-a.y)/step;
    const det=ux*vy-vx*uy;
    if(Math.abs(det)<1.e-7) continue;
    const x0=Math.max(0,Math.ceil(x+Math.min(0,ux,vx)));
    const x1=Math.min(columns-1,Math.floor(x+Math.max(0,ux,vx)));
    const y0=Math.max(0,Math.ceil(y+Math.min(0,uy,vy)));
    const y1=Math.min(rows-1,Math.floor(y+Math.max(0,uy,vy)));
    for(let j=y0;j<=y1;j++) for(let k=x0;k<=x1;k++) {
      const u=((k-x)*vy-(j-y)*vx)/det;
      const v=((j-y)*ux-(k-x)*uy)/det;
      if(u<0 || v<0 || u+v>1) continue;
      const n=j*columns+k;
      surface[n]=Math.max(surface[n]!,a.z+u*(b.z-a.z)+v*(c.z-a.z));
    }
  }

  // Project outwards in material coordinates. Smooth curvature, spread
  // pressure from support points, and penalize large warp slopes under
  // gravity. A stiff, loose cut bridges a longer span than a close knit.
  const span=clamp(.54*loft+.43/Math.max(.6,flex),.51,1.68);
  const iterations=(canvas ? 28 : 10)+Math.round(13*span);
  const work=surface.slice(),average=new Float32Array(count),lift=new Float32Array(count);
  const fall=step*((canvas ? .089 : .18)/Math.sqrt(span));
  const along=step*(canvas ? .31 : .42);
  const blur=(src:Float32Array,out:Float32Array)=>{
    for(let i=0;i<count;i++) {
      const x=i%columns;
      const mid=src[i]!;
      if(surface[i]===0) continue;
      const left=x>0 ? src[i-1]! : 0;
      const right=x<columns-1 ? src[i+1]! : 0;
      const up=src[i+columns]??0;
      const down=src[i-columns]??0;
      out[i]=.28*mid+.19*(left>0 && right>0 ? left+right : mid*2)
        +.17*(up>0 && down>0 ? up+down : mid*2);
    }
  };
  for(let pass=0;pass<iterations;pass++) {
    blur(work,average);
    for(let i=0;i<count;i++) {
      const z=surface[i]!;
      if(z===0) continue;
      const gravity=(average[i+columns]??0)-fall;
      const across=(average[i-columns]??0)-along;
      lift[i]=Math.max(0,z-average[i]!,gravity-average[i]!,across-average[i]!);
    }
    blur(lift,work);
    for(let i=0;i<count;i++) if(surface[i]!>0) work[i]=average[i]!+.93*work[i]!+.17*lift[i]!;
  }
  blur(work,average);
  blur(average,work);
  return (p:Vector3)=>{
    const coverage=smooth(p.y,1.006,1.16)*(1-smooth(p.y,1.345,1.427))
      *(1-smooth(Math.abs(p.x),.101,.189))*smooth(p.z,.042,.112);
    if(!coverage) return;
    const x=column(p.x),y=row(p.y),a=Math.floor(x),b=Math.floor(y);
    const base=a+b*columns;
    if(!work[base] || !work[base+1] || !work[base+columns] || !work[base+columns+1]) return;
    const sample=(grid:Float32Array)=>{
      const at=(i:number)=>lerp(grid[i]!,grid[i+1]!,x-a);
      return lerp(at(base),at(base+columns),y-b);
    };
    // The canvas, lapels, buttons, and tie move together. Apply a
    // common displacement at each projected location, preserving the
    // depth differences between overlapping layers.
    const reference=canvas ? sample(surface) : p.z;
    p.z+=clamp(sample(work)-reference+.002*loft,canvas ? 0 : -.0015,.053)*coverage;
  };
}


// Pairwise stretch bounds can leave a long, narrow return inverted.
// Cap each displacement field's gradient across the entire triangle,
// sharing the metric across all components and both sides of UV seams.
export function limitPress(g:BufferGeometry,weld:number[],room:Float64Array,limit:number,...fields:Float64Array[]) {
  const p=g.getAttribute("position"),q=new Vector3();
  const ix=g.index!.array,a=new Vector3(),b=new Vector3();
  const patch:number[]=[];
  for(let k=0;k<ix.length;k+=3) {
    const i=weld[ix[k]!]!,j=weld[ix[k+1]!]!,l=weld[ix[k+2]!]!;
    if(!room[i] && !room[j] && !room[l]) continue;
    q.fromBufferAttribute(p,i);
    a.fromBufferAttribute(p,j).sub(q);
    b.fromBufferAttribute(p,l).sub(q);
    const u=a.lengthSq(),v=a.dot(b),w=b.lengthSq();
    patch.push(i,j,l,u,v,w,Math.max(0,u*w-v*v)*limit*limit);
  }
  for(const pressure of fields) for(let pass=0;pass<10;pass++) for(let k=0;k<patch.length;k+=7) {
    const i=patch[k]!,j=patch[k+1]!,l=patch[k+2]!;
    const x=pressure[i]!,y=pressure[j]!,z=pressure[l]!,u=y-x,v=z-x;
    const sq=patch[k+3]!*v*v-2*patch[k+4]!*u*v+patch[k+5]!*u*u;
    if(sq<=patch[k+6]!) continue;
    const scale=Math.sqrt(patch[k+6]!/sq);
    const middle=room[i] && room[j] && room[l] ? (x+y+z)/3 : 0;
    pressure[i]=Math.min(room[i]!,middle+(x-middle)*scale);
    pressure[j]=Math.min(room[j]!,middle+(y-middle)*scale);
    pressure[l]=Math.min(room[l]!,middle+(z-middle)*scale);
  }
}
