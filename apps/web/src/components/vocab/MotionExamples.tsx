// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Box, Note, Range, Row, useExampleTimer, useReducedMotion, type ExampleProps, type Examples } from "./Example";

function Copy({ broken }: ExampleProps) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [reject, setReject] = useState(false);
  const timer = useExampleTimer();
  async function copy() {
    timer();
    try {
      if (reject) throw new Error("Example denial");
      await navigator.clipboard.writeText(input.current!.value);
      setMessage("Copied");
      timer(() => setMessage(""), 1500);
    } catch {
      setMessage(broken ? "Copied" : "Clipboard unavailable");
    }
  }
  return (
    <>
      <label>Sample text<input value="See you at the station" readOnly ref={input} /></label>
      <Row>
        <button style={{ width: "12ch" }} aria-label="Copy" onClick={() => void copy()}>
          {message === "Copied" ? "Copied" : "Copy"}
        </button>
        <label><input type="checkbox" checked={reject} onChange={() => setReject(!reject)} /> Simulate denial</label>
      </Row>
      <output className={message === "Copied" ? "ve-visually-hidden" : undefined}>{message}</output>
      {message === "Clipboard unavailable" && <button onClick={() => input.current?.select()}>Select text</button>}
    </>
  );
}

function Timing({ broken, compositor = false }: ExampleProps & { readonly compositor?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [duration, setDuration] = useState(300);
  const [positions, setPositions] = useState<number[]>([]);
  const labels = compositor ? ["left", "transform"] : ["linear", "ease-out"];
  const comparison = broken ? 0.5 : 1;
  function play(paused: boolean) {
    const dots = ref.current!.querySelectorAll<HTMLElement>(".ve-puck");
    setPositions(Array.from(dots, (dot, i) => {
      dot.getAnimations().forEach((a) => a.cancel());
      const length = i ? 120 * comparison : 120;
      const frames = compositor && !i ? [{ left: "0" }, { left: length + "px" }] :
        [{ transform: "translateX(0)" }, { transform: `translateX(${length}px)` }];
      const motion = dot.animate(frames, {
        duration, fill: "both", easing: compositor || !i ? "linear" : "ease-out",
      });
      if (paused || reduced) {
        motion.pause();
        motion.currentTime = paused ? duration / 2 : duration;
      }
      return Math.round(dot.getBoundingClientRect().left - dot.parentElement!.getBoundingClientRect().left);
    }));
    if (!paused) setPositions([]);
  }
  useEffect(() => {
    if (reduced) ref.current?.getAnimations({ subtree: true }).forEach((a) => { if (a.playState === "running") a.finish(); });
  }, [reduced]);
  return (
    <>
      <div ref={ref} className="ve-stack">
        {labels.map((name, i) => (
          <div key={name}>
            {name} {positions[i] !== undefined && "· " + positions[i] + "px"}
            <div className="ve-track"><span className="ve-puck" /></div>
          </div>
        ))}
      </div>
      <Range name="Duration" min={300} max={1800} step={100} value={duration} unit="ms" onChange={(d) => {
        setDuration(d); setPositions([]);
      }} />
      <Row>
        <button onClick={() => play(false)}>{reduced ? "Show end" : "Play"}</button>
        <button onClick={() => play(true)}>Pause at {duration / 2}ms</button>
      </Row>
      <Note>{broken ? "The second path is only 60px. The distances differ before you compare timing." :
        compositor ? "Both travel 120px. Use the browser performance panel to compare layout and paint." :
        "Each marker travels 120px. Pause halfway to read the distance so far."}</Note>
    </>
  );
}

function Spring({ broken }: ExampleProps) {
  const [damping, setDamping] = useState(12);
  const [speed, setSpeed] = useState(120);
  const [goal, setGoal] = useState(120);
  const position = useRef({ x: 0, v: 0 });
  const ref = useRef<HTMLSpanElement>(null);
  const frame = useRef(0);
  const reduced = useReducedMotion();

  function draw() {
    if (ref.current) ref.current.style.transform = `translateX(${position.current.x}px)`;
  }
  function settle(target: number, velocity: number) {
    cancelAnimationFrame(frame.current);
    setGoal(target);
    const state = position.current;
    state.v = broken ? 0 : velocity;
    if (reduced) { state.x = target; draw(); return; }
    let last = performance.now();
    function step(time: number) {
      // Integrate a damped spring of unit mass at most 4ms at a time.
      let remaining = Math.min(0.05, (time - last) / 1000);
      last = time;
      while (remaining > 0) {
        const dt = Math.min(0.004, remaining);
        state.v += (180 * (target - state.x) - damping * state.v) * dt;
        state.x += state.v * dt;
        remaining -= dt;
      }
      if (Math.abs(state.v) < 0.5 && Math.abs(target - state.x) < 0.05) {
        state.x = target; state.v = 0;
      } else frame.current = requestAnimationFrame(step);
      draw();
    }
    frame.current = requestAnimationFrame(step);
  }
  useEffect(() => {
    if (reduced) { position.current.x = goal; draw(); }
    return () => cancelAnimationFrame(frame.current);
  }, [reduced]); // A running animation owns its target until interrupted.
  return (
    <>
      <div className="ve-track"><span ref={ref} className="ve-puck" /></div>
      <Range name="Initial speed" value={speed} onChange={setSpeed} min={0} max={1200} step={60} unit="px/s" />
      <Range name="Damping" value={damping} onChange={setDamping} min={6} max={36} unit="" />
      <Row>
        <button onClick={() => { position.current.x = 0; draw(); settle(120, speed); }}>Release</button>
        <button onClick={() => settle(120 - goal, position.current.v)}>Reverse</button>
      </Row>
      <Note>{reduced ? "Reduced motion is on. The marker goes directly to its destination." :
        "Release starts at zero. Reverse changes the destination during the run."}</Note>
    </>
  );
}

const albums = ["North", "West", "South"];
function Album({ broken, transition = false }: ExampleProps & { readonly transition?: boolean }) {
  const reduced = useReducedMotion();
  const id = useId();
  const [names, setNames] = useState(albums);
  const [current, setCurrent] = useState("");
  const [fallback, setFallback] = useState(false);
  const [path, setPath] = useState("");
  const name = "album" + id.replace(/[^a-z0-9]/gi, "");
  function select(next: string) {
    const target = next ? id : id + (broken ? names[0] : current);
    function update() {
      flushSync(() => setCurrent(next));
      (document.getElementById(target) ?? document.getElementById(id))?.focus({ preventScroll: true });
    }
    if (reduced || fallback || !document.startViewTransition) {
      setPath("Direct update");
      update();
    } else {
      setPath("View transition");
      const swap = document.startViewTransition(update);
      void swap.ready.catch(() => { setPath("Animation skipped"); });
    }
  }
  return (
    <>
      {current ? (
        <Box>
          <strong tabIndex={-1} id={id}>Album · {current}</strong>
          <div className="ve-cover" data-name={current} style={{ viewTransitionName: name + current, width: "100%", height: 126 }} />
          <Row>
            <button onClick={() => setNames([...names].reverse())}>Reverse list</button>
            <button onClick={() => setNames(names.filter((v) => v !== current))}>Remove from list</button>
            <button onClick={() => select("")}>Back</button>
          </Row>
        </Box>
      ) : (
        <>
          <strong tabIndex={-1} id={id}>Albums</strong>
          <Row>
            {names.map((n) =>
              <button key={n} id={id + n} onClick={() => select(n)}>
                <span className="ve-cover" data-name={n} style={{ viewTransitionName: name + n }} />
                {n}
              </button>)}
            {names.length !== albums.length && <button onClick={() => setNames(albums)}>Restore list</button>}
          </Row>
        </>
      )}
      {transition && <label><input type="checkbox" checked={fallback} onChange={() => setFallback(!fallback)} /> Skip the API</label>}
      <output data-type={path ? "ui" : "reading"}>{path || "Open an album. Change the order, then go back."}</output>
    </>
  );
}

function Stagger({ broken }: ExampleProps) {
  const reduced = useReducedMotion();
  const [count, setCount] = useState(5);
  const [time, setTime] = useState<number | null>(null);
  const [selected, setSelected] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const delay = (n: number) => (broken ? n : Math.min(4, n)) * 30;
  function replay(paused: boolean) {
    setTime(paused ? 120 : null);
    list.current?.querySelectorAll("a").forEach((el, i) => {
      el.getAnimations().forEach((a) => a.cancel());
      if (reduced) return;
      const fade = el.animate([{ opacity: 0.6 }, { opacity: 1 }], { duration: 180, delay: delay(i), fill: "backwards" });
      if (paused) { fade.pause(); fade.currentTime = 120; }
    });
  }
  useEffect(() => {
    list.current?.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    setTime(null);
  }, [count, reduced]);
  return (
    <>
      <Row>{[1, 5, 100].map((n) =>
        <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n} {n === 1 ? "row" : "rows"}</button>)}</Row>
      <Row>
        <button onClick={() => replay(false)}>Replay</button>
        <button disabled={reduced} onClick={() => replay(true)}>Pause at 120ms</button>
      </Row>
      <div ref={list} className="ve-scroll">
        {Array.from({ length: count }, (_, i) => (
          <a href={"#" + id} key={i} style={{ display: "block", padding: 8 }} onClick={() => setSelected(i + 1)}>
            Entry {i + 1} · {reduced ? 0 : delay(i)}ms
          </a>
        ))}
      </div>
      <output id={id}>Last delay · {reduced ? 0 : delay(count - 1)}ms{time !== null && " · Paused"}{selected > 0 && " · Selected " + selected}</output>
    </>
  );
}

