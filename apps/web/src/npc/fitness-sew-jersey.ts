import { getFabricIndex } from "./fitness-fabric-presets";
import { MathUtils, Vector3, type BufferAttribute, type BufferGeometry } from "three";
import { lowerPanel } from "./fitness-underwear";
import { bandAt, sections } from "./fitness-sew";
import { jerseyPressure } from "./fitness-tissue-seat";
import { textiles } from "./fitness-cloth";
import type { Profile } from "./roster";

const {clamp,lerp,smoothstep:smooth}=MathUtils;
type Template={top:boolean;singlet:boolean;edges:[number,number][];indices:number[];distances:number[];points:Vector3[];ring:Set<number>[]};
const square=(x:number)=>x*x;
const bell=(x:number,r:number)=>Math.exp(-square(x/r));

// Fillet a binding by distance along its closed edge. Short edges come
// from intersections with the substrate. Weighting the Laplacian by the
// opposite span avoids bunching at those cut vertices.
function binding(panel:Template,points:Vector3[],normals:Vector3[]) {
  const {edges}=panel;
  const ids=new Map(edges.map(([a,b],i)=>[a,i]));
  const next=edges.map(([,b])=>ids.get(b)!);
  const prev:number[]=[];
  next.forEach((id,i)=>{prev[id]=i;});
  const result=edges.map(()=>new Vector3());
  const old=edges.map(([a])=>points[a]!.clone());
  const t=new Vector3(),delta=new Vector3();
  const left=new Vector3(),right=new Vector3();
  function along(i:number,order:number[],length:number,to:Vector3) {
    let id=i;
    for(let step=0;step<edges.length;step++) {
      const a=points[edges[id]![0]]!;
      id=order[id]!;
      const b=points[edges[id]![0]]!,span=a.distanceTo(b);
      if(span>length) return to.lerpVectors(a,b,length/span);
      length-=span;
    }
    return to.copy(points[edges[i]![0]]!);
  }
  for(let pass=0;pass<7;pass++) {
    for(let i=0;i<edges.length;i++) {
      const id=edges[i]![0],p=points[id]!,v=result[i]!;
      const a=points[edges[prev[i]!]![0]]!,b=points[edges[next[i]!]![0]]!;
      const na=a.distanceTo(p),nb=b.distanceTo(p);
      const axis=normals[id]!;
      t.lerpVectors(a,b,na/Math.max(1.e-8,na+nb)).sub(p);
      if(pass<3) {
        // A clipped triangle can leave a run of tiny edges right
        // beside a much longer span. Sample equal cloth lengths on
        // both sides before smoothing those contact points.
        const r=p.y>1.245 ? .014 : .010;
        along(i,prev,r,left);
        along(i,next,r,right);
        t.lerp(left.add(right).multiplyScalar(.5).sub(p),.84);
      }
      t.addScaledVector(axis,-.88*t.dot(axis));
      v.copy(p).addScaledVector(t,.71);
      delta.subVectors(v,old[i]!).clampLength(0,p.y>1.245 ? .0053 : .0036);
      v.copy(old[i]!).add(delta);
    }
    edges.forEach(([a],i)=>points[a]!.copy(result[i]!));
  }
  // A strap can run a fraction of a millimetre from the next vertex.
  // Carry the edge motion into the knit, attenuated over a 6 mm length.
  // Use cloth distance so the two sides of a fold remain independent.
  const shift=new Float32Array(3*points.length);
  edges.forEach(([a],i)=>delta.subVectors(points[a]!,old[i]!).toArray(shift,3*a));
  const rows:number[]=[];
  for(let i=0;i<points.length;i++) {
    if(ids.has(i) || panel.distances[i]!>.035) continue;
    rows.push(i);
  }
  const nextShift=shift.slice();
  for(let pass=0;pass<8;pass++) {
    for(const i of rows) {
      t.setScalar(0);
      let mass=1/.006;
      for(const j of panel.ring[i]!) {
        const w=1/Math.max(.00001,panel.points[i]!.distanceTo(panel.points[j]!));
        t.addScaledVector(delta.fromArray(shift,3*j),w);
        mass+=w;
      }
      t.multiplyScalar(1/mass).toArray(nextShift,3*i);
    }
    shift.set(nextShift);
  }
  for(const i of rows) points[i]!.add(delta.fromArray(shift,3*i));
}

