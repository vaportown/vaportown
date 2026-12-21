import { faceFibres, type Attachment, type frontSites, sampleSite } from "./fitness-fibres";
import type { Profile } from "./roster";
import * as T from "three";

// Paired landmarks along the wet margin, in bind millimetres. Find the
// matching vertices on each side once, before applying face shapes.
const arcs=[
  [19.1,1649.1,142,19.3,1648.4,141.8],
  [21.7,1651.7,142.9,22,1647.2,141.7],
  [24.4,1653.5,143.8,25.3,1646.4,143.1],
  [28.2,1655,145.7,28.9,1645.5,144.5],
  [32.6,1655.8,146.3,32.8,1645,144.9],
  [37.2,1655.6,145.6,37.6,1645.1,144.4],
  [41,1654.8,144.6,41.5,1645.9,142.7],
  [44.1,1653.7,142.9,44,1647,141.1],
  [46,1652.5,141.3,45.8,1648.2,139.5],
  [47.4,1650.4,138.4,47.1,1649.9,138.1],
];

function margins(g:T.BufferGeometry) {
  const p=g.getAttribute("position");
  const ids=Array.from({length:p.count},(_,i)=>i).filter(i=>
    p.getZ(i)>.126 && Math.abs(p.getY(i)-1.65)<.013);
  return [1,-1].map(sign=>{
    const nearest=(row:number[],k:number)=>{
      let best=Infinity,index=-1;
      for(const i of ids) {
        const gap=(1000*p.getX(i)*sign-row[k]!)**2+(1000*p.getY(i)-row[k+1]!)**2+
          (1000*p.getZ(i)-row[k+2]!)**2;
        if(gap<best) {best=gap;index=i;}
      }
      if(best>.4) throw Error("Missing eyelid landmark");
      return index;
    };
    return {
      sign,upper:arcs.map(row=>nearest(row,0)),lower:arcs.map(row=>nearest(row,3)),
      top:arcs.map(()=>new T.Vector3()),bottom:arcs.map(()=>new T.Vector3()),
    };
  });
}

export function eyelids(skin:T.SkinnedMesh) {
  const g=skin.geometry,p=g.getAttribute("position");
  const head=skin.skeleton.bones.findIndex(b=>b.name==="Head");
  const eyes=margins(g);
  const rim=Array.from({length:2*arcs.length},()=>new T.Vector4());
  const blink={value:0};
  const correction=new T.BufferAttribute(new Float32Array(p.count*3),3);
  g.setAttribute("lidFit",correction);
  const indices=eyes.map(({sign,upper,lower})=>{
    const side=sign===1 ? "Left" : "Right";
    const delta=g.morphAttributes.position![skin.morphTargetDictionary!["eyeBlink"+side]!]!;
    const vertices=[];
    for(let i=0;i<p.count;i++) {
      const x=sign*p.getX(i);
      if(x<=.006 || x>=.068 || p.getZ(i)<.109 || Math.abs(p.getY(i)-1.65)>.033 ||
        Math.abs(delta.getX(i))+Math.abs(delta.getY(i))+Math.abs(delta.getZ(i))<.00002) continue;
      let k=0;
      while(k+2<arcs.length && x>p.getX(upper[k+1]!)*sign) k++;
      const left=p.getX(upper[k]!),right=p.getX(upper[k+1]!);
      const f=T.MathUtils.clamp((p.getX(i)-left)/(right-left),0,1);
      const dy=T.MathUtils.lerp(delta.getY(upper[k]!),delta.getY(upper[k+1]!),f);
      const amount=T.MathUtils.clamp(delta.getY(i)/Math.min(-.002,dy),0,1);
      const band=T.MathUtils.smoothstep(x,.013,.022)*(1-T.MathUtils.smoothstep(x,.046,.055));
      vertices.push({i,k,f,amount:amount*band});
    }
    return {vertices,lower,upper,delta,offsets:upper.map(()=>new T.Vector3())};
  });
  const v=new T.Vector3(),u=new T.Vector3();
  const weights=skin.morphTargetInfluences!;
  let previous:number[]=[];
  let revision=0;
  // The source blink is deeper than the aperture of some shaped heads.
  // Land the upper lid on the lower margin and let the tissue above the
  // lid follow in proportion to its painted blink displacement.
  function fit() {
    previous.length=0;
    for(const {vertices,upper,lower,delta,offsets} of indices) {
      for(let k=0;k<arcs.length;k++) {
        const id=upper[k]!;
        const end=offsets[k]!.fromBufferAttribute(p,lower[k]!).sub(v.fromBufferAttribute(p,id));
        end.x=0;
        end.y-=.00023;
        end.z+=.00041;
      }
      for(const {i,k,f,amount} of vertices) {
        v.copy(offsets[k]!).lerp(offsets[k+1]!,f).multiplyScalar(amount);
        // The source also pulls the inner corners sideways by up to
        // 8 mm. Keep the canthi anchored and rotate over the globe.
        correction.setXYZ(i,-.965*delta.getX(i),v.y-delta.getY(i),v.z-delta.getZ(i));
      }
    }
    correction.needsUpdate=true;
  }
  function sample(amount:number) {
    // Looking sideways moves the margins even at constant aperture.
    // Refit all rooted fibres from the same facial sample.
    if(previous.length===weights.length && amount===blink.value && weights.every((w,i)=>w===previous[i])) return;
    previous=weights.slice();
    revision++;
    blink.value=amount;
    // Mesh.getVertexPosition applies all morphs before skeletal motion.
    // The final bone transform is common to the lid and its attachments.
    function point(out:T.Vector3,i:number) {
      T.Mesh.prototype.getVertexPosition.call(skin,i,out);
      out.addScaledVector(u.fromBufferAttribute(correction,i),amount);
    }
    for(let j=0;j<eyes.length;j++) {
      const {sign,upper,lower,top,bottom}=eyes[j]!;
      for(let k=0;k<arcs.length;k++) {
        const a=top[k]!,b=bottom[k]!;
        point(a,upper[k]!);
        point(b,lower[k]!);
        rim[j*arcs.length+k]!.set(sign*(a.x+b.x)*.5,a.y,b.y,(a.z+b.z)*.5);
      }
    }
  }
  return {fit,sample,eyes,get revision(){return revision;},uniforms:{orbitalRim:{value:rim},lidClosure:blink,skull:{value:head}}};
}

