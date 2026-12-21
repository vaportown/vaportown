// Reduced cloth panels in metres, kilograms, and seconds. Constraint
// compliance follows Macklin et al. (2016, 2019). These are illustrative
// fabric presets, not measurements of particular garments.
// https://mmacklin.com/xpbd.pdf
// https://mmacklin.com/smallsteps.pdf
import { bendCurves } from "./fitness-cloth-bend";
import type { Draft } from "./fitness-sew-pattern";
import { fabrics, type Textile } from "./fitness-fabric-presets";

export type { Textile };
export const textiles=fabrics.map(f=>f.response);

export type Grid={points:Float32Array;columns:number;limits?:Float32Array;gaps?:Float32Array;open?:boolean;draft?:Draft};
// Each contact capsule stores its two endpoints and radius. The guide
// positions are kinematic for pinned particles, loose tethers elsewhere.
export type ClothFrame={guide:Float32Array;capsules:Float32Array;outward?:Float32Array};
export type Climate={wind:number;travel:number;gravity:number};

function validTextile(cloth:Textile) {
  return cloth.thickness>0 && Object.values(cloth).every(x=>x>0 && Number.isFinite(x)) &&
    (cloth.sample===undefined || (Number.isInteger(cloth.sample) && cloth.sample<=5));
}
const length=(x:number,y:number,z:number)=>Math.sqrt(x*x+y*y+z*z);
const interpolate=(a:Float32Array,b:Float32Array,i:number,f:number)=>a[i]!+(b[i]!-a[i]!)*f;

