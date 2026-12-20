// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Act } from "./model";
import type { Ride } from "./rides";

const unit = (value: number) => Math.max(0, Math.min(1, value || 0));
const follow = (param: AudioParam, value: number, time: number, ease = .12) => {
  param.cancelScheduledValues(time);
  param.setTargetAtTime(value, time, ease);
};

/** Create the graph only after a user gesture. All the environmental voices
 * share one local noise buffer and listen through different bands. */
function voices(context: AudioContext) {
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  const level = () => {
    const node = context.createGain();
    node.gain.value = 0;
    node.connect(master);
    return node;
  };
  const noise = context.createBuffer(1, Math.floor(context.sampleRate * 5.7), context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const band = (offset: number, hz: number, pan: number) => {
    const source = context.createBufferSource(), filter = context.createBiquadFilter();
    const stereo = context.createStereoPanner(), volume = level();
    source.buffer = noise;
    source.loop = true;
    filter.type = "bandpass";
    filter.frequency.value = hz;
    filter.Q.value = .76;
    stereo.pan.value = pan;
    source.connect(filter).connect(stereo).connect(volume);
    source.start(0, offset);
    return { gain: volume.gain, frequency: filter.frequency };
  };
  const tone = (type: OscillatorType) => {
    const source = context.createOscillator(), volume = level();
    source.type = type;
    source.connect(volume);
    source.start();
    return { gain: volume.gain, frequency: source.frequency };
  };
  return {
    context, master, noise,
    breeze: band(0, 340, -.3),
    shore: band(1.83, 940, .35),
    rain: band(3.1, 4100, -.12),
    embers: band(4.96, 1700, .17),
    motor: tone("triangle"), harmonic: tone("sine"),
  };
}

export class Soundscape {
  private audio: ReturnType<typeof voices> | undefined;
  private switching = false;
  private muted = true;
  private last = -1;
  private hit = -1;

  async toggle(): Promise<boolean> {
    if (this.switching) return !!this.audio;
    this.switching = true;
    let context: AudioContext | undefined;
    try {
      if (this.audio) {
        this.quiet();
        context = this.audio.context;
        this.audio = undefined;
        // Let the release finish before retiring all sources and their buffer.
        await new Promise(resolve => setTimeout(resolve, 80));
        await context.close();
        return false;
      }
      context = new AudioContext({ latencyHint: "interactive" });
      await context.resume();
      this.audio = voices(context);
      this.hit = this.last = -1;
      this.muted = true;
      return true;
    } catch {
      if (context && context.state !== "closed") await context.close().catch(() => {});
      return false;
    } finally {
      this.switching = false;
    }
  }

  quiet() {
    if (!this.audio || this.muted) return;
    follow(this.audio.master.gain, 0, this.audio.context.currentTime, .012);
    this.muted = true;
  }

  update(ride: Ride | null, speed: number, throttle: number, wind: number, storm: number, water: number, fire: number) {
    const a = this.audio;
    if (!a) return;
    const t = a.context.currentTime;
    if (this.muted) {
      follow(a.master.gain, .32, t, .07);
      this.muted = false;
    }
    // Smooth changes in the audio clock even when the drawing rate falls.
    if (t - this.last < .04) return;
    this.last = t;
    const motion = unit(Math.abs(speed) / (ride === "skiff" ? 19 : 32));
    const pedal = unit(Math.abs(throttle)), squall = unit(storm / 110);
    const gust = .68 + .21*Math.sin(.74*t) + .11*Math.sin(1.71*t + .7);
    const air = unit(wind / 32 + (ride === "glider" ? .65 : .18)*motion);
    follow(a.breeze.frequency, 180 + 460*air*gust, t);
    follow(a.breeze.gain, (.064 + .34*air + .06*squall)*gust, t);
    const wave = .5 + .5*Math.sin(t*1.26 + .54*Math.sin(.31*t));
    const wash = ride === "skiff" ? .48 + .52*motion : ride === "glider" ? 0 : unit(water / 2);
    follow(a.shore.frequency, 590 + 670*wave + (ride === "skiff" ? 830*motion : 0), t);
    follow(a.shore.gain, wash*(.046 + .12*wave*wave + .065*motion), t);
    follow(a.rain.gain, squall*(.076 + gust*.036), t);
    const crackle = Math.max(0, Math.sin(17*t) * Math.sin(23.3*t));
    follow(a.embers.gain, unit(fire / 70)*(.022 + .09*crackle), t, .024);
    const airborne = ride === "glider", afloat = ride === "skiff";
    const rpm = (airborne ? 66 : afloat ? 58 : 43) + (afloat ? 84 : 62)*motion + pedal*21;
    const engine = !ride ? 0 : airborne ? .052*pedal : .035 + .041*pedal + .022*motion;
    follow(a.motor.frequency, rpm, t, .078);
    follow(a.harmonic.frequency, rpm*(afloat ? 3.013 : 2.009), t, .081);
    follow(a.motor.gain, engine, t);
    follow(a.harmonic.gain, engine*(.21 + .084*pedal), t);
  }

  tap(material: number) {
    const a = this.audio;
    if (!a || this.muted) return;
    const ctx = a.context, t = ctx.currentTime;
    if (t - this.hit < .06) return;
    this.hit = t;
    const water = material === Act.water, glass = material === Act.glass;
    const loose = material === Act.sand || material === Act.soil || material === Act.dig || material === Act.seeds;
    const start = (glass ? 990 : water ? 350 : material === Act.timber ? 243 : loose ? 106 : 153) * (1 + .04*Math.sin(51*t));
    const duration = glass ? .23 : loose ? .15 : .105;
    const envelope = (gain: GainNode, peak: number) => {
      gain.connect(a.master);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + .004);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    };
    const note = ctx.createOscillator(), ring = ctx.createGain();
    note.frequency.setValueAtTime(start, t);
    note.frequency.exponentialRampToValueAtTime(start * (glass ? .99 : water ? 2.1 : .51), t + duration);
    note.connect(ring);
    envelope(ring, loose ? .061 : glass ? .092 : .16);
    note.start(t);
    note.stop(t + duration);
    const grains = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), rasp = ctx.createGain();
    grains.buffer = a.noise;
    filter.type = "lowpass";
    filter.frequency.value = loose ? 1700 : 3150;
    grains.connect(filter).connect(rasp);
    envelope(rasp, loose ? .4 : .16);
    grains.start(t, t % 5, duration);
  }
}
