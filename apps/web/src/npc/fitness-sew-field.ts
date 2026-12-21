import { wristRoom } from "./fitness-jewelry-size";
import type { Jewelry } from "./fitness-jewelry-presets";
import { bracePockets, fitFronts, workPieces } from "./fitness-sew-flaps";
import { type BufferAttribute, MathUtils, Vector3, type BufferGeometry, type SkinnedMesh } from "three";

const {smoothstep:smooth,lerp}=MathUtils;
type Position=ReturnType<BufferGeometry["getAttribute"]>;
type Course={ids:number[];weights:number[]};

// Walk outwards from the actual aperture, across the return, the
// turn of the hem, and the first courses on the outside. Weld copies
// on atlas seams before counting the open edges.
function cuffRows(g:BufferGeometry,weld:number[]) {
  const p=g.getAttribute("position"),ix=g.index!.array;
  const links:number[][]=[],border=new Set<number>();
  for(let k=0;k<ix.length;k++) {
    const i=weld[ix[k]!]!,j=weld[ix[k%3===2 ? k-2 : k+1]!]!;
    if(i===j) continue;
    const x=Math.min(Math.abs(p.getX(i)),Math.abs(p.getX(j)));
    if(x<.329) continue;
    (links[i]??=[]).push(j);
    (links[j]??=[]).push(i);
    if(x<=.407) continue;
    const key=Math.min(i,j)*p.count+Math.max(i,j);
    if(!border.delete(key)) border.add(key);
  }
  const rows=new Uint8Array(p.count).fill(255);
  const queue:number[]=[];
  function visit(i:number,n:number) {
    if(rows[i]!==255) return;
    rows[i]=n;
    queue.push(i);
  }
  for(const key of border) {
    visit(Math.floor(key/p.count),0);
    visit(key%p.count,0);
  }
  for(let i=0;i<queue.length;i++) {
    const id=queue[i]!,depth=rows[id]!;
    if(depth>=10) break;
    for(const j of links[id]!) visit(j,depth+1);
  }
  return rows;
}

// Grade the opening in the plane normal to the forearm. Keep the distal
// joint clear for hand rotation and the sleeve on the arm. Measure the
// inner facing separately, where the forearm is already widening.
function wrist(skin:SkinnedMesh,side:number,retreat:number) {
  const {bones,boneInverses}=skin.skeleton;
  const joint=(name:string)=>bones.findIndex(b=>b.name===(side>0 ? "Left" : "Right")+name);
  const point=(i:number)=>new Vector3().setFromMatrixPosition(boneInverses[i]!.clone().invert());
  const hand=joint("Hand"),arm=joint("ForeArm"),origin=point(hand);
  const axis=origin.clone().sub(point(arm)).normalize();
  const across=new Vector3(-axis.y,axis.x,0).normalize();
  const front=new Vector3().crossVectors(axis,across);
  const v=new Vector3(),q=new Vector3();
  function read(p:Position,i:number) {
    v.fromBufferAttribute(p,i).sub(origin);
    return q.set(v.dot(across),v.dot(front),v.dot(axis));
  }
  const p=skin.geometry.getAttribute("position");
  const shape=Array.from({length:3},(_,j)=>({
    z:-.014-retreat-.025*j,lo:new Vector3(Infinity,Infinity,0),hi:new Vector3(-Infinity,-Infinity,0),samples:[] as Vector3[],
  }));
  for(let i=0;i<p.count;i++) {
    if(side*p.getX(i)<.317) continue;
    read(p,i);
    if(q.z<-.082-retreat || q.z>.004-retreat || q.x*q.x+q.y*q.y>.085**2) continue;
    for(const row of shape) if(Math.abs(row.z-q.z)<.018) {
      row.samples.push(q.clone());
      row.lo.min(q);row.hi.max(q);
    }
  }
  const rings=shape.map(({lo,hi,samples})=>{
    const centre=lo.add(hi).multiplyScalar(.5);
    const depth=(x:number,y:number)=>{
      let d=.016;
      for(const p of samples) d=Math.max(d,(p.x-centre.x)*x+(p.y-centre.y)*y);
      return d;
    };
    return {centre,depth,valid:samples.length>=9};
  });
  return {origin,axis,across,front,read,rings,hand,arm};
}

