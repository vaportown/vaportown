// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as THREE from "three";
import type { WorldMap } from "./stream";
import profiles from "./ocean-beach.json";
import { beachRise, sandCover } from "./beach-sites";
import { inverse } from "./coordinates";
import { roofUniforms } from "./roof-map";
import { waterWeather } from "./weather-surface";
import { Imagery, uvOffset } from "./imagery";
import type { Position } from "./places";
import { density, district } from "./districts";
import type { RoadsSource as Roads } from "./roads";
import type { TerrainSource as Terrain } from "./terrain";

// Concentric square meshes. Each ring doubles the cell size and only moves
// by whole groups of eight cells. This keeps samples fixed as the eye moves.
// The finer ring's centre may be offset by -4, 0, or 4 parent cells per axis.
const radius = 64, side = radius * 2 + 1, snap = 8;
const anchor = (x: number, spacing: number) => Math.round(x / (snap * spacing)) * (snap * spacing);

function topology(dx: number, dz: number, solid: boolean) {
  const indices: number[] = [];
  function index(x: number, z: number) {
    // Collapse odd edge vertices onto even neighbours. A single edge in the
    // coarse ring touches a single edge here, including at a steep shoreline.
    if (Math.abs(z) === radius && x % 2) x--;
    if (Math.abs(x) === radius && z % 2) z--;
    return (z + radius) * side + x + radius;
  }
  for (let z = -radius; z < radius; z++) {
    for (let x = -radius; x < radius; x++) {
      if (!solid && Math.max(Math.abs(x + .5 - dx), Math.abs(z + .5 - dz)) < radius / 2) continue;
      const a = index(x, z), b = index(x + 1, z), c = index(x, z + 1), d = index(x + 1, z + 1);
      // Both southeast edges collapse away from this corner. The usual
      // diagonal would skip the interior vertex and cut across its height.
      if (x === radius - 1 && z === radius - 1) indices.push(a, c, d, a, d, b);
      else {
        if (a !== b && a !== c && b !== c) indices.push(a, c, b);
        if (d !== b && d !== c && b !== c) indices.push(c, d, b);
      }
    }
  }
  return new THREE.Uint16BufferAttribute(indices, 1);
}

