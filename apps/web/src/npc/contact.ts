// Illustrative parameters for a normalized load, not material measurements.
export function tissue(x: number, y: number, z: number, movement: string, angle: number) {
  const arm = Math.abs(x) > .215 && y > 1;
  const leg = y < .86;
  const hard = y > 1.47 || y < .125 || (leg && Math.abs(y - .513) < .054) ||
    (arm && Math.abs(y - 1.21) < .035) || (leg && y < .48 && z > .052);
  const region = y > 1.47 ? "Head" : y < .125 ? "Foot" : arm ?
    (y > 1.245 ? "Upper arm" : y > 1.175 ? "Elbow" : "Forearm and hand") :
    leg ? (y > .567 ? "Thigh" : y > .459 ? "Knee" : z > .052 ? "Shin" : "Calf") :
    y < 1.02 ? "Hip" : z < 0 ? "Back" : y < 1.23 ? "Abdomen" : "Upper torso";
  const active = (movement === "squat" && leg) || (movement !== "squat" && arm);
  const effort = active ? Math.sin(angle * Math.PI / 180) : 0;
  return {
    region,
    compliance: hard ? .0015 : (arm ? .009 : leg ? .013 : .016) / (1 + .65 * effort),
    frequency: hard ? 15 : 5 + 2 * effort,
    damping: hard ? .86 : .35 + .15 * effort,
    radius: hard ? .045 : arm ? .067 : .098,
  };
}

export type Material = ReturnType<typeof tissue>;

// Two coupled damped oscillators represent surface and deeper motion.
// Use a fixed integration step so release timing doesn't depend on display Hz.
export class Contact {
  depth = 0;
  inner = 0;
  private speed = 0;
  private innerSpeed = 0;

  step(m: Material, load: number) {
    const target = m.compliance * (Number.isFinite(load) ? Math.min(1, Math.max(0, load)) : 0);
    const w = 2 * Math.PI * m.frequency;
    const coupling = .45 * w * w * (this.depth - this.inner);
    this.speed += (w * w * (target - this.depth) - coupling - 2 * m.damping * w * this.speed) / 240;
    this.innerSpeed += (coupling - .35 * w * w * this.inner - .63 * w * this.innerSpeed) / 240;
    this.depth += this.speed / 240;
    this.inner += this.innerSpeed / 240;
  }
}
