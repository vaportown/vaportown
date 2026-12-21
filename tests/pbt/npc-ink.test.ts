import assert from "node:assert/strict";
import { it } from "node:test";
import { inkShot } from "../../apps/web/src/npc/fitness-inspect.ts";
import { landmarks } from "../../apps/web/src/npc/fitness-camera.ts";
import { plan, layout, sheet } from "../../apps/web/src/npc/fitness-ink-map.ts";
import { cleanInscription, inkOptions, inscribe, inscription, layers, lettering, tattooKey, unmarked, wordLimit } from "../../apps/web/src/npc/fitness-ink-presets.ts";
import { poseLink, readPose } from "../../apps/web/src/npc/fitness-link.ts";
import { castMember, profile, traits, type Profile } from "../../apps/web/src/npc/roster.ts";

it("fits every coverage, placement, and size into the allotted ink texture with isolated gutters",()=>{
  assert.deepEqual(plan(unmarked),[]);
  assert.equal(layout([]),undefined);
  let total=0;
  function verify(p:Profile) {
    const panels=plan(p);
    const {tiles,scale,width,height}=layout(panels)!;
    assert.ok(width<=2560 && height<=2560 && width*height<=4110000 && scale>1.11);
    assert.equal(tiles.length,panels.length);
    for(const a of tiles) {
      const {x,y,panel}=a;
      const {w,h}=panel;
      assert.equal(sheet[panel.id]![0],w);
      assert.ok(x>=10 && y>=10 && (x+w+10)*scale<=width && (y+h+10)*scale<=height);
      for(const mark of panel.marks) {
        assert.ok(mark.x>=0 && mark.x<w && mark.y>=0 && mark.y<=h);
        assert.ok(mark.diameter>0 && mark.diameter<w);
        assert.ok(mark.palette>=0 && mark.palette<inkOptions.inkPalette.length);
        assert.ok(Number.isFinite(mark.angle));
        total++;
      }
      for(const b of tiles) if(b!==a) {
        assert.ok(b.x+b.panel.w+20<=x || x+w+20<=b.x || b.y+b.panel.h+20<=y || y+h+20<=b.y);
      }
    }
  }
  const base=profile(2,0);
  for(const [ink] of inkOptions.ink.entries()) for(const [markSite] of inkOptions.markSite.entries()) {
    const i=ink*inkOptions.markSite.length+markSite;
    verify({...base,ink,markSite,mark:i%(inkOptions.mark.length-1)+1,markInk:i%inkOptions.markInk.length,
      markAngle:i%inkOptions.markAngle.length,markOffset:i%inkOptions.markOffset.length,markSize:i%inkOptions.markSize.length,
      mark2:3,mark2Site:(markSite+15)%inkOptions.markSite.length,mark3:13,mark3Site:17});
  }
  assert.equal(total,3*inkOptions.ink.length*inkOptions.markSite.length);
  assert.deepEqual(plan({...base,ink:1}).map(p=>p.id),[2]);
  assert.deepEqual(plan({...base,ink:2}).map(p=>p.id),[3]);
  assert.equal(plan({...base,ink:16,mark:2,markSite:15}).length,sheet.length);
});

it("preserves separate designs on the same limb and ignores dormant settings",()=>{
  const p={...profile(4,1),mark:2,markSite:0,mark2:19,mark2Site:2,mark3:27,mark3Site:4};
  const panel=plan(p);
  assert.equal(panel.length,1);
  assert.equal(panel[0]!.id,2);
  const marks=panel[0]!.marks;
  assert.deepEqual(marks.map(m=>m.design),["Dragon","Mandala","Lettering"]);
  assert.ok(marks[0]!.y<marks[1]!.y && marks[1]!.y<marks[2]!.y);
  const first=tattooKey(p);
  const changed={...p,motion:5,skin:0,inkSeed:6,face:3,inkArt:2};
  assert.equal(tattooKey(changed),first);
  assert.notEqual(tattooKey({...p,mark2Angle:6}),first);
  inscribe(p,"Here and now");
  assert.notEqual(tattooKey(p),first);
  const off={...p,...unmarked};
  assert.equal(tattooKey(off),"");
  assert.equal(lettering(off),false);
  for(const id of layers) assert.equal(lettering({...off,[id]:29}),true);
});

