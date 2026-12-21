import * as T from "three";
import { dimensions, type MouthState } from "./fitness-kinetic-mouth";

type Section=[number,number,number?];
type Point=(p:T.Vector3,t:number,angle:number)=>void;
type Finish=Pick<T.MeshPhysicalMaterialParameters,"roughness"|"clearcoat"|"metalness"|"emissive"|"emissiveIntensity">;

// Build around the same +Z axis used for finger contact. Sections and
// tool radii are in mm. Keep the endpoints of the paper seam welded.
function shell(parent:T.Group,rows:Section[],tone:number,finish:Finish={},shape?:Point,grain=0) {
  const around=40,position=[],color=[],faces=[];
  const point=new T.Vector3(),shade=new T.Color();
  const start=rows[0]![0],span=rows.at(-1)![0]-start;
  for(const [j,[z,width,height=width]] of rows.entries()) {
    for(let k=0;k<around;k++) {
      const angle=2*Math.PI*k/around;
      point.set(width*Math.cos(angle),height*Math.sin(angle),z);
      shape?.(point,(z-start)/span,angle);
      position.push(point.x*.001,point.y*.001,point.z*.001);
      const w=.5*Math.sin(17.81*j+31.97*k)+.5*Math.cos(26.19*k-9.56*j);
      shade.setScalar(1+w*grain);
      color.push(shade.r,shade.g,shade.b);
      if(!j) continue;
      const a=k+around*(j-1),b=(k+1)%around+around*(j-1);
      faces.push(a,b,a+around,b,b+around,a+around);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(position,3));
  if(grain) g.setAttribute("color",new T.Float32BufferAttribute(color,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  const m=new T.MeshPhysicalMaterial({color:tone,vertexColors:!!grain,roughness:.82,...finish});
  const mesh=new T.Mesh(g,m);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

const glow={emissive:0xff531a,emissiveIntensity:.24,roughness:.97};
const polish={metalness:.61,roughness:.286,clearcoat:.32};
const glass={metalness:.14,roughness:.23,clearcoat:.72};
const cap=(a:number,b:number,r:number):Section[]=>[[a,.01],[a,r*.86],[a+.11,r],[b-.11,r],[b,r*.86],[b,.01]];
const over=(z:number,end:number,r:number):Section[]=>[[z,r],[end,r]];
function strips(a:number,b:number,r:number,n:number) {
  return Array.from({length:n+1},(_,i):Section=>[T.MathUtils.lerp(a,b,i/n),r]);
}
const colors=[0x244856,0x24252c,0xf0eae1,0xbc7050,0x268781,0xbb353f,0x543775,0x2156ab];

export function articleMesh(kind:number) {
  const group=new T.Group(),size=dimensions(kind),length=size.length*1000,r=size.radius*1000;
  group.name=["","Rolled paper","Paper and filter","Pod","Gum","Pouch"][kind]!;
  group.matrixAutoUpdate=false;
  let light:T.MeshPhysicalMaterial|undefined,casing:T.MeshPhysicalMaterial|undefined;
  if(kind===1 || kind===2) {
    const loose=kind===1,a=loose ? 0 : 22;
    const paper:Point=(p,t,b)=>{
      const seam=Math.pow(Math.max(0,Math.cos(b+1.42+.21*t)),94);
      const fleck=loose ? .046*Math.cos(7*b+27*t)+.014*Math.sin(10*b-19*t) : .006*Math.cos(48*t);
      const roll=(loose ? .852+.229*t+.036*Math.cos(6*t) : 1)+fleck+.025*seam;
      p.x=p.x*roll+(loose ? .61*Math.sin(t*4.22)*Math.sin(t*3.14) : 0);
      p.y=p.y*roll+(loose ? -.41*Math.sin(2.9*t) : 0);
      p.z+=.19*Math.sin(7*b+9*t)*Number(loose);
    };
    const body=strips(a,length-2,r,76);
    if(loose) body.unshift([0,.01],[0,r*.79]);
    shell(group,body,loose ? 0xd7bc8f : 0xf9f6eb,{roughness:.925},paper,loose ? .21 : .067);
    if(!loose) {
      shell(group,[[0,r*.94],[.16,r],...strips(.28,a+.1,r,32)],0xb87742,{},undefined,.53);
      shell(group,cap(.017,.52,r*.942),0xd4b18c,{},undefined,.16);
      shell(group,over(19.84,20.46,r+.04),0xc69949,polish);
      shell(group,over(21.1,22.02,r+.032),0xfff6dd);
    }
    const rr=loose ? 1.08*r : r;
    const ash:Point=(p,t,b)=>{
      p.x*=1+.1*Math.sin(9*b+6*t);
      p.y*=1+.09*Math.cos(7*b-11*t);
      p.z+=.47*Math.cos(6*b)+.35*Math.sin(13*b+.6*t);
    };
    shell(group,over(length-3.2,length-1.89,rr+.086),0x694438,{},ash,.28);
    light=shell(group,over(length-2.23,length-.58,rr+.097),0x923920,glow,ash,.55).material;
    shell(group,[[length-1.14,rr+.13],[length-.5,rr],[length,.8*rr],[length+.16,.57*rr],
      [length,.31*rr],[length-.05,.01]],0x858182,{},ash,.68);
  } else if(kind===3) {
    // Soft elliptical mouthpiece, stepped chamber, gasket and inlaid LED.
    shell(group,[[0,.01],[0,3.4,1.5],[.25,4.92,2.61],[2,5.68,2.91],[7,5.99,3.72],
      [12,6.38,5.45],[17,7.23,6.97],[20,7.38]],0x26282f,glass);
    shell(group,over(17.28,22,r-.144),0x354754,{...glass,clearcoat:.94});
    shell(group,over(20.2,21.8,r+.013),0xb7aa91,polish);
    shell(group,over(21.8,22.8,r),0x141417);
    casing=shell(group,[[22.51,r-.167],[22.77,r],[length-2,r],[length-.72,r-.31],
      [length-.07,r-1.2],[length,.01]],colors[0]!,polish).material;
    shell(group,over(24.25,24.572,r+.012),0xa8a09b,polish);
    light=shell(group,over(length-5.05,length-4.04,r+.031),0x7aacca,{...glow,emissive:0x70ddff}).material;
    shell(group,over(length-3.94,length-3.76,r+.015),0x191b20);
  } else if(kind===4) {
    shell(group,[[0,.01],[.16,2.74,1.18],[.8,3.45,2.077],[2,r,2.32],[9,r,2.45],
      [16,r,2.32],[17.2,3.45,2.077],[17.84,2.74,1.18],[length,.01]],0xe5eadc,
      {roughness:.41,clearcoat:.164},undefined,.074);
  } else if(kind===5) {
    const rows=strips(0,length,5.15,48);
    shell(group,rows,0xf6efdd,{},(p,t,b)=>{
      const u=T.MathUtils.smoothstep(Math.min(t,1-t),.08,.281);
      p.x*=.97+.16*u;
      p.y=(.07+.66*u)*p.y+.23*Math.sin(3*t)+.119*u*Math.sin(b*7+19*t);
      if(!u) p.y+=.076*Math.cos(5.63*p.x);
      p.z+=.092*Math.sin(3*b);
    },.219);
  }
  const tilt=new T.Matrix4();
  return {
    group,
    update(s:MouthState,tone:number) {
      const transfer=kind>=4;
      group.visible=!transfer || s.grip>.11;
      group.matrix.copy(s.prop);
      if(transfer) {
        // Slip the near end past the lip line as the pinch opens. The
        // material vanishes inside the closed mouth for the rest of the chew.
        const insert=T.MathUtils.smootherstep(s.phase,.431,.554)*(1-T.MathUtils.smootherstep(s.phase,.624,.8));
        group.matrix.multiply(tilt.makeTranslation(0,0,-size.length*insert));
      }
      group.matrixWorldNeedsUpdate=true;
      if(casing) casing.color.setHex(colors[tone]??colors[0]!);
      if(light) light.emissiveIntensity=kind===3 ? .048+2.95*s.inhale : .38+2.29*s.inhale+.16*Math.sin(40*s.phase);
    },
  };
}
