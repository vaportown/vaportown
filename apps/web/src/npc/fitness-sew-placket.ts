import * as T from "three";
import { buttonProfile, buttonMount, buttonPoint, buttonFaces } from "./fitness-sew-buttons";
import { panelContact, seamBinding } from "./fitness-sew-surface";

type Attribute=ReturnType<T.BufferGeometry["getAttribute"]>;
const segments=16,count=segments*buttonProfile.length+2;
const styles=[[1.019,.074,6],[1.284,.051,3]] as const;

// Pin each rigid closure at the centre of a small cross on the shirt.
// All its vertices share the same skin weights and cloth motion. A
// button remains round even as the two sides of the placket pull apart.
export function shirtButtons(shell:T.SkinnedMesh,relaxed:Attribute,movement:Attribute,
    deform:(shader:T.WebGLProgramParametersWithUniforms)=>void) {
  const source=shell.geometry,g=new T.BufferGeometry();
  const material=new T.MeshStandardMaterial({roughness:.306,metalness:.072});
  material.onBeforeCompile=shader=>{
    deform(shader);
    shader.vertexShader="attribute vec3 clothPin,pinTravel; varying vec2 disk;\n"+shader.vertexShader
      .replace("#include <begin_vertex>",`#include <begin_vertex>
        disk=uv;
        // Drive tissue and breathing at the pinned point on the shirt.
        #define position clothPin`)
      .replace("#include <project_vertex>",`#undef position
        transformed+=pinTravel;
        #include <project_vertex>`);
    shader.fragmentShader="varying vec2 disk;\n"+shader.fragmentShader
      .replace("#include <color_fragment>",`#include <color_fragment>
        float aa=clamp(.63*length(fwidth(disk)),.014,.43);
        float eye=length(abs(disk)-vec2(.205));
        float hollow=1.-smoothstep(.087-aa,.128+aa,eye);
        float span=length(vec2(max(abs(disk.x)-.21,0.),abs(disk.y)-.205));
        float yarn=1.-smoothstep(.016-aa*.42,.064+aa*.42,span);
        float shell=.5+.5*cos(7.*disk.x-2.9*disk.y+.4*sin(4.*disk.y));
        float nacre=mix(.62,.77,shell)+.085*smoothstep(.58,.91,length(disk));
        diffuseColor.rgb=mix(vec3(1.,.968,.887)*nacre*(1.-.966*hollow),vec3(.48,.46,.394),yarn);`);
  };
  const mesh=new T.SkinnedMesh(g,material);
  mesh.name="Shirt buttons";
  mesh.visible=false;
  mesh.frustumCulled=false;
  mesh.bind(shell.skeleton,shell.bindMatrix);
  shell.parent!.add(mesh);
  const make=(name:string,size=3)=>{
    const attr=new T.BufferAttribute(new Float32Array(6*count*size),size);
    g.setAttribute(name,attr);
    return attr;
  };
  const position=make("position"),normal=make("normal"),uv=make("uv",2);
  const pin=make("clothPin"),travel=make("pinTravel").setUsage(T.DynamicDrawUsage);
  const adjacent=["proximity","segmentOffset"].map(name=>({from:source.getAttribute(name),to:make(name)}));
  const bindings=seamBinding(g,source),q=new T.Vector3(),n=new T.Vector3();
  const faces:number[]=[];
  for(let j=0;j<6;j++) buttonFaces(Array.from({length:count},(_,k)=>j*count+k),segments,faces);
  g.setIndex(faces);
  const hits:NonNullable<ReturnType<typeof buttonMount>>["at"][]=[];
  function apply(style:number) {
    hits.length=0;
    mesh.visible=style===3 || style===5;
    if(!mesh.visible) return;
    const [start,step,pins]=styles[style===3 ? 0 : 1];
    const sample=panelContact(source,source.getAttribute("position"),.911,1.483,.064);
    for(let j=0;j<pins;j++) {
      const y=start+j*step;
      const radius=style===3 ? .00527 : .00574;
      const link=buttonMount(relaxed,sample,q.set(0,y,.226),radius)
        ??buttonMount(relaxed,sample,q.set(0,y,.113),radius);
      if(!link) continue;
      const first=count*hits.length;
      hits.push(link.at);
      link.update();
      const {origin,u,v,w,at}=link;
      const ids=Array.from({length:count},(_,k)=>first+k);
      for(const {from,to} of adjacent) {
        buttonPoint(at,from,q);
        for(const i of ids) to.setXYZ(i,q.x,q.y,q.z);
      }
      bindings.transfer(at);
      bindings.write(first);
      const weights=g.getAttribute("skinWeight"),bones=g.getAttribute("skinIndex");
      for(let k=0;k<count;k++) {
        const i=first+k,row=Math.floor(k/segments),ring=buttonProfile[row];
        const angle=2*Math.PI*(k%segments)/segments;
        const x=Math.cos(angle),y=Math.sin(angle);
        const r=ring?.[0]??0;
        const rise=.00047+.632*(ring?.[1]??(k===count-2 ? .00381 : .00045));
        const slope=ring?.[2]??0,face=(row<6 || k===count-2 ? 1 : -1)*Math.sqrt(1-slope*slope);
        q.copy(origin).addScaledVector(u,radius*x*r).addScaledVector(v,radius*y*r).addScaledVector(w,rise);
        n.copy(w).multiplyScalar(face).addScaledVector(u,x*slope).addScaledVector(v,y*slope);
        position.setXYZ(i,q.x,q.y,q.z);
        normal.setXYZ(i,n.x,n.y,n.z);
        uv.setXY(i,r*x,r*y);
        pin.setXYZ(i,at.point.x,at.point.y,at.point.z);
        if(k) {
          for(let s=0;s<4;s++) {
            bones.setComponent(i,s,bones.getComponent(first,s));
            weights.setComponent(i,s,weights.getComponent(first,s));
          }
        }
      }
    }
    g.setDrawRange(0,hits.length*faces.length/6);
    bindings.update();
    for(const attr of Object.values(g.attributes)) attr.needsUpdate=true;
    move();
  }
  function move() {
    if(!mesh.visible) return;
    for(let j=0;j<hits.length;j++) {
      buttonPoint(hits[j]!,movement,q);
      for(let k=0;k<count;k++) travel.setXYZ(j*count+k,q.x,q.y,q.z);
    }
    travel.needsUpdate=true;
  }
  return {apply,move};
}
