import * as T from "three";
import { shoeDyes } from "./fitness-sole-light";
import { softShadow } from "./fitness-light";
import { shoeOpenings, shoePanels, soleSeams } from "./fitness-foot-opening";

export function registerShoe(g:T.BufferGeometry) {
  const panel=shoePanels(g);
  g.setAttribute("shoePiece",new T.BufferAttribute(panel,1));
  return panel;
}

// Cross sections in mm. The return on the inside of the opening seals
// the line of sight through the boot shaft or the open toes of a flat.
type Row=[inset:number,height:number,light:number];
const cuff:Row[]=[
  [-.06,-2.6,.96],[-.57,-1.46,.97],[-.48,-.15,1.04],[.31,.91,1.09],
  [1.25,1.12,1.04],[2.71,.93,.95],[4.4,.41,.86],[6.5,-.76,.72],
  [10.4,-1.78,.67],[12.8,-4.1,.58],[13.1,-9,.46],
];
const leather:Row[]=[
  [-.01,-.95,.81],[-.61,-.51,.87],[-.65,.12,.9],[-.13,.78,1.12],
  [.79,1.17,1.16],[1.64,1.03,1.03],[2.13,.44,.86],[2.7,-.74,.63],
  [3.65,-2.46,.59],[6.6,-4.83,.52],[12.5,-7.5,.43],[17.3,-13.3,.36],
];
const padded:Row[]=[
  [2.1,-7.41,.56],[-1.13,-6.11,.72],[-2.38,-4.41,.91],[-2.82,-2.73,.97],
  [-2.92,-1.21,1.06],[-2.69,-.77,.91],[-2.96,-.34,1.04],[-2.84,.96,1.08],
  [-2.02,2.43,1.12],[-.32,3.82,1.12],[2.92,4.24,1.09],[5.11,3.48,.91],
  [7.81,1.04,.67],[8.46,-2.79,.46],[10.49,-7.54,.34],[12.64,-12.7,.29],
];

const welt:Row[]=[
  [4.6,.72,.52],[2.5,.69,.61],[.21,.58,.75],[-1.02,.92,.75],[-1.59,1.56,.82],
  [-1.63,2.92,.91],[-1.05,3.72,.99],[.01,3.84,1.09],[1.57,3.61,.91],
  [3.4,2.72,.62],[5.2,1.86,.49],
];

const bootEdge:Row[]=[
  [5.,-1.9,.46],[1.,-1.62,.66],[-.47,-1.35,.71],[-.63,-.78,.78],
  [-.56,-.21,.75],[.06,.21,.59],[1.4,.61,.47],...welt.slice(2),
];

// Athletic shoes have a shaped foam wall between the rubber
// contacting the floor and the knitted upper. Each row is an inset
// in mm, a fraction of the stack height, and a shade multiplier.
const foam:Row[]=[
  [5.7,.09,.54],[1.61,.008,.72],[-.04,0,.88],[-1.32,.039,.92],
  [-1.65,.087,.83],[-1.54,.138,.77],[-.91,.17,.64],[-1.12,.194,.91],
  [-1.76,.232,.91],[-2.19,.321,1.05],[-2.22,.39,1.08],[-2.04,.456,.91],
  [-1.73,.503,.81],[-1.94,.546,1.07],[-2.14,.612,1.01],[-2.11,.71,.94],
  [-1.77,.826,.95],[-1.14,.936,1.04],[-.43,.982,1.12],[.47,1,1.04],
  [2.15,1,.83],[2.94,.965,.74],[5.8,.929,.71],[10,.86,.62],[18,.76,.46],
];

// The bevel of the sole can overhang the seam in the texture atlas.
// Follow that bevel so the band wraps the toe cap as well as the heel.
function bevel(g:T.BufferGeometry,line:T.Vector3[],wall=false) {
  const p=g.getAttribute("position");
  const strips=new Map<number,number[]>(),n=line.length;
  const cell=(z:number)=>Math.floor(z/.014);
  for(let i=0;i<p.count;i++) {
    if(p.getY(i)>.045 || p.getX(i)*line[0]!.x<0) continue;
    const c=cell(p.getZ(i));
    if(!strips.has(c)) strips.set(c,[]);
    strips.get(c)!.push(i);
  }
  const dir=new T.Vector3();
  const width=line.map((a,i)=>{
    dir.subVectors(line[(i+1)%n]!,line[(i+n-1)%n]!);
    dir.y=0;
    dir.normalize();
    let outer=0;
    const start=cell(a.z);
    for(let k=start-2;k<=start+2;k++) {
      const ids=strips.get(k);
      if(!ids) continue;
      for(const v of ids) {
        const h=p.getY(v)-a.y;
        if(h<-.005 || h>(wall ? .018 : .008)) continue;
        const x=p.getX(v)-a.x,z=p.getZ(v)-a.z;
        const along=Math.abs(x*dir.x+z*dir.z);
        if(along>.0086) continue;
        const reach=x*dir.z-z*dir.x;
        if(reach>.0175) continue;
        outer=Math.max(outer,reach-.22*along-(wall ? .034 : .098)*Math.abs(h));
      }
    }
    return outer;
  });
  return width.map((w,i)=>.58*w+.21*(width[(i+1)%n]!+width[(i+n-1)%n]!));
}

