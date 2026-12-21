import { BufferAttribute, MathUtils, type BufferGeometry } from "three";
import { along, forearmStation, radial, side } from "./fitness-forearm";
import { wristRoom } from "./fitness-jewelry-size";
import type { Profile } from "./roster";

const {smoothstep:smooth,lerp}=MathUtils;
const tau=2*Math.PI;
const count=24;
const origin=[.48022,1.07843,.19063] as const;

function section(g:BufferGeometry,sign:number,depth=.187) {
  const p=g.getAttribute("position"),points=[];
  for(let i=0;i<p.count;i++) {
    const x=sign*p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(x<.235 || y>1.35) continue;
    const u=forearmStation(x,y,z);
    if(u< -depth || u>.069) continue;
    const a=x-origin[0],b=y-origin[1],c=z-origin[2];
    const r=a*radial[0]+b*radial[1]+c*radial[2];
    const s=a*side[0]+b*side[1]+c*side[2];
    const h=Math.hypot(r,s);
    if(h>.01 && h<.119) points.push({i,u,r,s,h});
  }
  return points;
}

// Keep the four buttons and turned edge of the dinner sleeve intact.
// Take fullness from the outer forearm only where there is slack above
// the moving arm. Leave the fold over the elbow free for flexion.
function dinnerSleeve(g:BufferGeometry,skin:BufferGeometry,p:Profile,ease:number) {
  const pos=g.getAttribute("position");
  for(const sign of [1,-1]) {
    const arm=section(skin,sign,.305);
    const retreat=wristRoom(p,sign===1 ? 0 : 1);
    for(const q of section(g,sign,.267)) {
      const taper=smooth(q.u,-.265,-.194)*(1-smooth(q.u,-.14,-.061));
      if(!taper) continue;
      const u=q.u-retreat*smooth(q.u,-.219,-.016);
      let radius=0;
      for(const v of arm) {
        const d=u-v.u;
        if(Math.abs(d)<.05) radius=Math.max(radius,(q.r*v.r+q.s*v.s)/q.h-d*d/.145);
      }
      if(!radius) continue;
      const slack=q.h-radius-.0076-ease;
      const take=taper*MathUtils.clamp(.68*slack,0,.015)/q.h;
      if(!take) continue;
      const offset=(k:number)=>take*(radial[k]!*q.r+side[k]!*q.s);
      pos.setXYZ(q.i,pos.getX(q.i)-sign*offset(0),pos.getY(q.i)-offset(1),pos.getZ(q.i)-offset(2));
    }
  }
}

// Take the width and depth in the same frame as the wrist roll. The
// penalty along the arm bridges sparse skin rows without projecting the
// knuckles onto the opening. Leave room for the cuff to turn inside it.
function wrist(arm:ReturnType<typeof section>,u:number) {
  let right=0,left=0,top=0,bottom=0;
  for(const q of arm) {
    if(q.u>.003 || Math.abs(q.u-u)>.039) continue;
    const d=(q.u-u)**2/.077;
    right=Math.max(right,q.r-d);
    left=Math.max(left,-q.r-d);
    top=Math.max(top,q.s-d);
    bottom=Math.max(bottom,-q.s-d);
  }
  return {x:(right-left)/2,y:(top-bottom)/2,
    width:Math.max(.027,(right+left)/2),depth:Math.max(.021,(top+bottom)/2)};
}

// The single-breasted cut ends in an open sleeve. Sew in a poplin cuff
// with a turned edge before subdivision so both layers use the sleeve's
// skin weights, wrist flexion, contact, and live cloth displacement.
export function fitSuitCuffs(g:BufferGeometry,skin:BufferGeometry,p:Profile,dinner=false) {
  const ease=[0,-.001,.004,.009][p.ease]!;
  if(dinner) return dinnerSleeve(g,skin,p,ease);
  const pos=g.getAttribute("position"),start=pos.count;
  const rows=[[-.034,0],[-.015,0],[-.003,.0002],[-.0005,0],[0,-.001],[-.001,-.0019],[-.016,-.0019]] as const;
  const hem:number[]=[],uv:number[]=[],source:number[]=[],faces:number[]=[];
  for(const sign of [1,-1]) {
    const cloth=section(g,sign),arm=section(skin,sign);
    const retreat=wristRoom(p,sign===1 ? 0 : 1);
    const edge=cloth.filter(q=>q.u>-.041);
    if(edge.length<count || !arm.length) continue;
    const position=(k:number,u:number,r:number,s:number)=>
      (origin[k]!+along[k]!*u+radial[k]!*r+side[k]!*s)*(k ? 1 : sign);
    const slope=(a:number)=>.0018*Math.cos(a+.5);
    // Find the end around the whole opening. A single maximum would
    // preserve the slanted flare on the inner side of each wrist.
    const rim=Array.from({length:count},(_,k)=>{
      const a=k*tau/count,c=Math.cos(a),s=Math.sin(a);
      let best=edge[0]!,end=-Infinity;
      for(const q of edge) {
        const at=q.u-.187*(1-(q.r*c+q.s*s)/q.h);
        if(at>end) {end=at;best=q;}
      }
      return {end,index:best.i};
    });
    for(const q of cloth) {
      const gain=smooth(q.u,-.164,-.019);
      if(!gain) continue;
      const a=Math.atan2(q.s,q.r);
      const f=(1+a/tau)*count,j=Math.floor(f);
      const end=lerp(rim[j%count]!.end,rim[(j+1)%count]!.end,f-j);
      const u=q.u-(end+.012-slope(a))*smooth(q.u,-.185,-.022);
      const fit=wrist(arm,u-retreat*gain);
      const rise=Math.max(0,-u-.013);
      const seam=.00068*Math.cos(3*a+8*u)+.00061*Math.cos(2*a-17*u);
      const room=.0118+ease+.044*rise+seam;
      const r=lerp(q.r,fit.x+Math.cos(a)*(fit.width+room),gain);
      const s=lerp(q.s,fit.y+Math.sin(a)*(fit.depth+room+.002),gain);
      pos.setXYZ(q.i,position(0,u,r,s),position(1,u,r,s),position(2,u,r,s));
    }
    for(const [row,[offset,inset]] of rows.entries()) {
      const fit=wrist(arm,offset-retreat);
      for(let k=0;k<=count;k++) {
        const a=tau*(k%count)/count;
        const u=offset+slope(a),i=start+source.length;
        const r=fit.x+Math.cos(a)*(fit.width+.006+inset);
        const s=fit.y+Math.sin(a)*(fit.depth+.007+inset);
        source.push(rim[k%count]!.index);
        hem.push(position(0,u,r,s),position(1,u,r,s),position(2,u,r,s));
        uv.push(.702+.032*k/count,.014+.002*row);
        if(!row || !k) continue;
        const j=i-count-1;
        if(sign===1) faces.push(j-1,j,i,j-1,i,i-1);
        else faces.push(j-1,i,j,j-1,i-1,i);
      }
    }
  }
  if(!source.length) return;
  for(const [name,attribute] of Object.entries(g.attributes)) {
    const size=attribute.itemSize,length=(start+source.length)*size;
    const array=name==="skinIndex" ? new Uint16Array(length) : new Float32Array(length);
    array.set(attribute.array);
    if(name==="position") array.set(hem,start*size);
    else if(name==="uv") array.set(uv,start*size);
    else for(const [k,i] of source.entries()) for(let j=0;j<size;j++)
      array[(start+k)*size+j]=attribute.getComponent(i,j);
    g.setAttribute(name,new BufferAttribute(array,size));
  }
  g.setIndex(Array.from(g.index!.array).concat(faces));
}
