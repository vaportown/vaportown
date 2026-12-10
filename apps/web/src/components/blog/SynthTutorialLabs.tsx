// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useRef, useState } from "react";
import { render as renderVaporScore, spectrogram as vaporSpectrogram } from "vapor-music";

const RATE = 44100;
const TAU = Math.PI * 2;

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function midiHz(pitch: number): number {
  return 440 * 2 ** ((pitch - 69) / 12);
}

// PolyBLEP band-limited oscillators matching vapor-music/audio/dsp.mjs
function blep(phase: number, step: number): number {
  if (phase < step) {
    const t = phase / step;
    return t + t - t * t - 1;
  }
  if (phase > 1 - step) {
    const t = (phase - 1) / step;
    return t * t + t + t + 1;
  }
  return 0;
}

function sawWave(phase: number, step: number): number {
  return 2 * phase - 1 - blep(phase, step);
}

function pulseWave(phase: number, step: number, width: number): number {
  let second = phase + 1 - width;
  if (second >= 1) second -= 1;
  return (phase < width ? 1 : -1) + blep(phase, step) - blep(second, step) + 1 - 2 * width;
}

function triWave(phase: number): number {
  return 4 * Math.abs(phase - 0.5) - 1;
}

function createSvf(rate: number) {
  let g = 0, k = 1, a1 = 0, a2 = 0, a3 = 0, ic1 = 0, ic2 = 0;
  const f = {
    low: 0,
    band: 0,
    high: 0,
    set(hz: number, resonance = 0) {
      g = Math.tan((Math.PI * clamp(hz, 12, rate * 0.45)) / rate);
      k = 2 - 1.96 * clamp(resonance, 0, 1);
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
    },
    run(x: number) {
      const v3 = x - ic2;
      const v1 = a1 * ic1 + a2 * v3;
      const v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1;
      ic2 = 2 * v2 - ic2;
      f.low = v2;
      f.band = v1;
      f.high = x - k * v1 - v2;
      return v2;
    },
  };
  f.set(1000, 0);
  return f;
}

function makeAdsr(a: number, d: number, s: number, r: number, held: number) {
  const peakAt = Math.max(1e-4, a);
  const invPeak = 1 / peakAt;
  const invDecay = -1 / Math.max(1e-4, d / 3);
  const span = 1 - s;
  const atRel = held <= peakAt ? held * invPeak : s + span * Math.exp((held - peakAt) * invDecay);
  const invRel = -1 / Math.max(1e-4, r / 4.6);
  return (t: number) => {
    if (t < held) return t <= peakAt ? t * invPeak : s + span * Math.exp((t - peakAt) * invDecay);
    const x = (t - held) * invRel;
    return x < -14 ? 0 : atRel * Math.exp(x);
  };
}

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]!; re[i] = re[j]!; re[j] = tr;
      const ti = im[i]!; im[i] = im[j]!; im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = -TAU / len;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b]! * cr - im[b]! * ci;
        const xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
        const next = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = next;
      }
    }
  }
}

function computeHarmonics(samples: Float32Array, fundamentalHz: number, count = 12) {
  const n = 4096;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((TAU * i) / n);
    re[i] = (samples[i] ?? 0) * w;
  }
  fft(re, im);
  const raw: { harmonic: number; hz: number; mag: number }[] = [];
  let maxMag = 1e-12;
  for (let h = 1; h <= count; h++) {
    const hz = fundamentalHz * h;
    const center = Math.round((hz * n) / RATE);
    let best = 0;
    for (let k = Math.max(1, center - 2); k <= Math.min(n / 2 - 1, center + 2); k++) {
      best = Math.max(best, Math.hypot(re[k]!, im[k]!));
    }
    if (best > maxMag) maxMag = best;
    raw.push({ harmonic: h, hz, mag: best });
  }
  return raw.map((r) => ({
    harmonic: r.harmonic,
    hz: r.hz,
    amplitude: r.mag / maxMag,
    db: 20 * Math.log10(Math.max(1e-6, r.mag / maxMag)),
  }));
}