// Stretch, shear, and curvature constraints. For curvature, the discrete
// second difference has gradients (1,-2,1). Retain its rest magnitude to
// allow the panel to rotate without losing the cut's built-in curvature.
function weave(grid:Grid,cloth:Textile,dt:number,impulse=false) {
  const {columns,points,limits,open,draft}=grid;
  const count=points.length/3;
  const index=(r:number,c:number)=>(r*columns+(c+columns)%columns)*3;
  const dist=(a:number,b:number)=>length(points[a]!-points[b]!,points[a+1]!-points[b+1]!,points[a+2]!-points[b+2]!);
  const rows=count/columns;
  const inverse=new Float64Array(points.length);
  const area=new Float64Array(count);
  // Lump a quarter of each material panel's mass at each corner.
  if(draft) {
    if(open || draft.columns!==columns || draft.rows!==rows || draft.area.length!==count ||
      !draft.area.every(a=>a>0 && Number.isFinite(a))) throw RangeError("Sewing pattern and cloth grid disagree");
    for(let i=0;i<count;i++) {
      const folded=i>=count-columns ? .27 : 0;
      area[i]=draft.area[i]!*(1+folded+.14*draft.seam[i]!);
    }
  } else for(let r=1;r<rows;r++) for(let c=open ? 1 : 0;c<columns;c++) {
    const a=index(r,c),b=index(r,c-1),d=a-columns*3,e=b-columns*3;
    const weight=(dist(a,b)+dist(d,e))*(dist(a,d)+dist(b,e))*.0625;
    for(const i of [a,b,d,e]) area[i/3]=area[i/3]!+weight;
  }
  // Precompute the kinetic terms once per cut. The small-step solve
  // reuses each edge hundreds of times, reversing sweep direction.
  for(let i=0;i<count;i++) {
    if(limits ? limits[i]!>0 : i>=columns) inverse[i*3]=1/(cloth.density*Math.max(1e-6,area[i]!));
  }
  // Store the bend sampling factor next to each multiplier. Its
  // sign selects warp or weft. Zero means an ordinary length spring.
  const [warpBend,weftBend]=bendCurves(cloth);
  const links=new Float64Array(count*6*7);
  let edges=0;
  const mount=new Float64Array(count);
  for(let i=0;i<count;i++) {
    const a=i*3,r=Math.floor(i/columns),c=i%columns;
    // The flat cut supplies unloaded lengths. On a local impulse use
    // the settled configuration as the origin to avoid a second fall
    // under gravity when the impulse has zero velocity.
    const rest=(b:number,piece?:Float32Array)=>piece && !impulse ? piece[i]! : dist(a,b);
    const edge=(b:number,stiffness:number,k=-1,piece?:Float32Array)=>{
      let span=rest(b,piece);
      if(k>=0) span=length(
        points[a]!+points[b]!-2*points[k]!,
        points[a+1]!+points[b+1]!-2*points[k+1]!,
        points[a+2]!+points[b+2]!-2*points[k+2]!);
      const wa=inverse[a]!,wb=inverse[b]!,wc=k>=0 ? inverse[k]! : 0;
      if(wa+wb+wc===0) return;
      const alpha=1/(stiffness*dt*dt),p=7*edges,q=p+3;
      if(k>=0) {
        // The second difference of an equal-pitch strip has magnitude
        // 2h sin(theta/2). Normalize by 4h² for the paper's curvature
        // coordinate, then by 5 inverse metres per sample.
        const pitch=dist(a,k)+dist(b,k);
        const direction=Math.abs(a-k)===3*columns ? 1 : -1;
        links[p+6]=direction/(5*Math.max(.0001,pitch*pitch));
      }
      links[p]=a;
      links[p+1]=b;
      links[p+2]=k;
      links[q]=span;
      links[q+1]=alpha;
      edges++;
    };
    // A long, narrow strip has a different axial spring constant
    // from a square of the same material. Scale by the transverse
    // width per unit length, with doubled edges at seams and hems.
    const ratio=draft ? Math.max(.43,Math.min(2.45,draft.weft[i]!/draft.warp[r ? i : i+columns]!)) : 1;
    const seam=draft?.seam[i]??0;
    const hem=draft && r===rows-1 ? 1 : 0;
    const bias=cloth.bias*.5*(ratio+1/ratio);
    if(c>0 || !open) edge(index(r,c-1),cloth.weft*(1+.59*hem)/ratio,-1,draft?.weft);
    if(c>1 || !open) edge(index(r,c-2),cloth.flexion*(1+1.8*hem)/ratio,index(r,c-1));
    if(r>0) {
      const up=index(r-1,c);
      mount[i]=mount[i-columns]!+rest(up,draft?.warp);
      edge(up,cloth.warp*ratio*(1+.63*seam),-1,draft?.warp);
      if(c>0 || !open) edge(index(r-1,c-1),bias,-1,draft?.biasLeft);
      if(c<columns-1 || !open) edge(index(r-1,c+1),bias,-1,draft?.biasRight);
    }
    if(r>1) edge(index(r-2,c),cloth.flexion*ratio*(1+1.45*seam+1.2*hem),index(r-1,c));
  }
  function project(p:Float64Array,first:boolean,reverse:boolean) {
    const dir=reverse ? -1 : 1;
    for(let i=reverse ? edges-1 : 0;i>=0 && i<edges;i+=dir) {
      const k=7*i,j=k+3;
      const a=links[k]!|0,b=links[k+1]!|0,c=links[k+2]!|0;
      const ax=p[a]!,ay=p[a+1]!,az=p[a+2]!;
      const bx=p[b]!,by=p[b+1]!,bz=p[b+2]!;
      let x=ax-bx,y=ay-by,z=az-bz;
      if(c>=0) {
        x+=2*(bx-p[c]!);
        y+=2*(by-p[c+1]!);
        z+=2*(bz-p[c+2]!);
      }
      const l=length(x,y,z);
      if(l<1e-9) continue;
      // Exactly two sweeps per substep. The first starts at zero
      // and the second consumes its multiplier for this constraint.
      const wa=inverse[a]!,wb=inverse[b]!,wc=c>=0 ? inverse[c]! : 0;
      let alpha=links[j+1]!;
      if(c>=0) {
        const station=links[k+6]!;
        const profile=station>0 ? warpBend! : weftBend!;
        const u=Math.min(4,l*Math.abs(station)),slot=Math.min(3,u|0);
        alpha/=profile[slot]!+(profile[slot+1]!-profile[slot]!)*(u-slot);
      }
      const denom=wa+wb+4*wc+alpha;
      const prior=first ? 0 : links[j+2]!;
      const change=(links[j]!-l-alpha*prior)/denom;
      links[j+2]=prior+change;
      const s=c>=0 ? wb : -wb;
      const scale=change/l;
      x*=scale;y*=scale;z*=scale;
      p[a]=ax+x*wa;
      p[a+1]=ay+y*wa;
      p[a+2]=az+z*wa;
      p[b]=bx+x*s;
      p[b+1]=by+y*s;
      p[b+2]=bz+z*s;
      if(c>=0) {
        p[c]=p[c]!-2*x*wc;
        p[c+1]=p[c+1]!-2*y*wc;
        p[c+2]=p[c+2]!-2*z*wc;
      }
    }
  }
  return {inverse,mount,project,index};
}

