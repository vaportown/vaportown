import { lapSections, type LegSection } from "./fitness-hand-support";
import type { bindContours } from "./fitness-layers";
import type { Profile } from "./roster";
import type { SkinnedMesh } from "three";
import { MathUtils, type BufferGeometry, type Matrix4, type Skeleton, Vector3 } from "three";
import { waistPalette } from "./fitness-lap";
import type { contactSurface } from "./fitness-contact-surface";
import type { ClothFrame, Grid } from "./fitness-cloth";

const {smoothstep:smooth,lerp,clamp}=MathUtils;
const turn=2*Math.PI;

// A kneeling leg can form a closed obstacle with the floor. A skirt
// initialized on the standing body can otherwise pass between shin and
// floor during warm-up, leaving the same knee outside for every frame.
// Lay the loose panels across the posed thighs and around the heels,
// then allow the ordinary stretch, shear and contact solve to settle them.
export function seatedDrape(grid:Grid,frames:ClothFrame[],rings:number) {
  const first=frames[0]!.capsules;
  // The eighth section follows the patella. Only use the floor layout
  // when both knees and ankles support a folded thigh. A four-point
  // hands-and-knees pose has a much steeper thigh and a raised seat.
  const knee=8*7,ankle=(rings-1)*7;
  if(first[knee+1]!>.164 || first[ankle+1]!>.201 || first[1]!>.365 ||
     first[knee+2]!-first[2]!<.234) return;
  const {points,columns}=grid;
  const count=points.length/3,rows=count/columns;
  const length=points[1]!-points[points.length-2]!;
  const long=smooth(length,.465,.62);
  const train=Math.max(0,length-.53);
  const limits=new Float32Array(count),gaps=limits.slice();
  for(const frame of frames) {
    const {guide,capsules:c}=frame;
    // The wrist and palm rest on the pleats. A spherical contact
    // would allow a fold to switch from the underside to the top of
    // the hand. Use the loaded palm as a one-sided contact instead.
    for(let k=(rings+2)*7+6;k<c.length;k+=7) c[k]=.0001;
    const outward=frame.outward=new Float32Array(points.length);
    const hipsY=c[1]!,hipsZ=c[2]!;
    const kneecap=c[knee+2]!,kneeY=c[knee+1]!,radius=c[knee+6]!;
    const hip=Math.max(Math.abs(c[0]!),Math.abs(c[3]!))+c[6]!;
    const heel=Math.max(Math.abs(c[7*rings]!),Math.abs(c[7*(rings+1)]!));
    const toe=Math.min(c[7*rings+5]!,c[7*(rings+1)+5]!);
    const heelZ=c[7*rings+2]!,heelY=c[7*rings+1]!,toeY=c[7*rings+4]!;
    const lap=kneecap+radius*.93;
    const apron=kneeY+radius+.017;
    for(let col=0;col<columns;col++) {
      const theta=turn*col/columns;
      const left=Math.sin(theta),front=Math.cos(theta);
      const face=smooth(front,-.17,.64),side=1-Math.abs(front);
      const x=guide[3*col]!,y=guide[3*col+1]!,z=guide[3*col+2]!;
      const outer=lerp(Math.max(hip+.002,.192),Math.max(hip+.048,heel+.079)+train*.118,long);
      // The front and back have different available drops. A full
      // skirt can pool past the knees while a fitted hem rides higher.
      const rimY=lerp(.083+.088*side,lerp(apron-.078,.005,long),face);
      const forward=front>0 ? Math.pow(front,.69) : 0;
      const aft=front<0 ? Math.pow(-front,.64) : 0;
      const rimZ=hipsZ+.058+forward*(lap-hipsZ-.032+long*(.068+train*.183))-
        aft*lerp(.131,Math.max(.223,hipsZ-toe+.153)+train*.26,long);
      const rimX=left*outer+Math.sign(left)*.036*long*side*(1-side);
      const slope=Math.hypot(lap-z,y-apron);
      const over=clamp(slope/length,.29,.946);
      const drop=Math.max(.018,y-.014);
      const down=clamp(drop/length+.115*long,.24,.92);
      for(let row=1;row<rows;row++) {
        const k=row*columns+col,i=k*3,t=row/(rows-1);
        const dist=length*t;
        const at=Math.min(1,t/over),landing=clamp((t-over)/(1-over),0,1);
        const low=Math.min(1,t/down),spread=clamp((t-down)/(1-down),0,1);
        const drape=.32*smooth(t,0,.96)+.68*t;
        const foot=long*smooth(dist,.075,.239)*smooth(side,.12,.512);
        const reachX=lerp(x,rimX,drape);
        const around=Math.max(0,heel+.075-Math.abs(reachX));
        const nextX=reachX+Math.sign(left)*around*foot;
        const top=lerp(y,apron,at)+.016*Math.sin(at*Math.PI);
        const floor=lerp(.132+.057*side,.006,long);
        const landingY=lerp(landing,smooth(landing,0,.72),long);
        let nextY=lerp(lerp(y,floor,low),lerp(top,rimY,landingY),face);
        const drapedZ=lerp(z,rimZ,.55*low+.45*spread);
        const shinZ=rimZ-forward*long*(.048+train*.257);
        const nextZ=lerp(drapedZ,lerp(lerp(z,shinZ,at),rimZ,landing),face);
        if(long && nextZ<heelZ+.114) {
          const u=clamp((heelZ-nextZ)/(heelZ-toe),0,1);
          const dx=Math.abs(nextX)-heel,dz=nextZ-lerp(heelZ,toe,u);
          const rim=.093-.027*u;
          const gap=dx*dx+dz*dz;
          const cap=lerp(heelY,toeY,u)+Math.sqrt(Math.max(0,rim*rim-gap));
          nextY=lerp(nextY,Math.max(cap,nextY),long*(1-smooth(gap,rim*rim,(rim+.025)**2)));
        }
        // A rising knee supplies an upward normal. Turn the normal
        // around the patella as a longer panel hangs past the knee.
        const bend=smooth(landing,0,.62);
        const nx=left*(1-.48*face),ny=face*(1-.88*bend),nz=front*lerp(1,.54+.46*bend,face);
        const scale=1/Math.max(.01,Math.hypot(nx,ny,nz));
        outward[i]=nx*scale;
        outward[i+1]=ny*scale;
        outward[i+2]=nz*scale;
        const seat=smooth(dist,.014,.117);
        guide[i]=lerp(guide[i]!,nextX,seat);
        guide[i+1]=lerp(guide[i+1]!,nextY,seat);
        guide[i+2]=lerp(guide[i+2]!,nextZ,seat);
        const edge=smooth(t,.68,1);
        limits[k]=(.012+Math.min(1,dist/.178)*(.037+.013*side+.021*long))*(1-(.48+.35*face)*edge);
        gaps[k]=.004+.014*side+.022*long*(1-.88*face);
      }
    }
  }
  return {...grid,limits,gaps};
}