it("keeps lettering as one bounded text run through pose links, including on a fully styled cast member",()=>{
  assert.equal(cleanInscription(" e\u0301 \n  絆\u202e\r\n\ud800"),"é 絆");
  assert.equal(cleanInscription("x".repeat(500)),"x".repeat(wordLimit));
  assert.equal(cleanInscription("🜂".repeat(80)),"🜂".repeat(wordLimit));
  assert.equal(inscription(readPose("#view=face&inscription=\t\n")!.profile),"");
  const source=castMember(8,5,1);
  for(const key of Object.keys(traits) as (keyof Profile)[]) source[key]=traits[key].length-1;
  source.mark=29;
  inscribe(source,"🜂".repeat(wordLimit));
  const params=poseLink("detail",8,5,1,source,.335547268241435,.35354565134635);
  for(const key of ["yaw","tilt","zoom","x","y"]) params.set(key,String(.14514881194815));
  for(const [key,value] of Object.entries({zoom:2.01932181332846,lighting:"warehouse",tracking:16,
    duration:4,speed:.25,quality:2,lens:105,aperture:2.8,camera:3,study:1,"kick-target":5,direction:4,kick:3}))
    params.set(key,String(value));
  for(let i=0;i<6;i++) params.append("impact",(1.344499122485125-i*.11381708457921842)+","+.19447162464611392);
  const fragment="#"+params;
  assert.ok(fragment.length<=4096,"Pose length "+fragment.length);
  const restored=readPose(fragment)!;
  assert.deepEqual(source,restored.profile);
  assert.equal(restored.events.length,6);
  const input="<b>細い線 & Calm</b>";
  inscribe(source,input);
  const tag=poseLink("one",8,5,1,source,.3,.12);
  assert.equal(inscription(readPose("#"+tag)!.profile),input);
  inscribe(source,"");
  assert.equal(poseLink("face",8,5,1,source,0,0).has("inscription"),false);
});

it("picks the marked limb even when the opposite hand has a different piece",()=>{
  const base={...profile(0,1),ink:3,mark:1,mark2:17,mark3:9};
  for(const [mark2Site,site] of inkOptions.markSite.entries()) {
    const p={...base,mark2Site};
    const shot=inkShot(p,"mark2");
    const target=landmarks[shot.tracking]![0];
    assert.equal(shot.view,"detail");
    assert.ok(Math.abs(shot.yaw)<=Math.PI);
    if(/^(Left|Right) (wrist|hand|foot|calf|forearm|upper arm|thigh)$/.test(site)) {
      assert.equal(target,site);
      assert.equal(shot.yaw<0,site.startsWith("Left"));
    }
  }
  assert.equal(inkShot({...base,mark:0,ink:16},"mark").view,"one");
  assert.equal(inkShot({...base,mark:0,ink:10},"mark").yaw,Math.PI);
});

it("keeps the site order of saved jewelry and artwork and rejects a broken group",()=>{
  const s=castMember(0,3,0);
  s.leftThumb=1;s.leftThumbGem=10;s.rightWristSize=2;
  s.mark=1;s.markSite=35;s.mark3Offset=2;
  const params=poseLink("face",0,3,0,s,0,0);
  const jewels="10a0"+"0000".repeat(10)+"0002",marks="1z0000"+"030000"+"0a0002";
  assert.equal(params.get("j1"),jewels);
  assert.equal(params.get("i1"),marks);
  for(const bad of [marks.slice(1),marks+"0",marks.replace("z","."),marks.replace("z","_")]) {
    const p=readPose("#view=face&j1="+jewels+"&i1="+bad)!.profile;
    assert.equal(p.mark,0);
    assert.equal(p.leftThumbGem,10);
    assert.equal(p.rightWristSize,2);
  }
  const overridden=readPose("#view=face&i1="+marks+"&mark=4&rightWristSize=1")!.profile;
  assert.equal(overridden.mark,4);
  assert.equal(overridden.markSite,35);
  assert.equal(overridden.rightWristSize,1);
});
