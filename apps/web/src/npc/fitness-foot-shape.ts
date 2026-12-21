import * as T from "three";
import { adiposity } from "./fitness-physique";
import type { Profile } from "./roster";

const {smoothstep:smooth,lerp}=T.MathUtils;
const bump=(d:number,r:number)=>Math.exp(-(d*d)/(r*r));
const sq=(x:number)=>x*x;

// Distal pads from medial to lateral in the reference foot. The base
// mesh has individual toes on both sides of each UV seam. Label those
// branches on the mesh so adjacent pads that touch keep distinct axes.
export const digits=[
  {x:.1697,end:.2066,base:.164,width:.0124,nail:.0073,plate:.0147,slope:.038},
  {x:.1913,end:.2059,base:.164,width:.0078,nail:.00464,plate:.0097,slope:.041},
  {x:.2073,end:.1972,base:.163,width:.0074,nail:.00428,plate:.0088,slope:-.038},
  {x:.2224,end:.1838,base:.157,width:.0069,nail:.00377,plate:.0074,slope:-.086},
  {x:.2358,end:.1677,base:.149,width:.0062,nail:.00348,plate:.0058,slope:-.132},
];

// One outline drives both the tessellated nail and the fold around
// it. The sides curve inward near the corners, and the free margin
// curves back at the same rate as the proximal one curves forward.
export const nailCut={
  extent:.919,taper:.056,round:.158,fall:.018,arch:.063,corner:.081,
};
export const nailBeds=digits.map((d,i)=>({
  edge:i ? .00265 : .0032,
  center:.00027*(i ? -.28*i : 1),
  reach:(t:number)=>d.nail*(nailCut.extent+nailCut.taper*t-nailCut.round*(2*t-1)**4-nailCut.fall*i),
  arc:(s:number)=>d.plate*(nailCut.arch*s*s+nailCut.corner*s**8),
}));

// Crown heights at the free edge and root, transverse tilt and
// curvature in mm. The dorsal surface is a shallow vault beneath the
// plate. On the lateral digits the crown rolls towards the outside.
const beds=[
  [18.3,20.56,1.54,4.09],[14.39,18.84,.11,3.25],[15.1,18.8,-1.66,3.57],
  [16.39,19.87,-1.53,3.43],[14.43,18.37,-1.57,3.16],
] as const;
export function footChart(g:T.BufferGeometry) {
  const p=g.getAttribute("headRest"),index=g.index!;
  const parent=new Int32Array(p.count).fill(-1);
  const prior=new Map<string,number>();
  const root=(i:number)=>{
    while(parent[i]!==i) {
      parent[i]=parent[parent[i]!]!;
      i=parent[i]!;
    }
    return i;
  };
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i);
    if(z<=.165-.51*Math.max(0,Math.abs(x)-.208)) continue;
    const key=[x,p.getY(i),z].map(d=>Math.round(d*1.e5)).join(",");
    const other=prior.get(key);
    parent[i]=other??i;
    if(other===undefined) prior.set(key,i);
  }
  for(let j=0;j<index.count;j+=3) for(let k=0;k<3;k++) {
    const a=index.getX(j+k),b=index.getX(j+(k+1)%3);
    if(parent[a]!>=0 && parent[b]!>=0) parent[root(a)]=root(b);
  }
  const islands=new Map<number,{sum:number;n:number}>();
  for(let i=0;i<p.count;i++) if(parent[i]!>=0) {
    const k=root(i),item=islands.get(k)??{sum:0,n:0};
    item.sum+=Math.abs(p.getX(i));
    item.n++;
    islands.set(k,item);
  }
  const labels=new Map<number,number>();
  for(const [k,item] of islands) {
    let error=Infinity;
    for(let j=0;j<digits.length;j++) {
      const d=Math.abs(item.sum/item.n-digits[j]!.x);
      if(d<error) {error=d;labels.set(k,j);}
    }
  }
  // (transverse / width, distance behind tip, toe index, edge weight)
  const data=new T.BufferAttribute(new Float32Array(p.count*4),4);
  for(let i=0;i<p.count;i++) {
    const id=parent[i]===-1 ? -1 : labels.get(root(i))!;
    if(id<0) {data.setXYZW(i,0,0,-1,0);continue;}
    const d=digits[id]!,z=p.getZ(i),offset=z-d.end;
    const x=Math.abs(p.getX(i))-d.x-d.slope*offset;
    const edge=smooth(z-.165+.51*Math.max(0,Math.abs(p.getX(i))-.208),0,.007);
    data.setXYZW(i,x/d.width,-offset,id,edge);
  }
  g.setAttribute("toePad",data);
  return data;
}

export function tendonAxis(z:number,j:number,x:number,base:number) {
  const t=smooth(z,.028,base);
  return lerp(.19+.0055*j,x,t)+.00133*Math.sin((z-.07)*55+1.521*j)*Math.sin(Math.PI*t);
}