function turnCuff(g:BufferGeometry,skin:SkinnedMesh,side:number,rows:Uint8Array,
    weld:number[],chart:BufferAttribute,rest:Course,ease:number,retreat:number) {
  const p=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
  const {origin,axis,across,front,read,rings,hand,arm}=wrist(skin,side,retreat);
  if(rings.some(r=>!r.valid)) return;
  const centre=new Vector3(),v=new Vector3(),target=new Vector3();
  let count=0;
  for(let i=0;i<p.count;i++) if(side*p.getX(i)>.32 && rows[weld[i]!]===3 && weld[i]===i) {
    centre.add(read(p,i));count++;
  }
  if(count<12) return;
  centre.divideScalar(count);
  // Fit the small tilt in the original opening. Subtract it from the
  // sleeve length before turning the cuff back along the forearm.
  let tx=0,ty=0;
  for(let i=0;i<p.count;i++) if(side*p.getX(i)>.32 && rows[weld[i]!]===3 && weld[i]===i) {
    const q=read(p,i).sub(centre);
    const k=2*q.z/(count*Math.max(.001,Math.hypot(q.x,q.y)));
    tx+=q.x*k;ty+=q.y*k;
  }
  const room=[.017,.013,.021,.024][ease]!;
  const lip=rings[0]!;
  for(let i=0;i<p.count;i++) {
    if(side*p.getX(i)<.326) continue;
    const q=read(p,i),x=q.x-centre.x,y=q.y-centre.y,along=q.z;
    const radius=Math.hypot(x,y);
    if(radius<.006 || radius>.138 || along<-.144) continue;
    const a=x/radius,b=y/radius,step=rows[weld[i]!]!;
    const depth=centre.z+tx*a+ty*b-along;
    const blend=1-smooth(depth,.03,.155);
    if(!blend) continue;
    const ring=rings[step===0 ? 2 : step===1 ? 1 : 0]!;
    const lipRadius=lip.depth(a,b)+room;
    const face=step<4;
    const d=face ? [-.061,-.029,-.0043,-.0008][step]! :
      Math.max(.0026+.0015*Math.min(7,step-4),depth*.76);
    const r=step===0 ? ring.depth(a,b)+.00604 : step===1 ? Math.max(ring.depth(a,b)+.00548,lipRadius-.0067) :
      step===2 ? lipRadius-.0041 : step===3 ? lipRadius-.0018 :
      lipRadius+.059*Math.min(.068,d);
    const height=-.014-retreat-.0029*b-(face ? -d : d);
    target.copy(origin).addScaledVector(axis,height)
      .addScaledVector(across,ring.centre.x+a*r).addScaledVector(front,ring.centre.y+b*r);
    v.fromBufferAttribute(p,i).lerp(target,blend);
    p.setXYZ(i,v.x,v.y,v.z);
    // The turned face is sewn into the sleeve and stays on the
    // forearm while the hand flexes beyond the distal crease.
    const palm=step===0 ? 0 : .042*(1-smooth(depth,.009,.043));
    ids.setXYZW(i,arm,hand,0,0);
    w.setXYZW(i,1-palm,palm,0,0);
    rest.ids.push(i);
    rest.weights.push(blend*(step===0 ? .981 : .63));
    chart.setZ(i,lerp(.154,d,blend));
    chart.setW(i,1);
  }
}

