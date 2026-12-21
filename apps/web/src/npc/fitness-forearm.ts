import { MathUtils } from "three";
import { adiposity, strengths } from "./fitness-physique";
import type { Profile } from "./roster";

// Shared axes in the left forearm's bind frame. Reflect across the
// sagittal plane for the other arm. Radial points toward the thumb.
export const along=[.510921,-.516812,.686925] as const;
export const side=[-.741639,-.669062,.048245] as const;
export const radial=[-.434662,.534100,.725126] as const;

const smooth=MathUtils.smoothstep;
const hill=(x:number)=>Math.exp(-x*x);
export function forearmStation(x:number,y:number,z:number) {
  return along[0]*(Math.abs(x)-.48022)+along[1]*(y-1.07843)+along[2]*(z-.19063);
}

// Keep the entire carpus in the hand patch. Its transition to the
// coarser mesh lies on the straighter shaft above the crease.
export function atWrist(x:number,y:number,z:number) {
  return Math.abs(x)>.334 && y<1.24 && z>.035 && forearmStation(x,y,z)>-.063;
}

// The two ridges of the distal forearm reach different stations. The
// radial styloid extends farther toward the hand. Leave a hollow behind
// it on the thumb side and a broader dorsal prominence over the ulna.
// Compare distal radius landmarks in PMCID PMC4849245. The surface
// offsets are estimates for this rig, in millimetres.
export function wristProfile(p:Profile) {
  const fat=adiposity(p),power=strengths(p).forearms;
  const relief=(1-.73*fat)*(.81+.19*p.definition);
  const width=(1.09+.37*p.sex+.24*(p.frame-1)+.16*(p.build-1))*(1-.62*fat);
  const depth=(.44+.43*p.sex+.15*(p.frame-1))*(1-.71*fat);
  const out:[number,number,number]=[0,0,0];
  return (x:number,y:number,z:number)=>{
    const u=forearmStation(x,y,z)*1000;
    if(u<=-112 || u>=34) return;
    const a=Math.abs(x)*1000-480.22,b=y*1000-1078.43,c=z*1000-190.63;
    const offset=smooth(u,-84,-4)*p.sex;
    const r=a*radial[0]+b*radial[1]+c*radial[2]-4.8*offset;
    const d=-a*side[0]-b*side[1]-c*side[2]-4.1*offset;
    const length=Math.max(.01,Math.hypot(r,d)),R=r/length,D=d/length;
    const fade=smooth(u,-112,-47)*(1-smooth(u,4,34));
    const rim=hill((u+16)/49);
    const ulna=hill((u+18)/11)*hill((D-.43)/.4)*smooth(-R,.17,.84);
    const radius=hill((u+6)/13)*hill((D-.08)/.43)*smooth(R,.2,.86);
    const dorsal=smooth(D,.35,.89);
    const tubercle=hill((u+13)/10)*hill((r-5.7)/6);
    const extensor=hill((r-4+.093*(u+8))/5.4)-.34*hill((r+1.8+.093*(u+8))/3.7);
    const tendon=(.27+.41*power)*extensor*hill((u+20)/49);
    const hollow=hill((u-12)/9)*hill((D-.43)/.23)*smooth(R,.36,.72);
    const arch=relief*(1.75*ulna+1.23*radius-.82*hollow+dorsal*(.92*tubercle+tendon));
    const sideShift=R*fade*(width*(.78+.22*rim)+arch)*.001;
    const dorsalShift=D*fade*(depth*rim+arch)*.001;
    out[0]=x+Math.sign(x)*(sideShift*radial[0]-dorsalShift*side[0]);
    out[1]=y+sideShift*radial[1]-dorsalShift*side[1];
    out[2]=z+sideShift*radial[2]-dorsalShift*side[2];
    return out;
  };
}
