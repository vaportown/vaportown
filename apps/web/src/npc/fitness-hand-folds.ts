import type { Vector3 } from "three";

// Register the principal creases to wrist axes in bind millimetres.
// The lines on the flexor side straddle the joint axes. In particular,
// the digital crease at the base lies distal to the metacarpal head.
// Distances informed by 53 radiographed hands (PMID 8222413) and
// the course of the thenar crease (PMCID PMC4061464). These curves
// and offsets are artistic estimates for this mesh.
const thenar=[-.65,.084,-.00469] as const;
const distal=[94.92,-.181,-.00589] as const;
const proximal=[88.24,-.347,-.00426] as const;
const curve=(q:readonly number[],u:number)=>q[0]!+u*(q[1]!+u*q[2]!);
export const palmStation={
  thenar:(u:number)=>curve(thenar,u),
  distal:(y:number)=>curve(distal,y),
  proximal:(y:number)=>curve(proximal,y),
};

// Local progress is in phalanges. The thumb's first joint in the rig
// is inside the hand. Use its two exposed segments separately.
const fingerLengths=[[30.89,36.61],[26.08,23.36],[34.2,27.86],[30.14,25.02],[21.55,15.74]] as const;
const entry=[0,15.1,16.91,15.73,14.23] as const;
export const flexionLines=fingerLengths.map(([a,b],j)=>j ?
  [entry[j]!/a,1-2.5/a,2-7.46/b] as const : [-2,1.029,1.899] as const);
const bell=(x:number)=>Math.exp(-x*x);
const smooth=(x:number,a:number,b:number)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};

// The larger rolls define the moving surface. Reserve high frequencies
// for the fragment normal so an edge doesn't turn a thin cut into a ridge.
export function foldProfile() {
  return {
    depth:0,pressure:0,
    sample(u:number,y:number,z:number,t:number,w:number,digit:number,volar:number,blend:number) {
      const start=smooth(u,-11,23),palm=volar*(1-blend);
      const thumb=digit===0;
      const life=y-palmStation.thenar(u);
      const high=u-palmStation.distal(y),low=u-palmStation.proximal(y);
      const radial=bell((u-51)/34),top=smooth(y,-24,2)*bell((y-18)/36),base=bell((y+12)/36);
      // Adjacent rolls flank the three major lines. In a grip the heel
      // and both side pads carry the volume displaced at the folds.
      const groove=.391*radial*bell(life/2.229)+.326*top*bell(high/2.153)+.304*base*bell(low/2.454);
      const roll=.295*radial*bell((life+4.5)/4.042)+.248*top*bell((high-4.74)/4.139)+
        .211*base*bell((low+4.309)/3.849);
      const rise=2.014*bell((u-44)/26)*bell((y+23)/19)+1.843*bell((u-40)/28)*bell((y-24)/15.1)+
        .687*bell((u-47)/34);
      // The back lengthens and the web fans out. Spread the pressure
      // across the metacarpals before adding any individual knuckle.
      const back=(1-volar)*(1-blend);
      const shoulder=bell((u-70)/46);
      const ridge=bell((u-85)/29)*(1+.25*bell((Math.abs(y)-31)/12));
      const dorsal=2.664*shoulder+1.769*ridge;
      const seam=1-smooth(Math.abs(w),.73,1.62);
      const gain=smooth(t,thumb ? .84 : .27,thumb ? 1.14 : .5)*(1-smooth(t,1.94,2.23));
      const ip=flexionLines[digit]??flexionLines[0]!;
      const arc=t-.051*w*w;
      const root=bell((arc-ip[0])/.078);
      const joint=bell((arc-ip[1])/.079);
      const turn=bell((arc-ip[2])/.083);
      const inside=volar*blend*seam*gain;
      const pad=.24*root+.346*joint+.287*turn;
      const fold=.32*bell((arc-ip[0]+.119)/.095)+.38*bell((arc-ip[1]-.113)/.092)+
        .24*bell((arc-ip[2]-.134)/.112);
      const side=1-smooth(Math.abs(z+8+.043*u),3,18);
      const spreading=side*bell((u-64)/34)*bell((Math.abs(y)-36)/13);
      const shaft=(1-volar)*gain*blend*bell((t-.723)/.689);
      // On closing, the fingertips press against the distal thenar and
      // hypothenar pads. Transfer pressure toward the two heel pads and
      // keep the web from expanding between neighbouring fingers.
      const free=1-smooth(u,36,64)*smooth(Math.abs(y),8,21);
      const web=1-smooth(u,72,91)*(1-smooth(u,99,121))*(1-smooth(z,-4.3,6));
      this.depth=start*(palm*(free*roll-groove)-inside*pad*.663);
      this.pressure=start*web*(free*palm*(rise+1.21*roll)+back*dorsal+1.16*spreading*(1-blend)+
        inside*fold*.71+1.412*shaft);
    },
  };
}

