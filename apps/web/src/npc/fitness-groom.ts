import { rootFibres } from "./fitness-roots";
import { hairMask } from "./fitness-body";
import * as T from "three";

export function portraitGroom(model:T.Object3D,skin:T.SkinnedMesh,hair:T.SkinnedMesh) {
  const head=model.getObjectByName("Head")!;
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.73,transparent:true,opacity:.57,depthWrite:false});
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",
      "outgoingLight-=totalSpecular*.56;\n#include <opaque_fragment>");
  };
  const strands=new T.Mesh(new T.BufferGeometry(),material);
  strands.name="Portrait hair";
  strands.visible=false;
  strands.applyMatrix4(head.matrixWorld.clone().invert());
  head.add(strands);
  let cut=0,hairLength=0;
  let length=0,shape="",built="";
  return {
    apply(crop:number,color:number,key:string,style:number,trim:number) {
      cut=style;
      hairLength=trim;
      material.opacity=style>=3 ? .91 : .76;
      material.depthWrite=true;
      length=crop;
      shape=key;
      material.color.setHex(color);
    },
    show(visible:boolean) {
      strands.visible=visible;
      if(!visible || built===shape) return;
      const source=length>0 ? skin.geometry : hair.geometry;
      const mesh=cut>=3 ? locks(source,cut,length,hairLength)
        : rootFibres(skin.geometry,hair.geometry,length,cut);
      strands.geometry.dispose();
      strands.geometry=mesh;
      built=shape;
    },
  };
}

// Root clusters by surface area rather than vertex count. The scalp has
// more triangles around the ears, which would otherwise receive most of
// the hair. Neighbouring ribbons share a guide and diverge at the tips.
export function locks(source:T.BufferGeometry,style:number,depth:number,length:number) {
  let seed=945;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const position=source.getAttribute("position"),ix=source.index!;
  const center=new T.Vector3(0,1.666,.049);
  const tri=new T.Triangle(),p=new T.Vector3(),normal=new T.Vector3();
  const along=new T.Vector3(),side=new T.Vector3(),v=new T.Vector3();
  const xyz:number[]=[],colors:number[]=[],faces:number[]=[];
  const count=style===3 ? 12 : 20;
  const wave=style===3;
  for(let i=0;i<ix.count;i+=3) {
    tri.a.fromBufferAttribute(position,ix.getX(i));
    if(tri.a.y<1.575) continue;
    tri.b.fromBufferAttribute(position,ix.getX(i+1));
    tri.c.fromBufferAttribute(position,ix.getX(i+2));
    const roots=Math.floor(tri.getArea()*30000+random());
    for(let j=0;j<roots;j++) {
      const a=Math.sqrt(random()),b=random();
      p.copy(tri.a).multiplyScalar(1-a).addScaledVector(tri.b,a*b).addScaledVector(tri.c,a*(1-b));
      if(!hairMask([p.x,p.y,p.z])) continue;
      normal.subVectors(p,center).normalize();
      const crown=T.MathUtils.smoothstep(p.y,1.656,1.754);
      const front=T.MathUtils.smoothstep(p.z,.075,.136);
      along.set(.57*crown+.21*Math.sin(p.x*83)+.16*(random()-.5),-.65+1.6*front,-.85).projectOnPlane(normal).normalize();
      side.crossVectors(normal,along).normalize();
      const span=(1-.19*length)*(.55+.45*crown)*(.74+.53*random());
      const radius=(wave ? .005 : style===4 ? .009 : .0045)*span;
      const phase=6.283*random(),turns=wave ? .73 : style===4 ? 1.46 : 2.54;
      const temple=1-.52*front*(1-crown);
      const height=(span*(wave ? .012 : .022)+depth)*temple;
      const value=.21+.54*random()**2;
      for(let strand=0;strand<4;strand++) {
        const width=strand===0 ? .00185 : .00026+.00082*random();
        const turn=phase+strand*.39;
        const hue=value*(.68+.55*random());
        for(let k=0;k<=count;k++) {
          const t=k/count,angle=turn+6.283*turns*t;
          const s=Math.sin(Math.PI*t);
          const lift=height*(.76*s+.18*t)+radius*Math.cos(angle)*s;
          v.copy(p).addScaledVector(normal,(.45+.55*crown)*depth+lift-.0034)
            .addScaledVector(along,t*span*(wave ? .059 : .029))
            .addScaledVector(side,s*radius*Math.sin(angle)+.00078*(strand-1.5));
          const first=xyz.length/3;
          for(const sign of [-1,1]) {
            const w=sign*width*(1-t*t)*(.14+.86*T.MathUtils.smoothstep(t,0,.26));
            xyz.push(v.x+side.x*w,v.y+side.y*w,v.z+side.z*w);
            colors.push(hue,hue,hue);
          }
          if(k) faces.push(first-2,first-1,first,first,first-1,first+1);
        }
      }
    }
  }
  const g=new T.BufferGeometry().setIndex(faces);
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}
