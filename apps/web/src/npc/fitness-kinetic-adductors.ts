import { MathUtils,Vector3,type Vector4,type Matrix4,type SkinnedMesh } from "three";

type Surface={sample(p:Vector3,out:Vector3):Vector3};
const rows=9,start=.538,step=.036,columns=11,back=-.098,pitch=.028;
const smooth=MathUtils.smoothstep;
const origin=()=>new Vector3();

// Match the bend-dependent thigh weights in contourShader.
export function thighShare(y:number,z:number,roll:Vector4,left:number,right:number) {
  const leg=left+right;
  const bend=(left*roll.z+right*roll.w)/Math.max(.0001,leg);
  const band=smooth(y,.666,.748)*(1-smooth(y,1.016,1.114));
  const gain=band*bend*MathUtils.lerp(.33,.76,smooth(z,-.06,.102));
  const weight=MathUtils.lerp(leg,smooth(leg,.035,.914),gain);
  if(!bend || y<=.666 || y>=.772 || z<=.05 || leg<=.61 || weight>=1) return weight;
  // The femur carries the knee arc at its upper boundary. Ease the
  // anterior surface into the pelvis over the next eight centimetres.
  // A deep fold hands control back to the measured contact weights.
  // A zero slope at the wrap keeps its tangent as the next rows
  // begin to share pelvic load. A longer lever arm on a broad thigh
  // calls for an earlier release above that first centimetre.
  const t=Math.max(0,y-.67245);
  const load=1-weight,cap=(43+13*smooth(z,.14,.22))*t*t;
  const bandWidth=Math.min(.046,.4*load,.7*cap);
  const u=Math.max(0,bandWidth-Math.abs(load-cap));
  const change=Math.max(0,load-cap)+.25*u*u/Math.max(1.e-7,bandWidth);
  const strength=smooth(z,.05,.13)*smooth(y,.666,.673)*(1-smooth(y,.70,.772));
  return weight+.84*strength*smooth(leg,.61,.825)*smooth(bend,.034,.455)*change;
}

// Sample the inner boundary of each thigh at equal intervals in the
// sagittal plane. Interpolate the joint weights on those same triangles.
function profiles(mesh:SkinnedMesh,bones:number[],suit?:SkinnedMesh) {
  const g=mesh.geometry,p=g.getAttribute("position"),index=g.index!;
  const joint=g.getAttribute("skinIndex"),weight=g.getAttribute("skinWeight");
  const grid=[-1,1].map(sign=>Array.from({length:rows*columns},(_,i)=>({
    row:Math.floor(i/columns),bind:new Vector3(sign*.135,start+step*Math.floor(i/columns),back+pitch*(i%columns)),
    q:origin(),weights:new Float64Array(bones.length),press:0
  })));
  for(let k=0;k<index.count;k+=3) {
    const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2);
    const ay=p.getY(a),by=p.getY(b),cy=p.getY(c);
    const low=Math.max(0,Math.ceil((Math.min(ay,by,cy)-start)/step));
    const high=Math.min(rows-1,Math.floor((Math.max(ay,by,cy)-start)/step));
    if(low>high) continue;
    const az=p.getZ(a),bz=p.getZ(b),cz=p.getZ(c);
    const left=Math.max(0,Math.ceil((Math.min(az,bz,cz)-back)/pitch));
    const right=Math.min(columns-1,Math.floor((Math.max(az,bz,cz)-back)/pitch));
    const det=(by-ay)*(cz-az)-(bz-az)*(cy-ay);
    if(Math.abs(det)<1e-10) continue;
    const ax=p.getX(a),bx=p.getX(b),cx=p.getX(c);
    const side=ax+bx+cx>0 ? 1 : 0;
    for(let i=low;i<=high;i++) for(let j=left;j<=right;j++) {
      const site=grid[side]![i*columns+j]!,{bind:v,weights:w}=site;
      const u=((v.y-ay)*(cz-az)-(v.z-az)*(cy-ay))/det;
      const t=((by-ay)*(v.z-az)-(bz-az)*(v.y-ay))/det;
      if(u<0 || t<0 || u+t>1) continue;
      const x=ax*(1-u-t)+bx*u+cx*t;
      if(x*(2*side-1)<.001 || Math.abs(x)>=Math.abs(v.x)) continue;
      v.x=x;
      w.fill(0);
      for(const id of [a,b,c]) {
        const ratio=id===a ? 1-u-t : id===b ? u : t;
        for(let m=0;m<4;m++) {
          const j=bones.indexOf(joint.getComponent(id,m));
          if(j>=0) w[j]=w[j]!+ratio*weight.getComponent(id,m);
        }
      }
    }
  }
  // The curve joining the two legs turns into a single panel at
  // the inseam. Include its actual silhouette above the last open
  // cross-section. The stitched centre resists lateral movement.
  for(const layer of suit ? [mesh,suit] : [mesh]) {
    const g=layer.geometry,v=g.getAttribute("position");
    const joints=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
    for(let i=0;i<v.count;i++) {
      const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
      if(Math.abs(x)>.018 || y<.786 || y>.844 || z<.067) continue;
      const w=new Float64Array(bones.length);
      for(let k=0;k<4;k++) {
        const j=bones.indexOf(joints.getComponent(i,k));
        if(j>=0)w[j]=w[j]!+weights.getComponent(i,k);
      }
      grid[x>0 ? 1 : 0]!.push({row:rows-1,bind:new Vector3(x,y,z),q:origin(),weights:w,press:0});
    }
  }
  return grid.map(group=>group.filter(s=>Math.abs(s.bind.x)<.135));
}