export const rimGLSL=`
  uniform vec4 orbitalRim[20];
  // Return signed distances to the upper and lower eyelid, the inner
  // canthus and the outer corner in head coordinates.
  vec4 rimDistance(vec3 p) {
    int j=p.x>0. ? 0 : 10;
    float x=abs(p.x);
    vec4 lo=orbitalRim[j],hi=orbitalRim[j+9];
    vec2 lid=lo.yz;
    for(int k=1;k<10;k++) {
      vec4 next=orbitalRim[j+k];
      float t=clamp((x-lo.x)/max(.00012,next.x-lo.x),0.,1.);
      lid=mix(lid,next.yz,t);
      lo=next;
    }
    return vec4(lid.x-p.y,p.y-lid.y,x-orbitalRim[j].x,hi.x-x);
  }
`;

export function lidArc(out:T.Vector3,p:T.Vector3[],u:number) {
  const i=Math.min(8,Math.floor(u)),t=u-i;
  const a=p[Math.max(0,i-1)]!,b=p[i]!,c=p[i+1]!,d=p[Math.min(9,i+2)]!;
  const w0=-.5*t*(1-t)*(1-t),w3=-.5*t*t*(1-t);
  const w1=1-2.5*t*t+1.5*t*t*t;
  return out.copy(b).multiplyScalar(w1).addScaledVector(a,w0)
    .addScaledVector(c,1-w0-w1-w3).addScaledVector(d,w3);
}

// Length, angle, curl, and opacity vary along each eyelid. Nearby hairs
// share a fan direction and converge slightly near the tip. The root and
// cornea use the same interpolated margin during a blink.
const lashSets=[
  {length:1,curl:1.04,radius:1.17,fan:1},
  {length:.67,curl:.78,radius:.88,fan:.78},
  {length:1.13,curl:.29,radius:1,fan:.98},
  {length:1.18,curl:1.51,radius:1.24,fan:1.13},
  {length:1.24,curl:1.19,radius:1.63,fan:1.26},
];
function lashPattern() {
  let state=54157;
  const random=()=>(state=Math.imul(1664525,state)+1013904223>>>0)/4294967296;
  const strands=[];
  for(const id of [0,1]) for(const upper of [true,false]) {
    const q=upper ? 0 : 3;
    const points=arcs.map(a=>new T.Vector3((id ? -1 : 1)*a[q]!,a[q+1]!,a[q+2]!).multiplyScalar(.001));
    // Reserve the nasal part of the margin for the punctum and tear lake.
    // Distribute small fans across several irregular follicle rows.
    // https://pmc.ncbi.nlm.nih.gov/articles/PMC6147748/
    const rows=upper ? 48 : 36;
    for(let k=0;k<rows;k++) {
      const u=(k+.5+.73*(random()-.5))/rows;
      const pitch=.27*(random()-.5),yaw=.27*(random()-.5);
      const span=.69+.52*random(),curl=.51+.72*random();
      const group=upper ? 2+Math.floor(random()*3) : 1+Math.floor(random()*3);
      for(let j=0;j<group;j++) {
        const offset=(j+.77*random())/group-.5;
        const t=.151+.811*(u+offset/rows);
        const border=T.MathUtils.smoothstep(t,.151,.41)*(1-T.MathUtils.smoothstep(t,.79,.994));
        const bands=upper ? 5 : 3;
        const depth=(Math.floor(random()*bands)+.22+.56*random())/bands,bend=(.72+.64*random())*curl;
        const length=(upper ? .0084 : .00431)*span*(.69+.4*random())*(.41+.59*border);
        const rise=(upper ? .163+.23*border-.233*t*t : -.43-.26*border)+pitch+.17*(depth-.5);
        const angle=(upper ? 1.09 : .79)*(t-.376)+yaw-.14*offset+.124*(random()-.5);
        const width=(upper ? .000045 : .000033)*(.58+.72*random());
        const tint=.77+.76*random();
        const root=lidArc(new T.Vector3(),points,(arcs.length-1)*t);
        const dy=(upper ? 1 : -1)*(.000085+.00061*depth);
        root.y+=dy;
        strands.push({id,upper,t,depth,bend,length,rise,angle,width,tint,offset,root,dy});
      }
    }
  }
  return strands;
}

