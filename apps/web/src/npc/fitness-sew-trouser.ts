import { denimBelt } from "./fitness-fabric-denim";
import type { Hem } from "./fitness-sew-turnup";
import { BufferAttribute, MathUtils, type BufferGeometry } from "three";
import { sections, type Section } from "./fitness-sew";
import { fabrics } from "./fitness-motion";

const {clamp,smoothstep:smooth,lerp}=MathUtils;
const first=.142,last=.792,step=.024;
function fall(guide:Section,straight:boolean,ease:number,stiffness:number) {
  const shape=guide.map(b=>{
    let width=0;
    for(let j=0;j<96;j++) width=Math.max(width,b.radii[j]!*Math.abs(Math.sin(Math.PI*j/48)));
    const front=b.radii[0]!,rear=b.radii[48]!;
    return {width,depth:.5*(front+rear),x:Math.abs(b.center),z:b.origin,h:b.height,dx:0,dz:0};
  });
  if(shape.length<15) return;
  const knees=shape.filter(q=>q.h>.398 && q.h<.531);
  const radius=knees.reduce((s,q)=>s+q.width,0)/knees.length;
  if(!Number.isFinite(radius)) return;
  const taper=straight ? .085 : .164;
  for(const row of shape) {
    // The widest points of the calf and the knee support the crease.
    // Bridge hollows down the shin while keeping thigh fullness
    // out of the estimate of the fall below the knee.
    const leg=1-smooth(row.h,.456,.593);
    const ideal=radius*(1-taper*(1-smooth(row.h,.139,.489)));
    let x=Math.max(row.width,ideal),z=Math.max(row.depth,1.139*ideal);
    for(const other of shape) {
      if(other.h>.539) continue;
      const u=other.h-row.h,change=Math.abs(u);
      const bending=change*(leg*.057+(1-leg)*.176)+(1.19-.41*stiffness)*u*u;
      x=Math.max(x,other.width-bending);
      z=Math.max(z,other.depth-1.15*bending);
    }
    const side=(straight ? .0059 : .0047)*ease;
    const drop=1-smooth(row.h,.438,.627);
    row.dx=(clamp(x-row.width,0,.018)+side)*drop;
    row.dz=(clamp(z-row.depth,0,.019)+.37*side)*drop;
  }
  const list=shape;
  const keys=["x","z","width","depth","dx","dz"] as const;
  for(let pass=0;pass<2;pass++) {
    const before=list.map(q=>({...q}));
    for(let j=0;j<list.length;j++) for(const key of keys) {
      const a=before[Math.max(0,j-1)]!,m=before[j]!,b=before[Math.min(list.length-1,j+1)]!;
      list[j]![key]=.52*m[key]+.24*(a[key]+b[key]);
    }
  }
  return list;
}

// Fit the trouser leg in the bind pose. Subsequent drape runs on the
// altered measurements, including the expansion over the instep.
export function pressLegs(g:BufferGeometry,straight:boolean,fit:number,textile:number,turn:Hem) {
  const p=g.getAttribute("position"),ix=g.index!.array;
  const value=fabrics[textile]!;
  const stiffness=1/(1+value.flex);
  const ease=[1,.55,1.31,1.56][fit]!;
  const guides=[-1,1].map(side=>fall(sections(p,ix,first,last,step,side),straight,ease,stiffness));
  if(!guides[0] || !guides[1]) return;
  const planes=new Float32Array(2*p.count);
  for(let i=0;i<p.count;i++) {
    const h=p.getY(i);
    if(h>.8) continue;
    const x=p.getX(i),z=p.getZ(i),s=x<0 ? -1 : 1;
    const guide=guides[Number(x>0)]!;
    const t=clamp((h-guide[0]!.h)*(guide.length-1)/(guide[guide.length-1]!.h-guide[0]!.h),0,guide.length-1.00001);
    const k=Math.floor(t),a=guide[k]!,b=guide[k+1]!,u=t-k;
    const cx=lerp(a.x,b.x,u),cz=lerp(a.z,b.z,u);
    const r=lerp(a.width,b.width,u),d=lerp(a.depth,b.depth,u);
    const px=s*x-cx,pz=z-cz;
    const seam=px/Math.max(.025,r),depth=pz/Math.max(.03,d);
    const hold=smooth(s*x,.008,.041);
    const give=hold*seam*lerp(a.dx,b.dx,u);
    const line=1/(1+(px/.021)**2);
    const press=(straight ? .0045 : .0067)*(.6+.67*stiffness)
      *(1-smooth(h,.514,.654))*smooth(h,.098,.226)*(.8+.2*smooth(depth,-.9,.9));
    const out=hold*depth*(lerp(a.dz,b.dz,u)+press*line);
    p.setXYZ(i,x+s*give,h,z+out);
    planes[i*2]=cx;
    planes[i*2+1]=cz;
  }
  return ()=>{
    const original=g.getAttribute("panelCut");
    const chart=new BufferAttribute(new Float32Array(p.count*4),4);
    for(let i=0;i<p.count;i++) chart.setXYZW(i,original.getX(i),original.getY(i),
      .18+Math.abs(p.getX(i))-planes[i*2]!,.91+p.getZ(i)-planes[i*2+1]!);
    turn?.mark(chart);
    g.setAttribute("panelCut",chart);
  };
}

