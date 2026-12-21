import { edgeStitch, gorgeFinish, pressLapel, rollFacing } from "./fitness-sew-lapel";
import { placeWelts, weltFinish } from "./fitness-sew-welts";
import { BufferAttribute, Box3, type BufferGeometry, type Skeleton, MathUtils, Vector3 } from "three";

const {smoothstep:smooth,clamp}=MathUtils;

// A padded jacket bridges the upper arm. Read the two shoulder falls
// separately on the fitted cut, then place a tapered canvas under each
// cap. The outside edge of a pad turns down before the sleeve starts.
export function supportShoulders(g:BufferGeometry,id:number,skeleton:Skeleton) {
  const pads=[{ids:[] as number[],heights:[] as number[]},{ids:[] as number[],heights:[] as number[]}];
  const p=g.getAttribute("position");
  const falls=[new Float32Array(26),new Float32Array(26)];
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i);
    if(Math.abs(z-.018)>.073) continue;
    const col=Math.round((Math.abs(x)-.119)*125);
    const h=falls[Number(x>0)]!;
    if(col>=0 && col<h.length) h[col]=Math.max(h[col]!,p.getY(i));
  }
  const shoulders=falls.map(h=>{
    let root=0,end=0;
    for(let i=1;i<6;i++) root=Math.max(root,h[i]!);
    for(let i=7;i<h.length;i++) {
      const x=.119+.008*i;
      if(h[i]!>root-.058 && h[i]!>1.39) end=x;
    }
    return {root,cap:clamp(end-.004,.197,.253)};
  });
  for(let i=0;i<p.count;i++) {
    const px=p.getX(i),x=Math.abs(px),y=p.getY(i),z=p.getZ(i);
    const {root,cap}=shoulders[Number(px>0)]!;
    if(!root || x<.114 || x>cap+.073 || y<1.285) continue;
    const peak=smooth(x,.114,cap+.014)*(1-smooth(x,cap,cap+.067));
    const depth=1-smooth(Math.abs(z-.017),.029,.129);
    const edge=smooth(y,root-.211,root-.045);
    const lift=(id===3 ? .024 : .027)*peak*depth*edge;
    if(!lift) continue;
    const pad=pads[Number(px>0)]!;
    pad.ids.push(i);
    pad.heights.push(lift);
    p.setY(i,y+lift);
    p.setX(i,px+Math.sign(px)*.115*lift);
  }
  // As the upper arm rises past the shoulder the pad is rolled into
  // the sleeve, releasing its vertical lift. Measure the elevation in
  // the torso frame so a forward bend alone does not flatten the pad.
  const joint=(name:string)=>skeleton.bones.find(b=>b.name===name)!;
  const spine=joint("Spine2"),pelvis=joint("Hips");
  const upper=["Right","Left"].map(side=>[joint(side+"Arm"),joint(side+"ForeArm")] as const);
  const axis=new Vector3(),dir=new Vector3(),tmp=new Vector3();
  return ()=>{
    axis.setFromMatrixPosition(spine.matrixWorld).sub(tmp.setFromMatrixPosition(pelvis.matrixWorld)).normalize();
    for(let j=0;j<2;j++) {
      const [arm,elbow]=upper[j]!;
      dir.setFromMatrixPosition(elbow.matrixWorld).sub(tmp.setFromMatrixPosition(arm.matrixWorld)).normalize();
      const roll=smooth(axis.dot(dir),-.71,.416);
      if(roll<1.e-6) continue;
      const {ids,heights}=pads[j]!;
      for(let k=0;k<ids.length;k++) {
        const i=ids[k]!,lift=heights[k]!*roll;
        p.setY(i,p.getY(i)-lift);
        p.setX(i,p.getX(i)-(j ? .115 : -.115)*lift);
      }
    }
  };
}

// Atlas tiles contain independent pattern pieces. Assign the whole UV
// island, including the underside of a lapel, to one finish. A colour
// threshold cannot separate a black tie from a black dinner jacket.
export enum Piece {
  Shell=2,Sleeve,Facing,Shirt,Tie,Bow,Knot,
}

