import {BufferAttribute, MathUtils, type BufferGeometry} from "three";
import {cableRepeat} from "./fitness-fabric-cable";

const {abs,max,min,sqrt}=Math;

// Work on the nine sewn pieces. The sleeve on each side has an
// independent grain, and both fronts must put a whole cable on centre.
// A narrow returned band closes around each opening. Do not send
// a diagonal rib across the seam at the back of the neck.
export function sweaterChart(g:BufferGeometry,island:Uint32Array,weld:number[]) {
  const p=g.getAttribute("position"),uv=g.getAttribute("uv");
  const chart=g.getAttribute("panelCut"),ix=g.index!.array;
  const out=new BufferAttribute(new Float32Array(4*p.count),4);
  const pieces:{x:number;y0:number;y1:number;n:number;
    u0:number;u1:number;v0:number;v1:number;
    cuff:boolean;arm:boolean;uu:number;vv:number;area:number}[]=[];
  const seam=new Int32Array(p.count).fill(-1);
  for(let i=0;i<p.count;i++) {
    const piece=pieces[island[i]!]??={
      x:0,y0:Infinity,y1:-Infinity,n:0,
      u0:Infinity,u1:-Infinity,v0:Infinity,v1:-Infinity,
      cuff:false,arm:false,uu:0,vv:0,area:0,
    };
    piece.x+=p.getX(i);
    piece.y0=min(piece.y0,p.getY(i));
    piece.y1=max(piece.y1,p.getY(i));
    piece.n++;
    const j=weld[i]!;
    if(seam[j]===-1) seam[j]=island[i]!;
    else if(seam[j]!==island[i]) seam[j]=-2;
  }
  for(const cut of pieces) {
    cut.cuff=cut.y1-cut.y0<.156;
    cut.arm=abs(cut.x)>.192*cut.n;
  }
  for(let i=0;i<p.count;i++) {
    const cut=pieces[island[i]!]!;
    const source=cut.cuff ? uv : chart;
    const u=source.getX(i),v=source.getY(i);
    cut.u0=min(cut.u0,u); cut.u1=max(cut.u1,u);
    cut.v0=min(cut.v0,v); cut.v1=max(cut.v1,v);
    out.setXYZW(i,u,v,seam[weld[i]!]===-2 ? 0 : .037,cut.cuff ? .375 : cut.arm ? .25 : .125);
  }
  // Measure both basis directions on the dressed surface. Area
  // weighting keeps narrow triangles on the return from skewing
  // the gauge of a whole piece.
  const lengths=new Float32Array(ix.length);
  for(let k=0;k<ix.length;k+=3) {
    const a=ix[k]!,b=ix[k+1]!,c=ix[k+2]!,cut=pieces[island[a]!]!;
    const x=p.getX(b)-p.getX(a),y=p.getY(b)-p.getY(a),z=p.getZ(b)-p.getZ(a);
    const X=p.getX(c)-p.getX(a),Y=p.getY(c)-p.getY(a),Z=p.getZ(c)-p.getZ(a);
    const u=out.getX(b)-out.getX(a),v=out.getY(b)-out.getY(a);
    const U=out.getX(c)-out.getX(a),V=out.getY(c)-out.getY(a);
    const area=abs(u*V-v*U);
    lengths[k]=sqrt(x*x+y*y+z*z);
    lengths[k+1]=sqrt((x-X)**2+(y-Y)**2+(z-Z)**2);
    lengths[k+2]=sqrt(X*X+Y*Y+Z*Z);
    if(area<1.e-11) continue;
    const du=sqrt((x*V-X*v)**2+(y*V-Y*v)**2+(z*V-Z*v)**2);
    const dv=sqrt((X*u-x*U)**2+(Y*u-y*U)**2+(Z*u-z*U)**2);
    if(du+dv>area*(cut.cuff ? 32 : 4.8)) continue;
    cut.uu+=du; cut.vv+=dv; cut.area+=area;
  }
  for(const cut of pieces) {
    const u=cut.uu/max(cut.area,1.e-11),v=cut.vv/max(cut.area,1.e-11);
    cut.uu=MathUtils.clamp(u,.59,9);
    cut.vv=MathUtils.clamp(v,.59,9);
    if(cut.cuff) {
      const length=max(.001,cut.u1-cut.u0),pitch=cableRepeat[0]/7;
      cut.uu=pitch*max(1,Math.round(length*cut.uu/pitch))/length;
    }
  }
  for(let i=0;i<p.count;i++) {
    const cut=pieces[island[i]!]!;
    out.setX(i,(out.getX(i)-.5*(cut.u0+cut.u1))*cut.uu);
    out.setY(i,(out.getY(i)-cut.v0)*cut.vv);
  }
  // Trace the join along the surface. Splits inside one flat cut
  // are atlas seams and receive no indentation.
  for(let pass=0;pass<3;pass++) for(let j=0;j<ix.length;j++) {
    const k=pass===1 ? ix.length-j-1 : j;
    const a=ix[k]!,b=ix[k%3===2 ? k-2 : k+1]!;
    const u=out.getZ(a),v=out.getZ(b),d=lengths[k]!;
    if(u>v+d) out.setZ(a,v+d);
    else if(v>u+d) out.setZ(b,u+d);
  }
  g.setAttribute("panelCut",out);
}

// Project height gradients in the dressed chart into view space. The
// same compression that gathers the fabric packs its courses closer.
// Filter both slopes and pigment in the mip chain, even on the sleeves.
export const sweaterFinish=`
  #ifdef USE_NORMALMAP
    if(tailoring.z==.25) {
      vec2 repeatSize=vec2(${cableRepeat[0]},${cableRepeat[1]});
      vec4 stitchMap=texture2D(normalMap,fabricPoint/repeatSize);
      bool ribbed=materialPanel.w>.3125;
      if(replaceAtlas>.5) stitchMap=vec4(.5,.5,.5,.5);
      vec2 gradient=(stitchMap.xy-.5)*1.58;
      vec2 strandSlope=vec2(dot(dx,gradient),dot(dy,gradient));
      vec2 ribSlope=.00183*vec2(dFdx(stitchMap.w),dFdy(stitchMap.w));
      float edging=ribbed ? 1. : 0.;
      float loop=mix(stitchMap.z,stitchMap.w,edging);
      if(replaceAtlas<.5) threadSlope*=.53;
      threadSlope+=mix(strandSlope,ribSlope,edging);
      diffuseColor.rgb*=.695+.607*loop;
      float inside=smoothstep(.00041,.00264,-.08-materialPanel.z);
      float join=materialPanel.z<-.07 ? .035 : materialPanel.z;
      float aa=min(.005,.55*fwidth(join))+.00004;
      float crease=1.-smoothstep(.00022,.00272+aa,join);
      float selvedge=1.-smoothstep(.0003,.00369+aa,abs(join-.0043));
      float drawIn=1.-smoothstep(.002,.017,join);
      wrinkle+=.00132*selvedge-.00089*crease-.00151*drawIn;
      float underside=gl_FrontFacing ? 0. : .29;
      coatShade*=1.-.188*crease-.089*drawIn+.044*selvedge;
      coatShade*=1.-max(.54*inside,underside);
      bump*=.22;
      finishYarn.z+=.029*(.54-loop);
    }
  #endif
`;
