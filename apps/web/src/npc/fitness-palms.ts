import { foldProfile } from "./fitness-hand-folds";
import * as T from "three";
import { adiposity } from "./fitness-physique";
import type { Profile } from "./roster";

// All measurements in this chart use the undeformed wrist frame. Joint
// coordinates and transverse widths come from the matching finger chart.
// The thumb's saddle joint turns its pad toward the other digits, so
// depth from the plane of the palm alone gives the wrong skin boundary.
const smooth=T.MathUtils.smoothstep;
const bell=(x:number)=>Math.exp(-x*x);
const heads=[
  [-26.28,104.04],[0,103.04],[19.53,97.25],[38.16,87.82],
] as const;
export function handFrame(x:number,y:number,z:number) {
  x=Math.abs(x)*1e3-480.22;
  y=y*1e3-1078.43;
  z=z*1e3-190.63;
  return [.42652*x-.50324*y+.75155*z,.50429*x-.55748*y-.65948*z,.75085*x+.66028*y+.016*z] as const;
}

export function handTone(p:Profile) {
  const fat=adiposity(p);
  return {fat,definition:(.12+.36*p.definition+.22*p.age/3)*(1-.75*fat)};
}

// The blending field is diffuse across the metacarpals but follows the
// narrower shaft of each finger. Avoid interpolating a categorical finger
// ID in the fragment shader, especially across the thumb's first web.
export function handContours(g:T.BufferGeometry) {
  const rest=g.getAttribute("headRest"),phalanx=g.getAttribute("phalange");
  const rolls=foldProfile();
  const mask=new T.BufferAttribute(new Float32Array(rest.count*4),4);
  const depth=new Float32Array(rest.count*3);
  for(let i=0;i<rest.count;i++) {
    const [u,y,z]=handFrame(rest.getX(i),rest.getY(i),rest.getZ(i));
    const t=phalanx.getX(i),w=phalanx.getY(i),h=phalanx.getZ(i),digit=phalanx.getW(i)%5;
    const thumb=digit===0;
    const taper=smooth(u,-14,19);
    const side=smooth(z+4+.045*u+.082*Math.max(0,-y),-10,8);
    const outside=smooth(h+(thumb ? .43 : digit===4 ? -.32 : .04),-1.05,1.05);
    const blend=thumb ? smooth(t,.21,1.07)*smooth(-y,24,47) : smooth(t,-.32,.49);
    const volar=1-T.MathUtils.lerp(side,outside,blend);
    // Keep the outer volume over flexing knuckles. Neighbouring
    // finger charts disagree at a web, so fade out the relief before it.
    const rigid=.875*smooth(h,-.08,.68)*smooth(t,-.456,.053)*smooth(u,18,44);
    const web=smooth(Math.abs(w),1.1,2)*(1-smooth(t,.22,.65));
    const outsideJoint=(1-web)*(1-smooth(t,2.22,2.43))*smooth(h,.02,.82)*smooth(t,-.28,-.02);
    const bulge=bell(t/.39)+bell((t-1)/.289)+bell((t-2)/.294);
    rolls.sample(u,y,z,t,w,digit,volar,blend);
    mask.setXYZW(i,smooth(u,-31,14)*volar,blend,rigid,.001*(1.18*bulge*outsideJoint+rolls.pressure));

    // Sculpt the broad forms on the surface. The fragment shader handles
    // the thinner veins, creases, and the transition to glabrous skin.
    const thenar=bell((u-43)/24)*bell((y+28+.26*(u-43))/16.7);
    const hypothenar=bell((u-41)/28)*bell((y-23)/14.6);
    const transverse=bell((u-81+.116*y)/12)*bell((y-1)/36);
    let tendons=0,knuckles=0;
    for(let j=0;j<heads.length;j++) {
      const [a,b]=heads[j]!;
      const path=T.MathUtils.lerp((j-1.36)*6,a,smooth(u,-15,b))+.81*Math.sin(.044*u+j);
      const distance=y-path;
      tendons+=(bell(distance/5.4)-.27*bell((distance+4.7)/3.05))*bell((u-57)/41);
      knuckles+=bell(distance/8.2)*bell((u-b)/9.5);
    }
    const midline=bell(y/15)*bell((u-46)/28);
    const dorsal=(1-volar)*taper;
    const palm=volar*taper*(1-blend);
    const distal=smooth(t,1.82,2.33)*bell((t-2.62)/.27)*blend;
    const pulpy=distal*volar*bell(w/1.06);
    depth[i*3]=dorsal*(.76*knuckles+.25*tendons)+palm*(.79*thenar+.57*hypothenar+
      .27*transverse-.45*midline)+.19*pulpy+rolls.depth;
    depth[i*3+1]=dorsal*(.51*tendons+.41*knuckles)+.72*thenar*palm;
    depth[i*3+2]=(.93*thenar+1.13*hypothenar+.68*transverse+.5*midline)*palm+.31*pulpy;
  }
  g.setAttribute("volar",mask);
  return ({fat,definition}:ReturnType<typeof handTone>)=>{
    const position=g.getAttribute("position"),normal=g.getAttribute("normal");
    for(let i=0;i<rest.count;i++) {
      const amount=.001*(depth[3*i]!+definition*depth[3*i+1]!+fat*depth[3*i+2]!);
      position.setXYZ(i,position.getX(i)+amount*normal.getX(i),
        position.getY(i)+amount*normal.getY(i),position.getZ(i)+amount*normal.getZ(i));
    }
    position.needsUpdate=true;
  };
}
