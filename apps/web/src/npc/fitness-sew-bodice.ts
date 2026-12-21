import { skirtFacing, facingFinish } from "./fitness-sew-facing-waist";
import { bandAt, sections, torsoFaces } from "./fitness-sew";
import { BufferAttribute, type BufferGeometry, type Skeleton, MathUtils, Vector3 } from "three";
import type { Envelope } from "./fitness-envelope";
import { bindJersey } from "./fitness-fabric-jersey";

const {smoothstep:smooth,clamp,lerp}=MathUtils;
// Raise a low halter pattern over the opaque support layer. Spread the
// added length through the whole grain line. The neck, upper back and
// side front each have their own amount of coverage and their own slope.
function halter(v:Vector3) {
  const y=v.y;
  const angle=Math.abs(Math.atan2(v.x,v.z-.025));
  const neckline=.049*Math.exp(-(angle**2)/.19);
  const side=smooth(angle,.45,1.021);
  const back=smooth(angle,1.294,2.02);
  const rise=neckline+side*(.104-.056*back);
  v.y+=rise*smooth(y,1.016,1.242)*(1-smooth(y,1.268,1.479));
  const sweep=smooth(v.y,1.319,1.399)*(1-smooth(v.y,1.433,1.49));
  v.x-=Math.sign(v.x)*.018*sweep*smooth(Math.abs(v.x),.074,.152)*smooth(v.z,.012,.073);
}

// Isolate the torso at each measurement plane. Including the upper
// arms would take the tape over both deltoids above the bust.
export function torso(body:BufferGeometry,skeleton:Skeleton,loft:number) {
  const p=body.getAttribute("position");
  const faces=torsoFaces(body,skeleton,.974,1.513);
  const bands=sections(p,faces,.976,1.459,.008,0,.027);
  if(bands.length<2) return bandAt(bands);
  const width=bands[0]!.radii.length-1;
  const pressure=bands.map(b=>b.radii.slice());
  // A panel falls from each support on the grain. The lower slope
  // limit bridges a hollow under the bust. A higher one over it
  // lets the facing approach the collar without leaving a shelf.
  for(let row=0;row<bands.length;row++) {
    const r=pressure[row]!;
    for(let k=Math.max(0,row-14);k<=Math.min(bands.length-1,row+14);k++) {
      const h=bands[k]!.height-bands[row]!.height;
      const cost=Math.abs(h)*(h<0 ? .28 : .099)+h*h/(.179*loft);
      const src=bands[k]!.radii;
      for(let i=0;i<width;i++) r[i]=Math.max(r[i]!,src[i]!-cost);
    }
  }
  const filtered=pressure.map(v=>v.slice());
  for(let pass=0;pass<20;pass++) {
    for(let k=0;k<bands.length;k++) {
      const base=bands[k]!.radii;
      const mid=pressure[k]!,up=pressure[k+1]??mid,down=pressure[k-1]??mid;
      const temp=filtered[k]!;
      for(let j=0;j<width;j++) {
        const x=mid[(j+1)%width]!+mid[(j+width-1)%width]!;
        const y=up[j]!+down[j]!;
        temp[j]=Math.max(base[j]!-.0018,.195*x+.212*y+.186*mid[j]!);
      }
      temp[width]=temp[0]!;
    }
    for(let k=0;k<bands.length;k++) pressure[k]!.set(filtered[k]!);
  }
  for(let k=0;k<bands.length;k++) bands[k]!.radii.set(pressure[k]!);
  return bandAt(bands);
}

// The gathered blouse returns over the waist stay. Steer surplus
// length upward as it approaches the seam, without clamping the two
// sides of the folded fabric to one radius. Reproject on the higher
// section so the same ease holds through a curved lumbar profile.
function turnGather(v:Vector3,section:ReturnType<typeof torso>,loft:number) {
  const rise=smooth(v.y,.987,1.029)*(1-smooth(v.y,1.126,1.239));
  if(!rise) return;
  const at=section(v);
  if(!at) return;
  const short=Math.max(0,.011+at.offset);
  if(short>0) {
    const outward=.84*rise*short*short/(short+.0043);
    v.x+=at.ux*outward;
    v.z+=at.uz*outward;
    return;
  }
  const room=-at.offset-(.0091+.0048*loft);
  if(room<=0) return;
  const {radius,ux,uz}=at;
  const back=1-smooth(uz,-.92,.17);
  const inward=(.53+.234*back)*rise*room*room/(room+.0052);
  v.y+=inward*(.069+.085*back);
  const support=section(v)?.radius??radius;
  const offset=support-radius-inward;
  v.x+=ux*offset;
  v.z+=uz*offset;
}