// Opposing contact across the pelvis. Each row stores the peak pressure
// displacement and centre of pressure in material depth on both sides.
// Four coefficients per row keep skin and fitted cloth in the same field.
export function medialContact() {
  const band=new Float32Array((rows+5)*4);
  const axis=origin(),forward=[origin(),origin()],tmp=origin(),point=origin();
  let sites:ReturnType<typeof profiles>|undefined,tissue:Surface|undefined;
  const scratch=new Float64Array(rows);
  function fit(mesh:SkinnedMesh,names:number[],field?:Surface,suit?:SkinnedMesh) {
    sites=profiles(mesh,names,suit);
    tissue=field;
  }
  function move(across:Vector3,hips:Vector3,thighAxes:Vector3[],mats:Matrix4[],fold:Surface,roll:Vector4) {
    band.fill(0);
    if(!sites) return;
    axis.copy(across).toArray(band,4*rows);
    let lo=1,hi=-1;
    for(let side=0;side<2;side++) {
      forward[side]!.crossVectors(thighAxes[side]!,axis).normalize().toArray(band,4*(rows+1+side));
      for(const s of sites[side]!) {
        const {bind,q,weights}=s;
        s.press=0;
        point.setScalar(0);
        const leg=weights[0]!+weights[1]!;
        const fraction=thighShare(bind.y,bind.z,roll,weights[1]!,weights[0]!);
        let sum=0;
        for(let j=0;j<weights.length;j++) if(weights[j]) {
          const w=weights[j]!*(j<2 ? fraction/Math.max(.0001,leg) : (1-fraction)/Math.max(.0001,1-leg));
          point.addScaledVector(tmp.copy(bind).applyMatrix4(mats[j]!),w);
          sum+=w;
        }
        if(!sum) {q.set(2*side-1,0,0);continue;}
        point.divideScalar(sum);
        if(tissue) point.add(tissue.sample(bind,tmp));
        point.add(fold.sample(bind,tmp)).sub(hips);
        q.copy(point);
        const x=q.dot(axis);
        if(side) lo=Math.min(lo,x);
        else hi=Math.max(hi,x);
      }
    }
    const allowance=.008;
    if(lo-hi>=allowance) return;
    // Use the local quadratic gap of two rounded surfaces to bridge
    // samples. Only compressive pairs can transmit a normal load.
    let active=false;
    for(const a of sites[0]!) for(const b of sites[1]!) {
      if(a.row===rows-1 && b.row===rows-1) continue;
      tmp.subVectors(a.q,b.q);
      const d=tmp.dot(axis),gap=allowance+d;
      if(gap<=0) continue;
      const pressure=gap-(tmp.lengthSq()-d*d)/.106;
      if(pressure<=0) continue;
      active=true;
      a.press=Math.max(a.press,pressure*(b.row===rows-1 ? 1.83 : 1));
      b.press=Math.max(b.press,pressure*(a.row===rows-1 ? 1.83 : 1));
    }
    if(!active) return;
    band[4*rows+3]=1;
    for(let side=0;side<2;side++) {
      scratch.fill(0);
      for(const s of sites[side]!) {
        const n=s.press,k=4*s.row+2*side,w=n*n*n;
        if(!w) continue;
        band[k]=Math.max(band[k]!,n);
        band[k+1]=band[k+1]!+w*s.bind.z;
        scratch[s.row]=scratch[s.row]!+w;
      }
      for(let i=0;i<rows;i++) {
        const k=i*4+2*side,d=band[k]!;
        band[k]=Math.min(.018,.58*d*d/(d+.001));
        band[k+1]=scratch[i] ? band[k+1]!/scratch[i]! : .042;
      }
    }
  }
  function shift(p:Vector3,out:Vector3) {
    const x=Math.abs(p.x),y=p.y;
    if(!band[4*rows+3] || y<.498 || y>.87 || x>.18) return out;
    const side=p.x>0 ? 1 : 0;
    const t=MathUtils.clamp((y-start)/step,0,rows-1);
    // A quadratic spline spreads the contact pressure across each
    // seam. Interpolate the first moment before dividing by the load.
    const i=Math.round(t),u=t-i,k=i*4+2*side;
    const l=i>0 ? k-4 : k,r=i<rows-1 ? k+4 : k;
    const a=.5*(.5-u)**2*band[l]!,b=(.75-u*u)*band[k]!,c=.5*(.5+u)**2*band[r]!;
    const z=(a*band[l+1]!+b*band[k+1]!+c*band[r+1]!)/Math.max(1e-8,a+b+c);
    const h=MathUtils.clamp((x-.048)/.132,0,1);
    const radius=(p.z-z)/.131;
    const load=(a+b+c)*Math.exp(-radius*radius)*smooth(y,.498,.572)*(1-smooth(y,.788,.87))*smooth(x,0,.007);
    // The final two entries only carry pressure from a close garment
    // after knee contact. Keep this correction on the medial surface.
    const base=(rows+3+side)*4;
    if(band[base] && x<.079) {
      const v=(y-band[base+1]!)/band[base+3]!,d=p.z-band[base+2]!;
      const gate=Math.max(0,1-v*v)*Math.max(0,1-(d/.106)**2);
      const add=band[base]!*gate**3*smooth(x,0,.007)*(1-smooth(y,.778,.844));
      const turn=MathUtils.clamp((x-.027)/.052,0,1);
      out.addScaledVector(axis,add*(2*side-1)*(1-turn*turn*(3-2*turn)))
        .addScaledVector(forward[side]!,add*d*turn*(1-turn)*6/.052);
    }
    // Redirect compressed material toward the front and back using
    // the derivative of the transverse weight.
    return out.addScaledVector(axis,load*(2*side-1)*(1-h*h*(3-2*h)))
      .addScaledVector(forward[side]!,load*(p.z-z)*h*(1-h)*6/.132);
  }
  return {fit,move,shift,band};
}