// Conform the same registered surface on both rigs. The original
// circumference at the shin is never moved. The toe lengths and skin
// folds below it can be graded without shearing the heel or nail beds.
export function shapeFoot(g:T.BufferGeometry,p:Profile) {
  const pos=g.getAttribute("position"),ref=g.getAttribute("headRest"),toe=g.getAttribute("toePad");
  const fat=adiposity(p),m=p.sex;
  const span=1+.071*m+.016*(p.frame-1)+.024*fat;
  const shift=[.00128,-.00093,-.00033,-.00164,-.00358];
  const center=[.00158,.00022,-.00084,-.00136,-.00019];
  for(let i=0;i<pos.count;i++) {
    const sign=Math.sign(ref.getX(i)),u=Math.abs(ref.getX(i)),h=ref.getY(i),l=ref.getZ(i);
    const amount=1-smooth(h,.075,.111);
    if(!amount) continue;
    const a=u-.197;
    const medial=1-smooth(u,.166,.222);
    const ankle=smooth(h,.043,.119);
    const fore=smooth(l,.052,.139);
    const pad=1-smooth(h,.006,.033);
    const upper=smooth(h,.011,.041);
    let x=.197+a*span+.0024*m*ankle;
    let z=l+m*(.022*(l-.136)-.007*(1-fore)+.00183*fore+.0125*ankle);
    let y=h*(1+.047*fat+.065*m*fore-.192*m*ankle);
    // Roll the back wall into a padded heel and narrow the two
    // hollows flanking the Achilles tendon.
    const heel=1-smooth(l,.0,.046);
    const rear=1-smooth(l,-.021,-.006);
    const cord=smooth(h,.027,.089)*rear;
    const ridge=bump(a+.001,.0092);
    z-=heel*bump(h-.026,.022)*(.0027+.0019*m);
    z+=cord*(.0043-.0057*ridge);
    x-=a*cord*.106;
    x+=a*heel*(.054+.041*fat)*bump(h-.018,.015);
    const lateral=a>0;
    const bone=bump(h-(lateral ? .058 : .071),.0137)*bump(l-(lateral ? .011 : .024),.015);
    x+=.0042*Math.tanh(a/.014)*bone*smooth(Math.abs(a),.012,.024);
    const arch=bump(l-.064,.045);
    y+=arch*pad*(.0088*medial-.00115)*(1-.44*fat);
    x+=medial*arch*(.0042+.0033*pad)*(1-.45*fat);
    x+=a*bump(l-.133,.023)*pad*(.023+.027*fat);
    // Preserve a raised medial margin through the heel pad and the
    // broad first metatarsal head. The lateral border is narrower.
    const fold=bump(l-.029,.017)*bump(a+.006,.019);
    y+=pad*(.00172*fold+.00148*bump(l-.106,.014)*bump(a-.009,.029));
    x-=a*arch*pad*(.062+.051*medial);
    // A shallow sulcus separates the metatarsal heads from the toe pads.
    // Its curve recedes more steeply toward the little toe.
    const outer=smooth(u,.187,.245);
    const base=.168+.002*bump(u-.191,.011)-.017*outer;
    const folds=1-smooth(h,.004,.023);
    y+=folds*(.00612-.001*outer)*bump(l-base,.0099-.0031*outer);
    y+=folds*.00104*bump(l-.127,.023)*bump(a-.005,.012);
    // Long extensor ridges taper toward the web spaces.
    const tendons=smooth(l,.044,.079)*(1-smooth(l,.12,.157))*upper;
    if(tendons) for(let j=0;j<digits.length;j++) {
      const d=digits[j]!;
      const path=tendonAxis(l,j,d.x,d.base);
      y+=tendons*(.00050-.000073*j)*bump(u-path,.0029)*(1.-.55*fat);
    }
    const id=toe.getZ(i),w=toe.getW(i);
    if(id>=0 && w) {
      const d=digits[id]!,q=toe.getX(i),v=toe.getY(i);
      const top=smooth(h,.007,.019);
      const joint=.64*(d.end-d.base);
      const crease=bump(v-joint+.0012*q*q,.00115)+.56*bump(v-joint-.002,.0011);
      const knuckle=bump(v-joint,.0053);
      const pulp=1-smooth(v,.009,.022);
      const scale=1+w*(.035+.017*pulp-.021*knuckle);
      y+=w*folds*(.0013*q*q+.00114*bump(v-joint+.0011*q*q,.0036));
      x+=q*(scale-1)*d.width*span;
      x+=w*((id-1.8)*.000138*(1-.31*m)+center[id]!);
      y+=w*(shift[id]!*(1-top)+top*(.00084*knuckle-.00068*crease)*bump(q,.91));
      // Round the distal cushion and roll the lesser nail walls
      // laterally. The plantar contact points are left underneath.
      const tilt=id===0 ? .00076 : -.00038*id;
      y+=w*top*(.00063*bump(v-.008,.006)*bump(q,.71)+tilt*q);
      z+=w*(.00083*m-.00112*q*q)*(1-smooth(v,.0,.009));
      const t=(v-nailBeds[id]!.edge)/d.plate;
      const dorsal=smooth(v,.00083,.0029)*(1-smooth(t,1.025,1.61))*
        (1-smooth(Math.abs(q),.538,.942))*smooth(h,.0086,.01425);
      if(dorsal) {
        const [edge,root,tilt,curve]=beds[id]!;
        const crown=lerp(edge,root,t)+1.71*t*(1-t)+tilt*q-curve*q*q;
        y=lerp(y,crown*.001*(1+.047*fat+.065*m*fore),.92*dorsal*w);
      }
    }
    // Round the contact edge without scaling the extensor surfaces.
    y=lerp(y,.5*(y+Math.sqrt(sq(y)+.0000011)),1-smooth(h,.0,.007));
    pos.setXYZ(i,lerp(pos.getX(i),sign*x,amount),lerp(pos.getY(i),y,amount),lerp(pos.getZ(i),z,amount));
  }
  pos.needsUpdate=true;
}

