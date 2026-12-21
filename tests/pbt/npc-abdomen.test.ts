import assert from "node:assert/strict";
import { it } from "node:test";
import { Vector4 } from "three";
import { abdominalDepth, abdominalRelief, abdominalShape } from "../../apps/web/src/npc/fitness-abdomen.ts";
import { bodyKey } from "../../apps/web/src/npc/fitness-physique.ts";
import { profile, traits } from "../../apps/web/src/npc/roster.ts";

it("keeps each abdominal pattern continuous and locates both columns on the fitted rig",()=>{
  const p={...profile(0,0),build:2,definition:2,core:3,adiposity:1};
  const keys=new Set<string>(),differences=new Set<number>();
  for(let intersections=0;intersections<traits.intersections.length;intersections++) {
    const q={...p,intersections};
    const shape=abdominalShape(q);
    keys.add(bodyKey(q));
    const depth=(x:number,y:number)=>abdominalDepth(shape,.001*x,.001*y)*1000;
    const peak=(side:number)=>{
      let h=1080;
      for(let y=h+1;y<1145;y++) if(depth(40*side*shape.width,y)>depth(40*side*shape.width,h)) h=y;
      const center=depth(40*side*shape.width,h);
      assert.ok(h>1088 && h<1134);
      assert.ok(center>8+depth(0,h) && center>4+depth(74*side*shape.width,h));
      return h;
    };
    differences.add(peak(1)-peak(-1));
    for(let x=-140;x<=140;x+=3) for(let y=950;y<=1240;y+=3) {
      const z=depth(x,y);
      const slope=Math.hypot(depth(x+1,y)-z,depth(x,y+1)-z);
      assert.ok(slope<.57 && Math.abs(z)<15);
    }
  }
  assert.equal(keys.size,traits.intersections.length);
  assert.equal(differences.size,keys.size);
});

it("varies abdominal relief with development and soft tissue independently of the navel",()=>{
  for(const sex of [0,1]) {
    const p={...profile(1,0),sex,build:2,definition:2,adiposity:1};
    const relief=(core:number)=>abdominalShape({...p,core}).tone;
    const subtle=relief(1),moderate=relief(2),strong=relief(3);
    assert.ok(subtle<moderate && moderate<strong);
    assert.ok(abdominalShape(p).tone>moderate);
    let previous=Infinity;
    for(const adiposity of [1,2,3,4]) {
      const tone=abdominalShape({...p,adiposity}).tone;
      assert.ok(tone<previous && tone>=0);
      previous=tone;
    }
    assert.ok(previous<strong*.08);
    const shapes=new Set<string>();
    for(let navel=0;navel<traits.navel.length;navel++) {
      const wall=new Vector4(),bowl=new Vector4();
      abdominalRelief({...p,navel},wall,bowl);
      assert.ok(bowl.toArray().every(Number.isFinite));
      assert.equal(wall.x,abdominalShape(p).tone);
      assert.equal(bodyKey({...p,navel}),bodyKey(p));
      shapes.add(bowl.toArray().join(","));
    }
    assert.equal(shapes.size,traits.navel.length);
  }
});
