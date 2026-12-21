import * as T from "three";
import type { Groom } from "./fitness-locks";

const z=new T.Vector3(0,0,1);

// A hair tie follows the actual gathered section, including the lower
// tie of a plait. Its diameter comes from the bound section and stays
// constant while the loose hair accelerates and falls.
export function ties(groom:Groom) {
  const {locks,steps,quality}=groom;
  const ids=locks.flatMap((l,k)=>l.kind==="plait" || l.kind==="tail" ? [k] : []);
  if(!ids.length) return;
  const plait=locks[ids[0]!]!.kind==="plait";
  const material=new T.MeshStandardMaterial({color:0x2b2426,roughness:.84,vertexColors:true});
  const root=new T.Group();
  root.name="Hair ties";
  function band(t:number) {
    const N=quality===0 ? 20 : 72;
    const g=new T.TorusGeometry(1,.143,quality===0 ? 6 : 12,N);
    const pos=g.getAttribute("position");
    const colors:number[]=[];
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const a=Math.atan2(y,x),r=Math.hypot(x,y);
      const rib=.5+.5*Math.sin(29*a+18*z);
      const stretch=1+.021*Math.sin(3*a)+.009*rib;
      pos.setXYZ(i,x*stretch,y*stretch,z*1.21+.027*Math.cos(2*a));
      const dye=(.84+.36*rib)*(.96+.11*(r-1));
      colors.push(dye,dye,dye);
    }
    g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,material);
    mesh.castShadow=quality>0;
    mesh.receiveShadow=true;
    root.add(mesh);
    const j=Math.floor(t*steps),fraction=t*steps-j;
    const p=new T.Vector3(),q=new T.Vector3(),tmp=new T.Vector3();
    const update=(paths:T.Vector3[][])=>{
      p.setScalar(0);
      q.setScalar(0);
      for(const k of ids) {
        p.add(paths[k]![j]!);
        q.add(paths[k]![j+1]!);
      }
      const scale=1/ids.length;
      p.multiplyScalar(scale);
      q.multiplyScalar(scale);
      mesh.position.lerpVectors(p,q,fraction);
      mesh.quaternion.setFromUnitVectors(z,q.sub(p).normalize());
    };
    const rest=locks.map(l=>l.rest);
    update(rest);
    let sum=0;
    for(const k of ids) {
      const d=tmp.lerpVectors(rest[k]![j]!,rest[k]![j+1]!,fraction).sub(mesh.position);
      d.addScaledVector(q,-d.dot(q));
      sum+=d.lengthSq();
    }
    mesh.scale.setScalar(Math.sqrt(2*sum/ids.length)+(t>.5 ? .0015 : .0025));
    return {update,dispose:()=>g.dispose()};
  }
  const bands=plait ? [band(.012),band(.911)] : [band(.014)];
  return {root,
    update(paths:T.Vector3[][]) {
      for(const ring of bands) ring.update(paths);
    },
    dispose() {
      for(const ring of bands) ring.dispose();
      material.dispose();
    },
  };
}