// Uneven edge spacing can make the welt follow each bump of the
// underlying bevel, especially under a pointed toe. Lay the binding
// on a centreline sampled at a constant pitch before rounding it.
function binding(line:T.Vector3[],width:number[]) {
  const n=line.length;
  const outer=line.map((p,i)=>{
    const dir=line[(i+1)%n]!.clone().sub(line[(i+n-1)%n]!).setY(0).normalize();
    return p.clone().addScaledVector(dir.set(dir.z,0,-dir.x),width[i]!);
  });
  const arc=new Float64Array(n+1);
  for(let i=0;i<n;i++) arc[i+1]=arc[i]!+outer[i]!.distanceTo(outer[(i+1)%n]!);
  const count=Math.ceil(arc[n]!/.0038);
  let j=0;
  const points=Array.from({length:count},(_,i)=>{
    const d=arc[n]!*i/count;
    while(arc[j+1]!<d) j++;
    return outer[j]!.clone().lerp(outer[(j+1)%n]!,(d-arc[j]!)/Math.max(1.e-6,arc[j+1]!-arc[j]!));
  });
  return points.map((p,i)=>{
    const q=p.clone().multiplyScalar(.226);
    for(const sign of [-1,1]) {
      q.addScaledVector(points[(i+sign+count)%count]!,.194);
      q.addScaledVector(points[(i+2*sign+count)%count]!,.121);
      q.addScaledVector(points[(i+3*sign+count)%count]!,.055);
      q.addScaledVector(points[(i+4*sign+count)%count]!,.017);
    }
    return q;
  });
}

// Distance to the binding in the unbent sole. Store eighths of a
// millimetre so a recessed stitch channel stays on the same path
// through heel strike, rolling contact and toe-off.
function traceSole(g:T.BufferGeometry,line:T.Vector3[],depth:Uint8Array) {
  const p=g.getAttribute("position"),pieces=g.getAttribute("shoePiece");
  const rim=line.map((a,i)=>{
    const b=line[(i+1)%line.length]!,dx=b.x-a.x,dz=b.z-a.z;
    return {x:a.x,z:a.z,dx,dz,low:Math.min(a.z,b.z)-.032,high:Math.max(a.z,b.z)+.032,
      inv:1/Math.max(1.e-12,dx*dx+dz*dz)};
  });
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i);
    if(pieces.getX(i)!==2 || x*line[0]!.x<0) continue;
    let nearest=.032**2;
    for(const edge of rim) {
      if(z<edge.low || z>edge.high) continue;
      const u=x-edge.x,v=z-edge.z;
      const t=Math.max(0,Math.min(1,(u*edge.dx+v*edge.dz)*edge.inv));
      const a=u-edge.dx*t,b=v-edge.dz*t;
      nearest=Math.min(nearest,a*a+b*b);
    }
    depth[i]=Math.min(255,Math.round(8.e3*Math.sqrt(nearest)));
  }
}

// On a running shoe the free edge of the lining lies down inside
// the heel cup. Follow the crown of the rolled upper, rather than
// extruding that hidden edge through the sock.
function rolledRim(g:T.BufferGeometry,line:T.Vector3[]) {
  const p=g.getAttribute("position"),panel=shoePanels(g);
  const dir=new T.Vector3(),n=line.length;
  const rim=line.map((a,i)=>{
    dir.subVectors(line[(i+1)%n]!,line[(i+n-1)%n]!);
    dir.y=0;
    dir.normalize();
    let peak=0,elevation=0,out=0;
    for(let v=0;v<p.count;v++) {
      if(panel[v] || p.getY(v)<a.y+.009 || p.getX(v)*a.x<0) continue;
      const x=p.getX(v)-a.x,z=p.getZ(v)-a.z;
      const along=Math.abs(x*dir.x+z*dir.z),reach=x*dir.z-z*dir.x;
      if(along>.007 || Math.abs(reach)>.012) continue;
      const h=p.getY(v)-a.y;
      const score=h-.73*along-.29*Math.abs(reach-.004);
      if(score<=peak) continue;
      peak=score;
      elevation=h;
      out=T.MathUtils.clamp(reach,-.006,.01);
    }
    return new T.Vector3(a.x+dir.z*out,a.y+elevation-.00156,a.z-dir.x*out);
  });
  return rim.map((v,i)=>v.clone().multiplyScalar(.38)
    .addScaledVector(rim[(i+1)%n]!,.23).addScaledVector(rim[(i+n-1)%n]!,.23)
    .addScaledVector(rim[(i+2)%n]!,.08).addScaledVector(rim[(i+n-2)%n]!,.08));
}

