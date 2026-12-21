import { atWrist, forearmStation } from "./fitness-forearm";
import type { wristMotion } from "./fitness-wrist";
import { posteriorFold } from "./fitness-axillary-fold";
import { elbowVolume } from "./fitness-elbow-volume";
import { elbowBlend } from "./fitness-elbow";
import { jointGradients } from "./fitness-joint-light";
import { frontSites } from "./fitness-fibres";
import { browHairs } from "./fitness-brow-hairs";
import { neckShape } from "./fitness-neck";
import { portraitLayer } from "./fitness-diffusion";
import { elbowFlex, slideShader } from "./fitness-flex";
import type { Profile } from "./roster";
import * as T from "three";

type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute;
type Row=[number,number][];
const smooth=T.MathUtils.smoothstep;

// Coincident UV splits need identical positions, normals and bone weights,
// but the two sides retain their own texture coordinates.
function representatives(p:Attribute) {
  // Store the quantized coordinates as well as the bucket number.
  // Hash collisions must preserve the exact first matching vertex.
  const count=p.count,rep:number[]=[];
  let size=1;
  while(size<count) size*=2;
  const bucket=new Uint32Array(size),next=new Uint32Array(count);
  const x=new Float64Array(count),y=new Float64Array(count),z=new Float64Array(count);
  for(let i=0;i<count;i++) {
    const a=Math.round(p.getX(i)*1e5),b=Math.round(p.getY(i)*1e5),c=Math.round(p.getZ(i)*1e5);
    const key=Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791);
    const hash=(key^(key>>>16))&(size-1);
    let j=bucket[hash]!-1;
    while(j>=0 && (a!==x[j] || b!==y[j] || c!==z[j])) j=next[j]!-1;
    if(j<0) {
      j=i;
      x[i]=a;y[i]=b;z[i]=c;
      next[i]=bucket[hash]!;
      bucket[hash]=i+1;
    }
    rep.push(j);
  }
  return rep;
}

function interpolation(starts:Uint32Array,vertices:Uint32Array,factors:Float64Array) {
  const count=starts.length-1;
  function offsets(source:Attribute,target:T.BufferAttribute) {
    for(let i=0;i<count;i++) {
      let x=0,y=0,z=0;
      for(let j=starts[i]!;j<starts[i+1]!;j++) {
        const k=vertices[j]!,w=factors[j]!;
        x+=w*source.getX(k);
        y+=w*source.getY(k);
        z+=w*source.getZ(k);
      }
      target.setXYZ(i,x,y,z);
    }
    target.needsUpdate=true;
  }
  return offsets;
}

