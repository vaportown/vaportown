import { lapSurface } from "./fitness-sew-lap";
import { MathUtils, Matrix3, Matrix4, Vector3, type BufferAttribute, type BufferGeometry, type SkinnedMesh } from "three";
import { waistPalette, type LapPose } from "./fitness-lap";
import { azimuth, shell, waistColumns } from "./fitness-hem";

const {clamp,lerp,smoothstep:smooth}=MathUtils;

// Fit the entire ribbed strip to the actual shirt opening. In the
// source mesh the lower edge climbs on one hip and descends on the
// other. Clipping that shape at one height can cut the tape in half.
export function trackBand(g:BufferGeometry,drape:BufferAttribute,shorts?:BufferAttribute,band?:BufferGeometry,shirt=false) {
  const p=g.getAttribute("position"),uv=g.getAttribute("uv"),binding=g.getAttribute("binding");
  const upper=(i:number)=>uv.getY(i)<.431;
  const rim:{a:number;y:number}[]=[];
  const zone:number[]=[];
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i);
    if(!upper(i) || y<(band ? .85 : .91) || y>1.181) continue;
    zone.push(i);
    if(!binding.getX(i)) rim.push({a:azimuth(p.getX(i),p.getZ(i)),y});
  }
  rim.sort((a,b)=>a.a-b.a);
  if(rim.length<16) return;
  const last=rim.at(-1)!,first=rim[0]!;
  rim.unshift({a:last.a-waistColumns,y:last.y});
  rim.push({a:first.a+waistColumns,y:first.y});
  const hem=(u:number)=>{
    let j=1;
    while(rim[j]!.a<u) j++;
    const a=rim[j-1]!,b=rim[j]!;
    return lerp(a.y,b.y,(u-a.a)/Math.max(.00001,b.a-a.a));
  };
  const tee=shell(g,upper);
  const layer=band ? shell(band,()=>true) : shorts ? shell(g,i=>!upper(i)) : undefined;
  const q=new Vector3(),v=new Vector3();
  if(layer && shorts && !band) layer.update(i=>{
    const y=p.getY(i),ease=(1-.93*smooth(y,.947,1.012))*(1-smooth(y,.991,1.016));
    return q.fromBufferAttribute(p,i).lerp(v.fromBufferAttribute(shorts,i),ease);
  });
  const support=(a:number,h:number)=>{
    const cloth=tee.at(a,h);
    if(!layer) return cloth;
    const overlap=1-smooth(h,layer.upper(a)-.008,layer.upper(a)+.027);
    return Math.max(cloth,lerp(cloth,layer.at(a,h)+.0011,overlap));
  };
  for(const i of zone) {
    q.fromBufferAttribute(p,i);
    const a=azimuth(q.x,q.z),edge=hem(a);
    const s=binding.getX(i)===0 ? 0 : Math.max(.0004,q.y-edge);
    const weight=1-smooth(s,0,.173);
    if(!weight) continue;
    const side=smooth(Math.abs(q.x),.025,.194);
    // A shirt tail hangs below the side split. A stretch rib has
    // a shorter drop and takes up the full circumference at the waist.
    const rear=1-smooth(q.z,-.10,.016);
    const cut=shirt ? .972+.015*side-.012*rear : .999+.006*(1-side)+.006*rear;
    // Let the rib clear the waistband all the way around a low rise.
    const low=band && layer ? cut+clamp(layer.upper(a)-.022-cut,-.052,0) : cut;
    v.fromBufferAttribute(drape,i).add(q);
    const h=lerp(v.y,low+s,weight);
    const r=Math.hypot(v.x,v.z-.025);
    const contact=support(a,h);
    if(contact<.05 || r<.05) continue;
    const mean=.25*(support(a-.66,h)+support(a+.66,h)+support(a,h-.016)+support(a,h+.016));
    const roll=.00112*Math.exp(-(((s-.024)/.014)**2));
    // Ease opens gradually above the rib. On a fuller silhouette
    // more of that allowance is taken up across the abdomen.
    const tension=smooth(q.z,.046,.143)*smooth(contact,.155,.242);
    const ease=.0104*smooth(s,.021,.128)*(1-.762*tension);
    const bound=Math.max(contact-.0011,lerp(contact,mean,.57))+(shirt ? .0098+.002*rear : .006+roll);
    const shift=clamp((bound+ease-r)*(1-smooth(s,.081,.17)),-.034,.041);
    const radius=Math.max(r+shift,Math.min(bound-.002,r+.041));
    // Register the lifted edge at its new height. Keeping the old
    // thigh weights at a point raised onto the abdomen pulls the hem
    // through the belt as the wearer sits.
    const baseRadius=Math.hypot(q.x,q.z-.025);
    const bias=1-smooth(s,.061,.17);
    const k=lerp(baseRadius,tee.at(a,h),bias)/baseRadius;
    q.set(q.x*k,lerp(q.y,h,bias),.025+(q.z-.025)*k);
    p.setXYZ(i,q.x,q.y,q.z);
    v.set(v.x*radius/r,h,.025+(v.z-.025)*radius/r).sub(q);
    drape.setXYZ(i,v.x,v.y,v.z);
  }
  p.needsUpdate=true;
  drape.needsUpdate=true;
}