// Keep each distal plate rigid with its own terminal toe. A trace
// of shin weight transferred from the base mesh otherwise stretches
// the tip as the ankle rotates. Roll the ball along an oblique line.
export function footWeights(g:T.BufferGeometry,skeleton:T.Skeleton) {
  const p=g.getAttribute("headRest"),chart=g.getAttribute("toePad");
  const joints=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const indices=["Left","Right"].map(side=>["Leg","Foot","ToeBase"].map(j=>
    skeleton.bones.findIndex(b=>b.name===side+j)));
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),h=p.getY(i),l=p.getZ(i);
    const strength=1-smooth(h,.054,.111);
    if(!strength) continue;
    const [shin,foot,toe]=indices[x<0 ? 1 : 0]!;
    const start=.136-.018*smooth(Math.abs(x),.197,.237);
    const bend=chart.getZ(i)>=0 ? 1 : smooth(l,start-.034,start+.023);
    let leg=smooth(h,.046,.137)*(1-smooth(l,.021,.086))*(1-bend);
    let ball=bend;
    if(strength<1) {
      let a=0,b=0;
      for(let j=0;j<4;j++) {
        const id=joints.getComponent(i,j);
        if(id===shin) a+=weights.getComponent(i,j);
        if(id===toe) b+=weights.getComponent(i,j);
      }
      leg=lerp(a,leg,strength);
      ball=lerp(b,ball,strength);
    }
    joints.setXYZW(i,foot!,shin!,toe!,0);
    weights.setXYZW(i,1-leg-ball,leg,ball,0);
  }
}

// The skin asset ends in a diagonal ring at the ankle. Its first shin
// neighbour belongs to the restored body. Register both from their shared
// reference and taper the correction into the lower calf before fitting
// any cloth. Leave the vertices of the measured sole alone.
export function ankleBand(skin:T.SkinnedMesh,body:T.SkinnedMesh) {
  const profileRows=[skin,body].map(mesh=>{
    const p=mesh.geometry.getAttribute("position");
    const rows:{i:number;x:number;h:number;z:number;mix:number}[]=[];
    for(let i=0;i<p.count;i++) {
      const h=p.getY(i);
      const mix=smooth(h,.047,.083)*(1-smooth(h,.122,.214));
      if(mix) rows.push({i,x:p.getX(i),h,z:p.getZ(i),mix});
    }
    return {p,rows};
  });
  return (profile:Profile)=>{
    const m=profile.sex,fat=adiposity(profile);
    const span=1+.068*m+.016*(profile.frame-1)+.038*fat;
    for(const {p,rows} of profileRows) {
      for(const {i,x,h,z,mix} of rows) {
        const sign=Math.sign(x),off=Math.abs(x)-.197;
        const ankle=smooth(h,.043,.119);
        const shaft=smooth(h,.113,.184);
        // Replace the angular ridge on the rear rim with a shallow,
        // continuous arch centered on the Achilles, fading into the calf.
        const back=1-smooth(z,-.019,-.005);
        const focus=smooth(h,.071,.096)*(1-smooth(h,.122,.163));
        const arc=-.0227+.135*(h-.10)+16.8*sq(off+.0015);
        const wall=lerp(z,arc,.82*focus*back);
        const heel=1-smooth(wall,-.023,-.009);
        const cord=heel*(.0023-.0038*bump(off+.001,.010))*(1-.5*shaft);
        const a=off*span+.0024*m*ankle-.002*shaft;
        const bridge=smooth(h,.08,.099)*bump(h+.17*off-.1175,.0171);
        const inside=.00226*bridge*smooth(z,-.017,.019)*(1-smooth(off,-.019,-.001));
        const X=.197+a*(1-.07*heel)-inside;
        const Y=h*(1-.192*m*ankle+.032*m*shaft);
        const instep=(.00335-.00088*m)*smooth(z,.011,.047);
        const cordBase=.00039*m*heel*bump(off,.013);
        const Z=wall+cord+bridge*(instep-cordBase)+m*(.022*(wall-.136)-.007+.0125*ankle+.0028*shaft);
        p.setXYZ(i,lerp(p.getX(i),sign*X,mix),lerp(p.getY(i),Y,mix),lerp(p.getZ(i),Z,mix));
      }
      p.needsUpdate=true;
    }
  };
}
