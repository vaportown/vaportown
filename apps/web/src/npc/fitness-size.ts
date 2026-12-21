import { MathUtils, Vector3, type BufferGeometry, type Skeleton } from "three";
import { patterns, type Pattern } from "./fitness-patterns";
import { actorScale } from "./fitness-physique";
import { bandAt, sections, torsoFaces } from "./fitness-sew";
import { fittedBottom, fittedTop } from "./fitness-underwear";
import type { Profile } from "./roster";

// The menu specifies changes in circumference in the displayed person's
// frame. Measure the result separately. A locked armhole or waistband
// and clearance over the body can limit how far a panel can travel.
const centimetres=[0,-4,-2,2,4,6,10,14];
const steps=centimetres.map(cm=>cm===0 ? "By cut" : (cm>0 ? "+" : "−")+Math.abs(cm)+" cm");
export const fitOptions={chestEase:steps,waistEase:steps,hipEase:steps};
export const neutralFit={chestEase:0,waistEase:0,hipEase:0};
const {lerp,smoothstep:smooth}=MathUtils;
// The imported tee and leggings overlap at the waist. Their UV
// islands, not a horizontal cut through both, distinguish the pieces.
export const teePanel=(y:number,v:number)=>y>1.18 || v<.431;

export function fitOption(k:keyof Profile,p:Profile) {
  if(!Object.hasOwn(fitOptions,k)) return true;
  if(p.surface) return false;
  const {complete}=patterns(p);
  const top=!fittedTop(p.top),bottom=complete || (p.bottom!==0 && !fittedBottom(p.bottom));
  if(k==="chestEase") return top;
  if(k==="hipEase") return bottom;
  return top || bottom;
}

export function fitKey(p:Profile) {
  return p.chestEase || p.waistEase || p.hipEase
    ? [p.chestEase,p.waistEase,p.hipEase,p.stature].join(",") : "";
}

function grade(p:Profile) {
  const [sx,,sz]=actorScale(p);
  const scale=.01/(Math.PI*(sx+sz));
  const chest=scale*centimetres[p.chestEase]!,waist=scale*centimetres[p.waistEase]!,hip=scale*centimetres[p.hipEase]!;
  return (y:number)=>{
    if(y>1.09) return lerp(waist,chest,smooth(y,1.14,1.247))*(1-smooth(y,1.331,1.427));
    return lerp(hip,waist,smooth(y,.954,1.034))*smooth(y,.628,.786);
  };
}

// Work on the finished, unworn panels. Subdivision, pleat, and dart
// vertices at one height receive the same radial allowance. Blending to
// zero at the sleeve head keeps an arm raise from opening the armhole.
export function gradeEase(g:BufferGeometry,body:BufferGeometry,skeleton:Skeleton,p:Profile,
    pattern?:Pattern,lower=false) {
  if(!fitKey(p) || p.surface) return false;
  const legacy=!pattern;
  const pair=patterns(p);
  const top=legacy ? !pair.top && !fittedTop(p.top) : !lower;
  const bottom=legacy ? !pair.complete && !pair.bottom && p.bottom!==0 && !fittedBottom(p.bottom) : lower || pair.complete;
  if(!top && !bottom) return false;
  const hip=fitOption("hipEase",p) ? p.hipEase : 0;
  const chest=fitOption("chestEase",p) ? p.chestEase : 0;
  const delta=grade({...p,hipEase:hip,chestEase:chest});
  const pos=g.getAttribute("position"),joint=g.getAttribute("skinIndex"),mass=g.getAttribute("skinWeight");
  const uv=legacy ? g.getAttribute("uv") : undefined;
  const arm=skeleton.bones.map(b=>/Arm$|Hand/.test(b.name));
  const room=[hip,chest,p.waistEase].some(i=>centimetres[i]!<0)
    ? bandAt(sections(body.getAttribute("position"),torsoFaces(body,skeleton,.591,1.495),.617,1.445,.008,0,.025))
    : undefined;
  const point=new Vector3();
  let changed=false;
  for(let i=0;i<pos.count;i++) {
    point.fromBufferAttribute(pos,i);
    const {x,y,z}=point;
    if(y<=.628 || y>=1.427) continue;
    if(uv && !(teePanel(y,uv.getY(i)) ? top : bottom)) continue;
    let travel=delta(y);
    if(travel===0) continue;
    const r=Math.hypot(x,z-.025);
    if(r<.05) continue;
    let load=0;
    for(let k=0;k<4;k++) if(arm[joint.getComponent(i,k)]) load+=mass.getComponent(i,k);
    const anchor=1-smooth(load,.027,.477);
    if(anchor<=0) continue;
    const inner=travel<0 && room ? room(point) : undefined;
    if(inner) {
      const surplus=Math.max(0,-inner.offset-.003);
      travel=Math.max(travel,-surplus);
    }
    travel*=anchor*smooth(r,.05,.102);
    if(Math.abs(travel)<1.e-8) continue;
    pos.setXYZ(i,x+travel*x/r,y,z+travel*(z-.025)/r);
    changed=true;
  }
  if(changed) pos.needsUpdate=true;
  return changed;
}
