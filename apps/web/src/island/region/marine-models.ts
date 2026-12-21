// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { Blocks, type Point } from "./mesh";

// Metres, local +Z forward. Beam excludes fishing tackle and paddle sweep.
export const marineSize={
  cargo:{length:144,beam:24,height:34},
  ferry:{length:34,beam:11,height:12},
  sail:{length:11,beam:3.5,height:15},
  jetski:{length:3.3,beam:1.3,height:2},
  fishing:{length:6.2,beam:2.5,height:4.5},
  kayak:{length:4.1,beam:.85,height:2},
  swimmer:{length:2.4,beam:.9,height:1},
  wader:{length:.8,beam:.8,height:1.85},
};
export type MarineKind=keyof typeof marineSize;
type Boat=Exclude<MarineKind,"swimmer"|"wader">;

const {sin,cos}=Math;
const ivory=0xfff4dc,navy=0x254155,glass=0x356479,red=0xcb5340,teal=0x217b83;
const teak=0xc6905f,yellow=0xf3ae34,steel=0x738589,ink=0x202d37,skin=0xd99162;
const sides=[-1,1];

// Fair the hull through transverse sections. A waterline band follows
// the flare at the bow. The boat extends below even the trough of a bob.
function hull(b:Blocks,kind:Boat,freeboard:number,paint:number,band:number,deck:number,x=0) {
  const {length,beam}=marineSize[kind];
  const broad=kind==="cargo" || kind==="ferry";
  const radius=(kind==="ferry"?3.4:beam)*.5;
  const widths=broad?[.72,.98,1,1,.86,.53,.045]:kind==="kayak"?
    [.03,.36,.93,1,.78,.4,.025]:[.67,.89,1,.98,.76,.4,.04];
  const stations=[-.5,-.426,-.24,.21,.35,.44,.5];
  const at=(i:number,s:number,h:number):Point=>[
    x+s*radius*widths[i]!*(h<0?.73:.9+.1*h),
    freeboard*h*(i===6?1.18:i===5?1.07:1),stations[i]!*length,
  ];
  for(let i=1;i<stations.length;i++){
    b.quad(at(i-1,-1,1),at(i,-1,1),at(i,1,1),at(i-1,1,1),deck);
    for(const s of sides) {
      b.quad(at(i-1,s,-.75),at(i-1,s,.21),at(i,s,.21),at(i,s,-.75),band);
      b.quad(at(i-1,s,.21),at(i-1,s,1),at(i,s,1),at(i,s,.21),paint);
    }
  }
  for(const i of [0,6]){
    b.quad(at(i,-1,-.75),at(i,1,-.75),at(i,1,.21),at(i,-1,.21),band);
    b.quad(at(i,-1,.21),at(i,1,.21),at(i,1,1),at(i,-1,1),paint);
  }
}

// Four-sided spars and cables, with both ends specified in model space.
function spar(b:Blocks,a:Point,c:Point,r:number,color:number) {
  const axis=new T.Vector3().fromArray(c).sub(new T.Vector3().fromArray(a)).normalize();
  const u=new T.Vector3(0,Math.abs(axis.y)<.9?1:0,Math.abs(axis.y)<.9?0:1)
    .cross(axis).normalize().multiplyScalar(r);
  const v=new T.Vector3().crossVectors(axis,u);
  const at=(p:Point,i:number):Point=>{
    const m=(i===0||i===3)?1:-1,n=i<2?1:-1;
    return [p[0]+u.x*m+v.x*n,p[1]+u.y*m+v.y*n,p[2]+u.z*m+v.z*n];
  };
  for(let i=0;i<4;i++){
    const next=(i+1)%4;
    b.quad(at(a,i),at(a,next),at(c,next),at(c,i),color);
  }
}

