// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Color, DirectionalLight, HemisphereLight, Vector3 } from "three";
import { lighting, nextDaylight, sunAt } from "../../apps/web/src/island/region/daylight.ts";
import { Imagery, imageTile, imageryPlan, uvOffset } from "../../apps/web/src/island/region/imagery.ts";

const hour=3600000, equinox=Date.UTC(2024,2,20);
const sf={lat:37.77,lon:-122.41}, shanghai={lat:31.235,lon:121.502};
const longitude=fc.integer({min:-180000,max:180000}).map(n=>n/1000);

test("UTC sunlight follows local solar time with east, up, and south as the map axes",()=>{
  const greenwich={lat:0,lon:0};
  assert.ok(sunAt(greenwich,equinox).y<-.99);
  assert.ok(sunAt(greenwich,equinox+12*hour).y>.99);
  // Hour offsets approximate local solar noon, independent of civil time zones.
  for(const [p,noonUTC] of [[sf,20],[shanghai,4],[{lat:-33.86,lon:151.21},2]] as const){
    const noon=equinox+noonUTC*hour;
    assert.ok(sunAt(p,noon-6*hour).x>.99);
    assert.ok(sunAt(p,noon+6*hour).x<-.99);
    const sun=sunAt(p,noon);
    assert.ok(sun.y>.76 && Math.abs(sun.x)<.1);
    assert.ok(sun.z*Math.sign(p.lat)>.48);
    assert.equal(nextDaylight(p,noon-12*hour,48),12);
  }
  assert.equal(nextDaylight(greenwich,equinox,5),0);
  assert.equal(nextDaylight(greenwich,equinox,8),8);
  assert.equal(nextDaylight(greenwich,equinox,0),0);
});

test("polar night stays dark for the entire forecast and swaps hemispheres at the other solstice",()=>{
  for(const sign of [-1,1]){
    const p={lat:90*sign,lon:180};
    const summer=Date.UTC(2024,sign===1?5:11,21),winter=Date.UTC(2024,sign===1?11:5,21);
    for(let i=0;i<24;i++) {
      assert.ok(sunAt(p,summer+i*hour).y>.39);
      assert.ok(sunAt(p,winter+i*hour).y<-.39);
    }
    assert.equal(nextDaylight(p,winter,48),0);
    assert.ok(nextDaylight(p,summer,48)>0);
  }
});

test("a cloud bank softens daylight and midnight extinguishes direct light",()=>{
  const sun=new Vector3(),light=new DirectionalLight(),sky=new HemisphereLight(),horizon=new Color();
  const local=(utc:number,cloud:number)=>lighting(sf,equinox+utc*hour,cloud,sun,light,sky,horizon);
  assert.equal(local(20,0),0);
  const full=light.intensity,ambient=sky.intensity;
  assert.ok(full>0 && sun.y>.76);
  assert.equal(local(20,1),0);
  assert.ok(light.intensity<full && light.intensity>0 && sky.intensity>ambient);
  assert.equal(local(8,0),1);
  assert.equal(light.intensity,0);
  assert.ok(sky.intensity>0 && sky.intensity<ambient);
});

test("sun directions stay normalized at antipodes, through leap days, and across the date line",()=>{
  fc.assert(fc.property(longitude,fc.integer({min:-90000,max:90000}),
    fc.integer({min:0,max:2*366*24*60}),(lon,millidegrees,minute)=>{
      const lat=millidegrees/1000,time=Date.UTC(2023,0,1)+minute*60000;
      const sun=sunAt({lat,lon},time);
      const opposite=sunAt({lat:-lat,lon:lon<0?lon+180:lon-180},time);
      assert.ok(Math.abs(sun.length()-1)<1e-12);
      assert.ok(Math.abs(sun.y+opposite.y)<1e-12);
      assert.ok(sunAt({lat,lon:-180},time).distanceTo(sunAt({lat,lon:180},time))<1e-12);
    }),{examples:[[180,-90000,(Date.UTC(2024,1,29)-Date.UTC(2023,0,1))/60000]],numRuns:300});
});

test("aerial coverage switches by region and altitude and rejects ranges outside the imagery grid",()=>{
  for(const p of [sf,{lat:18.46,lon:-66.12},{lat:21.3,lon:-157.8},{lat:61.2,lon:-149.9}]){
    assert.equal(imageryPlan(p,250)!.national,true);
    assert.equal(imageryPlan(p,8000)!.national,false);
  }
  for(const p of [shanghai,{lat:-22.9,lon:-43.2},{lat:51.5,lon:-.12}])
    assert.equal(imageryPlan(p,250)!.national,false);
  for(const lat of [83.01,-60.01,90,-90,NaN]) assert.equal(imageryPlan({lat,lon:1},50),undefined);
  for(const range of [0,-1,Infinity,NaN]) assert.equal(imageryPlan(sf,range),undefined);
  assert.equal(imageryPlan({lat:0,lon:Infinity},500),undefined);
  const west={lat:0,lon:-179.999},east={lat:0,lon:179.999};
  const delta=uvOffset(west,east);
  assert.ok(Math.abs(delta.u-.002/360)<1e-12 && delta.v===0);
  assert.deepEqual(imageryPlan({lat:0,lon:180},500),imageryPlan({lat:0,lon:-180},500));
});

