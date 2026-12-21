import * as T from "three";
import { contourShader, type bindContours } from "./fitness-layers";
import type { knitMesh } from "./fitness-knit-mesh";

type Fabric=ReturnType<typeof knitMesh>;
type Tap={vertices:number[];weights:number[]};

// A finding follows a patch of the *fitted* fabric. Save the three
// material coordinates once, before the body or the pose can change.
// The back faces have negative signed area in the front projection.
function tap(fabric:Fabric,x:number,y:number):Tap {
  const {points,indices}=fabric;
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i]!,b=indices[i+1]!,c=indices[i+2]!;
    const p=points[a]!;
    if(p.z>0 || Math.abs(p.y-y)>.051 || Math.abs(p.x-x)>.051) continue;
    const u=points[b]!.x-p.x,v=points[b]!.y-p.y,s=points[c]!.x-p.x,t=points[c]!.y-p.y;
    const det=u*t-v*s;
    if(det>=-1.e-11) continue;
    const j=((x-p.x)*t-(y-p.y)*s)/det,k=(u*(y-p.y)-v*(x-p.x))/det;
    if(Math.min(1-j-k,j,k)>=-1.e-6) return {vertices:[a,b,c],weights:[1-j-k,j,k]};
  }
  throw Error("Clasp outside the back panel");
}

const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);

// Millimetres in the local frame. The strap covers the middle of
// the crossbar. Its two ends pass under the front rails of the slide.
function slider() {
  const loop:T.Vector3[]=[];
  for(let i=0;i<4;i++) for(let j=0;j<=4;j++) {
    const angle=(i+j/4)*Math.PI/2;
    const x=(i===0 || i===3 ? 9.32 : -9.32)+1.89*Math.cos(angle);
    const y=(i<2 ? 4.64 : -4.64)+1.89*Math.sin(angle);
    loop.push(v(x,y,1.67-.0008*x*x));
  }
  return [
    new T.TubeGeometry(new T.CatmullRomCurve3(loop,true),76,.94,12,true),
    new T.TubeGeometry(new T.CatmullRomCurve3([v(-11.22,0,1.54),v(-9.4,0,.06),
      v(-7,0,-.92),v(7,0,-.92),v(9.4,0,.06),v(11.22,0,1.54)]),32,.83,10),
  ];
}

function eye() {
  return new T.TubeGeometry(new T.CatmullRomCurve3([
    v(-2.3,-2.35,-.47),v(-.61,-2.15,.93),v(.99,-1.56,1.16),
    v(1.38,0,1.16),v(.99,1.56,1.16),v(-.61,2.15,.93),v(-2.3,2.35,-.47),
  ]),18,.47,8);
}