// One Loop subdivision pass. The stencils and skeleton are fixed at bind
// time. Shape edits and drape displacements use the same stencils.
type Region=(position:Attribute,index:number)=>number;
function subdivision(base:T.BufferGeometry,strength=(height:number)=>smooth(height,.55,.69),region?:Region) {
  const p=base.getAttribute("position"),ix=base.index!,rep=representatives(p),n=p.count,m=ix.count;
  const active=region ? rep.map(i=>region(p,i)) : undefined;
  // The edge starting at the lesser welded index owns both faces.
  // Each chain contains only the neighbours of that vertex. Zero
  // marks an empty chain or an unassigned midpoint.
  const head=new Uint32Array(n),next=new Uint32Array(m+1),to=new Uint32Array(m+1);
  const first=new Uint32Array(m+1),second=new Int32Array(m+1).fill(-1),mid=new Uint32Array(m+1);
  const origin=new Uint32Array(m+1),counts=new Uint32Array(n);
  const rim:(number[]|undefined)[]=new Array(n);
  const left=new Uint32Array(m),right=new Uint32Array(m),owner=new Uint32Array(m);
  const seams=new Map<number,number>();
  let sideCount=0,edges=0;
  function split(i:number,j:number,k:number) {
    const a=rep[i]!,b=rep[j]!,u=Math.min(a,b),v=Math.max(a,b);
    let side=head[u]!;
    while(side && to[side]!==v) side=next[side]!;
    if(!side) {
      side=++sideCount;
      to[side]=v;next[side]=head[u]!;head[u]=side;
      origin[side]=u;
      counts[u]=counts[u]!+1;
      if(v!==u) counts[v]=counts[v]!+1;
      first[side]=rep[k]!;
    } else {
      // A non-manifold edge uses the plain midpoint stencil.
      second[side]=second[side]===-1 ? rep[k]! : -2;
    }
    if(active && !active[a] && !active[b]) return -1;
    // Copy each texture seam while sharing its geometric stencil.
    const raw=i===a && j===b ? -1 : Math.min(i,j)*n+Math.max(i,j);
    const old=raw<0 ? mid[side]! : seams.get(raw);
    if(old) return old;
    const id=n+edges;
    if(raw<0) mid[side]=id;
    else seams.set(raw,id);
    left[edges]=i;right[edges]=j;owner[edges++]=side;
    return id;
  }
  const out=new Uint32Array(m*4);
  let size=0;
  function triangle(a:number,b:number,c:number) {out[size++]=a;out[size++]=b;out[size++]=c;}
  function single(a:number,b:number,c:number,d:number) {triangle(a,d,c);triangle(d,b,c);}
  function double(a:number,b:number,c:number,d:number,e:number) {triangle(a,d,c);triangle(d,b,e);triangle(d,e,c);}
  // Both triangles share a split decision at a transition, even at a seam.
  for(let i=0;i<m;i+=3) {
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    const d=split(a,b,c),e=split(b,c,a),f=split(c,a,b);
    if(d<0 && e<0 && f<0) triangle(a,b,c);
    else if(e<0 && f<0) single(a,b,c,d);
    else if(f<0 && d<0) single(b,c,a,e);
    else if(d<0 && e<0) single(c,a,b,f);
    else if(f<0) double(a,b,c,d,e);
    else if(d<0) double(b,c,a,e,f);
    else if(e<0) double(c,a,b,f,d);
    else {triangle(a,d,f);triangle(d,b,e);triangle(f,e,c);triangle(d,e,f);}
  }
  // Lay out the one-ring in the same insertion order as its incident
  // edges. A split UV corner reads the representative's neighbours.
  const offset=new Uint32Array(n+1);
  for(let i=0;i<n;i++) offset[i+1]=offset[i]!+counts[i]!;
  const neighbors=new Uint32Array(offset[n]!);
  counts.set(offset.subarray(0,n));
  for(let edge=1;edge<=sideCount;edge++) {
    const a=origin[edge]!,b=to[edge]!;
    neighbors[counts[a]!]=b;
    counts[a]=counts[a]!+1;
    if(a!==b) {
      neighbors[counts[b]!]=a;
      counts[b]=counts[b]!+1;
    }
  }
  const near=(i:number)=>neighbors.subarray(offset[i]!,offset[i+1]!);
  // Each boundary side appears exactly once in the triangle stream.
  for(let j=0;j<edges;j++) if(second[owner[j]!]===-1) {
    const a=rep[left[j]!]!,b=rep[right[j]!]!;
    (rim[a]??=[]).push(b);
    if(a!==b) (rim[b]??=[]).push(a);
  }
  const count=n+edges,starts=new Uint32Array(count+1);
  let capacity=n+4*edges;
  for(const i of rep) capacity+=rim[i]?.length===2 ? 2 : offset[i+1]!-offset[i]!;
  const vertices=new Uint32Array(capacity),factors=new Float64Array(capacity);
  let slot=0;
  function add(id:number,value:number) {
    vertices[slot]=id;
    factors[slot++]=value;
  }
  for(let j=0;j<n;j++) {
    const i=rep[j]!,boundary=rim[i]?.length===2;
    const ring=boundary ? rim[i]! : neighbors;
    const begin=boundary ? 0 : offset[i]!,end=boundary ? 2 : offset[i+1]!,size=end-begin;
    const gain=size ? (active?.[i]??1)*strength(p.getY(i))*(boundary ? .25 : .375) : 0;
    add(i,1-gain);
    for(let k=begin;k<end;k++) add(ring[k]!,gain/size);
    starts[j+1]=slot;
  }
  const faces=out.subarray(0,size),wide=count>65535 && (edges>0 || faces.some(x=>x>=65535));
  const index=wide ? new T.Uint32BufferAttribute(faces,1) : new T.Uint16BufferAttribute(faces,1);
  const geometry=new T.BufferGeometry().setIndex(index);
  const allocate=(size:number)=>new T.BufferAttribute(new Float32Array(count*size),size);
  const position=allocate(3),uv=base.getAttribute("uv"),tex=allocate(2);
  for(let i=0;i<n;i++) tex.setXY(i,uv.getX(i),uv.getY(i));
  for(let j=0;j<edges;j++) {
    const i=left[j]!,k=right[j]!,a=rep[i]!,b=rep[k]!,side=owner[j]!;
    const w=second[side]!>=0 ? Math.min(active?.[a]??1,active?.[b]??1)*.125*strength(Math.min(p.getY(a),p.getY(b))) : 0;
    add(a,.5-w);add(b,.5-w);
    if(w) {add(first[side]!,w);add(second[side]!,w);}
    starts[n+j+1]=slot;
    tex.setXY(n+j,(uv.getX(i)+uv.getX(k))/2,(uv.getY(i)+uv.getY(k))/2);
  }
  geometry.setAttribute("position",position);
  geometry.setAttribute("uv",tex);
  const offsets=interpolation(starts,vertices,factors);
  offsets(p,position);
  return {position,geometry,count,starts,vertices,factors,offsets,allocate,p,rep,rim,near};
}

