import { MathUtils, Vector3, type BufferGeometry } from "three";
import { azimuth, shell, waistColumns } from "./fitness-hem";
import { beltRise } from "./fitness-sew-stay";
import { bindWaist } from "./fitness-sew-hip";

const {lerp,smoothstep:smooth,clamp}=MathUtils;

// Fit the tee and the underlayer of a zip top to the cut waistband on
// every change of outfit. Follow the rise at the back and the sides, with
// enough cloth below the band to stay tucked under flexion or overhead reach.
export function tuckJersey(g:BufferGeometry,body:BufferGeometry,lower:BufferGeometry) {
  const p=g.getAttribute("position"),uv=g.getAttribute("uv");
  const shirt=shell(g,i=>uv.getY(i)<.431),band=shell(lower,()=>true),skin=shell(body,()=>true,true);
  const belt=new Float32Array(p.count),rise=beltRise(lower);
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i);
    if(y<.87 || y>1.219 || uv.getY(i)>=.431) continue;
    const x=p.getX(i),z=p.getZ(i)-.025,r=Math.sqrt(x*x+z*z);
    if(r<.058 || Math.abs(x)>.302) continue;
    const u=azimuth(x,z+.025),edge=shirt.lower(u);
    const lumbar=rise ? 1-smooth(z,-.065,.03) : 0;
    const rim=rise ? lerp(band.upper(u),rise(u),lumbar) : band.upper(u);
    // Grade in 78 mm of length for a deep bend. At that pose as
    // little as 24 mm may remain below the lateral edge of the belt.
    if(rim<.873 || rim>1.154) continue;
    const drop=clamp(edge+.078-rim,0,.093);
    const h=y-drop*(1-smooth(y,edge+.017,edge+.155));
    const b=skin.at(u,h),target=band.at(u,Math.min(h,rim-.008));
    if(b<.055 || target<.055) continue;
    // Ease the cloth out above the waistband and keep the two panels
    // separate on the inside. Blend the original folds back at the ribs.
    const collar=(rise ? 1-smooth(z,-.122,-.08) : 0)*smooth(rim,1.041,1.066)*smooth(h-rim,-.016,.006);
    const seated=Math.min(b+.003,target-.007)-.00158*lumbar+.00146*collar;
    // A low rise leaves the front panel unsupported as the hip
    // folds. Give the fabric a small gather above the belt and
    // release the attachment sooner over a projecting abdomen.
    const fold=(1-smooth(rim,1.004,1.061))*smooth(z,.062,.136)*smooth(b,.136,.199);
    const free=b+.011+.003*fold*(1-smooth(h-rim,.029,.084))+.14*clamp(r-shirt.at(u,y),-.004,.004);
    const fit=lerp(seated,free,smooth(h-rim,-.006-.009*fold+.007*lumbar,.044-.012*fold+.015*lumbar));
    // Over a low rise the front can touch the folded abdomen about
    // 30 mm above the tape. Add a little ease there without pulling
    // the tucked edge out from behind the band.
    const low=rise ? 1-smooth(rim,.988,1.023) : 0;
    const gather=low*fold*smooth(h-rim,-.006,.019)*(1-smooth(h-rim,.041,.086));
    const scale=lerp(fit+.0049*gather,r,smooth(h,1.095,1.207))/r;
    p.setXYZ(i,x*scale,h,.025+z*scale);
    belt[i]=rim;
  }
  // Pull the tucked rows with the waistband during hip flexion. The
  // sleeve binding restores the original skin weights on every refit.
  bindWaist(g,lower,false,belt);
  p.needsUpdate=true;
}

