import { CatmullRomCurve3, MathUtils, Vector3 } from "three";
import { piece, type Maker } from "./fitness-sole-pattern";
import type { ShoeLast } from "./fitness-sole-last";

const {PI,cos,sin,abs,sign,sqrt}=Math;
const {smoothstep:smooth,clamp,lerp}=MathUtils;
const tau=2*PI;

// Heights of the instep and metatarsal heads at 10 mm intervals.
// Follow the medial ridge down to the big toe, leaving space at the
// fifth metatarsal where the lateral sidewall turns most sharply.
const heights=[98,85,74,65,59,53,47,43,37,33,29,26,24,22,18,13];
export function dorsalHeight(z:number) {
  const f=clamp((z-65)*.1,0,heights.length-1.0001);
  const i=Math.floor(f),u=f-i;
  const a=heights[i]!,b=heights[i+1]!;
  const c=(b-(heights[i-1]??a))*.5,d=((heights[i+2]??b)-a)*.5;
  return lerp(a,b,u*u*(3-2*u))+u*(1-u)*((1-u)*c-u*d);
}

// Transverse contours measured on the registered soles. Columns
// sample the arch at equal angles, rows run down the instep. Using
// both sides avoids a gap under the strap above the medial arch.
const arches=[
  [0,33,55,77,93,98,92,81,63,43,30,20,0],
  [0,29,46,64,76,80,75,68,54,39,29,19,0],
  [0,27,41,55,64,69,67,60,49,36,26,18,0],
  [0,23,34,46,54,59,56,50,42,33,25,17,0],
  [0,21,31,42,47,50,48,42,36,30,24,17,0],
  [0,21,30,38,42,43,41,37,31,28,23,17,0],
  [0,18,28,34,35,35,33,30,27,25,23,16,0],
  [0,14,22,29,29,28,27,25,23,22,20,16,0],
  [0,12,19,23,25,25,26,24,22,19,15,11,0],
];
function cubic(t:number,a:number,b:number,c:number,d:number) {
  return b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*(b-c)+d-a)));
}
function across(row:number,v:number) {
  const values=arches[clamp(row,0,arches.length-1)]!;
  const t=clamp(12*v,0,11.99999),i=Math.floor(t);
  const a=values[i]!,b=values[i+1]!;
  return cubic(t-i,values[i-1]??a,a,b,values[i+2]??b);
}
function arch(last:ShoeLast,z:number,v:number,offset:number) {
  const a=(v-.5)*PI,t=sin(a);
  const anchor=smooth(abs(t),.855,1);
  const x=last.mid(z)+t*(last.width(z)-.643+offset-(.58+.599*offset)*anchor);
  const u=clamp(z<90 ? (z-68)/11 : 2+(z-90)/15,0,7.9999);
  const i=Math.floor(u);
  const height=cubic(u-i,across(i-1,v),across(i,v),across(i+1,v),across(i+2,v));
  const fit=last.sex ? 1-.127*Math.exp(-(((z-79)/18)**2))*(1-smooth(abs(t+.146),.32,.79)) : 1;
  const y=height*fit+(1.98+offset)*(1-.67*anchor)-1.26*anchor;
  return new Vector3(x,y,z);
}

type Ribbon=(u:number,v:number,d:number)=>Vector3;

// Give a cut strap a lining and a round return along each exposed
// edge. A ray between the band and foot can see the inside on lift.
function ribbon(m:Maker,face:Ribbon,role:number,width:number,length:number,
                thick=2.6,stitch=true,across=8,along=38) {
  const uv:[number,number]=[width,length];
  m.grid(across,along,role,(u,v)=>face(u,v,thick),{uv});
  m.grid(across,along,piece.lining,(u,v)=>face(u,v,0),{reverse:true,uv});
  for(const side of [0,1]) {
    m.grid(3,along,role,(u,v)=>face(side+.006*(2*side-1)*sin(PI*u),v,thick*u),
      {reverse:side===1,uv:[thick,length],shade:.714});
    if(stitch) {
      const s=lerp(2/width,1-2/width,side);
      const path=Array.from({length:19},(_,i)=>face(s,i/18,thick+.043));
      m.cord(path,piece.seam,.363,.325,36,false,5);
    }
    m.grid(across,1,role,(u,v)=>face(u,side,v*thick),{reverse:side===0,shade:.62});
  }
}

