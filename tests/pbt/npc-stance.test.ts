import assert from "node:assert/strict";
import { it } from "node:test";
import { stance } from "../../apps/web/src/npc/stance.ts";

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
