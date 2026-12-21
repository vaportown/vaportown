import { ImageBitmapLoader, Texture, TextureLoader, type Material, type Mesh, type MeshStandardMaterial, type Object3D, type WebGLRenderer } from "three";

// These atlases are addressed from row zero and include unassociated
// channels (normal, roughness, coverage) even in the transparent pixels.
export async function loadTexture(url:string) {
  if(typeof createImageBitmap==="function") {
    const loader=new ImageBitmapLoader();
    loader.setOptions({premultiplyAlpha:"none",colorSpaceConversion:"none"});
    const map=new Texture(await loader.loadAsync(url));
    map.flipY=false;
    map.needsUpdate=true;
    return map;
  }
  const map=await new TextureLoader().loadAsync(url);
  map.flipY=false;
  return map;
}

// Upload each atlas before its first draw. Interleaving large
// texSubImage2D calls with draws can block until earlier meshes finish.
export function preload(renderer:WebGLRenderer,maps:(Texture|null|undefined)[]) {
  const ready=new WeakSet<Texture>();
  function upload(map?:Texture|null) {
    if(!map || ready.has(map) || map.isRenderTargetTexture || !map.image) return;
    renderer.initTexture(map);
    ready.add(map);
  }
  maps.forEach(upload);
  function surface(m:Material) {
    const material=m as MeshStandardMaterial;
    upload(material.map);
    upload(material.normalMap);
    upload(material.roughnessMap);
  }
  return (node:Object3D)=>{
    const mesh=node as Mesh;
    if(!mesh.isMesh) return;
    if(Array.isArray(mesh.material)) mesh.material.forEach(surface);
    else surface(mesh.material);
  };
}