function Flip({ broken, grid = false }: ExampleProps & { readonly grid?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [reverse, setReverse] = useState(false);
  const [tiled, setTiled] = useState(false);
  const [delta, setDelta] = useState(0);
  const reduced = useReducedMotion();
  const items = grid ? albums : ["A", "B"];
  const elements = () => Array.from(wrap.current!.querySelectorAll("button"));
  const cancel = () => elements().forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
  useEffect(() => { if (reduced) cancel(); }, [reduced]);
  function move(pause: boolean, layout: boolean) {
    const first = new Map(elements().map((el) => [el, el.getBoundingClientRect()]));
    cancel();
    flushSync(() => { if (layout) setTiled(!tiled); else setReverse(!reverse); });
    for (const el of elements()) {
      const from = first.get(el)!;
      const to = el.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (el.textContent === "A") setDelta(-Math.round(dx));
      if (reduced) continue;
      const x = broken ? -dx : dx;
      const y = broken ? -dy : dy;
      const animation = el.animate([
        { transform: `translate(${x}px, ${y}px)` }, { transform: "translate(0, 0)" },
      ], { duration: 650, easing: "ease-out" });
      if (pause) { animation.pause(); animation.currentTime = 0; }
    }
  }
  const [chosen, setChosen] = useState("");
  return (
    <>
      <Row>
        <button onClick={() => move(false, false)}>Reverse order</button>
        {grid ? <button onClick={() => move(false, true)}>{tiled ? "List" : "Grid"}</button>
          : <button disabled={reduced} onClick={() => move(true, false)}>Reverse and pause</button>}
        <button onClick={cancel}>Cancel animation</button>
      </Row>
      <div ref={wrap} style={{ display: "grid", gap: 12, overflow: "auto", padding: 6,
        gridTemplateColumns: grid ? tiled ? "repeat(2, minmax(0, 1fr))" : "1fr" : "120px 64px", columnGap: 0 }}>
        {(reverse ? items.slice().reverse() : items).map((name) =>
          <button key={name} onClick={() => setChosen(name)} style={grid ? { marginRight: 5 } : { width: 64 }}>
            {grid && <span className="ve-cover" data-name={name} style={{ marginInline: "auto" }} />}
            {name}
          </button>)}
      </div>
      <output>{!grid && `A moved ${delta}px in the layout. `}Order · {(reverse ? items.slice().reverse() : items).join(", ")}</output>
      {chosen && <span>Selected · {chosen}</span>}
      {reduced && <Note>Reduced motion is on. The layout changes without an animation.</Note>}
    </>
  );
}

function Panel({ broken, preference = false }: ExampleProps & { readonly preference?: boolean }) {
  const reduced = useReducedMotion();
  const [skip, setSkip] = useState(false);
  const [open, setOpen] = useState(false);
  const current = useRef<Animation | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const instant = reduced || skip;
  useEffect(() => {
    const item = panel.current!;
    if (instant) {
      current.current?.cancel();
      current.current = null;
      item.hidden = !open;
      return;
    }
    const motion = current.current;
    if (motion?.playState === "running" && !broken) {
      motion.reverse();
    } else {
      if (!open && item.hidden) return;
      motion?.cancel();
      item.hidden = false;
      current.current = item.animate([
        { opacity: 0, transform: "translateX(-24px)" },
        { opacity: 1, transform: "translateX(0)" },
      ], { duration: 900, direction: open ? "normal" : "reverse", fill: "both" });
    }
    const running = current.current!;
    running.onfinish = () => { item.hidden = !open; };
  }, [open, instant, broken]);
  return (
    <>
      <Row>
        <button aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{open ? "Close details" : "Open details"}</button>
        <label><input type="checkbox" disabled={reduced} checked={instant} onChange={() => setSkip(!skip)} /> Skip motion</label>
      </Row>
      <div id={id} ref={panel} hidden={!open && !current.current} inert={!open} className="ve-box">
        <label><input type="checkbox" /> Include all stations</label>
      </div>
      <Note>{preference ? "Change your system preference with the panel open." : "Open, close, and open again before the slide ends."}
        {" "}System preference · {reduced ? "reduce" : "no preference"}.</Note>
    </>
  );
}

function Reading({ broken }: ExampleProps) {
  const [short, setShort] = useState(false);
  const reduced = useReducedMotion();
  const [progress, setProgress] = useState(0);
  return (
    <>
      <label><input type="checkbox" checked={short} onChange={() => { setProgress(0); setShort(!short); }} /> Short article</label>
      <div className="ve-scroll ve-reading" tabIndex={0} role="region" aria-label="Example article"
        onScroll={(e) => {
          const t = e.currentTarget;
          setProgress(Math.round(100 * t.scrollTop / Math.max(1, t.scrollHeight - t.clientHeight)));
        }}>
        {!reduced && !short &&
          <div className="ve-reading-bar" style={{ transformOrigin: broken ? "center" : "left" }} />}
        {Array.from({ length: short ? 1 : 8 }, (_, i) =>
          <div style={{ padding: 18, minHeight: 140 }} key={i}>
            <strong>Station {i + 1}</strong>
            <p>{["Board at the first platform.", "Keep your ticket handy.", "Change for the coast.", "Cross the river."][i % 4]}</p>
          </div>)}
      </div>
      <Note>Scrolled {progress}%. {reduced ? "The animated bar is off." :
        "The bar uses a CSS scroll timeline where supported. Pause halfway and look at its starting edge."}</Note>
    </>
  );
}

function Press({ broken }: ExampleProps) {
  const [requests, setRequests] = useState(0);
  return (
    <>
      <Row>
        <button className="ve-press" onPointerDown={() => { if (broken) setRequests(requests + 1); }}
          onClick={() => setRequests((n) => n + 1)}><span aria-hidden="true">★</span> Star</button>
        <output>Activations · {requests}</output>
      </Row>
      <Note>Press, move the pointer off Star, and release. Then try Space.</Note>
    </>
  );
}

function Shimmer({ broken }: ExampleProps) {
  const [status, setStatus] = useState("waiting");
  const reduced = useReducedMotion();
  return (
    <>
      <Row>
        <div className="ve-cover" style={{ width: 78, height: 104, background: "var(--ve-card)", overflow: "hidden" }}>
          {status === "loaded" ? <img src="/brand/vapor-mark-tile.svg" alt="Vapor" width={78} height={78} /> :
            status === "waiting" && !reduced &&
              <div className="ve-sweep" style={{ animationIterationCount: broken ? 2 : 1 }} />}
        </div>
        <div role="status">{status === "loaded" ? "Cover ready" : status === "waiting" ? "Waiting for cover" : "Could not load cover"}</div>
      </Row>
      <Row>
        {status === "waiting" ? <>
          <button onClick={() => setStatus("loaded")}>Load cover</button>
          <button onClick={() => setStatus("error")}>Simulate failure</button>
        </> : <button onClick={() => setStatus("waiting")}>{status === "error" ? "Retry" : "Start over"}</button>}
      </Row>
      <Note>Choose when the response arrives. A sweep can finish while the request is pending.</Note>
    </>
  );
}

function Stops({ broken }: ExampleProps) {
  const labels = ["Preview", "Timetable", "Full list"];
  const [index, setIndex] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const active = useRef<number | null>(null);
  const heights = [84, 168, 252];
  const height = drag ?? heights[index]!;
  function move(y: number) {
    if (active.current === null) return height;
    return Math.max(84, Math.min(252, active.current - y));
  }
  return (
    <>
      <Row>{labels.map((name, i) => <button key={name} aria-pressed={index === i}
        onClick={() => setIndex(i)}>{name}</button>)}</Row>
      <div className="ve-map" style={{ justifyContent: "end" }}>
        <div className="ve-sheet" style={{ height }}>
          <div className="ve-grip" style={{ position: "sticky", top: 0, background: "var(--ve-paper)" }}
            onPointerDown={(e) => {
              active.current = height + e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => { if (active.current !== null) setDrag(move(e.clientY)); }}
            onPointerUp={(e) => {
              const stop = (move(e.clientY) - 84) / 84;
              setIndex(broken ? Math.floor(stop) : Math.round(stop));
              active.current = null;
              setDrag(null);
            }}
            onLostPointerCapture={() => { active.current = null; setDrag(null); }} />
          {["08:10", "08:25", "08:40", "08:55", "09:10", "09:25", "09:40"].map((time, i) => (
            <p style={{ padding: 9 }} key={time}>Bus {i + 1} · {time}</p>
          ))}
        </div>
      </div>
      <output>{labels[index]} · {Math.round(height)}px</output>
      <Note>Drag the handle past 126px or 210px. This example uses distance alone.</Note>
    </>
  );
}

function Remove({ broken }: ExampleProps) {
  const id = useId();
  const [rows, setRows] = useState(["North", "West", "South"]);
  const [undo, setUndo] = useState<string[]>([]);
  const [ghost, setGhost] = useState("");
  const timer = useExampleTimer();
  const reduced = useReducedMotion();
  function remove(i: number) {
    setUndo(rows);
    const next = rows.filter((_, j) => j !== i);
    flushSync(() => setRows(next));
    if (!broken) document.getElementById(next.length ? id + Math.min(i, next.length - 1) : id)?.focus();
    if (!reduced) {
      setGhost(rows[i]!);
      timer(() => setGhost(""), 600);
    }
  }
  return (
    <>
      <h4 id={id} tabIndex={-1}>Stops</h4>
      {rows.map((name, i) => (
        <Row key={name}>
          <button id={id + i} onClick={() => remove(i)}>Remove {name}</button>
        </Row>
      ))}
      {ghost && !reduced && <span key={ghost} aria-hidden="true" className="ve-exit">Removed {ghost}</span>}
      <button disabled={!undo.length} onClick={() => {
        setRows(undo); setUndo([]); setGhost(""); document.getElementById(id)?.focus();
      }}>Undo</button>
    </>
  );
}

export const motionExamples: Examples = {
  microinteractions: Copy, "easing-functions": Timing, "spring-physics": Spring,
  "shared-element-transition": Album,
  "view-transitions-api": (props) => <Album {...props} transition />,
  "stagger-animation": Stagger, "flip-animation": Flip,
  "prefers-reduced-motion": (props) => <Panel {...props} preference />,
  "scroll-driven-animations": Reading, "interruptible-animation": Panel,
  "layout-projection": (props) => <Flip {...props} grid />,
  "kinetic-feedback": Press, "skeleton-shimmer": Shimmer, "drag-detents": Stops,
  "exit-animation": Remove, "compositor-properties": (props) => <Timing {...props} compositor />,
};