export function suiting(g:BufferGeometry,groups:Uint32Array,id:number) {
  const uv=g.getAttribute("uv"),p=g.getAttribute("position");
  const cut=g.getAttribute("panelCut");
  const output=new BufferAttribute(new Float32Array(p.count*4),4);
  const parts:Array<{uv:Box3;space:Box3}>=[];
  const q=new Vector3();
  for(let i=0;i<p.count;i++) {
    const group=groups[i]!;
    const box=parts[group]??={uv:new Box3(),space:new Box3()};
    box.uv.expandByPoint(q.set(uv.getX(i)*4-id,uv.getY(i)*3,0));
    box.space.expandByPoint(q.fromBufferAttribute(p,i));
  }
  const role=parts.map(({uv,space})=>{
    const {x:u,y:v}=uv.getCenter(q);
    const {x,y}=space.getCenter(q);
    // The inserted cuffs share the shirt tile and sit inside a sleeve.
    if(Math.abs(x)>.25) return id===2 && u>.8 && v<.14 ? Piece.Shirt : Piece.Sleeve;
    if(id<2) {
      if(u>.47 && u<.57 && v>.17 && v<.31) return Piece.Tie;
      if(v>.322 && v<.61 && u>.45 && u<.56) return Piece.Facing;
      if(y>1.402 && (u<.61 || v<.22)) return Piece.Shirt;
    } else if(id===2) {
      if(u>.811 && v>.231 && v<.517) return Piece.Tie;
      if(v<.142 && u<.547) return Piece.Facing;
      if(y>1.36) return Piece.Shirt;
    } else {
      if(y>1.41 && v>.88 && u>.615) return Piece.Bow;
      if(v<.38 && u>.16 && u<.325) return Piece.Facing;
      if(y>1.343) return Piece.Shirt;
    }
    return Piece.Shell;
  });
  const hem=seamAllowance(g,groups);
  for(let i=0;i<p.count;i++) {
    const piece=role[groups[i]!]!;
    const seam=piece===Piece.Shirt ? Math.min(hem[i]!,cut.getZ(i)) : hem[i]!;
    output.setXYZW(i,cut.getX(i),cut.getY(i),seam,piece);
  }
  g.setAttribute("panelCut",output);
  placeWelts(g,id===3);
  if(id===2) pressLapel(g);
  if(id===2 || id===3) rollFacing(g,id===3);
  edgeStitch(g,cut);
}


// Scattered UV splits within a single facing are not stitches. Seed
// the seam only where two distinct cut pieces meet, then measure the
// width of the turned edge along the fitted three-dimensional surface.
function seamAllowance(g:BufferGeometry,groups:Uint32Array) {
  const p=g.getAttribute("position"),chart=g.getAttribute("panelCut");
  const paired=new Map<string,number>();
  const gap=new Float32Array(p.count).fill(.026);
  for(let i=0;i<p.count;i++) if(chart.getZ(i)===0) {
    const k=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1.e5)).join("/");
    const j=paired.get(k);
    if(j===undefined) paired.set(k,i);
    else if(groups[i]!==groups[j]) gap[i]=gap[j]=0;
  }
  const ix=g.index!.array;
  for(let pass=0;pass<4;pass++) {
    for(let edge=0;edge<ix.length;edge++) {
      const i=pass%2===0 ? edge : ix.length-edge-1;
      const a=ix[i]!,b=ix[i%3===2 ? i-2 : i+1]!;
      if(gap[a]===gap[b]) continue;
      const d=Math.sqrt((p.getX(a)-p.getX(b))**2+(p.getY(a)-p.getY(b))**2+(p.getZ(a)-p.getZ(b))**2);
      gap[a]=Math.min(gap[a]!,gap[b]!+d);
      gap[b]=Math.min(gap[b]!,gap[a]!+d);
    }
  }
  return gap;
}