// Interpolate the moving collision segments before projecting particles,
// keeping the relative tangential speed for the Coulomb friction bound.
function contactField(n:number,padding:number) {
  const data=new Float64Array(n/7*16);
  function advance(a:Float32Array,b:Float32Array,t:number,steps:number) {
    for(let i=0,j=0;i<n;i+=7,j+=16) {
      let d=0;
      for(let k=0;k<3;k++) {
        const x=interpolate(a,b,i+k,t),y=interpolate(a,b,i+3+k,t);
        data[j+k]=x;
        data[j+k+3]=y-x;
        data[j+k+6]=(b[i+k]!-a[i+k]!)/steps;
        data[j+k+9]=(b[i+k+3]!-a[i+k+3]!)/steps;
        d+=(x-y)*(x-y);
      }
      const radius=interpolate(a,b,i+6,t)+padding;
      data[j+12]=1/Math.max(1e-12,d);
      data[j+13]=radius;
      data[j+14]=Math.min(data[j+1]!,data[j+1]!+data[j+4]!)-radius;
      data[j+15]=Math.max(data[j+1]!,data[j+1]!+data[j+4]!)+radius;
    }
  }
  function project(p:Float64Array,previous:Float64Array,i:number,friction:number) {
    let px=p[i]!,py=p[i+1]!,pz=p[i+2]!;
    for(let j=0;j<data.length;j+=16) {
      if(py<data[j+14]! || py>data[j+15]!) continue;
      const dx=data[j+3]!,dy=data[j+4]!,dz=data[j+5]!;
      let x=px-data[j]!,y=py-data[j+1]!,z=pz-data[j+2]!;
      const ratio=Math.max(0,Math.min(1,(x*dx+y*dy+z*dz)*data[j+12]!));
      x-=ratio*dx;y-=ratio*dy;z-=ratio*dz;
      const d2=x*x+y*y+z*z,r=data[j+13]!;
      if(d2>=r*r || d2<1e-18) continue;
      const d=Math.sqrt(d2);
      // Use the entry side for a deep contact during a rapid kick.
      // A radial projection alone can switch sides within a substep.
      const oldX=previous[i]!-data[j]!+(1-ratio)*data[j+6]!+ratio*(data[j+9]!-dx);
      const oldY=previous[i+1]!-data[j+1]!+(1-ratio)*data[j+7]!+ratio*(data[j+10]!-dy);
      const oldZ=previous[i+2]!-data[j+2]!+(1-ratio)*data[j+8]!+ratio*(data[j+11]!-dz);
      let push=r-d;
      if(d<.70*r && oldX*oldX+oldY*oldY+oldZ*oldZ>.36*r*r) {
        const old=length(oldX,oldY,oldZ);
        push=r-(x*oldX+y*oldY+z*oldZ)/old;
        x=oldX/old;y=oldY/old;z=oldZ/old;
      } else {
        x/=d;y/=d;z/=d;
      }
      if(friction>0) {
        let vx=px-previous[i]!-(1-ratio)*data[j+6]!-ratio*data[j+9]!;
        let vy=py-previous[i+1]!-(1-ratio)*data[j+7]!-ratio*data[j+10]!;
        let vz=pz-previous[i+2]!-(1-ratio)*data[j+8]!-ratio*data[j+11]!;
        const dot=vx*x+vy*y+vz*z;
        vx-=x*dot;vy-=y*dot;vz-=z*dot;
        const f=Math.min(1,friction*push/Math.max(1e-8,length(vx,vy,vz)));
        px-=vx*f;py-=vy*f;pz-=vz*f;
      }
      px+=push*x;py+=push*y;pz+=push*z;
    }
    p[i]=px;
    p[i+1]=Math.max(.006+padding,py);
    p[i+2]=pz;
  }
  const mid=new Float64Array(3),prev=new Float64Array(3);
  // A moving capsule can cross a long edge without hitting either end.
  // Sample a virtual particle at the midpoint and transfer its contact
  // impulse back to the endpoints with their inverse-mass weights.
  function edge(p:Float64Array,previous:Float64Array,a:number,b:number,inverse:Float64Array) {
    const x=p[a]!-p[b]!,y=p[a+1]!-p[b+1]!,z=p[a+2]!-p[b+2]!;
    if(x*x+y*y+z*z<.0018) return;
    mid[0]=p[b]!+.5*x;mid[1]=p[b+1]!+.5*y;mid[2]=p[b+2]!+.5*z;
    const u=mid[0]!,v=mid[1]!,w=mid[2]!;
    prev[0]=(previous[a]!+previous[b]!)*.5;
    prev[1]=(previous[a+1]!+previous[b+1]!)*.5;
    prev[2]=(previous[a+2]!+previous[b+2]!)*.5;
    project(mid,prev,0,0);
    if(u===mid[0] && v===mid[1] && w===mid[2]) return;
    const dx=mid[0]!-u,dy=mid[1]!-v,dz=mid[2]!-w;
    const wa=2*inverse[a]!/(inverse[a]!+inverse[b]!),wb=2-wa;
    p[a]=p[a]!+dx*wa;
    p[a+1]=p[a+1]!+dy*wa;
    p[a+2]=p[a+2]!+dz*wa;
    p[b]=p[b]!+dx*wb;
    p[b+1]=p[b+1]!+dy*wb;
    p[b+2]=p[b+2]!+dz*wb;
  }
  return {advance,project,edge};
}