export function refineSurface(base:T.BufferGeometry,strength?:(height:number)=>number,region?:Region) {
  const {position,geometry,count,starts,vertices,factors,allocate,p,rep,rim,near}=subdivision(base,strength,region);
  // Most callers only need the new geometry and never read the rows.
  let rows:Row[]|undefined;
  let rings:Set<number>[]|undefined,boundary:Set<number>[]|undefined;
  return {position,geometry,
    get rows() {
      if(rows) return rows;
      rows=[];
      for(let i=0;i<count;i++) {
        const row:Row=[];
        for(let j=starts[i]!;j<starts[i+1]!;j++) row.push([vertices[j]!,factors[j]!]);
        rows.push(row);
      }
      return rows;
    },
    set rows(value:Row[]) {rows=value;},
    allocate,p,rep,
    get rim(){return boundary??=rep.map((_,i)=>new Set(rim[i]));},
    get near(){return rings??=rep.map((_,i)=>new Set(near(i)));},
  };
}

function prepareSurface(base:T.BufferGeometry,strength?:(height:number)=>number,region?:Region) {
  const {position,geometry,count,starts,vertices,factors,offsets,allocate,p,rep,rim,near}=subdivision(base,strength,region);
  for(const name of ["segmentOffset","proximity"]) {
    const attr=allocate(3);
    offsets(base.getAttribute(name),attr);
    geometry.setAttribute(name,attr);
  }
  const ids=base.getAttribute("skinIndex"),weights=base.getAttribute("skinWeight");
  const joints=new T.Uint16BufferAttribute(new Uint16Array(count*4),4),blend=allocate(4);
  // Adjacent triangles share most joint indices. Reuse the list of
  // contributing bones, touching only the entries in this stencil.
  // Imported normalized weights and interleaved meshes use the
  // attribute accessor. Packed skinning data can be read directly.
  function packed(a:Attribute) {
    if(a.itemSize===4 && !a.normalized && !("isInterleavedBufferAttribute" in a)
      && !("isFloat16BufferAttribute" in a)) return a.array;
    const data=new Float64Array(a.count*4);
    for(let i=0;i<a.count;i++) for(let k=0;k<4;k++) data[i*4+k]=a.getComponent(i,k);
    return data;
  }
  const input=packed(ids),load=packed(weights),index=joints.array,out=blend.array;
  const seen:number[]=[],sums:number[]=[],bones:number[]=[];
  for(let i=0;i<count;i++) {
    let size=0;
    for(let j=starts[i]!;j<starts[i+1]!;j++) {
      const v=vertices[j]!,w=factors[j]!;
      for(let c=4*v;c<4*v+4;c++) {
        const bone=input[c]!;
        if(seen[bone]!==i) {
          seen[bone]=i;
          sums[bone]=0;
          bones[size++]=bone;
        }
        sums[bone]=sums[bone]!+w*load[c]!;
      }
    }
    // Retain the same ordering for ties, including zero-weight slots.
    for(let j=1;j<size;j++) {
      const id=bones[j]!,w=sums[id]!;
      let k=j;
      while(k>0) {
        const next=bones[k-1]!,other=sums[next]!;
        if(w<other || w===other && id>next) break;
        bones[k--]=next;
      }
      bones[k]=id;
    }
    let total=0;
    const kept=Math.min(4,size);
    for(let c=0;c<kept;c++) total+=sums[bones[c]!]!;
    for(let c=0;c<kept;c++) {
      const bone=bones[c]!;
      index[4*i+c]=bone;
      out[4*i+c]=sums[bone]!/total;
    }
  }
  geometry.setAttribute("skinIndex",joints);
  geometry.setAttribute("skinWeight",blend);
  const groups=new Map<number,number[]>();
  const weld=representatives(position);
  weld.forEach((id,i)=>{
    if(id===i) return;
    if(!groups.has(id)) groups.set(id,[id]);
    groups.get(id)!.push(i);
  });
  function normals(g:T.BufferGeometry) {
    // The refined panels use packed positions and triangle indices.
    // Accumulate area-weighted normals in place before welding UV seams.
    const p=g.getAttribute("position").array,ix=g.index!.array;
    if(!g.hasAttribute("normal")) g.setAttribute("normal",new T.BufferAttribute(new Float32Array(p.length),3));
    const attr=g.getAttribute("normal"),n=new T.Vector3(),v=new T.Vector3();
    const dst=attr.array as Float32Array;
    dst.fill(0);
    for(let i=0;i<ix.length;i+=3) {
      const a=ix[i]!*3,b=ix[i+1]!*3,c=ix[i+2]!*3;
      const x=p[b]!-p[a]!,y=p[b+1]!-p[a+1]!,z=p[b+2]!-p[a+2]!;
      const s=p[c]!-p[a]!,t=p[c+1]!-p[a+1]!,u=p[c+2]!-p[a+2]!;
      const nx=y*u-z*t,ny=z*s-x*u,nz=x*t-y*s;
      dst[a]=dst[a]!+nx;dst[a+1]=dst[a+1]!+ny;dst[a+2]=dst[a+2]!+nz;
      dst[b]=dst[b]!+nx;dst[b+1]=dst[b+1]!+ny;dst[b+2]=dst[b+2]!+nz;
      dst[c]=dst[c]!+nx;dst[c+1]=dst[c+1]!+ny;dst[c+2]=dst[c+2]!+nz;
    }
    for(let i=0;i<dst.length;i+=3) {
      const x=dst[i]!,y=dst[i+1]!,z=dst[i+2]!;
      const scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
      dst[i]=x*scale;dst[i+1]=y*scale;dst[i+2]=z*scale;
    }
    attr.needsUpdate=true;
    for(const list of groups.values()) {
      n.setScalar(0);
      for(const i of list) n.add(v.fromBufferAttribute(attr,i));
      n.normalize();
      for(const i of list) attr.setXYZ(i,n.x,n.y,n.z);
    }
  }
  normals(geometry);
  // A jersey bridges the grooves in the torso. Relax the shirt front
  // in bind space before refinement. Preserve cuff and neckline vertices,
  // and give both sides of every UV split the same displacement.
  const front:{id:number;gain:number;neighbors:number[]}[]=[],duplicates:[number,number][]=[];
  for(let i=0;i<rep.length;i++) {
    const id=rep[i]!;
    if(id!==i) {duplicates.push([id,i]);continue;}
    if(rim[id]) continue;
    const y=p.getY(i);
    if(y<=1.075 || y>=1.409) continue;
    const gain=.64*smooth(p.getZ(i),.047,.092)*(1-smooth(Math.abs(p.getX(i)),.121,.179))
      *smooth(y,1.075,1.205)*(1-smooth(y,1.331,1.409));
    if(gain>0 && near(id).length) front.push({id,gain,neighbors:Array.from(near(id))});
  }
  return {geometry,count,normals,weld,starts,vertices,factors,offsets,front,duplicates};
}