// Understitch the folded facings. The pressing line beside a turned
// edge is wider and shallower than the seam on a set-in sleeve.
export const suitFinish=`
  float piece=tailoring.z<-.5 ? 1. : floor(materialPanel.w+.5);
  bool coat=piece>=2.;
  bool lapel=piece==4.;
  bool silk=piece>=6.;
  if(coat) {
    float hem=materialPanel.z;
    float shade=clamp((materialPanel.w-piece)/.375,0.,1.);
    float seamAA=min(.0031,.6*fwidth(hem))+.00005;
    float needle=materialPanel.y*263.+materialPanel.x*157.;
    float stitch=.59+.41*sin(needle*6.283)*(1.-smoothstep(.19,.66,fwidth(needle)));
    float seam=1.-smoothstep(.0001,.0017+seamAA,abs(hem));
    float piping=1.-smoothstep(.0005,.0037+seamAA,abs(hem-.0029));
    float thread=1.-smoothstep(.00014,.00073+seamAA,abs(hem-.0044));
    float turned=1.-smoothstep(.0001,.014,abs(hem-.008));
    float intensity=lapel ? 1. : silk ? .34 : .64;
    float joined=.65*seam-.12*piping-.27*stitch*thread;
    float shell=piece==2. || piece==3. || lapel ? 1. : 0.;
    float close=smoothstep(1.,1.29,clothRest.y)*(1.-smoothstep(1.36,1.476,clothRest.y));
    // A recessed front dart transfers fullness into the waist. A
    // satin lapel and shirt front have their own grain and response.
    float dart=abs(abs(clothRest.x)-.096-.062*(clothRest.y-1.07));
    float pressed=(1.-smoothstep(.00015,.0015+min(.003,fwidth(dart)),dart))
      *(1.-smoothstep(1.185,1.254,clothRest.y))*smoothstep(.894,.968,clothRest.y)
      *smoothstep(.091,.132,clothRest.z);
    if(piece==2.) {
      diffuseColor.rgb*=1.-.134*pressed;
      wrinkle+=.00039*pressed;
    }
    float underarm=smoothstep(.124,.186,abs(clothRest.x))*(1.-smoothstep(.184,.295,abs(clothRest.x)));
    float depth=1.-smoothstep(.023,.117,abs(clothRest.z-.025));
    float occlusion=close*underarm*depth;
    diffuseColor.rgb*=1.-.31*occlusion;
    diffuseColor.rgb*=mix(1.,.713,shell);
    ${weltFinish}
    if(lapel) {
      ${gorgeFinish}
      float turn=exp(-pow(abs(hem-.009)/.005,2.));
      diffuseColor.rgb*=.903+.118*turn;
      if(tailoring.z==.125 || weltFrame[0].w<0.) wrinkle=.32*wrinkle+.00048*turn;
      else wrinkle+=.00067*turn;
    }
    if(piece==5.) {
      vec3 poplin=mix(vec3(.744,.718,.665),vec3(.578,.666,.786),.85*dye);
      // Shirt and cuff share a neutral poplin under the jacket.
      // Keep the weave and shadows without dyeing them with the wool.
      if(tailoring.z==.125) {
        poplin=vec3(.963,.964,.952)*pow(max(.075,luminance),.075);
        diffuseColor.rgb=mix(poplin,diffuseColor.rgb,.016);
      } else {
        diffuseColor.rgb=mix(poplin*pow(vec3(max(.041,luminance)),vec3(.28)),diffuseColor.rgb,.086);
      }
      diffuseColor.rgb*=.959+.041*finishYarn.x;
      wrinkle*=.22;
      bump=.000016;
    }
    if(silk) {
      bool knot=piece==8.;
      // The rib crosses each knot obliquely. A double lozenge is
      // woven into the weft, with alternate courses half a repeat out.
      vec2 jacquard=knot ? vec2(materialPanel.y,-materialPanel.x) : materialPanel.xy;
      float d=jacquard.y+.78*jacquard.x;
      float rib=sin(d*2727.);
      rib*=1.-smoothstep(.00054,.00134,fwidth(d));
      float cool=max(dye,smoothstep(.064,.27,tint.r-tint.b));
      vec3 ground=mix(vec3(.064,.0078,.012),vec3(.008,.022,.061),cool);
      vec3 inlay=mix(vec3(.36,.229,.122),vec3(.279,.366,.49),cool);
      vec2 loom=jacquard*vec2(66.3,110.);
      vec2 footprint=fwidth(loom);
      float visible=1.-smoothstep(.17,.64,max(footprint.x,footprint.y));
      loom.x+=floor(loom.y)*.5;
      vec2 q=(fract(loom)-.5)*vec2(1.32,.817);
      float diamond=.78*(abs(q.x)+abs(q.y))+.22*length(q);
      float da=min(.195,.32*(footprint.x+footprint.y))+.002;
      float outer=1.-smoothstep(.234-da,.234+da,diamond);
      float core=1.-smoothstep(.156-da,.156+da,diamond);
      float dotInk=1.-smoothstep(.059-da,.059+da,length(q));
      float motif=.79*(outer-core)+dotInk;
      vec3 foulard=mix(ground,inlay,mix(.049,motif,visible));
      if(piece!=7.) diffuseColor.rgb=.029*diffuseColor.rgb+.971*foulard;
      else diffuseColor.rgb*=.57;
      diffuseColor.rgb*=.913+.103*rib;
      wrinkle=.000041*rib+.000067*motif*visible;
      bump=.000012;
    }
    float coverage=1.-smoothstep(.0017,.0054,max(fwidth(clothRest.x),fwidth(clothRest.y)));
    diffuseColor.rgb*=1.-.60*shade;
    diffuseColor.rgb*=1.-.48*intensity*joined*(.4+.6*coverage);
    wrinkle+=intensity*(.000123*thread*stitch+.000181*piping-.00039*seam+.00042*turned);
  }
`;

export const tailoredLight=`
  if(button || coat) {
    #ifdef USE_SHEEN
      material.sheenColor*=button ? 0. : silk ? .267 : lapel ? .37 : .2;
    #endif
    #ifdef USE_ANISOTROPY
      if(button) material.anisotropy=0.;
      else if(silk) material.anisotropy=max(.59,material.anisotropy);
    #endif
  }
`;