function limit(p:Float64Array,i:number,x:number,y:number,z:number,r:number) {
  const dx=p[i]!-x,dy=p[i+1]!-y,dz=p[i+2]!-z,d2=dx*dx+dy*dy+dz*dz;
  if(d2<=r*r) return;
  const f=r/Math.sqrt(d2);
  p[i]=x+dx*f;
  p[i+1]=y+dy*f;
  p[i+2]=z+dz*f;
}

export function solveCloth(grid:Grid,path:ClothFrame[],cloth:Textile,duration:number,air:Climate,initial?:ClothFrame) {
  const {points,columns,limits,open,gaps}=grid;
  const frames=path.length,n=points.length,count=n/3,rows=count/columns;
  if(!Number.isInteger(columns) || columns<4 || columns>96 || !Number.isInteger(rows) || rows<2 || rows>96 ||
    frames<12 || frames>240 || !(duration>=.6 && duration<=6) || !points.every(Number.isFinite) ||
    (limits && (limits.length!==count || !limits.every(x=>x>=0 && Number.isFinite(x)))) ||
    (gaps && (!limits || gaps.length!==count || !gaps.every(x=>x>=0 && Number.isFinite(x)))) ||
    !Object.values(air).every(Number.isFinite) || !validTextile(cloth))
    throw RangeError("Invalid cloth settings");
  const contacts=path[0]!.capsules.length;
  if(contacts%7 || (initial ? [...path,initial] : path).some(f=>f.guide.length!==n || f.capsules.length!==contacts ||
    (gaps && (!f.outward || f.outward.length!==n || !f.outward.every(Number.isFinite))) ||
    !f.guide.every(Number.isFinite) || !f.capsules.every((x,i)=>Number.isFinite(x) && (i%7!==6 || x>0))))
    throw RangeError("Invalid cloth path");
  const speed=Math.abs(air.travel)/duration;
  const dense=initial && speed>2.05 && rows>16;
  const steps=Math.max(1,Math.ceil(duration*(dense ? 218 : 104)/frames));
  const dt=duration/(frames*steps);
  const retention=Math.exp(-cloth.loss*dt),windZ=-air.travel/duration;
  const drag=.5*1.225*cloth.drag/cloth.density;
  const {inverse,mount,project,index}=weave(grid,cloth,dt);
  // Long-range attachments resist accumulated numerical stretch down
  // long warp threads. Estimate their load from the remaining suspended
  // area and leave a small strain allowance for motion.
  const bottom=count-columns;
  for(let i=0;i<count;i++) {
    const suspended=mount[bottom+i%columns]!-.5*mount[i]!;
    const strain=cloth.density*Math.abs(air.gravity)*suspended/cloth.warp;
    mount[i]=mount[i]!*(1+Math.min(.015,.00045+strain*2.4));
  }
  // A loose skirt has an anchored yoke. Limit motion relative to the
  // waist near the seam, progressively releasing its weight toward the hem.
  const yoke=Float32Array.from(mount,d=>.004+d*(.24+1.36*Math.min(1,d/.38)));
  // Collide the inner face, while the dynamic particles represent
  // the centre of the cloth. External over-layers already supply
  // their own plane clearance after the two material choices.
  const half=.5*cloth.thickness,floor=.006+half;
  const field=contactField(contacts,half);
  const margin=gaps && grid.draft ? Float32Array.from(gaps,x=>Math.max(0,x-half)) : gaps;
  let p=Float64Array.from((initial??path[0]!).guide),previous=p.slice();
  const result:Float32Array[]=[];
  const neighbours=new Int32Array(count*4);
  for(let i=0;i<count;i++) {
    const r=i/columns|0,c=i%columns;
    neighbours[4*i]=index(r,open ? Math.max(0,c-1) : c-1);
    neighbours[4*i+1]=index(r,open ? Math.min(columns-1,c+1) : c+1);
    neighbours[4*i+2]=index(Math.max(r-1,0),c);
    neighbours[4*i+3]=index(Math.min(r+1,rows-1),c);
  }
  const guide=new Float64Array(n);
  const outward=new Float64Array(n);
  // Warm up for a cycle and blend the overlap. The two ends meet at
  // the same state and speed. Seeking only samples this periodic result.
  // Ease from the dressed reference pose into the first sample.
  // Starting directly in mid-stride can strand a knee outside the hem.
  const settle=initial ? Math.ceil(.39/dt) : 0;
  for(let frame=initial ? -1 : 0;frame<frames*2;frame++) {
    const f=frame%frames;
    const a=f<0 ? initial! : path[f]!,b=path[(f+1)%frames]!;
    if(frame>=0 && frame<frames) result.push(Float32Array.from(p));
    else if(frame>=frames) {
      const t=Math.max(0,Math.min(1,(f/frames-.35)/.65));
      const fade=t*t*(3-2*t);
      const out=result[f]!;
      for(let i=0;i<n;i++) out[i]=p[i]!+(out[i]!-p[i]!)*fade;
    }
    const substeps=frame<0 ? settle : steps;
    for(let step=1;step<=substeps;step++) {
      const t=step/substeps;
      field.advance(a.capsules,b.capsules,t,substeps);
      if(step===substeps) guide.set(b.guide);
      else for(let i=0;i<n;i++) guide[i]=interpolate(a.guide,b.guide,i,t);
      if(gaps) for(let i=0;i<n;i++) outward[i]=interpolate(a.outward!,b.outward!,i,t);
      for(let i=0,k=0;i<n;i+=3,k+=4) {
        if(!inverse[i]) {
          previous[i]=guide[i]!;
          previous[i+1]=guide[i+1]!;
          previous[i+2]=guide[i+2]!;
          continue;
        }
        const l=neighbours[k]!,r=neighbours[k+1]!,u=neighbours[k+2]!,d=neighbours[k+3]!;
        const x=p[r]!-p[l]!,y=p[r+1]!-p[l+1]!,z=p[r+2]!-p[l+2]!;
        const X=p[d]!-p[u]!,Y=p[d+1]!-p[u+1]!,Z=p[d+2]!-p[u+2]!;
        let nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X;
        const h=1/Math.max(1e-9,length(nx,ny,nz));
        nx*=h;ny*=h;nz*=h;
        const vx=(p[i]!-previous[i]!)*retention,vy=(p[i+1]!-previous[i+1]!)*retention,vz=(p[i+2]!-previous[i+2]!)*retention;
        const speed=(air.wind-vx/dt)*nx-vy/dt*ny+(windZ-vz/dt)*nz;
        // Integrate dv/dt = -k v|v| in the surface-normal direction.
        // The exact substep cannot reverse relative air speed. Unlike
        // a fixed acceleration cap it preserves differences between
        // low-density fabrics in a strong crosswind.
        const load=drag*dt*Math.abs(speed);
        const push=dt*speed*(load/(1+load));
        previous[i]=p[i]!+vx+nx*push;
        previous[i+1]=p[i+1]!+vy+ny*push-air.gravity*dt*dt;
        previous[i+2]=p[i+2]!+vz+nz*push;
      }
      [p,previous]=[previous,p];
      const reverse=(f*steps+step)%2===0;
      for(let pass=0;pass<2;pass++) {
        project(p,pass===0,pass===0 ? reverse : !reverse);
        if(dense && !limits && !open && pass===0) {
          for(let i=3*columns;i<n;i+=3) {
            field.edge(p,previous,i,i-columns*3,inverse);
            field.edge(p,previous,i,neighbours[4*(i/3)]!,inverse);
          }
        }
        for(let i=0,k=0;i<n;i+=3,k++) {
          if(!inverse[i]) continue;
          if(limits) limit(p,i,guide[i]!,guide[i+1]!,guide[i+2]!,limits[k]!);
          else {
            if(initial) limit(p,i,guide[i]!,guide[i+1]!,guide[i+2]!,yoke[k]!);
            const anchor=(k%columns)*3;
            limit(p,i,p[anchor]!,p[anchor+1]!,p[anchor+2]!,mount[k]!);
          }
          // A sleeve has a known inner surface. Enforce its moving
          // tangent planes in addition to the distance constraints.
          if(margin) {
            const x=outward[i]!,y=outward[i+1]!,z=outward[i+2]!;
            const gap=x*(p[i]!-guide[i]!)+y*(p[i+1]!-guide[i+1]!)+z*(p[i+2]!-guide[i+2]!)+margin[k]!;
            if(gap<0) {
              const advance=-gap/Math.max(.5,x*x+y*y+z*z);
              p[i]=p[i]!+x*advance;
              p[i+1]=p[i+1]!+y*advance;
              p[i+2]=p[i+2]!+z*advance;
              if(pass && grid.draft) {
                // Coulomb slip relative to the moving contact point.
                // World-space drag would leave a planted cuff behind
                // when a forearm moves tangentially beneath it.
                const vx=p[i]!-previous[i]!-(b.guide[i]!-a.guide[i]!)/substeps;
                const vy=p[i+1]!-previous[i+1]!-(b.guide[i+1]!-a.guide[i+1]!)/substeps;
                const vz=p[i+2]!-previous[i+2]!-(b.guide[i+2]!-a.guide[i+2]!)/substeps;
                const slide=(vx*x+vy*y+vz*z)/Math.max(.5,x*x+y*y+z*z);
                const tx=vx-slide*x,ty=vy-slide*y,tz=vz-slide*z;
                const drag=Math.min(.72,cloth.friction*advance/Math.max(1.e-7,length(tx,ty,tz)));
                p[i]=p[i]!-tx*drag;
                p[i+1]=p[i+1]!-ty*drag;
                p[i+2]=p[i+2]!-tz*drag;
              }
            }
          }
          if(contacts) field.project(p,previous,i,pass ? cloth.friction : 0);
          else if(p[i+1]!<floor) p[i+1]=floor;
        }
      }
    }
  }
  // Warm-up overlap is a blend of two legal configurations. A curved
  // obstacle can lie inside their chord. Reproject those samples at the
  // exact pose, with no extra acceleration or history-dependent friction.
  if(contacts && !limits && !open) {
    for(let f=Math.floor(.35*frames);f<frames;f++) {
      const pose=path[f]!,out=result[f]!;
      p.set(out);
      previous.set(p);
      field.advance(pose.capsules,pose.capsules,1,1);
      for(let pass=0;pass<2;pass++) {
        for(let i=3*columns;i<n;i+=3) {
          field.edge(p,previous,i,i-columns*3,inverse);
          field.edge(p,previous,i,neighbours[4*(i/3)]!,inverse);
        }
        for(let i=3*columns;i<n;i+=3) field.project(p,previous,i,0);
      }
      out.set(p);
    }
  }
  return result;
}