// Cut in the grain of the cloth. Distance around the body is measured
// on the two belt lines and along the convex sections that join them.
// Keep each inseam on its own leg. The gusset connects both centres
// gradually so the cloth can stretch as the legs separate.
export function fitJersey(panel:Template,anchors:Vector3[],normals:Vector3[],chart:BufferAttribute,
  profile:Profile,support:number,lower?:BufferGeometry) {
  const {top,singlet,indices}=panel;
  const start=singlet ? .977 : top ? 1.167 : .815;
  const finish=top ? 1.324 : 1.026;
  const bands=sections(anchors,indices,start,finish,.012);
  const tape=bandAt(bands);
  const legs=top ? [] : [1,-1].map(sign=>bandAt(sections(anchors,indices,.67,.829,.022,sign)));
  // The top of a shaped belt can be an isolated rear arc. Require the
  // section to surround the torso axis before it can support the hem.
  // A moving centre at that last arc can point a radial query sideways.
  const under=lower?.index ? bandAt(sections(lower.getAttribute("position"),lower.index.array,.958,1.058,.012,0,.025)) : undefined;
  const fabric=textiles[getFabricIndex(profile,top ? "top" : "bottom")]!;
  const give=[0,-.0017,.0027,.0054][profile.ease]!;
  const {pressure,stiffness,shortening}=jerseyPressure(profile.ease,fabric.weft,lowerPanel(profile)?.take);
  const shrinkage=singlet ? .015*pressure : top ? (.038+.044*support)*pressure : shortening;
  const point=new Vector3();
  const values=new Float32Array(anchors.length),initial=anchors.map(q=>q.clone());
  const s=top ? .62+.39*support : .83;
  const height=singlet ? 1.166 : top ? 1.20 : .978;
  // A circumferential panel takes the shortest path around the
  // underlying form. A one-sided tether preserves seam registration.
  for(let i=0;i<anchors.length;i++) {
    const p=anchors[i]!,ax=Math.abs(p.x),y=p.y;
    const neutral=panel.points[i]!;
    const elastic=singlet ? 0 : top ? 1-smooth(neutral.y,1.176,1.218)
      : smooth(neutral.y,.914,1.008);
    const shoulder=top ? smooth(neutral.y,1.322,1.428) : 0;
    const ring=tape(p);
    if(!ring) continue;
    const t=top ? 1 : smooth(y,.773,.882);
    let side=Math.min(ring.length,ring.girth-ring.length);
    let u=2*side/ring.girth;
    if(!top && t<1) {
      const leg=legs[Number(p.x<0)]!(p);
      if(leg) {
        // Start at the inseam so the fibre direction stays regular on
        // the front and the stripe continues over the side of the leg.
        const angle=MathUtils.euclideanModulo((p.x>0 ? 1 : -1)*leg.length/leg.girth+.25,1);
        u=lerp(angle,u,t);
        side=lerp(angle*leg.girth,side,t);
      }
    }
    const upper=top ? 1-smooth(y,1.29,1.45) : 1;
    // Worn lengths differ from flat lengths. The underband and shorts
    // waistband use a shorter doubled strip. A shoulder bridge leaves
    // room for the opposing load as the arm moves above the head.
    const width=1-shrinkage*(1+.37*elastic-.38*shoulder);
    chart.setXYZW(i,side*width,(y-height)*(1-shrinkage*.46),u,1/width-1);
    if(!upper) continue;
    const rise=singlet ? smooth(y,1.002,1.206) : 1;
    const fold=singlet ? bell(y-1.082,.104) : top ? bell(y-1.25,.058) : bell(y-.903,.063);
    const middle=1-smooth(ax,.048,.149);
    const span=singlet ? 1 : (top ? .28+.64*middle : .26+.53*middle)*t;
    const gain=span*s*(.87+.19*stiffness);
    const cut=smooth(panel.distances[i]!,0,singlet ? .018 : .01);
    // A tape around the full torso is not a contact surface for the
    // open armhole. Ease the contour back to its registered binding.
    const inset=singlet ? lerp(1,cut,smooth(y,1.123,1.269)) : cut;
    const cap=singlet ? .022-.012*smooth(y,1.188,1.364) : .0066+.002*support*middle;
    const extra=singlet ? .0035+.002*(1-rise)+.0035*fold : .00057+.00085*fold*middle;
    const seam=smooth(panel.distances[i]!,.002,.013);
    const cup=top && !singlet ? smooth(p.z,.079,.123)*bell(y-1.268,.061)*bell(ax-.083,.062) : 0;
    const cradle=cup*(.0013+.0017*(1-support));
    const clearance=extra+give*(singlet ? 1 : .46)+cradle;
    let lift=clamp(Math.max(0,ring.offset)*gain+clearance,0,cap)*inset*upper;
    lift*=1-elastic*(1-seam)*.84;
    if(singlet && y<1.132) {
      // Layer the hem over the fitted shorts, suit waist or trousers.
      // Continue the support above the waistband to avoid a shelf.
      const inner=under?.(p),contact=1-smooth(y,1.036,1.132);
      const hem=.0023+.57*Math.max(0,ring.offset);
      const outside=Math.min(.053,inner ? Math.max(hem,inner.offset+.0035) : hem);
      const lip=1-smooth(panel.distances[i]!,0,.038);
      lift=Math.max(lerp(lift,Math.min(lift,outside+.0006),lip),outside*contact);
    }
    values[i]=lift;
    p.x+=ring.ux*lift;
    p.z+=ring.uz*lift;
  }
  // Low bending stiffness in the knitted fabric, higher stiffness in
  // the doubled waistband. Smooth only the correction over the anchor.
  const count=anchors.length;
  const estimate=new Float32Array(count),mass=new Float32Array(count);
  const buf=values.slice();
  for(let pass=0;pass<3;pass++) {
    mass.fill(0);
    estimate.fill(0);
    for(let k=0;k<indices.length;k+=3) {
      for(let i=0;i<3;i++) {
        const a=indices[k+i]!,b=indices[k+(i+1)%3]!;
        const w=1/(initial[a]!.distanceToSquared(initial[b]!)+.000055);
        mass[a]=mass[a]!+w;
        estimate[a]=estimate[a]!+w*buf[b]!;
      }
    }
    for(let i=0;i<count;i++) {
      const weight=top ? .46 : .52;
      if(mass[i]!>0) buf[i]=lerp(buf[i]!,estimate[i]!/mass[i]!,weight);
    }
  }
  for(let i=0;i<count;i++) {
    const p=anchors[i]!,ring=tape(initial[i]!);
    if(!ring) continue;
    const shift=Math.max(-.0011,buf[i]!-values[i]!);
    point.set(ring.ux,0,ring.uz);
    if(!top && p.y<.903 && Math.abs(initial[i]!.x)<.058) {
      // A tape around both hips points into the leg where the two
      // thighs meet. Continue the inner seam from its local support
      // until the normal turns towards the outer panel.
      const medial=(1-smooth(Math.abs(initial[i]!.x),.022,.058))*(1-smooth(p.y,.855,.903));
      const inner=1-smooth(normals[i]!.dot(point),-.015,.41);
      p.addScaledVector(point,-medial*inner*(values[i]!+shift));
    }
    p.addScaledVector(point,shift);
  }
  // Fair the recovered seam direction. The cross-grain changes fast
  // where the two leg charts join at the hip. Smooth over an arc, not
  // across the front and back of the inseam.
  const seam=Float32Array.from({length:count},(_,i)=>chart.getZ(i));
  const next=seam.slice();
  for(let pass=0;pass<5;pass++) {
    for(let i=0;i<count;i++) {
      const p=initial[i]!,a=seam[i]!;
      let sum=0,total=0;
      for(const j of panel.ring[i]!) {
        const other=initial[j]!,b=seam[j]!;
        if(Math.abs(a-b)>.24 || p.x*other.x<0) continue;
        const w=1/Math.max(.003,p.distanceTo(other));
        sum+=b*w;
        total+=w;
      }
      next[i]=total ? lerp(a,sum/total,.63) : a;
    }
    seam.set(next);
  }
  for(let i=0;i<count;i++) chart.setZ(i,seam[i]!);
  binding(panel,anchors,normals);
}