// Every clone in one row starts from the same neutral suit and body.
// Build their index topology, skin weights, and interpolation tables once.
// Keep the cache scoped to one loaded template. Fitted outerwear and
// patches derived from a shaped body always build their own tables.
type Stencil={layout?:ReturnType<typeof prepareSurface>};
export type NeutralSurfaces={suit:Stencil;body:Stencil;arms:Stencil & {distal?:Stencil}};

export function garmentSurface(base:T.BufferGeometry,strength?:(height:number)=>number,region?:Region,cache?:Stencil) {
  const setup=cache?.layout??prepareSurface(base,strength,region);
  if(cache) cache.layout=setup;
  const {count,normals,starts,vertices,factors,offsets,front,duplicates}=setup;
  // The wearer can freely edit positions, skin weights, and draw ranges.
  const geometry=cache ? setup.geometry.clone() : setup.geometry;
  const p=base.getAttribute("position"),position=geometry.getAttribute("position") as T.BufferAttribute;
  const delta=new Float32Array(p.count);
  function relaxFront() {
    for(let k=0;k<6;k++) {
      for(const {id,gain,neighbors} of front) {
        let dz=0;
        for(const j of neighbors) dz+=p.getZ(j)-p.getZ(id);
        delta[id]=gain*dz/neighbors.length;
      }
      for(const {id} of front) p.setZ(id,p.getZ(id)+delta[id]!);
    }
    for(const [id,i] of duplicates) p.setZ(i,p.getZ(id));
  }
  return {base,geometry,normals,weld:setup.weld,relaxFront,
    interpolate(name:string) {
      const source=base.getAttribute(name);
      const size=source.itemSize;
      if(!geometry.hasAttribute(name)) geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(count*size),size));
      const target=geometry.getAttribute(name) as T.BufferAttribute;
      if(size===3) return offsets(source,target);
      for(let i=0;i<count;i++) for(let c=0;c<size;c++) {
        let sum=0;
        for(let j=starts[i]!;j<starts[i+1]!;j++) sum+=source.getComponent(vertices[j]!,c)*factors[j]!;
        target.setComponent(i,c,sum);
      }
      target.needsUpdate=true;
    },
    update(){offsets(p,position);normals(geometry);},
    offsets,
  };
}