// Matching CPU and GPU flexion fractions. Use all four MCP joints on
// the palm, so a change in the nearest digit does not score the web.
export function flexLoad(flex:Vector3[],hand:number) {
  let sum=0;
  for(let k=hand*5+1;k<=hand*5+4;k++) {
    const v=flex[k]!;
    sum+=.681*v.x+.26*v.y+.059*v.z;
  }
  return (.25*sum)**.85;
}

export function jointLoad(t:number,v:Vector3,blend:number,load:number) {
  const a=bell(t/.39),b=bell((t-1)/.289),c=bell((t-2)/.294);
  const flex=(a*v.x+b*v.y+c*v.z)/Math.max(1.e-9,a+b+c);
  return load+(flex-load)*smooth(blend,.21,.898);
}

export const palmFlexShader=`
  int handStart=position.x>0. ? 0 : 5;
  vec3 curlSum=fingerFlex[handStart+1]+fingerFlex[handStart+2]+
    fingerFlex[handStart+3]+fingerFlex[handStart+4];
  float closing=pow(.25*dot(curlSum,vec3(.681,.26,.059)),.85);
  float flexGain=mix(closing,dot(curled,arc)/max(1.e-9,dot(arc,vec3(1.))),
    smoothstep(.21,.898,volar.y));
`;

const formula=(row:readonly number[],u:string)=>"dot(vec3("+row.join(",")+"),vec3(1.,"+u+","+u+"*"+u+"))";
const cuts=flexionLines.map(row=>"vec3("+row.map(x=>x.toFixed(6)).join(",")+")");
export const palmCreases=`
    float thenar=y-(`+formula(thenar,"u")+`);
    float distal=u-(`+formula(distal,"y")+`);
    float proximal=u-(`+formula(proximal,"y")+`);
    float creases=palmarLine(thenar+shift,1.04)*hill((u-51.)/34.);
    creases+=palmarLine(distal+shift,.88)*smoothstep(-24.,2.,y)*hill((y-18.)/36.);
    creases+=palmarLine(proximal+shift,.91)*hill((y+12.)/36.);
    creases+=.49*palmarLine(thenar+shift+5.1,.68)*hill((u-48.)/19.);
`;
export const digitalCreases=`
    float digit=mod(floor(finger.w+.5),5.);
    vec3 foldsAt=digit<.5 ? `+cuts[0]+` : digit<1.5 ? `+cuts[1]+` : digit<2.5 ?
      `+cuts[2]+` : digit<3.5 ? `+cuts[3]+` : `+cuts[4]+`;
    float curved=coord-.051*width*width+.011*shift;
    float folds=palmarLine(curved-foldsAt.x,.042)+palmarLine(curved-foldsAt.y,.034)+
      .79*palmarLine(curved-foldsAt.z,.045)+.35*palmarLine(curved-foldsAt.z-.106,.031);
`;
