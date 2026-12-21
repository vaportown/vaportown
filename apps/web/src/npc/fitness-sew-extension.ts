import { contactPalette } from "./fitness-contact-palette";
import {
  BufferAttribute, BufferGeometry, MathUtils, Matrix3, Matrix4, Uint16BufferAttribute, Vector3,
  type SkinnedMesh,
} from "three";
import { cuffEdges } from "./fitness-sew-facing";

const { lerp, clamp, smoothstep:smooth }=MathUtils;
const turn=2*Math.PI;
type Layer={relaxed:BufferAttribute;movement:BufferAttribute};

// The source has two UV copies of the inner sleeve seam. Walk the
// welded boundary instead of sorting projected angles. In a fitted cap
// some neighbouring stitches nearly coincide when seen along the arm.
function aperture(g:BufferGeometry,side:number,edges:ReturnType<typeof cuffEdges>) {
  const p=g.getAttribute("position");
  const same=new Map<string,number>(),links=new Map<number,number[]>();
  function stitch(i:number) {
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1.e5)).join("/");
    if(!same.has(key)) {
      same.set(key,i);
      links.set(i,[]);
    }
    return same.get(key)!;
  }
  for(const [a,b] of edges.values()) {
    if(side*p.getX(a)<0) continue;
    const i=stitch(a),j=stitch(b);
    if(i===j) continue;
    links.get(i)!.push(j);links.get(j)!.push(i);
  }
  const start=[...links.keys()].reduce((a,b)=>side*(p.getX(a)-p.getX(b))<0 ? a : b);
  const order=[start];
  for(let k=0;k<links.size-1;k++) {
    const row=links.get(order[k]!)!;
    if(row.length!==2) throw Error("Open sleeve seam");
    order.push(row[0]===order[k-1] ? row[1]! : row[0]!);
  }
  return order;
}

// Section the wearer's upper arm, forearm and wrist in the local frame
// of the elbow. The same intersections furnish the arm's edited shape
// and the joint weights on each side of the bend.
function crossSections(skin:SkinnedMesh,side:number) {
  const {bones,boneInverses}=skin.skeleton;
  const joint=(name:string)=>bones.findIndex(b=>b.name===(side>0 ? "Left" : "Right")+name);
  const arm=joint("Arm"),elbow=joint("ForeArm"),hand=joint("Hand");
  const mirror=(v:Vector3)=>{v.x*=side;return v;};
  const at=(i:number)=>mirror(new Vector3().setFromMatrixPosition(boneInverses[i]!.clone().invert()));
  const pivot=at(elbow),upper=pivot.clone().sub(at(arm)).normalize(),lower=at(hand).sub(pivot).normalize();
  const g=skin.geometry,p=g.getAttribute("position"),ix=g.index!.array;
  const ids=g.getAttribute("skinIndex"),load=g.getAttribute("skinWeight");
  const samples:Vector3[]=[];
  const keep=new Int32Array(p.count).fill(-1),source:number[]=[];
  for(let i=0;i<p.count;i++) {
    if(p.getX(i)*side<.142) continue;
    let weight=0;
    for(let j=0;j<4;j++) {
      const id=ids.getComponent(i,j);
      if(id===arm || id===elbow || id===hand) weight+=load.getComponent(i,j);
    }
    if(weight<.128) continue;
    keep[i]=samples.length;
    source.push(i);
    samples.push(mirror(new Vector3().fromBufferAttribute(p,i)).sub(pivot));
  }
  const next=new Set<number>(),edges:number[]=[];
  for(let i=0;i<ix.length;i++) {
    const a=keep[ix[i]!]!;
    if(a<0) continue;
    const b=keep[ix[i%3===2 ? i-2 : i+1]!]!;
    if(b<0) continue;
    const key=Math.min(a,b)*samples.length+Math.max(a,b);
    if(next.has(key)) continue;
    next.add(key);
    edges.push(a,b);
  }
  const heights=new Float64Array(samples.length);
  const tangent=new Vector3(),u=new Vector3(),v=new Vector3(),center=new Vector3(),q=new Vector3();
  function section(distance:number,straight=false) {
    const flex=straight ? 0 : smooth(distance,-.077,.077);
    tangent.copy(upper).lerp(lower,flex).normalize();
    u.set(-tangent.y,tangent.x,0).normalize();
    v.crossVectors(tangent,u);
    center.copy(tangent).multiplyScalar(distance);
    for(let i=0;i<samples.length;i++) heights[i]=samples[i]!.dot(tangent)-distance;
    const ring:Array<{a:number;b:number;t:number;x:number;y:number}>=[];
    for(let i=0;i<edges.length;i+=2) {
      const a=edges[i]!,b=edges[i+1]!,x=heights[a]!,y=heights[b]!;
      if((x<0)===(y<0)) continue;
      const t=x/(x-y);
      q.copy(samples[a]!).lerp(samples[b]!,t).sub(center);
      if(q.lengthSq()>.129**2) continue;
      ring.push({a:source[a]!,b:source[b]!,t,x:q.dot(u),y:q.dot(v)});
    }
    center.add(pivot);
    return ring;
  }
  return {mirror,upper,pivot,arm,section,center,tangent,u,v,ids,load};
}

