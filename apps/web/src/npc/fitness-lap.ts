import { thighShare } from "./fitness-kinetic-adductors";
import { bodiceStay } from "./fitness-sew-tuck";
import { waistField } from "./fitness-sew-waist";
import { azimuth, shell } from "./fitness-hem";
import { lapSurface } from "./fitness-sew-lap";
import { MathUtils, Matrix3, Matrix4, Vector3, type Vector4, type BufferGeometry, type Skeleton } from "three";

export type LapPose={
  roll:Vector4;
  hinge:{sample:(cut:Vector3,out:Vector3)=>Vector3};
  world:Matrix4;
};
export function waistPalette({bones,boneInverses}:Skeleton,pose?:LapPose) {
  const local=new Matrix4(),axes=new Matrix3();
  const base=new Vector3(),offset=new Vector3();
  const v=new Vector3();
  const matrices=new Map<number,Matrix4>();
  // Keep each weighted affine transform local to its contact query.
  // The inverse below works directly on these nine coefficients so a
  // projection does not need another skinning pass or matrix allocation.
  const select=(g:BufferGeometry,floor=.75,pleated=false,halfWidth=.329,ceiling=1.17)=>{
    const pos=g.getAttribute("position"),joints=g.getAttribute("skinIndex"),load=g.getAttribute("skinWeight");
    const cut=g.getAttribute("cutPosition")??pos;
    const legs=new Int8Array(4*pos.count);
    const points:Array<{id:number;gain:number}>=[];
    const bonesAt:Array<Matrix4["elements"]>=[];
    const weights=new Float32Array(4*pos.count);
    for(let i=0;i<pos.count;i++) {
      const x=Math.abs(cut.getX(i)),y=cut.getY(i);
      if(y<floor || y>ceiling || x>halfWidth) continue;
      let attached=0;
      for(let k=0;k<4;k++) {
        const id=joints.getComponent(i,k),w=load.getComponent(i,k);
        if(/Arm|Hand/.test(bones[id]!.name)) attached+=w;
        if(!matrices.has(id)) matrices.set(id,new Matrix4());
        bonesAt[i*4+k]=matrices.get(id)!.elements;
        weights[i*4+k]=w;
        if(pose) legs[4*i+k]=id===pose.roll.x ? 1 : id===pose.roll.y ? -1 : 0;
      }
      if(attached>.4) continue;
      const gain=MathUtils.smoothstep(y,.75,.862)*(1-MathUtils.smoothstep(y,1.087,1.158));
      points.push({id:i,gain});
    }
    const move=new Vector3();
    let a=0,b=0,c=0,d=0,e=0,f=0,h=0,j=0,k=0;
    function read(id:number,fitted=false) {
      const x=pos.getX(id),y=pos.getY(id),z=pos.getZ(id);
      let tx=0,ty=0,tz=0;
      a=b=c=d=e=f=h=j=k=0;
      const first=id*4;
      // Match the same thigh rotation blend as the garment shader.
      let thigh=1,trunk=1;
      if(fitted && pose && y>.666 && y<1.114) {
        let left=0,right=0;
        for(let i=first;i<first+4;i++) {
          if(legs[i]===1) left+=weights[i]!;
          else if(legs[i]===-1) right+=weights[i]!;
        }
        const influence=left+right;
        if(influence>.0001 && influence<.9999) {
          const share=thighShare(y,z,pose.roll,left,right);
          thigh=share/influence;
          trunk=(1-share)/(1-influence);
        }
      }
      for(let i=first;i<first+4;i++) {
        const w=weights[i]!*(fitted ? legs[i] ? thigh : trunk : 1);
        if(!w) continue;
        const m=bonesAt[i]!;
        a+=w*m[0]; b+=w*m[4]; c+=w*m[8]; tx+=w*m[12];
        d+=w*m[1]; e+=w*m[5]; f+=w*m[9]; ty+=w*m[13];
        h+=w*m[2]; j+=w*m[6]; k+=w*m[10]; tz+=w*m[14];
      }
      v.x=a*x+b*y+c*z+tx;
      v.y=d*x+e*y+f*z+ty;
      v.z=h*x+j*y+k*z+tz;
      if(fitted && pose) {
        base.fromBufferAttribute(cut,id);
        const release=pleated ? MathUtils.smoothstep(base.y,.76,.928) : 1;
        v.addScaledVector(pose.hinge.sample(base,offset).applyMatrix3(axes),release);
      }
      return v;
    }
    // Called on the point returned by read(). Near full flexion the
    // blended matrix can become singular. Fade to its transpose there.
    function displace(x:number,y:number,z:number) {
      const ax=e*k-f*j,bx=c*j-b*k,cx=b*f-c*e;
      const ay=f*h-d*k,by=a*k-c*h,cy=c*d-a*f;
      const az=d*j-e*h,bz=b*h-a*j,cz=a*e-b*d;
      const det=a*ax+b*ay+c*az;
      const mix=det>=.32 ? 1 : MathUtils.smoothstep(det,.06,.32);
      const scale=mix ? mix/det : 0;
      move.x=scale*(ax*x+bx*y+cx*z);
      move.y=scale*(ay*x+by*y+cy*z);
      move.z=scale*(az*x+bz*y+cz*z);
      if(mix<1) {
        move.x+=(1-mix)*(a*x+d*y+h*z);
        move.y+=(1-mix)*(b*x+e*y+j*z);
        move.z+=(1-mix)*(c*x+f*y+k*z);
      }
      const l=move.lengthSq();
      if(l>.116*.116) move.multiplyScalar(.116/Math.sqrt(l));
      return move;
    }
    // Extra layers have a bind-space drape and a second correction
    // after skinning. Keep the joint blend and hinge sample at the
    // registered point, matching the order in the outer-layer shader.
    function clothed(id:number,rest:ReturnType<BufferGeometry["getAttribute"]>,
        travel:ReturnType<BufferGeometry["getAttribute"]>) {
      read(id,true);
      const x=rest.getX(id),y=rest.getY(id),z=rest.getZ(id);
      v.x+=a*x+b*y+c*z;
      v.y+=d*x+e*y+f*z;
      v.z+=h*x+j*y+k*z;
      return v.add(move.fromBufferAttribute(travel,id).applyMatrix3(axes));
    }
    return {points,read,articulated:(id:number)=>read(id,true),clothed,displace};
  };
  function update(inverse:Matrix4) {
    if(pose) axes.setFromMatrix4(local.multiplyMatrices(inverse,pose.world));
    for(const [id,m] of matrices) m.multiplyMatrices(inverse,bones[id]!.matrixWorld).multiply(boneInverses[id]!);
  }
  return {select,update,v};
}