// An isolated impulse on the same textile and cut. Integrate relative
// to the draped pose. This keeps the periodic gravity and wind result
// intact when the wearer pauses, rewinds, or changes playback speed.
// For a suspended hem, gravity provides a restoring acceleration g*x/L
// to first order. Contact and seam projections follow on the posed mesh.
export function impulseCloth(grid:Grid,cloth:Textile,velocity:Float32Array,duration:number) {
  const {points,columns,limits}=grid;
  const n=points.length,rows=n/(3*columns);
  if(!Number.isInteger(columns) || columns<4 || columns>96 || !Number.isInteger(rows) || rows<2 || rows>96 ||
    !points.every(Number.isFinite) || velocity.length!==n || !velocity.every(x=>Math.abs(x)<=4) ||
    (limits && (limits.length!==n/3 || !limits.every(x=>x>=0 && Number.isFinite(x)))) ||
    !(duration>=.6 && duration<=3) || !validTextile(cloth))
    throw RangeError("Invalid fabric impulse");
  const frames=Math.round(60*duration),dt=duration/(frames*2);
  const {project,inverse,mount}=weave(grid,cloth,dt,true);
  const damping=Math.exp(-(cloth.loss+(limits ? 8 : 2.5)*cloth.friction)*dt);
  const drag=.5*1.225*cloth.drag/cloth.density;
  const restoring=Float64Array.from(mount,(_,i)=>{
    const length=mount[(rows-1)*columns+i%columns]!;
    return dt*dt*9.80665/Math.max(.08,length);
  });
  let p=Float64Array.from(points),prev=Float64Array.from(points,(x,i)=>x-dt*velocity[i]!);
  const out=[new Float32Array(n)];
  for(let step=1;step<=2*frames;step++) {
    for(let i=0,k=0;i<n;i+=3,k++) {
      if(!inverse[i]) {
        for(let a=i;a<i+3;a++) prev[a]=points[a]!;
        continue;
      }
      const dx=p[i]!-prev[i]!,dy=p[i+1]!-prev[i+1]!,dz=p[i+2]!-prev[i+2]!;
      const keep=damping/(1+drag*length(dx,dy,dz));
      for(let a=i;a<i+3;a++)
        prev[a]=p[a]!+keep*(p[a]!-prev[a]!)-restoring[k]!*(p[a]!-points[a]!);
    }
    [p,prev]=[prev,p];
    project(p,true,step%2===0);
    project(p,false,step%2!==0);
    for(let i=0,k=0;i<n;i+=3,k++) {
      if(inverse[i]) limit(p,i,points[i]!,points[i+1]!,points[i+2]!,limits ? limits[k]! : .42*mount[k]!);
    }
    if(step%2===0) {
      const t=Math.min(1,(frames-step/2)/24);
      const fade=t*t*(3-2*t);
      out.push(Float32Array.from(p,(v,i)=>(v-points[i]!)*fade));
    }
  }
  return out;
}
