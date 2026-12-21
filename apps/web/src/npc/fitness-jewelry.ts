import * as T from "three";

// Conductor reflectance is linear. Start with the silver, gold, and
// copper swatches from https://google.github.io/filament/main/materials.html
// and tint the alloys. A scratch changes the lobe rather than the pigment.
const reflectance=[
  [.97,.96,.91],[1,.766,.336],[.95,.593,.452],[.76,.747,.733],
  [.408,.432,.467],[.082,.085,.098],[.955,.638,.538],[.86,.61,.23],
  [.305,.261,.216],[.554,.596,.637],
];
export function metal(id:number,finish=0) {
  const [r,g,b]=reflectance[id]??reflectance[0]!;
  const roughness=([.154,.295,.209,.448][finish]??.18)+(id===8 ? .106 : 0);
  const m=new T.MeshStandardMaterial({color:new T.Color(r!,g!,b!),metalness:.96,roughness});
  if(finish!==1 && finish!==2) return m;
  m.customProgramCacheKey=()=>"worked-metal-"+finish;
  m.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec2 metalUV;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nmetalUV=uv;");
    shader.fragmentShader="varying vec2 metalUV;\n"+shader.fragmentShader.replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      vec2 grain=metalUV*6.2831853;
      float tool=${finish===1 ?
        "sin(53.*grain.y+.22*sin(9.*grain.x))+.37*sin(103.*grain.y-1.3*grain.x)" :
        "sin(11.*grain.x+1.1*cos(5.*grain.y))*cos(4.*grain.y+.52*sin(14.*grain.x))+.53*sin(15.*grain.x-7.*grain.y)"};
      vec2 slope=vec2(dFdx(tool),dFdy(tool));
      vec2 span=fwidth(metalUV);
      float resolve=1.-smoothstep(.36,.88,dot(span,vec2(${finish===1 ? "4.,81." : "24.,9."})));
      vec3 nick=vec3(slope*resolve*${finish===1 ? ".058" : ".161"},0.);
      normal=normalize(normal-nick+dot(normal,nick)*normal);
      roughnessFactor=clamp(roughnessFactor+.052*tool*resolve,.09,.65);
    `);
  };
  return m;
}

const jewels=[0xe8f2ff,0x008753,0x143dbe,0xb50835,0x7733ae,0xd68a12,
  0xf7aeae,0x181820,0x1fa69e,0x99d6c4,0xf5e7d6];
export function gem(id:number) {
  const color=new T.Color(jewels[id]??jewels[0]!);
  const pearl=id===10,opal=id===9;
  const m=new T.MeshPhysicalMaterial({
    color,ior:[2.33,1.58,1.77,1.77,1.55,1.55,1.55,1.54,1.62,1.45,1.54][id]??1.54,
    roughness:pearl ? .309 : id===8 ? .38 : opal ? .222 : .106,
    clearcoat:id>=7 ? .32 : .14,clearcoatRoughness:pearl ? .205 : .094,
    iridescence:pearl ? .18 : opal ? .38 : 0,
  });
  if(id>=7) return m;
  // A small mounted stone receives light from the environment through
  // the crown. Approximate the return from the pavilion in a single
  // opaque pass so several close rows don't require transmission buffers.
  m.customProgramCacheKey=()=>"jewel-crown";
  m.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec2 crownUV;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\ncrownUV=uv*2.-1.;");
    shader.fragmentShader="varying vec2 crownUV;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
      #ifdef USE_ENVMAP
        vec3 sight=normalize(vViewPosition);
        vec3 ray=refract(-sight,normal,1./material.ior);
        vec2 plane=crownUV+.22*(ray+normal).xy;
        float arc=floor(atan(plane.y,plane.x+1.e-6)*2.54648+.5);
        vec2 wedge=vec2(cos(.392699*arc),sin(.392699*arc));
        float footprint=max(length(dFdx(crownUV)),length(dFdy(crownUV)));
        float resolve=1.-smoothstep(.06,.55,footprint);
        float slope=(.32+.19*mod(arc,2.))*resolve;
        vec3 panel=normalize(normal+vec3(wedge*slope,0.));
        vec3 returnLight=getIBLRadiance(-ray,panel,.09+.19*(1.-resolve));
        float path=.42+.54*clamp(length(plane),0.,1.);
        vec3 absorb=pow(max(vec3(.016),diffuseColor.rgb),vec3(path));
        outgoingLight+=.69*absorb*returnLight-.66*totalDiffuse;
      #endif
      #include <opaque_fragment>
    `);
  };
  return m;
}

