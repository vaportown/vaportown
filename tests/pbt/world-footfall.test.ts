// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { Footfall } from "../../apps/web/src/island/region/footfall.ts";

const centre={lat:-37.811,lon:144.964},away={lat:-33.862,lon:151.21};
const minute=60000,end=Date.parse("2026-12-21T04:26:00Z");
const stamp=(n:number)=>new Date(end+n*minute).toISOString().replace(".000Z","+00:00");
const observed=(n:number)=>({results:[{sensing_datetime:stamp(n)}]});
const site=(location_id:number)=>({location_id,longitude:centre.lon,latitude:centre.lat,location_type:"Outdoor",status:"A"});
const row=(location_id:number)=>({location_id,minutes:2,samples:2,first:stamp(-15),latest:stamp(-1),low:12,high:18,passages:30});
function fixture(sites:unknown,rows:unknown){
  const requests:URL[]=[];
  let now=end+4*minute;
  const feed=new Footfall(()=>now,async(url,init)=>{
    const u=new URL(url);
    requests.push(u);
    assert.equal(u.origin,"https://data.melbourne.vic.gov.au");
    assert.equal(init.credentials,"omit");
    assert.equal(init.referrerPolicy,"no-referrer");
    assert.equal(init.redirect,"error");
    return Response.json(u.pathname.endsWith("/records")?observed(-1):u.pathname.includes("sensor-locations")?sites:rows);
  });
  return {feed,requests,time:()=>now,advance:(n:number)=>{now+=n*minute;}};
}

test("outdoor crossings use a full 15-minute denominator, even with sparse source minutes",async()=>{
  const {feed,requests,time}=fixture([site(1),{...site(2),location_type:"Indoor"},{...site(3),status:"I"},
    {...site(4),longitude:0},site(5),site(5)],Array.from({length:6},(_,i)=>row(i+1)));
  await feed.update(centre,time());
  assert.deepEqual(feed.counts,[{...centre,perMinute:2}]);
  assert.match(feed.description,/04:26 UTC/);
  assert.equal(requests.length,3);
  const aggregate=requests.find(u=>u.searchParams.has("group_by"))!;
  assert.equal(aggregate.searchParams.get("where"),
    "sensing_datetime>=date'2026-12-21T04:11:00.000Z' and sensing_datetime<date'2026-12-21T04:26:00.000Z'");
  assert.equal(aggregate.searchParams.get("limit"),"192");
  const revision=feed.revision;
  for(let i=0;i<100;i++)feed.update(centre,time());
  assert.equal(feed.revision,revision);
  assert.equal(requests.length,3);
});

test("duplicate groups, false bounds, invalid dates, and impossible totals cannot drive crowds",async()=>{
  const bad=[{...row(1),samples:3},{...row(2),minutes:0},{...row(3),latest:stamp(0)},
    {...row(4),first:stamp(-16)},{...row(5),latest:"2026-12-21 04:25"},
    {...row(6),passages:"30"},{...row(7),low:-5},{...row(8),high:20000},
    {...row(9),passages:400},row(10),row(10),{...row(11),minutes:16,samples:16},null];
  for(const data of [bad,null,[...Array(191).fill(null),row(1)]]){
    const {feed,time}=fixture(Array.from({length:11},(_,i)=>site(i+1)),data);
    await feed.update(centre,time());
    assert.equal(feed.counts.length,0);
    assert.match(feed.description,/Simulated.*No recent/);
  }
});

test("no network away or in forecast, immediate fallback on travel and expiry, cooldown survives stop",async()=>{
  const {feed,requests,time,advance}=fixture([site(1),site(2)],[row(1),{...row(2),latest:stamp(-10)}]);
  await feed.update(away,time());
  await feed.update(centre,time()+1);
  await feed.update(centre,NaN);
  assert.equal(requests.length,0);
  await feed.update(centre,time());
  assert.equal(feed.counts.length,2);
  const revision=feed.revision;
  feed.update(centre,time()+3600000);
  assert.ok(feed.revision>revision);
  assert.equal(feed.counts.length,0);
  assert.match(feed.description,/Simulated/);
  feed.update(centre,time());
  assert.equal(feed.counts.length,2);
  feed.update(away,time());
  assert.equal(feed.description,"");
  assert.equal(feed.counts.length,0);
  feed.stop();
  advance(9.99);
  feed.update(centre,time());
  assert.equal(requests.length,3);
  advance(.02);
  await feed.update(centre,time());
  assert.equal(requests.length,6);
  advance(7);
  await feed.update(centre,time());
  assert.equal(feed.counts.length,1);
  advance(9);
  await feed.update(centre,time());
  assert.equal(feed.counts.length,0);
  assert.match(feed.description,/No recent/);
});

test("skip the inventory and aggregate for future, stale, unreadable, or oversized responses",async()=>{
  for(const data of [observed(0),observed(1),observed(-31),{}, "x".repeat(66000),null]){
    let calls=0;
    const feed=new Footfall(()=>end,async()=>{
      calls++;
      if(!data)throw Error("offline");
      return typeof data==="string"?new Response(data):Response.json(data);
    });
    await feed.update(centre,end);
    assert.equal(calls,1);
    assert.equal(feed.counts.length,0);
    assert.match(feed.description,/Simulated/);
  }
});

test("a late reply after departure cannot restore counts or start another request",async()=>{
  let calls=0,signal:AbortSignal|null|undefined;
  const deferred=Promise.withResolvers<Response>();
  const feed=new Footfall(()=>end,async(_,init)=>{
    calls++;signal=init.signal;
    return deferred.promise;
  });
  const pending=feed.update(centre,end);
  feed.update(away,end);
  assert.ok(signal?.aborted);
  deferred.resolve(Response.json(observed(-1)));
  await pending;
  assert.equal(calls,1);
  assert.equal(feed.description,"");
  assert.equal(feed.counts.length,0);
  assert.equal(feed.revision,0);
});