export const medialGLSL=`
  uniform vec4 adductorBand[${rows+5}];
  vec3 medialShift(vec3 p) {
    float x=abs(p.x),y=p.y;
    vec4 axis=adductorBand[${rows}];
    if(axis.w<.5 || y<.498 || y>.87 || x>.18) return vec3(0.);
    float t=clamp((y-${start})/${step},0.,${rows-1}.);
    int i=int(t+.5);
    float u=t-float(i);
    vec4 l=adductorBand[max(0,i-1)],m=adductorBand[i],n=adductorBand[min(${rows-1},i+1)];
    vec2 a=p.x>0.?l.zw:l.xy,b=p.x>0.?m.zw:m.xy,c=p.x>0.?n.zw:n.xy;
    vec3 forward=adductorBand[p.x>0.?${rows+2}:${rows+1}].xyz;
    vec3 w=vec3(a.x,b.x,c.x)*vec3(.5*(.5-u)*(.5-u),.75-u*u,.5*(.5+u)*(.5+u));
    float z=dot(w,vec3(a.y,b.y,c.y))/max(1.e-8,w.x+w.y+w.z);
    float h=clamp((x-.048)/.132,0.,1.);
    float r=(p.z-z)/.131;
    float pressure=(w.x+w.y+w.z)*exp(-r*r)*smoothstep(.498,.572,y)*(1.-smoothstep(.788,.87,y))*smoothstep(0.,.007,x);
    vec3 motion=pressure*(axis.xyz*sign(p.x)*(1.-h*h*(3.-2.*h))+forward*(p.z-z)*h*(1.-h)*6./.132);
    vec4 band=adductorBand[p.x>0.?${rows+4}:${rows+3}];
    if(band.x>0. && x<.079) {
      vec2 offset=(p.yz-band.yz)/vec2(band.w,.106);
      vec2 gates=max(vec2(0.),1.-offset*offset);
      float gate=gates.x*gates.y;
      float add=band.x*gate*gate*gate*smoothstep(0.,.007,x)*(1.-smoothstep(.778,.844,y));
      float turn=clamp((x-.027)/.052,0.,1.);
      motion+=add*(axis.xyz*sign(p.x)*(1.-turn*turn*(3.-2.*turn))+forward*(p.z-band.z)*turn*(1.-turn)*6./.052);
    }
    return motion;
  }
`;


