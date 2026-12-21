import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { jointGradients } from "../../apps/web/src/npc/fitness-joint-light.ts";
import { floorContact, footShadow } from "../../apps/web/src/npc/fitness-ground.ts";
import { BufferGeometry, Float32BufferAttribute, Mesh, Scene, type MeshBasicMaterial, type DataTexture, OrthographicCamera, PerspectiveCamera, Vector3, Vector4, DataUtils, EquirectangularReflectionMapping } from "three";
import { optics, qualityPlan, blurRadius } from "../../apps/web/src/npc/fitness-optics.ts";
import { locations, placeFor, rays } from "../../apps/web/src/npc/fitness-location.ts";
import { lightFields } from "../../apps/web/src/npc/fitness-environment.ts";

const bytes=Uint8Array.from(gunzipSync(readFileSync(new URL("../../apps/web/public/npc/lighting.bin",import.meta.url)))).buffer;

it("decodes positive HDR radiance and preserves spherical exposure for every studio",()=>{
  const get=lightFields(bytes);
  for(const id of ["artist_workshop","studio_small_08","ferndale_studio_08","studio_country_hall",
    "modern_buildings_2","machine_shop_02","events_hall_interior","ballawley_park"] as const) {
    const texture=get(id);
    assert.equal(get(id),texture);
    assert.equal(texture.mapping,EquirectangularReflectionMapping);
    assert.equal(texture.flipY,true);
    const {width,height,data}=texture.image;
    assert.ok(data instanceof Uint16Array);
    let mean=0,peak=0,weight=0;
    for(let y=0;y<height;y++) {
      const solidAngle=Math.sin(Math.PI*(y+.5)/height);
      for(let x=0;x<width;x++) {
        const j=4*(width*y+x);
        const l=.2126*DataUtils.fromHalfFloat(data[j]!)+.7152*DataUtils.fromHalfFloat(data[j+1]!)+
          .0722*DataUtils.fromHalfFloat(data[j+2]!);
        assert.ok(l>=0 && l<2000);
        assert.equal(data[j+3],0x3c00);
        mean+=l*solidAngle;
        weight+=solidAngle;
        peak=Math.max(peak,l);
      }
    }
    assert.ok(Math.abs(mean/weight-1)<.01,id);
    assert.ok(peak>25,id);
  }
});

it("rejects a truncated field, malformed logarithmic scale, and missing room",()=>{
  assert.throws(()=>lightFields(bytes.slice(0,-10)),/Truncated/);
  const modify=(a:string,b:string)=>{
    const copy=Buffer.from(new Uint8Array(bytes)),i=copy.indexOf(a);
    assert.ok(i>=0 && a.length===b.length);
    copy.write(b,i);
    return Uint8Array.from(copy).buffer;
  };
  assert.throws(()=>lightFields(modify('"unit":12','"unit":15')),/lighting capture header/);
  assert.throws(()=>lightFields(modify("artist_workshop","canvas_workshop")),/lighting capture/);
});

it("keeps framing constant while a thin lens changes perspective, aperture, and focal distance",()=>{
  for(const span of [.373,.45,.55]) for(const f of [0,35,50,85,105,135]) {
    const view=optics(span,f,2);
    if(!f) assert.equal(view.distance,1.04);
    else assert.ok(Math.abs(view.focal-f/1000)<1e-8);
    const sensor=1/(1/view.focal-1/view.focus);
    assert.ok(Math.abs(span*sensor/view.focus-.024)<1e-7);
    const radius=(z:number)=>Math.abs(1-view.focus/z)*blurRadius(view,1200,1);
    assert.equal(radius(view.focus),0);
    assert.ok(radius(view.focus-.048)>radius(view.focus+.048));
    const open=blurRadius(view,1200,1);
    assert.ok(open>1 && open<400);
    view.aperture=4;
    assert.equal(blurRadius(view,1200,2),open);
    view.aperture=0;
    assert.equal(blurRadius(view,1200,2),0);
  }
});

it("bounds retina buffers, preserves inspection detail, and lowers work for groups",()=>{
  for(const [w,h,d] of [[320,290,3],[1440,920,1],[2880,1840,2],[4096,2100,3]] as const) {
    const plan=(mode:string,view:string,count=1)=>qualityPlan(mode,view,count,w,h,d);
    const face=plan("detail","face"),fast=plan("mobile","face"),all=plan("auto","nine",9);
    assert.ok(face.post && fast.post && !all.post);
    assert.ok(all.crowd && !all.hands && all.hairQuality===0 && !all.shadows);
    assert.ok(fast.ratio<=face.ratio && fast.shadows<face.shadows && fast.hairQuality<face.hairQuality);
    assert.ok(w*h*face.ratio**2<=4770001);
    assert.ok(w*h*all.ratio**2<=1240001);
    assert.ok(plan("auto","detail").hands && plan("mobile","detail").hands);
    assert.ok(!plan("desktop","three",3).hands);
    assert.ok(plan("crowd","three",3).crowd);
    assert.equal(plan("crowd","three",3).hairQuality,0);
    assert.equal(plan("crowd","face").hairQuality,fast.hairQuality);
    assert.equal(plan("crowd","detail").hairQuality,fast.hairQuality);
    assert.ok(plan("mobile","feet").feet && plan("mobile","detail").feet);
    assert.ok(plan("auto","one").feet && !plan("mobile","one").feet);
    assert.ok(!all.feet && !face.feet && !plan("crowd","one").feet);
  }
});

