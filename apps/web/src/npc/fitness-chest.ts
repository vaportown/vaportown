import { MathUtils, Vector3, type BufferGeometry, type Skeleton } from "three";
import { torso } from "./fitness-sew-bodice";
import { adiposity } from "./fitness-physique";
import { braFor, supportLine } from "./fitness-underwear";
import { trackerTop } from "./fitness-patterns";
import type { Profile } from "./roster";

const bell=(q:number,r:number)=>Math.exp(-q*q/(r*r));
const smooth=MathUtils.smoothstep;

// The fitted underband compresses a narrow strip of the lower thorax.
// Let its edges and the less constrained upper panel take up displacement.
// The distribution is an artistic model informed by cross-section scans
// (Gorea et al., 3DBODY.TECH 2016), not a pressure or size assessment.
export function chestSupport(g:BufferGeometry,soften:(pressure:number)=>void) {
  const rest=g.getAttribute("headRest"),pos=g.getAttribute("position"),fade=g.getAttribute("fade");
  const selected=new Uint8Array(pos.count);
  const give=new Float32Array(3*pos.count);
  const patch:number[]=[],section:number[]=[];
  const landmarks:number[]=[];
  for(let i=0;i<pos.count;i++) {
    const y=rest.getY(i);
    if(y<=1.071 || y>=1.414 || !fade.getX(i)) continue;
    selected[i]=1;
    patch.push(i);
    if(Math.abs(y-1.185)<.023) section.push(i);
    if(Math.abs(Math.abs(rest.getX(i))-.08)<=.026 && Math.abs(y-1.269)<=.027 && rest.getZ(i)>=.154)
      landmarks.push(i);
  }
  const faces:number[]=[];
  const ix=g.index!;
  for(let i=0;i<ix.count;i+=3) {
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    if(selected[a] || selected[b] || selected[c]) faces.push(a,b,c);
  }
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),area=new Vector3(),d=new Vector3(),sum=new Vector3();
  // The boundary of this patch is fixed. The difference in oriented
  // tetrahedra gives the swept volume. Its directional derivative is
  // the face area vector dotted with the mean motion on the triangle.
  // Both sums omit the same factor 1/6.
  let slope=0;
  function volume(gradient:boolean) {
    slope=0;
    let total=0;
    for(let t=0;t<faces.length;t+=3) {
      const u=faces[t]!,v=faces[t+1]!,w=faces[t+2]!;
      a.fromBufferAttribute(pos,u);
      b.fromBufferAttribute(pos,v).sub(a);
      c.fromBufferAttribute(pos,w).sub(a);
      area.crossVectors(b,c);
      a.y-=1.262;
      total+=a.dot(area);
      if(gradient) {
        sum.fromArray(give,3*u).add(d.fromArray(give,3*v)).add(d.fromArray(give,3*w));
        slope+=area.dot(sum);
      }
    }
    return total;
  }
  // Track the same two patches before and after fitting the cups.
  // The widest horizontal section can change as the fabric gathers.
  function height() {
    let sum=0;
    for(const i of landmarks) sum+=pos.getY(i);
    return landmarks.length ? sum/landmarks.length : 0;
  }
  return (profile:Profile,pressure:number)=>{
    const start=height();
    const vest=profile.top===trackerTop;
    const fat=adiposity(profile),fullness=.46*fat+.54*profile.chest/3;
    // Separate upward sling tension, inward guidance and compression.
    // A moulded cup carries weight below its high point. A soft knit
    // spreads the load and a strapless band relies more on the wings.
    // The directions follow the section changes in DOI 10.3390/ijerph20053856.
    // Metres here are tunable displacements on this rig.
    const cup=braFor(profile.top)?.kind;
    const rise=cup==="contour" ? .0215 : cup==="longline" ? .0203 :
      cup==="rib" ? .0146 : cup==="bandeau" ? .0118 : .009;
    const guide=cup==="contour" ? .018 : cup==="rib" ? .011 : cup==="bandeau" ? .012 : .014;
    const close=cup==="contour" ? .46 : cup==="longline" ? .78 : cup==="rib" ? .66 : 1;
    const target=volume(false);
    // The spine sits behind the centre of the band. Fit this axis
    // again when the rib cage or abdominal projection changes.
    let low=Infinity,high=-Infinity;
    for(const i of section) {
      low=Math.min(low,pos.getZ(i));
      high=Math.max(high,pos.getZ(i));
    }
    const center=(low+high)*.5;
    for(const i of patch) {
      const x=rest.getX(i),y=rest.getY(i),z=rest.getZ(i);
      const ax=Math.abs(x),sign=Math.sign(x);
      const k=fade.getX(i)!*smooth(y,1.071,1.115)*(1-smooth(y,1.365,1.414));
      const front=smooth(z,.063,.139);
      const side=smooth(ax,.081,.149);
      const band=y-supportLine(profile.top,ax,z);
      const radius=vest ? .020 : .024;
      const belt=bell(band,radius);
      const release=bell(band+.039,.026)+.62*bell(band-.041,.023);
      const squeeze=k*pressure*(.026+.013*fat)*(.74+.26*smooth(ax,.051,.133));
      const load=squeeze*(belt-.16*release);
      a.fromBufferAttribute(pos,i);
      a.x-=load*a.x;
      a.z-=load*(a.z-center);
      if(!profile.sex) {
        const pad=k*front*bell(y-1.269,.082);
        const outer=bell(ax-.116,.05)*smooth(ax,.012,.081);
        const hold=bell(ax-.084,.074);
        const gravity=bell(y-1.264,.081);
        // Guide the material towards the bridge, lifting from below.
        // The front panel resists projection around the moving patch.
        a.x-=sign*pad*pressure*guide*outer;
        a.y+=pad*pressure*(rise+.012*fullness)*hold;
        a.z+=pad*(((.011+.007*close)+.005*pressure)*bell(x,.047)
          -(.008+pressure*.009)*bell(ax-.127,.038)
          +.012*bell(ax-.084,.068)*bell(y-1.222,.032)
          +pressure*(.0042*fullness*bell(y-1.325,.04)-close*(.003+.003*fullness)*hold*gravity));
      }
      pos.setXYZ(i,a.x,a.y,a.z);

      // Do not refill the area under the elastic. Free material at the
      // upper and lateral boundaries accepts most of the return flow.
      const upper=bell(y-1.334,.041)*front*bell(ax-.059,.096);
      const flank=bell(y-1.25,.077)*side*bell(z-.064,.098);
      const weight=k*(1-smooth(belt,.065,.73))*(.82*release+.82*flank+1.35*upper);
      d.set(x,0,z-center).normalize().multiplyScalar(weight).toArray(give,3*i);
    }
    soften(profile.sex ? .05 : pressure);
    for(let step=0;step<4;step++) {
      const delta=target-volume(true);
      if(Math.abs(delta)<1.e-8 || Math.abs(slope)<1.e-10) break;
      const amount=MathUtils.clamp(delta/slope,-.009,.009);
      for(const i of patch) {
        a.fromBufferAttribute(pos,i).addScaledVector(d.fromArray(give,3*i),amount);
        pos.setXYZ(i,a.x,a.y,a.z);
      }
    }
    return height()-start;
  };
}

