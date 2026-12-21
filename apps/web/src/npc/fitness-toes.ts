import * as T from "three";
import { digits, nailBeds } from "./fitness-foot-shape";
import { enamel } from "./fitness-nails";
import { softShadow } from "./fitness-light";

type Vertex=T.BufferAttribute|T.InterleavedBufferAttribute;
type Anchor={a:number;b:number;c:number;u:number;v:number;w:number;lift:number};
const columns=12,rows=15;
const stride=columns+1;
const signAt=(i:number)=>i<5 ? 1 : -1;

// Find the dorsal triangle under each point of a plate in the common
// toe chart. Keep its barycentric coordinates through every refit.
function dorsum(g:T.BufferGeometry) {
  const ref=g.getAttribute("headRest"),pad=g.getAttribute("toePad"),index=g.index!;
  const groups=Array.from({length:10},()=>[] as number[]);
  for(let i=0;i<index.count;i+=3) {
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    const id=pad.getZ(a);
    if(id<0 || pad.getZ(b)!==id || pad.getZ(c)!==id) continue;
    if(Math.max(ref.getY(a),ref.getY(b),ref.getY(c))<.007) continue;
    groups[id+(ref.getX(a)<0 ? 5 : 0)]!.push(i);
  }
  const anchors:Anchor[]=[];
  function attach(id:number,x:number,z:number,lift:number) {
    let best=-Infinity,hit:Anchor|undefined;
    for(const j of groups[id]!) {
      const a=index.getX(j),b=index.getX(j+1),c=index.getX(j+2);
      const ax=ref.getX(a),az=ref.getZ(a);
      const bx=ref.getX(b)-ax,bz=ref.getZ(b)-az;
      const cx=ref.getX(c)-ax,cz=ref.getZ(c)-az;
      const det=bx*cz-bz*cx;
      if(Math.abs(det)<1.e-12) continue;
      const v=((x-ax)*cz-(z-az)*cx)/det;
      const w=((z-az)*bx-(x-ax)*bz)/det;
      const u=1-v-w;
      if(Math.min(u,v,w)<-1.e-6) continue;
      const h=u*ref.getY(a)+v*ref.getY(b)+w*ref.getY(c);
      if(h<=best) continue;
      hit={a,b,c,u,v,w,lift};
      best=h;
    }
    if(!hit) throw Error("Toe plate falls outside the dorsal surface");
    anchors.push(hit);
  }
  return {anchors,attach};
}

// Ten independently fitted curved plates in one draw. Roll the edge
// into the skin so oblique views see the free lip and lateral walls.
export function nailPlates(skin:T.SkinnedMesh,g:T.BufferGeometry,tone:{value:T.Vector4},contact:Float32Array) {
  const {anchors,attach}=dorsum(g);
  const geom=new T.BufferGeometry();
  const indices:number[]=[],uv:number[]=[],bones:number[]=[],weights:number[]=[];
  for(let id=0;id<10;id++) {
    const toe=id%5,d=digits[toe]!,sign=signAt(id),bed=nailBeds[toe]!;
    const joint=skin.skeleton.bones.findIndex(b=>b.name===(sign>0 ? "Left" : "Right")+"ToeBase");
    const start=anchors.length;
    const add=(i:number,j:number,side:boolean)=>{
      // Place smaller facets where the plate curls into the fold.
      const column=2*i/columns-1,row=j/rows;
      const s=.59*column+.41*Math.sin(Math.PI*.5*column);
      const t=.57*row+.215*(1-Math.cos(Math.PI*row));
      const x=s*bed.reach(t)+bed.center;
      const end=d.end-bed.edge;
      const z=end-d.plate*(1.-t)-bed.arc(s)*(2*t-1);
      const u=d.x+x+d.slope*(z-d.end);
      const edge=Math.min(1-Math.abs(s),2*t);
      const vault=(1-s*s)*Math.sin(Math.PI*(.2+.66*t));
      const lift=side ? -.00054 : .000113+.000136*T.MathUtils.smoothstep(edge,0,.58)
        +(.00026-.000024*toe)*vault+.000141*T.MathUtils.smoothstep(t,.78,1);
      attach(id,sign*u,z,lift);
      uv.push(s,t,Number(side),id);
      bones.push(joint,0,0,0);
      weights.push(1,0,0,0);
    };
    const face=(a:number,b:number,c:number)=>{
      if(sign>0) indices.push(a,b,c);
      else indices.push(a,c,b);
    };
    for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++) {
      add(i,j,false);
      const k=start+i+j*stride;
      if(i<columns && j<rows) {
        face(k,k+stride,k+1);
        face(k+stride,k+stride+1,k+1);
      }
    }
    const rim:number[]=[];
    for(let j=0;j<rows;j++) rim.push(j*stride);
    for(let i=0;i<columns;i++) rim.push(rows*stride+i);
    for(let j=rows;j>0;j--) rim.push(j*stride+columns);
    for(let i=columns;i>0;i--) rim.push(i);
    const under=anchors.length;
    for(let j=0;j<rim.length;j++) {
      const k=rim[j]!,next=(j+1)%rim.length;
      add(k%stride,Math.floor(k/stride),true);
      face(start+k,under+j,start+rim[next]!);
      face(under+j,under+next,start+rim[next]!);
    }
  }
  const positions=new T.BufferAttribute(new Float32Array(anchors.length*3),3);
  geom.setAttribute("position",positions);
  geom.setAttribute("skinIndex",new T.Uint16BufferAttribute(bones,4));
  geom.setAttribute("skinWeight",new T.Float32BufferAttribute(weights,4));
  geom.setAttribute("nailChart",new T.Float32BufferAttribute(uv,4));
  geom.setIndex(indices);
  const coat=enamel(tone,contact);
  const material=coat.material,onCompile=material.onBeforeCompile.bind(material);
  material.customProgramCacheKey=()=>"fitness-toes";
  material.onBeforeCompile=(shader,renderer)=>{
    onCompile(shader,renderer);
    softShadow(shader);
  };
  const mesh=new T.SkinnedMesh(geom,material);
  mesh.name="Toenails";
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  mesh.bind(skin.skeleton,skin.bindMatrix);
  skin.parent!.add(mesh);
  const temp=new T.Vector3(),v=new T.Vector3(),normal=new T.Vector3();
  const sample=(dst:T.Vector3,attr:Vertex,{a,b,c,u,v,w}:Anchor)=>
    dst.fromBufferAttribute(attr,a).multiplyScalar(u)
      .addScaledVector(temp.fromBufferAttribute(attr,b),v)
      .addScaledVector(temp.fromBufferAttribute(attr,c),w);
  function pose() {
    const pos=g.getAttribute("position"),n=g.getAttribute("normal");
    for(let i=0;i<anchors.length;i++) {
      const a=anchors[i]!;
      sample(normal,n,a).normalize();
      sample(v,pos,a).addScaledVector(normal,a.lift);
      positions.setXYZ(i,v.x,v.y,v.z);
    }
    positions.needsUpdate=true;
    geom.computeVertexNormals();
  }
  return {mesh,refit:coat.apply,pose};
}