export function bodice(g:BufferGeometry,body:BufferGeometry,contact:Envelope,id:number,ease:number,skeleton:Skeleton) {
  bindJersey(g,1/1536);
  const binding=g.getAttribute("binding"),p=g.getAttribute("position");
  const v=new Vector3(),normal=new Vector3();
  const loft=[1,.79,1.25,1.52][ease]!;
  const ring=torso(body,skeleton,loft);
  const narrow=id===12;
  function close(edge:number,strength:number) {
    const sample=ring(v);
    if(!sample) return;
    const force=smooth(v.y,1.036,1.209)*(1-smooth(v.y,1.351,1.445));
    const easeAt=lerp((narrow ? .0102 : .0127)*loft,.0064,edge);
    const amount=sample.offset+easeAt;
    const gain=amount>0 ? 1 : strength;
    const shift=force*gain*clamp(amount,-.071,.075);
    v.x+=sample.ux*shift;
    v.z+=sample.uz*shift;
  }
  for(let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i);
    if(v.y<1.037) continue;
    if(narrow) halter(v);
    const edge=1-smooth(binding.getX(i),.003,.045);
    close(edge,narrow ? .95 : id===13 ? .65 : .86);
    const shoulder=smooth(v.y,1.342,1.431);
    const weight=Math.max(shoulder,.86*edge);
    if(weight) {
      const gap=contact(v,normal);
      const crease=1-smooth(v.y,1.353,1.409);
      if(gap<.043 && (normal.x*v.x+normal.z*(v.z-.023)>.0 || v.y>1.409)) {
        const excess=.0043-gap;
        const hold=narrow ? .93*(1-.42*crease) : .76*(1-.79*crease);
        const shift=excess>0 ? Math.min(.018,excess) : Math.max(-.019,excess)*weight*hold;
        v.addScaledVector(normal,shift);
      }
    }
    p.setXYZ(i,v.x,v.y,v.z);
  }
  if(id===13) for(let i=0;i<p.count;i++) {
    if(p.getY(i)<=.987 || p.getY(i)>=1.239) continue;
    turnGather(v.fromBufferAttribute(p,i),ring,loft);
    p.setXYZ(i,v.x,v.y,v.z);
  }
  p.needsUpdate=true;
}

export function flowingTrim(g:BufferGeometry,dress:boolean) {
  bindJersey(g,1/1536);
  const binding=g.getAttribute("binding"),cut=g.getAttribute("panelCut");
  const chart=new BufferAttribute(new Float32Array(cut.count*4),4);
  for(let i=0;i<cut.count;i++) chart.setXYZW(i,cut.getX(i),cut.getY(i),binding.getX(i),
    (dress ? -1 : -2)-binding.getY(i));
  if(!dress) skirtFacing(g,chart);
  g.setAttribute("panelCut",chart);
}

export const dressFinish=`
  if(materialPanel.w<0.) {
    float d=abs(materialPanel.z);
    float interior=smoothstep(.00038,.00241,-materialPanel.z);
    float underside=gl_FrontFacing ? 0. : 1.-smoothstep(.012,.041,d);
    coatShade*=1.-max(.42*interior,.21*underside);
    ${facingFinish}
    else {
      // A seam lies exactly at -1 or -2. Keep a tiny interpolation
      // error on the zero side of the join instead of wrapping to one.
      float joins=materialPanel.w < -3. ? printSeam : abs(materialPanel.w+floor(.5-materialPanel.w));
      float aa=.5*min(.004,fwidth(d)+fwidth(joins))+.000056;
      float bind=1.-smoothstep(.009,.011,d);
      float seam=1.-smoothstep(.00036,.002+aa,joins);
      float crease=1.-smoothstep(.00045,.0021+aa,abs(d-.0098));
      float hem=1.-smoothstep(.00042,.0015+aa,abs(d-.0023));
      float repeatAlong=127.*fabricPoint.x+286.*fabricPoint.y;
      float stitch=(1.-smoothstep(.00015,.00057+aa,abs(d-.0077)))
        *(.76+.24*sin(6.283*repeatAlong)*(1.-smoothstep(.187,.57,fwidth(repeatAlong))));
      diffuseColor.rgb*=1.-.146*bind-.127*seam-.215*crease+.082*hem+.18*stitch;
      wrinkle+=.00047*bind-.00032*seam-.00061*crease+.00036*hem+.00023*stitch;
    }
  }
`;
