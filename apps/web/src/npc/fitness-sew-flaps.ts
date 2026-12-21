import { limitPress } from "./fitness-sew-press";
import { panelContact } from "./fitness-sew-surface";
import { Box3, BufferAttribute, MathUtils, Vector3, type BufferGeometry, type Skeleton } from "three";

const smooth=MathUtils.smoothstep;

// The work coat uses a single atlas, including two flaps on each side
// rotated by a quarter turn. Identify whole cut pieces before working
// in the fitted metric, so changing the chest size cannot switch a
// pocket into a different role. Keep the shirt tag used by the stand.
export function workPieces(g:BufferGeometry,groups:Uint32Array,weld:number[]) {
  const p=g.getAttribute("position"),uv=g.getAttribute("uv"),cut=g.getAttribute("panelCut");
  const chart=new BufferAttribute(new Float32Array(4*p.count),4);
  const parts:Array<{uv:Box3;space:Box3;grain:Box3}>=[];
  const q=new Vector3();
  for(let i=0;i<p.count;i++) {
    const group=groups[i]!;
    const patch=parts[group]??={uv:new Box3(),space:new Box3(),grain:new Box3()};
    patch.uv.expandByPoint(q.set(uv.getX(i)*4,uv.getY(i)*3,0));
    patch.space.expandByPoint(q.fromBufferAttribute(p,i));
    patch.grain.expandByPoint(q.fromBufferAttribute(cut,i));
  }
  const role=parts.map(({uv,space})=>{
    const {x:w,y:h}=uv.getSize(q);
    if(w>.15 && h<.12) return 5;
    if(w<.088 && h<.115) return w<.048 || h<.036 ? 6 : 3;
    if(w<.087) return 4;
    if(w<.13) return 5;
    return Math.abs(space.getCenter(q).x)>.276 ? 1 : 2;
  });
  const centers=parts.map(part=>part.grain.getCenter(new Vector3()));
  let flap=1.23;
  for(const [index,patch] of parts.entries())
    if(role[index]===6) flap=Math.max(flap,patch.space.max.y);
  for(let i=0;i<p.count;i++) {
    const id=role[groups[i]!]!;
    const c=centers[groups[i]!]!;
    chart.setXYZW(i,cut.getX(i)-c.x,cut.getY(i)-c.y,id===1 ? .191 : cut.getZ(i),id);
  }
  // Several edges inside the sleeve are atlas splits. Only the
  // edge sewn to the front or back carries an armhole seam. Code
  // this distance above the range used for the recessed wrist.
  const backing=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++) if(chart.getW(i)===2) backing[weld[i]!]=1;
  for(let i=0;i<p.count;i++) if(chart.getW(i)===1 && backing[weld[i]!]) chart.setZ(i,.17);
  // A folded pocket edge can have several very short rows before
  // the first full triangle. Carry seam distance across those rows
  // so a parallel line of topstitching stays on the face.
  const ix=g.index!.array;
  for(let pass=0;pass<5;pass++) {
    const step=pass%2 ? -1 : 1;
    for(let k=step===1 ? 0 : ix.length-1;k>=0 && k<ix.length;k+=step) {
      const i=ix[k]!,j=ix[k%3===2 ? k-2 : k+1]!;
      if(chart.getZ(i)===chart.getZ(j)) continue;
      const x=chart.getX(i)-chart.getX(j),y=chart.getY(i)-chart.getY(j);
      const d=chart.getZ(j)-chart.getZ(i);
      if(x*x+y*y>=d*d) continue;
      const span=Math.sqrt(x*x+y*y);
      if(d>0) chart.setZ(j,chart.getZ(i)+span);
      else chart.setZ(i,chart.getZ(j)+span);
    }
  }
  g.setAttribute("panelCut",chart);
  return {chart,flap};
}

// The flap and patch close a hole in the source front. They share
// stitches with the front and each other. Lift should spread through
// the yoke, not stretch the two plies apart at their lower edge.
export function bracePockets(g:BufferGeometry,skeleton:Skeleton,flap:number) {
  const p=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
  const shoulder=skeleton.bones.map(b=>b.name.endsWith("Shoulder"));
  const arm=skeleton.bones.map(b=>b.name.endsWith("Arm"));
  const spine=skeleton.bones.findIndex(b=>b.name==="Spine2");
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i),z=p.getZ(i);
    if(y<1.14 || y>flap+.131 || z<.043) continue;
    const top=1-smooth(y,flap-.024,flap+.131);
    const chest=smooth(z,.043,.132)*(1-smooth(Math.abs(p.getX(i)),.209,.291));
    const hold=.948*chest*top*smooth(y,1.14,1.214);
    let row=-1;
    for(let j=0;j<4;j++) if(ids.getComponent(i,j)===spine) row=j;
    if(row<0) continue;
    let shift=0;
    for(let j=0;j<4;j++) {
      const weight=w.getComponent(i,j),bone=ids.getComponent(i,j);
      const amount=hold*(shoulder[bone] ? 1 : arm[bone] ? 1-smooth(weight,.022,.142) : 0);
      shift+=weight*amount;
      w.setComponent(i,j,weight*(1-amount));
    }
    w.setComponent(i,row,w.getComponent(i,row)+shift);
  }
  w.needsUpdate=true;
}