// Keep the ironed ridge on the line measured through the shin. The
// outseam and inseam follow the perpendicular cut, including the turn
// above the shoe. Both remain fixed in cloth space when the knee folds.
export const pressFinish=`
  if(tailoring.z<-.18 && tailoring.z>-.49) {
    float lining=1.-smoothstep(.33,.79,materialPanel.w);
    coatShade*=gl_FrontFacing ? 1.-.72*lining : .16;
    float x=materialPanel.z-.18;
    float z=materialPanel.w-.91;
    float creaseAA=min(.006,.51*fwidth(x))+.00006;
    float seamAA=min(.005,.55*fwidth(z))+.00006;
    float extent=1.-smoothstep(.651,.779,clothRest.y);

    float knee=1.-smoothstep(.024,.125,abs(clothRest.y-.505));
    float iron=tailoring.z<-.3 ? .69 : 1.;
    float press=iron*extent*(1.-.62*knee);
    float knife=1.-smoothstep(.00038,.00167+creaseAA,abs(x));
    float crest=1.-smoothstep(.00009,.011+creaseAA,abs(x));
    float lip=1.-smoothstep(.00112,.0044+creaseAA,abs(x-.0027));
    float channel=1.-smoothstep(.00029,.00154+seamAA,abs(z));
    float join=1.-smoothstep(.00084,.0037+seamAA,abs(z+.0029));
    float thread=1.-smoothstep(.00012,.00071+seamAA,abs(z-.00255));
    float cycle=clothRest.y*306.;
    thread*=min(1.,.0013/seamAA)*(.61+.39*cos(6.283*cycle)*(1.-smoothstep(.18,.57,fwidth(cycle))));
    float bend=153.*clothRest.y+13.*z+24.*x+.71*sin(93.*clothRest.y);
    float broken=smoothstep(.112,.156,clothRest.y)*(1.-smoothstep(.178,.29,clothRest.y));
    float heelBreak=broken*(.6+.4*sin(15.*z+.06*bend));
    wrinkle+=press*(.00051*knife+.00155*crest)+extent*(.00059*join-.00065*channel+.00016*thread);
    wrinkle+=heelBreak*(.00158*sin(bend)+.00047*cos(1.66*bend));
    diffuseColor.rgb*=1.+press*(.068*lip+.033*knife)+extent*(.062*join-.232*channel+.11*thread)
      +.068*heelBreak*sin(bend+.73);
  }
  if(tailoring.z<-.05 && tailoring.z>-.49) {
    // Use the measured drop from the shaped waistband. The facing
    // turns in at the rim, with topstitching above and below the tape.
    float waist=materialPanel.w-.94;
    float body=smoothstep(.814,.88,clothRest.y);
    float widthAA=.000052+min(.006,.6*fwidth(waist));
    float sill=waist-.035;
    ${denimBelt}
    float facing=1.-smoothstep(-widthAA,widthAA,sill);
    float edgeAA=.00017+widthAA;
    float inset=1.-smoothstep(.00052,.00164+widthAA,abs(sill));
    float circ=atan(clothRest.x,clothRest.z-.025);
    float arc=length(clothRest.xz-vec2(0.,.025))*circ;
    float pattern=arc*306.;
    float rhythm=.66+.34*cos(6.283*pattern)*(1.-smoothstep(.17,.61,fwidth(pattern)));
    float seam=min(abs(waist-.0028),abs(sill+.0031));
    float threadPress=(1.-smoothstep(.00015,.00042+widthAA,seam))*min(1.,.00068/edgeAA)*rhythm;
    float lowerRoll=1.-smoothstep(.0003,.0035+widthAA,abs(sill+.0028));
    float crown=1.-smoothstep(.0005,.003+widthAA,abs(waist-.0017));
    // Curve the fly under the overlap and lock the end with a tack.
    float pocketAA=.00007+min(.006,.54*fwidth(clothRest.x));
    float apron=1.-smoothstep(.111,.138,waist);
    float fly=clothRest.x+.005;
    float turn=.028*(1.-smoothstep(.095,.133,waist));
    float welt=1.-smoothstep(.00064,.0037+pocketAA,abs(fly));
    float fold=1.-smoothstep(.0002,.0028+pocketAA,abs(fly-.0028));
    float flyGuard=smoothstep(.034,.038,waist);
    float hook=1.-smoothstep(.0002,.00055+pocketAA,abs(fly+turn));
    hook*=min(1.,.00083/pocketAA)*flyGuard;
    float bar=(1.-smoothstep(.0013,.0029+widthAA,abs(waist-.129)))*
      (1.-smoothstep(.003,.006+pocketAA,abs(fly+.002)));
    float fasten=smoothstep(.049,.096,clothRest.z)*apron;
    float layer=body*facing;
    foldHold*=1.-.77*layer;
    wrinkle=wrinkle*(1.-.74*layer)+body*(.00061*lowerRoll-.00081*inset+.00041*crown+.00016*threadPress);
    wrinkle+=body*fasten*(.00087*fold-.00062*welt-.00026*hook+.00022*bar);
    diffuseColor.rgb*=1.+body*(-.123*facing-.32*inset+.13*lowerRoll+.12*crown+.245*threadPress
      +fasten*(-.224*welt+.116*fold-.166*hook+.146*bar));
    if(materialPanel.z<0.) coatShade*=1.-.82*smoothstep(.0007,.0032,-materialPanel.z);
  }
`;
