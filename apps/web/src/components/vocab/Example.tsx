// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";

export interface ExampleProps {
  readonly broken: boolean;
  readonly compact: boolean;
}

export type Examples = Readonly<Record<string, ComponentType<ExampleProps>>>;

export function Row({ children }: { readonly children: ReactNode }) {
  return <div className="ve-row">{children}</div>;
}

export function Note({ children }: { readonly children: ReactNode }) {
  return <p className="ve-note">{children}</p>;
}

export function Box({ children }: { readonly children: ReactNode }) {
  return <div className="ve-box">{children}</div>;
}

export function Range({ name, min, max, step = 1, value, onChange, unit = "px" }: {
  readonly name: string; readonly value: number; readonly min: number; readonly max: number;
  readonly step?: number; readonly onChange: (value: number) => void; readonly unit?: string;
}) {
  return (
    <label className="ve-range">{name}
      <input type="range" min={min} max={max} step={step} value={value} aria-label={name}
        aria-valuetext={value + unit} onChange={(e) => onChange(e.currentTarget.valueAsNumber)} />
      <span>{value}{unit}</span>
    </label>
  );
}

export function useExampleTimer() {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (...args: [] | [() => void, number]) => {
    window.clearTimeout(timer.current);
    if (args.length) timer.current = window.setTimeout(...args);
  };
}

export function useReducedMotion() {
  const [reduce, setReduce] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduce(mq.matches);
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, []);
  return reduce;
}

export function useBoxWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}
