// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { hash } from "./districts";
import { ageMix } from "./age-mix";
import type { Position } from "./places";

export type Terrace={x:number;y:number;z:number;u:number;v:number;radius:number;seed:number};
export type Pose={x:number;z:number;u:number;v:number};
type Gesture={
  size?:number; kick?:number; bend?:number; jack?:number;
  hand?:{forward:number;up:number}; shirt?:number;
};
const shirts=[0xd96443,0x5e80a1,0xf5ecde,0x943e51,0x226f77,0xe3aa35,0x343345,0x7d99a1,0xd68091,0x77a36c,0x596076,0xf6c696];
const fabric=[0x303a4a,0xc9af90,0x293044,0x344667,0x59403b,0x455c65,0x282328];
const skins=[0xffd8ad,0xd7976c,0x88503a,0xb67048,0x673c2b,0xf0b483,0xe7aa83];
const hair=[0x251f22,0x463227,0xa35b32,0x281c19,0xbab4a9,0xd4ae72,0x181820];
const coats=[0xb16a36,0x302f32,0x603920,0xe4c39a,0x8d7566];
const details=[0xf1be52,0xd55438,0xe1e9df,0x296166,0xedabb4,0x345685];
const shoe=0x282933;
const roll=(seed:number,i:number)=>hash(seed*173,seed*573,i);
const pick=(inks:number[],seed:number,i:number)=>inks[Math.floor(roll(seed,i)*inks.length)]!;
const {cos,sin,sqrt}=Math;
const tau=Math.PI*2;
export const petSize=(seed:number)=>.68+.48*roll(seed,48);

function batch(geometry:T.BufferGeometry,capacity:number){
  const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),capacity);
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.setColorAt(0,new T.Color());
  mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
  mesh.count=0;
  return mesh;
}

// One material per detail level. In the near silhouette, short bevels at
// both ends of each limb hide the joins at knees, wrists and shoulders.
function rounded(){
  const profile=[[0,-.5],[.4,-.44],[.51,-.26],[.48,.31],[.35,.45],[0,.5]];
  return new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),6);
}

// The lathe's U coordinate wraps around the body or sleeve, V follows
// the joint. Keep repeats integral at the seam and fade the motifs out
// as each thread group approaches a pixel. No per-outfit textures.
function tailor(mesh:ReturnType<typeof batch>){
  const cloth=new T.InstancedBufferAttribute(new Uint8Array(mesh.instanceMatrix.count),1);
  cloth.setUsage(T.DynamicDrawUsage);
  mesh.geometry.setAttribute("clothCode",cloth);
  mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader="attribute float clothCode; varying vec3 tailoring;\n"+
      shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
        tailoring=vec3(uv,clothCode);`);
    shader.fragmentShader="varying vec3 tailoring;\n"+
      shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
        vec2 footprint=max(fwidth(tailoring.xy),vec2(.0001));
        if(tailoring.z>.5){
          float cut=mod(tailoring.z,8.);
          bool sleeve=tailoring.z>7.5;
          vec2 repeatCount=vec2(sleeve?4.:10.,sleeve?3.:6.);
          vec2 tile=tailoring.xy*repeatCount;
          vec2 edge=abs(fract(tile)-.5);
          vec2 fw=footprint*repeatCount;
          vec2 band=1.-smoothstep(.105-fw*.5,.105+fw*.5,edge);
          float dye=dot(diffuseColor.rgb,vec3(.25,.6,.15));
          vec3 thread=dye>.45 ? vec3(.042,.088,.128) : vec3(.91,.8,.58);
          float grain=max(fw.x,fw.y),mask=0.;
          if(cut<1.5){
            mask=band.y;
            grain=fw.y;
          }else if(cut<2.5){
            mask=.49*(band.x+band.y);
          }else if(cut<3.5){
            mask=1.-smoothstep(.152-grain*.5,.152+grain*.5,length(edge));
          }else if(cut<4.5){
            mask=.64*(1.-smoothstep(.39-grain*.5,.39+grain*.5,edge.x+edge.y));
          }
          float hem=abs(abs(tailoring.y-.5)-.31);
          float binding=1.-smoothstep(.017-footprint.y*.5,.017+footprint.y*.5,hem);
          float print=mask*(1.-smoothstep(.22,.62,grain));
          float seam=binding*(1.-smoothstep(.033,.12,footprint.y));
          diffuseColor.rgb=mix(diffuseColor.rgb,thread,max(.66*print,.48*seam));
        }`);
  };
  return cloth;
}