// The skirt stay is steep at the small of the back. A coarse pressure
// cell can extend several millimetres beyond the cloth there. Measure
// the last course itself and bridge the gap to the last complete row
// of the waist cylinder, using the same seam for fitting and posing.
export function bodiceStay(skirt:BufferGeometry) {
  const cut=skirt.getAttribute("cutPosition");
  let peak=0;
  for(let i=0;i<cut.count;i++) peak=Math.max(peak,cut.getY(i));
  const tape=shell(skirt,i=>cut.getY(i)>peak-.101);
  const rim:number[]=[];
  for(let i=0;i<cut.count;i++) if(cut.getY(i)>peak-.013) rim.push(i);
  const count=2*waistColumns;
  const level=new Float32Array(count),radius=level.slice(),scores=level.slice();
  const point=new Vector3();
  function update(read?:(id:number)=>Vector3) {
    if(read) tape.update(read);
    scores.fill(0);
    for(const id of rim) {
      const v=read ? read(id) : point.fromBufferAttribute(cut,id);
      const u=2*azimuth(v.x,v.z);
      const r=Math.hypot(v.x,v.z-.025);
      for(let j=Math.floor(u)-1;j<=Math.floor(u)+2;j++) {
        const k=(j+count)%count;
        const score=v.y-.004*Math.abs(u-j);
        if(score<scores[k]!) continue;
        scores[k]=score;
        level[k]=v.y;
        radius[k]=r;
      }
    }
  }
  function sample(row:Float32Array,u:number) {
    const j=Math.floor(u);
    return lerp(row[j%count]!,row[(j+1)%count]!,u-j);
  }
  function press(v:Vector3,posed:boolean) {
    const z=v.z-.025,u=azimuth(v.x,v.z);
    const high=sample(level,2*u),drop=high-v.y;
    if(drop<-.042 || drop>.105) return;
    const low=Math.min(tape.upper(u)-.003,high-.007);
    const lower=tape.at(u,Math.min(v.y,low));
    const upper=sample(radius,2*u);
    const span=lerp(lower,upper,clamp((v.y-low)/(high-low),0,1));
    // When a lifted back seam turns towards the horizontal, a chord
    // across two shirt courses can cut the corner of the band. Hold
    // the preceding course in as well, then ease back into the pleat.
    const inner=upper+.86*Math.max(0,drop);
    const limit=posed ? lerp(Math.min(span,inner),span,smooth(drop,.014,.034)) : span;
    const r=Math.hypot(v.x,z);
    const overlap=r-limit+(posed ? .0085 : .0055);
    if(limit<.05 || r<.05 || overlap<=0) return;
    // In deep flexion the front turns almost horizontal. Lift that
    // fold over the rim, leaving the tucked edge on its inner side.
    const lift=posed ? smooth(z,.036,.091)*smooth(overlap,.004,.018)*(1-smooth(drop,.011,.031)) : 0;
    // Release above the last folded course. Leave the thin return
    // of the hem enough depth to keep its two sides apart.
    const hold=posed ? smooth(drop,-.036,-.015) : smooth(drop,-.026,-.005);
    const facing=1-.26*smooth(drop,.037,.061);
    const pressure=overlap*(1-lift)*hold*facing/r;
    v.x-=pressure*v.x;
    v.z-=pressure*z;
    v.y+=.026*lift*smooth(drop,-.042,.006);
  }
  function lift(v:Vector3) {
    if(v.y>1.21 || v.z<.055) return 0;
    const u=2*azimuth(v.x,v.z);
    const h=v.y-sample(level,u);
    const d=Math.abs(Math.hypot(v.x,v.z-.025)-sample(radius,u));
    return .009*smooth(h,-.039,-.016)*(1-smooth(h,-.007,.013))*(1-smooth(d,.007,.038));
  }
  return {update,press,lift};
}

export function tuckBodice(top:BufferGeometry,skirt:BufferGeometry) {
  const pos=top.getAttribute("position"),v=new Vector3();
  const stay=bodiceStay(skirt);
  stay.update();
  for(let i=0;i<pos.count;i++) {
    if(pos.getY(i)>1.14 || Math.abs(pos.getX(i))>.26) continue;
    v.fromBufferAttribute(pos,i);
    stay.press(v,false);
    pos.setXYZ(i,v.x,v.y,v.z);
  }
  pos.needsUpdate=true;
}