function triggerScope(samples: Float32Array, fundamentalHz: number, cycles = 2, count = 160) {
  const span = Math.max(8, Math.round((cycles / Math.max(30, fundamentalHz)) * RATE));
  let start = 0;
  for (let i = 0; i < Math.min(samples.length - span - 2, Math.ceil((RATE / fundamentalHz) * 1.5)); i++) {
    if (samples[i]! <= 0 && samples[i + 1]! > 0) {
      start = i;
      break;
    }
  }
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const pos = start + (i / (count - 1)) * (span - 1);
    const idx = Math.floor(pos);
    const frac = pos - idx;
    out[i] = (samples[idx] ?? 0) * (1 - frac) + (samples[idx + 1] ?? 0) * frac;
  }
  return out;
}

// Shared lazy Web Audio playback helper (only allocates AudioContext on user gesture)
let sharedAudioCtx: AudioContext | null = null;
let activeSource: AudioBufferSourceNode | null = null;

function playPcmStereo(left: Float32Array, right?: Float32Array, rate = RATE): void {
  if (typeof window === "undefined") return;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return;
  if (!sharedAudioCtx) sharedAudioCtx = new AudioCtor();
  if (sharedAudioCtx.state === "suspended") void sharedAudioCtx.resume();
  if (activeSource) {
    try {
      activeSource.stop();
    } catch {
      // Ignore already-stopped source
    }
    activeSource = null;
  }
  const r = right ?? left;
  const buf = sharedAudioCtx.createBuffer(2, left.length, rate);
  buf.getChannelData(0).set(left);
  buf.getChannelData(1).set(r);
  const src = sharedAudioCtx.createBufferSource();
  src.buffer = buf;
  const gain = sharedAudioCtx.createGain();
  gain.gain.value = 0.35;
  src.connect(gain);
  gain.connect(sharedAudioCtx.destination);
  src.start();
  activeSource = src;
}

function stopAudio(): void {
  if (activeSource) {
    try {
      activeSource.stop();
    } catch {
      // Ignore
    }
    activeSource = null;
  }
}

const LAB_FRAME_STYLE: React.CSSProperties = {
  borderRadius: 12,
  border: "1px solid var(--rule)",
  background: "#141416",
  color: "#f2f2f0",
  padding: "20px 22px",
  margin: "24px 0",
  fontFamily: "var(--font-mono)",
};

const LAB_HEADER_STYLE: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
  marginBottom: 16,
  paddingBottom: 12,
  borderBottom: "1px solid rgba(242,242,240,0.12)",
};

const CONTROL_ROW_STYLE: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: 10,
  alignItems: "center",
  marginBottom: 14,
};

function pillBtnStyle(active: boolean, color = "#e85d2a"): React.CSSProperties {
  return {
    padding: "6px 12px",
    borderRadius: 7,
    border: `1.5px solid ${active ? color : "rgba(242,242,240,0.2)"}`,
    background: active ? "rgba(232,93,42,0.18)" : "#1c1c1f",
    color: active ? "#f2f2f0" : "rgba(242,242,240,0.75)",
    fontFamily: "var(--font-mono)",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
  };
}

// ─── Lab 1: Interactive Oscillator & Harmonics Explorer ───────────────────
type WaveKind = "sine" | "triangle" | "square" | "saw";

const PIANO_NOTES = [
  { label: "D3", midi: 50 },
  { label: "F3", midi: 53 },
  { label: "A3", midi: 57 },
  { label: "C4", midi: 60 },
  { label: "D4", midi: 62 },
  { label: "F4", midi: 65 },
  { label: "A4", midi: 69 },
] as const;