export function shoeTrim(g:T.BufferGeometry,id:number) {
  const points:number[]=[],colors:number[]=[],flags:number[]=[],faces:number[]=[];
  const rings=shoeOpenings(g),soles=soleSeams(g);
  const depth=new Uint8Array(g.getAttribute("position").count);
  g.setAttribute("treadDepth",new T.BufferAttribute(depth,1));
  const boot=id===4,flat=id===5;
  const shoe=[0x837f75,0x35476c,0x231e1d,0x70432d,0x473222,0x363433][id]!;
  const tangent=new T.Vector3(),v=new T.Vector3();
  for(const band of [...rings,...soles]) {
    const {center}=band;
    const rand=soles.includes(band);
    const sock=!boot && !flat && center.y>.124;
    if(!rand && !sock && !boot && !flat && center.y<.055) continue;
    const sports=rand && id<2;
    const collar=!rand && !sock && id<2;
    const polish=rand && !sports && !flat;
    const offset=rand ? bevel(g,band.points,sports || boot) : undefined;
    const line=collar ? rolledRim(g,band.points) : polish ? binding(band.points,offset!) : band.points;
    if(rand && !sports) traceSole(g,line,depth);
    const section=sports ? foam : rand ? boot ? bootEdge : welt : sock ? cuff : boot || flat || id>=2 ? leather : padded;
    const base=points.length/3,n=line.length,m=section.length;
    const rim=[0x777574,0xb9b4a3,0x211e1b,0x4a2b1b,0x543a21,0x262422][id]!;
    const color=new T.Color(sports ? id===0 ? 0xd5d2c9 : 0xddd8c7 : rand ? rim : sock ? [0xbebbb6,0xa6adb5,0x363231,0x513b35][id]! : shoe);
    const bump=polish ? undefined : offset;
    let run=0;
    for(let j=0;j<=n;j++) {
      const a=line[j%n]!,b=line[(j+n-1)%n]!,c=line[(j+1)%n]!;
      if(j) run+=a.distanceTo(b);
      tangent.subVectors(c,b);
      tangent.y=0;
      tangent.normalize();
      const dx=-tangent.z,dz=tangent.x;
      const length=Math.hypot(center.x-a.x,center.z-a.z);
      const shift=rand ? boot ? 1.34 : flat ? .69 : id>=2 ? 1.05 : 1.16 : boot ? 1.26 : 1;
      const stack=(id===0 ? .0242 : .0203)-.0077*T.MathUtils.smoothstep(a.z,.022,.144)
        -.0024*T.MathUtils.smoothstep(a.z,.163,.21);
      const tongue=collar ? T.MathUtils.smoothstep(a.z,.054,.079)*
        (1-T.MathUtils.smoothstep(Math.abs(Math.abs(a.x)-.191),.017,.036)) : 0;
      for(let k=0;k<m;k++) {
        const [inset,y,shade]=section[k]!;
        const wall=sports ? T.MathUtils.smoothstep(y,.06,.52) : 1;
        const padding=tongue*T.MathUtils.smoothstep(k,0,9);
        const r=.0041*padding+.001*inset*(sports ? 1 : shift)-(bump?.[j%n]??0)*(.26+.74*wall)*
          (1-T.MathUtils.smoothstep(inset,.15,sports ? 13 : 4.5));
        // Blend from the contact normal to a ray towards the centre
        // as the fold disappears under the leg. A long normal alone
        // can intersect the adjacent seam on the inside of a heel.
        const blend=T.MathUtils.smoothstep(r,.003,.012);
        const xIn=T.MathUtils.lerp(dx,(center.x-a.x)/length,blend);
        const zIn=T.MathUtils.lerp(dz,(center.z-a.z)/length,blend);
        const rise=sports ? stack*y-.00215 : .001*y*(rand ? shift : 1)+.0085*padding;
        v.set(a.x+r*xIn,a.y+rise,a.z+r*zIn);
        points.push(v.x,v.y,v.z);
        const shadeAtEdge=shade*(sock ? 1-.39*T.MathUtils.smoothstep(inset,.9,4.9) :
          collar ? .92-.37*T.MathUtils.smoothstep(inset,1,6) : 1);
        colors.push(color.r*shadeAtEdge,color.g*shadeAtEdge,color.b*shadeAtEdge);
        flags.push(run,rand ? y : collar ? k/(m-1) : inset,rand ? 2 : sock ? 1 : 0,sports ? id+1 : collar ? -1 : 0);
        if(k && j) {
          const h=base+j*m+k;
          faces.push(h-m-1,h-m,h-1,h-m,h,h-1);
        }
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute("seam",new T.Float32BufferAttribute(flags,4));
  geometry.setIndex(faces);
  return geometry;
}

export function trimMaterial(paint=shoeDyes()) {
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,side:T.DoubleSide});
  m.customProgramCacheKey=()=>"fitness-shoe-trim";
  m.onBeforeCompile=shader=>{
    softShadow(shader);
    paint.shader(shader);
    shader.vertexShader="attribute vec4 seam; varying vec4 piping;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\npiping=seam;");
    shader.fragmentShader="varying vec4 piping;\n"+shader.fragmentShader
      .replace("#include <color_fragment>",`
        #include <color_fragment>
        float arc=1000.*piping.x,across=piping.y;
        float knit=1.-step(.25,abs(piping.z-1.));
        if(knit<.5) diffuseColor.rgb=shoeTint(diffuseColor.rgb,piping.z>1.5 ? soleTint : upperTint);
        float welt=step(1.5,piping.z);
        float resolve=1.-smoothstep(.65,2.96,fwidth(arc));
        float fibre=cos(arc*3.05+.3*sin(1.6*across));
        float stitch=(1.-smoothstep(.235,.426,abs(across-1.-1.6*welt)))*
          (1.-smoothstep(.25,.43,abs(fract(arc*.31)-.5)));
        float foamHeight=0.;
        if(piping.w>.5) {
          // Pressed wall texture, shallow mould split, and inset tread.
          float court=piping.w-1.;
          float axis=arc+.38*cos(across*8.)+1.28*sin(arc*.21);
          float traction=1.-smoothstep(.165,.187,across);
          float low=1.-smoothstep(.23,.445,across);
          float vent=abs(fract(axis*.096)-.5);
          float gap=low*(1.-smoothstep(.041,.089,vent));
          float wave=.51*sin(arc*1.39+1.56*sin(across*4.))
            +.35*cos(arc*3.01+across*23.78)+.14*sin(across*76.5);
          float trim=1.-smoothstep(.008,.028,abs(across-.496));
          vec3 sole=mix(vec3(.037,.031,.028),vec3(.069,.042,.027),court);
          vec3 ink=mix(vec3(.16,.18,.168),vec3(.079,.142,.211),court);
          diffuseColor.rgb=mix(diffuseColor.rgb,sole,traction);
          diffuseColor.rgb=mix(diffuseColor.rgb,ink,.61*trim);
          diffuseColor.rgb*=1.-.386*gap+.041*resolve*wave;
          foamHeight=.000089*resolve*wave-.000692*gap-.000216*trim;
        } else if(piping.w<-.5) {
          float nap=cos(arc*3.14+.35*sin(across*151.))*sin(across*126.);
          float hem=(1.-smoothstep(.014,.041,abs(across-.318)))*
            (1.-smoothstep(.21,.36,abs(fract(arc*.361)-.5)));
          diffuseColor.rgb*=1.+resolve*(.137*nap+.76*hem);
          foamHeight=resolve*(.000116*nap+.000152*hem);
        } else {
          diffuseColor.rgb*=1.+resolve*(knit*(.089*fibre+.035*sin(arc*7.6))
            +(1.-knit)*(.045*sin(arc*.93+across)+(1.04+1.17*welt)*stitch));
        }
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=piping.w<-.5 ? .89 : mix(.51,.88,knit)+.13*welt;
      `).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        vec3 along=dFdx(-vViewPosition),acrossView=dFdy(-vViewPosition);
        vec3 u=cross(acrossView,normal),v=cross(normal,along);
        float area=dot(along,u);
        vec3 slope=sign(area)*(u*dFdx(foamHeight)+v*dFdy(foamHeight));
        normal=normalize(normal-slope/max(abs(area),1.e-10+1.94*length(slope)));
      `);
  };
  return m;
}