// The supported waist transitions from hip-only motion into the blend
// of pelvis, spine, and upper leg weights. Resolve the last few cm of
// that transition using the same weighted frame as the shirt above it.
export function seatWaist(g:BufferGeometry,skeleton:Skeleton,waist:number,rest:Float32Array) {
  const palette=waistPalette(skeleton),band=palette.select(g);
  const front=band.points.filter(({id})=>{
    const y=rest[id*3+1]!,z=rest[id*3+2]!;
    return y>.842 && y<1.062 && z>.049;
  });
  const position=g.getAttribute("position"),v=new Vector3();
  return (stage:Matrix4,contact?:ReturnType<typeof contactSurface>)=>{
    if(contact) palette.update(stage);
    for(const {id} of front) {
      const k=3*id,y=rest[k+1]!;
      if(y>=waist) position.setXYZ(id,rest[k]!,y,rest[k+2]!);
      if(!contact) continue;
      const gain=smooth(y,.842,.928)*(1-smooth(y,1.001,1.062))*smooth(rest[k+2]!,.049,.128);
      const a=band.read(id);
      v.copy(a);
      contact.project(v,.013,gain);
      if(v.distanceToSquared(a)<1.e-8) continue;
      const shift=band.displace(v.x-a.x,v.y-a.y,v.z-a.z);
      shift.clampLength(0,.034);
      position.setXYZ(id,position.getX(id)+shift.x,position.getY(id)+shift.y,position.getZ(id)+shift.z);
    }
  };
}

// A folded leg restores volume above the linear skin and the patella
// follows an arc. Read the same triangle heights that support the hand,
// before adding the outer layer, so that the palm cannot press material
// through a loaded thigh. Build the section only for a seated path.
export function seatedSupport(body:SkinnedMesh,field:ReturnType<typeof bindContours>,profile:Profile) {
  const point=new Vector3();
  const layers:SkinnedMesh[]=[];
  let knee:SkinnedMesh|undefined;
  let sections:ReturnType<typeof lapSections>|undefined;
  let legs:LegSection[]=[];
  function changed() {
    knee??=body.parent!.getObjectByName("Knee surface") as SkinnedMesh|undefined;
    return !!knee?.visible!==(layers.length===2);
  }
  function update(stage:Matrix4) {
    if(!sections) {
      const detailed=body.parent!.getObjectByName("Skin surface") as SkinnedMesh;
      layers.push(detailed);
      sections=lapSections(detailed,field,undefined,profile,true);
    }
    layers.length=1;
    if(knee?.visible) layers.push(knee);
    legs=sections(stage,layers);
  }
  function project(v:Vector3,gain=1) {
    if(v.z<-.056 || v.y<.044 || v.y>.42) return;
    const leg=legs[v.x>0 ? 0 : 1]!;
    const {y,z}=point.copy(v).applyMatrix4(leg.space);
    if(z<-.298 || z>.076) return;
    let x=point.x;
    const reach=smooth(z,-.298,-.233)*(1-smooth(z,.027,.076));
    // A seated pencil skirt can descend past the widest part of
    // either thigh. Push the side outward even below the upper chart.
    if(x>.025 && y>-.085 && y<.149) {
      const overlap=leg.widthAt(y,z)+.0062-x;
      if(overlap>-.003) {
        const side=smooth(x,.025,.052)*smooth(y,-.085,-.037)*(1-smooth(y,.087,.149));
        const push=overlap>=.003 ? overlap : (overlap+.003)**2/.012;
        const shift=gain*reach*side*Math.min(.038,push);
        v.x+=shift*leg.side;
        x+=shift;
      }
    }
    if(v.z<.006 || Math.abs(x)>.143 || y<.004) return;
    const fade=reach*(1-smooth(Math.abs(x),.107,.143))*smooth(y,.004,.04);
    // Round the contact boundary over six millimetres. A tiny lift
    // above each supporting point leaves room for the intervening
    // triangle chords at the crown and for the cloth's own thickness.
    const need=leg.at(x,z)+.0048-y;
    if(need<=-.003) return;
    const lift=need>=.003 ? need : (need+.003)**2/.012;
    const d=gain*fade*Math.min(.043,lift);
    v.y+=d*leg.axis.z;
    v.z-=d*leg.axis.y;
  }
  return {changed,update,project};
}
