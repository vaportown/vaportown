import { bridgeKnit } from "./fitness-sew-knit";
import { limitPress } from "./fitness-sew-press";

import { BufferAttribute, MathUtils, Vector3, type BufferGeometry } from "three";
import { panelContact } from "./fitness-sew-surface";

// Material coordinates on the separate piqué cuts. The collar is folded
// back onto itself, so the two lips must keep their own distance to the
// rim even where the fold brings them close together in space.
const front=0,back=.25,sleeve=.5,hem=.75,collar=1;
const poloButton=1.25;
const smooth=MathUtils.smoothstep;

// Recover the actual curved opening, including the reverse side of the
// sleeve. An atlas U line misses the posterior edge by over 4 cm. Work
// in the fitted cut so the 19 mm rib follows a short or broad sleeve.
function poloRims(g:BufferGeometry,weld:number[],sleeveEnd:(i:number)=>boolean) {
  const p=g.getAttribute("position"),faces=g.index!.array;
  const edges=new Map<number,[number,number]>();
  const rim=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++) if(sleeveEnd(i)) rim[i]=1;
  for(let k=0;k<faces.length;k++) {
    const i=faces[k]!,j=faces[k%3===2 ? k-2 : k+1]!;
    if(!rim[i] || !rim[j]) continue;
    const a=weld[i]!,b=weld[j]!;
    const key=Math.min(a,b)*p.count+Math.max(a,b);
    if(edges.has(key)) edges.delete(key);
    else edges.set(key,[a,b]);
  }
  const seams:number[][]=[[],[]];
  for(const [a,b] of edges.values()) {
    const x=p.getX(a),y=p.getY(a),z=p.getZ(a);
    const u=p.getX(b)-x,v=p.getY(b)-y,w=p.getZ(b)-z;
    const length=u*u+v*v+w*w;
    if(length>1e-12) seams[Number(x>0)]!.push(x,y,z,u,v,w,1/length);
  }
  return (i:number)=>{
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const spans=seams[Number(x>0)]!;
    let nearest=.034**2;
    for(let k=0;k<spans.length;k+=7) {
      const dx=x-spans[k]!,dy=y-spans[k+1]!,dz=z-spans[k+2]!;
      const u=spans[k+3]!,v=spans[k+4]!,w=spans[k+5]!;
      const t=MathUtils.clamp((dx*u+dy*v+dz*w)*spans[k+6]!,0,1);
      nearest=Math.min(nearest,(dx-t*u)**2+(dy-t*v)**2+(dz-t*w)**2);
    }
    return Math.sqrt(nearest);
  };
}

export function poloChart(g:BufferGeometry,island:Uint32Array,weld:number[],ease:number) {
  const p=g.getAttribute("position"),uv=g.getAttribute("uv"),chart=g.getAttribute("panelCut");
  const out=new BufferAttribute(new Float32Array(4*p.count),4);
  const pieces:{low:Vector3;high:Vector3;u:number;kind:number}[]=[];
  const v=new Vector3();
  for(let i=0;i<p.count;i++) {
    const cut=pieces[island[i]!]??={
      low:new Vector3(Infinity,Infinity,Infinity),high:new Vector3(-Infinity,-Infinity,-Infinity),
      u:0,kind:front,
    };
    v.fromBufferAttribute(p,i);
    cut.low.min(v);
    cut.high.max(v);
    cut.u=Math.max(cut.u,uv.getX(i));
  }
  for(const cut of pieces) {
    const {low:a,high:b}=cut;
    if(a.y>1.28 && b.x<.057 && a.x>-.057 && b.y-a.y<.05) cut.kind=poloButton;
    else if(b.y<1.062) cut.kind=hem;
    else if(a.y>1.319) cut.kind=collar;
    else if(a.x>.06 || b.x<-.06) cut.kind=sleeve;
    else if(a.z+b.z<0) cut.kind=back;
  }
  const at=(i:number)=>pieces[island[i]!]!;
  const rim=poloRims(g,weld,i=>at(i).kind===sleeve && uv.getX(i)>at(i).u-.012);
  let low=Infinity,high=-Infinity;
  for(let i=0;i<p.count;i++) {
    const cut=at(i);
    let edge=chart.getZ(i);
    if(cut.kind===poloButton) {
      low=Math.min(low,p.getY(i));
      high=Math.max(high,p.getY(i));
    } else if(cut.kind===sleeve) {
      edge=rim(i);
    }
    out.setXYZW(i,chart.getX(i),chart.getY(i),edge,cut.kind);
  }
  g.setAttribute("panelCut",out);

  // Press the double layer into a shallow, level overlap. Grade the
  // placket length from the source fasteners and fade its displacement
  // before the open neck and the side seams.
  if(!(low<high)) return;
  bridgeKnit(g,weld,i=>at(i).kind===front,ease);
  const face=panelContact(g,p,1.225,1.54,.086,i=>at(i).kind===front);
  const z=new Vector3(0,0,1);
  const lateral=new Float64Array(p.count),lift=lateral.slice(),room=lateral.slice();
  for(let i=0;i<p.count;i++) {
    if(at(i).kind!==front || weld[i]!==i) continue;
    const x=p.getX(i)-.01,y=p.getY(i);
    if(Math.abs(x)>.064 || y<low-.047 || y>high+.021) continue;
    const gate=smooth(y,low-.047,low-.018)*(1-smooth(y,high-.002,high+.021));
    room[i]=.006;
    lateral[i]=-.006*gate*(1-smooth(Math.abs(x),.015,.064));
    if(Math.abs(x)>.024) continue;
    const a=face(v.set(-.015,y,.193),z),b=face(v.set(.035,y,.193),z);
    if(!a || !b) continue;
    const seam=1-smooth(Math.abs(x),.011,.016);
    const depth=MathUtils.lerp(a.point.z,b.point.z,(x+.025)*20)+.00235*seam;
    const delta=MathUtils.clamp(depth-p.getZ(i),-.0025,.0032);
    lift[i]=gate*delta*(1-smooth(Math.abs(x),.013,.024));
  }
  limitPress(g,weld,room,.31,lateral,lift);
  const rest=g.getAttribute("cutPosition"),warp=g.getAttribute("warp");
  for(let i=0;i<p.count;i++) {
    const j=weld[i]!;
    if(room[j]) {
      p.setX(i,p.getX(i)+lateral[j]!);
      p.setZ(i,p.getZ(i)+lift[j]!);
    }
    rest.setXYZ(i,p.getX(i),p.getY(i),p.getZ(i));
    warp.setXY(i,p.getX(i),p.getZ(i)-.025);
  }
}


