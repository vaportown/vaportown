import * as T from "three";

type Segment={
  index:number;
  position:T.Vector3;
  direction:T.Vector3;
  transverse:T.Vector3;
  upper:T.Vector3;
  length:number;
};
const {smoothstep:smooth,clamp}=T.MathUtils;

// Millimetres in the terminal phalanx frame. Fit the crest position,
// roll, and slope on the reference hand. Constrain the spread of lengths
// and transverse radii with Jung et al. (2015). The dimensions
// of an edited hand come from its vertices.
// https://pubmed.ncbi.nlm.nih.gov/26618124/
function surface(digit:number,span:number,width:number) {
  const end=[27.2,25.58,24.8,26.04,19.5][digit]!;
  const length=width*[2.25,2.32,2.26,2.33,2.4][digit]!;
  const level=[-1.59,1.29,2.03,2.02,2.49][digit]!;
  const roll=[.242,.163,.046,.032,-.049][digit]!;
  const slope=[-.216,-.086,-.028,-.049,-.028][digit]!;
  const radius=width*[1.59,1.55,1.57,1.49,1.44][digit]!;
  function extent(t:number) {
    return width*(.97+.044*Math.sin(Math.PI*t)-.04*t-.13*(1-t)**8-.157*t**8);
  }
  function crest(u:number,x:number) {
    const arc=Math.sqrt(Math.max(.06*radius*radius,radius*radius-x*x))-radius;
    const proximal=smooth(end-u,.73*length,length);
    const saddle=digit===3 ? -.22*proximal : 0;
    return level+saddle+slope*(u-.68*span)+roll*x+arc-.00655*(u-.724*span)**2;
  }
  function point(s:number,t:number,depth:number,target:T.Vector3) {
    const x=s*extent(t);
    const u=end+(t-1)*length+width*((.238-.461*t)*s*s+(.116-.268*t)*s**8);
    return target.set(u,x,crest(u,x)-depth);
  }
  function margin(u:number,x:number) {
    const t=1+(u-end)/length;
    const s=clamp(x/width,-1,1);
    const root=u-end+length-width*(.238*s*s+.116*s**8);
    const front=end-u-width*(.223*s*s+.152*s**8);
    return Math.min(root,front,extent(clamp(t,0,1))-Math.abs(x));
  }
  return {point,margin,crest};
}

// Least-squares registration from the neutral fingertip to the edited
// one. Store the columns once. The fit also works on a reflected hand.
function fitFrame(g:T.BufferGeometry,samples:{i:number;r:T.Vector3}[]) {
  const p=g.getAttribute("position"),center=new T.Vector3();
  for(const {r} of samples) center.add(r);
  center.divideScalar(samples.length);
  let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0;
  for(const {r} of samples) {
    const {x,y,z}=r.sub(center);
    xx+=x*x;xy+=x*y;xz+=x*z;yy+=y*y;yz+=y*z;zz+=z*z;
  }
  const inverse=new T.Matrix3().set(xx,xy,xz,xy,yy,yz,xz,yz,zz).invert();
  for(const {r} of samples) r.applyMatrix3(inverse);
  const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3();
  const v=new T.Vector3(),origin=new T.Vector3();
  return (m:T.Matrix4)=>{
    origin.setScalar(0);
    x.setScalar(0);y.setScalar(0);z.setScalar(0);
    for(const {i,r} of samples) {
      v.fromBufferAttribute(p,i);
      origin.add(v);
      x.addScaledVector(v,r.x);
      y.addScaledVector(v,r.y);
      z.addScaledVector(v,r.z);
    }
    origin.divideScalar(samples.length);
    m.makeBasis(x,y,z).setPosition(0,0,0);
    m.setPosition(origin.sub(v.copy(center).applyMatrix4(m)));
  };
}


export function nailBed(g:T.BufferGeometry,id:number,tip:Segment,width:number,center:number) {
  const rest=g.getAttribute("headRest"),p=g.getAttribute("position"),digit=g.getAttribute("phalange");
  const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const bed=surface(id%5,1000*tip.length,1000*width);
  const points=[],candidates:number[]=[],hits:number[]=[];
  const q=new T.Vector3(),mapped=new T.Matrix4(),local=new T.Matrix4();
  for(let i=0;i<rest.count;i++) {
    if(digit.getW(i)!==id || digit.getX(i)<2.18) continue;
    q.fromBufferAttribute(rest,i).sub(tip.position);
    const u=q.dot(tip.direction)*1000,x=(q.dot(tip.transverse)-center)*1000,z=q.dot(tip.upper)*1000;
    points.push({i,r:new T.Vector3(u,x,z)});
    const margin=bed.margin(u,x),dorsal=z-bed.crest(u,x);
    if(digit.getX(i)>2.26 && digit.getZ(i)<-.24 && Math.abs(digit.getY(i))<.85) hits.push(i);
    if(margin< -3.7 || dorsal< -4) continue;
    candidates.push(i);
    // Stop the weights from bending the bed under a rigid nail. Fade
    // to the soft pad and the last joint before reaching their folds.
    const rigid=smooth(margin,-3.7,-.45)*smooth(dorsal,-4,-1.44);
    let slot=-1;
    for(let j=0;j<4;j++) if(ids.getComponent(i,j)===tip.index) slot=j;
    if(slot<0) continue;
    for(let j=0;j<4;j++) {
      const w=weights.getComponent(i,j);
      weights.setComponent(i,j,T.MathUtils.lerp(w,j===slot ? 1 : 0,rigid));
    }
  }
  const fit=fitFrame(g,points);
  const count=Math.min(18,hits.length);
  const contact=Array.from({length:count},(_,k)=>hits[Math.floor(k*hits.length/count)]!);
  return {
    contact,index:tip.index,
    at(s:number,t:number,depth:number,target:T.Vector3) {
      return bed.point(s,t,depth,target).applyMatrix4(mapped);
    },
    refit() {
      fit(mapped);
      local.copy(mapped).invert();
      for(const i of candidates) {
        q.fromBufferAttribute(p,i).applyMatrix4(local);
        const margin=bed.margin(q.x,q.y),h=bed.crest(q.x,q.y);
        const lift=q.z-h;
        const fade=smooth(margin,-1.95,.23)*smooth(lift,-3.3,-.85);
        const distal=smooth(q.x/tip.length*.001,.786,.975);
        // Use a smooth minimum instead of projecting the whole fingertip
        // onto a plane. Keep a shallow fold at the lateral nail walls.
        const excess=lift+.213+.177*distal;
        const above=.5*(excess+Math.sqrt(excess*excess+.0225));
        const fill=(.789-.69*distal)*(above-excess);
        const rim=Math.exp(-(((margin+.47)/.51)**2));
        q.z+=.126*rim*smooth(lift,-1.9,-.61)*(1-.94*distal)+fade*(fill-.985*above);
        q.applyMatrix4(mapped);
        p.setXYZ(i,q.x,q.y,q.z);
      }
    },
  };
}
