import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { eyewearFit } from "./fitness-eyewear";

function lensMaterial(style:number) {
  const clear=style>=4;
  const glass=new T.MeshStandardMaterial({
    color:[0,0x131f26,0x602b0a,0x201735,0xdaf3ff,0xe2ecff][style]!,
    roughness:.093,transparent:true,depthWrite:false,
  });
  // Separate absorption through the coloured lens from reflection
  // at its front interface. In particular, a clear lens should show
  // the window reflection without putting a grey veil over the iris.
  glass.customProgramCacheKey=()=>"glasses:"+style;
  glass.onBeforeCompile=shader=>{
    shader.vertexShader="varying float tintHeight;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\ntintHeight=position.y;");
    shader.fragmentShader="varying float tintHeight;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
      float incidence=max(.01,dot(normal,normalize(vViewPosition)));
      float grazing=pow(1.-incidence,5.);
      float coating=smoothstep(1.627,1.672,tintHeight);
      vec3 reflected=min(totalSpecular,vec3(3.));
      float shine=max(reflected.r,max(reflected.g,reflected.b));
      float alpha=`+(clear ? ".021+.15*grazing" : ".651+.225*coating+.081*grazing")+`;
      diffuseColor.a=min(.98,alpha+min(.43,.67*shine));
      vec3 tint=diffuseColor.rgb*mix(.79,.54,coating);
      outgoingLight=(tint*alpha+reflected*(.82+.28*grazing))/max(.02,diffuseColor.a);
      #include <opaque_fragment>`);
  };
  return glass;
}

