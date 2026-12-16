// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useRef, useState } from "react";
import { render as renderVaporScore, spectrogram as vaporSpectrogram } from "vapor-music";
import { adsr, clamp, midiHz, pulseWave, sawWave, svf as createSvf, tau as TAU, triWave } from "vapor-music/dsp";
import { harmonics, oscilloscope, svfResponse } from "vapor-music/analyze";
import { bellPreview, LAB_RATE as RATE } from "../../lib/synthesis";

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
      scope: oscilloscope(buf, RATE, { fundamentalHz: hz, cycles: 2.2, count: 160 }).samples,
      partials: harmonics(buf, RATE, hz).partials,
    };
  }, [wave, pulseWidth, hz]);

  function auditionNote(targetMidi: number) {
    setMidi(targetMidi);
    const f = midiHz(targetMidi);
    const dur = 0.72;
    const n = Math.round(dur * RATE);
    const out = new Float32Array(n);
    const step = f / RATE;
    const env = adsr({ a: 0.008, d: 0.16, s: 0.65, r: 0.2 }, 0.45);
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
    <div style={LAB_FRAME_STYLE} data-type="ui" role="region" aria-label="Interactive oscillator and harmonics lab">
      <div style={LAB_HEADER_STYLE}>
        <div>
          <div style={{ fontSize: 12, color, fontWeight: 700, letterSpacing: "0.06em" }}>
            Oscillators and harmonics
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
            {wave === "saw" ? "Sawtooth" : wave === "square" ? "Pulse" : wave === "sine" ? "Sine" : "Triangle"} at {hz.toFixed(1)} Hz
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
            aria-pressed={wave === k}
            type="button"
            style={pillBtnStyle(wave === k, color)}
            onClick={() => setWave(k)}
          >
            {k === "saw" ? "Sawtooth" : k === "square" ? "Pulse or square" : k[0]!.toUpperCase() + k.slice(1)}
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
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
          gap: 16,
          marginBottom: 14,
        }}
      >
        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <line x1={12} y1={86} x2={368} y2={86} stroke="rgba(242,242,240,0.12)" strokeDasharray="4 5" />
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>Waveform over 2.2 cycles</text>
          <path d={scopePts} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" />
        </svg>

        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>Harmonics relative to the strongest</text>
          {partials.map((p, idx) => {
            const bw = 20;
            const x = 14 + idx * 30;
            const bh = p.amplitude * 108;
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
        <span style={{ fontSize: 12, color: "rgba(242,242,240,0.6)", marginRight: 4 }}>Pitch</span>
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
    const curve = svfResponse(fc, res, RATE, { mode, points: 110, low: 40, high: 16000 });
    const pts = Array.from(curve.magnitudesDb, (db, i) => {
      const x = 32 + (i / (curve.magnitudesDb.length - 1)) * 388;
      const y = 24 + ((18 - clamp(db, -42, 18)) / 60) * 140;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    });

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
      scope: oscilloscope(buf, RATE, { fundamentalHz: hz, cycles: 2.2, count: 150 }).samples,
      partials: harmonics(buf, RATE, hz).partials,
    };
  }, [cutoff, resonance, mode]);

  function playSweep(sweep: boolean) {
    const dur = sweep ? 2.2 : 0.95;
    const n = Math.round(dur * RATE);
    const out = new Float32Array(n);
    const filt = createSvf(RATE);
    const env = adsr({ a: 0.01, d: 0.25, s: 0.7, r: 0.22 }, dur - 0.24);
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
    <div style={LAB_FRAME_STYLE} data-type="ui" role="region" aria-label="Interactive subtractive SVF filter lab">
      <div style={LAB_HEADER_STYLE}>
        <div>
          <div style={{ fontSize: 12, color: "#d49b27", fontWeight: 700, letterSpacing: "0.06em" }}>
            Subtractive synthesis
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
            Cutoff {cutoff} Hz · Resonance {resonance.toFixed(2)} · {mode.toUpperCase()}PASS
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" style={pillBtnStyle(true, "#d49b27")} onClick={() => playSweep(false)}>
            Play chord
          </button>
          <button type="button" style={pillBtnStyle(false, "#e85d2a")} onClick={() => playSweep(true)}>
            Play filter sweep
          </button>
        </div>
      </div>

      <div style={CONTROL_ROW_STYLE}>
        {(["low", "band", "high"] as const).map((m) => (
          <button key={m} aria-pressed={mode === m} type="button" style={pillBtnStyle(mode === m, "#d49b27")} onClick={() => setMode(m)}>
            {m[0]!.toUpperCase() + m.slice(1)}pass
          </button>
        ))}

        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span>Cutoff: {cutoff} Hz</span>
          <input
            type="range"
            min={80}
            max={9000}
            step={10}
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

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16 }}>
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
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>Filtered sawtooth at 146.83 Hz</text>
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

  const { sound, bins, level } = useMemo(() => bellPreview(ratio, beta, decay), [ratio, beta, decay]);
  const scope = oscilloscope(sound, RATE, { startSec: 0.012, fundamentalHz: 220, cycles: 2.2, count: 160 }).samples;
  const envPts = Array.from({ length: 180 }, (_, i) => {
    const t = (i / 179) * 1.4;
    return `${i === 0 ? "M" : "L"}${(14 + i / 179 * 352).toFixed(1)},${(148 - level(t) * 112).toFixed(1)}`;
  }).join(" ");
  const spectrum = bins.map(({ hz, amplitude }, i) =>
    `${i === 0 ? "M" : "L"}${(14 + hz / 3000 * 352).toFixed(1)},${(144 - amplitude * 160).toFixed(1)}`).join(" ");

  const accent = Math.abs(ratio - Math.round(ratio)) > 0.05 ? "#d49b27" : "#a78bfa";
  const scopePts = Array.from(scope)
    .map((v, i) => `${i === 0 ? "M" : "L"}${(12 + (i / (scope.length - 1)) * 356).toFixed(1)},${(86 - clamp(v, -1, 1) * 62).toFixed(1)}`)
    .join(" ");

  return (
    <div style={LAB_FRAME_STYLE} data-type="ui" role="region" aria-label="Interactive FM synthesis and envelope lab">
      <div style={LAB_HEADER_STYLE}>
        <div>
          <div style={{ fontSize: 12, color: accent, fontWeight: 700, letterSpacing: "0.06em" }}>
            Modulation and envelope
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
            Ratio 1 : {ratio.toFixed(2)} · Index β = {beta.toFixed(2)} · Decay {Math.round(decay * 1000)} ms
          </div>
        </div>
        <button type="button" style={pillBtnStyle(true, accent)} onClick={() => playPcmStereo(sound)}>
          Play FM tone
        </button>
      </div>

      <div style={CONTROL_ROW_STYLE}>
        {[
          { label: "1:1 Brass", r: 1.0 },
          { label: "1:2 Electric piano", r: 2.0 },
          { label: "1:3 Hollow", r: 3.0 },
          { label: "1:2.76 Bronze bell", r: 2.76 },
        ].map((preset) => (
          <button
            key={preset.label}
            aria-pressed={ratio === preset.r}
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
          <span>Decay: {Math.round(decay * 1000)} ms</span>
          <input type="range" min={0.08} max={1.1} step={0.01} value={decay} onChange={(e) => setDecay(Number(e.target.value))} />
        </label>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 14 }}>
        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>Waveform near the start of the note</text>
          <path d={scopePts} fill="none" stroke={accent} strokeWidth={3} strokeLinejoin="round" />
        </svg>

        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>Amplitude in the first 93 ms</text>
          <path d={spectrum} fill="none" stroke={accent} strokeWidth={2} />
          {[0, 1, 2, 3].map(k => (
            <text key={k} x={14 + k / 3 * 352} y={163} fill="currentColor" fontSize={11}
              textAnchor={k === 0 ? "start" : k === 3 ? "end" : "middle"}>
              {k === 0 ? "0 Hz" : `${k} kHz`}
            </text>
          ))}
        </svg>

        <svg viewBox="0 0 380 172" style={{ width: "100%", height: "auto", background: "#0d0d0f", borderRadius: 10 }}>
          <text x={14} y={20} fill="rgba(242,242,240,0.6)" fontSize={12}>Amplitude envelope over 1.4 s</text>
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
  const [status, setStatus] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const preset = SCORE_PRESETS[presetIdx]!;

  function chooseScore(next: number) {
    if (next === presetIdx) return;
    stopAudio();
    setPresetIdx(next);
    setStatus("");
  }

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
      setStatus(`Rendered ${durSec} s of stereo audio in ${elapsed} ms in this browser.`);
    } catch (err) {
      setStatus(`Render error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  useEffect(() => {
    return () => stopAudio();
  }, []);

  return (
    <div style={LAB_FRAME_STYLE} data-type="ui" role="region" aria-label="Vapor Music score synthesizer">
      <div style={LAB_HEADER_STYLE}>
        <div>
          <div style={{ fontSize: 12, color: "#2fa36b", fontWeight: 700, letterSpacing: "0.06em" }}>
            Vapor Music score
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
            {preset.name}
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" style={pillBtnStyle(true, "#2fa36b")} onClick={() => runAndPlay(preset.score)}>
            Synthesize and play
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
            aria-pressed={presetIdx === idx}
            onClick={() => chooseScore(idx)}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div
        data-type="code"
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
        key={presetIdx}
        ref={canvasRef}
        aria-label="Score spectrogram, with time from left to right and high frequencies at the top"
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
      <div role="status" data-type="reading" style={{ fontSize: 13, color: "rgba(242,242,240,0.72)" }}>
        {status || `Select Synthesize and play to hear ${preset.name} and see its spectrogram.`}
      </div>
    </div>
  );
}
