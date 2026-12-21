import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Profile } from "./roster";
import { fanSpread, gripRadius } from "./fitness-kinetic-party-pose";
import { fanPrint } from "./fitness-kinetic-party-print";
import { diffuser, illuminate } from "./fitness-kinetic-party-lamp";

const sections=36,rows=8,hinge=.063,inner=.077;
const flat=2.673,closed=.17,open=2.468;
const chord=Math.cos(flat/(2*sections));

// A fan is a radial accordion. Each crease has unit direction and
// adjacent creases keep a constant dot product independent of opening.
// Every material edge, including a diagonal across a pleat, therefore
// keeps its rest length. Split the normal at each mountain and valley.
function pleats() {
  const points=new T.Float32BufferAttribute(new Float32Array(sections*2*(rows+1)*3),3);
  const normals=new T.Float32BufferAttribute(new Float32Array(points.count*3),3);
  const uv=new T.Float32BufferAttribute(new Float32Array(points.count*2),2);
  const triangles:number[]=[];
  let index=0;
  for(let i=0;i<sections;i++)for(let j=0;j<=rows;j++) {
    uv.setXY(index,i/sections,j/rows);
    uv.setXY(index+1,(i+1)/sections,j/rows);
    if(j<rows)triangles.push(index,index+1,index+2,index+2,index+1,index+3);
    index+=2;
  }
  const geometry=new T.BufferGeometry().setIndex(triangles);
  geometry.setAttribute("position",points.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute("normal",normals.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute("uv",uv);
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,hinge,0),.21);
  return {geometry,points,normals};
}

export function foldingFan(root:T.Group,leaf:number) {
  const bamboo=leaf===1,lace=leaf===2,foil=leaf===3;
  const shade=foil?0xa8bdc9:lace?0x511c3b:bamboo?0x975523:0x693a2e;
  const rim=(i:number)=>.194+(lace && (i%2)?.005:0);
  const shell=foil?diffuser(.332):new T.MeshPhysicalMaterial();
  const map=fanPrint(leaf);
  shell.color.setHex(0xffffff);
  shell.map=map;
  shell.addEventListener("dispose",()=>map.dispose());
  shell.side=T.DoubleSide;
  shell.alphaTest=bamboo||lace?.397:0;
  shell.iridescence=foil?.87:0;
  if(foil)Object.assign(shell,{iridescenceThicknessMinimum:290,iridescenceThicknessMaximum:640});
  shell.sheen=foil||bamboo?0:.52;
  shell.sheenColor.setHex(lace?0xefb9cd:0xd2a480);
  shell.sheenRoughness=.57;
  shell.roughness=foil?.231:bamboo?.643:.495;
  const {geometry,points,normals}=pleats();
  const silk=new T.Mesh(geometry,shell);
  silk.name="Pleated leaf";
  const wood=new T.MeshPhysicalMaterial({color:shade,clearcoat:.37,roughness:.46,metalness:foil?.611:.034});
  const supports=new T.InstancedMesh(new T.CylinderGeometry(1,.51,1,8).translate(0,.5,0),wood,sections/2+1);
  supports.name="Radial sticks";
  supports.instanceMatrix.setUsage(T.DynamicDrawUsage);
  supports.boundingSphere=new T.Sphere(new T.Vector3(0,hinge,0),.21);
  function mount(name:string,parts:T.BufferGeometry[],material:T.Material) {
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    for(const part of parts)part.dispose();
    mesh.name=name;
    mesh.receiveShadow=mesh.castShadow=true;
    root.add(mesh);
  }
  const ring=(y:number,r:number,h:number)=>new T.CylinderGeometry(r,r,h,24).translate(0,y,0);
  const stud=(r:number,h:number,z:number)=>new T.CylinderGeometry(r,r,h,24).rotateX(Math.PI*.5).translate(0,hinge,z);
  const trim:T.BufferGeometry[]=[ring(-.054,.0101,.0052),ring(.05,.00995,.0043),
    stud(.00636,.021,0),stud(.01,.0018,-.0099),stud(.01,.0018,.0099)];
  for(const sign of [-1,1])trim.push(new T.TorusGeometry(.00743,.00074,6,22).translate(0,hinge,.01073*sign));
  for(const y of [-.049,-.046,.045])trim.push(ring(y,.00968,.001));
  const brass=new T.MeshStandardMaterial({color:foil?0xa2b7c8:0xdca456,metalness:.897,roughness:.27});
  mount("Pivot",trim,brass);
  mount("Handle",[ring(0,gripRadius,.106),ring(.057,.0093,.0114),
    stud(.00449,.0235,0),new T.SphereGeometry(gripRadius,18,9).scale(1,.45,1).translate(0,-.056,0)],wood);
  silk.receiveShadow=silk.castShadow=supports.receiveShadow=supports.castShadow=true;
  root.add(supports,silk);
  const radius=Array.from({length:sections+1},(_,i)=>rim(i));
  const tangent=new T.Vector3(),d=new T.Vector3(),normal=new T.Vector3(),other=new T.Vector3();
  const transform=new T.Matrix4(),scale=new T.Vector3();
  let prior=-1;
  return (p:Profile,t:number)=>{
    if(foil)illuminate(shell,p.partyColor,p.pulse,t);
    const k=fanSpread(p.fanOpen,t);
    if(k===prior)return;
    prior=k;
    const spread=closed+(open-closed)*k;
    const b=chord/Math.cos(spread/(2*sections)),depth=Math.sqrt(1-b*b);
    let index=0;
    for(let i=0;i<=sections;i++) {
      const a=spread*(i/sections-.5),x=Math.sin(a),y=Math.cos(a);
      d.set(x*b,y*b,i%2?depth:-depth);
      if(!(i%2)) {
        tangent.set(y,-x,0);
        normal.crossVectors(tangent,d);
        const edge=i===0 || i===sections;
        // Foreshorten the inner blades as they stack behind one another.
        const width=edge?.00304:.00069+.00209*k;
        transform.makeBasis(tangent,d,normal).scale(scale.set(width,radius[i]!-.0022,edge?.00147:.00092));
        transform.setPosition(0,hinge,-.00077);
        supports.setMatrixAt(i/2,transform);
      }
      if(i) {
        normal.crossVectors(d,other).normalize();
        for(let j=0;j<=rows;j++) {
          const r=inner+(radius[i-1]!-inner)*j/rows,s=inner+(radius[i]!-inner)*j/rows;
          points.setXYZ(index,other.x*r,hinge+other.y*r,other.z*r);
          points.setXYZ(index+1,d.x*s,hinge+d.y*s,d.z*s);
          normals.setXYZ(index,normal.x,normal.y,normal.z);
          normals.setXYZ(index+1,normal.x,normal.y,normal.z);
          index+=2;
        }
      }
      other.copy(d);
    }
    supports.instanceMatrix.needsUpdate=points.needsUpdate=normals.needsUpdate=true;
  };
}
