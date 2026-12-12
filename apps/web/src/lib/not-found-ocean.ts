// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import "@vaportown/seascape/styles.css";
import "../styles/not-found.css";

export function startNotFoundOcean(stage: HTMLElement): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  let active = true;
  let dispose: (() => void) | undefined;
  void import("@vaportown/seascape/open-ocean-stage").then(({ mountOpenOceanStage }) => {
    if (active) dispose = mountOpenOceanStage(stage).dispose;
  }).catch(() => {
    // The heading and home link work without a graphics backend.
  });
  return () => {
    active = false;
    dispose?.();
  };
}