function buckle(m:Maker,face:Ribbon,at:number,metal:number,width:number,thick:number) {
  const h=Math.min(.087,12.1/157);
  const loop:Vector3[]=[];
  for(let i=0;i<26;i++) {
    const a=tau*i/26;
    const x=sign(sin(a))*abs(sin(a))**.36;
    const z=sign(cos(a))*abs(cos(a))**.36;
    loop.push(face(.5+.55*x,at+h*z,thick+.896));
  }
  m.cord(loop,metal,1.425,1.36,38,true,8);
  const bar=Array.from({length:9},(_,i)=>face(i/8,at,thick+1.05));
  m.cord(bar,metal,1.27,1.28,10);
  const pin=[face(.5,at,thick+1.82),face(.5,at-h*.54,thick+2.784),face(.5,at-h,thick+1.843)];
  m.cord(pin,metal,.92,.91,9);
  // The folded tongue runs through the outer rail and lies on top
  // of the lower strap. A shallow rounded end carries the punch row.
  const reach=Math.min(.226,38/165);
  const flap:Ribbon=(u,v,d)=>{
    const x=u*2-1;
    const end=at+reach-.044*(1-sqrt(Math.max(0,1-x*x)));
    const lip=2.83*sin(PI*smooth(v,.15,.56));
    return face(.119+.762*u,lerp(at,end,v),thick+.43+lip+d);
  };
  ribbon(m,flap,piece.accent,width*.76,32,1.64,false,7,9);
  for(let i=0;i<3;i++) {
    const c=face(.5,at-h-.043-.053*i,thick+.008);
    m.stud(c,piece.inner,1.53,.427,1.56,.47);
  }
}

function belt(m:Maker,z:number,width:number,skew:number,options:{clasp?:boolean;trim?:boolean;offset?:number}={}) {
  const {id}=m.last;
  const trail=id===10;
  const slide=id===9;
  const thick=slide ? 7.4 : trail ? 3.5 : 2.74;
  const shift=options.offset??0;
  const wrap=Math.max(0,width-22)/8;
  const face:Ribbon=(u,v,d)=>{
    const a=PI*(v-.5);
    const rounded=1-.084*(1-smooth(abs(a),.35,1.47));
    const at=z+skew*sin(a)+width*rounded*(u-.5)+wrap*cos(a);
    const off=d+shift+(slide ? 1.48*sin(u*PI)+.52*sin(u*tau*8) : 0);
    return arch(m.last,at,v,off);
  };
  ribbon(m,face,piece.upper,width,157,thick,!slide,slide ? 40 : 8,38);
  if(options.clasp) buckle(m,face,.663,trail ? piece.inner : piece.brass,width,thick);
  if(options.trim) {
    m.grid(5,38,piece.accent,(u,v)=>face(.418+.161*u,v,thick+.39),{uv:[.161*width,157]});
  }
}

function sling(m:Maker,level:number,width:number,front:number,foam=false) {
  const {sex}=m.last;
  const face:Ribbon=(u,v,d)=>{
    const a=PI*v;
    const k=sin(a);
    const h=level+width*(u-.5)-(.291*width)*k+2.7*sin(a*3);
    const depth=front+30.4+(sex ? 2.7 : 0)+.041*(78-h);
    const x=2.69+(36+.102*(70-h)+7.1*(1-k)+d)*cos(a);
    const round=(1-smooth(k,0,.279))*width*.31*(1-sqrt(Math.max(0,1-(2*u-1)**2)));
    const z=front-depth*k-d*k-round;
    return new Vector3(x,h,z);
  };
  ribbon(m,face,foam ? piece.upper : piece.accent,width,179,foam ? 5.7 : 3,!foam);
  for(const s of [0,1]) {
    const p=face(.5,s,foam ? 5.7 : 3);
    const radius=foam ? 9.35 : 5.9;
    m.stud(p,piece.inner,2.2,radius,radius);
    p.x+=s ? -1.96 : 1.96;
    m.stud(p,foam ? piece.accent : piece.brass,1.18,radius*.719,radius*.719);
  }
}