export function OscillatorHarmonicsLab() {
  const [wave, setWave] = useState<WaveKind>("saw");
  const [pulseWidth, setPulseWidth] = useState(0.5);
  const [midi, setMidi] = useState(57); // A3 = 220 Hz

  const hz = midiHz(midi);

  const { scope, partials } = useMemo(() => {
    const n = 8192;
    const buf = new Float32Array(n);
    const step = hz / RATE;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      buf[i] =
        wave === "sine"
          ? Math.sin(TAU * ph)
          : wave === "triangle"
            ? triWave(ph)
            : wave === "square"
              ? pulseWave(ph, step, pulseWidth)
              : sawWave(ph, step);
      ph += step;
      if (ph >= 1) ph -= 1;
    }
    return {
      scope: triggerScope(buf, hz, 2.2, 160),
      partials: computeHarmonics(buf, hz, 12),
    };
  }, [wave, pulseWidth, hz]);

  function auditionNote(targetMidi: number) {
    setMidi(targetMidi);
    const f = midiHz(targetMidi);
    const dur = 0.72;
    const n = Math.round(dur * RATE);
    const out = new Float32Array(n);
    const step = f / RATE;
    const env = makeAdsr(0.008, 0.16, 0.65, 0.2, 0.45);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const s =
        wave === "sine"
          ? Math.sin(TAU * ph)
          : wave === "triangle"
            ? triWave(ph)
            : wave === "square"
              ? pulseWave(ph, step, pulseWidth)
              : sawWave(ph, step);
      out[i] = s * env(i / RATE) * 0.65;
      ph += step;
      if (ph >= 1) ph -= 1;
    }
    playPcmStereo(out);
  }

  const color =
    wave === "sine"
      ? "#2fa36b"
      : wave === "triangle"
        ? "#38bdf8"
        : wave === "square"
          ? "#d49b27"
          : "#e85d2a";

  const scopePts = Array.from(scope)
    .map((v, i) => `${i === 0 ? "M" : "L"}${(12 + (i / (scope.length - 1)) * 356).toFixed(1)},${(86 - clamp(v, -1, 1) * 62).toFixed(1)}`)
    .join(" ");

  return (
    <div style={LAB_FRAME_STYLE} role="region" aria-label="Interactive oscillator and harmonics lab">
      <div style={LAB_HEADER_STYLE}>
        <div>
          <div style={{ fontSize: 12, color, fontWeight: 700, letterSpacing: "0.06em" }}>
            INTERACTIVE LAB 01 · OSCILLATORS &amp; FOURIER HARMONICS
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
            {wave.toUpperCase()} @ {hz.toFixed(1)} Hz (PolyBLEP anti-aliased)
          </div>
        </div>
        <button
          type="button"
          style={pillBtnStyle(true, color)}
          onClick={() => auditionNote(midi)}
        >
          Play {PIANO_NOTES.find((n) => n.midi === midi)?.label ?? "Note"}
        </button>
      </div>

      <div style={CONTROL_ROW_STYLE}>
        {(["sine", "triangle", "square", "saw"] as const).map((k) => (
          <button
            key={k}
            type="button"
            style={pillBtnStyle(wave === k, color)}
            onClick={() => setWave(k)}
          >
            {k === "saw" ? "Sawtooth" : k === "square" ? "Pulse / Square" : k[0]!.toUpperCase() + k.slice(1)}
          </button>
        ))}

        {wave === "square" && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, marginLeft: 8 }}>
            <span>Duty: {Math.round(pulseWidth * 100)}%</span>
            <input
              type="range"
              min={0.12}
              max={0.88}
              step={0.02}
              value={pulseWidth}
              onChange={(e) => setPulseWidth(Number(e.target.value))}
            />
          </label>
        )}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 16,
          marginBottom: 14,
        }}
      >
        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <line x1={12} y1={86} x2={368} y2={86} stroke="rgba(242,242,240,0.12)" strokeDasharray="4 5" />
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>OSCILLOSCOPE (2.2 CYCLES)</text>
          <path d={scopePts} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" />
        </svg>

        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>HARMONIC PARTIALS (1f .. 12f)</text>
          {partials.map((p, idx) => {
            const bw = 20;
            const x = 14 + idx * 30;
            const bh = Math.max(4, p.amplitude * 108);
            return (
              <g key={p.harmonic}>
                <rect
                  x={x}
                  y={144 - bh}
                  width={bw}
                  height={bh}
                  rx={3}
                  fill={p.amplitude > 0.04 ? color : "rgba(242,242,240,0.14)"}
                />
                <text x={x + 4} y={162} fill="rgba(242,242,240,0.62)" fontSize={11}>
                  {p.harmonic}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <span style={{ fontSize: 12, color: "rgba(242,242,240,0.6)", marginRight: 4 }}>Audition pitch:</span>
        {PIANO_NOTES.map((n) => (
          <button
            key={n.midi}
            type="button"
            style={pillBtnStyle(midi === n.midi, "#38bdf8")}
            onClick={() => auditionNote(n.midi)}
          >
            {n.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Lab 2: Interactive Subtractive TPT SVF Filter Lab ────────────────────
type FilterMode = "low" | "band" | "high";

export function SubtractiveFilterLab() {
  const [cutoff, setCutoff] = useState(950);
  const [resonance, setResonance] = useState(0.62);
  const [mode, setMode] = useState<FilterMode>("low");

  const hz = 146.83; // D3

  const { bodePts, scope, partials } = useMemo(() => {
    const fc = clamp(cutoff, 40, 14000);
    const res = clamp(resonance, 0, 0.96);
    const g = Math.tan((Math.PI * fc) / RATE);
    const k = 2 - 1.96 * res;
    const pts: string[] = [];
    for (let i = 0; i < 110; i++) {
      const f = 40 * (16000 / 40) ** (i / 109);
      const u = Math.tan((Math.PI * f) / RATE) / g;
      const denom = Math.hypot(1 - u * u, k * u);
      const num = mode === "high" ? u * u : mode === "band" ? u : 1;
      const db = 20 * Math.log10(Math.max(1e-6, num / Math.max(1e-9, denom)));
      const x = 32 + (i / 109) * 388;
      const y = 24 + ((18 - clamp(db, -42, 18)) / 60) * 140;
      pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
    }

    // Run real PolyBLEP sawtooth through vapor-music TPT SVF
    const n = 8192;
    const buf = new Float32Array(n);
    const filt = createSvf(RATE);
    filt.set(fc, res);
    const step = hz / RATE;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      filt.run(sawWave(ph, step) * 0.55);
      buf[i] = mode === "high" ? filt.high : mode === "band" ? filt.band : filt.low;
      ph += step;
      if (ph >= 1) ph -= 1;
    }

    return {
      bodePts: pts.join(" "),
      scope: triggerScope(buf, hz, 2.2, 150),
      partials: computeHarmonics(buf, hz, 12),
    };
  }, [cutoff, resonance, mode]);

  function playSweep(sweep: boolean) {
    const dur = sweep ? 2.2 : 0.95;
    const n = Math.round(dur * RATE);
    const out = new Float32Array(n);
    const filt = createSvf(RATE);
    const env = makeAdsr(0.01, 0.25, 0.7, 0.22, dur - 0.24);
    const notes = [146.83, 220, 293.66];
    const phs = [0, 0.21, 0.57];
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      const fc = sweep
        ? 160 * 32 ** (0.5 - 0.5 * Math.cos((t / dur) * TAU))
        : cutoff;
      filt.set(fc, resonance);
      let raw = 0;
      for (let m = 0; m < notes.length; m++) {
        const st = notes[m]! / RATE;
        raw += sawWave(phs[m]!, st) * 0.28;
        phs[m] = (phs[m]! + st) % 1;
      }
      filt.run(raw);
      const y = mode === "high" ? filt.high : mode === "band" ? filt.band : filt.low;
      out[i] = clamp(y * env(t), -0.95, 0.95);
    }
    playPcmStereo(out);
  }

  const xForHz = (f: number) => 32 + (Math.log2(clamp(f, 40, 16000) / 40) / Math.log2(16000 / 40)) * 388;
  const yForDb = (db: number) => 24 + ((18 - clamp(db, -42, 18)) / 60) * 140;

  const scopePts = Array.from(scope)
    .map((v, i) => `${i === 0 ? "M" : "L"}${(14 + (i / (scope.length - 1)) * 272).toFixed(1)},${(94 - clamp(v * 1.15, -1, 1) * 68).toFixed(1)}`)
    .join(" ");

  return (
    <div style={LAB_FRAME_STYLE} role="region" aria-label="Interactive subtractive SVF filter lab">
      <div style={LAB_HEADER_STYLE}>
        <div>
          <div style={{ fontSize: 12, color: "#d49b27", fontWeight: 700, letterSpacing: "0.06em" }}>
            INTERACTIVE LAB 02 · ZERO-DELAY STATE-VARIABLE FILTER (TPT SVF)
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
            Cutoff {cutoff} Hz · Resonance {resonance.toFixed(2)} · {mode.toUpperCase()}PASS
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={pillBtnStyle(true, "#d49b27")} onClick={() => playSweep(false)}>
            Play Chord
          </button>
          <button type="button" style={pillBtnStyle(false, "#e85d2a")} onClick={() => playSweep(true)}>
            Play Filter Sweep
          </button>
        </div>
      </div>

      <div style={CONTROL_ROW_STYLE}>
        {(["low", "band", "high"] as const).map((m) => (
          <button key={m} type="button" style={pillBtnStyle(mode === m, "#d49b27")} onClick={() => setMode(m)}>
            {m[0]!.toUpperCase() + m.slice(1)}pass
          </button>
        ))}

        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span>Cutoff: {cutoff} Hz</span>
          <input
            type="range"
            min={80}
            max={9000}
            step={20}
            value={cutoff}
            onChange={(e) => setCutoff(Number(e.target.value))}
          />
        </label>

        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span>Resonance: {resonance.toFixed(2)}</span>
          <input
            type="range"
            min={0}
            max={0.94}
            step={0.02}
            value={resonance}
            onChange={(e) => setResonance(Number(e.target.value))}
          />
        </label>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
        <svg viewBox="0 0 436 188" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <line x1={32} y1={yForDb(0)} x2={420} y2={yForDb(0)} stroke="rgba(242,242,240,0.18)" strokeDasharray="4 4" />
          <text x={6} y={yForDb(0) + 4} fill="rgba(242,242,240,0.5)" fontSize={10}>0dB</text>
          {partials.map((p) => (
            <line
              key={p.harmonic}
              x1={xForHz(p.hz)}
              y1={164}
              x2={xForHz(p.hz)}
              y2={yForDb(clamp(p.db, -42, 6))}
              stroke="#38bdf8"
              strokeWidth={5}
              strokeLinecap="round"
              opacity={0.7}
            />
          ))}
          <line x1={xForHz(cutoff)} y1={20} x2={xForHz(cutoff)} y2={164} stroke="#e85d2a" strokeDasharray="4 4" />
          <path d={bodePts} fill="none" stroke="#d49b27" strokeWidth={3} />
          {[100, 1000, 10000].map((f) => (
            <text key={f} x={xForHz(f) - 14} y={180} fill="rgba(242,242,240,0.55)" fontSize={10}>
              {f >= 1000 ? `${f / 1000}kHz` : `${f}Hz`}
            </text>
          ))}
        </svg>

        <svg viewBox="0 0 300 188" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>FILTERED SAWTOOTH</text>
          <line x1={14} y1={94} x2={286} y2={94} stroke="rgba(242,242,240,0.12)" strokeDasharray="4 5" />
          <path d={scopePts} fill="none" stroke="#38bdf8" strokeWidth={3} strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}

// ─── Lab 3: Interactive FM Phase Modulation & ADSR Lab ────────────────────
export function FmAndEnvelopeLab() {
  const [ratio, setRatio] = useState(2.0);
  const [beta, setBeta] = useState(2.4);
  const [decay, setDecay] = useState(0.55);

  const hz = 220;
  const { scope, partials, envPts } = useMemo(() => {
    const n = 8192;
    const buf = new Float32Array(n);
    const step = hz / RATE;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      buf[i] = Math.sin(TAU * ph + beta * Math.sin(TAU * ph * ratio));
      ph += step;
      if (ph >= 1) ph -= 1;
    }
    const envFn = makeAdsr(0.008, decay, 0.25, 0.28, 0.65);
    const ePts: string[] = [];
    for (let i = 0; i < 80; i++) {
      const t = (i / 79) * 1.1;
      const x = 14 + (i / 79) * 352;
      const y = 148 - envFn(t) * 112;
      ePts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return {
      scope: triggerScope(buf, hz, 2.2, 160),
      partials: computeHarmonics(buf, hz, 12),
      envPts: ePts.join(" "),
    };
  }, [ratio, beta, decay]);

  function playFm() {
    const dur = 1.4;
    const n = Math.round(dur * RATE);
    const out = new Float32Array(n);
    const env = makeAdsr(0.006, decay, 0.22, 0.35, 0.68);
    const modEnv = makeAdsr(0.004, decay * 0.7, 0.1, 0.25, 0.65);
    let cp = 0, mp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      const idx = beta * modEnv(t);
      out[i] = Math.sin(TAU * cp + idx * Math.sin(TAU * mp)) * env(t) * 0.65;
      cp = (cp + hz / RATE) % 1;
      mp = (mp + (hz * ratio) / RATE) % 1;
    }
    playPcmStereo(out);
  }

  const accent = Math.abs(ratio - Math.round(ratio)) > 0.05 ? "#d49b27" : "#a78bfa";
  const scopePts = Array.from(scope)
    .map((v, i) => `${i === 0 ? "M" : "L"}${(12 + (i / (scope.length - 1)) * 356).toFixed(1)},${(86 - clamp(v, -1, 1) * 62).toFixed(1)}`)
    .join(" ");

  return (
    <div style={LAB_FRAME_STYLE} role="region" aria-label="Interactive FM synthesis and envelope lab">
      <div style={LAB_HEADER_STYLE}>
        <div>
          <div style={{ fontSize: 12, color: accent, fontWeight: 700, letterSpacing: "0.06em" }}>
            INTERACTIVE LAB 03 · FM SIDEBANDS &amp; ADSR MODULATION
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
            Ratio 1 : {ratio.toFixed(2)} · Index β = {beta.toFixed(2)} · Decay {Math.round(decay * 1000)} ms
          </div>
        </div>
        <button type="button" style={pillBtnStyle(true, accent)} onClick={playFm}>
          Play FM Tone
        </button>
      </div>

      <div style={CONTROL_ROW_STYLE}>
        {[
          { label: "1:1 Brass", r: 1.0 },
          { label: "1:2 E-Piano", r: 2.0 },
          { label: "1:3 Hollow", r: 3.0 },
          { label: "1:2.76 Bronze Bell", r: 2.76 },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            style={pillBtnStyle(Math.abs(ratio - preset.r) < 0.01, accent)}
            onClick={() => setRatio(preset.r)}
          >
            {preset.label}
          </button>
        ))}

        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span>Index β: {beta.toFixed(1)}</span>
          <input type="range" min={0} max={5} step={0.1} value={beta} onChange={(e) => setBeta(Number(e.target.value))} />
        </label>

        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span>Decay: {Math.round(decay * 1000)}ms</span>
          <input type="range" min={0.08} max={1.1} step={0.04} value={decay} onChange={(e) => setDecay(Number(e.target.value))} />
        </label>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>PHASE-MODULATED WAVE</text>
          <path d={scopePts} fill="none" stroke={accent} strokeWidth={3} strokeLinejoin="round" />
        </svg>

        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>BESSEL SIDEBANDS</text>
          {partials.map((p, idx) => {
            const x = 14 + idx * 30;
            const bh = Math.max(4, p.amplitude * 108);
            return (
              <rect
                key={p.harmonic}
                x={x}
                y={144 - bh}
                width={20}
                height={bh}
                rx={3}
                fill={p.amplitude > 0.06 ? accent : "rgba(242,242,240,0.14)"}
              />
            );
          })}
        </svg>

        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>ADSR ENVELOPE</text>
          <path d={`${envPts} L366,148 L14,148 Z`} fill={accent} opacity={0.14} />
          <path d={envPts} fill="none" stroke={accent} strokeWidth={3} />
        </svg>
      </div>
    </div>
  );
}

// ─── Lab 4: Live Vapor Music Score & Spectrogram Studio ───────────────────
const SCORE_PRESETS = [
  {
    name: "Dorian Synthwave",
    score:
      "v19.Synth-101/tempo=120/key=D.dor/space=hall.decay34/drums:k909.lp9500/bass:contour.duck35/keys:dx.rev22/pad:warm.duck45/A=chords:i9,i9,IV9,IV9;drums:~deep;bass:1--1--1-,1--1-n1-;keys:x---....,..x-----;pad:x;pad.lp:600~5200/form=A",
  },
  {
    name: "FM Keys & Harp",
    score:
      "v19.Glass-FM/tempo=92/key=F.maj/space=plate/keys:dx.rev25/arp:celestial.dly18/bass:sub/A=chords:Imaj9,vi9,IVmaj9,V13sus;keys:x---.x--;arp:~phase5;bass:1---5---/form=A",
  },
  {
    name: "Ambient Cloud",
    score:
      "v19.Tide-Synth/tempo=72/key=C.lyd/space=shimmer.decay65/pad:airpad/pluck:glasspluck.dly24/A=chords:Imaj7s11,II_C,vi9,II;pad:x;pluck:1...3...,..5...2./form=A",
  },
] as const;

export function VaporMusicScoreLab() {
  const [presetIdx, setPresetIdx] = useState(0);
  const [status, setStatus] = useState<string>("Click Synthesize & Play to render stereo PCM live in your browser.");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const preset = SCORE_PRESETS[presetIdx]!;

  function runAndPlay(scoreText: string) {
    try {
      const t0 = performance.now();
      const mix = renderVaporScore(scoreText, { rate: 22050 });
      const elapsed = Math.round(performance.now() - t0);
      const spec = vaporSpectrogram(mix.left, mix.right, mix.rate, {
        columns: 160,
        rows: 48,
        low: 50,
        high: 10000,
        size: 1024,
      });

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const W = canvas.width;
          const H = canvas.height;
          ctx.fillStyle = "#0d0d0f";
          ctx.fillRect(0, 0, W, H);
          const cw = W / spec.columns;
          const ch = H / spec.rows;
          for (let r = 0; r < spec.rows; r++) {
            const y = H - (r + 1) * ch;
            for (let c = 0; c < spec.columns; c++) {
              const v = clamp(((spec.data[r * spec.columns + c] ?? -70) + 68) / 68, 0, 1);
              if (v < 0.08) continue;
              const red = Math.round(v < 0.5 ? v * 2 * 56 : 56 + (v - 0.5) * 2 * 188);
              const grn = Math.round(v < 0.5 ? v * 2 * 180 : 180 - (v - 0.5) * 2 * 70);
              const blu = Math.round(v < 0.5 ? 60 + v * 2 * 185 : 245 - (v - 0.5) * 2 * 195);
              ctx.fillStyle = `rgb(${red},${grn},${blu})`;
              ctx.fillRect(c * cw, y, Math.ceil(cw), Math.ceil(ch));
            }
          }
        }
      }

      playPcmStereo(mix.left, mix.right, mix.rate);
      const durSec = (mix.left.length / mix.rate).toFixed(1);
      setStatus(`Synthesized ${durSec}s stereo PCM in ${elapsed} ms via vapor-music.render()`);
    } catch (err) {
      setStatus(`Render error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  useEffect(() => {
    return () => stopAudio();
  }, []);

  return (
    <div style={LAB_FRAME_STYLE} role="region" aria-label="Interactive vapor-music score synthesizer">
      <div style={LAB_HEADER_STYLE}>
        <div>
          <div style={{ fontSize: 12, color: "#2fa36b", fontWeight: 700, letterSpacing: "0.06em" }}>
            INTERACTIVE LAB 04 · LIVE VAPOR-MUSIC ENGINE (IN-BROWSER PCM)
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
            {preset.name}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={pillBtnStyle(true, "#2fa36b")} onClick={() => runAndPlay(preset.score)}>
            Synthesize &amp; Play
          </button>
          <button type="button" style={pillBtnStyle(false)} onClick={stopAudio}>
            Stop
          </button>
        </div>
      </div>

      <div style={CONTROL_ROW_STYLE}>
        {SCORE_PRESETS.map((p, idx) => (
          <button
            key={p.name}
            type="button"
            style={pillBtnStyle(presetIdx === idx, "#2fa36b")}
            onClick={() => setPresetIdx(idx)}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div
        style={{
          padding: "10px 14px",
          borderRadius: 8,
          background: "#0d0d0f",
          border: "1px solid rgba(242,242,240,0.1)",
          fontSize: 12,
          color: "#38bdf8",
          overflowX: "auto",
          whiteSpace: "nowrap",
          marginBottom: 14,
        }}
      >
        {preset.score}
      </div>

      <canvas
        ref={canvasRef}
        width={760}
        height={180}
        style={{
          width: "100%",
          height: 180,
          borderRadius: 10,
          background: "#0d0d0f",
          display: "block",
          marginBottom: 10,
        }}
      />
      <div style={{ fontSize: 13, color: "rgba(242,242,240,0.72)" }}>{status}</div>
    </div>
  );
}
