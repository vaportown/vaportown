import { MathUtils, type BufferGeometry, type BufferAttribute } from "three";

// The upper edge of a skirt can differ by several centimetres from
// front to back. Some cuts also have a returned lip where there are
// no open vertices. Sweep a line around that lip on the fitted cut.
export function skirtFacing(g:BufferGeometry,chart:BufferAttribute) {
  const p=g.getAttribute("position"),faces=g.index!.array;
  const steps=96;
  const top=new Float64Array(steps),rim=top.slice(),angles=new Float64Array(p.count);
  const slot=(i:number)=>(i+steps)%steps;
  for(let i=0;i<p.count;i++) if(p.getY(i)>.795)
    angles[i]=steps*(.5+Math.atan2(p.getX(i),p.getZ(i)-.025)/(2*Math.PI));
  for(let k=0;k<faces.length;k++) {
    const a=faces[k]!,b=faces[k%3===2 ? k-2 : k+1]!;
    const y=p.getY(a),z=p.getY(b);
    if(y<.915 || z<.915) continue;
    const x=angles[a]!,d=angles[b]!-x;
    const span=d-steps*Math.round(d/steps);
    if(Math.abs(span)<1.e-7) continue;
    const end=x+span;
    for(let j=Math.ceil(Math.min(x,end));j<=Math.max(x,end);j++) {
      const i=slot(j);
      top[i]=Math.max(top[i]!,MathUtils.lerp(y,z,(j-x)/span));
    }
  }
  if(top.some(x=>!x)) return;
  for(let i=0;i<steps;i++) {
    const mean=.25*(top[slot(i-1)]!+2*top[i]!+top[slot(i+1)]!);
    rim[i]=Math.max(top[i]!-.00076,mean);
  }
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i);
    if(y<=.817) continue;
    const t=angles[i]!,k=Math.floor(t);
    const h=MathUtils.lerp(rim[slot(k)]!,rim[slot(k+1)]!,t-k);
    chart.setZ(i,Math.max(0,h-y));
  }
}

export const facingFinish=`
    if(materialPanel.w< -1.5 && materialPanel.w> -2.5 && clothRest.y>.835) {
      float width=.0305;
      float edgeAA=min(.004,.56*fwidth(d))+.000077;
      float waist=1.-smoothstep(width-edgeAA,width+edgeAA,d);
      float seam=1.-smoothstep(.00045,.00136+edgeAA,abs(d-width));
      float shade=1.-smoothstep(.00023,.0053+edgeAA,abs(d-width-.00163));
      float raised=1.-smoothstep(.0002,.00206+edgeAA,abs(d-width+.00198));
      float stitchOffset=min(abs(d-.0037),abs(d-width+.0036));
      float feed=290.*(clothRest.x+.56*clothRest.z);
      float thread=(1.-smoothstep(.00016,.00052+edgeAA,stitchOffset))*min(1.,.001/edgeAA)
        *(.64+.36*sin(6.283*feed)*(1.-smoothstep(.19,.63,fwidth(feed))));
      // A tapered dart releases the seam into the seat without
      // continuing as a stripe down the leg.
      float lateral=abs(clothRest.x),front=clothRest.z-.025;
      float back=1.-smoothstep(-.029,.032,front);
      float azimuth=atan(lateral,abs(front)+.00001);
      float dart=length(vec2(lateral,front))*(azimuth-mix(.692,.765,back)+.71*(d-width));
      float taper=1.-smoothstep(.042,.113+.049*back,d);
      float dartAA=min(.0035,.54*fwidth(dart))+.000064;
      float pinch=(1.-smoothstep(.00008,.00124+dartAA,abs(dart)))*taper*(1.-waist);
      float tuck=(1.-smoothstep(.00027,.0019+dartAA,abs(dart-.0017)))*taper*(1.-waist);
      float zip=back*(1.-smoothstep(.145,.189,d));
      float teeth=zip*(1.-smoothstep(.00038,.00146+dartAA,lateral));
      float tape=zip*(1.-smoothstep(.0012,.0064+dartAA,abs(lateral-.0034)));
      diffuseColor.rgb*=1.-.093*waist-.295*seam-.151*shade+.104*raised+.146*thread
        -.247*pinch+.061*tuck-.284*teeth+.043*tape;
      wrinkle+=.00085*waist-.00064*seam+.00053*raised+.00016*thread
        -.00061*pinch+.00027*tuck-.00036*teeth+.00045*tape;
    }
`;
