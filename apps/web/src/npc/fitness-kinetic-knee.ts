import { MathUtils, Matrix4, Vector3, type Vector4, type SkinnedMesh } from "three";
import { patellaSpan } from "./fitness-knee-light";
import { thighShare } from "./fitness-kinetic-adductors";

const smooth=MathUtils.smoothstep;
const limit=.047,low=.172,high=.806;
const v=()=>new Vector3();
type Field={sample(p:Vector3,out:Vector3):Vector3};
type Vertex={r:Vector3;p:Vector3;d:Vector3;w:number[]};
type Boundary={a:Vertex;b:Vertex;x:Vertex;mix:number};

function vertex(r:Vector3):Vertex {
  return {r,p:v(),d:v(),w:new Array<number>(10).fill(0)};
}

// Cut a closed material section through the fitted leg. The end caps
// follow the edge intersections, including a shortened or extended
// knee. This section is for volume integration only. It is not drawn.
function section(mesh:SkinnedMesh,sign:number,names:number[],base:SkinnedMesh) {
  // Subdivision preserves the original vertex IDs. Read the positions and
  // weights of the fitted surface at those IDs, and integrate on the coarser
  // triangles to keep the cost independent of the display tessellation.
  const g=mesh.geometry,ix=base.geometry.index!,p=g.getAttribute("position");
  const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const points:Vertex[]=[],tri:Vertex[]=[],rim:Boundary[]=[];
  const slots=new Map<number,Vertex>();
  const caps=[vertex(v()),vertex(v())],counts=[0,0];
  function point(i:number) {
    let site=slots.get(i);
    if(site) return site;
    site=vertex(v().fromBufferAttribute(p,i));
    for(let k=0;k<4;k++) {
      const m=names.indexOf(ids.getComponent(i,k));
      if(m>=0) site.w[m]=site.w[m]!+weights.getComponent(i,k);
    }
    slots.set(i,site);
    points.push(site);
    return site;
  }
  for(let k=0;k<ix.count;k+=3) {
    const i=ix.getX(k),j=ix.getX(k+1),m=ix.getX(k+2);
    const min=Math.min(p.getY(i),p.getY(j),p.getY(m)),max=Math.max(p.getY(i),p.getY(j),p.getY(m));
    if(max<=low || min>=high || sign*(p.getX(i)+p.getX(j)+p.getX(m))<=0) continue;
    const a=point(i),b=point(j),c=point(m);
    if(min>=low && max<=high) {
      tri.push(a,b,c);
      continue;
    }
    const top=max>high,h=top ? high : low;
    const face=[a,b,c],cut:Vertex[]=[];
    let enter:Vertex|undefined,exit:Vertex|undefined;
    for(let s=0;s<3;s++) {
      const a=face[s]!,b=face[(s+1)%3]!;
      const inside=top ? a.r.y<=h : a.r.y>=h;
      if(inside) cut.push(a);
      if(inside===(top ? b.r.y<=h : b.r.y>=h)) continue;
      const mix=(h-a.r.y)/(b.r.y-a.r.y);
      const x=vertex(a.r.clone().lerp(b.r,mix));
      rim.push({a,b,x,mix});
      cut.push(x);
      if(inside) exit=x;
      else enter=x;
    }
    for(let n=2;n<cut.length;n++) tri.push(cut[0]!,cut[n-1]!,cut[n]!);
    if(enter && exit) {
      const id=top ? 1 : 0;
      const center=caps[id]!;
      center.r.add(enter.r);
      counts[id]=counts[id]!+1;
      tri.push(enter,exit,center);
    }
  }
  for(let i=0;i<2;i++) caps[i]!.r.divideScalar(Math.max(counts[i]!,1));
  const cross=v();
  const volume=(key:"p"|"r")=>{
    let sum=0;
    for(let k=0;k<tri.length;k+=3) {
      sum+=tri[k]![key].dot(cross.crossVectors(tri[k+1]![key],tri[k+2]![key]));
    }
    return sum;
  };
  // The support plane is shared with the shader. Its clamp is nonlinear,
  // so evaluate it independently at each trial width.
  const rest=volume("r");
  const moved=points.map(v);
  function residual(width:number,ground:number) {
    for(let i=0;i<points.length;i++) {
      const {r,p,d}=points[i]!;
      p.copy(moved[i]!).addScaledVector(d,width);
      const h=p.y-ground;
      if(r.y>.31 && r.y<.673 && h<.014) p.y=ground+.001+.013*Math.exp((h-.014)/.013);
    }
    for(const {a,b,x,mix} of rim) x.p.copy(a.p).lerp(b.p,mix);
    caps[0]!.p.setScalar(0);caps[1]!.p.setScalar(0);
    for(const {x} of rim) caps[x.r.y>.5 ? 1 : 0]!.p.add(x.p);
    for(let i=0;i<2;i++) caps[i]!.p.divideScalar(Math.max(1,counts[i]!*2));
    return volume("p")-rest;
  }
  function width(ground:number) {
    for(let i=0;i<points.length;i++) moved[i]!.copy(points[i]!.p);
    const c=residual(0,ground);
    if(c>=0) return 0;
    // Approximate the signed volume residual with a quadratic from the
    // three trial widths. Use the bounded positive root nearest zero.
    const mid=residual(limit*.5,ground),end=residual(limit,ground);
    const a=2*(c+end-2*mid),b=end-c-a;
    if(b<=1.e-8 || end<=0) return end>c ? limit : 0;
    return MathUtils.clamp(-2*c/(b+Math.sqrt(Math.max(0,b*b-4*a*c))),0,1)*limit;
  }
  return {points,width};
}