it("uses only local 4K plates paired to the corresponding light probe",async()=>{
  const {default:sharp}=await import("sharp");
  const probe=lightFields(bytes);
  for(const [mode,place] of Object.entries(locations)) {
    assert.equal(placeFor(mode),place);
    assert.ok(probe(place.probe));
    const file=new URL(`../../apps/web/public/npc/location-${place.probe}.webp`,import.meta.url);
    const meta=await sharp(readFileSync(file)).metadata();
    assert.deepEqual([meta.format,meta.width,meta.height],["webp",4096,2048]);
  }
  for(const mode of ["", "studio", "__proto__", "constructor", "../hall", "file:///"]) {
    assert.equal(placeFor(mode),undefined);
  }
});

it("aligns the backdrop to the camera at the edges of an off-centre crop",()=>{
  const fov=31,aspect=1.5,span=2.12;
  const d=span/(2*Math.tan(fov*Math.PI/360));
  const cameras=[new PerspectiveCamera(fov,aspect,.27,12),
    new OrthographicCamera(-aspect*span/2,aspect*span/2,span/2,-span/2,.1,30)];
  const params=new Vector4();
  for(const camera of cameras) {
    camera.position.z=d;
    for(const zoom of [1,2,4]) {
      camera.setViewOffset(960,640,115*(zoom-1),63*(zoom-1),960/zoom,640/zoom);
      const distance=rays(camera,span,params);
      assert.ok(distance>0 && Number.isFinite(distance));
      for(const x of [-1,0,1]) for(const y of [-1,0,1]) {
        const point=new Vector3((x*params.x+params.z)*distance,(y*params.y+params.w)*distance,-d);
        point.applyMatrix4(camera.projectionMatrix);
        assert.ok(Math.abs(point.x-x)<1e-6 && Math.abs(point.y-y)<1e-6);
      }
    }
  }
});

it("follows the loaded sole without accumulating shadows or leaving a mark after liftoff",()=>{
  const scene=new Scene();
  const contact=floorContact(scene);
  const foot=scene.children[0] as Mesh;
  const mask=((foot.material as MeshBasicMaterial).map as DataTexture).image.data;
  assert.ok(mask instanceof Uint8Array);
  const stamp=(height:number,scale:number,repeated:boolean)=>{
    const draw=contact.prepare(-1,scale);
    const heel=new Vector3(3.5,-1+height*scale,-.072*scale);
    const toe=new Vector3(3.5,-1+height*scale,.072*scale);
    contact.clear();
    draw(0,heel,toe,repeated ? [{v:heel},{v:heel}] : [{v:heel}],[{v:toe}]);
    return mask.slice();
  };
  const first=stamp(0,1,false);
  const coverage=(pixels:typeof first)=>pixels.reduce((sum,value,i)=>sum+(i%4===3 ? value : 0),0);
  assert.ok(foot.visible);
  assert.equal(foot.position.y,-1);
  assert.ok(coverage(first)>100);
  assert.deepEqual(stamp(0,1,true),first);
  assert.deepEqual(stamp(0,1.25,false),first);
  assert.ok(coverage(stamp(.026,1,false))<coverage(first));
  stamp(.05,1,false);
  assert.ok(!foot.visible);
  assert.deepEqual(stamp(0,1,false),first);
  contact.clear();
  assert.ok(scene.children.every(child=>!child.visible));
});

it("measures bone gradients in the fitted tangent plane across reordered influences and UV splits",()=>{
  const mesh=new BufferGeometry();
  const p=new Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0, 1,1,0, 1,0,0],3);
  mesh.setAttribute("position",p);
  mesh.setAttribute("normal",new Float32BufferAttribute([0,0,1, 0,0,1, 0,0,1, 0,0,1, 0,0,1],3));
  mesh.setIndex([0,1,2,4,3,2]);
  // Weight for joint 2 is .2 + .1x + .3y. Swap joint slots in the
  // top row, including which of the two derivatives is implicit.
  mesh.setAttribute("skinIndex",new Float32BufferAttribute([1,2,0,0, 1,2,0,0, 2,1,0,0, 2,1,0,0, 1,2,0,0],4));
  mesh.setAttribute("skinWeight",new Float32BufferAttribute([
    .8,.2,0,0, .7,.3,0,0, .5,.5,0,0, .6,.4,0,0, .7,.3,0,0,
  ],4));
  const solve=jointGradients(mesh,[0,1,2,3,1]);
  for(const scale of [1,2]) {
    for(const i of [1,3,4]) p.setX(i,scale);
    solve();
    for(let i=0;i<p.count;i++) {
      const sign=i===2 || i===3 ? -1 : 1;
      const x=mesh.getAttribute("jointX"),y=mesh.getAttribute("jointY");
      assert.ok(Math.abs(x.getX(i)-sign*.1/scale)<1e-6);
      assert.ok(Math.abs(y.getX(i)-sign*.3)<1e-6);
      assert.equal(x.getY(i),0);
      assert.equal(y.getZ(i),0);
    }
  }
});

