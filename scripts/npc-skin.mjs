// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// node scripts/npc-skin.mjs SYSTEM_ASSETS_ZIP SKINS02_ZIP
// CC0 MakeHuman system assets and Mindfront's African middle-aged male
// skin normal and specular maps from the CC0 skins02 pack.
// https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
// https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { archive, output, systemHash } from "./npc-assets.mjs";

const files=[
  "skins/young_caucasian_female2/young_lightskinned_female_diffuse2.png",
  "skins/young_caucasian_male2/young_lightskinned_male_diffuse2.png",
  "skins/young_african_female/young_darkskinned_female_diffuse.png",
  "skins/young_african_male/young_darkskinned_male_diffuse.png",
  "skins/young_asian_female/young_lightskinned_female_diffuse3.png",
  "skins/young_asian_male/young_lightskinned_male_diffuse3.png",
  "skins/young_african_female/young_darkskinned_female_diffuse.png",
  "skins/young_african_male/young_darkskinned_male_diffuse.png",
  "skins/middleage_caucasian_female/middleage_lightskinned_female_diffuse.png",
  "skins/middleage_caucasian_male/middleage_lightskinned_male_diffuse.png",
  "skins/middleage_african_female/middleage_darkskinned_female_diffuse.png",
  "skins/middleage_african_male/middleage_darkskinned_male_diffuse.png",
  "skins/old_caucasian_female/old_lightskinned_female_diffuse.png",
  "skins/old_caucasian_male/old_lightskinned_male_diffuse.png",
  "skins/old_african_female/old_darkskinned_female_diffuse.png",
  "skins/old_african_male/old_darkskinned_male_diffuse.png"
];
const neutral=archive(process.argv[2],systemHash,path=>files.includes(path));
const folder="skins/mindfront_skin_male_african_middleage/skin_male_african_middleage_";
const detail=archive(process.argv[3],"1613f1ef3afca53094511d26620ed7cf1d2dedc29ed3d384d60bdebe250698ae",
  file=>file===folder+"NRM.png" || file===folder+"SPEC.png");
const crop={left:1504,top:802,width:512,height:512};
async function face(bytes) {
  const {data,info}=await sharp(bytes).extract(crop).toColourspace("srgb").removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(info.channels,3);
  return data;
}

const clamp=x=>Math.max(0,Math.min(255,Math.round(x)));
// Calibrate to the median of two malar patches in the shared UV layout.
// Log ratios preserve hue and local contrast while the browser controls
// pigmentation independently of age, face shape, and source material.
async function albedo(bytes) {
  const image=await face(bytes);
  for(let k=0;k<3;k++) {
    const patch=[];
    for(const centre of [170,342]) for(let v=centre-19;v<centre+19;v++)
      for(let u=257;u<291;u++) patch.push(image[3*(v*512+u)+k]);
    patch.sort((a,b)=>a-b);
    const median=patch[Math.floor(patch.length/2)];
    assert.ok(median>10);
    for(let i=k;i<image.length;i+=3) {
      const ratio=((image[i]+14)/(median+14))**2.4;
      image[i]=clamp(128+Math.log2(ratio)*38);
    }
  }
  return image;
}

const tiles=[];
for(const [i,file] of files.entries()) {
  const input=await albedo(neutral[file]);
  tiles.push({input,raw:{width:512,height:512,channels:3},left:(i%4)*512,top:Math.floor(i/4)*512});
}
const atlas=await sharp({create:{width:2048,height:2048,channels:3,background:"black"}})
  .composite(tiles).webp({quality:94,effort:5,smartSubsample:true}).toBuffer();
writeFileSync(new URL("complexions.webp",output),atlas);

// Share the tangent slopes and regional specular response. Keep the slopes
// independent of skin tone. Lossless compression prevents chroma subsampling
// from shifting the direction of the highlights at pores and lip creases.
const slopes=await face(detail[folder+"NRM.png"]);
const shine=await face(detail[folder+"SPEC.png"]);
for(let i=2;i<slopes.length;i+=3) slopes[i]=shine[i];
const relief=await sharp(slopes,{raw:{width:512,height:512,channels:3}}).webp({lossless:true,effort:5}).toBuffer();
writeFileSync(new URL("skin-relief.webp",output),relief);
console.log("complexions.webp",atlas.length,"skin-relief.webp",relief.length);