function freighter(b:Blocks){
  hull(b,"cargo",7.4,navy,red,steel);
  // Eight across. The foredeck narrows, leaving a clear anchor platform.
  const paints=[0xb44732,0x427d89,0xedac42,0x25636d,0x486185,0x9b4033,0xbab2a4];
  for(let bay=0;bay<8;bay++){
    for(let row=0;row<8;row++){
      if(bay===7 && (row===0 || row===7))continue;
      const height=1+(bay*3+row*7+row*bay)%3;
      for(let level=0;level<height;level++){
        const color=paints[(row*11+bay*3+level*5+row*bay)%paints.length]!;
        b.box((row-3.5)*2.53,7.4+2.61*level,bay*13-38,2.43,2.59,12.18,color);
      }
    }
  }
  b.box(0,7.4,-54,15,14,12,ivory);
  b.box(0,21.4,-51,21,1,6,ivory);
  b.box(0,22.4,-51,19.5,2.2,5.7,glass);
  b.box(0,24.6,-51,21,.57,6.4,ivory);
  b.box(0,25,-51,.58,9,.58,steel);
  b.box(0,30,-51,6,.4,.52,ivory);
  b.box(0,7.4,61,.35,16,.35,steel);
  for(let k=0;k<4;k++)b.box(0,10+k*3.1,-54,15.1,.83,12.1,glass,1,0,true);
  for(const side of sides){
    b.box(side*10.2,7.4,-51,.22,14,.22,steel);
    b.box(side*4,7.4,-64,3.9,12.4,4.7,red);
    b.box(side*4,19.8,-64,4,2.1,4.8,ink);
    b.box(side*8.42,10,-54,1.85,1.84,5.3,0xef6928);
    b.box(side*4.8,7.4,61,1.7,1.4,2.6,navy);
  }
}

function ferry(b:Blocks){
  for(const side of sides)hull(b,"ferry",1.4,teal,navy,ivory,side*3.8);
  // Raised double deck bridges the two bows of the catamaran.
  b.box(0,1.39,-1,11,.47,29,ivory);
  b.quad([-5.5,1.39,-15.5],[5.5,1.39,-15.5],[5.5,1.39,13.5],[-5.5,1.39,13.5],navy);
  for(let floor=0;floor<2;floor++){
    const base=1.86+floor*3;
    const span=25-7*floor,w=9.6-1.7*floor;
    b.box(0,base,0,w,.92,span,ivory);
    b.box(0,base+.92,0,w-.12,1.61,span-.2,glass,1,0,true);
    b.box(0,base+2.53,0,w+.44,.47,span+.48,ivory);
    for(const side of sides){
      b.box(side*w*.5,base+.46,0,.06,.24,span,teal);
      for(let i=-4+floor;i<=4-floor;i++)b.box(side*(w*.5-.05),base+.92,i*2.88,.16,1.61,.21,ivory);
      b.box(side*w*.25,base+.92,span*.5-.1,.18,1.61,.24,ivory);
    }
  }
  for(const side of sides){
    b.box(side*3.3,4.86,-10.78,1.56,2.69,2.65,red);
    b.box(side*3.3,7.55,-10.78,1.6,.48,2.7,navy);
    for(let i=0;i<4;i++)b.box(side*3,7.86,i*3.3-5,1.13,.83,2.6,0xe6e4ce);
    for(let i=0;i<3;i++)b.box(side*1.63,1.86,-13.16-i*.85,2.8,.64,.51,teak);
  }
  b.box(0,7.86,3,.3,4.14,.3,steel);
  b.box(0,10.52,3,3.43,.27,.35,ivory);
}

