import assert from "node:assert/strict";
import { it } from "node:test";
import { clasp, scanMotions, stance, stepPath, stretch } from "../../apps/web/src/npc/stance.ts";

it("keeps the stretch grip rigid and preserves each scan's own leg lengths", () => {
  assert.throws(()=>stance(.5,"walk",1,undefined,stretch),/Unsupported/);
  for (const id of [stretch,clasp]) {
    const rest=stance(0,"squat",1,undefined,id);
    for (const move of scanMotions(id)) for (let i=0;i<=64;i++) {
      const {targets,pitch,pelvis,shift}=stance(i/64,move,1,undefined,id);
      targets.forEach(({hip,knee,ankle},index)=>{
        const start=rest.targets[index]!;
        assert.ok(Math.abs(hip.distanceTo(knee)-start.hip.distanceTo(start.knee))<1e-6);
        assert.ok(Math.abs(knee.distanceTo(ankle)-start.knee.distanceTo(start.ankle))<1e-6);
        if (id===stretch && index===0) {
          const hand=start.ankle.clone().sub(pelvis).applyQuaternion(pitch).add(pelvis).add(shift);
          assert.ok(ankle.distanceTo(hand)<1e-6);
        }
      });
    }
  }
});

it("keeps the planted foot stationary relative to the belt and closes both swing paths", () => {
  for (const length of [.36,.25]) {
    for (let i=0;i<=100;i++) {
      const t=i/200;
      const foot=stepPath(t,length,.078);
      assert.ok(Math.abs(foot.z + 2*length*t - length/2)<1e-8);
      assert.equal(foot.y,0);
      assert.ok(stepPath(t+.5,length,.078).y >= 0);
    }
    assert.deepEqual(stepPath(0,length,.078),stepPath(1,length,.078));
  }
});

it("preserves captured segment lengths at every range and gait phase", () => {
  const rest = stance(0);
  for (const motion of ["walk","march","calf","pulse","chair","hinge"]) {
    for (const range of [0,.25,.5,.75,1]) for (let i=0;i<=100;i++) {
      stance(i/100,motion,range).targets.forEach(({hip,knee,ankle,flexion},j) => {
        const r=rest.targets[j]!;
        assert.ok(Math.abs(hip.distanceTo(knee)-r.hip.distanceTo(r.knee))<1e-6);
        assert.ok(Math.abs(knee.distanceTo(ankle)-r.knee.distanceTo(r.ankle))<1e-6);
        assert.ok(flexion>0 && flexion<120);
        assert.ok(Math.abs(knee.x-(hip.x+ankle.x)/2)<.075,"knee tracks the foot");
      });
    }
  }
});

it("holds the two asymmetric foot anchors and both segment lengths through the squat", () => {
  const rest = stance(0);
  for (let i = 0; i <= 200; i++) {
    const t = (1 - Math.cos(i * Math.PI / 100)) / 2;
    stance(t).targets.forEach(({hip, knee, ankle}, side) => {
      const start = rest.targets[side]!;
      assert.ok(ankle.equals(start.ankle));
      assert.ok(Math.abs(knee.distanceTo(hip) - start.knee.distanceTo(start.hip)) < 1e-8);
      assert.ok(Math.abs(knee.distanceTo(ankle) - start.knee.distanceTo(start.ankle)) < 1e-8);
      assert.ok(knee.z >= start.knee.z - 1e-8);
    });
  }
  assert.deepEqual(stance(NaN), rest);
  assert.deepEqual(stance(5), stance(1));
});