// Order the controls from neck to chest. Each source button has
// separate face and rim islands that share a single new rigid frame.
export function poloSlots(g:BufferGeometry,reserve:(center:Vector3,ids:number[])=>void) {
  const p=g.getAttribute("position"),cut=g.getAttribute("panelCut");
  const ids:number[]=[];
  let low=Infinity,high=-Infinity;
  for(let i=0;i<p.count;i++) if(cut.getW(i)===poloButton) {
    ids.push(i);
    low=Math.min(low,p.getY(i));
    high=Math.max(high,p.getY(i));
  }
  if(!(low<high)) return;
  const sample=poloFace(g),v=new Vector3(),axis=new Vector3(0,0,1);
  for(const top of [true,false]) {
    const group=ids.filter(i=>(p.getY(i)>(low+high)*.5)===top);
    if(!group.length) continue;
    const y=group.reduce((s,i)=>s+p.getY(i),0)/group.length;
    for(let k=0;k<=4;k++) {
      const hit=sample(v.set(.004,y-k*.002,.193),axis);
      if(hit) {reserve(hit.point,group);break;}
    }
  }
}

export function poloFace(g:BufferGeometry) {
  const cut=g.getAttribute("panelCut");
  return panelContact(g,g.getAttribute("position"),1.225,1.54,.086,i=>cut.getW(i)===front);
}

export const poloFinish=`
  if(tailoring.z==.375 && materialPanel.z>=0.) {
    float part=materialPanel.w;
    float hem=materialPanel.z;
    float x=clothRest.x-buttons[0].x;
    float y=clothRest.y;
    float ah=clamp(.52*fwidth(hem),.00017,.0031);
    float aa=clamp(.52*max(fwidth(x),fwidth(y)),.00017,.0031);
    float rib=0.,rim=0.,binding=0.;
    if(part>.875) {
      rib=1.;
      rim=1.-smoothstep(.0007,.0017+ah,abs(hem-.0037));
      binding=1.-smoothstep(.0021,.0061+ah,hem);
    } else if(part>.375 && part<.625) {
      rib=1.-smoothstep(.0193-aa,.0193+aa,hem);
      rim=1.-smoothstep(.00069,.0015+ah,abs(hem-.0054));
      binding=1.-smoothstep(.00025,.0015+ah,abs(hem-.0202));
    } else if(part<.125 && clothRest.z>.054 && buttons[1].w>0.) {
      float base=buttons[1].y-.0185;
      float top=buttons[0].y+.021;
      float ends=max(base-y,y-top);
      float outline=max(abs(x)-.01375,ends);
      float edge=1.-smoothstep(.00023,.0017+aa,abs(outline));
      float placket=1.-smoothstep(-aa,aa,outline);
      float seams=1.-smoothstep(.00016,.00066+aa,abs(outline+.0024));
      float box=(1.-smoothstep(.00022,.00066+aa,abs(y-base-.008)))*placket;
      float stitch=.68+.32*cos(2110.*(x+y))*(1.-smoothstep(.0005,.0014,aa));
      float thread=max(box,seams)*stitch;
      wrinkle=mix(wrinkle,.28*wrinkle,placket)+.00058*placket-.0004*edge+.00019*thread;
      diffuseColor.rgb*=1.-.21*edge+.089*thread+.043*placket;
    }
    float gauge=materialPanel.x*326.;
    float visible=1.-smoothstep(.23,.68,fwidth(gauge));
    float raised=rib*visible*cos(6.2831853*gauge);
    float piped=rim*rib;
    vec3 braid=mix(diffuseColor.rgb,vec3(.71,.685,.627),.52);
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.128*binding+.034*raised-.061*rib),braid,piped);
    wrinkle+=.000127*raised+.000218*piped+.00025*binding;
    if(textile==0.) {
      vec2 cell=materialPanel.xy*vec2(243.,277.);
      float clarity=1.-smoothstep(.23,.74,max(fwidth(cell.x),fwidth(cell.y)));
      float knot=cos(6.2831853*cell.x)*cos(6.2831853*cell.y);
      float pique=(1.-rib)*clarity*max(0.,knot);
      wrinkle-=.000135*pique;
      diffuseColor.rgb*=1.-.073*pique;
    }
  }
`;
