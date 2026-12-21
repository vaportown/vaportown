// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run node scripts/npc-lighting.mjs STUDIOS PLACES with CC0 Radiance files
// from https://polyhaven.com/a/NAME saved as NAME.hdr in each folder.
// Studios use the 1K download. Locations share one 4K capture between the
// low-resolution light probe and the higher resolution camera plate.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { FloatType } from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import sharp from "sharp";
import { output, writeAsset } from "./npc-assets.mjs";

const sources=[
  ["studio_small_08","f6a989f89432eb4eee3191364a9c1ceed195c4ec3544173a3c04fd96cb91d0ba"],
  ["artist_workshop","f6da9025acadb1149c973fe2bef53d55f4e7144285a87ec1a357520fbcad4767"],
  ["ferndale_studio_08","28d8b17e014d4b1ae2491958381edd6f4595b3484cad3263f73482d497500a0d"],
  ["studio_country_hall","3e5b7ed89e94b0d5ab5c2e5fd8012a9c89503f10a5690e35481553b0dc802026"],
];
const directory=process.argv[2];
const locations=[
  ["events_hall_interior","0bfe24f3fa328c2c41c8f1bd6b886d86b7d40b51a98aaad5c41a1b703b156496"],
  ["modern_buildings_2","0b3a5c76f84bfc309c03835ba977ac5af520f3b715cde25eaec4aa2c4dfa9c67"],
  ["machine_shop_02","ca4c7ab2e4f1f9cf251da1e9679b48ebdcb4b4cc7ec05113a5a7d2a4d14eff2b"],
  ["ballawley_park","c0fe5e6849d7d18e3c98e71754a4fef8c10b09fad19c209e2990ffc167da7e4f"],
];
const places=process.argv[3];
assert.ok(directory && places,"Supply the studio and location folders");
const w=512,h=w/2,stops=12;

async function radiance([name,hash],location) {
  const block=location ? 8 : 2;
  const bytes=readFileSync(join(location ? places : directory,name+".hdr"));
  assert.equal(createHash("sha256").update(bytes).digest("hex"),hash,name);
  const {data,width,height}=new RGBELoader().setDataType(FloatType).parse(Uint8Array.from(bytes).buffer);
  assert.equal(width,block*w);
  assert.equal(height,block*h);
  // Downsample linear radiance before quantization. Normalize the
  // spherical mean luminance so that changing light preserves exposure.
  const average=new Float64Array(3);
  let area=0;
  for(let y=0;y<height;y++) {
    const solidAngle=Math.sin((y+.5)*Math.PI/height);
    area+=width*solidAngle;
    for(let x=0;x<width;x++) for(let c=0;c<3;c++) {
      average[c]+=data[4*(x+width*y)+c]*solidAngle;
    }
  }
  let luminance=(.2126*average[0]+.7152*average[1]+.0722*average[2])/area;
  if(location) {
    // Keep the direct solar disc from contributing a second hard key to
    // the diffuse illumination. Roll off bright points before filtering
    // and recompute the mean radiance for the same exposure as the studio.
    let sum=0;
    for(let y=0;y<height;y++) {
      const solidAngle=Math.sin((y+.5)*Math.PI/height);
      for(let i=4*y*width;i<4*(y+1)*width;i+=4) {
        const l=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
        const scale=1/(1+l/(150*luminance));
        sum+=solidAngle*l*scale;
        for(let c=0;c<3;c++) data[i+c]*=scale;
      }
    }
    luminance=sum/area;
    // Log-encoded linear RGB. The camera shader inverts this transfer
    // before exposure and tone mapping, including for specular highlights.
    const plate=Buffer.allocUnsafe(width*height*3);
    for(let i=0;i<width*height;i++) for(let c=0;c<3;c++) {
      const v=data[i*4+c]/luminance;
      plate[3*i+c]=Math.min(255,Math.round(255/12*Math.log2(1+64*v)));
    }
    await sharp(plate,{raw:{width,height,channels:3}})
      .webp({quality:90,effort:5,smartSubsample:true}).toFile(fileURLToPath(new URL("location-"+name+".webp",output)));
  }
  const values=new Uint8Array(w*h*3);
  for(let c=0;c<3;c++) for(let y=0;y<h;y++) {
    let last=0;
    for(let x=0;x<w;x++) {
      let sum=0;
      for(let dy=0;dy<block;dy++) {
        const row=4*(block*(x+width*y)+dy*width)+c;
        for(let dx=0;dx<block;dx++) sum+=data[row+4*dx];
      }
      const light=sum/(block*block)/luminance;
      // Twelve values per stop, twenty-one stops, zero reserved for black.
      const code=Math.min(255,Math.max(0,Math.round(111+stops*Math.log2(light))));
      values[(c*h+y)*w+x]=code-last;
      last=code;
    }
  }
  return [name,values];
}
const captures=[];
for(const source of sources) captures.push(await radiance(source,false));
for(const source of locations) captures.push(await radiance(source,true));
writeAsset("lighting.bin",{format:"npc-lighting-1",vertices:w,skin:h,unit:stops},captures);