// Batch both adjusters and the staggered hook-and-eye rows. Each
// component carries its own bone mix. Interpolating per vertex would
// make the narrow opening in the metal stretch during a shrug.
export function braHardware(panel:T.SkinnedMesh,fabric:Fabric,field:ReturnType<typeof bindContours>,straps:boolean) {
  const cloth=panel.geometry,body=cloth.getAttribute("position");
  const joints=cloth.getAttribute("skinIndex"),weight=cloth.getAttribute("skinWeight");
  const index:number[]=[],local:number[]=[],axes:number[]=[],ids:number[]=[],weights:number[]=[];
  const taps:{center:Tap;left:Tap;right:Tap;up:Tap;down:Tap;from:number;to:number;slide:boolean}[]=[];
  function place(shapes:T.BufferGeometry[],x:number,y:number,slide=false) {
    const center=tap(fabric,x,y),from=local.length/3;
    const influence=new Map<number,number>();
    center.vertices.forEach((id,i)=>{
      for(let j=0;j<4;j++) {
        const k=joints.getComponent(id,j);
        const w=Math.max(0,weight.getComponent(id,j)*center.weights[i]!);
        if(w>0) influence.set(k,(influence.get(k)??0)+w);
      }
    });
    const first=[...influence].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=first.reduce((sum,p)=>sum+p[1],0);
    for(const part of shapes) {
      const start=local.length/3;
      for(let i=0;i<part.index!.count;i++) index.push(start+part.index!.getX(i));
      local.push(...part.getAttribute("position").array);
      axes.push(...part.getAttribute("normal").array);
    }
    const to=local.length/3;
    for(let i=from;i<to;i++) for(let k=0;k<4;k++) {
      ids.push(first[k]?.[0]??0);
      weights.push((first[k]?.[1]??0)/total);
    }
    const d=slide ? .0076 : .002;
    taps.push({center,left:tap(fabric,x-d,y),right:tap(fabric,x+d,y),
      up:tap(fabric,x,y+d),down:tap(fabric,x,y-d),from,to,slide});
  }
  if(straps) {
    const slide=slider();
    for(const x of [-.083,.083]) place(slide,x,1.332,true);
  }
  const loop=[eye()];
  for(const y of straps ? [1.184,1.207] : [1.179,1.205,1.231,1.257])
    for(const x of [-.017,-.006,.006]) place(loop,x,y);
  const geometry=new T.BufferGeometry().setIndex(index);
  const position=new T.BufferAttribute(new Float32Array(local.length),3);
  const normals=new T.BufferAttribute(new Float32Array(axes.length),3);
  geometry.setAttribute("position",position).setAttribute("normal",normals);
  geometry.setAttribute("skinIndex",new T.Uint16BufferAttribute(ids,4));
  geometry.setAttribute("skinWeight",new T.Float32BufferAttribute(weights,4));
  for(const key of ["proximity","segmentOffset"]) geometry.setAttribute(key,new T.BufferAttribute(new Float32Array(local.length),3));
  const metal=new T.MeshStandardMaterial({color:0xd1b48c,metalness:.84,roughness:.27});
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  for(const m of [metal,depth]) {
    m.customProgramCacheKey=()=>"bra-hardware";
    m.onBeforeCompile=shader=>{
      if(m===depth) shader.vertexShader=shader.vertexShader.replace("#ifdef USE_DISPLACEMENTMAP",
        "#if defined(USE_DISPLACEMENTMAP) || defined(USE_SKINNING)");
      contourShader(shader,field);
    };
  }
  const mesh=new T.SkinnedMesh(geometry,metal);
  mesh.name="Bra hardware";
  mesh.bind(panel.skeleton,panel.bindMatrix);
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  mesh.customDepthMaterial=depth;
  panel.add(mesh);
  const p=new T.Vector3(),q=new T.Vector3(),u=new T.Vector3(),t=new T.Vector3(),n=new T.Vector3();
  function read(tap:Tap,out:T.Vector3) {
    out.setScalar(0);
    for(let i=0;i<3;i++) out.addScaledVector(q.fromBufferAttribute(body,tap.vertices[i]!),tap.weights[i]!);
    return out;
  }
  return {
    fit() {
      for(const {center,left,right,up,down,from,to,slide} of taps) {
        read(left,u).sub(read(right,p));
        const stretch=slide ? T.MathUtils.clamp(u.length()/.0152,.87,1.57) : 1;
        read(up,t).sub(read(down,p));
        n.crossVectors(u,t).normalize();
        u.normalize();
        t.crossVectors(n,u);
        read(center,p);
        for(let i=from;i<to;i++) {
          const k=3*i;
          q.copy(p).addScaledVector(u,.001*stretch*local[k]!).addScaledVector(t,.001*local[k+1]!).addScaledVector(n,.001*local[k+2]!);
          position.setXYZ(i,q.x,q.y,q.z);
          q.copy(u).multiplyScalar(axes[k]!/stretch).addScaledVector(t,axes[k+1]!).addScaledVector(n,axes[k+2]!).normalize();
          normals.setXYZ(i,q.x,q.y,q.z);
        }
      }
      position.needsUpdate=normals.needsUpdate=true;
    },
    dispose(){geometry.dispose();metal.dispose();depth.dispose();},
  };
}
