import { MathUtils, Vector3, type BufferGeometry, type Skeleton } from "three";
import { sleeveAxis } from "./fitness-panels";
import type { Envelope } from "./fitness-envelope";
import type { Pattern } from "./fitness-patterns";
import type { Profile } from "./roster";

const {smoothstep:smooth,clamp,lerp}=MathUtils;
const {abs,atan2,sin,cos,max,min,exp}=Math;
const bell=(x:number)=>exp(-x*x);
const cuts:Partial<Record<NonNullable<Pattern["shape"]>,number>>={
  camp:2,bodice:3,gown:3,caftan:5,puff:3,bell:5,shawl:4,sailor:6,kurta:2,obi:6,gambeson:2,cutaway:4,belted:2,orbit:1,
};

// Use the bent sleeve's warp coordinate and grade perpendicular to its
// axis. Puff and bishop cuts concentrate fullness on opposite sides of
// the elbow. The modest bias on the underside hangs away from the arm.
export function shapeSleeves(g:BufferGeometry,skeleton:Skeleton,contact:()=>Envelope,pattern:Pattern,p:Profile) {
  const style=p.sleeveShape || (pattern.shape ? cuts[pattern.shape] : 0);
  const size=[1,.52,1.16,1.57,1.96][p.sleeveVolume]??1;
  if(!style && !p.sleeveVolume || pattern.cut==="one-piece" || pattern.cut==="dress") return;
  const {bones,boneInverses}=skeleton;
  const joint=(name:string)=>new Vector3().setFromMatrixPosition(
    boneInverses[bones.findIndex(b=>b.name===name)]!.clone().invert());
  const pos=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),mass=g.getAttribute("skinWeight");
  const limb=bones.map(b=>/Arm|Hand/.test(b.name));
  const q=new Vector3(),normal=new Vector3(),radial=new Vector3();
  const short=pattern.cut==="tee";
  const crown=style===3 && pattern.shape==="bodice";
  for(const sign of [-1,1]) {
    const side=sign>0 ? "Left" : "Right";
    const axis=sleeveAxis(joint(side+"Arm"),joint(side+"ForeArm"),joint(side+"Hand"));
    if(!axis) continue;
    let end=0;
    const span:number[]=[],slots:number[]=[],load:number[]=[];
    for(let i=0;i<pos.count;i++) {
      if(sign*pos.getX(i)<(crown ? .14 : .15)) continue;
      let support=0;
      for(let k=0;k<4;k++) if(limb[ids.getComponent(i,k)!]) support+=mass.getComponent(i,k);
      if(support<.09 && (!crown || pos.getY(i)<1.335)) continue;
      const h=axis.station(q.fromBufferAttribute(pos,i));
      if(h<(crown ? -.091 : -.048)) continue;
      const r=axis.at(h).origin.distanceTo(q);
      if(r<.014 || r>.19) continue;
      end=max(end,h);
      slots.push(i);
      span.push(h);
      load.push(smooth(support,.09,.77)*(1-smooth(r,.137,.19)));
    }
    if(end<.068) continue;
    for(let j=0;j<slots.length;j++) {
      const i=slots[j]!,h=span[j]!,u=clamp(h/end,0,1);
      const frame=axis.at(h);
      q.fromBufferAttribute(pos,i);
      radial.subVectors(q,frame.origin);
      const r=radial.length();
      radial.multiplyScalar(1/r);
      const theta=atan2(sign*radial.dot(frame.side),radial.dot(frame.front));
      if(crown) {
        // The gathered cap follows an oval meridian between the
        // armhole and the cut edge. Taper the last turn toward the
        // measured arm so that a flat inset can hold a fitted cuff.
        const pin=g.getAttribute("trimPin");
        const back=pin && pin.getW(i)<-.5 ? pin.getX(i) : end-h;
        const band=.037;
        const unroll=smooth(back,band-.004,band+.018);
        const outside=smooth(sign*q.x,.142,.212);
        const arm=lerp(load[j]!,1,smooth(q.y,1.317,1.405));
        const gathered=smooth(h,-.081,-.004)*outside*arm*smooth(r,.014,.039);
        const top=bell((h+.028)/.063);
        const seam=max(.108,h+back-band+.081);
        const t=clamp((h+.081)/seam,0,1);
        const rounded=Math.sqrt(.025+4*t*(1-t))-.141;
        const cap=.008+.0038*top+.038*rounded;
        const cinch=bell((back-band-.026)/.041);
        const angle=12*theta+.87*sin(3*theta+.38)+.37*sin(6*theta)-1.17*u;
        const fold=.73*cos(angle)+.27*cos(2*angle+.51);
        const loft=cap+(.0047+.0069*cinch+.0064*top)*fold;
        const ease=1-.68*smooth(-sign*radial.x,.087,.79);
        let cuff=0;
        if(unroll<1) {
          const gap=contact()(q,normal);
          if(Number.isFinite(gap) && normal.dot(radial)>.39)
            cuff=clamp(.0063-gap,-.011,.009);
          cuff+=.00082*bell((back-band+.003)/.0039);
        }
        const width=gathered*lerp(cuff,size*ease*loft,unroll);
        q.addScaledVector(radial,width);
        const arch=top*outside*smooth(radial.y,-.21,.67)*smooth(h,-.089,-.049)*smooth(r,.014,.039);
        q.addScaledVector(frame.along,-arch*.017*size);
        pos.setXYZ(i,q.x,q.y,q.z);
        continue;
      }
      const swing=.5+.5*cos(7*theta+3*u+.79*sin(2*theta));
      const head=smooth(h,-.029,short ? .042 : .074);
      // Keep the underarm crease and preserve room for the wearer's
      // cuff, including a watch withdrawn under a rolled sleeve.
      const wall=smooth(sign*q.x,.149,short ? .224 : .258);
      const free=load[j]!*head*wall;
      const endBand=1-smooth(h,end-.072,end-.024);
      const low=clamp(-radial.y*1.16,-.65,.72);
      let width=0;
      if(style===1 || !style && size<1) {
        const gap=contact()(q,normal);
        if(Number.isFinite(gap) && normal.dot(radial)>.51)
          width=-min(.014,.66*max(0,gap-.011))*(short ? .79 : endBand);
      } else if(style===2 || !style) {
        width=.0082+.008*smooth(u,.26,.88)+.0032*swing;
        if(!short) width*=.68+.32*endBand;
      } else if(style===3) {
        const volume=bell((u-(short ? .478 : .16))/(short ? .413 : .16));
        const bead=short ? .0085*smooth(end-h,.017,.038) : .0036;
        width=((short ? .024 : .032)+.0086*swing)*volume+bead;
      } else if(style===4) {
        const gather=smooth(u,.13,.738)*(1-smooth(u,.73,.951));
        width=.005*endBand+(.033+.013*swing+.012*low)*gather;
      } else if(style===5) {
        const flare=smooth(u,.28,1);
        width=(short ? .039 : .055)*flare*flare*(1+.37*low+.185*swing)+.006;
      } else if(style===7 || style===8) {
        // The sleeve is gathered into a standing cuff. An inflated
        // lantern builds up high on the arm, a trumpet turns back
        // sharply into a stiff facing just behind the wrist.
        const back=end-h;
        const returnFold=short ? smooth(back,.006,.038) : smooth(back,.027,.087);
        const swell=style===7 ? .483+.517*smooth(u,.033,.728) : smooth(u,.444,.846);
        const lift=style===7 ? .044 : .039;
        width=returnFold*swell*(lift+.0067*swing+.011*low)+.003;
        if(!short) width+=.0038*bell((back-.024)/.007);
      } else {
        // A straight panel forms a soft rectangular opening, with a
        // dropped lower fold instead of a circular flared trumpet.
        const box=(abs(sin(theta))**6+abs(cos(theta))**6)**(-1/6);
        width=(.021+.054*max(0,low)+.65*r*(box-1))*(.78+.22*smooth(u,.49,.81));
      }
      const allowance=(size-1)*(style===1 ? .012 : .004);
      const ease=width>0 ? size*width+allowance : width+allowance;
      // Keep the inside of an oversized sleeve away from the torso,
      // in particular the lower edge of a bell during a turn.
      const inward=1-.44*smooth(-sign*radial.x,.31,.91)*smooth(size,1.14,1.814);
      const change=free*ease*inward;
      q.addScaledVector(radial,change);
      if(!short && (style===5 || style===6)) {
        // A deep bell presents a larger radius to the floor in an
        // extended hand plant. Raise its cuff by part of that gain.
        q.addScaledVector(frame.along,-.34*change*smooth(u,.65,.993));
      }
      pos.setXYZ(i,q.x,q.y,q.z);
    }
  }
  pos.needsUpdate=true;
}