// Reserve room for the shirt under the coat fronts. The sleeves are
// joined to the same front opening as the folded pockets. Spread any
// contact correction across a strip of the panel before turning the
// lapel over it, keeping adjacent seam copies coincident.
export function fitFronts(g:BufferGeometry,chart:BufferAttribute,weld:number[]) {
  const p=g.getAttribute("position");
  const inside=panelContact(g,p,1.14,1.48,.263,i=>chart.getW(i)===5);
  const q=new Vector3(),n=new Vector3();
  const row=(i:number)=>(p.getY(i)-1.159)*84;
  const load=new Float32Array(25);
  for(let i=0;i<p.count;i++) {
    const part=chart.getW(i);
    if(part!==2 && part!==3 && part!==6) continue;
    const j=Math.round(row(i));
    if(j<0 || j>=load.length || p.getZ(i)<.071 || Math.abs(p.getX(i))>.164) continue;
    q.fromBufferAttribute(p,i);
    n.set(q.x*.48,0,q.z-.021).normalize();
    const found=inside(q,n);
    if(!found) continue;
    const d=q.sub(found.point).dot(n);
    load[j]=Math.max(load[j]!,Math.min(.013,.0095-d));
  }
  const pressure=load.slice();
  for(let i=0;i<load.length;i++) for(let j=0;j<load.length;j++)
    pressure[i]=Math.max(pressure[i]!,load[j]!*(1-smooth(Math.abs(i-j),.5,5.5)));
  for(let i=0;i<p.count;i++) {
    const part=chart.getW(i),v=row(i);
    if(part===5 || v<0 || v>=load.length-1) continue;
    q.fromBufferAttribute(p,i);
    const j=Math.floor(v),f=v-j;
    const distance=pressure[j]!*(1-f)+pressure[j+1]!*f;
    const gain=smooth(q.z,.055,.126)*(1-smooth(Math.abs(q.x),.137,.205))*
      smooth(v,0,4)*(1-smooth(v,20,24));
    const turn=part===4 ? .0051+.0052*(1-smooth(q.y,1.286,1.351)) : 0;
    if(!gain || !(distance+turn)) continue;
    n.set(q.x*.48,0,q.z-.021).normalize();
    q.addScaledVector(n,(distance+turn)*gain);
    p.setXYZ(i,q.x,q.y,q.z);
  }
  pressFlaps(g,weld,inside);
  p.needsUpdate=true;
}

// Press the lower edge of each chest flap onto the pocket. Sample the
// cloth on either side of the turn, preserving a shallow rounded seam.
// Use radial rays on the outside, where a depth along z alone would
// leave a ridge at the lateral corner of a fitted pocket.
function pressFlaps(g:BufferGeometry,weld:number[],inside:ReturnType<typeof panelContact>) {
  const chart=g.getAttribute("panelCut"),p=g.getAttribute("position");
  const part=(i:number)=>Math.round(chart.getW(i));
  const front=(i:number)=>part(i)===2 || part(i)===3 || part(i)===6;
  const outer=panelContact(g,p,1.141,1.403,.279,front);
  const rows:number[]=[],angles:number[]=[];
  for(let i=0;i<p.count;i++) if(part(i)===6 && p.getY(i)>1.146) {
    rows.push(p.getY(i));
    angles.push(Math.atan2(p.getX(i),p.getZ(i)-.023));
  }
  if(!rows.length) return;
  const q=new Vector3(),n=new Vector3();
  const pressure=new Float64Array(weld.length),room=new Float64Array(weld.length);
  for(let i=0;i<p.count;i++) {
    if(!front(i) || weld[i]!==i) continue;
    q.fromBufferAttribute(p,i);
    const h=q.y;
    if(h<1.156 || h>1.356 || q.z<.096) continue;
    const angle=Math.atan2(q.x,q.z-.023);
    let seam=Infinity,nearest=Infinity;
    // The corner rises on a broad chest. Fit the low envelope of
    // the folded flap in the same angular section as the sample.
    for(let j=0;j<angles.length;j++) {
      const distance=Math.abs(angles[j]!-angle);
      nearest=Math.min(nearest,distance);
      seam=Math.min(seam,rows[j]!+.26*distance*distance);
    }
    const d=h-seam;
    const fade=1-smooth(nearest,.036,.111);
    const gain=smooth(d,-.021,-.006)*(1-smooth(d,.008,.022))*fade;
    if(!gain) continue;
    n.set(q.x,0,q.z-.023).normalize();
    q.y=seam-.021;
    const below=outer(q,n);
    q.y=seam+.022;
    const above=outer(q,n);
    q.y=h;
    if(!below || !above) continue;
    const relief=n.dot(q)-MathUtils.lerp(n.dot(below.point),n.dot(above.point),(d+.021)/.043);
    const rise=Math.max(0,Math.abs(relief)-.0011);
    const amount=gain*Math.sign(relief)*Math.min(.0046,1.19*(rise-.00078*Math.tanh(rise/.00078)));
    const shirt=inside(q,n);
    room[i]=shirt ? Math.max(0,n.dot(q)-n.dot(shirt.point)-.00425) : .005;
    pressure[i]=MathUtils.clamp(amount,-.00194,room[i]!);
  }

  limitPress(g,weld,room,.328,pressure);
  for(let i=0;i<weld.length;i++) {
    const d=pressure[weld[i]!]!;
    if(!d) continue;
    q.fromBufferAttribute(p,i);
    n.set(q.x,0,q.z-.023).normalize();
    q.addScaledVector(n,-d);
    p.setXYZ(i,q.x,q.y,q.z);
  }
}
