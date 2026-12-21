// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {gzipSync} from "node:zlib";
import fc from "fast-check";
import {streetSpecimen} from "../../apps/web/src/island/region/botany.ts";
import {project} from "../../apps/web/src/island/region/coordinates.ts";
import {gardens} from "../../apps/web/src/island/region/gardens.ts";
import {Blocks} from "../../apps/web/src/island/region/mesh.ts";
import {blockSize,TreeSurvey,treeForms} from "../../apps/web/src/island/region/tree-survey.ts";

const fixture=(u:number,v:number,form:number,size:number)=>{
  const bytes=Buffer.alloc(16);
  bytes.write("SFT1");
  bytes.writeUInt32LE(bytes.length,4);
  bytes.writeInt8(-1,8);
  bytes.writeUInt16LE(1,10);
  bytes.writeUInt32LE((u|v<<10|form<<20|size<<25)>>>0,12);
  return bytes;
};

test("quarter-metre coordinates stay inside their owner, including negative tile edges",()=>{
  fc.assert(fc.property(fc.integer({min:0,max:1023}),fc.integer({min:0,max:1023}),
    fc.integer({min:0,max:31}),fc.integer({min:0,max:127}),(u,v,form,size)=>{
      const bytes=fixture(u,v,form,size);
      const survey=TreeSurvey.decode(bytes);
      if(u>=4*blockSize || v>=4*blockSize || form>=treeForms.length){
        assert.equal(survey,undefined);
        return;
      }
      assert.ok(survey);
      let count=0;
      survey.visit(-1,0,(x,z,f,s)=>{
        assert.deepEqual([x,z,f,s],[-blockSize+u/4,v/4,treeForms[form],size]);
        assert.ok(survey.near(x+1,z,1));
        assert.ok(!survey.near(x+1,z,.99));
        count++;
      });
      survey.visit(0,0,()=>assert.fail("Tree in two tiles"));
      assert.equal(count,1);
      assert.equal(TreeSurvey.decode(bytes.subarray(0,12)),undefined);
    }));
});

test("an interrupted, duplicated or oversized inventory cannot replace procedural trees",async()=>{
  const bytes=fixture(895,23,1,15);
  const copy=Buffer.concat([bytes,bytes.subarray(8)]);
  copy.writeUInt32LE(copy.length,4);
  assert.equal(TreeSurvey.decode(copy),undefined);
  copy.writeUInt16LE(3,10);
  assert.equal(TreeSurvey.decode(copy),undefined);
  assert.equal(await TreeSurvey.from(new Response(null,{status:503})),undefined);
  const compressed=gzipSync(bytes);
  await assert.rejects(TreeSurvey.from(new Response(compressed.subarray(0,-4))));
  const large=gzipSync(Buffer.alloc(800001));
  assert.equal(await TreeSurvey.from(new Response(large)),undefined);
  const good=await TreeSurvey.from(new Response(compressed));
  assert.ok(good?.near(0,23/4,1));
});

test("survey trees reach the ground at each detail while water and occupied sites stay empty",()=>{
  const survey=TreeSurvey.decode(fixture(895,23,1,15))!;
  function draw(detail:number,clear=true,ground=12,cover="paved"){
    const b=new Blocks();
    gardens(b,-224,0,224,{height:()=>ground},[],[],detail,()=>clear,0,undefined,()=>cover,undefined,survey);
    return b.geometry();
  }
  for(const d of [0,1,2]){
    const g=draw(d);
    g.computeBoundingBox();
    assert.ok(g.boundingBox!.min.y<12 && g.boundingBox!.max.y>20);
    assert.equal(draw(d,false).index!.count,0);
    assert.equal(draw(d,true,-2).index!.count,0);
    assert.equal(draw(d,true,1,"sand").index!.count,0);
  }
});

test("smooth indexed crowns keep bounded geometry, finite normals and stable mature height",()=>{
  for(const form of treeForms){
    let height=0;
    for(const d of [0,1,2]){
      const b=new Blocks();
      streetSpecimen(b,[512,12,-417],form,17,d,.21);
      const g=b.geometry();
      const normals=g.getAttribute("normal");
      assert.ok(g.index!.count/3<=[22,80,220][d]!);
      assert.ok(g.index!.array.every(i=>i<normals.count));
      for(let i=0;i<normals.count;i++){
        assert.ok(Math.hypot(normals.getX(i),normals.getY(i),normals.getZ(i))>.99);
      }
      if(form==="plane" && d===2)assert.ok(normals.count<200);
      g.computeBoundingBox();
      const y=g.boundingBox!.max.y;
      if(height)assert.ok(Math.abs(y-height)<.5);
      height=y;
      g.dispose();
    }
  }
});

test("the San Francisco inventory retains distinct fig, plane, and box plantings near Alamo Square",async()=>{
  const bytes=readFileSync("apps/web/public/world-data/street-trees-sf-v1.bin");
  assert.ok(bytes.length<500_000);
  const survey=await TreeSurvey.from(new Response(bytes));
  assert.ok(survey);
  const p=project(-122.4327,37.77625);
  let total=0;
  const local=new Map<string,number>();
  for(let i=-50;i<=24;i++)for(let j=-25;j<=51;j++){
    survey.visit(i,j,(x,z,form)=>{
      total++;
      if(Math.hypot(x-p.x,z-p.z)<=250)local.set(form,(local.get(form)??0)+1);
    });
  }
  assert.ok(total>100_000);
  for(const form of ["plane","fig","box"])assert.ok((local.get(form)??0)>35);
});