class Ring extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  private readonly positions = new THREE.BufferAttribute(new Float32Array(side * side * 3), 3);
  private readonly normals = new THREE.BufferAttribute(new Float32Array(side * side * 3), 3);
  private readonly map = new THREE.BufferAttribute(new Float32Array(side * side * 2), 2);
  private readonly cover = new THREE.BufferAttribute(new Float32Array(side * side), 1);
  private cx = NaN;
  private cz = NaN;

  constructor(readonly spacing: number, material: THREE.MeshLambertMaterial) {
    super(new THREE.BufferGeometry(), material);
    this.geometry.setAttribute("position", this.positions.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute("normal", this.normals.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute("atlasUV",this.map.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute("cover", this.cover.setUsage(THREE.DynamicDrawUsage));
    this.frustumCulled = false;
    this.receiveShadow = true;
  }

  reset(){this.cx=NaN;}

  move(terrain: Terrain, cx: number, cz: number, index: THREE.BufferAttribute, urban: Uint8Array,origin:Position,world?:WorldMap) {
    if (this.cx === cx && this.cz === cz) {
      this.geometry.setIndex(index);
      return;
    }
    this.cx = cx;
    this.cz = cz;
    for (let row = -radius, i = 0; row <= radius; row++) {
      const z = cz + row * this.spacing;
      for (let col = -radius; col <= radius; col++, i++) {
        const x = cx + col * this.spacing;
        const h = terrain.height(x, z);
        this.positions.setXYZ(i, x, h, z);
        const uv=uvOffset(world?world.position(x,z):inverse(x,z),origin);
        this.map.setXY(i,uv.u,uv.v);
        if(world){this.cover.setX(i,world.cover(x,z));continue;}
        // District lookup is shared across rings and independent of view.
        let value = 0;
        if (h > 0) {
          const u = Math.round(x / 100), v = Math.round(z / 100);
          const key = (v + 1040) * 1921 + u + 800;
          value = urban[key]!;
          if (!value) {
            value = Math.round(density(u * 100, v * 100) * 254) + 1;
            urban[key] = value;
          }
        }
        const sand=h<8 && x< -1980?sandCover(x,z,h):0;
        this.cover.setX(i, sand>0?1+sand:Math.max(0, value - 1) / 254);
      }
    }
    // Compute normals even inside the hole. It can shift four cells without
    // this ring moving, exposing vertices that the previous index skipped.
    for (let row = 0, i = 0; row < side; row++) {
      for (let col = 0; col < side; col++, i++) {
        const left = col ? i - 1 : i, right = col + 1 < side ? i + 1 : i;
        const up = row ? i - side : i, down = row + 1 < side ? i + side : i;
        const nx = (this.positions.getY(left) - this.positions.getY(right)) / (right - left);
        const nz = (this.positions.getY(up) - this.positions.getY(down)) * side / (down - up);
        const k = 1 / Math.sqrt(nx*nx + nz*nz + this.spacing*this.spacing);
        this.normals.setXYZ(i, nx*k, this.spacing*k, nz*k);
      }
    }
    this.map.needsUpdate = this.positions.needsUpdate = this.cover.needsUpdate = this.normals.needsUpdate = true;
    this.geometry.setIndex(index);
  }
}

const noise = /* glsl */ `
  float hash2(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float field(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    float n = mix(mix(hash2(i),hash2(i+vec2(1.,0.)),f.x),
                  mix(hash2(i+vec2(0.,1.)),hash2(i+1.),f.x),f.y);
    // Drop subpixel detail before it aliases as the camera moves.
    return mix(n, .5, smoothstep(.3, 1., length(fwidth(p))));
  }
`;

// The geometry rings are intentionally sparse at altitude. Retain the coast,
// drainage, and actual street network in one map sampled by both surfaces.
// At 62.5 m/texel the whole region fits the 4096 texture limit. Process short
// strips on successive frames, keeping one strip of road objects at a time.
const stride = 62.5, width = 3072, rows = 3584;
export function* cartography(t: Terrain, roads: Roads) {
  const sample=(t.overviewHeight??t.height).bind(t);
  const data = new Uint8ClampedArray(4*width*rows);
  const bands = [new Float32Array(width), new Float32Array(width), new Float32Array(width)];
  const x0 = -80000 + stride/2, z0 = -104000 + stride/2;
  for (let j = -1; j <= rows; j++) {
    const south = bands[(j+3)%3]!;
    const z = z0 + stride*Math.max(0,Math.min(rows-1,j));
    for (let i = 0; i < width; i++) south[i] = sample(x0+i*stride,z);
    if (j < 1) continue;
    const north = bands[(j+1)%3]!, line = bands[(j+2)%3]!;
    for (let i = 0, k = (j-1)*width*4; i < width; i++, k+=4) {
      const h = line[i]!;
      if (h <= 0) continue;
      const w = line[Math.max(0,i-1)]!, e = line[Math.min(width-1,i+1)]!;
      const n = north[i]!, s = south[i]!;
      // Low northwest light picks out ridges. North aspects and concave
      // slopes retain more moisture than sunlit spurs and exposed summits.
      data[k] = 126 + 2.55*(e-w) + 1.95*(s-n);
      // Reserve the top of the aspect channel for mapped SF parks.
      const x = x0+i*stride, y = z0+(j-1)*stride;
      const park = x > -10500 && x < 5000 && y > -4000 && y < 11000 &&
        (district(x,y)?.style === "park" || (Math.abs(x+3054)<132 && Math.abs(y-2625)<90));
      data[k+1] = park ? 255 : Math.min(224,125 + 1.72*(s-n) + 3.6*(n+s+e+w-4*h));
      data[k+3] = 255;
    }
    if (!(j%16)) yield;
  }

  // Integrate length per unit area, splatting each short line piece to four
  // neighbouring pixels. Mipmaps give us the local density at block scale.
  for (let z = -104000; z < 120000; z += 1024) {
    const batch = roads.query(-80000,z,112000,z+1024);
    for (const r of batch) {
      const mid = (r.z1+r.z2)*.5;
      if (mid<z || mid>=z+1024 || r.kind==="path") continue;
      const dx = r.x2-r.x1, dz = r.z2-r.z1;
      const length = Math.hypot(dx,dz)/stride, count = Math.ceil(length*2);
      const weight = length/count * (r.kind==="motorway" ? 440 : r.kind==="arterial" ? 243 : r.width*15);
      for (let i = 0; i < count; i++) {
        const p = (i+.5)/count;
        const x = (r.x1+dx*p-x0)/stride, y = (r.z1+dz*p-z0)/stride;
        const col = Math.floor(x), row = Math.floor(y);
        if (col<0 || col>=width-1 || row<0 || row>=rows-1) continue;
        const a = x-col, b = y-row;
        const k = 4*(row*width+col)+2, l = k+4*width;
        data[k] = data[k]! + weight*(1-a)*(1-b);
        data[k+4] = data[k+4]! + weight*a*(1-b);
        data[l] = data[l]! + weight*(1-a)*b;
        data[l+4] = data[l+4]! + weight*a*b;
      }
    }
    yield;
  }
  const texture = new THREE.DataTexture(new Uint8Array(data.buffer),width,rows);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const regional = /* glsl */ `
  uniform float darkness;
  uniform sampler2D relief;
  uniform float overview;
  vec2 mapUv(vec2 p) { return (p+vec2(80000.,104000.))/vec2(192000.,224000.); }
  vec3 cartography(vec2 p) {
    vec2 uv = mapUv(p);
    vec4 fine = texture2D(relief,uv);
    vec4 broad = textureLod(relief,uv,2.4);
    float h = fine.r / max(.04,fine.a);
    float aspect = fine.g / max(.04,fine.a);
    float edge = min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
    float coast = smoothstep(.32,.68,fine.a)*step(.0,edge);
    float rain = 1. - smoothstep(-24000.,15000.,p.x-.45*p.y);
    float grain = field(mat2(.84,.54,-.54,.84)*p/430.);
    float wet = smoothstep(.42,.87,aspect+.30*rain-.085+.12*(grain-.5));
    vec3 meadow = mix(vec3(.59,.423,.193),vec3(.12,.237,.112),wet);
    vec3 hill = meadow * (.29+1.32*h) * (.92+.16*grain);
    float density = smoothstep(.065,.33,broad.b);
    vec3 block = mix(vec3(.19,.21,.195),vec3(.545,.492,.40),fine.b);
    block *= .58+.78*h;
    vec3 land = mix(hill,block,density);
    float parks = smoothstep(.885,.965,aspect);
    land = mix(land,vec3(.083,.192,.081)*(.53+grain+.27*h),parks);
    float arterial = smoothstep(.76,.99,fine.b);
    land = mix(land,vec3(.87,.74,.54),.46*arterial);
    float estuary = smoothstep(-14000.,-2000.,p.x);
    float shallows = textureLod(relief,uv,5.).a;
    vec3 sea = mix(vec3(.012,.077,.147),vec3(.018,.146,.181),estuary);
    sea += vec3(.016,.091,.048)*shallows + vec3(.011,.062,.039)*broad.a;
    sea *= .91+.18*field(p/3200.);
    sea = mix(sea,vec3(.84,.75,.56),.72*smoothstep(.39,.97,fine.b));
    vec3 lights=vec3(.64,.39,.15)*smoothstep(.38,.89,fine.b)*density;
    vec3 mapped=mix(sea,land,coast);
    return mix(mapped,mapped*vec3(.07,.105,.18)+lights,darkness);
  }
`;

// A strip of measured eastings and metres per metre of rise lets both
// meshes shade the same swash zone. Its texture is under 4 KiB. Sampling
// the float texels directly avoids requiring float linear filtering.
function surfProfiles(){
  const data=new Float32Array(profiles.profiles.length*2);
  profiles.profiles.forEach(([east,width],i)=>{
    data[2*i]=east!;
    data[2*i+1]=width!/beachRise;
  });
  const map=new THREE.DataTexture(data,profiles.profiles.length,1,THREE.RGFormat,THREE.FloatType);
  map.needsUpdate=true;
  return map;
}

const surf = /* glsl */ `
  uniform highp sampler2D beachSections;
  uniform vec3 beachIndex;
  vec3 breakers(vec3 color,vec2 p,float level,float t,float wind){
    float pixel=length(fwidth(p));
    float u=(p.y-beachIndex.x)/beachIndex.y;
    float ends=min(u,beachIndex.z-1.-u);
    if(ends<6. || p.x< -10200. || p.x> -9400. || pixel>4.)return color;
    int cell=int(floor(u));
    vec2 profile=mix(texelFetch(beachSections,ivec2(cell,0),0).rg,
      texelFetch(beachSections,ivec2(cell+1,0),0).rg,fract(u));
    float offshore=profile.x+level*profile.y-p.x;
    if(offshore< -9. || offshore>98.)return color;
    float strength=smoothstep(6.,10.,ends)*(1.-smoothstep(1.8,4.,pixel));
    float breeze=smoothstep(1.,13.,wind);
    float bend=field(vec2(p.y*.034,.019*t));
    float foam=field(p*.55+vec2(-.29*t,.013*t));
    // Crossing swells break in sections. Stretch foam along the crest
    // and filter the lip before it becomes a single-pixel line.
    float d=offshore+6.*bend+1.6*foam;
    float swell=sin(.18*d-.061*p.y+.58*t);
    float phase=d*.29+t*.78+.87*swell;
    float gap=smoothstep(.23,.77,field(p*.086-.04*t));
    float band=pow(max(0.,cos(phase)),4.+5.*gap);
    float froth=field(vec2(d*.39+.71*t,p.y*.115));
    float lip=smoothstep(.42,.72,froth+.18*foam)*smoothstep(-.2,.9,cos(phase-.45));
    float white=(band*(.16+.52*gap)+.47*lip)*(.42+.94*foam)*(.7+.3*breeze);
    vec3 shallows=mix(vec3(.032,.189,.224),vec3(.21,.393,.396),gap*.57+.36*foam);
    vec3 foamColor=mix(shallows,vec3(.88,.946,.92),clamp(white,0.,1.));
    float wet=smoothstep(-5.,-.45,offshore+2.*(bend-.5)+foam);
    float depth=1.-smoothstep(9.,95.,offshore);
    return mix(color,foamColor*mix(vec3(1.),vec3(.07,.111,.19),darkness),strength*wet*depth);
  }
`;

class Survey {
  private jobs?: ReturnType<typeof cartography>;
  private sections?: THREE.DataTexture;
  private readonly relief = { value: null as THREE.DataTexture | null };
  private readonly blend = { value: 0 };

  constructor(t: Terrain, private night:THREE.IUniform<number>, roads?: Roads) {
    if (roads) {this.jobs = cartography(t,roads);this.sections=surfProfiles();}
  }

  get ready() { return !!this.relief.value; }
  get shaderKey(){return this.sections?"pacific":"global";}

  update(range: number) {
    if (!this.relief.value && this.jobs) {
      const end = performance.now() + (range > 4000 ? 12 : 3);
      do {
        const job = this.jobs.next();
        if (job.done) {
          this.relief.value = job.value;
          break;
        }
      } while (performance.now() < end);
    }
    this.blend.value = this.relief.value ? THREE.MathUtils.smoothstep(range,2200,7600) : 0;
  }

  shade(shader: Parameters<THREE.Material["onBeforeCompile"]>[0], position: string) {
    shader.uniforms.darkness=this.night;
    shader.uniforms.relief = this.relief;
    shader.uniforms.overview = this.blend;
    const land=position==="vGround";
    if(this.sections){
      shader.uniforms.beachSections={value:this.sections};
      shader.uniforms.beachIndex={value:new THREE.Vector3(profiles.north,profiles.step,profiles.profiles.length)};
    }
    shader.fragmentShader = noise + regional + (this.sections?surf:"") + shader.fragmentShader.replace("#include <opaque_fragment>", `
      ${this.sections?`outgoingLight=breakers(outgoingLight,${position}.xz,${land?"tide,waterTime":"vSea.y,waveTime"},waterWeather.z);`:""}
      if (overview > 0.) outgoingLight = mix(outgoingLight,cartography(${position}.xz),overview${position==="vGround"?"*(1.-photoMix)":""});
      #include <opaque_fragment>
    `);
  }
}

// Sample the street-scale water polygons per fragment. Sampling them only
// at terrain vertices makes triangular steps along both banks of a river.
class Shore {
  constructor(readonly wide=false,readonly near=false){}
  readonly texture={value:null as THREE.CanvasTexture|null};
  readonly anchor={value:new THREE.Vector3(0,0,0)};
  private version=-1;
  update(world:WorldMap,x:number,z:number){
    const size=this.wide?world.chartSpan:this.near?384:4608,step=size/8;
    const west=Math.floor(x/step)*step-step*3.5,north=Math.floor(z/step)*step-step*3.5;
    const version=this.wide?world.chartVersion:world.revision;
    const p=this.anchor.value;
    if(this.version===version && p.x===west && p.y===north) return;
    this.version=version;
    if(!this.texture.value){
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=this.near?1024:2048;
      this.texture.value=new THREE.CanvasTexture(canvas);
      this.texture.value.flipY=false;
    }
    this.anchor.value.set(west,north,1/size);
    world.drawWater(this.texture.value.image.getContext("2d")!,west,north,size,this.wide);
    this.texture.value.needsUpdate=true;
  }
}
function ground(survey: Survey, imagery:Imagery,solar:THREE.IUniform<THREE.Vector3>,climate:THREE.IUniform<THREE.Vector3>,shore:Shore,chart:Shore,close:Shore,time:THREE.IUniform<number>,tide:THREE.IUniform<number>) {
  const material = new THREE.MeshLambertMaterial();
  material.customProgramCacheKey=()=>"terrain-"+survey.shaderKey;
  material.onBeforeCompile = shader => {
    shader.uniforms.solarDirection=solar;
    shader.uniforms.roofHeights=roofUniforms.roofHeights;
    shader.uniforms.roofProjection=roofUniforms.roofProjection;
    shader.uniforms.photoMap=imagery.texture;
    shader.uniforms.photoAnchor=imagery.anchor;
    shader.uniforms.climate=climate;
    shader.uniforms.waterTiles=shore.texture;
    shader.uniforms.waterAnchor=shore.anchor;
    shader.uniforms.waterTime=time;
    shader.uniforms.waterWeather=waterWeather;
    shader.uniforms.tide=tide;
    shader.uniforms.chartTiles=chart.texture;
    shader.uniforms.chartAnchor=chart.anchor;
    shader.uniforms.nearTiles=close.texture;
    shader.uniforms.nearAnchor=close.anchor;
    shader.vertexShader = "uniform float tide; attribute vec2 atlasUV; varying vec2 vPhoto; attribute float cover; varying vec4 vGround; varying vec3 vSlope; varying vec2 vBeach;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vPhoto=atlasUV;
        // Move only ocean vertices. Lakes, canals, and the surveyed land
        // beside them retain their elevations across forecast changes.
        transformed.y += tide*step(cover,-.5);
        // Separate material channels before interpolation. A triangle
        // between sand and grass must never pass through urban asphalt.
        vGround = vec4(transformed, cover>1.?0.:max(0.,cover));
        vBeach = vec2(clamp(cover-1.,0.,1.),max(0.,cover-2.));
        vSlope = normal;
      `);
    shader.fragmentShader = "uniform vec4 waterWeather; uniform float tide; uniform sampler2D photoMap,roofHeights; uniform vec3 roofProjection,photoAnchor,solarDirection; varying vec2 vPhoto; uniform sampler2D waterTiles,chartTiles,nearTiles; uniform vec3 waterAnchor,chartAnchor,nearAnchor,climate; uniform float waterTime; varying vec4 vGround; varying vec3 vSlope; varying vec2 vBeach;\n" +
      shader.fragmentShader.replace("#include <color_fragment>", `
        vec2 p = vGround.xz;
        float h = vGround.y;
        // Ocean-facing slopes and north-facing ravines keep more vegetation.
        float wet = .50 * field(p / 1200.) + .32 * field(p / 150.) +
          .18 * field(p / 37.) - .48 * vSlope.z - .26 * vSlope.x;
        float gold = smoothstep(.33, .65, .95 - wet + .16 * smoothstep(8000., 50000., p.x));
        vec3 grass = mix(vec3(.078,.175,.093), vec3(.55,.393,.157), gold);
        grass = mix(grass,vec3(.032,.18,.076)*(.78+wet),max(0.,-climate.x));
        grass = mix(grass,vec3(.62,.398,.196)*(.81+.36*wet),max(0.,climate.x));
        vec3 rock = vec3(.31,.258,.215);
        vec3 soil = mix(grass, rock, 1. - smoothstep(.62,.88,vSlope.y));
        vec3 shore = mix(vec3(.64,.52,.34),vec3(.215,.275,.127),field(p/320.));
        soil = mix(shore, soil, smoothstep(0.,7.,h));
        // Neighbourhood garden courtyards. Align Alamo Square to its four
        // surveyed corners on Scott, Fulton, Steiner, and Hayes.
        vec2 local = mat2(.9873,.1597,-.1597,.9873) * (p - vec2(-3054.25,2624.75));
        vec2 edge = abs(local) - vec2(139.,97.);
        float alamo = (1.-climate.z)*(1. - smoothstep(-2.,1.,max(edge.x,edge.y)));
        float vegetation = .63*field(p/22.)+.37*field(p/9.);
        float yard = smoothstep(.43,.67,vegetation) * (1. - smoothstep(.54,.99,vGround.w));
        vec3 lawn = mix(vec3(.057,.155,.06), vec3(.26,.398,.12),vegetation);
        vec3 block = mix(vec3(.27,.265,.245),vec3(.485,.42,.345),field(p/96.));
        vec3 land = mix(soil,mix(block,lawn,yard),smoothstep(.015,.63,vGround.w));
        // Procedural gravel walks around the lawn and over the crest.
        vec2 q = abs(local);
        float border = abs(length(max(q-vec2(100.,56.),0.))-30.);
        float walk = min(border,abs(local.y-.45*local.x-12.*sin(.028*local.x)));
        float path = (1.-smoothstep(1.,2.2,walk)) * (1.-smoothstep(1.5,7.,length(fwidth(p))));
        land = mix(land,mix(lawn,vec3(.61,.512,.367),path),alamo);
        float snow = smoothstep(climate.y-160.,climate.y+200.,h+94.*(wet-.5));
        land = mix(land,vec3(.81,.88,.95),snow*smoothstep(.49,.88,vSlope.y));
        vec2 puv=(vPhoto-photoAnchor.xy)*photoAnchor.z;
        vec4 photo=texture2D(photoMap,puv);
        float margin=min(min(puv.x,puv.y),min(1.-puv.x,1.-puv.y));
        float photoMix=step(.001,photoAnchor.z)*smoothstep(.0,.135,margin)*smoothstep(.55,1.,photo.a);
        // Use the orthophoto for real ground texture and long-range detail.
        // Preserve a little material variation below its pixel resolution.
        float macro=smoothstep(.6,7.,length(fwidth(p)));
        // Filter out baked building shadows under the detailed streets.
        // They were photographed at a different solar angle.
        float urban=smoothstep(.12,.64,vGround.w);
        float green=smoothstep(.002,.038,photo.g-max(photo.r,photo.b));
        vec3 base=mix(block*.74,lawn,green);
        land=mix(land,base,photoMix*urban*(1.-macro)*.86);
        land=mix(land,photo.rgb*(1.05+.13*macro),photoMix*mix(.71-.31*urban,1.,macro));
        if(chartAnchor.z>0.){
          vec2 uv=(p-chartAnchor.xy)*chartAnchor.z;
          float border=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
          vec4 survey=texture2D(chartTiles,uv);
          float transition=waterAnchor.z>0.?smoothstep(1350.,1860.,length(p-cameraPosition.xz)):1.;
          float alpha=smoothstep(0.,.055,border)*transition*survey.a;
          land=mix(land,vec3(.025,.164,.199),alpha*survey.b);
          land=mix(land,vec3(.27,.26,.24),alpha*survey.r*(1.-.84*photoMix));
        }
        float paving=urban*(1.-green)*photoMix, riverMask=0.;
        if(waterAnchor.z>0.){
          vec2 st=(p-waterAnchor.xy)*waterAnchor.z;
          float edge=min(min(st.x,st.y),min(1.-st.x,1.-st.y));
          vec4 surface=texture2D(waterTiles,st);
          // Resolve narrow banks and pool edges at 37.5 cm per texel.
          // Fade before the moving texture boundary enters the frame.
          if(nearAnchor.z>0.){
            vec2 uv=(p-nearAnchor.xy)*nearAnchor.z;
            float inset=.5-max(abs(uv.x-.5),abs(uv.y-.5));
            surface=mix(surface,texture2D(nearTiles,uv),smoothstep(.01,.13,inset));
          }
          float coverage=surface.a*smoothstep(0.,.04,edge);
          // surfaceColors uses blue minus red to distinguish water, even
          // on pale sand. Keep the original shore color at partial coverage.
          float water=smoothstep(.025,.345,surface.b-surface.r)*coverage;
          riverMask=smoothstep(.18,.72,water);
          paving=mix(paving,1.-smoothstep(.035,.09,length(surface.rgb-vec3(.47,.463,.439))),coverage);
          land=mix(land,pow(surface.rgb,vec3(2.2)),coverage*(1.-(.34+.52*macro)*photoMix));
          vec2 drift=waterWeather.xy*.22;
          float breeze=smoothstep(.25,13.,waterWeather.z);
          float ripples=field((p-drift)*vec2(.068,.21));
          vec3 river=mix(vec3(.017,.118,.166),vec3(.037,.219,.236),ripples);
          vec3 view=normalize(cameraPosition-vGround.xyz);
          vec2 crest=vec2(ripples,field((p-.74*drift)*.08))-.5;
          crest*=mix(.044,.23,breeze)*(1.-smoothstep(.74,9.,length(fwidth(p))));
          vec3 normalWave=normalize(vec3(crest.x,1.,crest.y));
          vec3 refl=reflect(-view,normalWave);
          river=mix(vec3(.015,.063,.084),river,.36)+vec3(.18,.23,.27)*pow(1.-abs(view.y),3.);
          river+=vec3(.88,.72,.51)*pow(max(0.,dot(refl,solarDirection)),180.)*
            smoothstep(.0,.12,solarDirection.y)*(1.-.93*waterWeather.w*waterWeather.w);
          float pool=smoothstep(.59,.77,surface.g);
          if(pool>0. && riverMask>.0){
            float line=field(p*.94-.13*drift)+field(p*1.3+.17*drift);
            float caustic=1.-smoothstep(.0,.082,abs(line-1.));
            vec3 blue=vec3(.034,.46,.59)*(.75+.42*ripples+.21*caustic);
            river=mix(river,blue+.19*river,pool);
          }
          land=mix(land,river,riverMask);
        }
        // Bay sand is already coastal. Elsewhere cover 2 is dry sand,
        // rising to 3 only where mapped sand reaches the open sea.
        float sand=smoothstep(.015,.98,vBeach.x+.26*(vegetation-.5)*vBeach.x*(1.-vBeach.x))*(1.-riverMask);
        float beachPixel=length(fwidth(p));
        if(sand>0.){
          float tidal=max(1.-climate.z,smoothstep(0.,.8,vBeach.y));
          float ripple=sin(19.*p.x+9.*p.y+4.*field(p*.85));
          float level=h-tide;
          float damp=tidal*(1.-smoothstep(.1,1.18,level));
          vec3 sediment=mix(vec3(.90,.733,.488),vec3(.355,.254,.169),damp);
          sediment*=.91+.13*field(p*.67)+.042*ripple*(1.-smoothstep(.04,.23,beachPixel));
          // A shared swell phase travels along the beach. Wind raises
          // its reach. Each retreat leaves a dark film until the next set.
          float exposure=tidal*(1.-smoothstep(.45,3.,beachPixel));
          float phase=waterTime*.87+3.8*field(p*.032);
          float crest=.12+.14*smoothstep(.25,14.,waterWeather.z);
          float edge=.05*(field(p*.74)-.5);
          float runup=crest*(.94+.72*sin(phase)+.22*sin(.61*phase))+edge;
          float film=crest*(1.31+.47*sin(phase-1.2))+edge;
          float gloss=exposure*(1.-smoothstep(film,film+.08,level));
          float wash=exposure*(1.-smoothstep(runup-.054,runup+.025,level));
          float foam=1.-smoothstep(.009,.052+.045*beachPixel,abs(level-runup));
          float bubbles=field(p*1.76);
          sediment*=1.-.18*gloss;
          sediment=mix(sediment,vec3(.075,.206,.235),wash*(.78-.25*bubbles));
          sediment=mix(sediment,vec3(.90,.94,.91),exposure*foam*(.22+.76*bubbles));
          land=mix(land,sediment,sand*.88);
        }
        paving*=1.-sand;
        // Restore texture smaller than an aerial pixel. Restrict joints to
        // mapped paving and fade each frequency at its screen footprint.
        float footprint=length(fwidth(p));
        float detail=(1.-smoothstep(.25,1.8,footprint))*(1.-riverMask);
        // Exposed rock follows the measured slope. Keep its fracture
        // pattern in world metres and filter grains beneath a pixel.
        float face=(1.-smoothstep(.64,.91,vSlope.y))*(1.-riverMask)*(1.-sand)*(1.-paving);
        float bed=field(vec2(.17*dot(p,vec2(.72,.69)),h*.82+.038*p.x));
        float fracture=field(p*.92);
        vec3 outcrop=mix(vec3(.126,.105,.089),vec3(.39,.337,.27),bed);
        float lichen=smoothstep(.44,.82,wet+.33*(fracture-.5));
        outcrop=mix(outcrop,vec3(.104,.152,.057),.48*lichen);
        land=mix(land,outcrop*(.75+.45*fracture),face*detail*.72*(1.-snow));
        float blades=smoothstep(.01,.068,land.g-max(land.r,land.b));
        float grain=field(p*3.7)-.5;
        grain+=(field(p*12.6)-.5)*1.4;
        // Tufts and mineral flecks are resolved only on foot. Anchor
        // each octave to map metres so camera motion cannot move it.
        float closeGrain=1.-smoothstep(.06,.42,footprint);
        if(closeGrain>0. && riverMask<.1){
          vec2 bladesUV=mat2(.8,.6,-.6,.8)*p;
          float tuft=field(bladesUV*vec2(13.,2.9))-.5;
          float fleck=field(p*25.)-.5;
          grain+=closeGrain*(.8*tuft*blades+1.15*fleck);
        }
        land*=max(.32,1.+detail*((.27+.61*blades)*grain+.21*(field(p*.75)-.5)));
        vec2 slab=mat2(.964,.266,-.266,.964)*p/vec2(1.25,.83);
        vec2 seam=abs(fract(slab+.5)-.5);
        float line=1.-smoothstep(.009,.022+footprint*.55,min(seam.x,seam.y));
        float stone=hash2(floor(slab))-.5;
        float pattern=1.+.22*stone-.64*line/(1.+footprint*5.);
        land*=mix(1.,pattern,paving*(1.-smoothstep(.1,.52,footprint)));
        // Soft contact shadows at building bases, even on overcast days.
        vec2 lot=(p-roofProjection.xy)*roofProjection.z;
        float shade=0.;
        if(roofProjection.z>0. && max(abs(lot.x),abs(lot.y))<.5 && detail>0.){
          for(int i=0;i<4;i++){
            vec2 shift=vec2((i%2)*2-1,(i/2)*2-1)*2.;
            vec2 uv=lot+.5+shift*roofProjection.z;
            float roof=dot(texture2D(roofHeights,uv).rg,vec2(16320.,63.75));
            shade+=smoothstep(1.,9.,roof-max(0.,h))*.165;
          }
          shade*=1.-smoothstep(.42,.5,max(abs(lot.x),abs(lot.y)));
        }
        diffuseColor.rgb *= land * (.86+.28*field(p/21.))*(1.-shade*detail);
      `);
    survey.shade(shader,"vGround");
  };
  return material;
}

function ocean(time: THREE.IUniform<number>, survey: Survey,solar:THREE.IUniform<THREE.Vector3>) {
  const material = new THREE.MeshBasicMaterial();
  material.customProgramCacheKey=()=>"ocean-"+survey.shaderKey;
  material.onBeforeCompile = shader => {
    shader.uniforms.solarDirection=solar;
    shader.uniforms.waveTime = time;
    shader.uniforms.waterWeather=waterWeather;
    shader.vertexShader = "varying vec3 vSea;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vSea = position;
        vSea.y = modelMatrix[3].y;
      `);
    shader.fragmentShader = "uniform vec4 waterWeather; uniform vec3 solarDirection; uniform float waveTime; varying vec3 vSea;\n" +
      shader.fragmentShader.replace("#include <color_fragment>", `
        vec2 p = vSea.xz;
        vec3 eye = normalize(cameraPosition - vSea);
        float scale = length(fwidth(p));
        float close = 1. - smoothstep(.3, 3., scale);
        float t = waveTime;
        // Long swell keeps rolling in calm weather. Wind roughens the
        // short waves and transports both fields in the map's east/south axes.
        float breeze=smoothstep(.25,13.,waterWeather.z);
        vec2 flow=p-.46*waterWeather.xy;
        vec2 swell=vec2(field(flow/24.+.018*t),field(flow/32.-.024*t))-.5;
        vec2 front=p-.23*waterWeather.xy;
        vec2 chop=vec2(field(front/2.),field((front+.04*waterWeather.xy)/2.6))-.5;
        vec2 waves=swell*(1.-smoothstep(4.,32.,scale))*(.68+.71*breeze)+
          close*chop*(.35+1.48*breeze);
        vec3 n = normalize(vec3(.14*waves.x, 1., .14*waves.y));
        float fresnel = pow(1. - clamp(dot(n,eye),0.,1.), 3.);
        float bay = smoothstep(-14000., -1000., p.x) * smoothstep(-30000., 0., p.y);
        vec3 deep = mix(vec3(.018,.109,.182), vec3(.034,.207,.212),bay);
        deep *= .84 + .24 * field(p / 2400.) + .18 * field(p / 340.);
        vec3 reflection=mix(vec3(.55,.72,.82),vec3(.61,.661,.70),waterWeather.w);
        vec3 water = mix(deep, reflection, .08 + .81 * fresnel);
        vec3 sun = solarDirection;
        float glint = pow(max(0.,dot(reflect(-eye,n),sun)), 225.);
        diffuseColor.rgb = water * mix(vec3(1.),vec3(.06,.097,.17),darkness) +
          vec3(1.,.79,.49)*glint*smoothstep(0.,.09,sun.y)*(1.-.93*waterWeather.w*waterWeather.w);
      `);
    survey.shade(shader,"vSea");
  };
  const geometry = new THREE.PlaneGeometry(800_000, 800_000, 128, 128);
  geometry.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geometry, material);
}

export class Earth extends THREE.Group {
  private readonly rings: Ring[] = [];
  private readonly time = { value: 0 };
  private readonly tide = { value: 0 };
  private readonly ocean:THREE.Mesh;
  private readonly urban = new Uint8Array(1921 * 2241);
  private readonly indices = new Map<number, THREE.BufferAttribute>();

  private readonly survey: Survey;
  private readonly sun={value:new THREE.Vector3(-.4,.8,.4).normalize()};
  private readonly night={value:0};
  readonly imagery=new Imagery();
  stop(){this.imagery.stop();}

  private shore=new Shore();
  private chart=new Shore(true);
  private close=new Shore(false,true);
  readonly climate={value:new THREE.Vector3(0,4500,0)};
  reset(){for(const r of this.rings) r.reset();}
  constructor(private readonly terrain: Terrain, roads?: Roads,private world?:WorldMap,private detailMap=world) {
    super();
    this.survey = new Survey(terrain,this.night,roads);
    const material = ground(this.survey,this.imagery,this.sun,this.climate,this.shore,this.chart,this.close,this.time,this.tide);
    for (let spacing = 1.25; spacing <= 5120; spacing *= 2) {
      const ring = new Ring(spacing, material);
      this.rings.push(ring);
      this.add(ring);
    }
    this.ocean=ocean(this.time,this.survey,this.sun);
    this.add(this.ocean);
  }

  get overviewReady() { return this.survey.ready; }

  update(x:number,z:number,range:number,sun?:THREE.Vector3,night=0,elapsed=0,tide=0) {
    this.tide.value=tide;
    // The Bay uses bathymetry with a separate sea plane. Under streamed
    // tiles keep that plane below ebb level, out of inland water bodies.
    this.ocean.position.y=this.world?Math.min(0,tide-.12):tide;
    const origin=this.world?this.world.position(0,0):inverse(0,0);
    if(sun)this.sun.value.copy(sun);
    this.night.value=night;
    if(typeof document!=="undefined" && !document.hidden)
      this.imagery.update(this.world?this.world.position(x,z):inverse(x,z),origin,range);
    this.survey.update(range);
    if(this.detailMap && range<4200)this.shore.update(this.detailMap,x,z);
    else this.shore.anchor.value.set(0,0,0);
    if(this.detailMap && range<640)this.close.update(this.detailMap,x,z);
    else this.close.anchor.value.set(0,0,0);
    if(this.world)this.chart.update(this.world,x,z);
    this.time.value = elapsed;
    let solid = true;
    for (const ring of this.rings) {
      const step = ring.spacing;
      const span = step * radius;
      // The outer limit sits beyond the local fog and the camera far plane.
      ring.visible = span >= range * .25 && span <= Math.max(80_000, range * 14);
      if (!ring.visible) continue;
      const cx = anchor(x, step), cz = anchor(z, step);
      const dx = (anchor(x, step / 2) - cx) / step;
      const dz = (anchor(z, step / 2) - cz) / step;
      const key = solid ? 100 : dx + dz * 10;
      let index = this.indices.get(key);
      if (!index) {
        index = topology(dx, dz, solid);
        this.indices.set(key, index);
      }
      ring.move(this.terrain, cx, cz, index, this.urban,origin,this.world);
      solid = false;
    }
  }
}