const bell=(x:number)=>Math.exp(-x*x);
function hinge(side:number,matrix:Matrix4) {
  const axis=v(),normal=v(),origin=v(),across=v(),lower=v();
  const tmp=v(),a=v(),b=v(),forward=v();
  const id=side===1 ? 1 : 0;
  let source:SkinnedMesh,base:SkinnedMesh,names:number[],mesh:ReturnType<typeof section>|undefined;
  let center=0,amount=0,width=0;
  function fit(body:SkinnedMesh,bones:number[],surface:SkinnedMesh) {
    source=surface; base=body; names=bones; mesh=undefined;
    amount=width=matrix.elements[3]=matrix.elements[11]=0;
    center=v().setFromMatrixPosition(body.skeleton.boneInverses[bones[6+id]!]!.clone().invert()).y;
  }
  // Press each side out of its opposite half-space around the curved
  // neutral plane. The displaced tissue spreads across and along the leg.
  // kneeContact below implements the same map at each visible vertex.
  function project(r:Vector3,p:Vector3,d:Vector3) {
    const h=r.y-center,x=Math.abs(r.x);
    const dx=p.x-origin.x,dy=p.y-origin.y,dz=p.z-origin.z;
    const t=dx*axis.x+dy*axis.y+dz*axis.z;
    if(t<=-.074 || t>=.515 || h<=-.356 || h>=.414) {
      d.setScalar(0);
      return 0;
    }
    const w=dx*across.x+dy*across.y+dz*across.z,n=dx*normal.x+dy*normal.y+dz*normal.z;
    const outer=smooth(x,.003,.051);
    const active=smooth(t,-.047,.041)*(1-smooth(t,.365,.515))*(1-smooth(Math.abs(w),.083,.189))
      *outer*smooth(h,-.356,-.271)*(1-smooth(h,.256,.414));
    const centerLine=-.009*smooth(t,.022,.18)-.029*smooth(t,.163,.34)+.012*smooth(t,.343,.46)
      +.009*smooth(Math.abs(w),.006,.108)*smooth(t,.0,.11);
    const y=n-centerLine;
    const blend=smooth(h,-.043,.043);
    const offset=!active ? 0 : blend===1 ? compression(y) : !blend ? -compression(-y) :
      blend*compression(y)-(1-blend)*compression(-y);
    // The broad contact kernel can leave a tunnel between the
    // hamstrings and calf near the crease. Compress the remaining
    // signed distance monotonically on each side of the common plane,
    // then include this change in the integral that sets leg width.
    const push=amount*active*offset,wall=y+push;
    const close=smooth(amount,.21,.944)*smooth(t,-.012,.042)*(1-smooth(t,.106,.192))
      *(.76+.24*smooth(Math.abs(w),.010,.067))*(1-smooth(Math.abs(w),.102,.15))
      *(1-smooth(Math.abs(h),.14,.248));
    const settle=.713*wall*close*(1-smooth(Math.abs(wall),.005,.042));
    if(t>=.47 || h>=.408 || h<=-.349 || !outer) {
      d.setScalar(0);
      return push-settle;
    }
    // The medial condyle limits sideways motion near the joint line.
    // Spread the displaced material along the muscle bellies farther up.
    const cushion=1-.64*smooth(-side*w,.02,.098)*(1-smooth(t,.01,.162));
    const pressure=outer*cushion*smooth(h,-.349,-.22)*(1-smooth(h,.18,.408))
      *(1-smooth(Math.abs(r.z-.023),.115,.223))*smooth(t,-.074,.064)*(1-smooth(t,.28,.47));
    const ease=1-.39*smooth(Math.abs(w),.061,.166);
    const lateral=ease*w/Math.sqrt(w*w+.0027)*(w*side<0 ? smooth(x,.003,.178) : 1);
    const u=t-.159,proximal=.41*u/Math.sqrt(.011+u*u);
    const arm=2*blend-1;
    const arch=.49*arm*smooth(arm*y,.003,.09);
    d.set((lateral*across.x+proximal*axis.x+arch*normal.x)*pressure,
      (lateral*across.y+proximal*axis.y+arch*normal.y)*pressure,
      (lateral*across.z+proximal*axis.z+arch*normal.z)*pressure);
    return push-settle;
  }
  function sample(r:Vector3,p:Vector3,out:Vector3) {
    if(!amount || r.y<.15 || r.y>.94) return out.setScalar(0);
    const push=project(r,p,out);
    return out.multiplyScalar(width).addScaledVector(normal,push);
  }
  function move(mats:Matrix4[],roll:Vector4,point:(id:number,out:Vector3)=>Vector3,fold:Field,body:Field|undefined,ground:number) {
    point(names[6+id]!,origin);
    point(names[id]!,a).sub(origin).normalize();
    point(names[8+id]!,lower).sub(origin).normalize();
    const cos=a.dot(lower);
    // Blended skinning can collapse a broad calf before full flexion.
    // Fade in early, while compression is negligible on separated points.
    amount=smooth(cos,.101,.53);
    const el=matrix.elements;
    el[3]=amount;
    if(!amount) {
      el[11]=width=0;
      return;
    }
    normal.subVectors(a,lower).normalize();
    axis.addVectors(a,lower).normalize();
    const other=point(names[1-id]!,b);
    const hip=point(names[id]!,a).sub(other).multiplyScalar(side).projectOnPlane(axis).normalize();
    const tilt=hip.dot(normal);
    normal.addScaledVector(hip,-.503*tilt*smooth(Math.abs(tilt),.22,.61)).normalize();
    across.crossVectors(axis,normal).normalize();
    if(across.dot(hip)<0) across.negate();
    origin.toArray(el,0);axis.toArray(el,4);normal.toArray(el,8);across.toArray(el,12);
    el[7]=center;
    mesh??=section(source,side,names,base);
    a.setFromMatrixColumn(mats[id]!,2).normalize();
    b.setFromMatrixColumn(mats[6+id]!,2).normalize();
    const angle=Math.acos(MathUtils.clamp(a.dot(b),-.99999,.99999));
    const sine=Math.sin(angle),ratio=.45+.19*smooth(angle,.48,1.58);
    for(const {r,p,d,w} of mesh.points) {
      const leg=w[0]!+w[1]!,frac=thighShare(r.y,r.z,roll,w[1]!,w[0]!);
      let sum=0;
      p.setScalar(0);
      for(let m=0;m<w.length;m++) if(w[m]) {
        const gain=w[m]!*(m<2 ? frac/Math.max(.0001,leg) : (1-frac)/Math.max(.0001,1-leg));
        p.addScaledVector(tmp.copy(r).applyMatrix4(mats[m]!),gain);
        sum+=gain;
      }
      if(sum) p.divideScalar(sum);
      if(r.y>.355 && r.y<.672 && w[id] && w[6+id]) {
        const track=bell((r.y-.515)/.055)*bell((Math.abs(r.x)-.136)/.042);
        const turn=MathUtils.clamp(w[6+id]!+.62*(ratio-.5)*track,0,1);
        const rim=1-smooth(Math.abs(r.y-.514),.127,.154);
        forward.copy(a).multiplyScalar(Math.sin((1-turn)*angle)/sine-w[id]!)
          .addScaledVector(b,Math.sin(turn*angle)/sine-w[6+id]!);
        p.addScaledVector(forward,patellaSpan(r.z)*rim);
      }
      if(r.y>.52) p.add(fold.sample(r,tmp));
      if(body) p.add(body.sample(r,tmp));
      p.addScaledVector(normal,project(r,p,d));
    }
    width=amount*mesh.width(ground);
    el[11]=width;
  }
  function compression(value:number) {
    const s=value-(.008-.0026*amount);
    return .452*(Math.sqrt(.00014+.00050*amount+s*s)-s);
  }
  return {fit,move,sample};
}

