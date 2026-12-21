import * as T from "three";
import { cutStone, gem, metal } from "./fitness-jewelry";
import { necklaceAt } from "./fitness-jewelry-presets";
import type { Profile } from "./roster";
import type { drape } from "./fitness-necklace-drape";
import type { necklaceSupport } from "./fitness-necklace-support";

type Path=ReturnType<typeof drape>["outer"];
type Part=T.BufferGeometry;
const {PI,sin,cos,max,min}=Math;
const tau=2*PI;

// Join the components of a station in its own basis. Each station is
// instanced at equal arc length, independent of the solver resolution.
function parts(items:Part[]) {
  if(items.length===1) return items[0]!;
  const pos:number[]=[],norm:number[]=[],uv:number[]=[],ix:number[]=[];
  for(const item of items) {
    const first=pos.length/3;
    for(const [data,name] of [[pos,"position"],[norm,"normal"],[uv,"uv"]] as const)
      data.push(...item.getAttribute(name).array);
    if(item.index) for(const id of item.index.array) ix.push(first+id);
    else for(let i=first;i<pos.length/3;i++) ix.push(i);
    item.dispose();
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  g.setAttribute("normal",new T.Float32BufferAttribute(norm,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  return g.setIndex(ix);
}

function wire(at:(u:number,v:T.Vector3)=>T.Vector3,r:number,n=18,closed=true) {
  class Rail extends T.Curve<T.Vector3> {
    constructor(){super();}
    override getPoint(t:number,out=new T.Vector3()) {return at(t,out);}
  }
  return new T.TubeGeometry(new Rail(),n,r,6,closed);
}

const oval=(x:number,y:number,r:number,twist=0,n=16)=>
  wire((t,p)=>p.set(x*cos(tau*t),y*sin(tau*t),twist*sin(tau*2*t)),r,n);
const disk=(x:number,y:number,d:number,n=32)=>
  new T.CylinderGeometry(1,1,d,n).rotateX(.5*PI).scale(x,y,1);
const bead=(x:number,y=x,z=x,n=12)=>new T.SphereGeometry(1,n,8).scale(x,y,z);
function stone(id:number,x:number,y:number,z:number) {
  const cut=cutStone(id).rotateX(PI*.5);
  if(id===4) cut.rotateZ(PI);
  return cut.scale(x,y,z);
}

function plate(points:number[][],depth=.092,edge=.016,eye=false) {
  const path=new T.Shape(points.map(([x,y])=>new T.Vector2(x!,y!)));
  if(eye) path.holes.push(new T.Path().absarc(0,.394,.08,0,tau,true));
  return new T.ExtrudeGeometry(path,{depth,bevelSize:edge,bevelThickness:edge,bevelSegments:2}).translate(0,0,-depth*.5);
}

// A snake chain is made of tightly nested links. Give the rolled
// edges an alternating diagonal and apply the same shear to the normals.
function snakeBarrel() {
  const section=[[.408,-.631],[.467,-.515],[.5,-.331],[.5,.313],[.463,.509],[.402,.634]];
  const g=new T.LatheGeometry(section.map(([x,y])=>new T.Vector2(x!,y!)),14);
  const p=g.getAttribute("position"),normal=g.getAttribute("normal");
  const q=new T.Vector3();
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i);
    p.setY(i,p.getY(i)+.76*x*z);
    q.fromBufferAttribute(normal,i);
    q.set(q.x-.76*z*q.y,q.y,q.z-.76*x*q.y).normalize();
    normal.setXYZ(i,q.x,q.y,q.z);
  }
  return g;
}

function silhouette(heart:boolean,s:number) {
  const n=heart ? 48 : 10;
  return Array.from({length:n},(_,i)=>{
    const t=tau*i/n;
    if(heart) return [s*sin(t)**3,s*(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t))/16];
    const r=i%2 ? .457*s : s;
    return [r*sin(t),r*cos(t)];
  });
}

