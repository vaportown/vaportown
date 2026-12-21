import { type BufferAttribute, type BufferGeometry, type Object3D, type SkinnedMesh, MathUtils, Vector3 } from "three";
import { fittedTop, fittedBottom } from "./fitness-underwear";
import { patterns } from "./fitness-patterns";
import { incline } from "./fitness-necklace-support";
import type { Profile } from "./roster";

const {abs,max,min,hypot,atan2,ceil,floor,sin,cos,PI}=Math;
const {lerp,smoothstep:smooth,clamp}=MathUtils;
const tau=2*PI,columns=112,rows=101,start=.596,step=.0096,center=.025;
const pitch=columns/tau;
type Attribute=ReturnType<BufferGeometry["getAttribute"]>;
type Sheet={base:Attribute;live:Attribute;drift?:Attribute;ids:Attribute;weights:Attribute;relief:Attribute};
type Corner={sheet:Sheet;i:number;j:number;k:number;s:number;t:number;r:number;h:number;delta:Vector3;stamp:number};
export type Anchor={point:Vector3;axis:Vector3;weights:number[];bones:number[];relief:Vector3};
const cell=(x:number,y:number)=>columns*y+(x+2*columns)%columns;
const project=(a:number,h:number,r:number)=>h-incline(a)*clamp(r-.08,-.037,.124)*smooth(h,1.048,1.41);