function acetate(style:number,wire:boolean) {
  const material=new T.MeshStandardMaterial({
    color:[0,0x201e22,0xbd8c45,0x221f3c,0x4f281c,0x99928b][style]!,
    roughness:wire ? .24 : .271,metalness:wire ? .87 : .081,
  });
  if(style!==4) return material;
  material.customProgramCacheKey=()=>"mottled-acetate";
  material.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec3 grain;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\ngrain=position*1000.;");
    shader.fragmentShader="varying vec3 grain;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      float u=.6*grain.x+.57*grain.z-.29*grain.y;
      float amber=sin(1.34*u+sin(grain.y*1.94))+.65*sin(2.3*grain.y+u*.73)+.49*cos(grain.z*2.1+3.2*grain.x);
      diffuseColor.rgb=mix(vec3(.018,.006,.003),vec3(.245,.094,.026),smoothstep(.02,1.5,amber));
    `);
  };
  return material;
}

// All parts are built in the same frame as the fitted head. Batch
// both rims and arms together and keep the lenses in one separate
// transparent draw. No material or cut is retained for previous heads.
function buildFrame(g:T.BufferGeometry,style:number) {
  const {arc,depth,y0,mid,half,tube,rim,arms,wire,pilot,pad}=eyewearFit(g,style);
  const frame=new T.Group(),body:T.BufferGeometry[]=[],metal:T.BufferGeometry[]=[],pads:T.BufferGeometry[]=[];
  const position=(x:number,y:number,z:number)=>new T.Vector3(x,y+y0,z).multiplyScalar(.001);
  const bend=(x:number,y:number)=>position(x,y,depth+arc(x,y));
  function rail(target:T.BufferGeometry[],points:T.Vector3[],size:number,closed=false) {
    target.push(new T.TubeGeometry(new T.CatmullRomCurve3(points,closed),closed ? 114 : 26,size*.001,10,closed));
  }
  function oval(target:T.BufferGeometry[],point:T.Vector3,x:number,y:number,z:number) {
    const part=new T.SphereGeometry(.001,14,10);
    part.scale(x,y,z);
    part.translate(point.x,point.y,point.z);
    target.push(part);
  }
  const count=96,vertices:number[]=[],indices:number[]=[];
  for(const {side,atEar,atBrow,shaft} of arms) {
    const edge=Array.from({length:count},(_,i)=>{
      const {x,y}=rim(i*2*Math.PI/count,side);
      return bend(x,y);
    });
    rail(body,edge,tube,true);
    const center=vertices.length/3;
    const triangle=(a:number,b:number,c:number)=>indices.push(center+a,center+(side>0?b:c),center+(side>0?c:b));
    vertices.push(...bend(side*mid,0).toArray());
    for(let ring=0;ring<9;ring++) for(let j=0;j<count;j++) {
      const {x,y}=rim(j*2*Math.PI/count,side),t=(ring+1)/9;
      vertices.push(...bend(side*mid*(1-t)+t*x,t*y).toArray());
      const a=1+ring*count+j,b=1+ring*count+(j+1)%count;
      if(!ring) triangle(0,a,b);
      else {triangle(a-count,a,b);triangle(b,b-count,a-count);}
    }
    const pt=(x:number,y:number,z:number)=>position(side*x,y,z);
    const corner=rim(pilot ? .097 : style===1 || style===5 ? .224 : .112,1);
    const hinge=corner.x,high=corner.y;
    const baseZ=depth+arc(hinge,high);
    const sidePoint=pt(hinge+5,high,baseZ-3);
    rail(body,[pt(hinge,high,baseZ),sidePoint,
      pt(atBrow,high+.75,baseZ-14),pt(atBrow+.56,9.5,105),
      pt(Math.max(shaft(76,12)+tube+.9,atBrow),12,76),
      pt(atEar,17,43),pt(atEar-.8,10,24),pt(atEar-3.3,-8,12)],tube*.91);
    const pivot=new T.CylinderGeometry(.00169,.00169,wire?.004:.0055,12);
    pivot.translate(sidePoint.x,sidePoint.y,sidePoint.z);
    metal.push(pivot);
    for(const dy of [-1.16,1.16]) if(!wire) oval(metal,pt(hinge+2,high+dy,baseZ+1.46),.69,.68,.48);
    const end=pt(atEar-3.5,-9,11);
    rail(body,[pt(atEar-.8,10,24),pt(atEar-2.2,1,17),end],wire?1.96:2.24);
    const contact=pad(side);
    const cushion=position(contact.x,contact.y,contact.z);
    oval(pads,cushion,2.12,5.2,1.62);
    rail(wire?metal:body,[bend(side*half,.55),pt(half+.45,-2,depth-3),cushion],wire?.76:1.58);
  }
  const attach=(side:number,angle:number)=>{
    const {x,y}=rim(Math.PI-angle,side);
    return bend(x,y);
  };
  const upper=style===1 || style===5 ? .258 : pilot ? .19 : .085;
  rail(body,[attach(-1,upper),bend(-.62*half,7.1),position(0,8.89,depth+2.6),
    bend(.62*half,7.1),attach(1,upper)],tube*.89);
  if(pilot) rail(body,[attach(-1,.72),position(0,18,depth+1),attach(1,.72)],1.09);
  function component(name:string,parts:T.BufferGeometry[],material:T.Material) {
    const geometry=mergeGeometries(parts);
    const mesh=new T.Mesh(geometry,material);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=!material.transparent;
    frame.add(mesh);
    for(const part of parts) part.dispose();
  }
  component("Eyeglass frame",body,acetate(style,wire));
  component("Hinges",metal,new T.MeshStandardMaterial({color:style===2?0xcfad78:0xc9c5bf,metalness:.89,roughness:.224}));
  component("Nose pads",pads,new T.MeshStandardMaterial({color:0xcfbca4,transparent:true,opacity:.29,depthWrite:false}));
  const lens=new T.BufferGeometry().setIndex(indices);
  lens.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  lens.computeVertexNormals();
  const glass=new T.Mesh(lens,lensMaterial(style));
  glass.name="Lenses";
  glass.renderOrder=1;
  frame.add(glass);
  return frame;
}

export function shades(model:T.Object3D,skin:T.SkinnedMesh) {
  const head=model.getObjectByName("Head")!;
  const frame=new T.Group();
  frame.name="Eyewear";
  frame.matrixAutoUpdate=false;
  frame.matrix.copy(skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(head as T.Bone)]!);
  head.add(frame);
  let last="";
  return (style:number,fit:string)=>{
    frame.visible=style!==0;
    const key=style+"/"+fit;
    if(!style || key===last) return;
    const pair=buildFrame(skin.geometry,style);
    frame.traverse(object=>{
      const mesh=object as T.Mesh<T.BufferGeometry,T.Material>;
      if(mesh.isMesh) {mesh.geometry.dispose();mesh.material.dispose();}
    });
    frame.clear().add(pair);
    last=key;
  };
}