// Tie the ankle sling to the outsole and to the instep webbing.
// The fastener at the corner passes through all three layers.
function heelStay(m:Maker,leather=false) {
  for(const side of [-1,1]) {
    const tab:Ribbon=(u,v,d)=>{
      const z=lerp(leather ? 32 : 26,leather ? 58 : 65,v)+(leather ? 14.6 : 20)*(u-.5);
      const x=leather ? lerp(m.last.mid(z)+side*(m.last.width(z)-.57),2.7+side*43.2,v)+side*d :
        m.last.mid(z)+side*(m.last.width(z)-.37+d);
      return new Vector3(x,61*v,z);
    };
    ribbon(m,tab,piece.upper,leather ? 14.6 : 20,66,2.6,true,6,16);
    if(leather) continue;
    const front:Ribbon=(u,v,d)=>{
      const mid=arch(m.last,100+side*5,.5+side*.267,1.67);
      const pin=new Vector3(2.7+side*45.2,59,64);
      const q=pin.lerp(mid,v);
      q.x+=side*(d+3.6*sin(PI*v));
      q.y+=16*(u-.5);
      q.z-=4*(u-.5);
      return q;
    };
    ribbon(m,front,piece.upper,16,39,2.3,false,4,12);
  }
}

function thong(m:Maker) {
  const post=new Vector3(-18.4,32.5,184.3);
  m.cord([new Vector3(-17.9,0,188),new Vector3(-18.2,18,189),post],piece.accent,3.69,3.65,8);
  for(const side of [-1,1]) {
    const bends=side<0 ? [
      [-21,36.3,162],[-29,42.6,136],[-37,42,111],
      [-39.7,34.1,96],[-38.4,18,86],[-36,1.4,81],
    ] : [
      [-.4,34.1,166],[23,38,138],[41,41.5,113],
      [49,32.7,99],[51,16,90],[50,1.3,85],
    ];
    const curve=new CatmullRomCurve3([post,...bends.map(([x,y,z])=>new Vector3(x,y,z))]);
    const band:Ribbon=(u,t,d)=>{
      const p=curve.getPoint(t);
      const tangent=curve.getTangent(t);
      // A continuous turn around the side carries the same tape
      // from the rounded cap to its anchor in the rubber.
      const spin=PI*.5*smooth(t,.044,.84);
      const n=new Vector3(side*sin(spin),cos(spin),0);
      const lateral=n.clone().cross(tangent).normalize();
      n.crossVectors(tangent,lateral).normalize();
      const width=6.22+1.47*smooth(t,.0,.66);
      const ridge=.56*sin(u*PI);
      p.addScaledVector(lateral,width*(2*u-1));
      return p.addScaledVector(n,d+ridge);
    };
    ribbon(m,band,piece.upper,15,116,4.31,false,8,28);
    m.grid(3,28,piece.accent,(u,v)=>band(.388+.224*u,v,4.49));
  }
  const cap=post.clone().add(new Vector3(0,2.4,.38));
  m.stud(cap,piece.upper,8.2,3.17,7.8);
  m.stud(cap.add(new Vector3(0,2.78,0)),piece.accent,4.15,.74,4.1);
}