function pendantParts(id:number) {
  const body:Part[]=[],stones:Part[]=[];
  // The bail and its connector pivot in perpendicular planes.
  const links=[oval(.092,.13,.026,0,20).rotateY(.34),
    oval(.082,.102,.021,0,18).rotateY(1.37).translate(0,-.151,0)];
  let height=.66;
  if(id===1 || id===2) {
    const pear=id===2;
    if(pear) {
      height=.723;
      // Match the pear's asymmetric girdle and seat it below five claws.
      const contour=(t:number)=>[.412*sin(t)*(1-.38*cos(t)),.566*(cos(t)-.205*sin(t)**2)];
      const pts=Array.from({length:42},(_,i)=>contour(tau*i/42));
      body.push(plate(pts,.077,.019));
      body.push(wire((t,v)=>{const [x,y]=contour(tau*t);return v.set(x!,y!,.062);},.022,40));
      stones.push(stone(4,.475,.587,.279).translate(0,-.1,.091));
      for(const t of [0,.35,.76,1.24,1.65]) {
        const [x,y]=contour(PI*t);
        body.push(bead(.028,.033,.067,10).translate(.87*x!,.88*y!,.093));
      }
    } else {
      body.push(disk(.464,.464,.113,48),oval(.453,.453,.042,0,36).translate(0,0,.064));
      stones.push(stone(0,.406,.406,.288).translate(0,0,.081));
      for(let j=0;j<6;j++) body.push(bead(.033,.033,.058,8).translate(.405*cos(j*PI/3),.405*sin(j*PI/3),.111));
    }
  } else if(id===3 || id===7) {
    body.push(plate(silhouette(id===3,.494)));
    if(id===3) {
      height=.541;
      body.push(oval(.059,.099,.024,0,18).translate(0,.245,.038));
      body.push(plate(silhouette(true,.418),.063,.026).translate(0,0,.071));
      stones.push(stone(0,.137,.137,.104).translate(.139,.139,.146));
    } else stones.push(stone(0,.203,.203,.139).translate(0,0,.067));
  } else if(id===4) {
    body.push(disk(.477,.477,.077,48),oval(.456,.456,.035,0,48).translate(0,0,.035),
      oval(.392,.392,.012,0,44).translate(0,0,.046));
    for(let i=0;i<8;i++) body.push(plate([[0,.324],[.044,.106],[0,.05],[-.044,.106]],.021,.009)
      .translate(0,0,.05).rotateZ(i*PI/4));
    stones.push(stone(0,.101,.101,.061).translate(0,0,.066));
  } else if(id===5) {
    height=.762;
    body.push(bead(.402,.568,.12,24),oval(.409,.565,.022,0,40),
      oval(.319,.457,.014,0,42).translate(0,0,.078),
      new T.CylinderGeometry(.032,.032,.18,10).translate(-.402,0,0));
    stones.push(stone(5,.187,.263,.059).translate(0,0,.126));
  } else {
    height=.702;
    body.push(plate([[-.221,.528],[.221,.528],[.325,.411],[.325,-.401],[.221,-.528],
      [-.221,-.528],[-.325,-.401],[-.325,.411]],.06,.021,true));
    for(let i=0;i<5;i++) body.push(new T.BoxGeometry(i===4 ? .295 : .46,.016,.012)
      .translate(i===4 ? -.082 : 0,.087-.092*i,.035));
    body.push(oval(.081,.081,.014).translate(0,.394,.039),
      oval(.076,.114,.017).rotateY(.5*PI).translate(0,.479,.001));
  }
  for(const part of [...body,...stones]) part.translate(0,-height,0);
  return {mount:parts([...body,...links]),facet:stones.length ? parts(stones) : undefined,height:height+.46};
}

