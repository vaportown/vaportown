import { MathUtils, Vector3 } from "three";
import { bootCut, raisedCut, sandalCut } from "./fitness-footwear";
import type { Profile } from "./roster";

const {smoothstep:smooth,lerp,clamp}=MathUtils;
const {sin,cos,PI,sqrt}=Math;

// A wrap follows the outside of a close-fitting legging. Grade only
// the shin laces: the exposed ankle and sole must not change height.
export function wrapAllowance(p:Profile) {
  if(p.footwear!==39) return 0;
  const leg=p.bottom<=1 ? 4.8+.6*p.sex+[0,-.649,1.29,2.73][p.ease??0]! : 0;
  return leg+.479*Math.max(0,(p.frame??1)-1)+.321*(p.adiposity??0);
}

// The last is drawn in millimetres on the registered foot. Positive x
// points outwards, z towards the toe, y upwards. Grade the same last
// about the ball to match each rig rather than scaling the ankle height.
export function shoeLast(p:Profile) {
  const id=p.footwear;
  const open=sandalCut(id),raised=raisedCut(id),boot=bootCut(id);
  const flat=id===33 || id===34;
  const formal=id===19 || id===20 || id===21 || id===22 || id===35;
  const canvas=id===14 || id===15;
  const sport=id>=12 && id<=18 || id===36;
  const pointed=id===28 || id===30 || id===33 || id===38;
  const heel=(raised ? [0,35,55,75,95][p.heelHeight] || (id===39 ? 55 : [55,95,75,75,55][id-27]!) : 0);
  const soleStyle=raised ? 0 : p.soleStyle;
  const plate=raised ? id===29 ? 19 : 6 : flat ? 8 : id===11 ? 13 :
    id===12 ? 31 : id===17 ? 15 : id===24 ? 26 : id===23 || id===25 ? 29 :
    id===8 ? 25 : id===9 ? 21 : id===7 || id===10 ? 17 :
    canvas ? 21 : formal ? 17 : boot ? 22 : 24;
  const rise=raised ? heel : soleStyle===1 ? Math.max(7,plate*.632) :
    soleStyle===2 ? Math.max(34,plate+17) : soleStyle===3 ? Math.max(25,plate+6) : plate;
  const drop=raised ? heel-plate : 0;
  const shaft=({15:154,23:188,24:240,25:170,26:315,35:187,37:382,38:328} as Record<number,number>)[id]??0;
  const toe=pointed ? 245 : flat ? 220 : raised ? 225 : id===8 ? 234 : open ? 222 : formal ? 238 : 231;
  const back=open ? -41 : boot ? -53 : flat || raised ? -42 : -49;
  const bulk=open ? id===8 ? 8 : 0 : id===24 || id===25 ? 9 : sport || boot ? 6 : flat || raised ? -1 : 2;
  const skirt=sport || boot ? 2.2 : 1.2;

  // Measured at the heel, waist, metatarsal heads and toes. The medial
  // wall tapers later than the little toe and keeps its own arch.
  function width(z:number) {
    const heel=1-smooth(z,-4,57),front=smooth(z,49,132);
    const waist=40+heel+13*front;
    const head=clamp((z-158)/(toe-158),0,1);
    const tail=clamp((10-z)/(10-back),0,1);
    const round=sqrt(Math.max(0,(1-head*head)*(1-tail*tail)));
    const point=pointed ? 1-.527*smooth(z,156,toe) : 1;
    const taper=flat || raised ? 1-.094*smooth(z,126,201) : 1;
    return (waist+bulk)*round*point*taper;
  }
  function mid(z:number) {
    return 5.2+1.97*smooth(z,9,57)-5.44*smooth(z,68,149)-
      (pointed ? 7 : open ? 18 : 12)*smooth(z,152,toe);
  }
  function edge(s:number,inset=0) {
    const a=s*2*PI;
    const z=lerp(back+inset,toe-inset,.5+.5*cos(a));
    const x=mid(z)+Math.sign(sin(a))*width(lerp(back,toe,.5+.5*cos(a)))*(1-inset/46);
    return new Vector3(x,0,z);
  }
  // Footbed rolls up at the tip and tucks up under the medial arch.
  function rocker(z:number) {
    return (id===12 ? 13.5 : open ? 3.1 : raised ? 4.6 : 7.3)*smooth(z,166,toe)+
      (sport ? 4.1 : 1.6)*(1-smooth(z,back,-8));
  }
  function bed(x:number,z:number) {
    const inner=1-smooth(x,-33,12),arch=sin(PI*smooth(z,6,127));
    return rocker(z)+(.7+inner*(open ? 6.6 : 4.7))*arch*arch;
  }
  function bottom(z:number) {
    const arch=sin(PI*smooth(z,29,128));
    return -rise+rocker(z)+arch*arch*(id===38 ? .623*rise : id===37 ? .453*rise : formal ? 7 : open ? 2 : sport ? 1.74 : 4.5);
  }
  function grade(v:Vector3) {
    if(!p.sex) return v;
    const w=1-smooth(v.y,36,121);
    v.x=v.x*(1+.066*w)+.67*w;
    v.z+=(v.z-139)*.078*w+4.4*(1-w);
    v.y+=2.91*smooth(v.y,8,54)*(1-smooth(v.y,74,139));
    return v;
  }
  // Values below 10 mm select exposed skin on a pitched last.
  // The remaining values are the actual upper coverage in metres.
  const mask=open ? raised ? .0001 : 0 : raised || flat ? .005 : boot ? (shaft-(id===37 ? 32 : id===38 ? 37 : 24))*.001 : .056;
  return {id,sex:p.sex,wrap:wrapAllowance(p),boot,open,raised,flat,formal,canvas,sport,pointed,soleStyle,plate,rise,drop,
    shaft,toe,back,bulk,skirt,width,mid,edge,rocker,bed,bottom,grade,mask};
}

export type ShoeLast=ReturnType<typeof shoeLast>;

// Pitch the arch while the forefoot stays parallel to the ground.
// The bend and the heel-to-ball shortening are shared by the shoe,
// exposed skin and nail plates. Blend out along the ankle seam.
export function seatFoot(v:Vector3,drop:number,flex=1) {
  if(!drop) return v;
  const h=v.y,z=v.z;
  const below=1-smooth(h,57,111);
  const t=clamp((z-2)/144,0,1);
  const curve=t*t*(3-2*t),slope=6*t*(1-t)*drop/144;
  const ratio=drop/90;
  v.y-=drop*curve*below*flex;
  v.z+=below*(-26*ratio*ratio*curve+Math.max(h,0)*slope*.462
    -9*ratio*(1-smooth(z,-19,13))*(1-smooth(h,18,53)));
  return v;
}
