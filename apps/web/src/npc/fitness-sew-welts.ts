import { MathUtils, Vector4, type BufferGeometry } from "three";
import { sections } from "./fitness-sew";

const {smoothstep:smooth,lerp,clamp}=MathUtils;
const origin=.027;
const grades=new WeakMap<BufferGeometry,Vector4[]>();

export function weltGrade(g:BufferGeometry) {
  return grades.get(g);
}

// Locate each end of the opening by length on the front arc at
// pocket height. The halves cover different angles around the hip.
function frame(band:ReturnType<typeof sections>[number],side:number,chest:boolean,jet?:{angle:number;height:number}) {
  const line=band.length;
  const end=line.length-1;
  const span=(j:number)=>side>0 ? line[j]! : band.girth-line[end-j]!;
  const quarter=span(end/4);
  const half=chest ? .048 : .069;
  let middle=chest ? clamp(quarter*.459,.112,.157) : clamp(quarter*.601,.144,.224);
  if(jet) {
    const t=jet.angle*end/(2*Math.PI),j=Math.floor(t);
    middle=lerp(span(j),span(j+1),t-j);
  }
  const theta=(s:number)=>{
    let j=1;
    while(j<end && span(j)<s) j++;
    const f=clamp((s-span(j-1))/Math.max(1e-8,span(j)-span(j-1)),0,1);
    return 2*Math.PI*(j-1+f)/end;
  };
  const mid=theta(middle);
  const inward=half/Math.max(.06,mid-theta(middle-half));
  const outward=half/Math.max(.06,theta(middle+half)-mid);
  return new Vector4(mid,inward,outward,jet ? (chest ? 1 : -1)*jet.height : band.height);
}

// The dinner pattern carries its own two waist jets, breast welt and
// pocket square. Measure those sewn pieces in their common atlas strip.
// The negative waist heights distinguish them from added pocket flaps.
function sewnJets(g:BufferGeometry) {
  const p=g.getAttribute("position"),uv=g.getAttribute("uv"),cut=g.getAttribute("panelCut");
  const jets=Array.from({length:3},()=>({lo:Infinity,hi:-Infinity,bottom:Infinity,top:-Infinity}));
  for(let i=0;i<p.count;i++) {
    if(cut.getW(i)!==2) continue;
    const u=4*uv.getX(i)-3,v=3*uv.getY(i);
    if(u<.17 || u>.31 || v<.378 || v>.43) continue;
    const x=p.getX(i),y=p.getY(i),a=Math.atan2(Math.abs(x),p.getZ(i)-origin);
    const jet=jets[y>1.16 ? 2 : Number(x>0)]!;
    jet.lo=Math.min(jet.lo,a);
    jet.hi=Math.max(jet.hi,a);
    jet.bottom=Math.min(jet.bottom,y);
    jet.top=Math.max(jet.top,y);
  }
  if(jets.some(jet=>jet.hi-jet.lo<.08)) return;
  return jets.map(({lo,hi,bottom,top})=>({angle:(lo+hi)/2,height:(bottom+top)/2}));
}

function weltPoint(f:Vector4,x:number,y:number,z:number,chest:boolean) {
  const a=Math.atan2(Math.abs(x),z-origin)-f.x;
  const course=a*lerp(f.y,f.z,smooth(a,-.078,.078));
  const height=y-Math.abs(f.w)+(chest ? -.147 : .074)*course;
  return {course,height};
}