export const lashRoots=lashPattern();

export function eyelashes(skin:T.SkinnedMesh,lids:ReturnType<typeof eyelids>) {
  const steps=6,strands=lashRoots;
  const hair=faceFibres("Lashes",skin,lids.uniforms.skull.value,strands.length,steps);
  const point=new T.Vector3(),normal=new T.Vector3(),hue=new T.Color();
  let last=-1,style=lashSets[0]!,length=1;
  type Face={mesh:{geometry:T.BufferGeometry};locate:ReturnType<typeof frontSites>};
  let surface:Face|undefined,previous:Face|undefined;
  let sites:(Attachment|undefined)[]=[];
  function attach(face:Face) {
    // Bind once on the undeformed surface. A root stays on the same
    // triangle when the upper lid rolls over the cornea.
    sites=strands.map(({root,dy})=>face.locate(root.x,root.y)??face.locate(root.x,root.y+dy*.7));
    surface=face;
  }
  return {
    fit(q:Profile,color:T.Color) {
      style=lashSets[q.lashes]!;
      length=style.length*(q.sex ? .89 : 1)*(1-.046*q.age);
      let i=0;
      for(const {upper,tint,width} of strands) {
        hue.setHex(0x281a16).lerp(color,q.lashes===4 ? 0 : .19).multiplyScalar(tint);
        for(let k=0;k<=steps;k++) {
          const f=k/steps;
          hair.tint(i++,hue,(upper ? .96 : .76)*(1-.33*f),width*(upper ? style.radius : 1)*(1-.963*f*f));
        }
      }
      hair.paint();
      last=-1;
    },
    move(blink:number,face?:Face) {
      if(last===lids.revision && previous===face) return;
      last=lids.revision;
      previous=face;
      if(face && face!==surface) attach(face);
      const p=face?.mesh.geometry.getAttribute("position");
      let i=0,rootId=0;
      for(const s of strands) {
        const {upper,t,depth,bend,rise,angle,offset}=s;
        const eye=lids.eyes[s.id]!;
        const sign=upper ? 1 : -1;
        const site=sites[rootId++];
        if(p && site) {
          sampleSite(point,p,site);
          point.z-=.000052;
        } else {
          lidArc(point,upper ? eye.top : eye.bottom,(arcs.length-1)*t);
          point.y+=sign*(.00021+.00056*depth);
          point.z-=.00009+.000147*depth;
        }
        normal.set(eye.sign*.97*(t-.46),sign*.26,1).normalize();
        hair.point(i++,point,normal);
        const stride=s.length*(upper ? length : 1)/steps;
        const root=upper ? rise-1.17*blink : rise-.09*blink;
        const arc=upper ? .83*style.curl*bend : -.424*bend;
        for(let j=1;j<=steps;j++) {
          const f=(j-.5)/steps;
          const pitch=root+arc*f;
          const yaw=eye.sign*(angle*(upper ? style.fan : 1)-.072*offset*f);
          point.x+=stride*Math.sin(yaw);
          point.y+=stride*Math.cos(yaw)*Math.sin(pitch);
          point.z+=stride*Math.cos(yaw)*Math.cos(pitch);
          hair.point(i++,point,normal);
        }
      }
      hair.finish();
    },
  };
}
