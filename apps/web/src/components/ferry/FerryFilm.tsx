// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef } from "react";
import { printShop, still, type Crossing, type Shot } from "./crossing";

const scenes = {
  pier: "A lighthouse runs down the pier in a red scarf, carrying a small suitcase. A ferry and the moon wait offshore.",
  window: "The lighthouse sits by a round ferry window. Its suitcase has the view, perched on five books.",
  moon: "The lighthouse climbs aboard a crescent moon and wraps its red scarf around the moon.",
};

export function Harbor({ shot, choice, paused, hidden, take }: {
  shot: Shot;
  choice: Crossing | null;
  paused: boolean;
  hidden: boolean;
  take: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const artist = useRef<ReturnType<typeof printShop>>(undefined);
  const clock = useRef({ shot, take, time: 0 });
  const painted = useRef({ shot, choice, time: Number.NaN });

  useEffect(() => {
    const view = canvas.current;
    if (!view || hidden) return;
    const paint = artist.current ??= printShop(view);
    if (!paint) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const stopped = () => paused || motion.matches;
    if (clock.current.shot !== shot || clock.current.take !== take) {
      clock.current = { shot, take, time: stopped() ? still : 0 };
    }
    const reel = clock.current;
    let previous = 0;
    let ticket = 0;
    let visible = false;
    let current = true;
    // A pause reconnects the observers. Neither initial callback needs to
    // repaint an unchanged scene, even when the same tab is shown again.
    const draw = () => {
      if (!current || !visible || document.hidden) return;
      const last = painted.current;
      if (last.shot === shot && last.choice === choice && last.time === reel.time) return;
      paint(reel.time, shot, choice);
      last.time = reel.time;
      last.shot = shot;
      last.choice = choice;
    };
    const tick = (now: number) => {
      if (!current || !visible || stopped() || document.hidden) return;
      if (!previous || now - previous >= 1000 / 30 - 1) {
        if (previous) reel.time += Math.min(.09, (now - previous) / 1000);
        previous = now;
        draw();
      }
      ticket = requestAnimationFrame(tick);
    };
    const play = () => {
      if (!current) return;
      cancelAnimationFrame(ticket);
      previous = 0;
      if (motion.matches) reel.time = still;
      const running = !stopped() && visible && !document.hidden;
      view.dataset.playing = String(running);
      if (running) ticket = requestAnimationFrame(tick);
      else if (visible) draw();
    };
    const fit = () => {
      if (!current) return;
      const bounds = view.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const dpi = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(bounds.width * dpi), height = Math.round(bounds.height * dpi);
      if (view.width !== width || view.height !== height) {
        view.width = width;
        view.height = height;
        painted.current.time = Number.NaN;
      }
      draw();
    };
    if (motion.matches) reel.time = still;
    fit();
    const frame = new ResizeObserver(fit);
    const screen = new IntersectionObserver(([entry]) => {
      if (!current) return;
      visible = Boolean(entry?.isIntersecting);
      play();
    });
    frame.observe(view);
    screen.observe(view);
    motion.addEventListener("change", play);
    document.addEventListener("visibilitychange", play);
    return () => {
      // A queued observer from the previous shot may finish after cleanup.
      current = false;
      motion.removeEventListener("change", play);
      document.removeEventListener("visibilitychange", play);
      frame.disconnect();
      screen.disconnect();
      cancelAnimationFrame(ticket);
      view.dataset.playing = "false";
    };
  }, [shot, choice, paused, hidden, take]);

  return <canvas ref={canvas} className="lf-film" data-scene={shot} role="img" aria-label={scenes[shot]} />;
}
