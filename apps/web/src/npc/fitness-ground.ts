import * as T from "three";

type Samples=ReadonlyArray<{v:T.Vector3}>;
const size=112,extent=.448;

// Near the horizon an orthographic floor narrows to a line. Put a soft
// penumbra on a vertical card behind the foot and project its center to
// the same pixel as the contact point. Fade it out on either side of
// level. The sole imprint stays on the floor throughout the transition.
export function footShadow(pitch:number) {
  const horizontal=pitch>.035;
  const smooth=T.MathUtils.smoothstep;
  const opacity=horizontal ? smooth(pitch,.035,.087) :
    smooth(pitch,-.045,-.008)*(1-smooth(pitch,.002,.035));
  return {horizontal,floor:pitch>.0005,slope:horizontal ? 0 : Math.tan(pitch),opacity};
}

// A short-range occlusion term, independent of the directional shadow.
// Stamp the skinned sole on the floor. Each vertex contributes most at
// contact, and spreads out and loses contrast as it rises. The envelope
// keeps a dense shoe tread from making a darker mark than a sparse heel.
export function imprint(mask:Uint8Array,samples:Samples,x:number,z:number,floor:number,scale:number,width=extent,blur=.014) {
  const px=size/width,unit=px/scale;
  for(let i=0;i<samples.length;i++) {
    const v=samples[i]!.v;
    const gap=Math.max(0,(v.y-floor)/scale);
    if(gap>=.041) continue;
    const gain=165*(1-gap/.041)**3;
    const u=.5*(size-1)+(v.x-x)*unit,w=.5*(size-1)-(v.z-z)*unit;
    const radius=(blur+gap*.74)*px;
    const x1=Math.min(size-1,Math.floor(u+radius));
    const y1=Math.min(size-1,Math.floor(w+radius));
    const x0=Math.max(0,Math.ceil(u-radius));
    const inv=1/(radius*radius);
    for(let b=Math.max(0,Math.ceil(w-radius));b<=y1;b++) {
      const row=1-(b-w)*(b-w)*inv;
      for(let a=x0;a<=x1;a++) {
        const falloff=row-(a-u)*(a-u)*inv;
        if(falloff<=0) continue;
        const j=(b*size+a)*4+3;
        mask[j]=Math.max(mask[j]!,Math.round(gain*falloff*falloff));
      }
    }
  }
}

function patch(scene:T.Scene,width:number) {
  const data=new Uint8Array(size*size*4).fill(255);
  const map=new T.DataTexture(data,size,size);
  map.magFilter=map.minFilter=T.LinearFilter;
  const material=new T.MeshBasicMaterial({color:0x131621,map,transparent:true,depthWrite:false});
  const mesh=new T.Mesh(new T.PlaneGeometry(width,width),material);
  mesh.visible=false;
  mesh.renderOrder=-1;
  mesh.rotation.x=-Math.PI/2;
  scene.add(mesh);
  return {data,mesh,map};
}

// Two textures shared across single-person views. Never leave a footprint
// behind when changing people, switching views, or seeking into a jump.
export function floorContact(scene:T.Scene,hand=false) {
  const width=hand ? .288 : extent,blur=hand ? .0086 : .014;
  const pair=[patch(scene,width),patch(scene,width)];
  let floor=0,scale=1;
  function draw(side:number,heel:T.Vector3,toe:T.Vector3,back:Samples,front:Samples) {
    if(Math.min(heel.y,toe.y)-floor>=.041*scale) return;
    const {mesh,data,map}=pair[side]!;
    mesh.visible=true;
    const x=(heel.x+toe.x)/2,z=(heel.z+toe.z)/2;
    mesh.position.set(x,floor,z);
    mesh.scale.setScalar(scale);
    for(let i=3;i<data.length;i+=4) data[i]=0;
    imprint(data,back,x,z,floor,scale,width,blur);
    imprint(data,front,x,z,floor,scale,width,blur);
    map.needsUpdate=true;
  }
  return {
    clear(){for(const p of pair) p.mesh.visible=false;},
    prepare(y:number,size:number){floor=y;scale=size;return draw;},
  };
}