export function fieldCoat(g:BufferGeometry,weld:number[],skin:SkinnedMesh,ease:number,pieces:Uint32Array,wear?:Jewelry) {
  const {chart,flap}=workPieces(g,pieces,weld);
  bracePockets(g,skin.skeleton,flap);
  fitFronts(g,chart,weld);
  const rows=cuffRows(g,weld),rest:Course={ids:[],weights:[]};
  for(const side of [1,-1]) {
    const retreat=Math.max(0,wristRoom(wear,side===1 ? 0 : 1)-.011);
    turnCuff(g,skin,side,rows,weld,chart,rest,ease,retreat);
  }
  g.getAttribute("skinIndex").needsUpdate=g.getAttribute("skinWeight").needsUpdate=true;
  return ()=>{
    const p=g.getAttribute("position"),base=g.getAttribute("cutPosition");
    for(let k=0;k<rest.ids.length;k++) {
      const i=rest.ids[k]!,f=rest.weights[k]!;
      p.setXYZ(i,lerp(p.getX(i),base.getX(i),f),lerp(p.getY(i),base.getY(i),f),lerp(p.getZ(i),base.getZ(i),f));
    }
  };
}


// Match the dye on the two atlas pieces across the armhole before
// tinting each colorway. Preserve the fine variations in the weave.
export const coatDye=`
  if(tailoring.z<-.5 && materialPanel.w<2.5) {
    float x=abs(clothRest.x);
    float seam=smoothstep(.115,.172,x)*(1.-smoothstep(.251,.311,x));
    seam*=smoothstep(1.135,1.235,clothRest.y)*(1.-smoothstep(1.316,1.445,clothRest.y));
    seam*=1.-smoothstep(.074,.159,abs(clothRest.z-.02));
    float value=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    diffuseColor.rgb*=mix(1.,clamp(.291/max(.075,value),.68,1.42),.88*seam);
  }
`;
// The turned cloth is opaque on both faces. Ambient occlusion grows
// from the first rolled edge down the recessed lining, where little of
// either the sky or the key light reaches the wrist.
export const fieldFinish=`
  float coatShade=1.;
  float foldHold=1.;
  if(tailoring.z<-.5) {
    float cut=floor(materialPanel.w+.5);
    float shade=clamp((materialPanel.w-cut)/.375,0.,1.);
    float sleeve=float(cut==1.);
    coat=cut>0.;
    lapel=cut==4.;
    float rise=materialPanel.z;
    float lining=sleeve*(1.-smoothstep(-.0055,-.0006,rise));
    float facing=sleeve*(1.-smoothstep(.026,.038,rise));
    float seam=min(abs(rise-.004),abs(rise-.032));
    float aa=.00009+min(.0027,.49*fwidth(seam));
    float press=1.-smoothstep(.00008,.00121+aa,seam);
    float needle=1.-smoothstep(.00013,.00061+aa,abs(seam-.0018));
    float pitch=materialPanel.x*289.+materialPanel.y*104.;
    float stitch=.72+.28*cos(pitch*6.283)*(1.-smoothstep(.2,.53,fwidth(pitch)));
    float thread=sleeve*(-.29*press+.23*stitch*needle);
    diffuseColor.rgb*=1.-.054*facing+thread;
    float recess=smoothstep(.001,.043,-rise);
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.49+.005,lining);
    coatShade=1.-lining*(.48+.45*recess);
    foldHold=1.-.87*facing;
    wrinkle=wrinkle*foldHold+.00105*thread;
    // The armhole joins the torso to a sleeve cut from another part
    // of the scan. Carry the same shadow across the two sheets, and
    // grade out the separate baked occlusion as the seam opens.
    float axilla=abs(clothRest.x),depth=abs(clothRest.z-.024);
    float liningEdge=smoothstep(.122,.181,axilla)*(1.-smoothstep(.249,.318,axilla));
    liningEdge*=smoothstep(1.118,1.238,clothRest.y)*(1.-smoothstep(1.276,1.395,clothRest.y));
    float crease=liningEdge*(1.-smoothstep(.056,.144,depth));
    // Preserve a narrow fold at the armhole even when the short
    // tucked seam courses unfold under a raised sleeve.
    float viewSize=max(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)));
    float restSize=max(length(dFdx(clothRest)),length(dFdy(clothRest)));
    float taut=liningEdge*smoothstep(1.53,3.89,viewSize/max(.00005,restSize));
    // The warp rolls from the trunk axis into the sleeve axis.
    // Ease away the two independent crease fields at that seam.
    float join=liningEdge*(1.-smoothstep(.055,.157,depth));
    wrinkle*=1.-.84*join;
    foldHold*=1.-.37*join;
    if(cut==1.) {
      float fall=max(0.,rise-.17);
      float width=.00014+min(.003,.55*fwidth(fall));
      float groove=1.-smoothstep(.00006,.00144+width,fall);
      float ridge=1.-smoothstep(.0002,.0021+width,abs(fall-.0023));
      float stitchLine=1.-smoothstep(.0001,.00053+width,abs(fall-.0044));
      float panel=smoothstep(.163,.17,rise)*(1.-smoothstep(.288,.338,axilla));
      float dart=(1.-.84*taut)*(.178*ridge-.28*groove+.142*stitchLine*stitch*min(1.,.00069/width));
      diffuseColor.rgb*=1.+panel*dart;
      wrinkle+=.00137*panel*dart;
      coatShade*=1.-.42*shade-.224*crease;
    }
    if(cut>=2.) {
      float lip=1.-smoothstep(.00013,.00112+aa,rise);
      float piping=1.-smoothstep(.00014,.00148+aa,abs(rise-.00226));
      float seamLine=1.-smoothstep(.00012,.00056+aa,abs(rise-.00374));
      float doubleRow=1.-smoothstep(.00014,.00053+aa,abs(rise-.00714));
      float topped=(seamLine+doubleRow*float(cut==6. || cut==3.))*stitch;
      float seamGain=cut==4. ? .79 : cut==5. ? .61 : cut==2. ? .58 : .94;
      float raised=(1.-.84*taut)*seamGain*(.23*piping+.167*topped-.336*lip);
      if(cut==5.) {
        // The under-shirt uses cotton checks, with the collar leaf
        // turned across the grain. Keep the centre overlap straight
        // between the two fronts, even when the waist is let out.
        vec2 cloth=clothRest.xy;
        if(cloth.y>1.442) {
          vec2 collarGrain=vec2(.074*atan(cloth.x,clothRest.z-.023),cloth.y-.48*clothRest.z);
          cloth=mix(cloth,collarGrain,smoothstep(1.442,1.492,cloth.y));
        }
        vec2 t=cloth*vec2(25.8,24.4);
        vec2 fw=min(vec2(.34),.56*fwidth(t))+vec2(.002);
        vec2 band=abs(fract(t+.5)-.5);
        vec2 plain=1.-smoothstep(.126-fw,.153+fw,band);
        vec2 check=1.-smoothstep(.018-fw,.035+fw,abs(band-.29));
        vec2 pick=1.-smoothstep(.004-fw,.015+fw,abs(band-.39));
        vec3 navy=mix(vec3(.017,.024,.036),tint*.244,.54*dye);
        vec3 madder=mix(vec3(.251,.032,.035),vec3(.26,.118,.057),dye*.74);
        float ruby=.54*plain.x+.322*plain.y+.138*plain.x*plain.y;
        vec3 flannel=mix(navy,madder,ruby);
        flannel+=vec3(.265,.201,.146)*(.57*check.x+.37*check.y+.34*check.x*check.y);
        flannel+=vec3(.063,.073,.087)*(pick.x+.67*pick.y);
        float tab=abs(abs(cloth.x)-.0127);
        float tuck=(1.-smoothstep(.00015,.00122+aa,tab))*(1.-smoothstep(1.352,1.38,cloth.y));
        diffuseColor.rgb=flannel*(.917+.083*finishYarn.x)*(1.-.4*tuck);
        diffuseColor.a=1.;
        wrinkle=.27*wrinkle-.00042*tuck;
        bump=.000023;
        foldHold=.56;
      } else {
        float tab=float(cut==6.);
        float snap=tab*(1.-smoothstep(.0052,.0108,length(materialPanel.xy)));
        float press=tab+float(cut==3.);
        float coarse=.75-.14*float(lapel)-.18*press;
        foldHold*=coarse;
        wrinkle*=coarse;
        diffuseColor.rgb*=1.-.065*tab-.47*snap;
      }
      diffuseColor.rgb*=1.+raised;
      coatShade*=1.-.42*shade-.224*crease;
      wrinkle+=.00115*raised+.00012*topped;
    }
  }
`;