function sailboat(b:Blocks){
  hull(b,"sail",.86,ivory,teal,teak);
  b.box(0,.86,.1,2.3,.48,4.8,ivory);
  b.box(0,1.34,.1,2.22,.32,4,glass);
  b.box(0,1.66,.1,2.29,.11,4.1,ivory);
  b.box(0,.86,.81,.13,14.14,.13,steel);
  b.box(0,2.16,-2,.1,.12,5.8,teak);
  for(const side of sides){
    spar(b,[0,13,.81],[side*1.6,.86,.43],.014,steel);
    b.box(side*1,.86,-3.55,.44,.35,1.9,ivory);
  }
  // Cut the main and foresail into billowing panels. Keep the clew
  // attached to the boom and the head and tack on the standing rigging.
  for(const side of sides){
    const foot=side>0?1.31:2.28,span=side>0?4.39:5.53;
    const point=(i:number,k:number):Point=>{
      const f=i/4,t=k/6;
      return [.65*sin(Math.PI*f)*(1-t),foot+(14.55-foot)*t,.81+side*(.074+span*f*(1-t))];
    };
    for(let i=0;i<4;i++){
      for(let k=0;k<5;k++)
        b.quad(point(i,k),point(i+1,k),point(i+1,k+1),point(i,k+1),k===3?teal:k===4?yellow:ivory);
      b.triangle(point(i,5),point(i+1,5),point(i,6),ivory);
    }
  }
  spar(b,[0,14.6,.81],[0,.99,5.38],.018,steel);
}

function launch(b:Blocks){
  hull(b,"fishing",.53,teal,navy,teak);
  b.box(0,.53,.72,1.54,.74,1.55,ivory);
  b.box(0,1.27,.72,1.49,.74,1.51,glass);
  b.box(0,2.01,.72,1.8,.13,1.85,ivory);
  b.box(.57,2.14,.32,.045,1.12,.045,steel);
  b.box(.57,3.26,.32,.12,.14,.12,red);
  b.box(0,.24,-2.77,.68,.74,.65,ink);
  b.box(.68,.53,-1.41,.54,.38,.88,teal);
  b.box(.68,.91,-1.41,.58,.1,.94,ivory);
  for(const side of sides)b.box(side*1.1,.53,-.19,.1,.24,3.46,ivory);
  // Angler seated athwartships. The rod bends over a line and float.
  b.box(-.42,.53,-1.38,.62,.46,.78,teak);
  b.box(-.42,.99,-1.38,.28,.6,.41,red);
  b.box(-.42,1.59,-1.38,.24,.25,.23,skin);
  b.box(-.46,1.81,-1.38,.34,.09,.26,yellow);
  for(const side of sides){
    b.box(-.73,.99,-1.38+side*.11,.53,.16,.17,navy);
    spar(b,[-.43,1.47,-1.38+side*.25],[-.96,1.33,-1.38+side*.04],.063,skin);
  }
  spar(b,[-.81,1.22,-1.38],[-2.86,2.89,-1.38],.028,navy);
  spar(b,[-2.86,2.89,-1.38],[-3.72,3.12,-1.38],.017,navy);
  spar(b,[-3.72,3.12,-1.38],[-5.41,0,-1.38],.008,ivory);
  b.box(-5.41,-.11,-1.38,.12,.27,.12,red);
}

function smallCraft(b:Blocks,kind:"jetski"|"kayak"){
  const ski=kind==="jetski";
  const seat=ski?.68:.21;
  hull(b,kind,ski?.33:.18,ski?red:yellow,ink,ski?yellow:0xe58030);
  if(ski){
    b.box(0,.33,-.36,.52,.35,1.39,ink);
    b.box(0,.33,.72,.64,.39,.76,red);
    b.box(0,.72,.58,.49,.21,.41,ink);
    b.box(0,.93,.44,.69,.075,.08,ink);
  }else{
    b.box(0,.18,-.08,.58,.03,1.16,navy);
    b.box(0,.18,-1.08,.42,.04,.42,ink);
    b.box(0,.18,1.13,.4,.04,.42,ink);
  }
  const z=ski?-.17:-.08;
  b.box(0,seat,z,.37,.58,.26,ski?yellow:teal);
  b.box(0,seat+.58,z+.04,.23,.25,.24,skin);
  b.box(0,seat+.79,z+.04,.25,.09,.27,navy);
  b.box(0,seat+.7,z+.164,.21,.05,.026,ink);
  for(const s of sides){
    b.box(.094*s,seat+.08,z+.142,.06,.48,.04,ivory);
    if(ski){
      spar(b,[.19*s,seat+.48,z],[.29*s,.97,.44],.062,skin);
      spar(b,[.13*s,seat+.06,z],[.37*s,.51,.22],.094,ink);
      spar(b,[.37*s,.51,.22],[.37*s,.35,-.02],.071,skin);
    }
  }
}