test("image URLs fetch the center first and wrap adjoining columns inside each provider's matrix",()=>{
  fc.assert(fc.property(longitude,fc.integer({min:-60000,max:83000}),
    fc.integer({min:14,max:220000}),(lon,latitude,range)=>{
      const lat=latitude/1000;
      const {row,col,n,national,tiles}=imageryPlan({lat,lon},range)!;
      const zoom=Math.log2(n);
      assert.ok(Number.isInteger(zoom) && zoom>=8 && zoom<=(national?16:14));
      const center=lon===180?-180:lon;
      assert.ok(col>=0 && col<n && 360*col/n-180-1e-9<=center && center<360*(col+1)/n-180+1e-9);
      const tileLat=(y:number)=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
      assert.ok(tileLat(row)+1e-9>=lat && lat>=tileLat(row+1)-1e-9);
      assert.equal(tiles.length,9);
      assert.equal(new Set(tiles.map(t=>t.url)).size,9);
      assert.equal(tiles[0]!.i,1);
      assert.equal(tiles[0]!.j,1);
      for(const {url,i,j} of tiles){
        const address=new URL(url);
        const x=(col+i-1+n)%n,y=row+j-1;
        assert.ok(x>=0 && x<n && y>=0 && y<n);
        if(national){
          assert.equal(address.origin,"https://basemap.nationalmap.gov");
          assert.ok(address.pathname.endsWith("/tile/"+zoom+"/"+y+"/"+x));
        }else{
          assert.equal(address.origin,"https://wmts.terrascope.be");
          const params=address.searchParams;
          assert.equal(params.get("TILEMATRIX"),String(zoom));
          assert.equal(params.get("TILECOL"),String(x));
          assert.equal(params.get("TILEROW"),String(y));
        }
      }
    }),{examples:[[-180,0,50],[179.999,0,100],[sf.lon,37770,50],[0,83000,220000]],numRuns:180});
});

test("an unavailable national center switches to the global mosaic and cancels old neighbors",async t=>{
  const source=new Imagery(),toronto={lat:43.64,lon:-79.38};
  const requested:URL[]=[],signals:AbortSignal[]=[];
  t.mock.method(globalThis,"fetch",async(url:string,options:RequestInit)=>{
    requested.push(new URL(url));
    signals.push(options.signal!);
    if(requested.length===1)return new Response(null,{status:404});
    return new Promise<Response>((_,reject)=>options.signal!.addEventListener("abort",()=>reject(Error("canceled"))));
  });
  source.update(toronto,toronto,150,0);
  source.update(toronto,toronto,150,240);
  await new Promise<void>(resolve=>setImmediate(resolve));
  assert.equal(requested[0]!.searchParams.get("blankTile"),"false");
  source.update(toronto,toronto,150,250);
  assert.ok(signals[1]!.aborted && signals[2]!.aborted);
  source.update(toronto,toronto,150,510);
  assert.equal(requested[3]!.hostname,"wmts.terrascope.be");
  source.stop();
  assert.ok(signals.slice(1).every(s=>s.aborted));
  assert.equal(source.credit,"");
});

test("imagery rejects unavailable, mislabeled, and oversized bodies before decoding",async t=>{
  let reply:Response;
  t.mock.method(globalThis,"fetch",async()=>reply);
  const get=()=>imageTile("https://example.invalid/tile",new AbortController().signal,4);
  for(reply of [new Response(null,{status:204}),new Response(null,{status:503}),
    Response.json({error:"no data"}),new Response("<html>")]){
    await assert.rejects(get(),/Imagery unavailable/);
  }
  let canceled=false;
  const stream=new ReadableStream({
    start(c){c.enqueue(new Uint8Array(40));c.enqueue(new Uint8Array(41));},
    cancel(){canceled=true;},
  });
  reply=new Response(stream,{headers:{"content-type":"image/png"}});
  await assert.rejects(get(),/Oversized/);
  assert.equal(canceled,true);
});

test("completed decodes release incorrectly sized or canceled tiles and keep valid imagery",async t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,"createImageBitmap");
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,"createImageBitmap",previous);
    else Reflect.deleteProperty(globalThis,"createImageBitmap");
  });
  const controller=new AbortController();
  let closed=0,width=4,cancel=false;
  Object.defineProperty(globalThis,"createImageBitmap",{configurable:true,value:async(blob:Blob)=>{
    assert.equal(blob.size,80);
    assert.equal(blob.type,"image/jpeg");
    if(cancel)controller.abort();
    return {width,height:4,close(){closed++;}};
  }});
  t.mock.method(globalThis,"fetch",async(_url:string,init:RequestInit)=>{
    assert.equal(init.signal,controller.signal);
    assert.equal(init.credentials,"omit");
    assert.equal(init.redirect,"error");
    assert.equal(init.referrerPolicy,"no-referrer");
    return new Response(new Uint8Array(80),{headers:{"content-type":"image/jpeg"}});
  });
  const get=()=>imageTile("https://example.invalid/tile",controller.signal,4);
  const image=await get();
  assert.equal(closed,0);
  image.close();
  width=3;
  await assert.rejects(get(),/Invalid imagery/);
  assert.equal(closed,2);
  width=4;cancel=true;
  await assert.rejects(get(),/Invalid imagery/);
  assert.equal(closed,3);
});
