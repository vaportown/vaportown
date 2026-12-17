// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { memo, useEffect, useRef } from "react";
import { COASTAL_TIME } from "../coastal-story.js";
import { drawMacMenuBar, drawMacWindowButtons, MAC_SYSTEM_FONT } from "../macos-chrome.js";
import "../styles/mac-window.css";

type Paint = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

// The surrounding page owns interaction and accessibility. Paint the decorative
// strip in logical points at the backing resolution of its particular display.
function ChromeStrip({ className, paint }: { className: string; paint: Paint }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = ref.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    let previousWidth = 0;
    let previousHeight = 0;
    let previousRatio = 0;
    function redraw() {
      if (!element || !ctx) return;
      const { width, height } = element.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      if (!width || !height || (previousWidth === width && previousHeight === height && previousRatio === ratio)) return;
      previousWidth = width;
      previousHeight = height;
      previousRatio = ratio;
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      ctx.setTransform(element.width / width, 0, 0, element.height / height, 0, 0);
      paint(ctx, width, height);
    }
    redraw();
    const observer = new ResizeObserver(redraw);
    observer.observe(element);
    window.addEventListener("resize", redraw);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", redraw);
    };
  }, [paint]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

export const MacMenuBar = memo(function MacMenuBar({ app = "Rex", status, activeVapor = false, time }: {
  app?: string; status?: string; activeVapor?: boolean; time?: { day: string; clock: string };
}) {
  return <ChromeStrip className="sl-menubar" paint={(ctx, width, height) => {
    drawMacMenuBar(ctx, {
      width, height, app, dark: true, activeVapor,
      clock: time ? `${time.day}  ${time.clock}` : `Fri Dec 4  ${COASTAL_TIME} PM`, compactClock: time?.clock ?? `${COASTAL_TIME} PM`,
      ...(status ? { statusText: status } : {}),
    });
  }} />;
});

export const MacWindowTitleBar = memo(function MacWindowTitleBar({ title }: { title: string }) {
  return <ChromeStrip className="vt-mac-titlebar" paint={(ctx, width, height) => {
    const mid = height / 2;
    drawMacWindowButtons(ctx, 14, mid, 12);
    ctx.font = `600 13px ${MAC_SYSTEM_FONT}`;
    ctx.fillStyle = "#e5e5e8";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    // Keep the title optically centered even when the traffic lights consume
    // most of a phone-width window. Clip long titles with a native ellipsis.
    const available = width - 126;
    if (available < ctx.measureText("…").width) return;
    let shown = title;
    while (shown.length && ctx.measureText(shown + (shown === title ? "" : "…")).width > available) {
      shown = shown.slice(0, -1);
    }
    ctx.fillText(shown === title ? shown : shown.trimEnd() + "…", width / 2, mid + 0.5);
  }} />;
});