// A shirt has its own neutral mesh. Removing the torso fragments below
// its surface can otherwise mask a large sizing error. Follow a pressed
// envelope of the supported torso, including the bridge across the front.
// Leave the shoulder attachment and the waist seam at their sewn lengths.
export function gradeJersey(g:BufferGeometry,body:BufferGeometry,skeleton:Skeleton,p:Profile) {
  const loft=[1,.76,1.23,1.55][p.ease]!;
  const fit=torso(body,skeleton,loft);
  const vertices=g.getAttribute("position"),q=new Vector3();
  const gap=[.0085,.0052,.014,.022][p.ease]!;
  for(let i=0;i<vertices.count;i++) {
    q.fromBufferAttribute(vertices,i);
    const y=q.y,x=Math.abs(q.x);
    const band=smooth(y,1.064,1.207)*(1-smooth(y,1.361,1.438));
    const across=(1-smooth(x,.135,.203))*smooth(q.z,.039,.091);
    const w=band*across;
    if(w===0) continue;
    const at=fit(q);
    if(!at) continue;
    const space=gap+at.offset;
    // Pull surplus in gently. Positive pressure needs full clearance.
    const rise=.5*(space+Math.hypot(space,.004));
    const move=w*MathUtils.clamp(rise+.48*(space-rise),-.025,.064);
    q.x+=move*at.ux;
    q.z+=move*at.uz;
    vertices.setXYZ(i,q.x,q.y,q.z);
  }
  vertices.needsUpdate=true;
}