// Relax just the shoulder caps. Share the neighborhood across the two
// pieces of the rig so the sleeve opening cannot pull the seam apart.
export function shoulderCaps(skin:T.BufferGeometry,torso:T.BufferGeometry) {
  const meshes=[skin,torso];
  const points=meshes.map(g=>g.getAttribute("position"));
  const ids=new Map<string,number>();
  const members:[number,number][][]=[],neighbors:Set<number>[]=[],gains:number[]=[];
  meshes.forEach((g,m)=>{
    const p=points[m]!;
    const local=Int32Array.from({length:p.count},(_,i)=>{
      const x=Math.abs(p.getX(i)),y=p.getY(i);
      if(x<.075 || x>.345 || y<1.19 || y>1.53) return -1;
      const key=[p.getX(i),y,p.getZ(i)].map(v=>Math.round(v*1e5)).join(",");
      let id=ids.get(key);
      if(id===undefined) {
        id=members.length;
        ids.set(key,id);
        members.push([]);
        neighbors.push(new Set());
        gains.push(.48*smooth(x,.12,.17)*(1-smooth(x,.248,.30))*
          smooth(y,1.24,1.33)*(1-smooth(y,1.44,1.495)));
      }
      members[id]!.push([m,i]);
      return id;
    });
    const ix=g.index!;
    for(let t=0;t<ix.count;t+=3) for(let j=0;j<3;j++) {
      const a=local[ix.getX(t+j)]!,b=local[ix.getX(t+(j+1)%3)]!;
      if(a>=0 && b>=0 && a!==b) {
        neighbors[a]!.add(b);
        neighbors[b]!.add(a);
      }
    }
  });
  const delta=members.map(()=>new T.Vector3()),current=members.map(()=>new T.Vector3());
  return ()=>{
    for(let id=0;id<members.length;id++) {
      const [m,i]=members[id]![0]!;
      current[id]!.fromBufferAttribute(points[m]!,i);
    }
    for(const pass of [1,-.46,1]) {
      for(let id=0;id<members.length;id++) {
        const d=delta[id]!.setScalar(0),ring=neighbors[id]!;
        if(!gains[id] || !ring.size) continue;
        for(const j of ring) d.add(current[j]!);
        d.divideScalar(ring.size).sub(current[id]!).multiplyScalar(pass*gains[id]!);
      }
      current.forEach((v,i)=>v.add(delta[i]!));
    }
    for(let id=0;id<members.length;id++) if(gains[id]) {
      const v=current[id]!;
      for(const [m,i] of members[id]!) points[m]!.setXYZ(i,v.x,v.y,v.z);
    }
    skin.computeVertexNormals();
  };
}

