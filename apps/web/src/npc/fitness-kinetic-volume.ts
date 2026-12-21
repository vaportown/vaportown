import { thighShare } from "./fitness-kinetic-adductors";
import { MathUtils, type Matrix4, type SkinnedMesh, Vector3, Vector4 } from "three";
import { softLimit } from "./fitness-kinetic-load";

const smooth=MathUtils.smoothstep;
const zero=()=>new Vector3();
type Point={r:Vector3;q:Vector3;left:number;right:number;w:number[];ids:number[];flow:Vector4};
type Face={a:Point;b:Point;c:Point};
const point=(r:Vector3):Point=>({r,q:r.clone(),left:0,right:0,w:[],ids:[],flow:new Vector4(0,0,0,0)});

// In a deep hinge, blending the pelvis and thigh transforms contracts
// the outer bend. Make room behind and to the side of the hip. The
// front remains on the independently solved thigh / trunk contact.
function chart(p:Vector3,out:Vector4) {
  const x=Math.abs(p.x),h=p.y,z=p.z;
  const mask=smooth(h,.657,.858)*(1-smooth(h,.995,1.245));
  const rear=(1-smooth(z,-.126,.098))*(1-.22*smooth(x,.125,.226));
  const width=.72*smooth(x,.032,.178)*Math.sign(p.x)*(1-smooth(z,.07,.188));
  return out.set(mask*rear,mask*width,smooth(p.x,-.068,.068),2*smooth(h,.707,1.104)-1);
}

function moveAlong(out:Vector3,m:Vector4,a:Vector4,d:Vector3[],f:Vector3[],axis:Vector3) {
  const t=m.z,g=a.x+(a.y-a.x)*t;
  const bend=m.w*(a.z+(a.w-a.z)*t);
  const back=-Math.sqrt(Math.max(0,1-bend*bend))*m.x*g;
  const up=bend*m.x*g;
  return out.addScaledVector(axis,g*m.y).addScaledVector(d[0]!,up*(1-t))
    .addScaledVector(d[1]!,up*t).addScaledVector(f[0]!,back*(1-t)).addScaledVector(f[1]!,back*t);
}

