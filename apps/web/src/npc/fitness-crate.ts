import { handle } from "./fitness-hands";
import { type BufferGeometry, CylinderGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const body=0x385669,lip=0x688699,web=0x466779,grip=0x162836;
function bodyPanels() {
  const panel=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,r=.003)=>({x,y,z,w,h,d,c,r});
  const panels=[
    panel(0,-.013,0,.274,.263,.274,body,.012),
    panel(0,-.144,0,.268,.02,.264,grip),
    panel(0,.121,0,.284,.025,.29,lip),
    panel(0,.135,0,.266,.007,.265,web),
    panel(0,.101,0,.279,.009,.28,grip),
    panel(-.059,.016,.138,.12,.064,.002,0xe7e2cf,.001),
  ];
  for(let i=0;i<14;i++)
    panels.push(panel(-.108+.005*i,.023,.14,.001+(i%3)*.00068,.028,.001,grip));
  for(const side of [-1,1]) {
    for(const x of [-.127,.127]) panels.push(panel(x,-.01,side*.138,.011,.215,.008,web));
    for(const z of [-.117,.117]) panels.push(panel(side*.137,-.01,z,.009,.212,.012,web));
    panels.push(panel(side*.138,0,handle.depth,.007,.183,.175,web,.009));
    // Fine molded ribs on the front and back panels.
    for(let j=0;j<7;j++) panels.push(panel(.015+j*.014,-.028,side*.137,.006,.164,.005,web,.002));
  }
  return panels;
}

const shell=bodyPanels();
// Bound only the fixed walls, rim and ribs. The handholds swivel with
// the fingers and use their own contact geometry.
export const toteBounds={
  left:Math.min(...shell.map(p=>p.x-p.w/2)),right:Math.max(...shell.map(p=>p.x+p.w/2)),
  bottom:Math.min(...shell.map(p=>p.y-p.h/2)),top:Math.max(...shell.map(p=>p.y+p.h/2)),
  rear:Math.min(...shell.map(p=>p.z-p.d/2)),front:Math.max(...shell.map(p=>p.z+p.d/2)),
};

// Stackable tote. The handholds share the grip spacing in fitCapture.
// Share the shell and the two pivoting handholds across the lineup.
function tote() {
  function panel(x:number,y:number,z:number,w:number,h:number,d:number,c:number,r=.003) {
    const geo=new RoundedBoxGeometry(w,h,d,1,r).translate(x,y,z);
    return tinted(geo,c);
  }
  function tinted(geo:BufferGeometry,c:number) {
    const shade=new Color(c);
    const count=geo.getAttribute("position").count;
    const colors=new Float32Array(count*3);
    for(let i=0;i<count;i++) shade.toArray(colors,i*3);
    geo.setAttribute("color",new Float32BufferAttribute(colors,3));
    return geo;
  }
  const parts=shell.map(({x,y,z,w,h,d,c,r})=>panel(x,y,z,w,h,d,c,r));
  const pivots=[];
  for(const side of [-1,1]) {
    const x=side*(handle.knuckle-handle.inset);
    const cylinder=(radius:number,length:number,offset:number,color:number)=>
      tinted(new CylinderGeometry(radius,radius,length,24,1).toNonIndexed(),color)
        .translate(x,offset,-handle.back);
    pivots.push(panel(side*.14,0,0,.007,.163,.03,grip,.005));
    pivots.push(cylinder(handle.radius,.125,0,0x1c2931));
    for(const h of [-1,1]) {
      pivots.push(panel(side*.16,h*.069,-handle.back,.056,.014,.025,lip,.005));
      pivots.push(cylinder(.011,.008,h*.059,web));
      pivots.push(cylinder(.013,.006,h*.065,lip));
    }
  }
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.52});
  const mesh=new Mesh(mergeGeometries(parts),material);
  const grips=new Mesh(mergeGeometries(pivots),material);
  grips.name=handle.name;
  grips.position.z=handle.depth;
  mesh.add(grips);
  return mesh;
}

let model:Mesh|undefined;
export function crate() {
  model??=tote();
  const mesh=model.clone();
  mesh.visible=false;
  return mesh;
}
