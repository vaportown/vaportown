import { bootCut } from "./fitness-footwear";
import type { Hem } from "./fitness-sew-turnup";
import { MathUtils, Matrix4, Vector3, type BufferGeometry, type SkinnedMesh } from "three";

const {smoothstep:smooth,clamp,lerp}=MathUtils;
const columns=24,rows=22,start=.063,dy=.009;
const azimuth=(x:number,z:number)=>Math.atan2(x,z)*(columns/(2*Math.PI))+columns/2;

// Follow the foot roll in shin space. A map of the moving instep avoids
// attaching the cloth directly to the shoe or rebuilding a full mesh BVH.
function instep(g:BufferGeometry,side:number,foot:number,toes:number) {
  const p=g.getAttribute("position"),weights=g.getAttribute("skinWeight"),bones=g.getAttribute("skinIndex");
  const selected:number[]=[],seen=new Set<number>();
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(side*x<.072 || y<.023 || y>.268 || z>.142) continue;
    const key=Math.round(x*220)*65536+Math.round(y*220)*256+Math.round(z*220);
    if(seen.has(key)) continue;
    seen.add(key);
    let mass=0;
    for(let j=0;j<4;j++) {
      const id=bones.getComponent(i,j);
      if(id===foot || id===toes) mass+=weights.getComponent(i,j);
    }
    selected.push(x,y,z,mass);
  }
  return Float32Array.from(selected);
}

function last(ankle:Vector3,axis:Vector3) {
  const r=new Float32Array(rows*columns);
  const rotated=new Vector3();
  function measure(sample:Float32Array,relative:Matrix4) {
    r.fill(0);
    for(let i=0;i<sample.length;i+=4) {
      const x=sample[i]!,y=sample[i+1]!,z=sample[i+2]!,amount=sample[i+3]!;
      rotated.set(x,y,z).applyMatrix4(relative);
      const h=lerp(y,rotated.y,amount)-ankle.y;
      const u=(ankle.y+h-start)/dy,k=Math.round(u);
      if(k<0 || k>=rows) continue;
      const a=lerp(x,rotated.x,amount)-ankle.x-axis.x*h;
      const b=lerp(z,rotated.z,amount)-ankle.z-axis.z*h;
      const v=azimuth(a,b),j=Math.round(v);
      const d=Math.min(.098,Math.sqrt(a*a+b*b));
      for(let m=Math.max(0,k-1);m<=Math.min(rows-1,k+1);m++) {
        const base=d-.0124*Math.abs(m-u);
        for(let n=j-1;n<=j+1;n++) {
          const span=n-v,t=m*columns+(n+columns)%columns;
          r[t]=Math.max(r[t]!,base-.0071*span*span);
        }
      }
    }
    // Limit section-to-section changes at the back of the shoe and
    // fill sparse angular sectors near the open tongue.
    for(let i=columns;i<r.length;i++) r[i]=Math.max(r[i]!,r[i-columns]!-.011);
    for(let i=r.length-columns-1;i>=0;i--) r[i]=Math.max(r[i]!,r[i+columns]!-.011);
  }
  function at(y:number,col:number) {
    const u=clamp((y-start)/dy,0,rows-1.0001),k=Math.floor(u),j=Math.floor(col);
    const left=k*columns+j%columns,right=k*columns+(j+1)%columns;
    const a=lerp(r[left]!,r[right]!,col-j),b=lerp(r[left+columns]!,r[right+columns]!,col-j);
    return lerp(a,b,u-k);
  }
  return {measure,at};
}

