// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {test} from "node:test";
import {City} from "../../apps/web/src/island/region/blocks.ts";
import {TreeSurvey} from "../../apps/web/src/island/region/tree-survey.ts";

test("the Bay tree layer waits for a close visit, backs off after an interruption, and installs once",async t=>{
  const empty={query:()=>[],nearest:()=>undefined};
  const bay=new City({height:()=>0},empty,empty,42);
  const survey=TreeSurvey.decode(Uint8Array.of(83,70,84,49,16,0,0,0,0,0,1,0,0,0,0,0))!;
  assert.ok(survey);
  let time=0;
  t.mock.method(performance,"now",()=>time);
  const first=Promise.withResolvers<TreeSurvey>();
  const second=Promise.withResolvers<TreeSurvey>();
  let attempts=0;
  t.mock.method(TreeSurvey,"load",()=>++attempts===1?first.promise:second.promise);
  const install=t.mock.method(bay,"refresh");
  const frame=()=>bay.update(0,0,1400);
  bay.update(-24000,0,1400);
  bay.update(0,0,6000);
  assert.equal(attempts,0);
  frame();
  frame();
  assert.equal(attempts,1);
  first.reject(new DOMException("","AbortError"));
  await new Promise(resolve=>setImmediate(resolve));
  time=59999;
  frame();
  assert.equal(attempts,1);
  assert.equal(install.mock.callCount(),0);
  time=60001;
  frame();
  assert.equal(attempts,2);
  second.resolve(survey);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(install.mock.callCount(),1);
  time=180000;
  frame();
  bay.update(0,0,6000);
  assert.equal(attempts,2);
  assert.equal(bay.pending,0);
});