const wristLining=[-.00016,-.00083,-.00149,-.00192,-.0025,-.00276];
const turnback=[
  [.00016,-.00016,.98],[.00065,-.00088,.89],[.00037,-.00185,.72],
  [-.00166,-.00254,.55],[-.0062,-.0048,.42],[-.0134,-.0152,.28],
] as const;

type Sample=ReturnType<ReturnType<typeof contactPalette>>;

// One continuous extension per arm. The top course uses the exact
// short-sleeve points, including the draped offset and skin weights.
// Intermediate courses bridge to the measured forearm. At the wrist
// the outer cloth turns under towards the wearer to close the cuff.
export function sleevePattern(skin:SkinnedMesh,shirt:SkinnedMesh,length:number,loft:number,layer?:Layer,elbow=skin,ends?:{x:number;y:number}) {
  const base=shirt.geometry,rest=base.getAttribute("position");
  const surface=layer?.relaxed??rest;
  const joints=base.getAttribute("skinIndex"),load=base.getAttribute("skinWeight");
  const repeat=Math.max(8,Math.ceil((length+.123)/.014));
  const rows=repeat+1+turnback.length;
  const open=cuffEdges(base);
  const rings=[aperture(base,1,open),aperture(base,-1,open)];
  const vertices=rows*(rings[0]!.length+rings[1]!.length+2);
  const g=new BufferGeometry();
  const make=(name:string,n:number)=>{
    const attr=new BufferAttribute(new Float32Array(vertices*n),n);
    g.setAttribute(name,attr);
    return attr;
  };
  const pos=make("position",3),uv=make("uv",2),axis=make("sleeveAxis",4),pin=make("seamPoint",3);
  const motion=make("seamTravel",3),weight=make("skinWeight",4);
  const index=new Uint16BufferAttribute(new Uint16Array(vertices*4),4);
  g.setAttribute("skinIndex",index);
  const anchors:number[]=[],joins:number[]=[],faces:number[]=[];
  const q=new Vector3(),v=new Vector3(),stamp=new Vector3();
  const bend:ReturnType<typeof sleeveBend>[]=[];
  let offset=0;
  for(const [id,ring] of rings.entries()) {
    const side=id ? -1 : 1;
    const end=ends ? id ? ends.y : ends.x : length;
    // Take both the support and the joint influences from the visible
    // elbow. A broad arm's refined skin can move several millimetres
    // away from its coarse cage during a reach. Beyond the subdivision
    // patch, the original forearm continues through the wrist.
    const refined=crossSections(elbow,side);
    const distal=end>.098 && elbow!==skin ? crossSections(skin,side) : refined;
    let section=refined;
    const {mirror,pivot,upper,u,v:forward}=section;
    section.section(-.132);
    const angle=(i:number)=>{
      mirror(q.fromBufferAttribute(surface,i)).sub(pivot);
      return Math.atan2(q.dot(forward),q.dot(u));
    };
    const first=angle(ring[0]!);
    const dec=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
    if(dec(angle(ring[1]!)-first)<0) ring.push(...ring.splice(1).reverse());
    const width=ring.length+1;
    const start=ring.map(i=>mirror(q.fromBufferAttribute(surface,i)).sub(pivot).dot(upper));
    const mean=start.reduce((a,b)=>a+b,0)/ring.length;
    const theta=ring.map((i,j)=>{
      const regular=first+j*turn/ring.length;
      return regular+dec(angle(i)-regular);
    });
    const values=new Float64Array(skin.skeleton.bones.length),used:number[]=[];
    const add=(i:number,w:number)=>{
      if(w<=0) return;
      if(!values[i]) used.push(i);
      values[i]=values[i]!+w;
    };
    const transfer=(i:number,f:number)=>{
      for(let k=0;k<4;k++) {
        const value=section.load.getComponent(i,k);
        if(value>0) add(section.ids.getComponent(i,k),f*value);
      }
    };
    const boundary=new Float64Array(width);
    let sectionPoints:ReturnType<typeof section.section>=[];
    for(let row=0;row<rows;row++) {
      const distance=lerp(mean,end,Math.min(1,row/repeat));
      section=distance>.098 ? distal : refined;
      const {tangent,center,u,v:forward}=section;
      if(row<=repeat) sectionPoints=section.section(distance,end<0);
      if(row && !sectionPoints.length) throw Error("Missing sleeve section");
      const fold=turnback[row-repeat-1];
      const cuff=1-smooth(end-distance,.024,.034);
      // The cap holds the first course. Match the arm weights within
      // the next two courses while the cloth still has room to taper.
      const bearing=smooth(distance-mean,0,.025);
      const easing=smooth(distance-mean,0,.057);
      for(let j=0;j<width;j++) {
        const col=j%ring.length,edge=ring[col]!,i=offset+row*width+j;
        const a=lerp(theta[col]!,first+turn*col/ring.length,smooth(distance-mean,.008,.101));
        const x=Math.cos(a),y=Math.sin(a);
        const along=distance+(start[col]!-mean)*(1-easing);
        const roll=fold?.[0]??0;
        // The wrist opening is a turned double knit. Its inside
        // follows the next wider section of the forearm instead of
        // closing the last course across the wearer's wrist.
        const wrist=length>.20;
        const radial=wrist && fold ? wristLining[row-repeat-1]! : fold?.[1]??0;
        if(!row) {
          q.fromBufferAttribute(surface,edge);
          stamp.fromBufferAttribute(rest,edge);
          for(let k=0;k<4;k++) {
            index.setComponent(i,k,joints.getComponent(edge,k));
            weight.setComponent(i,k,load.getComponent(edge,k));
          }
        } else {
          let support=boundary[j]!;
          if(fold) {
            // Every return of the turned cuff shares its last outer
            // section's radius and weights. Only the offset changes.
            const rim=offset+repeat*width+j;
            for(let k=0;k<4;k++) {
              index.setComponent(i,k,index.getComponent(rim,k));
              weight.setComponent(i,k,weight.getComponent(rim,k));
            }
          } else {
            for(const s of sectionPoints) support=Math.max(support,s.x*x+s.y*y);
            if(row===repeat) boundary[j]=support;
            // Blend nearby samples of the same arm section, including
            // both influences wherever the body crosses the elbow.
            let sum=0;
            for(const s of sectionPoints) {
              const near=(s.x-x*support)**2+(s.y-y*support)**2;
              const fall=1/(near+.000076)**2;
              transfer(s.a,fall*(1-s.t));transfer(s.b,fall*s.t);
              sum+=fall;
            }
            for(let k=0;k<4;k++) add(joints.getComponent(edge,k),
              sum*load.getComponent(edge,k)*(1-bearing)/Math.max(.000001,bearing));
            used.sort((a,b)=>values[b]!-values[a]!);
            let total=0;
            for(let k=0;k<4 && k<used.length;k++) total+=values[used[k]!]!;
            for(let k=0;k<4;k++) {
              index.setComponent(i,k,used[k]??0);
              weight.setComponent(i,k,k<used.length ? values[used[k]!]!/total : 0);
            }
            for(const id of used) values[id]=0;
            used.length=0;
          }
          const barrel=.5+.5*Math.sin(a*6+3.6*distance+.74*Math.sin(a*2+.27));
          const forearm=smooth(distance,-.11,.042)*(1-smooth(distance,.12,.237));
          const tuck=Math.exp(-(((end-distance-.051)/.031)**2));
          const excess=(.006+.0055*forearm+.0048*tuck)*loft;
          // Let the opening clear the bend when the forearm rotates
          // into the sleeve, before the cuff starts to gather.
          const opening=end<0 ? .0051*smooth(y,.36,.846)*smooth(distance,-.083,-.048) : 0;
          const facing=wrist ? .0031*smooth(distance-end,-.056,-.015) : 0;
          const radius=Math.max(.016,support)+opening+facing+.0017+excess*(.72+.49*barrel)*(1-.54*cuff)+radial;
          q.copy(center).addScaledVector(tangent,along-distance+roll).addScaledVector(u,x*radius).addScaledVector(forward,y*radius);
          v.fromBufferAttribute(surface,edge);
          v.x*=side;
          v.addScaledVector(upper,along-start[col]!);
          q.lerp(v,1-easing);
          if(easing<1 && !fold) {
            // The straight continuation of the short sleeve can cut
            // through the biceps before reaching its first full course.
            // Ease that transition out along the measured cross section.
            v.copy(u).multiplyScalar(x).addScaledVector(forward,y);
            const depth=q.dot(v)-center.dot(v);
            const allowance=smooth(distance-mean,.001,.025)*(1-smooth(easing,.73,1));
            q.addScaledVector(v,allowance*clamp(support+.0045+.0042*smooth(y,.31,.86)-depth,0,.007));
          }
          mirror(q);
          stamp.copy(q);
        }
        pos.setXYZ(i,q.x,q.y,q.z);
        pin.setXYZ(i,stamp.x,stamp.y,stamp.z);
        // The length coordinate is signed distance from the elbow.
        uv.setXY(i,along+roll,j/ring.length);
        axis.setXYZW(i,x,y,easing,fold?.[2]??1);
        if(easing<1 && layer) anchors.push(i,edge,1-easing);
        if(j<width-1 && row<rows-1) {
          const right=i+1,down=i+width;
          if(side>0) faces.push(i,right,down,right,down+1,down);
          else faces.push(i,down,right,right,down,down+1);
        }
      }
      joins.push(offset+row*width,offset+row*width+width-1);
    }
    const lower=estimate(refined.section(.081));
    bend.push(end<0 ? gather(g,skin,side,offset,repeat,width,mean,end,section.arm,lower)
      : sleeveBend(g,skin,side,offset,offset+rows*width,estimate(refined.section(-.083)),lower));
    offset+=rows*width;
  }
  g.setIndex(faces);
  g.computeVertexNormals();
  const normal=g.getAttribute("normal");
  for(let i=0;i<joins.length;i+=2) {
    const a=joins[i]!,b=joins[i+1]!;
    q.fromBufferAttribute(normal,a).add(v.fromBufferAttribute(normal,b)).normalize();
    normal.setXYZ(a,q.x,q.y,q.z);normal.setXYZ(b,q.x,q.y,q.z);
  }
  const palette=contactPalette(g,skin);
  function move(mesh?:SkinnedMesh) {
    motion.array.fill(0);
    const movement=layer?.movement;
    if(movement) for(let i=0;i<anchors.length;i+=3) {
      const k=anchors[i]!,id=anchors[i+1]!,w=anchors[i+2]!;
      motion.setXYZ(k,w*movement.getX(id),w*movement.getY(id),w*movement.getZ(id));
    }
    if(mesh) {
      const read=palette(mesh);
      for(const shape of bend) shape(mesh,read);
    }
    motion.needsUpdate=true;
  }
  move();
  return {geometry:g,move};
}