// Extract one draw patch from one or two registered skin pieces. Their
// collision and sewing data keep all original vertices and faces. A shared
// subdivision stencil crosses the shoulder ring without a T junction.
export function skinPatch(skin:T.SkinnedMesh,region:(p:Attribute,i:number,torso:boolean)=>boolean,body?:T.SkinnedMesh,first=false) {
  const base=skin.geometry;
  const ids:number[]=[],index:number[]=[];
  const pieces=(body ? [base,body.geometry] : [base]).map((geometry,m)=>{
    const p=geometry.getAttribute("position"),ix=geometry.index!;
    const kept:number[]=[],patch:number[]=[],map=new Map<number,number>();
    const count=Math.min(ix.count,geometry.drawRange.count);
    const inside=(id:number)=>region(p,id,m>0);
    const start=ids.length;
    for(let i=0;i<count;i+=3) {
      const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
      if(!inside(a) && !inside(b) && !inside(c)) kept.push(a,b,c);
      else for(const id of [a,b,c]) {
        if(!map.has(id)) {
          map.set(id,ids.length);
          ids.push(id);
        }
        index.push(map.get(id)!);
        patch.push(id);
      }
    }
    const retained=kept.length;
    const show=(enabled:boolean)=>{
      if(!first) return geometry.setDrawRange(0,enabled ? retained : count);
      // The portrait sets the end independently on each frame. Building
      // the hand patch during a close-up must not freeze that endpoint.
      const range=geometry.drawRange,end=Math.min(ix.count,range.start+range.count);
      const start=enabled ? patch.length : 0;
      geometry.setDrawRange(start,Math.max(0,end-start));
    };
    const sequence=first ? patch.concat(kept) : kept.concat(patch);
    geometry.setIndex(sequence.concat(Array.from(ix.array.slice(count))));
    show(true);
    return {geometry,start,end:ids.length,faces:index.length,show};
  });
  const source=new T.BufferGeometry().setIndex(index);
  function copy(name:string,size:number) {
    if(!source.hasAttribute(name))
      source.setAttribute(name,new T.BufferAttribute(new Float32Array(ids.length*size),size));
    const attr=source.getAttribute(name);
    for(const {geometry,start,end} of pieces) {
      const input=geometry.getAttribute(name)??(name==="headRest" ? geometry.getAttribute("position") : undefined);
      if(input) for(let i=start;i<end;i++) for(let k=0;k<size;k++)
        attr.setComponent(i,k,input.getComponent(ids[i]!,k));
    }
    return attr;
  }
  const position=copy("position",3);
  for(const name of ["uv","skinIndex","skinWeight","headRest"]) copy(name,base.getAttribute(name).itemSize);
  copy("baseCut",2);
  copy("proximity",3);
  copy("segmentOffset",3);
  const rep=representatives(position);
  const edges=new Set<number>();
  for(let i=0;i<index.length;i+=3) for(let j=0;j<3;j++) {
    const a=rep[index[i+j]!]!,b=rep[index[i+(j+1)%3]!]!;
    const key=Math.min(a,b)*rep.length+Math.max(a,b);
    if(!edges.delete(key)) edges.add(key);
  }
  const rim=new Set<number>();
  for(const e of edges) {
    rim.add(Math.floor(e/rep.length));
    rim.add(e%rep.length);
  }
  return {base,source,rep,copy,rim,ids,pieces,show:pieces[0]!.show};
}

