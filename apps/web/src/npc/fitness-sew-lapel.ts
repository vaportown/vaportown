import { MathUtils, Vector3, type BufferGeometry } from "three";
import { panelContact } from "./fitness-sew-surface";

const {smoothstep:smooth}=MathUtils;
const bell=(u:number)=>Math.exp(-u*u);
// At the notch, the collar folds down and the lapel turns up. The
// shell attachment stays fixed. Shift the open edge up the chest and
// retain a rounded break between the shirt and the outer facing.
export function pressLapel(g:BufferGeometry) {
  const p=g.getAttribute("position"),cut=g.getAttribute("panelCut");
  let chest=0;
  for(let i=0;i<p.count;i++) if(Math.abs(p.getX(i))<.042 && Math.abs(p.getY(i)-1.319)<.024)
    chest=Math.max(chest,p.getZ(i));
  const slopeGain=.164+.458*smooth(chest,.196,.231);
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i),z=p.getZ(i);
    if(Math.round(cut.getW(i))!==4 || y<1.153 || z<.039 || y>1.523) continue;
    const x=Math.abs(p.getX(i));
    const bond=smooth(cut.getZ(i),.001,.022);
    const front=bond*smooth(z,.039,.087)*smooth(y,1.153,1.249)*(1-smooth(y,1.47,1.523));
    if(!front) continue;
    const roll=x-(.035+.222*(y-1.308));
    const pad=front*.0047*bell(roll/.021);
    const turn=front*smooth(x,.055,.089);
    const peak=bell((y-1.369)/.057);
    const gorge=bell((y-1.413)/.024);
    const collar=bell((y-1.454)/.047);
    const dx=turn*(.0057*gorge-.0133*collar+.0028*peak);
    const dy=turn*(.026*peak-.013*collar);
    const lever=smooth(x,.064,.108)*smooth(y,1.332,1.375)*(1-smooth(y,1.405,1.45));
    const slope=.495+lever*slopeGain;
    const facing=.0056*turn*bell((y-1.446)/.032);
    const dz=pad-slope*dy-.26*dx+facing;
    p.setXYZ(i,p.getX(i)+Math.sign(p.getX(i))*dx,y+dy,z+dz);
  }
}

// Measure the free edge at even heights on each fitted front. Across
// the chest, a pressed facing bridges the curve of the pocket beneath
// it. Preserve the neckline, the notch and the seam under the roll.
export function rollFacing(g:BufferGeometry,dinner:boolean) {
  const p=g.getAttribute("position"),cut=g.getAttribute("panelCut"),ix=g.index!.array;
  const shell=panelContact(g,p,1.18,1.438,.201,i=>cut.getW(i)===2);
  const q=new Vector3(),forward=new Vector3(0,0,1);
  const {clamp,lerp}=MathUtils;
  const height=(y:number)=>(y-1.22)*250;
  const sides=[new Float32Array(44),new Float32Array(44)];
  for(let k=0;k<ix.length;k++) {
    const a=ix[k]!,b=ix[k%3===2 ? k-2 : k+1]!;
    if(cut.getW(a)!==4 || p.getZ(a)<.065) continue;
    const low=height(p.getY(a)),high=height(p.getY(b));
    if(high<=low) continue;
    for(let j=Math.max(0,Math.ceil(low));j<=Math.min(43,high);j++) {
      const x=lerp(p.getX(a),p.getX(b),(j-low)/(high-low));
      const edge=sides[Number(x>0)]!;
      edge[j]=Math.max(edge[j]!,Math.abs(x));
    }
  }
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i),z=p.getZ(i);
    if(cut.getW(i)!==4 || y<=1.224 || y>=1.384 || z<.08) continue;
    const sx=p.getX(i),x=Math.abs(sx),sign=Math.sign(sx);
    const edge=sides[Number(sx>0)]!;
    const v=height(y),j=Math.floor(v);
    const reach=lerp(edge[j]!,edge[j+1]!,v-j);
    const fade=smooth(y,1.224,1.27)*(1-smooth(y,1.346,1.384));
    const free=fade*smooth(cut.getZ(i),.0008,.012)*(1-smooth(reach-x,.005,.046));
    if(!free || !edge[7] || !edge[39]) continue;
    const t=(v-7)/32;
    const line=lerp(edge[7]!,edge[39]!,dinner ? t+.36*t*(1-t) : t);
    const next=sx+sign*free*clamp(line-reach,-.012,.005);
    const before=shell(q.set(sx,y,z),forward);
    const after=shell(q.set(next,y,z),forward);
    if(!before || !after) continue;
    const slope=clamp(after.point.z-before.point.z,-.006,.006);
    const lift=free*clamp(before.point.z+.0026-z,0,.004);
    p.setXYZ(i,next,y,z+slope+lift);
  }
}