it("carries calf and thigh proximity across a welded knee patch without bone-slot remapping",()=>{
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0, 1,1,0, 1,0,0],3));
  g.setAttribute("normal",new Float32BufferAttribute([0,0,1, 0,0,1, 0,0,1, 0,0,1, 0,0,1],3));
  const field=new Float32BufferAttribute([0,.2,.3, .1,.2,.5, .2,.2,.2, .3,.2,.4, .1,.2,.5],3);
  g.setAttribute("proximity",field);
  g.setIndex([0,1,2,4,3,2]);
  const solve=jointGradients(g,[0,1,2,3,1],"proximity");
  solve();
  const x=g.getAttribute("jointX"),y=g.getAttribute("jointY");
  for(let i=0;i<5;i++) {
    assert.ok(Math.abs(x.getX(i)-.1)<1e-6 && Math.abs(x.getZ(i)-.2)<1e-6);
    assert.ok(Math.abs(y.getX(i)-.2)<1e-6 && Math.abs(y.getZ(i)+.1)<1e-6);
    assert.equal(x.getY(i),0);
    assert.equal(y.getY(i),0);
    assert.equal(x.getW(i),2);
  }
  field.array.fill(0);
  solve();
  assert.ok(y.array.every(v=>v===0));
});

it("transports knuckle height and rigid skin slopes independently across a palm seam",()=>{
  const g=new BufferGeometry();
  const position=new Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0, 1,1,0, 1,0,0],3);
  g.setAttribute("position",position);
  g.setAttribute("normal",new Float32BufferAttribute([0,0,1, 0,0,1, 0,0,1, 0,0,1, 0,0,1],3));
  g.setIndex([0,1,2,4,3,2]);
  g.setAttribute("skinIndex",new Float32BufferAttribute(new Float32Array(20),4));
  const mass=new Float32BufferAttribute(new Float32Array(20),4);
  const pad=new Float32BufferAttribute(new Float32Array(20),4);
  for(let i=0;i<5;i++) {
    const x=position.getX(i),y=position.getY(i);
    mass.setX(i,1);
    pad.setXYZW(i,x,y,.15+.3*x+.2*y,.0003+.0001*x-.0002*y);
  }
  g.setAttribute("skinWeight",mass);
  g.setAttribute("volar",pad);
  const solve=jointGradients(g,[0,1,2,3,1],"hand");
  for(const width of [1,.8,1]) {
    for(const i of [1,3,4]) position.setX(i,width);
    solve();
    const slope=g.getAttribute("fingerSlope");
    for(let i=0;i<5;i++) {
      assert.equal(g.getAttribute("jointX").getW(i),-2);
      assert.ok(Math.abs(slope.getX(i)-.3/width)<1e-6);
      assert.ok(Math.abs(slope.getY(i)-.2)<1e-6);
      assert.ok(Math.abs(slope.getZ(i)-.0001/width)<1e-8);
      assert.ok(Math.abs(slope.getW(i)+.0002)<1e-8);
    }
  }
});
it("keeps a foot shadow under the planted joint when the camera crosses the floor",()=>{
  const below=footShadow(-.06),flat=footShadow(0),raised=footShadow(.1);
  assert.equal(below.opacity,0);
  assert.equal(flat.opacity,1);
  assert.ok(!below.floor && !flat.floor && raised.floor && raised.horizontal);
  for(const pitch of [-.009,.015,.029]) {
    const view=footShadow(pitch);
    assert.ok(!view.horizontal);
    for(const z of [-.42,.12,.39]) {
      const y=(-1-z)*view.slope;
      // Project the center on the card at z=-1 and the sole at z.
      assert.ok(Math.abs(y*Math.cos(pitch)+Math.sin(pitch)+z*Math.sin(pitch))<1e-8);
    }
  }
  // The physical imprint is visible as soon as the camera can see
  // the floor. Both broader patches are darkened only away from the turn.
  assert.ok(footShadow(.015).floor);
  const a=footShadow(.03499),b=footShadow(.03501);
  assert.ok(!a.horizontal && b.horizontal && a.opacity+b.opacity<1e-4);
});
