import * as T from "three";
import { pierced, piercingAt } from "./fitness-jewelry-presets";
import { ornaments } from "./fitness-piercing-forms";
import { swing } from "./fitness-jewelry-swing";
import type { RigPath } from "./fitness-inertia";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import type { Impact } from "./fitness-impact";
import type { Profile } from "./roster";

type Site=ReturnType<typeof ornaments>["sites"][number];
type Anchor={a:number;b:number;c:number;weights:T.Vector3;offset:T.Matrix4;axes:T.Matrix4};
const surfaces=new WeakMap<T.BufferGeometry,Map<string,Anchor>>();
const up=new T.Vector3(0,1,0),down=new T.Vector3(0,-1,0);

// Use the same material point on the coarse and portrait meshes.
// The atlas includes the rear of the pinna, the nostril, and the lip.
// A ray from the camera could hit the opposite rim when the head turns.
function mount(g:T.BufferGeometry,site:Site):Anchor {
  const p=g.getAttribute("headRest"),ix=g.index!;
  const {point,outward}=site;
  const q=new T.Vector3(),normal=q.clone(),u=q.clone(),t=q.clone();
  const tri=new T.Triangle(),w=new T.Vector3();
  const offset=new T.Matrix4(),axes=new T.Matrix4();
  let maps=surfaces.get(g);
  if(!maps) surfaces.set(g,maps=new Map());
  const found=maps.get(site.root.name);
  if(found) return found;
  let best=Infinity,hit:Anchor|undefined;
  for(let k=0;k<ix.count;k+=3) {
    const a=ix.getX(k);
    if(Math.abs(p.getY(a)-point.y)>.03 || Math.abs(p.getX(a)-point.x)>.03 ||
       Math.abs(p.getZ(a)-point.z)>.03) continue;
    const b=ix.getX(k+1),c=ix.getX(k+2);
    tri.a.fromBufferAttribute(p,a);
    tri.b.fromBufferAttribute(p,b);
    tri.c.fromBufferAttribute(p,c);
    tri.getNormal(normal);
    const facing=normal.dot(outward);
    if(facing<.027 || tri.getArea()<1.e-10) continue;
    const score=tri.closestPointToPoint(point,q).distanceToSquared(point)+.000003*(1-facing)**2;
    if(score>=best || !tri.getBarycoord(q,w)) continue;
    // Keep the pin aligned with the surface through squints and smiles.
    // Express the desired direction in the material triangle's frame.
    u.subVectors(tri.b,tri.a).normalize();
    t.crossVectors(normal,u);
    offset.makeBasis(u,t,normal).transpose();
    normal.lerp(outward,.64).normalize();
    u.crossVectors(up,normal).normalize();
    t.crossVectors(normal,u);
    axes.makeBasis(u,t,normal);
    offset.multiply(axes);
    hit={a,b,c,weights:w,offset,axes};
    best=score;
  }
  if(!hit || best>.00013) throw Error("Missing face landmark for "+site.root.name);
  maps.set(site.root.name,hit);
  return hit;
}

export function piercings(skin:T.SkinnedMesh) {
  const state=new T.Group();
  state.name="Piercings";
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),u=a.clone(),t=a.clone(),n=a.clone(),point=a.clone();
  const force=a.clone(),direction=a.clone(),unit=new T.Vector3(.001,.001,.001);
  const frame=new T.Matrix4(),inverse=frame.clone();
  const skeleton=skin.skeleton;
  const head=skeleton.bones.findIndex(b=>b.name==="Head");
  let previous="",parts:ReturnType<typeof ornaments>|undefined;
  let pins:{site:Site;anchor:Anchor;weight?:ReturnType<typeof swing>}[]=[];
  let geometry:T.BufferGeometry|undefined;
  function clear() {
    state.removeFromParent();
    state.clear();
    parts?.dispose();
    previous="";
    parts=geometry=undefined;
    pins=[];
  }
  function fit(p:Profile) {
    if(p.surface || !pierced(p)) {
      if(parts) clear();
      return;
    }
    const {metal,gem,finish}=piercingAt(p);
    const key=[p.leftEar,p.rightEar,p.leftHelix,p.rightHelix,p.leftNose,p.rightNose,
      p.septum,p.leftBrow,p.rightBrow,p.piercingSize,metal,gem,finish].join("/");
    if(key===previous) return;
    clear();
    previous=key;
    parts=ornaments(p);
    pins=parts.sites.map(site=>{
      state.add(site.root);
      const anchor=mount(skin.geometry,site);
      if(!site.drop) return {site,anchor};
      return {site,anchor,weight:swing(site.length,"Head",site.point)};
    });
    geometry=skin.geometry;
    state.visible=false;
    skin.add(state);
  }
  function move(detail:T.SkinnedMesh|undefined,path:RigPath|undefined,phase:number,seconds:number,
      wind:number,events:readonly Impact[],transition?:TransitionTissue) {
    if(!parts) return;
    const surface=detail??skin;
    if(surface.geometry!==geometry) {
      geometry=surface.geometry;
      for(const p of pins) p.anchor=mount(geometry,p.site);
    }
    frame.multiplyMatrices(skeleton.bones[head]!.matrixWorld,skeleton.boneInverses[head]!);
    for(const {site,anchor,weight} of pins) {
      surface.getVertexPosition(anchor.a,a);
      surface.getVertexPosition(anchor.b,b);
      surface.getVertexPosition(anchor.c,c);
      const w=anchor.weights;
      point.copy(a).multiplyScalar(w.x).addScaledVector(b,w.y).addScaledVector(c,w.z);
      u.subVectors(b,a).normalize();
      n.crossVectors(u,t.subVectors(c,a)).normalize();
      t.crossVectors(n,u);
      const {root,drop}=site;
      root.matrix.makeBasis(u,t,n).multiply(anchor.offset).scale(unit).setPosition(point);
      root.matrixWorldNeedsUpdate=true;
      if(weight && drop) {
        weight(force,frame,path,phase,seconds,wind,events,transition);
        // The pin follows the lobe. A hanging piece can swing around
        // that pin, with the neck limiting the inward part of the arc.
        direction.copy(force).transformDirection(inverse.copy(anchor.axes).transpose());
        direction.z=Math.max(-.38,direction.z);
        direction.y=Math.min(-.43,direction.y);
        drop.quaternion.setFromUnitVectors(down,direction.normalize());
      }
    }
    state.visible=true;
  }
  return {fit,move,dispose:clear};
}