export function wireGauge(p:Profile) {
  const scale=[1,.64,1.48,2.03][p.neckGauge]!;
  return [0,.0039,.0051,.0049,.0042,.0039,.0043,.0062,.009,.0035][p.necklace]!*scale;
}

export function ornaments(parent:T.Group,support:ReturnType<typeof necklaceSupport>,rig:ReturnType<typeof drape>,
    profile:Profile,width:number) {
  const set=necklaceAt(profile);
  const alloy=metal(set.metal,set.finish),style=profile.necklace;
  const jewel=gem(set.gem),pearl=style===7 ? gem(10) : undefined;
  const resources:Part[]=[],callbacks:Array<()=>void>=[];
  const matrix=new T.Matrix4(),x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3();
  const point=new T.Vector3(),across=new T.Vector3(),out=new T.Vector3();
  const scale=new T.Vector3(),world=new T.Vector3(0,0,1);
  function place(path:Path,u:number,spin:number,w:number,h:number,d=w) {
    path.sample(u,point,y,out);
    x.crossVectors(y,out);
    if(x.lengthSq()<.0001) x.crossVectors(y,world);
    x.normalize();
    z.crossVectors(x,y);
    if(spin) {
      across.copy(x);
      x.multiplyScalar(cos(spin)).addScaledVector(z,sin(spin));
      z.multiplyScalar(cos(spin)).addScaledVector(across,-sin(spin));
    }
    matrix.makeBasis(x,y,z).scale(scale.set(w,h,d)).setPosition(point);
  }
  function cluster(name:string,g:Part,m:T.Material,count:number,at:(i:number)=>void) {
    const mesh=new T.InstancedMesh(g,m,count);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    parent.add(mesh);
    resources.push(g);
    callbacks.push(()=>{
      for(let i=0;i<count;i++) {
        at(i);
        mesh.setMatrixAt(i,matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
    });
  }
  function cable(path:Path,w:number) {
    const curb=style===2,figaro=style===3;
    const pitch=curb ? .738 : figaro ? .847 : 1.055;
    const n=min(448,max(18,Math.round(path.target/(2*w*pitch))*2));
    const length=path.target/(n*pitch);
    if(figaro) {
      const groups=max(6,Math.round(path.target/(w*4.35)));
      cluster("Figaro short links",oval(.408,.463,.103,.058),alloy,3*groups,i=>
        place(path,(Math.floor(i/3)+(i%3)*.193)/groups,(i%2 ? .47 : -.42),w,w));
      cluster("Figaro long links",oval(.408,.949,.105,.061,24),alloy,groups,i=>
        place(path,(i+.694)/groups,-.21,w,w));
    } else cluster(curb ? "Curb links" : "Cable links",
      curb ? oval(.396,.482,.122,.159) : oval(.399,.599,.102),alloy,n,
      i=>place(path,i/n,(i%2 ? -1 : 1)*(curb ? .24 : .749)+.114*sin(4*tau*i/n),w,length));
  }
  const path=rig.outer;
  if(style<=3 || style===9) {
    cable(path,width);
    if(rig.inner) cable(rig.inner,width*.72);
  } else if(style===4) {
    const n=Math.round(path.target/(width*1.76));
    const strands=[0,PI].map(a=>wire((t,p)=>p.set(.246*cos(a+tau*t),t-.5,.246*sin(a+tau*t)),.201,16,false));
    cluster("Twisted rope",parts(strands),alloy,n,i=>place(path,(i+.5)/n,0,width,path.target/n*1.052));
  } else if(style===5) {
    const n=min(512,Math.round(path.target/(width*.501)));
    cluster("Snake links",snakeBarrel(),alloy,n,i=>place(path,(i+.5)/n,0,width,path.target/n));
  } else if(style===6) {
    const n=Math.round(path.target/(width*1.046));
    const claws=[.125,.375,.625,.875].map(u=>new T.CylinderGeometry(.036,.045,.143,6)
      .rotateX(.5*PI).translate(.367*cos(u*tau),.367*sin(u*tau),.045));
    const cup=parts([...claws,oval(.413,.413,.074),disk(.404,.404,.22,12).translate(0,0,-.121),
      new T.BoxGeometry(.219,.387,.16).translate(0,.476,-.128)]);
    const slot=(i:number)=>place(path,i/n,0,width,width);
    cluster("Tennis settings",cup,alloy,n,slot);
    cluster("Tennis stones",stone(0,.377,.377,.231).translate(0,0,.075),jewel,n,slot);
  } else if(style===7) {
    // Graduate the strand from the centre pearl to the clasp. The
    // integral of the size gradient gives the spacing along the arc.
    const n=Math.round(path.target/(width*.961));
    const centres=Float64Array.from({length:n+1},(_,i)=>i/n+.085*sin(tau*i/n)/tau);
    const sizes=Float64Array.from({length:n},(_,i)=>width*(.916+.078*cos(tau*i/n)));
    cluster("Pearls",bead(.496,.496,.496,16),pearl!,n,i=>place(path,centres[i]!,0,sizes[i]!,sizes[i]!));
    const spacer=parts([oval(.212,.212,.063,0,12).rotateX(PI/2),new T.CylinderGeometry(.073,.073,.282,8)]);
    cluster("Pearl spacers",spacer,alloy,n,i=>place(path,(centres[i]!+centres[i+1]!)*.5,0,sizes[i]!,sizes[i]!));
  } else {
    const n=Math.round(path.target/(width*.425));
    const tile=plate([[-.408,.181],[.408,.181],[.441,.15],[.441,-.15],
      [.408,-.181],[-.408,-.181],[-.441,-.15],[-.441,.15]],.055,.023);
    const platelets=parts([tile,new T.BoxGeometry(.034,.379,.04).translate(.391,0,.052),
      new T.BoxGeometry(.034,.379,.04).translate(-.391,0,.052)]);
    cluster("Collar plates",platelets,alloy,n,i=>place(path,(i+.5)/n,0,width,path.target/n/.409));
  }
  const back=max(.004,width*.93);
  cluster("Spring clasp",parts([oval(.673,.673,.158,0,28),bead(.175,.24,.186).translate(.68,.21,0),
    new T.BoxGeometry(.362,.118,.211).translate(.67,-.14,0)]),alloy,1,()=>place(path,.5,.12,back,back));
  if(profile.pendant) {
    const piece=pendantParts(profile.pendant);
    const size=[.020,.014,.028,.037][profile.neckGauge]!;
    const depth=piece.height*size;
    const pendant=()=>{
      point.copy(path.points[0]!);
      const {drive}=rig;
      const theta=Math.atan2(point.x,T.MathUtils.clamp(point.z-.015,.052,.085));
      const side=T.MathUtils.clamp(.412*drive.x,-.419,.419);
      support.read(theta+.7*side*depth/.085,point.y-depth,out);
      const forward=T.MathUtils.clamp(max(.113,drive.z*.914,(out.z-point.z+.0037)/depth),0,.932);
      const vertical=Math.sqrt(max(.016,1-forward*forward-side*side));
      y.set(-side,vertical,-forward).normalize();
      z.set(sin(.52*theta),0,cos(.52*theta));
      x.crossVectors(y,z).normalize();
      z.crossVectors(x,y);
      matrix.makeBasis(x,y,z).scale(scale.setScalar(size)).setPosition(point);
    };
    cluster("Pendant",piece.mount,alloy,1,pendant);
    if(piece.facet) cluster("Pendant stones",piece.facet,jewel,1,pendant);
  }
  return {
    move() {for(const update of callbacks) update();},
    dispose() {
      for(const item of parent.children) (item as T.InstancedMesh).dispose();
      parent.clear();
      resources.forEach(g=>g.dispose());
      alloy.dispose();jewel.dispose();pearl?.dispose();
    },
  };
}
