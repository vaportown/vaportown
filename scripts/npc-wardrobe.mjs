// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// node scripts/npc-wardrobe.mjs MPFB_FOLDER PACK_FOLDER [collection]
// The source archives in PACK_FOLDER are system.zip (MakeHuman system
// assets) and the CC0 versions of the named packs, e.g. shoes01.zip.
// https://static.makehumancommunity.org/assets/assetpacks.html
// The two Cortu OBJ files have generic MakeClothes exporter headers.
// The pack manifest and Cortu's .mhclo and .mhmat files specify CC0.
// https://static.makehumancommunity.org/assets/assetpacks/pants01.html
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { strFromU8 } from "fflate";
import { archive, output, systemHash, writeAsset } from "./npc-assets.mjs";
import { mannequin, proxy } from "./npc-mhclo.mjs";

const hashes={
  system:systemHash,
  suits01:"2b1d8676f3863b188e9eea98c1d8f234543d54c440e791d92b819f8ee1861f19",
  shirts01:"a5a723b0e84a109bb190fcfeac7f1de4138d875da3e30fe5b3340eac9f38bcd3",
  pants01:"e4e0ec60db34f279be291a83cfd7b342a7c5cf09bb7676682a5f39f4f6ac4ad9",
  dress01:"f49ba54a3c93acd3c3307cc5a96cfc65daf8abfed9212a7e580791d821c9e93a",
  skirts01:"293fa0c15e28e8dcea8dfff20cae31aa4b0d1268a6e6ba0a53a92ebb0f36c882",
  shoes01:"ded3f70428505eabbf1f6d7b5f61196a7366ef20757103d276ad0ed336c35ada",
};

// The third field marks complete outfits with separable lower panels.
const collections={
  tailoring:{width:896,columns:4,rows:3,items:[
    ["suits01","toigo_male_double-breasted_suit",true],
    ["suits01","toigo_female_double-breasted_suit",true],
    ["suits01","toigo_male_suit_tie_and_jacket",true],
    ["suits01","toigo_suit_with_dinner_jacket",true],
    ["system","male_casualsuit05",true],
    ["system","male_worksuit01"],
    ["system","male_casualsuit03",true],
    ["system","female_elegantsuit01",true],
    ["shirts01","toigo_fisherman_sweater"],
    ["shirts01","namuhekam_male_polo_shirt"],
    ["shirts01","toigo_basic_tucked_t-shirt"],
    ["pants01","cortu_cargo_pants"],
  ]},
  daywear:{width:768,columns:3,rows:2,items:[
    ["dress01","toigo_halter_dress_knee_length"],
    ["dress01","toigo_camisole_dress_with_full_skirt"],
    ["skirts01","toigo_long_full_skirt"],
    ["dress01","toigo_shift_dress"],
    ["pants01","toigo_harem_pants"],
    ["pants01","cortu_jeans_shorts"],
  ]},
  footwear:{width:768,columns:3,rows:2,items:[
    ["system","shoes05"],["system","shoes06"],["system","shoes04"],["system","shoes01"],
    ["shoes01","toigo_ankle_boots_male"],["shoes01","toigo_ballet_flats"],
  ]},
};

const model=await mannequin(process.argv[2]);
const unit=15000;
const clamp=x=>Math.min(255,Math.max(0,Math.round(x)));
const path=name=>"clothes/"+name+"/";

async function maps(item,width) {
  const {diffuse,normalmap,bump,ao,specular,specularmap}=item.maps;
  assert.ok(diffuse);
  const rgb=input=>sharp(input).toColourspace("srgb").resize(width,width,{fit:"fill"}).removeAlpha().raw().toBuffer();
  const mono=input=>sharp(input).resize(width,width,{fit:"fill"}).greyscale().removeAlpha().raw().toBuffer();
  const albedo=await rgb(diffuse);
  const relief=normalmap ? await rgb(normalmap) : undefined;
  const height=bump ? await mono(bump) : undefined;
  const visibility=ao ? await mono(ao) : undefined;
  const gloss=specular || specularmap ? await mono(specular??specularmap) : undefined;
  const light=new Float32Array(width*width);
  for(let i=0;i<light.length;i++) {
    const shade=visibility ? .52+.48*visibility[i]/255 : 1;
    for(let k=0;k<3;k++) albedo[3*i+k]=clamp(shade*albedo[3*i+k]);
    light[i]=height ? height[i] : (.28*albedo[i*3]+.65*albedo[i*3+1]+.07*albedo[i*3+2])*.37;
  }
  const detail=Buffer.alloc(albedo.length);
  const sample=(x,y)=>light[Math.min(width-1,Math.max(0,y))*width+Math.min(width-1,Math.max(0,x))];
  for(let y=0;y<width;y++) for(let x=0;x<width;x++) {
    const i=y*width+x;
    const u=Math.min(28,Math.max(-28,(sample(x-1,y)-sample(x+1,y))*.62));
    const v=Math.min(28,Math.max(-28,(sample(x,y-1)-sample(x,y+1))*.62));
    // UVs in the panels are top-left. Flip Y on tangent-space source maps.
    detail[3*i]=clamp(relief ? relief[3*i]+u*.28 : 128+u);
    detail[3*i+1]=clamp(relief ? 255-relief[3*i+1]+v*.28 : 128+v);
    detail[3*i+2]=clamp(gloss ? 232-.64*gloss[i] : 200-.11*(Math.abs(u)+Math.abs(v)));
  }
  return [albedo,detail];
}