// Zelle et al. (PMID 17512647) measured the onset of thigh/calf
// contact in deep flexion. The pose decides whether the two surfaces
// can meet, and the projected separation decides which points press.
export function kneeClosure() {
  const frames=[new Matrix4(),new Matrix4()];
  const sides=frames.map((frame,i)=>hinge(2*i-1,frame));
  for(const frame of frames) frame.elements[3]=0;
  return {
    frames,
    fit(body:SkinnedMesh,names:number[],surface=body) {for(const side of sides) side.fit(body,names,surface);},
    move(mats:Matrix4[],roll:Vector4,point:(id:number,out:Vector3)=>Vector3,fold:Field,surface:Field|undefined,ground:number) {
      for(const side of sides) side.move(mats,roll,point,fold,surface,ground);
    },
    sample(r:Vector3,p:Vector3,out:Vector3) {return sides[r.x>0 ? 1 : 0]!.sample(r,p,out);},
  };
}


// Column layout is (knee position, contact), (length axis, bind height),
// (separation normal, projection width), (lateral axis, unused).
export const closureGLSL=`
  uniform mat4 foldedLeg[2];
  #ifdef ELASTIC_EDGE
    attribute vec3 bindingDelta;
  #endif
  bool kneeLoaded(vec3 p) {
    return p.y>.15 && p.y<.94 && foldedLeg[p.x>0. ? 1 : 0][0].w>0.;
  }
  vec2 kneeCompression(vec2 x,float amount) {
    vec2 s=x-(.008-.0026*amount);
    return .452*(sqrt(.00014+.00050*amount+s*s)-s);
  }
  vec3 kneeContact(vec3 p,vec3 posed) {
    if(p.y<.15 || p.y>.94) return vec3(0.);
    mat4 frame=foldedLeg[p.x>0. ? 1 : 0];
    float amount=frame[0].w;
    if(amount<=0.) return vec3(0.);
    vec3 axis=frame[1].xyz,norm=frame[2].xyz,across=frame[3].xyz;
    float x=abs(p.x),h=p.y-frame[1].w;
    vec3 rel=posed-frame[0].xyz;
    float t=dot(rel,axis),w=dot(rel,across),n=dot(rel,norm);
    float band=smoothstep(-.047,.041,t)*(1.-smoothstep(.365,.515,t))*(1.-smoothstep(.083,.189,abs(w)))
      *smoothstep(.003,.051,x)*smoothstep(-.356,-.271,h)*(1.-smoothstep(.256,.414,h));
    float c=-.009*smoothstep(.022,.18,t)-.029*smoothstep(.163,.34,t)+.012*smoothstep(.343,.46,t)
      +.009*smoothstep(.006,.108,abs(w))*smoothstep(.0,.11,t);
    float y=n-c,blend=smoothstep(-.043,.043,h);
    float push=dot(vec2(blend,blend-1.),kneeCompression(vec2(y,-y),amount));
    float cushion=1.-.64*smoothstep(.02,.098,-sign(p.x)*w)*(1.-smoothstep(.01,.162,t));
    float pressure=smoothstep(.003,.051,x)*cushion*smoothstep(-.349,-.22,h)*(1.-smoothstep(.18,.408,h))
      *(1.-smoothstep(.115,.223,abs(p.z-.023)))*smoothstep(-.074,.064,t)*(1.-smoothstep(.28,.47,t));
    float ease=1.-.39*smoothstep(.061,.166,abs(w));
    float lateral=ease*w*inversesqrt(w*w+.0027)*(w*p.x<0. ? smoothstep(.003,.178,x) : 1.);
    float u=t-.159,proximal=.41*u*inversesqrt(.011+u*u);
    float arm=2.*blend-1.;
    vec3 shape=lateral*across+proximal*axis+norm*.49*arm*smoothstep(.003,.09,arm*y);
    float contact=amount*band*push,wall=y+contact;
    float closure=smoothstep(.21,.944,amount)*smoothstep(-.012,.042,t)*(1.-smoothstep(.106,.192,t))
      *(.76+.24*smoothstep(.010,.067,abs(w)))*(1.-smoothstep(.102,.15,abs(w)))
      *(1.-smoothstep(.14,.248,abs(h)));
    float settle=.713*wall*closure*(1.-smoothstep(.005,.042,abs(wall)));
    return norm*(contact-settle)+shape*pressure*frame[2].w;
  }
  // Follow both tangents through the contact map, including rotation
  // of the separating plane and the width restored by the volume solve.
  void contactDirections(vec3 p,vec3 posed,vec3 u,vec3 v,inout vec3 a,inout vec3 b) {
    const float stepSize=.00052;
    vec3 base=kneeContact(p,posed);
    float gain=1.;
    #ifdef ELASTIC_EDGE
      if(dot(bindingDelta,bindingDelta)>0.) gain=.22;
    #endif
    a+=gain*(kneeContact(p+u*stepSize,posed+a*stepSize)-base)/stepSize;
    b+=gain*(kneeContact(p+v*stepSize,posed+b*stepSize)-base)/stepSize;
    float h=posed.y+base.y-ground;
    if(wrapKnee>.5 && h<.014 && p.y>.31 && p.y<.673) {
      float scale=exp((h-.014)/.013);
      a.y*=scale;
      b.y*=scale;
    }
  }
`;
