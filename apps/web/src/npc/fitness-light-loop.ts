import * as T from "three";
import type { Profile } from "./roster";
import type { drape } from "./fitness-necklace-drape";
import { partyTone } from "./fitness-kinetic-party-color";

const tau=Math.PI*2;
type Path=ReturnType<typeof drape>["outer"];

// Sweep a closed acrylic jacket over the same contact curve as the
// chain. The inner strand, when present, has its own length and inertia.
function channel(parent:T.Group,route:Path,width:number,p:Profile,inner:boolean) {
  const collar=p.neckLight===3,beads=p.neckLight===4;
  const stations=beads ? 432 : collar ? 240 : 156,sides=10,size=stations*sides;
  const g=new T.BufferGeometry();
  const make=()=>new T.BufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage);
  const points=make(),normal=make(),shade=make(),faces:number[]=[];
  const lens=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.29,clearcoat:.57,clearcoatRoughness:.214});
  lens.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*1.432;");
  };
  const rail=new T.MeshPhysicalMaterial({color:0x40414a,metalness:.74,roughness:.32});
  const mesh=new T.Mesh(g,[lens,rail]);
  mesh.name=inner ? "Inner glow loop" : "Glow loop";
  mesh.frustumCulled=false;
  mesh.receiveShadow=true;
  parent.add(mesh);
  const metal:number[]=[];
  for(let i=0;i<stations;i++) for(let j=0;j<sides;j++) {
    const a=i*sides+j,b=i*sides+(j+1)%sides;
    const m=i>=stations-4 || (collar && (i%10>=8 || j===3 || j===7)) || (beads && i%12===11);
    const dst=m ? metal : faces;
    dst.push(a,b,(a+sides)%size,b,(b+sides)%size,(a+sides)%size);
  }
  g.setAttribute("position",points).setAttribute("normal",normal).setAttribute("color",shade);
  g.setIndex(faces.concat(metal));
  g.addGroup(0,faces.length,0);
  g.addGroup(faces.length,metal.length,1);
  const center=new T.Vector3(),tangent=new T.Vector3(),out=new T.Vector3(),up=new T.Vector3();
  const vertex=new T.Vector3(),n=new T.Vector3(),color=new T.Color();
  const radius=width*(inner ? .39 : .471);
  return {
    move(phase:number) {
      for(let i=0;i<stations;i++) {
        const t=i/stations;
        route.sample(t,center,tangent,out);
        up.crossVectors(tangent,out).normalize();
        out.crossVectors(up,tangent).normalize();
        const u=((i%12)+.5)/6-1;
        const r=radius*(beads ? Math.sqrt(1-.957*u*u) : i>=stations-5 ? 1.22 : 1);
        color.setHex(partyTone(p.partyColor,p.pulse,phase,t+(inner ? .21875 : 0)));
        if(collar && i%10>3) color.multiplyScalar(.434);
        for(let j=0;j<sides;j++) {
          const angle=tau*j/sides,along=Math.cos(angle),across=Math.sin(angle);
          n.copy(out).multiplyScalar(along).addScaledVector(up,across*(collar ? .38 : 1));
          if(beads) n.addScaledVector(tangent,u*radius/r);
          n.normalize();
          vertex.copy(center).addScaledVector(out,r*along*(collar ? .594 : 1))
            .addScaledVector(up,r*across*(collar ? 1.6 : 1));
          const index=i*sides+j;
          points.setXYZ(index,vertex.x,vertex.y,vertex.z);
          normal.setXYZ(index,n.x,n.y,n.z);
          shade.setXYZ(index,color.r,color.g,color.b);
        }
      }
      points.needsUpdate=normal.needsUpdate=shade.needsUpdate=true;
    },
    dispose() {
      mesh.removeFromParent();lens.dispose();rail.dispose();g.dispose();
    },
  };
}
export function lightLoops(parent:T.Group,rig:ReturnType<typeof drape>,p:Profile,width:number) {
  const loop=channel(parent,rig.outer,width,p,false);
  const inside=rig.inner && channel(parent,rig.inner,width,p,true);
  return {
    move(phase:number) {loop.move(phase);inside?.move(phase);},
    dispose() {loop.dispose();inside?.dispose();},
  };
}
