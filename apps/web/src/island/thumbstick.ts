// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

type Motion = "steer" | "fly" | "throttle";

/** Coordinates are measured from the center in pad diameters, positive up.
 * Confine the grip to the ring. Ignore movement along an unused axis before
 * clamping so drifting sideways never backs off the throttle. */
export function deflection(motion: Motion, x: number, y: number) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) x = y = 0;
  if (motion === "steer") y = 0;
  if (motion === "throttle") x = 0;
  const distance = Math.hypot(x, y);
  const travel = Math.min(1, distance / .32);
  const dx = distance ? x / distance * travel : 0;
  const dy = distance ? y / distance * travel : 0;
  // A soft center for straight roads and a faster response near the rim.
  const curve = (n: number) => {
    const t = Math.max(0, (Math.abs(n) - .16) / .84);
    return t ? Math.sign(n) * t * (.55 + .45 * t) : 0;
  };
  return { dx, dy, x: curve(dx), y: curve(dy) };
}

export function thumbstick(pad: HTMLElement, motion: Motion) {
  let pointer: number | undefined;
  let key = "";
  let value = deflection(motion, 0, 0);
  const describe = () => {
    const { x, y } = value;
    const percent = (n: number) => Math.max(1, Math.round(100 * Math.abs(n))) + "%";
    if (motion === "throttle") {
      if (!y) return pointer === undefined ? "Coast" : "Brake";
      return (y > 0 ? "Accelerate " : "Pull back ") + percent(y);
    }
    const heading = x ? (x > 0 ? "Right " : "Left ") + percent(x) : "Straight";
    if (motion !== "fly" || !y) return heading;
    return heading + (y > 0 ? ", climb " : ", descend ") + percent(y);
  };
  const move = (x: number, y: number) => {
    value = deflection(motion, x, y);
    // Translation is a percentage of the grip's own width.
    pad.style.setProperty("--dx", value.dx * 61 + "%");
    pad.style.setProperty("--dy", -value.dy * 61 + "%");
    pad.style.setProperty("--angle", value.x * 110 + "deg");
    pad.classList.toggle("braking", motion === "throttle" && pointer !== undefined && value.y === 0);
    pad.setAttribute("aria-valuenow", String(Math.round(100 * (motion === "throttle" ? value.y : value.x))));
    pad.setAttribute("aria-valuetext", describe());
  };
  move(0, 0);
  const reset = () => {
    if (pointer === undefined && !key) return;
    const id = pointer;
    pointer = undefined;
    key = "";
    if (id !== undefined && pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
    pad.classList.remove("dragging");
    move(0, 0);
  };
  const drag = (e: PointerEvent) => {
    if (pointer !== e.pointerId) return;
    const rect = pad.getBoundingClientRect();
    move((e.clientX - rect.left) / rect.width - .5, .5 - (e.clientY - rect.top) / rect.height);
  };
  pad.onpointerdown = e => {
    e.preventDefault();
    if (e.button !== 0 || pointer !== undefined) return;
    pad.setPointerCapture(e.pointerId);
    key = "";
    pointer = e.pointerId;
    pad.classList.add("dragging");
    drag(e);
  };
  pad.onpointermove = drag;
  pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = e => {
    if (e.pointerId === pointer) reset();
  };
  pad.oncontextmenu = e => e.preventDefault();
  // A focused slider also responds to keyboard and accessibility actions.
  pad.onkeydown = e => {
    if (pointer !== undefined || e.metaKey || e.altKey || e.ctrlKey) return;
    const direction = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1
      : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (!direction) return;
    e.preventDefault();
    key = e.key;
    pad.classList.add("dragging");
    const vertical = e.key === "ArrowUp" || e.key === "ArrowDown";
    if (motion === "throttle" || (motion === "fly" && vertical)) move(0, direction);
    else move(direction, 0);
  };
  pad.onkeyup = e => { if (key === e.key) reset(); };
  pad.onblur = () => { if (key) reset(); };
  return {
    reset,
    get x() { return value.x; },
    get y() { return value.y; },
    get active() { return pointer !== undefined; },
    flight(enabled: boolean) {
      motion = enabled ? "fly" : "steer";
      pad.classList.toggle("flying", enabled);
      pad.setAttribute("aria-label", enabled ? "Steer and change altitude" : "Steer");
    },
  };
}