type Deformation={sample(r:Vector3,p:Vector3,d:Vector3):Vector3};

// Check the actual medial surface of a fitted compression panel after
// the knee has spread into the thigh. Read one inward-facing material
// point per square and keep the selected vertices fixed across frames.
// This pass leaves the open hem and the shared inseam free to rotate.
export function panelContact(band:Float32Array) {
  type Site={r:Vector3;p:Vector3;weights:number[];press:number;x:number};
  const axis=origin(),point=origin(),delta=origin();
  const sites:Site[][]=[[],[]];
  function fit(panel:SkinnedMesh|undefined,names:number[]) {
    sites[0]=[];sites[1]=[];
    if(!panel) return;
    const g=panel.geometry,p=g.getAttribute("position"),joints=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
    const cells=new Map<number,number>();
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(Math.abs(x)<.005 || Math.abs(x)>.061 || y<.638 || y>.775 || z<-.073 || z>.169) continue;
      const cell=Math.round(63*y)*64+Math.round(63*z)+(x>0 ? 4096 : 0);
      const prev=cells.get(cell);
      if(prev===undefined || Math.abs(p.getX(prev))>Math.abs(x)) cells.set(cell,i);
    }
    for(const i of cells.values()) {
      const weights=new Array<number>(names.length).fill(0);
      for(let k=0;k<4;k++) {
        const j=names.indexOf(joints.getComponent(i,k));
        if(j>=0) weights[j]=weights[j]!+w.getComponent(i,k);
      }
      const r=origin().fromBufferAttribute(p,i);
      sites[r.x>0 ? 1 : 0]!.push({r,p:origin(),weights,press:0,x:0});
    }
  }
  function move(mats:Matrix4[],roll:Vector4,knee:Deformation,hips:Surface,tissue?:Surface) {
    if(!sites[0]!.length || !sites[1]!.length) return;
    axis.fromArray(band,rows*4);
    const gap=.0021;
    let lo=1,hi=-1;
    for(let side=0;side<2;side++) for(const s of sites[side]!) {
      const {r,p,weights:w}=s;
      s.press=0;
      const leg=w[0]!+w[1]!,share=thighShare(r.y,r.z,roll,w[1]!,w[0]!);
      const thigh=share/Math.max(.0001,leg),rest=(1-share)/Math.max(.0001,1-leg);
      p.setScalar(0);
      for(let j=0;j<w.length;j++) if(w[j]) p.addScaledVector(point.copy(r).applyMatrix4(mats[j]!),w[j]!*(j<2 ? thigh : rest));
      if(tissue) p.add(tissue.sample(r,delta));
      p.add(hips.sample(r,delta));
      p.add(knee.sample(r,p,delta));
      const x=s.x=p.dot(axis);
      if(side) lo=Math.min(lo,x);
      else hi=Math.max(hi,x);
    }
    if(lo-hi>=gap) return;
    let active=false;
    for(const a of sites[0]!) {
      if(a.x+gap<=lo) continue;
      for(const b of sites[1]!) {
        const d=a.x-b.x,overlap=gap+d;
        if(overlap<=0) continue;
        const pressure=overlap-(a.p.distanceToSquared(b.p)-d*d)/.12;
        if(pressure<=0) continue;
        active=true;
        a.press=Math.max(a.press,pressure);
        b.press=Math.max(b.press,pressure);
      }
    }
    if(!active) return;
    band[4*rows+3]=1;
    // Fit a compact residual around each pressure centre. Weight
    // the moments toward the largest contact and leave a taper for
    // the more lightly compressed rows at either end.
    for(let side=0;side<2;side++) {
      const k=4*(rows+3+side);
      let sum=0,y=0,square=0,z=0,peak=0;
      for(const s of sites[side]!) if(s.press>0) {
        const w=s.press**3;
        peak=Math.max(peak,s.press);
        sum+=w;
        y+=w*s.r.y;
        z+=w*s.r.z;
        square+=w*s.r.y*s.r.y;
      }
      if(sum<=1.e-20) continue;
      const center=y/sum,spread=Math.sqrt(Math.max(0,square/sum-center*center));
      band[k]=Math.min(.006,.61*peak);
      band[k+1]=center;
      band[k+2]=z/sum;
      band[k+3]=Math.min(.123,.081+3*spread);
    }
  }
  return {fit,move};
}