// Cut on authored seams. Preserve connected collars, cuffs, ties, and
// buttons, even where their vertices sit below a jacket's waistband.
function sections({bind,faces,ids}) {
  const parent=bind.map((_,i)=>i);
  function root(i) {
    while(parent[i]!==i) {
      parent[i]=parent[parent[i]];
      i=parent[i];
    }
    return i;
  }
  for(let i=0;i<faces.length;i+=3) for(let k=1;k<3;k++)
    parent[root(ids[faces[i+k]])]=root(ids[faces[i]]);
  const lower=new Set();
  for(let i=0;i<bind.length;i++) if(bind[i].f[1]<.69) lower.add(root(i));
  assert.equal(lower.size,1);
  const parts=Uint8Array.from(parent,(_,i)=>Number(lower.has(root(i))));
  assert.ok(parts.includes(0));
  return parts;
}

// Keep the authored occlusion mask for opaque layers. MakeClothes
// records base vertex IDs, inclusive ranges, and optional whitespace.
function hidden(bytes) {
  const rows=strFromU8(bytes).split(/^delete_verts\s*$/m)[1];
  const ids=new Set();
  for(const line of (rows??"").split(/\r?\n/)) {
    if(!line.trim()) continue;
    if(!/^[0-9\s-]+$/.test(line)) break;
    for(const [,a,b] of line.matchAll(/(\d+)(?:\s*-\s*(\d+))?/g)) {
      const start=Number(a),end=Number(b??a);
      assert.ok(start<=end && end<model.rest.length);
      for(let i=start;i<=end;i++) ids.add(i);
    }
  }
  return Uint8Array.from(model.order,id=>Number(ids.has(id)));
}

function encode(item,index,blocks,separate,mask) {
  const {bind,ids,faces,uv}=item;
  assert.ok(bind.length>0 && bind.length<65536 && ids.length<65536);
  const points=[],sources=[],weights=[];
  for(const {f,m,links} of bind) {
    points.push(...f,...m.map((v,k)=>v-f[k]));
    // Preserve a sum of 255 even for vertices with four influences.
    const entry=links.map(([,w])=>Math.floor(w*255));
    entry[0]+=255-entry.reduce((s,w)=>s+w,0);
    for(let k=0;k<4;k++) {
      sources.push(links[k]?.[0]??0);
      weights.push(entry[k]??0);
    }
  }
  assert.ok(points.every(n=>Number.isFinite(n) && Math.abs(n*unit)<32767));
  assert.ok(sources.every(n=>n>=0 && n<model.points.length && n<65536));
  const put=(name,data)=>blocks.push([name+":"+index,data]);
  if(mask?.includes(1)) put("inside",mask);
  if(separate) put("lower",sections(item));
  put("position",Int16Array.from(points,n=>Math.round(n*unit)));
  put("anchor",Uint16Array.from(sources));
  put("load",Uint8Array.from(weights));
  put("panel",Uint16Array.from(ids));
  put("uv",Uint16Array.from(uv,v=>Math.round(Math.max(0,Math.min(1,v))*65535)));
  put("index",Uint16Array.from(faces));
}

for(const [key,{width,columns,rows,items}] of Object.entries(collections)) {
  if(process.argv[4] && key!==process.argv[4]) continue;
  assert.equal(columns*rows,items.length);
  const tiles=[[],[]],blocks=[];
  for(const pack of new Set(items.map(([id])=>id))) {
    const folders=items.filter(([id])=>id===pack).map(([,name])=>path(name));
    const files=archive(join(process.argv[3],pack+".zip"),hashes[pack],file=>folders.some(dir=>file.startsWith(dir)));
    for(const [index,[id,name,separate]] of items.entries()) {
      if(id!==pack) continue;
      const src=path(name)+name+".mhclo";
      const item=proxy(files,src,model);
      console.log(key,index,name,item.ids.length);
      encode(item,index,blocks,separate,key==="footwear" ? undefined : hidden(files[src]));
      const images=await maps(item,width);
      const raw={width,height:width,channels:3};
      for(let k=0;k<2;k++) tiles[k].push({input:images[k],raw,left:(index%columns)*width,top:Math.floor(index/columns)*width});
    }
  }
  for(const [k,layers] of tiles.entries()) {
    const atlas=await sharp({create:{width:columns*width,height:rows*width,channels:3,background:"#888888"}})
      .composite(layers).webp({quality:k===0 ? 89 : 92,smartSubsample:true,effort:5}).toBuffer();
    const file=key+(k===0 ? "" : "-detail")+".webp";
    writeFileSync(new URL(file,output),atlas);
    console.log(file,atlas.length);
  }
  writeAsset(key+".bin",{format:"npc-"+key+"-1",vertices:items.length,skin:model.skin,unit},blocks);
}