// An outside facing edge can be a single open cut. A UV seam through
// the same panel has two owners and must never seed a second stitch.
export function edgeStitch(g:BufferGeometry,chart:ReturnType<BufferGeometry["getAttribute"]>) {
  const p=g.getAttribute("position"),cut=g.getAttribute("panelCut"),ix=g.index!.array;
  const edges=new Map<number,number>();
  const weld=new Map<string,number>();
  const active:number[]=[];
  const representative=new Uint32Array(p.count);
  for(let i=0;i<p.count;i++) if(chart.getZ(i)===0 && cut.getW(i)===4) {
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1.e5)).join("/");
    let j=weld.get(key);
    if(j===undefined) weld.set(key,j=i);
    representative[i]=j;
  }
  for(let k=0;k<ix.length;k++) {
    const a=ix[k]!,b=ix[k%3===2 ? k-2 : k+1]!;
    if(Math.round(cut.getW(a))!==4 || Math.round(cut.getW(b))!==4) continue;
    active.push(k);
    if(chart.getZ(a)!==0 || chart.getZ(b)!==0) continue;
    const i=representative[a]!,j=representative[b]!;
    const key=Math.min(i,j)*p.count+Math.max(i,j);
    if(i!==j && !edges.delete(key)) edges.set(key,k);
  }
  for(const k of edges.values()) {
    cut.setZ(ix[k]!,0);
    cut.setZ(ix[k%3===2 ? k-2 : k+1]!,0);
  }
  for(let pass=0;pass<3;pass++) for(let k=0;k<active.length;k++) {
    const edge=active[pass===1 ? active.length-1-k : k]!;
    const i=ix[edge]!,j=ix[edge%3===2 ? edge-2 : edge+1]!;
    const a=cut.getZ(i),b=cut.getZ(j);
    if(a===b) continue;
    const d=Math.sqrt((p.getX(i)-p.getX(j))**2+(p.getY(i)-p.getY(j))**2+(p.getZ(i)-p.getZ(j))**2);
    if(a+d<b) cut.setZ(j,a+d);
    if(b+d<a) cut.setZ(i,b+d);
  }
}

export const gorgeFinish=`
      if(tailoring.z==.125) {
        // The gorge is pressed into the collar. A short horizontal
        // keyhole turns under at the wearer's left lapel.
        float x=abs(clothRest.x);
        float line=clothRest.y-1.421+.231*(.09-x);
        float span=smoothstep(.056,.075,x);
        float aa=.61*min(.004,fwidth(line))+.00012;
        float topstitch=span*(1.-smoothstep(.00017,.00103+aa,abs(line)));
        float pull=span*(1.-smoothstep(.00047,.00224+aa,abs(line-.00197)));
        float along=clothRest.x-.087;
        float rise=clothRest.y-1.369-.321*along;
        float slot=length(vec2(max(0.,abs(along)-.0074),rise));
        float margin=min(.003,.61*fwidth(slot))+.00013;
        float eye=1.-smoothstep(.00046,.00091+margin,slot);
        float threadEdge=1.-smoothstep(.00032,.00124+margin,abs(slot-.00148));
        diffuseColor.rgb*=1.-.26*topstitch+.064*pull-.63*eye+.108*threadEdge;
        wrinkle+=-.00052*topstitch+.00046*pull-.0006*eye+.00066*threadEdge;
      }
`;