function model(kind:Boat){
  const b=new Blocks();
  switch(kind){
    case "cargo":freighter(b);break;
    case "ferry":ferry(b);break;
    case "sail":sailboat(b);break;
    case "fishing":launch(b);break;
    default:smallCraft(b,kind);
  }
  const geometry=b.geometry();
  for(const name of ["rows","roomCode"])geometry.deleteAttribute(name);
  if(kind!=="cargo" && kind!=="ferry")geometry.deleteAttribute("uv");
  return geometry;
}

// The prop wash and two broken, diverging crests share one instance.
// A tapered alpha gradient dissolves each crest into the water astern.
function wake(){
  const p:number[]=[],color:number[]=[],index:number[]=[];
  for(const side of [-1,0,1]){
    for(let i=0;i<=10;i++){
      const t=i/10,centre=side*(.31+t*.78),w=(side?.097:.164)*(.56+.3*sin(11*i));
      const alpha=(1-t)*(.74+.24*cos(3*i));
      const offset=p.length/3;
      for(const edge of [-1,0,1]){
        p.push(centre+edge*w,0,-t);
        color.push(.78,.96,1,edge===0?alpha:0);
      }
      if(i)for(let k=offset;k<offset+2;k++)index.push(k-3,k,k+1,k-3,k+1,k-2);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(p,3));
  g.setAttribute("color",new T.Float32BufferAttribute(color,4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Rules 21, 23, 25 and Annex I, horizontal sectors.
// https://navcen.uscg.gov/sites/default/files/pdf/navRules/Handbook/NavRules_Handbook_Corrected_08_08_2024.pdf
// X east, Y up, Z south. Facing local +Z puts port on local +X.
// At the bow both sidelights are visible. Taper to cutoff across the
// sector boundaries so lights do not blink as the camera or boat turns.
export function sectors(yaw:number,dx:number,dz:number){
  const a=Math.atan2(dx*cos(yaw)-dz*sin(yaw),dz*cos(yaw)+dx*sin(yaw))*180/Math.PI;
  const stern=T.MathUtils.smoothstep(Math.abs(a),110.5,114.5),ahead=1-stern;
  return {port:ahead*T.MathUtils.smoothstep(a,-2,0),starboard:ahead*T.MathUtils.smoothstep(-a,-2,0),
    ahead,stern};
}

// Mark only the glazing in the passenger decks and crew quarters. Keep
// the pilothouse dim, and integrate narrow frames as they become subpixel.
function cabins(night:T.IUniform<number>){
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.cabinLight=night;
    shader.vertexShader="varying vec3 pane;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      pane=vec3(uv,position.y);
    `);
    shader.fragmentShader="uniform float cabinLight; varying vec3 pane;\n"+
      shader.fragmentShader.replace("#include <emissivemap_fragment>",`
        #include <emissivemap_fragment>
        if (cabinLight>0. && pane.x>=0.) {
          vec2 pixel=max(fwidth(pane.xy),vec2(.0001));
          vec2 panel=abs(fract(pane.xy)-.5);
          vec2 opening=1.-smoothstep(vec2(.41,.36)-pixel*.5,vec2(.41,.36)+pixel*.5,panel);
          float deck=floor((pane.z-2.5)/3.);
          float occupied=fract(floor(pane.x)*.617+deck*.37+.22);
          float power=deck<2. ? .65+.24*occupied : .08+.58*step(.48,occupied);
          float light=mix(opening.x*opening.y*power,deck<2. ? .46 : .21,
            smoothstep(.22,.95,max(pixel.x,pixel.y)));
          totalEmissiveRadiance+=cabinLight*light*vec3(1.,.665,.328);
        }
      `);
  };
  return material;
}

// A compact bright core with a diffuse halo. A second strip breaks the
// mirrored light into small transverse ripples on the water plane.
function glow(reflection:boolean){
  const p:number[]=[],color:number[]=[],index:number[]=[];
  const point=(x:number,y:number,z:number,a:number)=>{
    p.push(x,y,z);color.push(1,1,1,a);
  };
  if(reflection){
    for(let i=0;i<=28;i++){
      const t=i/28,x=.27*sin(i*7),w=.6+.35*sin(i*42);
      const a=sin(Math.PI*t)**1.5*(.23+.16*cos(i*8));
      point(x-w,0,t,0);point(x,0,t,a);point(x+w,0,t,0);
      if(i)for(let k=i*3;k<=i*3+1;k++)index.push(k-3,k,k+1,k-3,k+1,k-2);
    }
  }else{
    point(0,0,0,1);
    for(const [r,a] of [[.19,1],[.27,.38],[.52,.1],[1,0]] as const){
      const start=p.length/3;
      for(let i=0;i<16;i++){
        const v=i*Math.PI/8,k=start+i,n=start+(i+1)%16;
        point(r*cos(v),r*sin(v),0,a);
        if(start===1)index.push(0,k,n);
        else index.push(k-16,k,n,n,n-16,k-16);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(p,3));
  g.setAttribute("color",new T.Float32BufferAttribute(color,4));
  g.setIndex(index);
  return g;
}

const capacity=96;
function batch<M extends T.Material>(g:T.BufferGeometry,m:M,count:number) {
  const mesh=new T.InstancedMesh(g,m,count);
  mesh.count=0;
  mesh.frustumCulled=false;
  mesh.castShadow=mesh.receiveShadow=!m.transparent;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
}
type Batch=ReturnType<typeof batch>;
const gear=[0xe16c43,0xffb932,0x379893,0x6c8ac0,0xd5657f];
const tones=[0xffd8ad,skin,0x88503a,0x703f31,0xd97f57];

// One indexed draw per visible hull type. All articulated bodies and
// paddles share a box batch. Vessels keep their geometry across trips.
export class MarineModels {
  private readonly surface=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  private readonly dusk={value:0};
  private readonly decks=cabins(this.dusk);
  private readonly luminous=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,fog:false,toneMapped:false});
  private readonly lanterns=batch(glow(false),this.luminous,capacity*12);
  private readonly reflections=batch(glow(true),this.luminous,capacity*16);
  private readonly emitter=new T.Vector3();
  private eye:Pick<T.Vector3,"x"|"y"|"z">|undefined;
  private readonly boats=new Map<Boat,Batch>();
  private readonly bodies=batch(new T.BoxGeometry(),new T.MeshLambertMaterial(),capacity*40);
  private readonly wash=batch(wake(),new T.MeshLambertMaterial({
    transparent:true,vertexColors:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
  }),capacity*4);
  private readonly pose=new T.Matrix4();
  private readonly part=new T.Matrix4();
  private readonly size=new T.Vector3();
  private readonly tint=new T.Color();
  private seconds=0;
  private swimmers=0;
  private waders=0;

  constructor(private readonly parent:T.Object3D,private readonly overWater?:(x:number,z:number)=>boolean){
    for(const mesh of [this.bodies,this.lanterns,this.reflections]){
      mesh.setColorAt(0,this.tint);
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
    }
    this.luminous.forceSinglePass=true;
    this.wash.material.forceSinglePass=true;
    parent.add(this.bodies,this.wash,this.lanterns,this.reflections);
  }

  begin(time:number,night=0,eye?:Pick<T.Vector3,"x"|"y"|"z">){
    this.seconds=time;
    this.eye=eye && Number.isFinite(eye.x+eye.y+eye.z)?eye:undefined;
    this.dusk.value=Number.isFinite(night)?T.MathUtils.smoothstep(night,.04,.45):0;
    this.luminous.opacity=this.dusk.value;
    this.lanterns.count=this.reflections.count=0;
    this.swimmers=this.waders=this.bodies.count=this.wash.count=0;
    for(const mesh of this.boats.values())mesh.count=0;
  }

  add(kind:MarineKind,x:number,y:number,z:number,yaw:number,seed:number,speed:number,moored=false){
    if(!Number.isFinite(x+y+z+yaw+seed+speed+this.seconds))return;
    const phase=seed*73.257%6283, t=this.seconds;
    if(kind==="swimmer" || kind==="wader"){
      if(kind==="swimmer"?this.swimmers>=capacity:this.waders>=capacity)return;
      if(kind==="swimmer")this.swimmers++;else this.waders++;
      this.pose.makeRotationY(yaw).setPosition(x,y,z);
      const id=Math.abs(Math.floor(seed));
      const suit=gear[id%gear.length]!,tone=tones[Math.floor(id/gear.length)%tones.length]!;
      if(kind==="swimmer")this.crawl(phase+t*(2.9+Math.min(3,speed*1.45)),suit,tone);
      else this.wade(phase+t*4.6,Math.min(.24,Math.abs(speed)*.34),suit,tone);
      return;
    }

    let boat=this.boats.get(kind);
    if(!boat){
      boat=batch(model(kind),kind==="cargo" || kind==="ferry"?this.decks:this.surface,capacity);
      this.parent.add(boat);
      this.boats.set(kind,boat);
    }
    if(boat.count>=capacity)return;
    const {length,beam}=marineSize[kind];
    const bob=Math.min(.09,beam*.032)*sin(t*(length>18?.79:1.63)+phase);
    this.pose.makeRotationY(yaw).setPosition(x,y+bob,z);
    boat.setMatrixAt(boat.count++,this.pose);
    if(this.dusk.value && this.eye && (kind==="cargo" || kind==="ferry" || kind==="sail"))
      this.lights(kind,x,y,z,yaw,moored,this.eye);
    if(kind==="kayak")this.paddle(phase+t*(2.13+Math.min(1.4,speed*.54)));
    if(speed>.38 && this.wash.count<this.wash.instanceMatrix.count){
      const trail=Math.min(length*3,speed*4)*(1+.047*sin(3*t+phase));
      this.part.makeScale(beam*.62+trail*.215,1,trail).setPosition(0,.041-bob,-.49*length)
        .premultiply(this.pose);
      this.wash.setMatrixAt(this.wash.count++,this.part);
    }
  }

  private lights(kind:"cargo"|"ferry"|"sail",x:number,y:number,z:number,yaw:number,moored:boolean,
    eye:Pick<T.Vector3,"x"|"y"|"z">){
    const dx=eye.x-x,dz=eye.z-z,h=eye.y-y;
    const horizontal=Math.hypot(dx,dz),distance=Math.hypot(horizontal,h);
    const ship=kind==="cargo",sail=kind==="sail";
    const limit=ship?4600:sail?1450:2900;
    if(distance>=limit || horizontal<.01)return;
    const aspect=sectors(yaw,dx,dz);
    const gain=(1-T.MathUtils.smoothstep(distance,limit*.53,limit))*
      (1-T.MathUtils.smoothstep(Math.abs(h)/distance,.85,.998));
    if(!gain)return;
    const reach=ship?1.6:sail?.62:1;
    const lamp=(a:number,b:number,c:number,color:number,strength:number,cabin=false)=>{
      if(strength<=0)return;
      const p=this.emitter.set(a,b,c).applyMatrix4(this.pose);
      const u=eye.x-p.x,v=eye.z-p.z,d=Math.hypot(u,v);
      if(d<.01)return;
      const sx=u/d,sz=v/d;
      const tint=this.tint.setHex(color).multiplyScalar(strength*gain);
      if(!cabin){
        // Face the observer, with a small angular floor for distant lamps.
        // The depth test keeps the halo behind intervening hulls and piers.
        const dh=eye.y-p.y,r=Math.hypot(d,dh),s=dh/r,f=d/r;
        const w=Math.min(7,.34*reach+r*.0037);
        this.part.set(sz*w,-sx*s*w,sx*f,p.x, 0,f*w,s,p.y, -sx*w,-sz*s*w,sz*f,p.z, 0,0,0,1);
        const i=this.lanterns.count++;
        this.lanterns.setMatrixAt(i,this.part);
        this.lanterns.setColorAt(i,tint);
      }
      if(h<=0 || distance>1200 || h>d*1.6)return;
      // Intersect the ray to the virtual image below the tidal plane.
      // Limit its spread in choppy water and stop at the pier or shore.
      const height=p.y-y;
      const center=Math.min(reach*18,d*height/(h+height));
      const wave=sin(this.seconds*2.45+c+.4*a);
      const span=Math.min(center*1.68,(cabin?14:9)*reach*(1+.09*wave));
      const width=(cabin?1.34:.54)*reach*(1+.12*wave);
      const from=center-span*.5,to=center+span*.5;
      if(this.overWater && (!this.overWater(p.x+sx*center,p.z+sz*center) ||
         !this.overWater(p.x+sx*to,p.z+sz*to)))return;
      this.part.set(sz*width,0,sx*span,p.x+sx*from, 0,1,0,y+.056, -sx*width,0,sz*span,p.z+sz*from, 0,0,0,1);
      const j=this.reflections.count++;
      this.reflections.setMatrixAt(j,this.part);
      this.reflections.setColorAt(j,tint.multiplyScalar(1-T.MathUtils.smoothstep(distance,640,1200)));
    };
    if(!moored){
      const side=ship?10.36:sail?1.18:5.28;
      const above=ship?16.9:sail?1.07:2.04;
      const along=ship?-51:sail?2.34:10.68;
      lamp(side,above,along,0xff1410,aspect.port);
      lamp(-side,above,along,0x10ff72,aspect.starboard);
      lamp(0,ship?7.65:sail?1.03:2,ship?-71.96:sail?-5.44:-15.45,ivory,aspect.stern);
      if(!sail)lamp(0,ship?23.5:12.1,ship?61:3,ivory,aspect.ahead);
      if(ship)lamp(0,34.1,-51,ivory,aspect.ahead);
    }
    if(!sail){
      const side=(dx*cos(yaw)-dz*sin(yaw))/horizontal;
      for(const n of sides)lamp(Math.sign(side)*(ship?8:4.9),ship?12:4,ship?-54+n*3:n*6,0xffb468,
        Math.abs(side)*.52,true);
    }
  }

  private stamp(color:number){
    const i=this.bodies.count++;
    this.bodies.setMatrixAt(i,this.part.premultiply(this.pose));
    this.bodies.setColorAt(i,this.tint.setHex(color));
  }

  private box(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    this.part.makeScale(w,h,d).setPosition(x,y,z);
    this.stamp(color);
  }

  // Use local Y as the long axis and choose a perpendicular in the
  // horizontal plane. The other columns span the cross section.
  private link(x:number,y:number,z:number,a:number,b:number,c:number,w:number,color:number,d=w){
    const dx=a-x,dy=b-y,dz=c-z;
    const r=Math.hypot(dx,dz),length=Math.hypot(r,dy);
    if(length<.0001)return;
    const u=r?dz/r:1,v=r?dx/r:0;
    this.part.set(
      u*w,dx,v*dy*d/length,(x+a)*.5,
      0,dy,-r*d/length,(y+b)*.5,
      -v*w,dz,u*dy*d/length,(z+c)*.5,
      0,0,0,1);
    this.stamp(color);
  }

  private paddle(t:number){
    // Both blade tips and both hands share the same rigid shaft axis.
    const y=.61*sin(t),z=.56*cos(t),x=Math.sqrt(1-y*y-z*z);
    this.link(-x,.61-y,.29-z,x,.61+y,.29+z,.038,ink);
    for(const s of sides){
      const a=s*.86,b=s*1.19,g=s*.36;
      this.link(x*a,.61+y*a,.29+z*a,x*b,.61+y*b,.29+z*b,.16,yellow,.043);
      this.link(.17*s,.69,-.08,.28*s,.49+y*g,-.03+z*g,.11,skin);
      this.link(.28*s,.49+y*g,-.03+z*g,x*g,.61+y*g,.29+z*g,.104,skin);
    }
  }

  private crawl(t:number,suit:number,tone:number){
    this.box(0,-.04,.14,.35,.24,.58,suit);
    this.box(0,-.06,-.24,.31,.21,.22,navy);
    this.box(0,.042,.53,.215,.21,.225,tone);
    this.box(0,.135,.51,.224,.106,.237,suit);
    for(const s of sides){
      // Lead with the elbow in recovery, then reach through the water.
      const a=sin(t)*s,f=cos(t)*s,kick=.13*sin(t*3)*s;
      const elbow=.39+.316*f;
      const lift=.31*a;
      this.link(.16*s,0,.39,.245*s,lift,elbow,.118,tone);
      this.link(.245*s,lift,elbow,.26*s,lift+.3*a-.125,elbow+.36*f,.097,tone);
      this.link(.086*s,-.059,-.33,.103*s,kick*.58-.08,-.72,.143,tone);
      this.link(.103*s,kick*.58-.08,-.72,.127*s,kick-.087,-1.16,.10,tone);
    }
  }

  private wade(t:number,stride:number,suit:number,tone:number){
    const walk=stride*sin(t);
    this.box(0,1.22,0,.39,.57,.26,suit);
    this.box(0,.89,0,.358,.23,.26,navy);
    this.box(0,1.607,0,.217,.235,.225,tone);
    this.box(0,1.724,.042,.24,.086,.34,suit);
    for(const s of sides){
      const foot=walk*s,lift=stride*.41*Math.max(0,cos(t)*s);
      this.link(.096*s,.89,0,.096*s,.48,foot*.5+lift,.155,navy);
      this.link(.096*s,.48,foot*.5+lift,.096*s,.091+lift,foot,.119,tone);
      this.box(.096*s,.057+lift,foot+.048,.126,.113,.212,tone);
      this.link(.205*s,1.426,0,.265*s,1.118,-foot*.45,.116,suit);
      this.link(.265*s,1.118,-foot*.45,.265*s,.821,-foot+.053,.108,tone);
    }
  }

  end(){
    for(const mesh of this.boats.values())this.upload(mesh);
    this.upload(this.lanterns);
    this.upload(this.reflections);
    this.upload(this.bodies);
    this.upload(this.wash);
  }

  private upload(mesh:Batch){
    mesh.visible=mesh.count>0;
    if(!mesh.visible)return;
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
      if(!attr)continue;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,attr.itemSize*mesh.count);
      attr.needsUpdate=true;
    }
  }

  dispose(){
    for(const mesh of [...this.boats.values(),this.bodies,this.wash,this.lanterns,this.reflections]){
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.boats.clear();
    this.surface.dispose();
    this.decks.dispose();
    this.luminous.dispose();
    this.wash.material.dispose();
    this.bodies.material.dispose();
  }
}
