import { Box3, BufferAttribute, BufferGeometry, DynamicDrawUsage, MathUtils, SkinnedMesh, Sphere, Vector3 } from "three";
import { fabrics } from "./fitness-fabric-presets";

// Form a short return around the actual opening. Keep each duplicate
// in its own print coordinates but share its tangent across a UV seam.
export function turnedHem(panel:SkinnedMesh,weld:ArrayLike<number>,ribbed=false,waist=false,free=!ribbed && !waist,portraitCut=false) {
  const base=panel.geometry,index=base.index!.array;
  const rest=base.getAttribute("cutPosition"),n=rest.count;
  const chart=base.getAttribute("panelCut");
  let bottom=Infinity;
  if(!ribbed && free) for(let i=0;i<n;i++) bottom=Math.min(bottom,rest.getY(i));
  // A band and its adjoining panel have separate UVs. Include both
  // copies at the join so they cancel, leaving only the free rim.
  const band=new Uint8Array(n);
  for(let i=0;i<n;i++) {
    if(portraitCut && rest.getY(i)>1.164 || waist && rest.getY(i)>.875 || ribbed && chart.getW(i)>.31 || free && rest.getY(i)<bottom+.058) band[weld[i]!]=1;
  }
  const border=new Map<number,number>();
  const nextIndex=(i:number)=>i%3===2 ? i-2 : i+1;
  for(let j=0;j<index.length;j++) {
    const a=index[j]!,b=index[nextIndex(j)]!;
    const left=weld[a]!,right=weld[b]!;
    if(left===right || !band[left] || !band[right]) continue;
    const key=Math.min(left,right)*n+Math.max(left,right);
    if(!border.delete(key)) border.set(key,j);
  }
  if(!border.size) return;
  const rows=5,strip:number[]=[],ids:number[]=[],inside:number[]=[];
  const before=new Map<number,number>(),after=new Map<number,number>(),slots=new Map<number,number>();
  function slot(id:number,third:number) {
    let k=slots.get(id);
    if(k===undefined) {
      k=ids.length;
      ids.push(id);
      slots.set(id,k);
      inside.push(third);
    } else if((rest.getY(third)>rest.getY(inside[k]!))!==(waist && rest.getY(id)>.875)) inside[k]=third;
    return rows*k;
  }
  // Draw the neck first so portrait views can skip every cuff
  // and waistband triangle without adding another material group.
  const edge=Array.from(border.values());
  const neck=(j:number)=>Number(ribbed && rest.getY(index[j]!)>1.34 ||
    portraitCut && Math.abs(rest.getX(index[j]!))<.163 && rest.getY(index[j]!)>1.311);
  if(ribbed || portraitCut) edge.sort((i,j)=>neck(j)-neck(i));
  let collar=0,neckSlots=0;
  for(const j of edge) {
    const a=index[j]!,b=index[nextIndex(j)]!,c=index[nextIndex(nextIndex(j))]!;
    before.set(weld[b]!,a);
    after.set(weld[a]!,b);
    const l=slot(a,c),r=slot(b,c);
    for(let k=0;k<rows-1;k++) strip.push(l+k,l+k+1,r+k,r+k,l+k+1,r+k+1);
    if(neck(j)) {
      collar=strip.length;
      neckSlots=ids.length;
    }
  }
  const previous=ids.map(i=>before.get(weld[i]!)??i),next=ids.map(i=>after.get(weld[i]!)??i);
  const geometry=new BufferGeometry().setIndex(strip);
  const p=base.getAttribute("position") as BufferAttribute,normal=base.getAttribute("normal"),load=base.getAttribute("warp");
  const count=ids.length*rows;
  function changing(name:string,size:number) {
    const buffer=new BufferAttribute(new Float32Array(count*size),size).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name,buffer);
    return buffer;
  }
  const position=changing("position",3),normals=changing("normal",3),warp=changing("warp",4);
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  // The arc is sampled at 0, 45, 100 and 180 degrees. Negative
  // edge distance carries the light falloff inside the return.
  const across=[1,Math.SQRT1_2,-.173648,-1,-1];
  const around=[0,Math.SQRT1_2,.984808,0,0];
  const depth=[0,.00032,.00097,.00153,.0044];
  for(const name in base.attributes) {
    if(geometry.hasAttribute(name)) continue;
    const source=base.getAttribute(name),dim=source.itemSize;
    const data=new BufferAttribute(name==="skinIndex" ? new Uint16Array(count*dim) : new Float32Array(count*dim),dim);
    for(let j=0;j<ids.length;j++) {
      const i=ids[j]!,support=inside[j]!;
      const len=a.fromBufferAttribute(rest,i).distanceTo(b.fromBufferAttribute(rest,support));
      for(let r=0;r<rows;r++) {
        const f=name==="uv" || name==="panelCut" ? Math.min(.81,depth[r]!/Math.max(.001,len)) : 0;
        for(let k=0;k<dim;k++) {
          const value=source.getComponent(i,k);
          data.setComponent(j*rows+r,k,k<2 && f ? MathUtils.lerp(value,source.getComponent(support,k),f) : value);
        }
        if(name==="panelCut") data.setZ(j*rows+r,(ribbed ? -.08 : 0)-depth[r]!);
      }
    }
    geometry.setAttribute(name,data);
  }
  const hem=new SkinnedMesh(geometry,panel.material);
  hem.name=waist && !free ? "Trouser facing" : ribbed ? "Ribbed returns" : "Turned hem";
  hem.bind(panel.skeleton,panel.bindMatrix);
  hem.receiveShadow=true;
  hem.renderOrder=panel.renderOrder;
  hem.boundingSphere=new Sphere();
  panel.add(hem);
  hem.visible=false;
  const tangent=new Vector3(),out=new Vector3(),direction=new Vector3(),bounds=new Box3();
  // At a hard pleat a narrow quad can twist far enough to turn
  // one triangle inside out. Choose its diagonal from this frame's
  // geometry. The broad, nearly flat runs keep their index buffer.
  const triangles=geometry.index!,order=triangles.array;
  const axis=new Vector3(),side=new Vector3();
  function quality(i:number,j:number,k:number) {
    a.fromBufferAttribute(position,i);
    b.fromBufferAttribute(position,j).sub(a);
    c.fromBufferAttribute(position,k).sub(a);
    axis.crossVectors(b,c).normalize();
    side.fromBufferAttribute(normals,i);
    side.add(b.fromBufferAttribute(normals,j)).add(c.fromBufferAttribute(normals,k)).normalize();
    return side.dot(axis);
  }
  function creases(limit:number) {
    const stride=6*(rows-1);
    let dirty=false;
    for(let i=0;i<limit;i+=stride) {
      const l=order[i]!,r=Math.min(order[i+2]!,order[i+5]!);
      const twist=a.fromBufferAttribute(normals,l).dot(b.fromBufferAttribute(normals,r))<.58 ||
        a.fromBufferAttribute(normals,l+2).dot(b.fromBufferAttribute(normals,r+2))<.58;
      for(let k=0;k<rows-1;k++) {
        const j=i+6*k,x=l+k,y=r+k;
        if(!twist && order[j+2]===y) continue;
        let flip=false;
        if(twist) {
          const score=Math.min(quality(x,x+1,y),quality(y,x+1,y+1));
          flip=score<.08 && Math.min(quality(x,x+1,y+1),quality(x,y+1,y))>score+.04;
        }
        if(flip===(order[j+2]===y+1)) continue;
        order[j+2]=flip ? y+1 : y;
        order[j+3]=flip ? x : y;
        order[j+4]=flip ? y+1 : x+1;
        order[j+5]=flip ? y : y+1;
        dirty=true;
      }
    }
    if(dirty) triangles.needsUpdate=true;
  }
  let last=-1,previousFabric=-1,previousCount=0;
  return {move(fabric:number,show:boolean,portrait=false) {
    const limit=portrait ? collar : order.length;
    hem.visible=show && limit>0;
    if(!hem.visible || last===p.version && previousFabric===fabric && previousCount===limit) return;
    last=p.version;
    previousFabric=fabric;
    previousCount=limit;
    geometry.setDrawRange(0,limit);
    const loft=fabrics[fabric]!.height;
    const tape=MathUtils.clamp(.00125+loft*.29,.00135,.00176);
    const roll=ribbed || portraitCut ? MathUtils.clamp(.00082+loft*.26,.00085,.00118) :
      MathUtils.clamp(.00038+loft*.23,.00042,.00073);
    bounds.makeEmpty();
    for(let j=0;j<(portrait ? neckSlots : ids.length);j++) {
      const i=ids[j]!,offset=j*rows;
      const belt=waist && rest.getY(i)>.875;
      const radius=belt && !free ? tape : roll;
      a.fromBufferAttribute(p,i);
      b.fromBufferAttribute(p,previous[j]!);
      c.fromBufferAttribute(p,next[j]!);
      tangent.subVectors(a,b);
      c.sub(a);
      const span=Math.sqrt(Math.min(tangent.lengthSq()||1,c.lengthSq()||1));
      const fold=MathUtils.clamp(.33*span/radius,.45,3.85);
      tangent.normalize().add(c.normalize());
      if(tangent.lengthSq()<1.e-9) tangent.copy(c.lengthSq() ? c : b.set(1,0,0));
      // Smooth the twist of the return over the two adjacent
      // segments, then take a section perpendicular to the edge.
      direction.fromBufferAttribute(normal,i).addScaledVector(b.fromBufferAttribute(normal,previous[j]!),.5)
        .addScaledVector(b.fromBufferAttribute(normal,next[j]!),.5);
      out.crossVectors(tangent,direction);
      if(out.lengthSq()<1.e-10) {
        // A tightly pinched crease can put the smoothed normal along
        // the edge. Recover its outward side from the incident face.
        out.subVectors(a,b.fromBufferAttribute(p,inside[j]!));
        out.addScaledVector(tangent,-out.dot(tangent)/tangent.lengthSq());
        if(out.lengthSq()<1.e-10) {
          if(Math.abs(tangent.y)>.5*Math.abs(tangent.x)) out.set(0,-tangent.z,tangent.y);
          else out.set(tangent.z,0,-tangent.x);
        }
      }
      out.normalize();
      direction.crossVectors(out,tangent).normalize();
      const x=load.getX(i),y=load.getY(i),z=load.getZ(i),w=load.getW(i);
      for(let r=0;r<rows;r++) {
        const u=across[r]!,v=around[r]!;
        const h=r===4 ? belt ? -2-.26*fold : -2+.12*fold : u-1;
        const d=r===4 ? -fold : v;
        b.copy(a).addScaledVector(direction,radius*h).addScaledVector(out,radius*d);
        position.setXYZ(offset+r,b.x,b.y,b.z);
        b.copy(direction).multiplyScalar(u).addScaledVector(out,v);
        normals.setXYZ(offset+r,b.x,b.y,b.z);
        warp.setXYZW(offset+r,x,y,z,w);
      }
      bounds.expandByPoint(panel.applyBoneTransform(i,a));
    }
    creases(limit);
    bounds.getBoundingSphere(hem.boundingSphere!);
    hem.boundingSphere!.radius+=.017;
    position.needsUpdate=normals.needsUpdate=warp.needsUpdate=true;
  },dispose() {
    hem.removeFromParent();
    geometry.dispose();
  }};
}