// Raise the cloth across the few millimetres occupied by the two plies.
// The pressed edge, seam shadow and topstitch belong to the same cut.
export function placeWelts(g:BufferGeometry,dinner:boolean) {
  const jets=dinner ? sewnJets(g) : undefined;
  if(dinner && !jets) return;
  const p=g.getAttribute("position"),cut=g.getAttribute("panelCut"),ix=g.index!.array;
  const shell:number[]=[];
  for(let k=0;k<ix.length;k+=3) if(Math.round(cut.getW(ix[k]!))===2)
    shell.push(ix[k]!,ix[k+1]!,ix[k+2]!);
  const lower=jets ? (jets[0]!.height+jets[1]!.height)*.5 : 1.002;
  const levels=sections(p,shell,lower,jets?.[2]!.height??1.288,.32,0,origin);
  if(levels.length!==2) return;
  const rows=[frame(levels[0]!,-1,false,jets?.[0]),frame(levels[0]!,1,false,jets?.[1]),
    frame(levels[1]!,1,true,jets?.[2])];
  grades.set(g,rows);
  if(dinner) return;
  for(let i=0;i<p.count;i++) {
    if(Math.round(cut.getW(i))!==2 || cut.getZ(i)<.0001) continue;
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const chest=y>1.16;
    if(chest ? x<.034 || y<1.235 || y>1.339 : y<.906 || y>1.05) continue;
    const r=Math.sqrt(x*x+(z-origin)**2);
    if(r<.043) continue;
    const {course,height}=weltPoint(rows[chest ? 2 : Number(x>0)]!,x,y,z,chest);
    const run=1-smooth(Math.abs(course),chest ? .032 : .051,chest ? .057 : .078);
    const turn=chest ? .00158*(1-smooth(Math.abs(height),.004,.024))
      : .0028*smooth(height,-.061,-.038)*(1-smooth(height,-.004,.013));
    const offset=run*turn*smooth(cut.getZ(i),.0001,.017);
    if(offset) p.setXYZ(i,x*(1+offset/r),y,z+(z-origin)*offset/r);
  }
}

export const weltFinish=`
    if(piece==2. && weltFrame[0].w>0.) {
      bool upper=clothRest.y>1.16;
      vec4 frame=upper ? weltFrame[2] : clothRest.x>0. ? weltFrame[1] : weltFrame[0];
      float t=atan(abs(clothRest.x),clothRest.z-.027)-frame.x;
      float s=t*mix(frame.y,frame.z,smoothstep(-.078,.078,t));
      float h=clothRest.y-abs(frame.w)+(upper ? -.147 : .074)*s;
      float hemline=upper ? -.0094 : -.048;
      float top=upper ? .0073 : -.00065;
      float radius=upper ? .00165 : .008;
      float halfSpan=upper ? .048 : .069;
      vec2 box=vec2(abs(s)-halfSpan,max(hemline-h,h-top))+radius;
      float cut=length(max(box,0.))+min(max(box.x,box.y),0.)-radius;
      float blur=min(.0048,.48*(fwidth(s)+fwidth(h)))+.00008;
      float allowance=min(.004,.61*fwidth(h))+.00018;
      float faceWeight=upper ? smoothstep(.012,.041,clothRest.x) : 1.;
      float opening=1.-smoothstep(halfSpan-.002,halfSpan+blur,abs(s));
      float under=1.-smoothstep(.0008,.0078+blur,abs(cut-.0023));
      float seam=1.-smoothstep(.0004,.0012+blur,abs(cut));
      float cover=1.-smoothstep(-blur,blur,cut);
      float lip=1.-smoothstep(.00038,.0016+blur,abs(cut+.00165));
      float phase=319.*(s+.61*h);
      float needle=(.74+.26*cos(6.283*phase)*(1.-smoothstep(.14,.54,fwidth(phase))))
        *(1.-smoothstep(.00012,.00041+blur,abs(cut+.0038)))*min(1.,.0011/blur);
      float mouth=abs(h-(top+.00165));
      float slot=opening*(1.-smoothstep(.00054,.00156+allowance,mouth));
      float bar=(1.-smoothstep(.00049,.00128+blur,abs(abs(s)-halfSpan)))
        *(1.-smoothstep(.00194,.0049+allowance,mouth));
      float edgeShadow=under*(1.-cover)*(.094+.29*(1.-smoothstep(hemline-.001,hemline+.012,h)));
      float line=.21*seam+.54*slot+.32*bar;
      diffuseColor.rgb*=1.+faceWeight*(.075*cover+.096*lip+.095*needle-edgeShadow-line);
      wrinkle+=faceWeight*(.00092*cover-.00059*seam+.00031*lip+.00012*needle-.00084*slot-.00023*bar);
    }
`;