// Refine the shoulder where it crosses from the torso to the neck and
// upper arm. Separate materials keep the fitted collar and the skin masks.
export function armSurface(skin:T.SkinnedMesh,body:T.SkinnedMesh,field:Parameters<typeof slideShader>[1],
  wrists:ReturnType<typeof wristMotion>,cache?:NeutralSurfaces["arms"]) {
  const {source,rep,copy,rim,ids,pieces}=skinPatch(skin,(p,i,torso)=>{
    const x=Math.abs(p.getX(i)),y=p.getY(i);
    // Carry the moving patch past the medial edge of the singlet.
    // Stop behind the chin so the mouth keeps its expression targets.
    const throat=x<.108 && y>1.48 && y<1.524 && p.getZ(i)<.03;
    const collar=throat || x<.324 && y>1.412 && y<1.496 || x<.155 && y>1.374 && y<1.502;
    if(torso) return collar || (x>.13 && x<.317 && y>1.41-.154*smooth(x,.142,.197));
    return collar || (x>.143 && x<.496 && y>.99 && p.getZ(i)<.2 && !atWrist(x,y,p.getZ(i)));
  },body);
  const free=(i:number)=>!rim.has(rep[i]!);
  const first=garmentSurface(source,()=>.88,(p,i)=>free(i) ?
    1-.42*smooth(Math.abs(p.getX(i)),.418,.496) : 0,cache);
  // Spread axial roll across shorter edges. The last 10 cm of the
  // forearm changes direction rapidly in a loaded grip. A long diagonal
  // crossing that arc produced a sawtooth along the ulnar edge.
  const surface=garmentSurface(first.geometry,()=>.83,(p,i)=>{
    const x=Math.abs(p.getX(i)),y=p.getY(i);
    if(x<.319 || y>1.256 || i<ids.length && !free(i)) return 0;
    return smooth(forearmStation(x,y,p.getZ(i)),-.159,-.112);
  },cache ? cache.distal??={} : undefined);
  const g=surface.geometry,ix=source.index!;
  // Each split edge adds one triangle to its face. The refinement order
  // preserves the two material runs even along the transition band.
  const stop=pieces[0]!.faces;
  // Only the arm group has new triangles from the second pass.
  let count=stop+g.index!.count-first.geometry.index!.count;
  for(let i=0;i<stop;i+=3) for(let j=0;j<3;j++)
    if(free(ix.getX(i+j)) || free(ix.getX(i+(j+1)%3))) count+=3;
  g.addGroup(0,count,0);
  g.addGroup(count,g.index!.count-count,1);
  first.interpolate("headRest");
  first.interpolate("baseCut");
  surface.interpolate("headRest");
  surface.interpolate("baseCut");
  const blend=elbowBlend(g,skin.skeleton);
  const gradients=jointGradients(g,surface.weld);
  const bend=elbowFlex(surface,skin);
  const neck=neckShape(surface,skin,i=>i<ids.length && !free(i));
  const volume=elbowVolume(surface,skin);
  let freedom=0;
  const materials=()=>[skin.material,body.material].flat();
  const mesh=new T.SkinnedMesh(g,materials());
  mesh.name="Arm surface";
  // The same post-skin displacement must reach the light. Otherwise an
  // elevated arm receives the shadow of its uncorrected silhouette.
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  depth.onBeforeCompile=shader=>{slideShader(shader,field);wrists.bind(shader,true);};
  skin.customDepthMaterial=body.customDepthMaterial=mesh.customDepthMaterial=depth;
  mesh.bind(skin.skeleton,skin.bindMatrix);
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  skin.parent!.add(mesh);
  const fold=posteriorFold(mesh,surface.weld,i=>i<ids.length && !free(i),field.shoulders);
  function fit(profile:Profile) {
    freedom=bend.fit(profile);
    neck.fit(profile);
    mesh.material=materials();
    copy("position",3);
    for(const name of ["baseCut","fade","cavity","covered"]) {
      const attr=body.geometry.getAttribute(name)??skin.geometry.getAttribute(name);
      if(!attr) continue;
      copy(name,attr.itemSize);
      first.interpolate(name);
      surface.interpolate(name);
    }
    first.offsets(source.getAttribute("position"),first.geometry.getAttribute("position") as T.BufferAttribute);
    surface.update();
    // Keep normals identical to the neighbouring unsplit triangles.
    const n=g.getAttribute("normal");
    for(const {geometry,start,end} of pieces) {
      const bn=geometry.getAttribute("normal");
      for(let i=start;i<end;i++) if(!free(i)) {
        const id=ids[i]!;
        n.setXYZ(i,bn.getX(id),bn.getY(id),bn.getZ(id));
      }
    }
    n.needsUpdate=true;
    blend();
    gradients();
    fold.fit();
    if(freedom) volume.fit();
  }
  return {fit,mesh,pose:neck.pose,move(){bend.move(mesh);neck.move(mesh);volume.move(mesh,freedom);fold.move();}};
}