export class People {
  readonly near=batch(rounded(),2600);
  private readonly cloth=tailor(this.near);
  // A street group can be two walkers or one walker plus twelve dog
  // parts. Allocate for the crowd but upload only populated transforms.
  readonly far=batch(new T.BoxGeometry(1,1,1),9600);
  private readonly decks:Terrace[]=[];
  private mesh=this.far;
  private matrix=new T.Matrix4();
  private inks=new Map<number,T.Color>();
  private x=0;
  private y=0;
  private z=0;
  private u=1;
  private v=0;
  private scale=1;
  private ages=ageMix();
  setLocation(position:Position){
    this.ages=ageMix(position);
  }

  private seconds=0;
  private rain=0;
  private night=0;
  private cx=0;
  private cz=0;
  private range=0;
  reset(){
    this.near.count=this.far.count=0;
  }
  begin(x:number,z:number,range:number,seconds:number,night:number,rain:number){
    this.reset();
    this.cx=x;this.cz=z;this.range=range;
    this.seconds=seconds;this.rain=rain;this.night=night;
  }
  finish(){
    if(this.near.count){
      this.cloth.clearUpdateRanges();
      this.cloth.addUpdateRange(0,this.near.count);
      this.cloth.needsUpdate=true;
    }
    for(const mesh of [this.near,this.far]) {
      if(!mesh.count) continue;
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor!]){
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,mesh.count*attr.itemSize);
        attr.needsUpdate=true;
      }
    }
  }

  // Put the local forward and right axes along the path. Write the pose
  // directly to the batch, so the scene graph has no per-person objects.
  private part(forward:number,up:number,right:number,length:number,height:number,width:number,
    ink:number,tilt=0,spread=0,cloth=0){
    const {x,y,z,u,v,scale:s,mesh}=this;
    const a=cos(tilt),b=sin(tilt),c=cos(spread),d=sin(spread);
    const l=length*s,h=height*s,w=width*s;
    this.matrix.set(
      u*a*l,(u*b*c-v*d)*h,(-u*b*d-v*c)*w,x+(u*forward-v*right)*s,
      -b*l,a*c*h,-a*d*w,y+up*s,
      v*a*l,(v*b*c+u*d)*h,(-v*b*d+u*c)*w,z+(v*forward+u*right)*s,
      0,0,0,1);
    let color=this.inks.get(ink);
    if(!color){color=new T.Color(ink);this.inks.set(ink,color);}
    if(mesh===this.near)this.cloth.setX(mesh.count,cloth);
    mesh.setMatrixAt(mesh.count,this.matrix);
    mesh.setColorAt(mesh.count++,color);
  }

  private link(x:number,y:number,z:number,X:number,Y:number,Z:number,width:number,ink:number,cloth=0){
    const dx=X-x,dy=Y-y,dz=Z-z;
    const h=sqrt(dx*dx+dy*dy);
    this.part((x+X)*.5,(y+Y)*.5,(z+Z)*.5,width,sqrt(h*h+dz*dz)+.38*width,width,
      ink,Math.atan2(dx,dy),Math.atan2(dz,h),cloth);
  }

  private place(p:Pose,y:number,scale:number){
    const squared=(p.x-this.cx)**2+(p.z-this.cz)**2;
    if(!Number.isFinite(squared+p.u+p.v+y+scale))return false;
    // Parks and terraces can draw first. Keep a centre reserve so that
    // the nearest pedestrians survive even when the outer ring is full.
    // Downgrade entire figures before running out of joints mid-stride.
    const nearReserve=squared>42**2?820:0;
    const farReserve=squared>125**2?1440:squared>52**2?680:0;
    this.mesh=this.range<128 && squared<100**2 && this.near.count+56+nearReserve<=this.near.instanceMatrix.count
      ?this.near:this.far;
    if(this.mesh===this.far && this.far.count+56+farReserve>this.far.instanceMatrix.count)return false;
    this.x=p.x;this.y=y;this.z=p.z;this.u=p.u;this.v=p.v;this.scale=scale;
    return true;
  }

  // The leash and the dog's feet share the pedestrian's frame. Front and
  // opposite hind legs swing together, with a quicker stride than the owner.
  private dog(seed:number,phase:number,handX:number,handY:number,handZ:number,
    ahead:number,across:number,rise:number){
    const size=petSize(seed);
    const x=ahead/this.scale,z=across/this.scale,y=rise/this.scale;
    this.link(handX,handY,handZ,x+.20*size,y+.49*size,z,.021,0x762f2a);
    this.x+=this.u*ahead-this.v*across;
    this.z+=this.v*ahead+this.u*across;
    this.y+=rise;
    this.scale*=size;
    this.canine(seed,phase,1,0);
  }

  private canine(seed:number,phase:number,pace:number,dip:number){
    const fur=pick(coats,seed,47);
    const wag=.1*sin(this.seconds*7+seed);
    this.part(0,.376,0,.6,.268,.223,fur,dip*.53);
    this.part(.24,.47-.23*dip,0,.18,.29,.215,0xcd5337,.48+.65*dip);
    this.part(.32,.566-.36*dip,0,.265,.245,.23,fur,.12+.4*dip);
    this.part(.455,.54-.41*dip,0,.16,.108,.135,0x41322b);
    for(const sign of [-1,1]){
      this.part(.27,.62-.34*dip,sign*.105,.128,.18,.075,shoe,-.22+.16*pace*sin(phase),.24*sign);
      for(const end of [-1,1]){
        const kick=phase+((end===sign)?Math.PI:0);
        const lift=end>0?.08*dip:0;
        this.part(end*.19+.055*pace*sin(kick),.18+.035*pace*Math.max(0,cos(kick))-lift*.5,.072*sign,
          .066,.35-lift,.065,fur,-.5*pace*sin(kick));
      }
    }
    this.link(-.21,.38,0,-.4,.57,wag,.064,fur);
  }

  freeDog(p:Pose,y:number,seed:number,travel:number,speed:number,dip=0){
    const size=petSize(seed);
    if(!this.place(p,y,size))return;
    this.canine(seed,travel*tau/(size*.91),Math.min(1.55,speed*.65),dip);
    return {x:p.x+p.u*.54*size,z:p.z+p.v*.54*size,y:y+(.483-.4*dip)*size};
  }

  ball(p:{x:number;y:number;z:number},diameter:number,ink:number){
    if(this.place({...p,u:1,v:0},p.y,diameter))this.part(0,0,0,1,1,1,ink);
  }

  human(p:Pose,y:number,seed:number,travel:number,speed:number,chat=false,
    dog?:{ahead:number;across:number;rise:number},gesture?:Gesture){
    // Keep proportions fixed through pauses, changes of pose, and zoom.
    // Explicit activity poses already set their own reach and scale.
    const cohort=roll(seed,40);
    const young=!gesture && cohort<this.ages.youth;
    const silver=!gesture && cohort>=1-this.ages.older && roll(seed,41)<.77;
    const height=gesture?.size??(young?.708+.175*roll(seed,1):.87+.22*roll(seed,1));
    if(!this.place(p,y,height))return;
    const close=this.mesh===this.near;
    const skin=pick(skins,seed,2),coat=gesture?.shirt??pick(shirts,seed,3),pants=pick(fabric,seed,4);
    const top=silver?(roll(seed,5)<.5?0x928b85:0xd8d4cc):pick(hair,seed,5);
    const running=speed>1.85;
    const moving=speed>0;
    const cycle=travel/height/(running?1.96:1.35)+roll(seed,6);
    const phase=cycle*tau;
    const breathe=this.seconds*(1.8+seed)+seed*70;
    const bob=moving?(.017+.008*Number(running))*cos(phase*2):.006*sin(breathe);
    const jump=gesture?.jack??0;
    const hip=.899+bob-(gesture?.bend??0)+jump*.084;
    const build=.315+.147*roll(seed,7);
    const lean=gesture?.hand ? .09 : running?.105:moving?.032:.014*sin(breathe*.54);
    const look=roll(seed,8),cap=look<(running?.44:.16),hat=!running && !gesture && look>.92;
    const accent=pick(details,seed,35);
    const layers=roll(seed,36);
    const scarf=!running && !gesture && layers<.19;
    const stripe=running || (!gesture && layers>.83);
    const gear=roll(seed,12);
    const pack=!gesture && !running && gear<.29;
    const tote=!gesture && !running && !chat && gear>.84 && this.rain<=.03;
    const shoes=roll(seed,9)<.45?0xeee8dc:shoe;
    const umbrella=!gesture && !chat && !running && !dog && this.rain>.03 && roll(seed,10)<Math.min(.82,.38+this.rain);
    // A single cut coordinates the torso and upper sleeves. Plain
    // jerseys retain ribbing at the collar and cuffs.
    const print=running || gesture || stripe?5:1+Math.floor(roll(seed,38)*5);
    const loose=!running && !gesture && roll(seed,39)<.29;
    this.part(lean*.5,hip+(loose?.286:.314),0,loose?.32:.277,loose?.691:.616,
      build*(loose?1.07:1),coat,lean*1.7,0,print);
    this.part(lean,hip+.722,0,.216,.251,.213,skin);
    this.part(lean-.017,hip+.821,0,hat?.298:.251,hat?.173:.123,hat?.28:.242,
      hat?0xe9b766:cap?accent:top);
    if(hat)this.part(lean,hip+.796,0,.502,.052,.496,0xf7d79a);
    if(scarf)this.part(lean,hip+.576,0,.297,.14,build*.88,accent);
    if(stripe)this.part(lean*.54,hip+.345,0,.302,.094,build*1.06,accent,lean*1.7);
    if(close){
      this.part(0,hip+.036,0,.265,.219,build*.89,pants);
      this.part(lean,hip+.605,0,.138,.164,.139,skin);
      this.part(lean+.108,hip+.71,0,.054,.063,.047,skin);
      this.part(lean-.094,hip+.719,0,.093,.186,.192,top);
      const style=roll(seed,11);
      if(cap)this.part(lean+.096,hip+.80,0,.207,.032,.22,accent);
      else if(!hat && style<.24)this.part(lean-.123,hip+.843,0,.146,.16,.164,top);
      else if(style<.54)this.part(lean-.127,hip+.63,0,.126,.29,.225,top,-.09);
      const shades=this.night<.2 && this.rain<.03 && roll(seed,37)<.24;
      if(shades)this.part(lean+.1,hip+.745,0,.063,.071,.216,0x273949);
      else for(const side of [-1,1])this.part(lean+.101,hip+.745,side*.043,.017,.017,.018,shoe);
      if(scarf)this.part(lean*.57+.127,hip+.416,.076,.071,.345,.098,accent,.05);
      if(running && style>.58)for(const side of [-1,1])
        this.part(lean-.017,hip+.716,.107*side,.108,.133,.068,accent);
    }
    if(pack){
      this.part(lean*.6-.164,hip+.315,0,.157,.396,.306,pants,.06);
      if(close)this.part(lean*.6-.232,hip+.247,0,.067,.17,.245,accent,.06);
      if(close)for(const side of [-1,1])this.part(lean*.6+.109,hip+.418,.13*side,.04,.317,.046,pants,.38);
    }
    let handX=0,handY=0,handZ=0;
    for(const side of [-1,1]){
      const t=(cycle+(side===1?.5:0))%1;
      const stance=running?.395:.54;
      const lift=moving && t>stance?sin(Math.PI*(t-stance)/(1-stance)):0;
      const swingPhase=(t-stance)/(1-stance);
      // During stance, the foot moves backward at the speed of the root.
      // Solve the knee with two equal links on the forward side of the ankle.
      const kick=side===-1?gesture?.kick??0:0;
      const foot=moving?(running?1.96:1.35)*(t<stance?stance*.5-t:
        -.5*stance*cos(Math.PI*swingPhase)):.046*side+.39*kick;
      const ankle=.102+(running?.314:.098)*lift+.155*Math.abs(kick)+jump*.133;
      const out=.086+.28*jump;
      if(close){
        const length=sqrt(foot*foot+(hip-ankle)**2);
        const reach=sqrt(Math.max(.0008,.454**2-length**2*.25))/length;
        const kneeX=foot*.5+(hip-ankle)*reach;
        const kneeY=(hip+ankle)*.5+foot*reach;
        this.link(0,hip,.094*side,kneeX,kneeY,(out+.086)*.5*side,.153,pants);
        this.link(kneeX,kneeY,(out+.086)*.5*side,foot,ankle,out*side,.117,running?skin:pants);
        this.part(foot+.052,ankle-.045,out*side,.248,.111,.124,shoes,lift*.45);
      }else if(jump)this.link(0,hip,.094*side,foot,ankle-.065,out*side,.151,pants);
      else{
        this.part(foot*.5,(hip+ankle)*.5-.032,.098*side,.145,
          sqrt(foot*foot+(hip-ankle+.067)**2),.151,pants,Math.atan2(-foot,hip-ankle));
      }
      const shoulder=build*.53*side;
      // A fetch thrower reaches a moving wrist target. Bend the elbow
      // with two equal links, so the ball meets the palm at release.
      if(side===1 && gesture?.hand){
        const {forward:x,up:y}=gesture.hand,dx=x-lean,dy=y-hip-.512;
        const d=Math.max(.01,Math.hypot(dx,dy)),r=Math.sqrt(Math.max(0,.322**2-d*d*.25))/d;
        const ex=lean+.5*dx+dy*r,ey=hip+.512+.5*dy-dx*r;
        this.link(lean,hip+.512,shoulder,ex,ey,.245,.132,coat);
        this.link(ex,ey,.245,x,y,.23,.104,skin);
        this.part(x,y,.23,.098,.123,.09,skin);
        continue;
      }
      if(gesture?.jack!==undefined){
        const angle=.18+2.66*jump;
        this.link(lean,hip+.512,shoulder,lean,hip+.512-.64*cos(angle),shoulder+side*.64*sin(angle),.114,coat);
        continue;
      }
      const raised=dog?side===-1:side===1 && umbrella;
      const phone=side===-1 && !gesture && !dog && !running && !chat && roll(seed,13)<.19;
      const wave=chat && side===1?Math.max(0,sin(breathe*.55)):0;
      const arm=running?.27:.166;
      const elbowX=lean-(moving?foot*arm*1.8:0)-.03;
      const elbowY=hip+.206+wave*.12;
      const reach=phone?.284:raised?.226:running?.291:.085+wave*.253;
      const wristX=elbowX+reach;
      const wristY=elbowY+(phone?.249:raised?.12:running?.015:-.265+wave*.461);
      const wristZ=shoulder+side*(.04+wave*.092);
      if(raised){handX=wristX;handY=wristY;handZ=wristZ;}
      if(close){
        this.link(lean,hip+.512,shoulder,elbowX,elbowY,shoulder,loose?.155:.132,coat,print+8);
        const long=loose || roll(seed,14)<.48;
        this.link(elbowX,elbowY,shoulder,wristX,wristY,wristZ,long?.119:.093,
          long?coat:skin,long?print+8:0);
        this.part(wristX,wristY,wristZ,.092,.114,.084,skin,.32);
        if(phone)this.part(wristX,wristY+.062,wristZ,.028,.145,.087,shoe,.43);
      }else this.link(lean,hip+.5,shoulder,wristX,wristY,wristZ,.113,coat);
      if(tote && side===1){
        const out=wristZ+.071;
        this.part(wristX,wristY-.304,out,.343,.31,.168,accent);
        if(close)for(const sign of [-1,1])
          this.link(wristX,wristY,wristZ,wristX+.11*sign,wristY-.18,out,.028,shoe);
      }
    }
    if(umbrella){
      this.link(handX,handY,handZ,0,2.03,0,.024,shoe);
      this.part(0,2.016,0,1.21,.208,1.21,pick(shirts,seed,18));
    }
    if(dog)this.dog(seed,phase*1.63,handX,handY,handZ,dog.ahead,dog.across,dog.rise);
  }

  terraces(plots:readonly Terrace[]){
    let visible=0;
    // Streaming can change tile insertion order. Prefer nearby roofs
    // and use the building ID to break distance ties.
    this.decks.length=0;
    const d2=(p:Terrace)=>(p.x-this.cx)**2+(p.z-this.cz)**2;
    for(const p of plots){
      if(d2(p)>280**2 || !Number.isFinite(p.x+p.z+p.y+p.u+p.v+p.seed+p.radius) ||
        p.radius<1.2 || roll(p.seed,34)<.60*this.night+.32*this.rain)continue;
      this.decks.push(p);
    }
    if(this.decks.length>22)this.decks.sort((a,b)=>d2(a)-d2(b)||a.seed-b.seed);
    for(const p of this.decks){
      if(visible>=44)break;
      const pair=roll(p.seed,32)<.78;
      visible+=pair?2:1;
      for(const sign of pair?[-1,1]:[-1]){
        const d=sign*(pair?.532:0);
        this.human({x:p.x+p.u*d,z:p.z+p.v*d,u:-sign*p.u,v:-sign*p.v},p.y,
          roll(p.seed,sign),0,0,pair);
      }
    }
  }
}