// Sections of the registered ankle and shin, 20 mm apart. A round
// strap leaves a gap above the heel and cuts into the inside ankle.
// Grade each station before seating the straps and their metalwork.
const shins=[
  [[-.43,23.32,29.33,49.38],[-.76,19.02,27.83,42.54],[-1.55,19.05,27.63,39.57],
   [-2.99,19.98,28.5,38.04],[-4.43,20.65,30.69,38.42],[-6.43,21.26,33.86,39.74],[-7.9,21.08,37.28,41.94]],
  [[1.01,19.57,30.17,46.05],[-.76,23.06,30.55,41.54],[-2.34,23.54,30.66,39.11],
   [-3.6,23.35,31.76,39.03],[-5.34,23.01,33.6,39.77],[-7.1,22.75,35.46,40.6],[-8.07,21.61,38.25,42.71]],
];
function ankle(last:ShoeLast,h:number,a:number,d:number) {
  const rows=shins[last.sex]!,v=clamp((h-80)*.05,0,5.99999);
  const i=Math.floor(v);
  const section=(k:number)=>lerp(rows[i]![k]!,rows[i+1]![k]!,v-i);
  const s=sin(a),c=cos(a);
  const instep=1-smooth(h,95,176),level=smooth(h,108-22*last.sex,143);
  const inside=smooth(-s,.14,.823)*smooth(c,-.17,.63);
  const outer=smooth(s,.14,.834)*smooth(c,-.11,.56);
  const pad=1.79+.97*instep+2.16*inside*instep+1.73*outer*level+.673*smooth(h,106,149)+
    last.wrap*smooth(h,99,115);
  const p=new Vector3(section(0)+(section(2)+pad+d)*s,h,section(1)+(section(3)+pad+d)*c);
  // The ring has already been graded at the shin. Remove the grade
  // applied later by pattern.grid so instep and wrap meet exactly.
  if(last.sex) {
    const shift=1-smooth(h,36,121);
    p.x=(p.x-.67*shift)/(1+.066*shift);
    p.z=(p.z+139*.078*shift-4.4*(1-shift))/(1+.078*shift);
    p.y-=2.91*(1-smooth(h,74,139));
  }
  return p;
}

function stirrup(m:Maker) {
  const ring:Ribbon=(u,v,d)=>{
    const a=tau*v;
    const h=90+13.6*(u-.5)+2.7*sin(a);
    return ankle(m.last,h,a,d);
  };
  ribbon(m,ring,piece.upper,13.6,270,2.04,true,4,60);
  for(const side of [-1,1]) {
    const rise:Ribbon=(u,v,d)=>{
      const t=side>0 ? .337 : .663;
      const h=ring(u,t,d);
      const lower=new Vector3(4+side*(35.61+d),1,4.1+(u-.5)*19);
      h.x+=side*(u-.5)*6.9;
      h.z+=14*(u-.5);
      return lower.lerp(h,v).add(new Vector3(side*3.2*sin(PI*v),0,0));
    };
    ribbon(m,rise,piece.upper,16,83,2.06,true,4,17);
    m.stud(ring(.5,side>0 ? .337 : .663,2.18),piece.brass,1.761,3.762,3.65);
  }
  buckle(m,ring,.22,piece.brass,13.6,1.97);
}

// Wind both tapes up from the existing ankle band. At a crossing
// the upper tape rides over the lower one and settles again.
function shinWrap(m:Maker) {
  const at=(h:number,a:number,d:number)=>ankle(m.last,h,a,d);
  for(const side of [-1,1]) {
    const strap:Ribbon=(s,v,d)=>{
      const a=side*(PI*.5+2.5*PI*v);
      const h=90+100*v+9.4*(s-.5);
      const overlap=side>0 ? 2.14*(1-smooth(abs(sin(a)),0,.327)) : 0;
      return at(h,a,d+.317+overlap);
    };
    ribbon(m,strap,piece.upper,9.4,354,1.944,false,4,94);
    for(const side of [.088,.912]) {
      const path=Array.from({length:61},(_,i)=>strap(side,i/60,1.962));
      m.cord(path,piece.accent,.42,.397,97,false,6);
    }
  }
  const tie:Ribbon=(s,v,d)=>at(190+11.7*(s-.5),tau*v,d+.79+1.07*(1-smooth(abs(sin(tau*v)),0,.491)));
  ribbon(m,tie,piece.accent,11.7,314,2.13,true,5,74);
  for(const i of [0,.25,.5,.75]) m.stud(tie(.5,i,4.61),piece.brass,4.82,4.76,4.28);
}