// The elastic course can turn completely under a projected abdomen.
// Measure its actual shortening along the torso and push excess fabric
// above the edge. The seam stays registered to the folded facing.
export function zipBend(mesh:SkinnedMesh,pose:LapPose,lower?:BufferGeometry) {
  const g=mesh.geometry,p=g.getAttribute("position"),uv=g.getAttribute("uv"),edge=g.getAttribute("binding");
  const cut=g.getAttribute("draped"),motion=g.getAttribute("clothDelta");
  const palette=waistPalette(mesh.skeleton,pose),cloth=palette.select(g,.918);
  const front=cloth.points.map(pin=>pin.id).filter(i=>uv.getY(i)<.431 && p.getZ(i)>.036 && p.getY(i)<1.138);
  const angle=(i:number)=>azimuth(p.getX(i),p.getZ(i));
  const rim=front.filter(i=>!edge.getX(i)).sort((a,b)=>angle(a)-angle(b));
  const height=new Float32Array(rim.length),distance=new Float32Array(p.count);
  const band:{id:number;a:number;b:number;t:number;rise:number;gain:number}[]=[];
  if(rim.length>1) for(const id of front) {
    if(!edge.getX(id)) continue;
    const x=angle(id);
    let b=1;
    while(b<rim.length-1 && angle(rim[b]!)<x) b++;
    const a=b-1;
    const lo=rim[a]!,hi=rim[b]!;
    const t=clamp((x-angle(lo))/Math.max(.0001,angle(hi)-angle(lo)),0,1);
    const rise=p.getY(id)-lerp(p.getY(lo),p.getY(hi),t);
    distance[id]=rise;
    if(rise<=0 || rise>.106) continue;
    const gain=(1-smooth(rise,.034,.106))*smooth(p.getZ(id),.043,.152);
    band.push({id,a,b,t,rise,gain});
  }
  const pelvis=mesh.skeleton.bones.find(b=>b.name==="Hips")!;
  const chest=mesh.skeleton.bones.find(b=>b.name==="Spine2")!;
  const inverse=new Matrix4(),up=new Vector3(),root=new Vector3(),q=new Vector3();
  const h=(id:number)=>cloth.clothed(id,cut,motion).sub(root).dot(up);
  const under=lower ? palette.select(lower,.656) : undefined;
  const waist=lower ? shell(lower,i=>lower.getAttribute("cutPosition").getY(i)>.847,true) : undefined;
  const hip=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(pelvis)]!;
  const plane=new Matrix4(),back=new Matrix3(),before=new Vector3();
  let lap:ReturnType<typeof lapSurface>|undefined;
  const pressureAt=new Float32Array(waistColumns+1),filtered=pressureAt.slice();
  return ()=>{
    const load=Math.max(pose.roll.z,pose.roll.w);
    if(!load || !band.length) return;
    inverse.copy(mesh.matrixWorld).invert();
    palette.update(inverse);
    root.setFromMatrixPosition(pelvis.matrixWorld).applyMatrix4(inverse);
    up.setFromMatrixPosition(chest.matrixWorld).applyMatrix4(inverse).sub(root).normalize();
    for(let i=0;i<rim.length;i++) height[i]=h(rim[i]!);
    for(const {id,a,b,t,rise,gain} of band) {
      const lie=h(id)-lerp(height[a]!,height[b]!,t);
      const shorten=clamp(.67*rise-lie,0,.016)*gain*load;
      if(!shorten) continue;
      q.fromBufferAttribute(motion,id).addScaledVector(up,shorten);
      motion.setXYZ(id,q.x,q.y,q.z);
    }
    // Measure the bent lap in the moving pelvis frame. Both the
    // folded facing and the zipper follow the corrected edge.
    const pressure=smooth(load,.025,.47);
    if(!lower || !under || !waist || !pressure) return;
    plane.multiplyMatrices(pelvis.matrixWorld,hip);
    back.setFromMatrix4(inverse.multiply(plane));
    palette.update(plane.invert());
    lap??=lapSurface(lower);
    lap.update(under.articulated);
    waist.update(under.articulated);
    pressureAt.fill(0);
    for(const id of front) {
      const hem=1-smooth(distance[id]!,.025,.053);
      if(!hem) continue;
      const v=cloth.clothed(id,cut,motion);
      const u=azimuth(v.x,v.z),r=Math.sqrt(v.x*v.x+(v.z-.025)*(v.z-.025));
      const depth=waist.at(u,v.y)+.01-r;
      if(depth>0) {
        const amount=Math.min(depth,.013)*hem*(1-smooth(v.y-waist.upper(u),.003,.034));
        const j=Math.round(angle(id));
        pressureAt[j]=Math.max(pressureAt[j]!,amount);
      }
    }
    // A single loaded stitch tensions the rest of the doubled tape.
    // Share its load along and above the edge before moving the facing.
    for(let pass=0;pass<3;pass++) {
      for(let i=1;i<waistColumns;i++)
        filtered[i]=.5*pressureAt[i]!+.25*(pressureAt[i-1]!+pressureAt[i+1]!);
      pressureAt.set(filtered);
    }
    for(const id of front) {
      const gain=pressure*(1-smooth(distance[id]!,.002,.146))*smooth(p.getZ(id),.04,.124);
      if(!gain) continue;
      const v=cloth.clothed(id,cut,motion);
      before.copy(v);
      const u=angle(id),j=Math.floor(u);
      const r=Math.max(.056,Math.sqrt(v.x*v.x+(v.z-.025)*(v.z-.025)));
      const factor=lerp(filtered[j]!,filtered[j+1]!,u-j)*gain/r;
      v.x+=v.x*factor;
      v.z+=(v.z-.025)*factor;
      lap.project(v,.009,gain);
      v.sub(before).applyMatrix3(back);
      q.fromBufferAttribute(motion,id).add(v);
      motion.setXYZ(id,q.x,q.y,q.z);
    }
  };
}

// Two loose hems can demand more room than exists between the thighs.
// Reduce both the cut allowance and its dynamic excursion at the inner
// leg. Keep full movement on the front, seat and outer panels.
export function innerShorts(g:BufferGeometry,drape:BufferAttribute) {
  const p=g.getAttribute("position"),uv=g.getAttribute("uv");
  const scale:number[]=[];
  for(let i=0;i<p.count;i++) {
    const x=Math.abs(p.getX(i)),y=p.getY(i);
    if(x>.064 || y<.585 || y>.79 || uv.getY(i)<.431) continue;
    const leg=1-smooth(y,.715,.79);
    scale.push(i,1-.945*leg*(1-smooth(x,.009,.059)));
  }
  const ease=(field:BufferAttribute)=>{
    for(let j=0;j<scale.length;j+=2) {
      const i=scale[j]!,s=scale[j+1]!;
      field.setXYZ(i,s*field.getX(i),s*field.getY(i),s*field.getZ(i));
    }
  };
  ease(drape);
  return ease;
}