// When the forearm closes on the upper arm, a material line through
// the inside of the bend cannot follow both bones independently. Span
// the moving crease in its bisector frame. The support height comes
// from the two measured arm sections either side of the joint.
function sleeveBend(g:BufferGeometry,skin:SkinnedMesh,side:number,begin:number,end:number,
    upper:ReturnType<typeof estimate>,lower:ReturnType<typeof estimate>) {
  const {bones}=skin.skeleton;
  const bone=(name:string)=>bones.find(b=>b.name===(side===1 ? "Left" : "Right")+name)!;
  const arm=bone("Arm"),elbow=bone("ForeArm"),wrist=bone("Hand");
  const root=new Vector3(),a=new Vector3(),b=new Vector3(),q=new Vector3();
  const across=new Vector3(),inner=new Vector3(),along=new Vector3();
  const uv=g.getAttribute("uv"),axis=g.getAttribute("sleeveAxis"),delta=g.getAttribute("seamTravel");
  const samples:number[]=[];
  for(let i=begin;i<end;i++) {
    const t=uv.getX(i);
    const weight=smooth(t,-.117,-.062)*(1-smooth(t,.087,.151))*axis.getZ(i);
    if(weight>0) samples.push(i,weight,t);
  }
  return (mesh:SkinnedMesh,read:Sample)=>{
    root.setFromMatrixPosition(elbow.matrixWorld).applyMatrix4(mesh.bindMatrixInverse);
    a.setFromMatrixPosition(arm.matrixWorld).applyMatrix4(mesh.bindMatrixInverse).sub(root).normalize();
    b.setFromMatrixPosition(wrist.matrixWorld).applyMatrix4(mesh.bindMatrixInverse).sub(root).normalize();
    const cosine=Math.sqrt(Math.max(0,(1+a.dot(b))*.5));
    const pressure=smooth(cosine,.244,.68);
    if(!pressure) return;
    const sine=Math.sqrt(Math.max(.226,1-cosine*cosine));
    across.crossVectors(a,b).normalize().multiplyScalar(side);
    inner.addVectors(a,b).normalize();
    along.subVectors(a,b).normalize();
    const taper=Math.max(.091,sine-.611*cosine);
    const fold=smooth(cosine,.547,.81);
    for(let j=0;j<samples.length;j+=3) {
      const i=samples[j]!,w=pressure*samples[j+1]!,t=samples[j+2]!;
      read(i,q).sub(root);
      const x=q.dot(across),y=q.dot(inner),z=q.dot(along);
      if(y<-.012) continue;
      const r=upper.front*Math.sqrt(Math.max(0,1-((x-upper.center)/upper.radius)**2));
      const s=lower.front*Math.sqrt(Math.max(0,1-((x-lower.center)/lower.radius)**2));
      const top=Math.max(r,s);
      // As the palm turns, use the space between the two moving arm
      // sections to find the crease. In a deep fold that space closes,
      // so the original cloth direction determines which side returns.
      const before=y*sine-Math.abs(z)*cosine;
      const inside=smooth(before,-.002,.025);
      const facing=smooth(axis.getY(i),-.16,.385);
      const gain=w*smooth(top,.004,.033)*smooth(y,-.012,.019)*lerp(inside,facing,fold);
      if(!gain) continue;
      const centre=(s-r)/Math.max(.45,2*cosine);
      const crease=centre-t*taper;
      const slide=clamp(crease-z,-.037,.037)*gain*fold;
      const height=Math.max(r+(z+slide)*cosine,s-(z+slide)*cosine)/sine+.005*fold;
      const push=gain*clamp(height-y,0,.069);
      // Sliding the inner pleat can pull its lateral return through
      // the forearm. Preserve the radial clearance behind the crease
      // by spending lost depth as width across the elbow.
      const after=(y+push)*sine-Math.abs(z+slide)*cosine;
      const spread=Math.sqrt(Math.max(0,x*x+before*before-after*after))-Math.abs(x);
      const sideLoad=smooth(-before,.002,.016)*smooth(Math.abs(x),.016,.038);
      const acrossShift=sideLoad*Math.sign(x)*clamp(spread,0,.008);
      q.copy(inner).multiplyScalar(push).addScaledVector(along,slide).addScaledVector(across,acrossShift);
      delta.setXYZ(i,delta.getX(i)+q.x,delta.getY(i)+q.y,delta.getZ(i)+q.z);
    }
  };
}