export function straps(m:Maker) {
  switch(m.last.id) {
    case 7:
      belt(m,91,33,-3.9,{clasp:true});
      belt(m,146,34,4.2,{clasp:true});
      break;
    case 8:
      clog(m);
      sling(m,51.3,23.6,58,true);
      break;
    case 9:
      belt(m,122,64,5.74,{trim:true});
      break;
    case 10:
      belt(m,100,26,6.8,{clasp:true});
      heelStay(m);
      belt(m,145,24,-17,{trim:true});
      sling(m,59,22.2,63);
      break;
    case 11:
      thong(m);
      break;
    case 31:
      belt(m,157,26,4.2,{trim:true});
      stirrup(m);
      break;
    case 39:
      belt(m,155,28,4.2,{clasp:true});
      stirrup(m);
      shinWrap(m);
      break;
    case 32:
      belt(m,114,22,-37,{clasp:true});
      belt(m,113,23,31,{offset:3.8});
      belt(m,164,18,13,{trim:true});
      heelStay(m,true);
      sling(m,59.7,20.8,58);
      break;
  }
}

// Each vent is a loop of vertices with a rounded lip and a return
// through the foam. The opening and the shadow use the same triangles.
function clog(m:Maker) {
  const {last,grid}=m;
  const shell:Ribbon=(u,v,d)=>{
    const a=PI*(v-.5),side=sin(a),c=Math.max(0,cos(a));
    const front=100-67*side**4;
    const z=lerp(front,last.toe-.48,u);
    const head=clamp((z-193)/(last.toe-193),0,1);
    const radius=last.width(z);
    const x=last.mid(z)+side*radius*(1+.027*(d-3));
    const top=(dorsalHeight(Math.max(79,z))+8.63+d)*sqrt(1-head*head);
    const y=7.4+top*c**.632;
    return new Vector3(x,y,z);
  };
  const rows=[0,.115,.258,.4,.545,.683,.824,.933,1];
  const cols=[0,.197,.315,.437,.563,.685,.803,1];
  for(let r=0;r<rows.length-1;r++) for(let c=0;c<cols.length-1;c++) {
    const lo=rows[r]!,du=rows[r+1]!-lo,left=cols[c]!,dv=cols[c+1]!-left;
    const pierced=(r===1 || r===3 || r===5) && c>=2 && c<=4 ||
      (r===2 || r===4) && (c===1 || c===3 || c===5);
    if(!pierced) {
      grid(6,6,piece.upper,(u,v)=>shell(lo+du*u,left+dv*v,4.36));
      continue;
    }
    const u=lo+.5*du,v=left+.5*dv;
    const length=shell(lo,v,4.36).distanceTo(shell(lo+du,v,4.36));
    const width=shell(u,left,4.36).distanceTo(shell(u,left+dv,4.36));
    const radius=Math.min(5.08,.37*length,.37*width);
    const rings=[[radius+2.68,4.36],[radius+.89,4.24],[radius+.27,3.819],[radius,3.236],[radius,-.44]];
    grid(5,24,piece.upper,(f,t)=>{
      const i=Math.floor(f*5);
      const k=Math.floor(t*4),s=2*(4*t-k)-1;
      const x=[-1,s,1,-s][k]!,y=[s,1,-s,-1][k]!;
      if(!i) return shell(u+.5*du*x,v+.5*dv*y,4.36);
      const [a,d]=rings[i-1]!;
      const w=a!/Math.hypot(x,y);
      return shell(u+w*x*du/length,v+w*y*dv/width,d!);
    },{loop:true});
  }
  const rim=Array.from({length:37},(_,i)=>shell(0,i/36,4.34));
  m.cord(rim,piece.upper,4.5,4.47,44,false,10);
}