function trouserLeg(g:BufferGeometry,skin:SkinnedMesh,shoe:SkinnedMesh,footwear:number,side:number,hemTurn:Hem) {
  const rig=skin.skeleton,pos=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const joint=(name:string)=>rig.bones.findIndex(b=>b.name===(side>0 ? "Left" : "Right")+name);
  const foot=joint("Foot"),toes=joint("ToeBase"),shin=joint("Leg");
  const anchor=(id:number)=>new Vector3().setFromMatrixPosition(rig.boneInverses[id]!.clone().invert());
  const ankle=anchor(foot),axis=anchor(shin).sub(ankle);
  axis.divideScalar(axis.y);
  const bare=instep(skin.geometry,side,foot,toes),upper=footwear ? instep(shoe.geometry,side,foot,toes) : undefined;
  const section=last(ankle,axis),shaft=new Matrix4(),relative=new Matrix4(),world=new Matrix4();
  const pins:{i:number,x:number,y:number,z:number,r:number,col:number,u:number,v:number,w:number}[]=[];
  let low=1;
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(y>.281 || x*side<0 || hemTurn?.held(i)) continue;
    const a=x-ankle.x-axis.x*(y-ankle.y),b=z-ankle.z-axis.z*(y-ankle.y);
    const r=Math.max(.005,Math.sqrt(a*a+b*b));
    pins.push({i,x:a/r,z:b/r,y,r,col:azimuth(a,b),u:x,v:y,w:z});
    low=Math.min(low,y);
  }
  if(!pins.length || low>.194) return;
  const widths=pins.filter(p=>p.y<low+.061).map(p=>p.r).sort((a,b)=>a-b);
  const radius=widths[Math.floor(widths.length/2)]!;
  const spread=hemTurn ? clamp(radius-.058,0,.022) : 0;
  const hem=Float32Array.from({length:columns},()=>low+.029);
  for(const pin of pins) {
    const j=Math.round(pin.col)%columns;
    hem[j]=Math.min(hem[j]!,pin.y);
  }
  const rim=hem.map((h,i)=>.5*h+.25*(hem[(i+1)%columns]!+hem[(i+columns-1)%columns]!));
  for(const p of pins) {
    const j=Math.floor(p.col);
    p.y-=.79*(lerp(rim[j%columns]!,rim[(j+1)%columns]!,p.col-j)-low)*(1-smooth(p.y,low,low+.086));
    ids.setXYZW(p.i,shin,0,0,0);
    weights.setXYZW(p.i,1,0,0,0);
  }
  function project(bind:boolean) {
    const sole=upper && (bind || shoe.visible) ? upper : undefined;
    if(!bind) {
      const bone=(out:Matrix4,id:number)=>out.multiplyMatrices(rig.bones[id]!.matrixWorld,rig.boneInverses[id]!);
      bone(shaft,shin);
      relative.copy(shaft).invert().multiply(bone(world,foot));
    }
    section.measure(sole??bare,relative);
    const m=shaft.elements,pitch=relative.elements[9];
    const scale=Math.hypot(m[1],m[5],m[9]);
    const kneel=smooth(-pitch,.42,.75)*smooth(-m[9]/scale,.39,.84);
    const flex=smooth(pitch,.045,.57);
    const height=Math.max(low,sole ? (bootCut(footwear) ? .112 : .091) : .084);
    // A wider opening hangs farther over the instep. A high shaft
    // also takes up the return at the rear of the leg when it bends.
    const drop=sole ? .79*spread*(1-kneel) : 0;
    const boot=sole && bootCut(footwear) ? .758*spread : 0;
    for(const p of pins) {
      const front=.5+.5*p.z,along=p.y-low;
      const turn=1-smooth(along,.015,.18);
      const take=height-low-drop*(.78+.35*front)+(.028-.016*front)*kneel+(.008+.013*flex)*front+.009*flex;
      const mobility=bind ? 0 : 1-.72*turn;
      const offset=(pos.getY(p.i)-p.v)*mobility;
      const h=p.y+turn*take+offset;
      const wave=smooth(along,.008,.042)*(1-smooth(along,.084,.155));
      const slack=(.0011+.0026*flex+.0017*kneel)*wave*Math.sin(132*along-1.3*p.x+1.8*p.z+2.1*pitch);
      const center=radius*(.903+.18*p.z*p.z);
      const returnFold=boot*(1-smooth(p.z,-.56,.72))*(1-smooth(p.y,.15,.27));
      const width=lerp(p.r,center,.72*turn)+slack-returnFold;
      // Apply the simulated bend before contact. A moving fold must not
      // push a previously measured ring through a tall boot.
      const a=p.x*width+(pos.getX(p.i)-p.u)*mobility;
      const b=p.z*width+(pos.getZ(p.i)-p.w)*mobility;
      const r=Math.max(.005,Math.sqrt(a*a+b*b));
      const support=section.at(h,azimuth(a,b))+(sole ? .008 : .0045);
      const space=support-r;
      const gain=1+.5*(space+Math.sqrt(space*space+.000012))*(1-smooth(p.y,.214,.28))/r;
      let x=ankle.x+axis.x*(h-ankle.y)+a*gain;
      let z=ankle.z+axis.z*(h-ankle.y)+b*gain;
      let y=h;
      if(kneel>0) {
        const clearance=(m[1]*x+m[5]*h+m[9]*z+m[13])/scale;
        const press=Math.max(0,.016-clearance);
        const push=kneel*press*press/(press+.010)/scale;
        x+=m[1]*push;
        y+=m[5]*push;
        z+=m[9]*push;
      }
      pos.setXYZ(p.i,x,y,z);
      if(bind) {
        p.u=pos.getX(p.i);
        p.v=pos.getY(p.i);
        p.w=pos.getZ(p.i);
      }
    }
  }
  project(true);
  return ()=>project(false);
}

// Attach the lower leg to the shin. The cuff can slide over the rolling
// instep and gather under compression without rotating with the sole.
export function fitCuffs(g:BufferGeometry,skin:SkinnedMesh,shoe:SkinnedMesh,footwear:number,turn?:Hem) {
  const right=trouserLeg(g,skin,shoe,footwear,-1,turn),left=trouserLeg(g,skin,shoe,footwear,1,turn);
  if(!right || !left) return;
  turn?.follow(g,true);
  return ()=>{right();left();turn?.follow(g);};
}
