import { gripRadius } from "./fitness-kinetic-party-pose";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Profile } from "./roster";
import type { MouthState } from "./fitness-kinetic-mouth";
import { diffuser, illuminate, stationU } from "./fitness-kinetic-party-lamp";
import { foldingFan } from "./fitness-kinetic-party-fan";

const tube=(a:number,b:number,ra:number,rb=ra)=>
  new T.CylinderGeometry(rb,ra,b-a,28).translate(0,.5*(a+b),0);
const torus=(y:number,r:number,t:number)=>new T.TorusGeometry(r,t,7,32)
  .rotateX(-Math.PI*.5).translate(0,y,0);
const dome=(y:number,r:number,h:number)=>new T.SphereGeometry(r,24,12).scale(1,h/r,1).translate(0,y,0);

function batch(parent:T.Group,parts:T.BufferGeometry[],material:T.Material,name:string) {
  for(const g of parts)if(!g.index)g.setIndex(Array.from({length:g.getAttribute("position").count},(_,i)=>i));
  const geometry=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;
  mesh.receiveShadow=mesh.castShadow=true;
  parent.add(mesh);
}

function wand(root:T.Group,handle:boolean) {
  const lamp=diffuser(handle?1.38:1.14);
  const light:T.BufferGeometry[]=[],trim:T.BufferGeometry[]=[],casework:T.BufferGeometry[]=[];
  if(handle) {
    casework.push(tube(-.053,.051,gripRadius),tube(.049,.058,gripRadius,.0117),tube(.058,.063,.0117,.0104));
    for(let i=0;i<16;i++)casework.push(torus(i*.0056-.043,gripRadius-.00012,.00027));
    const switchPlate=new RoundedBoxGeometry(.0101,.0138,.00186,2,.00092).translate(0,.047,.00958);
    trim.push(switchPlate,tube(-.054,-.05,.0095),tube(.056,.058,.01194),
      tube(.062,.065,.01097),tube(.195,.203,.0089,.012),tube(.202,.206,.01183));
    light.push(new T.SphereGeometry(.0036,16,9).scale(1,1,.51).translate(0,.047,.0101));
    light.push(tube(.064,.199,.00946,.00794),tube(-.061,-.054,.00932),dome(-.061,.00927,.0022));
    // A recessed star and raised metallic bezel, in the face of the wand.
    const star=(radius:number,ratio:number)=>{
      const shape=new T.Shape();
      for(let i=0;i<10;i++) {
        const a=i*Math.PI/5,r=i%2?radius*ratio:radius;
        const x=r*Math.sin(a),y=.229+r*Math.cos(a);
        if(i===0)shape.moveTo(x,y);
        else shape.lineTo(x,y);
      }
      shape.closePath();
      return shape;
    };
    const frame=star(.041,.541);
    frame.holes.push(star(.0349,.528));
    const bezel={depth:.0048,bevelEnabled:true,bevelThickness:.0017,bevelSize:.0011,bevelSegments:3};
    trim.push(new T.ExtrudeGeometry(frame,bezel).translate(0,0,-.0024));
    light.push(new T.ExtrudeGeometry(star(.0343,.528),{...bezel,depth:.0072}).translate(0,0,-.0036));
    for(const sign of [-1,1])trim.push(new T.IcosahedronGeometry(.0067,0).scale(1,1,.45).translate(0,.229,.0036*sign));
  } else {
    // A translucent handle, capped at both ends with a reinforced eyelet.
    light.push(tube(-.057,.144,gripRadius),dome(.143,gripRadius,.00308),dome(-.057,gripRadius,.00283));
    for(const y of [-.054,.136]) {
      trim.push(tube(y-.0031,y+.0031,.00972));
      for(const side of [-1,1])casework.push(torus(y+side*.00229,.00967,.00042));
    }
    trim.push(new T.TorusGeometry(.00458,.00151,8,22).translate(0,-.0625,0));
    for(let j=-2;j<=2;j++)casework.push(torus(.018*j,gripRadius,.00031));
  }
  for(const g of light)stationU(g,(_x,y)=>.06+.872*(y+.063)/(handle?.334:.21));
  batch(root,light,lamp,"Light core");
  batch(root,trim,new T.MeshStandardMaterial({color:handle?0xe4b969:0xb8c6d7,metalness:.895,roughness:.23}),"Bezel");
  batch(root,casework,new T.MeshStandardMaterial({color:0x191b26,roughness:.431}),"Grip");
  return (p:Profile,t:number)=>illuminate(lamp,p.partyColor,p.pulse,t);
}

// Keep each active article under the model root. No scene-wide lights,
// shared material mutations or per-frame geometry allocations.
export function partyItem(kind:number,leaf:number) {
  const group=new T.Group();
  group.name=kind===6?"Glow stick":kind===7?"Light wand":"Folding fan";
  group.matrixAutoUpdate=false;
  const move=kind===8?foldingFan(group,leaf):wand(group,kind===7);
  return {
    group,
    update(s:MouthState,p:Profile) {
      group.visible=true;
      group.matrix.copy(s.prop);
      group.matrixWorldNeedsUpdate=true;
      move(p,s.phase);
    },
    dispose() {
      group.removeFromParent();
      const materials=new Set<T.Material>();
      group.traverse(o=>{
        const mesh=o as T.Mesh<T.BufferGeometry,T.Material>;
        if(mesh.isMesh) {
          materials.add(mesh.material);
          mesh.geometry.dispose();
          if(o instanceof T.InstancedMesh)o.dispose();
        }
      });
      materials.forEach(m=>m.dispose());
    },
  };
}