// Cast a ring of rays through each band of the underlying outfit.
// The rays tilt over the shoulder. The scye, collar and waist then
// share a single continuous chart, even where the torso stops being
// star-shaped in a horizontal slice. Preserve the supporting faces so
// a second layer follows the first one's moving folds and hemlines.
export function cutChart(model:Object3D,skin:SkinnedMesh,body:SkinnedMesh,p:Profile,
    relaxed?:BufferAttribute,below?:SkinnedMesh) {
  const sites:Array<Corner|undefined>=new Array(rows*columns);
  const arm=skin.skeleton.bones.map(b=>/Arm|Hand/.test(b.name));
  const worn=patterns(p);
  const sharedSkirt=worn.top?.cut==="dress" || worn.bottom?.cut==="skirt";
  function add(item:Object3D|undefined,kind:"skin"|"upper"|"lower"|"tee"|"full",drape?:BufferAttribute) {
    if(!item || kind!=="skin" && !item.visible) return;
    const mesh=item as SkinnedMesh;
    if(!mesh.isSkinnedMesh) return;
    const g=mesh.geometry,index=g.index?.array;
    const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
    const live=drape??g.getAttribute("position");
    if(!index || !live || !ids || !weights) return;
    const base=drape??g.getAttribute("cutPosition")??live;
    const drift=drape ? g.getAttribute("clothDelta") : undefined;
    const sheet:Sheet={ids,weights,base,live,relief:g.getAttribute("proximity"),...(drift ? {drift} : {})};
    const n=base.count,u=new Float32Array(n),v=u.slice(),depth=u.slice();
    for(let i=0;i<n;i++) {
      const x=base.getX(i),y=base.getY(i),z=base.getZ(i)-center,a=abs(x);
      if(y<.513 || y>1.578 || a>.39 || kind==="lower" && y>1.118 || kind==="tee" && y<.924) continue;
      if(kind==="skin" && y>1.509 && z>.073) continue;
      if(a>.124) {
        let load=0;
        for(let j=0;j<4;j++) if(arm[ids.getComponent(i,j)!]) load+=weights.getComponent(i,j);
        // Leave the sleeve through its own opening. An imported
        // bell sleeve must not widen the whole chest of a waistcoat.
        if(load>.308 || y>1.094 && a>lerp(.239,.176,smooth(y,1.148,1.404))) continue;
        if(y>1.015 && a>.281) continue;
      }
      const theta=atan2(x,z),r=hypot(x,z);
      if(r<.024) continue;
      u[i]=theta*pitch;
      v[i]=(project(theta,y,r)-start)/step;
      depth[i]=r+(kind==="skin" ? 0 : .00062);
    }
    for(let m=0;m<index.length;m+=3) {
      const i=index[m]!,j=index[m+1]!,k=index[m+2]!;
      if(!depth[i] || !depth[j] || !depth[k]) continue;
      const x=u[i]!,y=v[i]!,dy=v[j]!-y,ey=v[k]!-y;
      let dx=u[j]!-x,ex=u[k]!-x;
      dx-=columns*Math.round(dx/columns);
      ex-=columns*Math.round(ex/columns);
      const d=dx*ey-ex*dy;
      if(abs(d)<1.e-8 || abs(dx)>13 || abs(ex)>13 || abs(dy)>28 || abs(ey)>28) continue;
      const left=ceil(x+min(0,dx,ex)),right=x+max(0,dx,ex);
      const low=max(0,ceil(y+min(0,dy,ey))),high=min(rows-1,y+max(0,dy,ey));
      for(let row=low;row<=high;row++) for(let col=left;col<=right;col++) {
        const s=((col-x)*ey-(row-y)*ex)/d,t=((row-y)*dx-(col-x)*dy)/d;
        if(s<0 || t<0 || s+t>1) continue;
        const r=depth[i]!*(1-s-t)+depth[j]!*s+depth[k]!*t;
        const where=cell(col,row);
        if((sites[where]?.r??0)>=r) continue;
        const h=(1-s-t)*base.getY(i)+s*base.getY(j)+t*base.getY(k);
        sites[where]={sheet,i,j,k,s,t,r,h,delta:new Vector3(),stamp:-1};
      }
    }
  }
  add(skin,"skin");add(body,"skin");
  if(worn.top) add(model.getObjectByName("Upper garment"),worn.complete ? "full" : "upper");
  else if(fittedTop(p.top)) {
    for(const name of ["Training top","Training singlet","Tracker vest"]) add(model.getObjectByName(name),"upper");
  } else {
    add(model.getObjectByName("Humanfemale_casualsuit01"),"tee");
    add(model.getObjectByName("Jacket"),"upper",relaxed);
    add(model.getObjectByName("Collar"),"upper");
  }
  if(worn.bottom) add(model.getObjectByName("Lower garment"),"lower");
  else if(!worn.complete) {
    if(fittedBottom(p.bottom)) add(model.getObjectByName("Compression shorts"),"lower");
    else {
      add(model.getObjectByName("Humanfemale_casualsuit01"),"lower");
      add(model.getObjectByName("Shorts"),"lower");
    }
  }
  add(model.getObjectByName("Set-in sleeves"),"upper");
  add(below,"upper");
  const fitted=sites.slice();
  // Extend the stationary sector into the gaps between the two legs,
  // brushing over the short span a single unbroken panel would cross.
  for(let pass=0;pass<18;pass++) {
    const prior=fitted.slice();
    let complete=true;
    for(let i=0;i<fitted.length;i++) if(!prior[i]) {
      const row=floor(i/columns),x=i%columns;
      fitted[i]=prior[cell(x+1,row)]??prior[cell(x-1,row)]??prior[i+columns]??prior[i-columns];
      complete=false;
    }
    if(complete) break;
  }
  // Constrain the maximum change of slope across the grain. A ridge
  // under a facing holds up the adjacent cloth, a hollow cannot draw
  // the new layer into the opening between two buttons.
  const radius=Float32Array.from(fitted,pt=>pt?.r??.129);
  const height=Float32Array.from(fitted,(pt,i)=>pt?.h??(start+step*floor(i/columns)));
  for(let i=0;i<height.length;i++) if(!sites[i]) {
    const a=(i%columns)/pitch;
    const theta=a>PI ? a-tau : a,h=start+step*floor(i/columns);
    height[i]=h+incline(theta)*clamp(radius[i]!-.08,-.037,.124)*smooth(h,1.048,1.41);
  }
  const copy=radius.slice();
  // Stretch a course across the two legs. A free apron or coat
  // cannot drop into the crotch like a pair of trousers. The
  // intersection of the centre ray with a chord between two angular
  // samples gives the unsupported span without an arbitrary oval.
  for(let d=16;d>=2;d--) {
    const span=2*cos(tau*d/columns);
    for(let k=0;k<rows && start+k*step<.968;k++) {
      const gain=1-smooth(start+k*step,.815,.968);
      for(let i=0;i<columns;i++) {
        const a=radius[cell(i-d,k)]!,b=radius[cell(i+d,k)]!,index=i+k*columns;
        const bound=span*a*b/(a+b);
        radius[index]=radius[index]!+gain*max(0,bound-radius[index]!);
      }
    }
  }
  for(let pass=0;pass<4;pass++) {
    copy.set(radius);
    for(let i=columns;i<radius.length-columns;i++) {
      const left=i%columns ? i-1 : i+columns-1,right=(i+1)%columns ? i+1 : i-columns+1;
      const a=copy[left]!,b=copy[right]!,u=copy[i+columns]!,d=copy[i-columns]!;
      radius[i]=max(radius[i]!-.00039,.256*(a+b)+.244*(u+d),max(a,b)-.0103,u-.0074,d-.0113);
    }
  }
  const item:number[]=[],mix:number[]=[];
  const hips=skin.skeleton.bones.findIndex(b=>b.name==="Hips");
  const legs=["LeftUpLeg","RightUpLeg"].map(name=>skin.skeleton.bones.findIndex(b=>b.name===name));
  const lobby=skin.skeleton.bones.findIndex(b=>b.name==="Spine2");
  const neck=skin.skeleton.bones.findIndex(b=>b.name==="Neck");
  // The skin reaches under the jaw. A shirt can lie against a chin,
  // but opening the mouth must never pull on the collar.
  const carrier=skin.skeleton.bones.map((b,i)=>
    /Jaw|Face|Head|Eye/.test(b.name) ? (neck<0 ? lobby : neck) : i);
  // Share each chart sample between the vertices of the cut, piping
  // and buttons. Each support triangle contributes at most 12 joints.
  // Keep all 12 until after bilinear interpolation so a small shoulder
  // or clavicle influence survives a boundary between two triangles.
  const counts=new Uint8Array(fitted.length);
  const joints=new Uint16Array(12*fitted.length),masses=new Float32Array(joints.length);
  const relief=new Float32Array(3*fitted.length);
  function map(key:number,pt:Corner) {
    const {i,j,k,s,t,sheet}=pt;
    let n=0;
    for(let z=0;z<3;z++) {
      const a=z===0 ? i : z===1 ? j : k;
      const f=z===0 ? 1-s-t : z===1 ? s : t;
      if(sheet.relief) {
        const p=sheet.relief;
        relief[key*3]=relief[key*3]!+f*p.getX(a);
        relief[key*3+1]=relief[key*3+1]!+f*p.getY(a);
        relief[key*3+2]=relief[key*3+2]!+f*p.getZ(a);
      }
      for(let slot=0;slot<4;slot++) {
        const influence=f*sheet.weights.getComponent(a,slot);
        if(influence<1e-5) continue;
        const id=carrier[sheet.ids.getComponent(a,slot)]!;
        let l=0;
        while(l<n && joints[12*key+l]!==id) l++;
        if(l===n) {
          joints[12*key+l]=id;
          n++;
        }
        masses[12*key+l]=masses[12*key+l]!+influence;
      }
    }
    counts[key]=n;
  }
  const totals=new Float64Array(skin.skeleton.bones.length);
  const active=new Uint16Array(48);
  function anchor(angle:number,h:number,out:Anchor,bind:boolean) {
    const a=angle*pitch,b=clamp((h-start)/step,0,rows-1.001);
    const x=floor(a),y=floor(b),u=a-x,v=b-y;
    let r=0,level=0;
    let used=0;
    out.relief.setScalar(0);
    for(let k=0;k<4;k++) {
      const key=cell(x+(k&1),y+(k>>1));
      const w=(k&1 ? u : 1-u)*(k&2 ? v : 1-v);
      r+=w*radius[key]!;
      level+=w*height[key]!;
      if(bind) {item.push(key);mix.push(w);}
      const pt=fitted[key];
      if(!pt) continue;
      if(!counts[key]) map(key,pt);
      out.relief.x+=w*relief[3*key]!;
      out.relief.y+=w*relief[3*key+1]!;
      out.relief.z+=w*relief[3*key+2]!;
      for(let l=0;l<counts[key]!;l++) {
        const id=joints[12*key+l]!,load=w*masses[12*key+l]!;
        if(load<1.e-5) continue;
        if(!totals[id]) active[used++]=id;
        totals[id]=totals[id]!+load;
      }
    }
    for(let j=0;j<4;j++) out.bones[j]=out.weights[j]=0;
    for(let i=0;i<used;i++) {
      const id=active[i]!,load=totals[id]!;
      totals[id]=0;
      let j=0;
      while(j<4 && (load<out.weights[j]! || load===out.weights[j]! && id>=out.bones[j]!)) j++;
      if(j===4) continue;
      for(let k=3;k>j;k--) {
        out.bones[k]=out.bones[k-1]!;
        out.weights[k]=out.weights[k-1]!;
      }
      out.bones[j]=id;
      out.weights[j]=load;
    }
    if(!used) {out.bones[0]=lobby; out.weights[0]=1;}
    const sum=out.weights[0]!+out.weights[1]!+out.weights[2]!+out.weights[3]!;
    for(let i=0;i<4;i++) out.weights[i]=out.weights[i]!/sum;
    // Spread the change of support across the front and rear of the
    // coat. Copying the trousers' side-specific weights puts the two
    // halves of the same hem on opposing legs during the swing phase.
    if(!sharedSkirt && h<.911) {
      const u=smooth(r*sin(angle),-.151,.151);
      const stride=1-smooth(h,.77,.913);
      const fade=1-smooth(h,.868,.911);
      const leg=legs.map(id=>out.bones.reduce((v,b,i)=>id===b ? v+out.weights[i]! : v,0));
      const split=lerp(leg[0]!+leg[1]!,stride,fade);
      out.bones[0]=hips;
      out.bones[1]=legs[0]!;
      out.bones[2]=legs[1]!;
      out.bones[3]=0;
      out.weights[0]=1-split;
      out.weights[1]=u*split;
      out.weights[2]=(1-u)*split;
      out.weights[3]=0;
    }
    const turn=MathUtils.euclideanModulo(angle+PI,tau)-PI;
    out.point.set(r*sin(angle),level,center+r*cos(angle));
    out.axis.set(sin(angle),.79*incline(turn)*smooth(h,1.237,1.435),cos(angle)).normalize();
  }
  const now=new Vector3(),rest=new Vector3();
  let stamp=0;
  function move(pt:Corner) {
    if(pt.stamp===stamp) return;
    pt.stamp=stamp;
    pt.delta.setScalar(0);
    const {sheet:{base,live,drift},s,t}=pt;
    if(base===live && !drift) return;
    for(let i=0;i<3;i++) {
      const id=i===0 ? pt.i : i===1 ? pt.j : pt.k;
      const w=i===0 ? 1-s-t : i===1 ? s : t;
      now.fromBufferAttribute(live,id).sub(rest.fromBufferAttribute(base,id));
      if(drift) now.add(rest.fromBufferAttribute(drift,id));
      pt.delta.addScaledVector(now,w);
    }
  }
  return {
    anchor,
    updates() {
      const ids=Uint16Array.from(item),weights=Float32Array.from(mix);
      return (delta:Float32Array)=>{
        stamp++;
        const value=new Vector3();
        for(let i=0;i<ids.length;i+=4) {
          value.setScalar(0);
          for(let j=i;j<i+4;j++) {
            const pt=fitted[ids[j]!];
            if(!pt) continue;
            move(pt);
            value.addScaledVector(pt.delta,weights[j]!);
          }
          value.toArray(delta,3*i/4);
        }
      };
    },
  };
}
export type CutChart=ReturnType<typeof cutChart>;
export const pin=():Anchor=>({point:new Vector3(),axis:new Vector3(),bones:[],weights:[],relief:new Vector3()});