function estimate(points:ReturnType<ReturnType<typeof crossSections>["section"]>) {
  let front=0,left=0,right=0;
  for(const {x,y} of points) {
    left=Math.min(x,left);right=Math.max(x,right);
    front=Math.max(y,front);
  }
  return {front:front+.006,center:(left+right)*.5,radius:(right-left)*.5+.008};
}

// The above-elbow cuff stays on the upper arm. When the forearm rises,
// slide the cloth up its measured sections instead of wrapping this
// open edge around both bones. Distribute the shortening from the cap
// to the cuff so intermediate courses cannot turn back through it.
function gather(g:BufferGeometry,skin:SkinnedMesh,side:number,base:number,repeat:number,width:number,
    start:number,end:number,joint:number,lower:ReturnType<typeof estimate>) {
  const {bones,boneInverses}=skin.skeleton;
  const bone=(name:string)=>bones.find(b=>b.name===(side>0 ? "Left" : "Right")+name)!;
  const arm=bones[joint]!,elbow=bone("ForeArm"),wrist=bone("Hand");
  const pos=g.getAttribute("position"),delta=g.getAttribute("seamTravel");
  const rigid=new Matrix4(),frame=new Matrix4(),linear=new Matrix3(),root=new Vector3(),up=new Vector3(),inner=new Vector3();
  const across=new Vector3(),q=new Vector3(),v=new Vector3(),d=new Vector3(),n=new Vector3();
  const span=Math.max(.036,end-start),rim=base+repeat*width;
  const draw=new Float32Array(width);
  return (mesh:SkinnedMesh,read:Sample)=>{
    frame.multiplyMatrices(arm.matrixWorld,boneInverses[joint]!).multiply(mesh.bindMatrix);
    linear.setFromMatrix4(rigid.copy(frame.premultiply(mesh.bindMatrixInverse)));
    frame.invert().multiply(mesh.bindMatrixInverse);
    const local=(p:Vector3,b:typeof arm)=>p.setFromMatrixPosition(b.matrixWorld).applyMatrix4(frame);
    local(root,elbow);
    local(up,arm).sub(root).normalize();
    local(inner,wrist).sub(root).normalize();
    const dot=inner.dot(up);
    if(dot<-.889) return;
    const flex=smooth(dot,-.889,-.021);
    const transfer=smooth(dot,-.592,-.075);
    const sine=Math.sqrt(Math.max(.26,1-dot*dot));
    inner.addScaledVector(up,-dot).normalize();
    across.crossVectors(up,inner).multiplyScalar(side);
    for(let j=0;j<width;j++) {
      q.fromBufferAttribute(pos,rim+j).sub(root);
      const x=q.dot(across),y=q.dot(inner);
      const radius=(lower.front+.009)*Math.sqrt(Math.max(.21,1-.58*((x-lower.center)/lower.radius)**2));
      const facing=smooth(y,-.033,.043);
      const height=(radius+y*dot)/sine;
      const rise=(height+end)*facing;
      draw[j]=flex*clamp(rise,0,span*.851);
    }
    for(let j=0;j<width;j++) {
      const lo=j===0 ? width-2 : j-1,hi=j===width-1 ? 1 : j+1;
      const rise=.5*draw[j]!+.25*(draw[lo]!+draw[hi]!);
      if(!rise && !transfer) continue;
      // A single displacement on the turned section preserves its
      // rolled thickness, including the narrow stitch allowance.
      const stretch=1-rise/span;
      for(let row=1;row<=repeat+turnback.length;row++) {
        const i=base+row*width+j;
        if(row<=repeat) {
          const sample=row*stretch;
          const k=Math.min(Math.floor(sample),repeat-1),a=base+k*width+j;
          q.fromBufferAttribute(pos,a).lerp(v.fromBufferAttribute(pos,a+width),sample-k);
          n.copy(q).sub(root);
          n.addScaledVector(up,-n.dot(up)).normalize();
          const pack=smooth(rise,.004,.042)*smooth(row/repeat,0,.372);
          d.subVectors(q,v.fromBufferAttribute(pos,i))
            .addScaledVector(n,pack*(.0032+.00142*Math.cos(10.7*row/repeat)))
            .applyMatrix3(linear);
        }
        q.fromBufferAttribute(pos,i);
        read(i,v);
        q.applyMatrix4(rigid).sub(v).multiplyScalar(transfer*smooth(row/repeat,0,.43)).add(d);
        delta.setXYZ(i,delta.getX(i)+q.x,delta.getY(i)+q.y,delta.getZ(i)+q.z);
      }
    }
  };
}
