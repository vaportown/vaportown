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

// A local tensioned fabric patch over a compliant foundation. Displacements
// are normal to the rest surface; the pinned boundary is outside the press.
export class FabricPatch {
  private static readonly width = 13;
  private readonly displacement = new Float64Array(169);
  private readonly velocity = new Float64Array(169);
  private readonly profile = Float64Array.from({length:169},(_,i) =>
    Math.max(0,1-((i%13-6)**2+(Math.floor(i/13)-6)**2)/36)**3);
  get depth() {return this.displacement[84]!;}

  step(contact: Contact, material: Material, load: number, tension: number) {
    const p=this.displacement, v=this.velocity, n=FabricPatch.width;
    const k=Number.isFinite(tension) ? Math.min(1,Math.max(0,tension)) : 0;
    const pressure=Number.isFinite(load) ? Math.min(1,Math.max(0,load)) : 0;
    let reaction=0;
    for (let y=1;y<n-1;y++) for (let x=1;x<n-1;x++) {
      const i=y*n+x;
      const w=this.profile[i]!;
      const stretch = (p[i-1]!+p[i+1]!-2*p[i]!)*.6 + (p[i-n]!+p[i+n]!-2*p[i]!);
      const compression=Math.max(0,p[i]!-contact.depth*w);
      const force=material.compliance*pressure*w - 6*compression + 3*k*stretch;
      v[i] = v[i]! + (force*1600-62*v[i]!)/240;
      if (i===84) reaction=6*compression/material.compliance;
    }
    for (let i=0;i<p.length;i++) p[i] = p[i]! + v[i]!/240;
    contact.step(material,reaction);
  }

  sample(u:number,v:number) {
    const x=6+6*Math.max(-1,Math.min(1,u)), y=6+6*Math.max(-1,Math.min(1,v));
    const a=Math.min(11,Math.floor(x)), b=Math.min(11,Math.floor(y));
    const row=(i:number)=>this.displacement[i]!*(1-x+a)+this.displacement[i+1]!*(x-a);
    return row(b*13+a)*(1-y+b)+row((b+1)*13+a)*(y-b);
  }
}