// At portrait distance subdivide the moving face, including the inner
// mouth and the margins of the eyelids. Evaluate expressions first so
// normals respond to the combined jaw, cheek, lip and blink deformation.
export function portraitSurface(skin:T.SkinnedMesh) {
  const {base,source,rep,copy,rim,ids,show}=skinPatch(skin,(p,i)=>p.getY(i)>1.531);
  show(false);
  const p=source.getAttribute("position");
  const v=new T.Vector3(),dv=new T.Vector3();
  const influence=skin.morphTargetInfluences!;
  const prev=Float32Array.from(influence);
  let dirty=true,profile:Profile,tint:T.Color;
  function build() {
    const surface=garmentSurface(source,y=>.93*smooth(y,1.531,1.553),(_,i)=>rim.has(rep[i]!) ? 0 : 1);
    for(const name of ["baseCut","headRest"]) surface.interpolate(name);
    const g=surface.geometry;
    g.setAttribute("lidFit",new T.BufferAttribute(new Float32Array(g.getAttribute("position").count*3),3));
    const mesh=new T.SkinnedMesh(g,skin.material);
    mesh.name="Portrait surface";
    mesh.layers.enable(portraitLayer);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.bind(skin.skeleton,skin.bindMatrix);
    skin.parent!.add(mesh);
    // A close-up can first be requested in the middle of a pose.
    // Resolve the attached bind matrix before any skin-mounted parts
    // sample a vertex, including on the first frame after creation.
    mesh.updateMatrixWorld(true);
    const locate=frontSites(g,1.632,1.689);
    // Use the portrait subdivision stencil at rest so changing the
    // haircut during a blink or a word cannot move the follicles.
    // Run only when the fitted head or its level of detail changes.
    function scalpRest() {
      const pos=base.getAttribute("position");
      const neutral=new T.BufferAttribute(new Float32Array(ids.length*3),3);
      for(let j=0;j<ids.length;j++) {
        const i=ids[j]!;
        neutral.setXYZ(j,pos.getX(i),pos.getY(i),pos.getZ(i));
      }
      const rest=new T.BufferAttribute(new Float32Array(g.getAttribute("position").count*3),3);
      surface.offsets(neutral,rest);
      return rest;
    }
    return {surface,mesh,brows:browHairs(skin,g,locate),locate,scalpRest};
  }
  let high:ReturnType<typeof build>|undefined;
  return {
    fit(q:Profile,color:T.Color){profile=q;tint=color;dirty=true;},
    move(active:boolean,blink:number) {
      show(active);
      if(!active) {
        if(high) high.brows.mesh.visible=high.mesh.visible=false;
        return;
      }
      const {mesh,surface,brows}=high??=build();
      brows.mesh.visible=mesh.visible=true;
      if(dirty) brows.fit(profile,tint);
      mesh.material=skin.material;
      if(!dirty && !influence.some((x,i)=>Math.fround(x)!==prev[i])) return high;
      if(dirty && base.hasAttribute("covered")) {
        copy("covered",1);
        surface.interpolate("covered");
      }
      const correction=base.getAttribute("lidFit");
      for(let j=0;j<ids.length;j++) {
        const i=ids[j]!;
        T.Mesh.prototype.getVertexPosition.call(skin,i,v);
        if(blink>0) v.addScaledVector(dv.fromBufferAttribute(correction,i),blink);
        p.setXYZ(j,v.x,v.y,v.z);
      }
      surface.update();
      const n=mesh.geometry.getAttribute("normal"),bn=base.getAttribute("normal");
      for(let j=0;j<ids.length;j++) if(rim.has(rep[j]!)) {
        const i=ids[j]!;
        n.setXYZ(j,bn.getX(i),bn.getY(i),bn.getZ(i));
      }
      brows.move();
      prev.set(influence);
      dirty=false;
      return high;
    },
  };
}