// Compare signed volumes over the *same material triangles* before
// and after skinning. The two thigh cuts and one rib cut are closed
// by fans. An edge in a discarded face has the orientation needed to
// close its retained neighbour. Coincident UV seams cancel in the sum.
// Reference: Rohmer et al., Local Volume Preservation for Skinned
// Characters, 2008. This is a bounded geometric correction.
export function pelvicVolume(d:Vector3[],f:Vector3[],axis:Vector3) {
  const points:Point[]=[],faces:Face[]=[];
  const caps=[point(zero()),point(zero()),point(zero())];
  const rings:Point[][]=[[],[],[]];
  const amount=new Vector4(0,0,0,0);
  const v=zero(),scratch=new Vector4();
  let rest=0;
  // Six times signed volume. This common factor cancels in loss/gain.
  function volume() {
    for(let i=0;i<3;i++) {
      const ring=rings[i]!,center=caps[i]!.q.setScalar(0);
      for(const item of ring) center.add(item.q);
      center.divideScalar(Math.max(1,ring.length));
    }
    let sum=0;
    for(const {a,b,c} of faces) sum+=v.crossVectors(a.q,b.q).dot(c.q);
    return sum;
  }

  function fit(body:SkinnedMesh,names:number[],enabled:boolean) {
    rest=0;
    points.length=0; faces.length=0;
    for(const ring of rings) ring.length=0;
    amount.setScalar(0);
    if(!enabled) return;
    const g=body.geometry,p=g.getAttribute("position"),ix=g.index!;
    const ids=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
    const keep:Array<Point|undefined>=[];
    for(let i=0;i<p.count;i++) {
      const h=p.getY(i);
      if(h<.621 || h>1.206) continue;
      const site=point(zero().fromBufferAttribute(p,i));
      chart(site.r,site.flow);
      for(let k=0;k<4;k++) {
        const weight=w.getComponent(i,k);
        if(!weight) continue;
        const j=names.indexOf(ids.getComponent(i,k));
        // The nearest thoracic joint carries small spillover weights
        // from the chest at the upper cap.
        site.ids.push(j<0 ? 5 : j);
        site.w.push(weight);
        if(j===0) site.right+=weight;
        if(j===1) site.left+=weight;
      }
      keep[i]=site;
      points.push(site);
    }
    const close=(a:Point,b:Point)=>{
      const i=a.r.y>1 ? 2 : a.r.x>0 ? 1 : 0;
      rings[i]!.push(a);
      faces.push({a,b,c:caps[i]!});
    };
    for(let i=0;i<ix.count;i+=3) {
      const a=keep[ix.getX(i)],b=keep[ix.getX(i+1)],c=keep[ix.getX(i+2)];
      if(a && b && c) faces.push({a,b,c});
      else if(a && b) close(a,b);
      else if(b && c) close(b,c);
      else if(c && a) close(c,a);
    }
    if(rings.every(ring=>ring.length>2)) rest=volume();
  }
  function move(mats:Matrix4[],upper:Vector3,roll:Vector4) {
    const right=upper.dot(f[0]!),left=upper.dot(f[1]!);
    const bent=smooth(Math.max(right,left),.145,.46);
    amount.setScalar(0);
    if(!bent || !rest) return;
    // Measure the articular loss without filtering out breathing,
    // impact displacement or voluntary muscle contraction.
    for(const point of points) {
      const {r,q,ids,w}=point;
      const leg=point.left+point.right;
      const share=thighShare(r.y,r.z,roll,point.left,point.right);
      const thigh=leg<.0001 ? 1 : share/leg,trunk=leg>.9999 ? 1 : (1-share)/(1-leg);
      q.setScalar(0);
      for(let k=0;k<w.length;k++) {
        const j=ids[k]!;
        q.addScaledVector(v.copy(r).applyMatrix4(mats[j]!),w[k]!*(j<2 ? thigh : trunk));
      }
    }
    const base=volume(),loss=rest-base;
    if(loss<=0) return;
    const tilt=.56*(right-left)/(.24+Math.abs(right)+Math.abs(left));
    const probe=.025;
    amount.set(probe*(1+tilt),probe*(1-tilt),right,left);
    for(const {q,flow} of points) moveAlong(q,flow,amount,d,f,axis);
    const gain=volume()-base;
    if(gain<=0) {amount.setScalar(0);return;}
    // The movable cuts also sweep out some volume, particularly
    // at the knee in moderate flexion. Restore only a fraction in
    // that range and bound the lateral strain under deep contact.
    const share=.64+.24*smooth(Math.min(left,right),.51,.855);
    const depth=share*probe*loss/gain;
    const k=bent*smooth(depth,0,.003)*softLimit(depth,.034/(1+Math.abs(tilt)),.007);
    amount.x=k*(1+tilt);
    amount.y=k*(1-tilt);
  }
  function sample(p:Vector3,out:Vector3) {
    if(!amount.x || p.y<=.657 || p.y>=1.245 || p.z>=.188) return out;
    return moveAlong(out,chart(p,scratch),amount,d,f,axis);
  }
  return {fit,move,amount,sample};
}

export const volumeGLSL=`
  uniform vec4 hipExpansion;
  vec3 pelvicShift(vec3 p) {
    if(hipExpansion.x<=0. || p.y<=.657 || p.y>=1.245 || p.z>=.188) return vec3(0.);
    float x=abs(p.x),t=smoothstep(-.068,.068,p.x);
    float w=mix(hipExpansion.x,hipExpansion.y,t)*smoothstep(.657,.858,p.y)*(1.-smoothstep(.995,1.245,p.y));
    float rear=(1.-smoothstep(-.126,.098,p.z))*(1.-.22*smoothstep(.125,.226,x));
    float side=.72*smoothstep(.032,.178,x)*sign(p.x)*(1.-smoothstep(.07,.188,p.z));
    float bend=(2.*smoothstep(.707,1.104,p.y)-1.)*mix(hipExpansion.z,hipExpansion.w,t);
    vec3 d=mix(hipBasis[0].xyz,hipBasis[2].xyz,t),f=mix(hipBasis[1].xyz,hipBasis[3].xyz,t);
    return w*(rear*(d*bend-f*sqrt(max(0.,1.-bend*bend)))+side*cross(hipBasis[0].xyz,hipBasis[1].xyz));
  }
`;
