import { type BufferGeometry, MathUtils, Vector3 } from "three";

// On the two printed skirts a rectangular atlas chart spans a widening
// cone. Lines of constant texture width are progressively farther apart
// toward the hem. Measure both directions in metres on the fitted mesh
// and cut the print into tapered panels before that mesh moves.
const stations=24;
const panels=8;
const {lerp,clamp}=MathUtils;

export function cutPrint(g:BufferGeometry,id:number,drafted=false) {
  if(id!==13 && id!==14) return;
  const flower=id===13;
  const p=g.getAttribute("position"),ix=g.index!.array,uv=g.getAttribute("uv");
  const chart=g.getAttribute("panelCut"),n=p.count;
  const warp=new Float32Array(n),weft=warp.slice(),used=new Uint8Array(n);
  let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity;
  for(let i=0;i<n;i++) {
    // The two charts occupy different tiles in daywear. The leafy
    // skirt is laid crosswise. Keep the waistband on its own strip.
    const x=uv.getX(i)*2304,y=uv.getY(i)*1536;
    if(flower ? x>1400 || y<270 : x>2200) continue;
    const u=flower ? x : y,v=flower ? y : x;
    used[i]=1;
    weft[i]=u;warp[i]=v;
    top=Math.min(top,v);bottom=Math.max(bottom,v);
    left=Math.min(left,u);right=Math.max(right,u);
  }
  if(!(top<bottom && left<right)) return;
  for(let i=0;i<n;i++) if(used[i]) {
    weft[i]=(weft[i]!-left)/(right-left);
    warp[i]=(warp[i]!-top)/(bottom-top);
  }
  const girth=new Float32Array(stations+1),length=girth.slice(),area=girth.slice();
  const point=new Vector3(),a=new Vector3(),b=new Vector3(),delta=new Vector3();
  for(let i=0;i<ix.length;i+=3) {
    const j=ix[i]!,k=ix[i+1]!,l=ix[i+2]!;
    if(!used[j] || !used[k] || !used[l]) continue;
    const u=weft[k]!-weft[j]!,v=warp[k]!-warp[j]!;
    const x=weft[l]!-weft[j]!,y=warp[l]!-warp[j]!;
    const det=u*y-v*x;
    if(Math.abs(det)<1.e-9) continue;
    point.fromBufferAttribute(p,j);
    a.fromBufferAttribute(p,k).sub(point);b.fromBufferAttribute(p,l).sub(point);
    const along=delta.copy(b).multiplyScalar(u).addScaledVector(a,-x).length()/Math.abs(det);
    const across=delta.copy(a).multiplyScalar(y).addScaledVector(b,-v).length()/Math.abs(det);
    if(along>2.4 || across>6) continue;
    const r=(warp[j]!+warp[k]!+warp[l]!)*stations/3;
    for(let row=Math.max(0,Math.floor(r)-2);row<=Math.min(stations,Math.ceil(r)+2);row++) {
      const w=Math.abs(det)*Math.exp(-.46*(r-row)**2);
      girth[row]=girth[row]!+w*across;
      length[row]=length[row]!+w*along;
      area[row]=area[row]!+w;
    }
  }
  for(let row=0;row<=stations;row++) {
    if(!area[row]) return;
    girth[row]=clamp(girth[row]!/area[row]!,.5,4.6);
    length[row]=clamp(length[row]!/area[row]!,drafted ? .24 : .47,1.32);
  }
  const drop=length.slice();
  drop[0]=0;
  for(let row=1;row<=stations;row++) drop[row]=drop[row-1]!+(length[row-1]!+length[row]!)/2/stations;
  if(drafted) {
    // The drafted skirt has one join, at centre back. Unroll it as
    // an annular sector. A regression across the tapes keeps a tight
    // waistband or a pleat from changing the grain at the next row.
    const mean=(a:Float32Array)=>a.reduce((n,v)=>n+v,0)/a.length;
    const mid=mean(drop),width=mean(girth);
    let slope=0,weight=0;
    for(let k=0;k<=stations;k++) {
      const dy=drop[k]!-mid;
      slope+=dy*(girth[k]!-width);
      weight+=dy*dy;
    }
    const sweep=clamp(slope/weight,.01,Math.PI*1.75);
    for(let i=0;i<n;i++) if(used[i]) {
      const r=warp[i]!*stations,j=Math.min(stations-1,Math.floor(r));
      const height=lerp(drop[j]!,drop[j+1]!,r-j)-mid;
      const radius=width/sweep+height,angle=(.5-weft[i]!)*sweep;
      chart.setXY(i,radius*Math.sin(angle),height-radius*(1-Math.cos(angle)));
    }
    return;
  }
  const scale=Math.min(1,(flower ? .818 : .914)/drop[stations]!);
  for(let i=0;i<n;i++) if(used[i]) {
    const r=warp[i]!*stations,j=Math.min(stations-1,Math.floor(r));
    const width=lerp(girth[j]!,girth[j+1]!,r-j)/panels;
    const height=lerp(drop[j]!,drop[j+1]!,r-j)-.5*drop[stations]!;
    chart.setX(i,weft[i]!*panels);
    chart.setY(i,height*scale);
    chart.setW(i,(flower ? -3 : -4)-width*scale);
  }
}

// The width changes along a gore. Bend the cross-grain into a shallow
// arc to keep the print square on the bias. Take derivatives before
// wrapping at a cut so mip selection cannot sample an adjacent panel.
export const printFinish=`
  vec2 fabricPoint=materialPanel.xy;
  float printSeam=.046;
  #ifdef USE_MAP
  if(materialPanel.w < -3.) {
    bool floral=materialPanel.w > -4.;
    float width=fract(-materialPanel.w);
    float section=floor(materialPanel.x+.5);
    float s=materialPanel.x-section;
    fabricPoint=vec2(s*width,materialPanel.y-.25*width*s*s);
    printSeam=width*(.5-abs(s));
    float cut=mod(section+3.,8.)-3.5;
    float stripe=floral ? 455. : 568.;
    vec2 anchor=floral ? vec2(1067.+cut*31.,515.) : vec2(1865.,382.+cut*37.);
    vec2 dimensions=vec2(2304.,1536.);
    vec2 location=(anchor+stripe*(floral ? fabricPoint : fabricPoint.yx))/dimensions;
    vec2 a=vec2(dFdx(materialPanel.x)*width+s*dFdx(width),dFdx(fabricPoint.y));
    vec2 b=vec2(dFdy(materialPanel.x)*width+s*dFdy(width),dFdy(fabricPoint.y));
    diffuseColor.rgb=diffuse*textureGrad(map,location,
      stripe*(floral ? a : a.yx)/dimensions,stripe*(floral ? b : b.yx)/dimensions).rgb;
  }
  #endif
`;