// The girdle lies in XZ, +Y points toward the table. Unit radius
// lets a bezel, prong setting, or fine chain use the same stone.
// Round: table, eight stars, eight bezels, sixteen upper halves,
// eight mains and sixteen lower halves. The girdle adds a narrow rim.
export function cutStone(cut=0):T.BufferGeometry {
  if(cut===5) return new T.SphereGeometry(1,24,16).scale(1,.665,1).translate(0,-.195,0);
  const positions:number[]=[],normals:number[]=[],uv:number[]=[],indices:number[]=[];
  const n=new T.Vector3(),edge=new T.Vector3();
  function facet(...points:T.Vector3[]) {
    const [a,b,c]=points;
    n.subVectors(b!,a!).cross(edge.subVectors(c!,a!)).normalize();
    if(n.dot(a!)<0) {n.negate();points.reverse();}
    const offset=positions.length/3;
    for(const p of points) {
      positions.push(p.x,p.y,p.z);
      normals.push(n.x,n.y,n.z);
      uv.push(.5+.5*p.x,.5+.5*p.z);
    }
    for(let i=2;i<points.length;i++) indices.push(offset,offset+i-1,offset+i);
  }
  function point(i:number,r:number,y:number) {
    const theta=Math.PI*i/8;
    let x=Math.cos(theta),z=Math.sin(theta);
    if(cut===1) {
      const s=(x**4+z**4)**(-.25);
      x*=s;
      z*=s;
    }
    if(cut===2) x*=.73;
    if(cut===4) {x*=.758*(1-.38*z);z=.83*z+.17*z*z;}
    return new T.Vector3(x*r,y,z*r);
  }
  const tip=new T.Vector3(0,-.86,0);
  if(cut===3) {
    const corners=[[1,.72],[.68,1],[-.68,1],[-1,.72],[-1,-.72],[-.68,-1],[.68,-1],[1,-.72]];
    let above:T.Vector3[]=[];
    for(const [r,y] of [[.64,.47],[.79,.334],[.91,.187],[1,.039],[1,-.038],[.82,-.25],[.58,-.468],[.29,-.68]] as const) {
      const row=corners.map(([x,z])=>new T.Vector3(.733*x!*r,y,z!*r));
      if(above.length) for(let i=0;i<8;i++) {
        const j=(i+1)%8;
        facet(above[i]!,above[j]!,row[j]!,row[i]!);
      } else facet(...row);
      above=row;
    }
    above.forEach((v,i)=>facet(tip,v,above[(i+1)%8]!));
  } else {
    const table=(i:number)=>point(2*i,.565,.47);
    const top=(i:number)=>point(i,1,.04),bottom=(i:number)=>point(i,1,-.04);
    const star=(i:number)=>point(2*i+1,.8,.298);
    const lower=(i:number)=>point(2*i+1,.32,-.618);
    facet(...Array.from({length:8},(_,i)=>table(i)));
    for(let i=0;i<8;i++) {
      const j=2*i;
      facet(table(i),table(i+1),star(i));
      facet(table(i),star(i-1),top(j),star(i));
      facet(tip,lower(i-1),bottom(j),lower(i));
      for(const k of [j,j+1]) {
        facet(star(i),top(k),top(k+1));
        facet(lower(i),bottom(k),bottom(k+1));
        facet(top(k),top(k+1),bottom(k+1),bottom(k));
      }
    }
  }
  const shape=new T.BufferGeometry().setIndex(indices);
  shape.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  shape.setAttribute("normal",new T.Float32BufferAttribute(normals,3));
  shape.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  return shape;
}
