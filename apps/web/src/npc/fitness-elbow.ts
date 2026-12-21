import * as T from "three";

// Across the crease the two arm segments fold onto one another, while
// the outside turns tightly around the olecranon. Measure the transition
// on the fitted arm so changing its girth does not invert the inner fold.
export function elbowBlend(g:T.BufferGeometry,skeleton:T.Skeleton) {
  const {bones,boneInverses}=skeleton;
  const joint=(name:string)=>bones.findIndex(b=>b.name===name);
  const point=(i:number)=>new T.Vector3().setFromMatrixPosition(boneInverses[i]!.clone().invert());
  const p=g.getAttribute("position"),bind=g.getAttribute("headRest");
  const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const q=new T.Vector3(),smooth=T.MathUtils.smoothstep;
  const arms=["Left","Right"].map(side=>{
    const parent=joint(side+"Arm"),child=joint(side+"ForeArm");
    const center=point(child);
    const upper=center.clone().sub(point(parent)).normalize();
    const lower=point(joint(side+"Hand")).sub(center).normalize();
    const axis=upper.clone().add(lower).normalize();
    const front=lower.sub(upper).normalize();
    const samples=[];
    for(let i=0;i<bind.count;i++) {
      const r=q.fromBufferAttribute(bind,i).distanceTo(center);
      if(r>=.099) continue;
      let a=-1,b=-1,free=-1;
      for(let k=0;k<4;k++) {
        if(ids.getComponent(i,k)===parent) a=k;
        else if(ids.getComponent(i,k)===child) b=k;
        else if(!weights.getComponent(i,k)) free=k;
      }
      if(a<0 && b<0) continue;
      if(a<0 || b<0) {
        if(free<0) continue;
        // Vertices from a rigid section can enter the crease when the
        // arm thickens. Reserve a zero-weight slot for the other bone.
        if(a<0) ids.setComponent(i,a=free,parent);
        else ids.setComponent(i,b=free,child);
      }
      const initial=weights.getComponent(i,b),total=initial+weights.getComponent(i,a);
      const gain=(1-smooth(r,.066,.099))*smooth(total,.93,.998);
      if(gain>0) samples.push({i,a,b,initial,total,gain});
    }
    return {center,axis,front,samples};
  });
  ids.needsUpdate=true;
  return ()=>{
    for(const {center,axis,front,samples} of arms) for(const {i,a,b,initial,total,gain} of samples) {
      q.fromBufferAttribute(p,i).sub(center);
      const depth=q.dot(front);
      const inside=smooth(depth,-.021,.039);
      // Rotation and pronation can put either edge of the elbow
      // into compression. Spread the transition around the entire
      // section, with a broader arc over the flexor crease. A tight
      // band compresses the inner turn when the tendon translates.
      const span=.077+.029*inside;
      const u=smooth(q.dot(axis)+.014-.10*depth-.0015*inside,-span,span);
      const weight=T.MathUtils.lerp(initial,total*u,gain*(.85+.11*inside));
      weights.setComponent(i,a,total-weight);
      weights.setComponent(i,b,weight);
    }
    weights.needsUpdate=true;
  };
}