// Resolve overlap at the waist in the moving pelvis frame. The lower
// garment supplies a radial profile, including displaced pleats. Giving
// the shirt the same outward offset across a patch preserves the facing,
// zipper, and buttons on the front of the jacket.
export function waistband(outer:BufferGeometry,lining:BufferGeometry,skeleton:Skeleton,tuck:boolean,knit:boolean,ease:number,body?:BufferGeometry,pleated=false,pose?:LapPose,ribbed=false,waisted=false) {
  const {bones,boneInverses}=skeleton;
  const hip=bones.findIndex(b=>b.name==="Hips");
  const inverse=new Matrix4();
  const {select,update,v}=waistPalette(skeleton,pose);
  const inside=select(lining,pose && !tuck ? .656 : .75,pleated);
  const outside=select(outer,.75,false,.329,waisted ? 1.335 : 1.17);
  const core=body ? select(body) : undefined;
  const flesh=body ? shell(body,i=>{
    const h=body.getAttribute("position").getY(i);
    return h>.854 && h<1.167;
  },true) : undefined;
  const ids=new Set(inside.points.filter(pin=>pin.gain>0).map(v=>v.id));
  const layer=shell(lining,i=>ids.has(i),pleated);
  // Follow only the upper band when the shirt is tucked. A pleated
  // skirt on the lap can cross the same height almost at the knee.
  // That distant outer crossing must not release the tucked edge.
  const lip=tuck && pleated ? shell(lining,i=>{
    if(!ids.has(i)) return false;
    const cut=lining.getAttribute("cutPosition");
    const x=azimuth(cut.getX(i),cut.getZ(i));
    return cut.getY(i)>layer.upper(x)-.032;
  },true) : undefined;
  const stay=waisted && lip ? bodiceStay(lining) : undefined;
  const pos=outer.getAttribute("position"),hem=outer.getAttribute("cutPosition");
  const pins=stay ? outside.points.filter(({id})=>hem.getY(id)<=1.17) : outside.points;
  const fold=stay ? outside.points.filter(({id})=>hem.getY(id)>1.17 && hem.getZ(id)>.062) : [];
  const field=waistField(pos,pins,v);
  const {displacements}=field;
  let handles=field.dense.samples;
  const slack=[.015,.009,.021,.03][ease]!;
  const edge:number[]=[];
  if(pose && !tuck) for(let i=0;i<outside.points.length;i++) {
    const {id}=outside.points[i]!;
    if(hem.getY(id)<1.044 && hem.getZ(id)>-.071) edge.push(i);
  }
  let surface:ReturnType<typeof lapSurface>|undefined;
  // The front courses shorten in a deep bend. They can cross the
  // abdomen above the lap even after the waist handles lift the hem.
  const front=ribbed ? outside.points.flatMap(({id},i)=>
    hem.getY(id)>.94 && hem.getY(id)<1.16 && hem.getZ(id)>.042 ? [i] : []) : [];
  const current=new Vector3();
  const strips=24,lift=new Float32Array(strips),tmp=lift.slice();
  const strip=(i:number)=>(i+strips)%strips;
  const smooth=MathUtils.smoothstep;
  // A rising thigh can put the lap in front of the shirt. Search for
  // clearance along the torso first. Distribute the rise over adjacent
  // folds so the lower edge stays a continuous arc through the bend.
  function raiseHem() {
    lift.fill(0);
    for(const {id} of handles) {
      outside.read(id);
      const low=smooth(v.y,.66,.791)*(1-smooth(v.y,.93,1.054));
      if(v.z<.04 || !low) continue;
      const x=azimuth(v.x,v.z),r=Math.sqrt(v.x*v.x+(v.z-.025)*(v.z-.025));
      const gap=layer.at(x,v.y)-r;
      if(gap<.006) continue;
      // Integrate the covered length instead of stopping at the first
      // section boundary. This changes continuously as a pleat passes.
      let amount=0;
      const rim=layer.upper(x);
      for(let k=0;k<10;k++) {
        const h=v.y+.012*(k+.5);
        const d=layer.at(x,h)-r;
        amount+=.012*smooth(d,-.021,.026)*(1-smooth(h,rim-.008,rim+.037));
      }
      amount*=low*smooth(v.z,.04,.162)*smooth(gap,.006,.082);
      for(let j=Math.floor(x*.5)-1;j<=Math.floor(x*.5)+2;j++) {
        const value=amount*(1-smooth(Math.abs(j-x*.5),.18,1.82));
        lift[strip(j)]=Math.max(lift[strip(j)]!,value);
      }
    }
    for(let pass=0;pass<3;pass++) {
      for(let j=0;j<strips;j++)
        tmp[j]=.54*lift[j]!+.23*(lift[strip(j-1)]!+lift[strip(j+1)]!);
      lift.set(tmp);
    }
  }
  // The back of a tucked shirt can pull free in deep flexion. Walk
  // its hanging edge in the pelvis frame and restore a narrow overlap.
  // A periodic smoothing pass avoids steps between adjacent samples.
  function tuckHem() {
    lift.fill(-.055);
    for(const {id} of handles) {
      outside.read(id);
      if(v.y>1.095) continue;
      const x=azimuth(v.x,v.z);
      // Keep at least 33 mm tucked as the belt falls. A high belt
      // can take up a little slack. Pulling the entire excess back
      // above it would invert the courses where the shirt releases.
      const overlap=layer.upper(x)-.033-v.y;
      const reserve=overlap>0 ? .017*Math.tanh(overlap/.017) : overlap;
      const j=strip(Math.round(x*.5));
      lift[j]=Math.max(lift[j]!,reserve);
    }
    for(let pass=0;pass<2;pass++) {
      for(let j=0;j<strips;j++)
        tmp[j]=.48*lift[j]!+.26*(lift[strip(j-1)]!+lift[strip(j+1)]!);
      lift.set(tmp);
    }
  }
  return (crowd=false)=>{
    handles=(crowd ? field.grouped : field.dense).samples;
    inverse.multiplyMatrices(bones[hip]!.matrixWorld,boneInverses[hip]!).invert();
    update(inverse);
    // A tucked shirt must find the moving upper lip of the skirt
    // after both pieces inherit the bent thigh and torso adjustment.
    const dressed=!!lip && !!pose && !crowd;
    layer.update(dressed ? inside.articulated : inside.read,crowd);
    lip?.update(dressed ? inside.articulated : inside.read);
    stay?.update(dressed ? inside.articulated : inside.read);
    if(core) flesh!.update(core.read,crowd);
    if(tuck) tuckHem();
    else raiseHem();
    displacements.fill(0,0,handles.length*3);
    for(let i=0;i<handles.length;i++) {
      const {id,gain}=handles[i]!;
      outside.read(id);
      const x=azimuth(v.x,v.z);
      const j=Math.floor(x*.5);
      const rim=layer.upper(x)+.006;
      const rise=MathUtils.lerp(lift[strip(j)]!,lift[strip(j+1)]!,x*.5-j)
        *(1-(tuck ? smooth(v.y,rim-.023,rim+.143) : smooth(v.y,.896,1.176)));
      const h=v.y+rise;
      // A high rise meets the widening rib cage, where the radial
      // pressure field can otherwise average exposed and tucked rows.
      // Keep the shirt behind the edge until it actually clears it.
      const high=tuck ? smooth(rim,1.018,1.077) : 0;
      const fall=1-(tuck ? smooth(h,rim-.014+.017*high,rim+.009+.029*high) : smooth(h,rim+.003,rim+.073));
      if(!fall && !rise && !flesh) continue;
      const radius=layer.at(x,Math.min(rim-.009,h));
      const contact=smooth(radius,.039,.095);
      const r=Math.sqrt(v.x*v.x+(v.z-.025)*(v.z-.025));
      // Tucked tops remain behind the fabric. For knits, restrain
      // excess flare as well as preventing the belt from showing through.
      const gap=radius-r;
      const distance=tuck ? Math.max(-.088,Math.min(0,gap-.013-.003*high)) :
        Math.min(.065,Math.max(0,gap+.012))+(knit ? Math.max(-.032,Math.min(0,gap+slack)*.84) : 0);
      // A trouser band can restrain the hem only where the band is
      // present. Higher up, the moving abdomen is the support surface.
      const exposed=tuck ? 1-fall : 1;
      let shift=distance*gain*fall*contact;
      if(flesh && exposed) {
        const support=flesh.at(x,h);
        const gap=Math.min(.058,support+.011-r);
        if(gap>0) shift+=Math.max(0,gap*gain-shift)*exposed;
      }
      if(!rise && Math.abs(shift)<1e-7) continue;
      const gather=.061*rise*Math.sin(142.*v.y+1.25*x);
      const delta=(shift+gather)/Math.max(.064,r);
      const d=outside.displace(delta*v.x,rise,delta*(v.z-.025));
      displacements[3*i]=d.x;
      displacements[3*i+1]=d.y;
      displacements[3*i+2]=d.z;
    }
    field.scatter(crowd);
    // A narrow pleat may pass between two handles. Check the lower
    // edge of the outer layer at its full resolution, after the shared
    // displacement has been interpolated and transported to each fold.
    if(pleated && !tuck && !crowd) {
      for(const {id,gain} of outside.points) {
        outside.read(id);
        const x=azimuth(v.x,v.z),h=v.y,rim=layer.upper(x);
        if(h>rim+.022) continue;
        const r=Math.sqrt(v.x*v.x+(v.z-.025)*(v.z-.025));
        const gap=layer.at(x,h)+.009-r;
        if(gap<=0) continue;
        const t=Math.min(.038,gap)*gain*(1-smooth(h,rim,rim+.022))/Math.max(.066,r);
        const d=outside.displace(v.x*t,0,(v.z-.025)*t);
        pos.setXYZ(id,pos.getX(id)+d.x,pos.getY(id)+d.y,pos.getZ(id)+d.z);
      }
    }
    // A bent thigh is almost horizontal in pelvis space. The same
    // radius can intersect both the top and the bottom of the lap.
    // Project the overhanging front onto the upper surface in the
    // actual bent configuration, allowing for the turned hem.
    if(ribbed && !crowd) {
      const mass=flesh??layer;
      displacements.fill(0);
      for(const i of front) {
        const {id}=outside.points[i]!;
        outside.read(id);
        const radius=Math.sqrt(v.x*v.x+(v.z-.025)**2);
        const support=mass.at(azimuth(v.x,v.z),v.y);
        const load=smooth(hem.getZ(id),.042,.117)*smooth(hem.getY(id),.94,.986);
        const gap=Math.min(.034,support+.012-radius)*load;
        if(gap<=0) continue;
        const t=gap/Math.max(radius,.058);
        outside.displace(t*v.x,0,t*(v.z-.025)).toArray(displacements,3*i);
      }
      field.press();
    }
    if(pose && !tuck && !crowd && edge.length) {
      const bend=Math.max(pose.roll.z,pose.roll.w);
      const active=smooth(bend,.04,.42);
      if(active) {
        surface??=lapSurface(lining);
        surface.update(inside.articulated);
        if(ribbed) displacements.fill(0);
        for(const i of edge) {
          const {id}=outside.points[i]!;
          const t=active*smooth(hem.getZ(id),-.071,.008)*(1-smooth(hem.getY(id),.973,1.044));
          if(!t) continue;
          current.copy(outside.articulated(id));
          surface.project(v,.0087,t);
          if(v.equals(current)) continue;
          v.sub(current);
          const d=outside.displace(v.x,v.y,v.z);
          if(ribbed) d.toArray(displacements,3*i);
          else pos.setXYZ(id,pos.getX(id)+d.x,pos.getY(id)+d.y,pos.getZ(id)+d.z);
        }
        if(ribbed) field.press();
      }
    }
    if(!tuck || !flesh) return;
    // The upper front can graze the stay in a low reach. Lift just
    // that fold in the pelvis frame, independently of the tucked edge.
    if(stay) for(const {id} of fold) {
      outside.read(id,dressed);
      const lift=stay.lift(v);
      if(!lift) continue;
      const h=hem.getY(id);
      const load=smooth(h,1.17,1.203)*(1-smooth(h,1.287,1.335))*smooth(hem.getZ(id),.062,.116);
      const d=outside.displace(0,lift*load,0);
      pos.setXYZ(id,pos.getX(id)+d.x,pos.getY(id)+d.y,pos.getZ(id)+d.z);
    }
    // A deep bend can turn the front edge nearly horizontal. The
    // surrounding panel must stay smooth, but the very last tucked
    // strip must land between the body and the waistband.
    for(const {id,gain} of pins) {
      outside.read(id,dressed);
      const x=azimuth(v.x,v.z),edge=lip?.upper(x)??0;
      const rim=edge>.84 ? edge : layer.upper(x);
      const h=v.y;
      if(h<rim-.126 || h>rim+.078) continue;
      const r=Math.sqrt(v.x*v.x+(v.z-.025)*(v.z-.025));
      const covered=1-(lip ? smooth(h,rim-.001,rim+.033) : smooth(h,rim-.023,rim+.003));
      const lower=flesh.at(x,h)+.008;
      const band=lip?.at(x,Math.min(h,rim-.006))??0;
      const upper=(band>.052 ? band : layer.at(x,Math.min(h,rim-.006)))-(lip ? .0095 : .007);
      const inner=Math.min(upper,Math.max(lower,r));
      const outer=Math.max(lower,r);
      const fitted=MathUtils.lerp(outer,inner,covered);
      const delta=MathUtils.clamp(fitted-r,-.056,.043)*gain/Math.max(.066,r);
      current.set(v.x*delta,0,(v.z-.025)*delta);
      if(stay) {
        current.add(v);
        stay.press(current,true);
        current.sub(v);
      }
      const d=outside.displace(current.x,current.y,current.z);
      pos.setXYZ(id,pos.getX(id)+d.x,pos.getY(id)+d.y,pos.getZ(id)+d.z);
    }
  };
}
