import * as T from "three";

// Each actor has a fitted position buffer and independent weights. The
// expression and bend deltas are measured once on the neutral template.
// Three normally allocates and uploads a new array texture for every
// geometry. Keep one copy per distinct set, including normal deltas.
function pack(g:T.BufferGeometry,limit:number) {
  const {position,normal}=g.morphAttributes;
  const vertices=g.getAttribute("position").count;
  if(!g.morphTargetsRelative || !position?.length || normal?.length!==position.length ||
     g.morphAttributes.color || [...position,...normal].some(a=>a.count!==vertices || a.itemSize!==3)) return;
  const height=Math.ceil(2*vertices/limit),width=Math.ceil(2*vertices/height);
  if(!vertices || height>limit) return;
  const size=new T.Vector2(width,height);
  const data=new Float32Array(4*width*height*position.length);
  const texture=new T.DataArrayTexture(data,width,height,position.length);
  texture.type=T.FloatType;
  texture.needsUpdate=true;
  for(let j=0;j<position.length;j++) {
    let k=4*j*width*height;
    const p=position[j]!,n=normal[j]!;
    for(let i=0;i<vertices;i++) {
      data[k]=p.getX(i);data[k+1]=p.getY(i);data[k+2]=p.getZ(i);
      data[k+4]=n.getX(i);data[k+5]=n.getY(i);data[k+6]=n.getZ(i);
      k+=8;
    }
  }
  function same(a:T.BufferAttribute|T.InterleavedBufferAttribute,b:T.BufferAttribute|T.InterleavedBufferAttribute) {
    if(a===b) return true;
    if("isInterleavedBufferAttribute" in a || "isInterleavedBufferAttribute" in b ||
       a.count!==b.count || a.itemSize!==b.itemSize || a.normalized!==b.normalized) return false;
    const src=a.array,dst=b.array;
    for(let i=0;i<src.length;i++) if(src[i]!==dst[i]) return false;
    return true;
  }
  const matches=(other:T.BufferGeometry)=>{
    const m=other.morphAttributes;
    return other.morphTargetsRelative && !m.color && position.length===m.position?.length && normal.length===m.normal?.length &&
      position.every((p,i)=>same(p,m.position![i]!) && same(normal[i]!,m.normal![i]!));
  };
  return {texture,size,matches,count:position.length};
}

function bind(slot:T.Object3D,mesh:T.SkinnedMesh,atlas:NonNullable<ReturnType<typeof pack>>) {
  const variants=new Map<T.Material,T.Material>();
  const weights=mesh.morphTargetInfluences!;
  function variant(source:T.Material) {
    let material=variants.get(source);
    if(!material) {
      material=source.clone();
      material.defines={...source.defines,USE_MORPHTARGETS:"",USE_MORPHNORMALS:"",
        MORPHTARGETS_COUNT:atlas.count,MORPHTARGETS_TEXTURE_STRIDE:2};
      material.customProgramCacheKey=()=>"shared-"+source.customProgramCacheKey();
      material.onBeforeRender=source.onBeforeRender;
      material.onBeforeCompile=(shader,renderer)=>{
        source.onBeforeCompile(shader,renderer);
        Object.assign(shader.uniforms,{
          morphTargetsTexture:{value:atlas.texture},morphTargetsTextureSize:{value:atlas.size},
          morphTargetBaseInfluence:{value:1},morphTargetInfluences:{value:weights},
        });
      };
      if((source as T.MeshStandardMaterial).isMeshStandardMaterial)
        (material as T.MeshStandardMaterial).color=(source as T.MeshStandardMaterial).color;
      variants.set(source,material);
    }
    return material;
  }
  // Only the draw uses the packed representation. Keep the original
  // attributes on the collision and expression meshes for CPU sampling.
  const g=mesh.geometry,targets=g.morphAttributes,empty=new T.BufferGeometry().morphAttributes;
  let original=mesh.material,depth=mesh.customDepthMaterial;
  return {
    get visible(){return slot.visible && mesh.visible;},
    enter() {
      original=mesh.material;
      depth=mesh.customDepthMaterial;
      g.morphAttributes=empty;
      mesh.material=Array.isArray(original) ? original.map(variant) : variant(original);
      if(depth) mesh.customDepthMaterial=variant(depth);
    },
    exit() {
      mesh.material=original;
      mesh.customDepthMaterial=depth;
      g.morphAttributes=targets;
    },
  };
}

export function sharedMorphs(renderer:{capabilities:{maxTextureSize:number};initTexture(t:T.DataArrayTexture):void}) {
  const sets:NonNullable<ReturnType<typeof pack>>[]=[];
  const bindings:ReturnType<typeof bind>[]=[];
  return {
    add(slot:T.Object3D,mesh:T.SkinnedMesh) {
      let atlas=sets.find(a=>a.matches(mesh.geometry));
      if(!atlas) {
        atlas=pack(mesh.geometry,renderer.capabilities.maxTextureSize);
        if(!atlas) return;
        renderer.initTexture(atlas.texture);
        sets.push(atlas);
      }
      bindings.push(bind(slot,mesh,atlas));
    },
    draw<T>(render:()=>T) {
      const visible=bindings.filter(b=>b.visible);
      let entered=0;
      try {
        while(entered<visible.length) visible[entered++]!.enter();
        return render();
      } finally {
        while(entered) visible[--entered]!.exit();
      }
    },
  };
}
